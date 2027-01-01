// Compact rigid-body world: sequential impulses with warm starting, split position correction,
// sleeping, kinematic and spring-held bodies, buoyancy and force fields.
import { SPHERE, BOX, CAPSULE, collide, collideGround, makeHull, sphereCyl, sphereHull, boxHull, rayShape } from './collide.js';

const STEP = 1 / 90;
const MARGIN = 0.01;
const SLOP = 0.004;
const num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d);
const vec = (v, d = [0, 0, 0]) => (v && v.length >= 3 ? [+v[0] || 0, +v[1] || 0, +v[2] || 0] : v && typeof v.x === 'number' ? [v.x, v.y, v.z] : d.slice());

export function toQuat(r) {
  if (r == null) return [0, 0, 0, 1];
  if (typeof r === 'number') return [0, Math.sin(r / 2), 0, Math.cos(r / 2)];
  if (r.length === 4) { const l = Math.hypot(r[0], r[1], r[2], r[3]) || 1; return [r[0] / l, r[1] / l, r[2] / l, r[3] / l]; }
  if (r.length === 3) { // euler, same order as m4.compose (Ry*Rx*Rz)
    const q = (ax, a) => { const o = [0, 0, 0, Math.cos(a / 2)]; o[ax] = Math.sin(a / 2); return o; };
    return qmul(qmul(q(1, r[1]), q(0, r[0])), q(2, r[2]));
  }
  if (typeof r.w === 'number') return toQuat([r.x, r.y, r.z, r.w]);
  return [0, 0, 0, 1];
}
export function qmul(a, b) {
  return [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
}
function quatToR(q, R) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  R[0] = 1 - 2 * (y * y + z * z); R[1] = 2 * (x * y - w * z); R[2] = 2 * (x * z + w * y);
  R[3] = 2 * (x * y + w * z); R[4] = 1 - 2 * (x * x + z * z); R[5] = 2 * (y * z - w * x);
  R[6] = 2 * (x * z - w * y); R[7] = 2 * (y * z + w * x); R[8] = 1 - 2 * (x * x + y * y);
}
function integrateQ(q, wx, wy, wz, dt) {
  const hx = wx * dt * 0.5, hy = wy * dt * 0.5, hz = wz * dt * 0.5, x = q[0], y = q[1], z = q[2], w = q[3];
  const nx = x + hx * w + hy * z - hz * y, ny = y + hy * w + hz * x - hx * z, nz = z + hz * w + hx * y - hy * x, nw = w - hx * x - hy * y - hz * z;
  const l = 1 / (Math.hypot(nx, ny, nz, nw) || 1);
  q[0] = nx * l; q[1] = ny * l; q[2] = nz * l; q[3] = nw * l;
}

function parseShape(s) {
  if (typeof s === 'number') s = { type: 'sphere', r: s };
  if (Array.isArray(s)) s = { type: 'box', half: s };
  s = s || {};
  const type = String(s.type || (s.half || s.halfExtents || s.size ? 'box' : s.h || s.height ? 'capsule' : 'sphere')).toLowerCase();
  const r = Math.max(0.01, num(s.r ?? s.radius, 0.25));
  if (type === 'box' || type === 'cube' || type === 'obb') {
    let h = s.half || s.halfExtents || s.halfExtent || s.extents || (s.size ? vec(s.size).map((v) => v / 2) : [0.25, 0.25, 0.25]);
    if (typeof h === 'number') h = [h, h, h];
    h = vec(h, [0.25, 0.25, 0.25]).map((v) => Math.max(0.008, Math.abs(v)));
    return { type: BOX, hx: h[0], hy: h[1], hz: h[2], r: Math.hypot(...h), hh: 0, bound: Math.hypot(...h), minExt: Math.min(...h), volume: 8 * h[0] * h[1] * h[2], desc: { type: 'box', half: h } };
  }
  if (type === 'capsule' || type === 'cylinder') {
    // h = total tip-to-tip height along local Y
    const h = Math.max(2 * r, num(s.h ?? s.height ?? s.length, 4 * r));
    const hh = h / 2 - r;
    return { type: CAPSULE, hx: r, hy: h / 2, hz: r, r, hh, bound: h / 2, minExt: r, volume: Math.PI * r * r * 2 * hh + (4 / 3) * Math.PI * r ** 3, desc: { type: 'capsule', r, h } };
  }
  return { type: SPHERE, hx: r, hy: r, hz: r, r, hh: 0, bound: r, minExt: r, volume: (4 / 3) * Math.PI * r ** 3, desc: { type: 'sphere', r } };
}

class Body {
  constructor(world, id, o) {
    this.world = world; this.id = id;
    const S = parseShape(o.shape || o);
    this.shape = S.desc;
    this.s = { ...S, x: 0, y: 0, z: 0, R: new Float64Array(9) };
    this.position = vec(o.position || o.pos);
    this.quaternion = toQuat(o.quaternion ?? o.rotation ?? o.quat ?? o.yaw);
    this.velocity = vec(o.velocity);
    this.angularVelocity = vec(o.angularVelocity || o.spin);
    const density = num(o.density, 0);
    this.mass = Math.max(0.01, num(o.mass, density ? density * S.volume : Math.max(0.2, S.volume * 150)));
    this.restitution = num(o.restitution ?? o.bounce, 0.25);
    this.friction = num(o.friction, 0.6);
    this.linearDamping = num(o.linearDamping ?? o.damping, 0.05);
    this.angularDamping = num(o.angularDamping ?? o.damping, 0.25);
    this.rolling = num(o.rollingFriction, S.type === BOX ? 0.5 : 1.2);
    this.gravityScale = num(o.gravityScale ?? (typeof o.gravity === 'number' ? o.gravity : undefined), o.gravity === false ? 0 : 1);
    // buoyancy = displaced water mass / body mass when fully submerged (>1 floats)
    let buoy = o.buoyancy;
    if (buoy === false) buoy = 0; else if (buoy === true || buoy == null) buoy = density ? 1000 / density : 1.6;
    this.buoyancy = Math.max(0, num(buoy, 1.6));
    this.waterDrag = num(o.waterDrag, 2.5);
    this.canSleep = o.canSleep !== false && o.sleep !== false;
    this.lockRotation = !!(o.lockRotation || o.fixedRotation);
    this.collideBodies = o.collideBodies !== false;
    this.collideWorld = o.collideWorld !== false;
    this.windFactor = num(o.windFactor, 1);
    this.onTransform = o.onTransform || null;
    this.onCollide = o.onCollide || o.onCollision || o.onImpact || null;
    this.onSleep = o.onSleep || null;
    this.onSplash = o.onSplash || null;
    this.userData = o.userData ?? o.data ?? null;
    this.tag = o.tag || null;
    this.item = o.item || o.interactable || null;
    this.group = o.group ?? 0;
    this.ignore = new Set();
    for (const c of [].concat(o.ignore || [], o.collider || [], o.colliders || [])) if (c) this.ignore.add(c);
    this.filter = o.filter || null;
    this.kinematic = !!(o.kinematic || o.isKinematic || o.type === 'kinematic' || o.static);
    this.held = null;
    this.asleep = false; this.sleepTime = 0;
    this.submerged = 0; this.inWater = false; this.grounded = false;
    this.removed = false; this.dirty = true;
    this.force = [0, 0, 0]; this.torque = [0, 0, 0];
    this.I = new Float64Array(9);
    this.pv = [0, 0, 0]; this.pw = [0, 0, 0];
    this.kinTarget = null;
    this.age = 0; this.lastHit = -1;
    this.underground = null;
    this._setMass();
    this._sync();
    if (o.asleep || o.sleeping) this.asleep = true;
  }
  get rotation() { return this.quaternion; }
  set rotation(q) { this.setTransform(null, q); }
  get radius() { return this.s.bound; }
  get isHeld() { return !!this.held; }
  get yaw() { const R = this.s.R; return Math.atan2(R[2], R[8]); }

  _setMass() {
    const S = this.s, m = this.mass;
    let ix, iy, iz;
    if (S.type === SPHERE) ix = iy = iz = 0.4 * m * S.r * S.r;
    else if (S.type === BOX) { ix = (m / 3) * (S.hy ** 2 + S.hz ** 2); iy = (m / 3) * (S.hx ** 2 + S.hz ** 2); iz = (m / 3) * (S.hx ** 2 + S.hy ** 2); }
    else { const L = S.hh * 2 + S.r * 1.5; iy = 0.5 * m * S.r * S.r; ix = iz = m * (L * L / 12 + S.r * S.r / 4); }
    this.invI = this.lockRotation ? [0, 0, 0] : [1 / ix, 1 / iy, 1 / iz];
    this._updateInv();
  }
  _updateInv() {
    const fixed = this.kinematic || this.asleep;
    this.im = fixed ? 0 : 1 / this.mass;
    const I = this.I, R = this.s.R;
    if (fixed) { I.fill(0); return; }
    const [a, b, c] = this.invI;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i * 3 + j] = R[i * 3] * a * R[j * 3] + R[i * 3 + 1] * b * R[j * 3 + 1] + R[i * 3 + 2] * c * R[j * 3 + 2];
  }
  _sync() { const s = this.s, p = this.position; s.x = p[0]; s.y = p[1]; s.z = p[2]; quatToR(this.quaternion, s.R); this._updateInv(); }

  // convenience mirrors of the service API
  wake() { return this.world.wake(this); }
  sleep() { return this.world.sleep(this); }
  impulse(v, at) { return this.world.impulse(this, v, at); }
  applyImpulse(v, at) { return this.world.impulse(this, v, at); }
  applyForce(f, at) { return this.world.applyForce(this, f, at); }
  setVelocity(v, w) { return this.world.setVelocity(this, v, w); }
  setTransform(p, q) { return this.world.setTransform(this, p, q); }
  setPosition(p) { return this.world.setTransform(this, p); }
  setKinematic(on) { return this.world.setKinematic(this, on); }
  moveKinematic(p, q) { return this.world.moveKinematic(this, p, q); }
  hold(target, o) { return this.world.hold(this, target, o); }
  setTarget(p, q) { return this.world.setTarget(this, p, q); }
  release(v) { return this.world.release(this, v); }
  remove() { return this.world.removeBody(this); }
  getMatrix(out) { return this.world.getMatrix(this, out); }
}

const STATIC = { im: 0, I: new Float64Array(9), velocity: [0, 0, 0], angularVelocity: [0, 0, 0], pv: [0, 0, 0], pw: [0, 0, 0], position: [0, 0, 0], id: 0, friction: 0.6, restitution: 0.2 };

function applyImp(b, rx, ry, rz, ix, iy, iz, v = b.velocity, w = b.angularVelocity) {
  if (!b.im) return;
  v[0] += ix * b.im; v[1] += iy * b.im; v[2] += iz * b.im;
  const tx = ry * iz - rz * iy, ty = rz * ix - rx * iz, tz = rx * iy - ry * ix, I = b.I;
  w[0] += I[0] * tx + I[1] * ty + I[2] * tz; w[1] += I[3] * tx + I[4] * ty + I[5] * tz; w[2] += I[6] * tx + I[7] * ty + I[8] * tz;
}
function effMass(b, rx, ry, rz, nx, ny, nz) {
  if (!b.im) return 0;
  const tx = ry * nz - rz * ny, ty = rz * nx - rx * nz, tz = rx * ny - ry * nx, I = b.I;
  const ux = I[0] * tx + I[1] * ty + I[2] * tz, uy = I[3] * tx + I[4] * ty + I[5] * tz, uz = I[6] * tx + I[7] * ty + I[8] * tz;
  return b.im + tx * ux + ty * uy + tz * uz;
}

export class PhysicsWorld {
  constructor(env = {}) {
    this.env = env; // { collision, heightAt, water(), isInterior(p), windAt(p), onSplash, onError }
    this.gravity = 9.81;
    this.bodies = []; this.byId = new Map();
    this.fields = [];
    this.cache = new Map();
    this.hulls = new WeakMap();
    this.acc = 0; this.time = 0; this.nextId = 1;
    this.iterations = 10;
    this.enabled = true;
    this.maxBodies = 600;
    this.stats = { bodies: 0, awake: 0, contacts: 0, ms: 0 };
    this._tmp = []; this._q = []; this._events = [];
    this._sbox = { type: BOX, x: 0, y: 0, z: 0, R: new Float64Array(9), hx: 0, hy: 0, hz: 0 };
    this._ssph = { type: SPHERE, x: 0, y: 0, z: 0, R: new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]), r: 0 };
  }

  get(b) { if (b == null) return null; if (b instanceof Body) return b.removed ? null : b; if (typeof b === 'object') return this.get(b.body ?? b.id); return this.byId.get(b) || null; }

  addBody(o = {}) {
    if (o.id != null && this.byId.has(o.id)) this.removeBody(o.id);
    if (this.bodies.length >= this.maxBodies) { const old = this.bodies.find((b) => b.transient) ; if (old) this.removeBody(old); }
    const b = new Body(this, o.id ?? this.nextId++, o);
    b.transient = !!o.transient;
    this._classify(b);
    // Owners often leave their own static collider where the prop stood; ignore a small one that encloses the spawn point.
    if (o.autoIgnore !== false && this.env.collision) {
      const p = b.position, r = b.s.bound;
      for (const c of this.env.collision.query(p, p, undefined, [])) {
        const ext = Math.max(c.max[0] - c.min[0], c.max[1] - c.min[1], c.max[2] - c.min[2]) / 2;
        if (ext < r * 1.8 + 0.1 && this._inside(c, p)) b.ignore.add(c);
      }
    }
    this.bodies.push(b); this.byId.set(b.id, b);
    if (o.held) this.hold(b, o.held === true ? b.position : o.held, o.holdOptions);
    return b;
  }
  _inside(c, p) {
    const dx = p[0] - c.center[0], dy = p[1] - c.center[1], dz = p[2] - c.center[2];
    if (c.type === 'sphere') return Math.hypot(dx, dy, dz) < c.radius;
    if (c.type === 'cylinder') return Math.hypot(dx, dz) < c.radius && Math.abs(dy) < c.halfHeight;
    const x = dx * c.cos - dz * c.sin, z = dx * c.sin + dz * c.cos;
    return Math.abs(x) < c.half[0] && Math.abs(dy) < c.half[1] && Math.abs(z) < c.half[2];
  }
  _classify(b) {
    const h = this.env.heightAt, p = b.position;
    b.underground = !!h && p[1] < h(p[0], p[2]) - Math.max(0.6, b.s.bound);
    if (!b.underground && h && this.env.collision && this.env.isInterior?.(p)) {
      const t = h(p[0], p[2]);
      if (t > p[1] - 3) { const f = this.env.collision.groundAt(p[0], p[2], p[1] + 0.2, { terrain: false }).y; if (isFinite(f) && f < t && p[1] - f < 12) b.underground = true; }
    }
    b.floorY = -Infinity;
  }
  removeBody(b) {
    b = this.get(b); if (!b) return false;
    b.removed = true; this.byId.delete(b.id);
    const i = this.bodies.indexOf(b); if (i >= 0) this.bodies.splice(i, 1);
    this._wakeNear(b);
    return true;
  }
  clear(filter) { for (const b of [...this.bodies]) if (!filter || filter(b)) this.removeBody(b); }
  _wakeNear(b) {
    for (const o of this.bodies) if (o !== b && o.asleep && Math.hypot(o.position[0] - b.position[0], o.position[1] - b.position[1], o.position[2] - b.position[2]) < o.s.bound + b.s.bound + 0.2) this.wake(o);
  }
  wake(b) { b = this.get(b); if (!b) return null; b.sleepTime = 0; if (b.asleep) { b.asleep = false; b._updateInv(); } return b; }
  sleep(b) {
    b = this.get(b); if (!b) return null;
    b.asleep = true; b.velocity.fill(0); b.angularVelocity.fill(0); b._updateInv();
    if (b.onSleep) this._call(b.onSleep, b);
    return b;
  }
  _call(fn, ...a) { try { fn(...a); } catch (e) { this.env.onError?.(e); } }

  impulse(b, v, at) {
    b = this.get(b); if (!b || !v) return b;
    if (b.kinematic) return b;
    this.wake(b);
    const j = vec(v), p = b.position, r = at ? vec(at) : p;
    applyImp(b, r[0] - p[0], r[1] - p[1], r[2] - p[2], j[0], j[1], j[2]);
    return b;
  }
  angularImpulse(b, t) {
    b = this.get(b); if (!b || b.kinematic) return b; this.wake(b);
    const I = b.I, w = b.angularVelocity, [x, y, z] = vec(t);
    w[0] += I[0] * x + I[1] * y + I[2] * z; w[1] += I[3] * x + I[4] * y + I[5] * z; w[2] += I[6] * x + I[7] * y + I[8] * z;
    return b;
  }
  /** Force accumulated for the next step. */
  applyForce(b, f, at) {
    b = this.get(b); if (!b || b.kinematic) return b; this.wake(b);
    const F = vec(f); for (let k = 0; k < 3; k++) b.force[k] += F[k];
    if (at) { const r = [at[0] - b.position[0], at[1] - b.position[1], at[2] - b.position[2]]; b.torque[0] += r[1] * F[2] - r[2] * F[1]; b.torque[1] += r[2] * F[0] - r[0] * F[2]; b.torque[2] += r[0] * F[1] - r[1] * F[0]; }
    return b;
  }
  setVelocity(b, v, w) {
    b = this.get(b); if (!b) return b; this.wake(b);
    if (v) { const a = vec(v); b.velocity[0] = a[0]; b.velocity[1] = a[1]; b.velocity[2] = a[2]; }
    if (w) { const a = vec(w); b.angularVelocity[0] = a[0]; b.angularVelocity[1] = a[1]; b.angularVelocity[2] = a[2]; }
    return b;
  }
  /** Teleport. */
  setTransform(b, p, q) {
    b = this.get(b); if (!b) return b;
    this._wakeNear(b);
    if (p) { const a = vec(p); b.position[0] = a[0]; b.position[1] = a[1]; b.position[2] = a[2]; }
    if (q != null) { const a = toQuat(q); for (let k = 0; k < 4; k++) b.quaternion[k] = a[k]; }
    b.kinTarget = null;
    if (b.held && p) b.held.target = b.position.slice();
    b._sync(); this._classify(b); this.wake(b); b.dirty = true;
    this._emit(b);
    return b;
  }
  setKinematic(b, on = true) {
    b = this.get(b); if (!b) return b;
    b.kinematic = !!on; b.kinTarget = null;
    if (on) { b.held = null; b.velocity.fill(0); b.angularVelocity.fill(0); }
    else this._classify(b);
    b.asleep = false; b.sleepTime = 0; b._updateInv(); this._wakeNear(b);
    return b;
  }
  /** Drive a kinematic body to a pose over the next frame, imparting velocity to what it touches. */
  moveKinematic(b, p, q) {
    b = this.get(b); if (!b) return b;
    if (!b.kinematic) this.setKinematic(b, true);
    b.kinTarget = { p: p ? vec(p) : b.position.slice(), q: q != null ? toQuat(q) : b.quaternion.slice() };
    return b;
  }
  /** Spring-hold a body at a target (no gravity, still collides). o: {stiffness, damping, angularStiffness, rotation, maxSpeed, upright} */
  hold(b, target, o = {}) {
    b = this.get(b); if (!b) return b;
    if (b.kinematic) this.setKinematic(b, false);
    this.wake(b); this._wakeNear(b);
    b.held = { target: vec(target || b.position), rotation: o.rotation != null || o.quaternion != null ? toQuat(o.rotation ?? o.quaternion) : null,
      stiffness: num(o.stiffness, 60), damping: num(o.damping, 0.7), angularStiffness: num(o.angularStiffness, 18), maxSpeed: num(o.maxSpeed, 18), maxAccel: num(o.maxAccel, 120) };
    return b;
  }
  setHeld(b, on, target, o) {
    if (on && typeof on === 'object' && (on.length >= 3 || typeof on.x === 'number')) return this.hold(b, on, target || {});
    return on ? this.hold(b, target, o) : this.release(b);
  }
  setTarget(b, p, q) {
    b = this.get(b); if (!b) return b;
    if (b.kinematic) return this.moveKinematic(b, p, q);
    if (!b.held) return this.hold(b, p, { rotation: q });
    if (p) b.held.target = vec(p);
    if (q !== undefined) b.held.rotation = q == null ? null : toQuat(q);
    return b;
  }
  release(b, v) {
    b = this.get(b); if (!b) return b;
    b.held = null;
    if (b.kinematic) this.setKinematic(b, false);
    this._classify(b); this.wake(b);
    if (v && (v.length >= 3 || typeof v.x === 'number')) this.setVelocity(b, v);
    return b;
  }
  setMass(b, m) { b = this.get(b); if (b) { b.mass = Math.max(0.01, m); b._setMass(); } return b; }
  setGravityScale(b, g) { b = this.get(b); if (b) { b.gravityScale = g; this.wake(b); } return b; }
  getMatrix(b, out = new Float32Array(16)) {
    b = this.get(b) || b; const R = b.s.R, p = b.position;
    out[0] = R[0]; out[1] = R[3]; out[2] = R[6]; out[3] = 0; out[4] = R[1]; out[5] = R[4]; out[6] = R[7]; out[7] = 0;
    out[8] = R[2]; out[9] = R[5]; out[10] = R[8]; out[11] = 0; out[12] = p[0]; out[13] = p[1]; out[14] = p[2]; out[15] = 1;
    return out;
  }

  query(p, r) { return this.bodies.filter((b) => Math.hypot(b.position[0] - p[0], b.position[1] - p[1], b.position[2] - p[2]) <= r + b.s.bound); }
  raycast(o, d, maxDist = 100, filter) {
    let best = null;
    for (const b of this.bodies) {
      if (filter && !filter(b)) continue;
      const h = rayShape(b.s, o, d, best ? best.distance : maxDist);
      if (h) best = { body: b, distance: h.t, normal: h.n, point: [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t] };
    }
    return best;
  }
  /** Radial blast; strength is the velocity change (m/s) at the centre for a 5 kg body. */
  explode(p, radius = 5, strength = 8) {
    for (const b of this.query(p, radius)) {
      if (b.kinematic || b.held) continue;
      const d = [b.position[0] - p[0], b.position[1] - p[1] + 0.3, b.position[2] - p[2]], l = Math.hypot(...d) || 1;
      const k = strength * Math.max(0, 1 - l / (radius + b.s.bound)) * Math.min(1.5, Math.sqrt(5 / b.mass)) * b.mass;
      this.impulse(b, [d[0] / l * k, d[1] / l * k, d[2] / l * k], [b.position[0] + 0.05 * b.s.bound, b.position[1] + 0.3 * b.s.bound, b.position[2]]);
    }
  }
  /**
   * Persistent force field. {type:'vortex'|'radial'|'directional'|'custom', position, radius, strength (m/s^2), direction, lift, life, fn(body,out)}
   * Returns the field; mutate position freely; field.remove().
   */
  addField(o) {
    const f = { type: 'radial', position: [0, 0, 0], radius: 5, strength: 10, lift: 0, swirl: 1, inward: 0.3, life: Infinity, age: 0, ...o };
    f.remove = () => { const i = this.fields.indexOf(f); if (i >= 0) this.fields.splice(i, 1); };
    this.fields.push(f); return f;
  }

  // ------------------------------------------------------------------ simulation
  update(dt) {
    if (!this.enabled || dt <= 0) return;
    const t0 = performance.now();
    for (const f of [...this.fields]) { f.age += dt; if (f.age > f.life) f.remove(); }
    let awake = 0;
    for (const b of this.bodies) if (!b.asleep && (!b.kinematic || b.kinTarget || b.kinMoving)) awake++;
    this.stats.bodies = this.bodies.length; this.stats.awake = awake;
    if (awake || this.fields.length) {
      this.acc = Math.min(this.acc + dt, STEP * 6);
      const n = Math.floor(this.acc / STEP + 1e-6);
      for (let i = 0; i < n; i++) { this._step(STEP, n - i); this.acc -= STEP; }
    } else { this.acc = 0; this.stats.contacts = 0; }
    this.time += dt;
    for (const b of this.bodies) if (b.dirty) this._emit(b);
    const ev = this._events; this._events = [];
    for (const e of ev) e();
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.1;
  }
  _emit(b) {
    b.dirty = false;
    if (b.onTransform) this._call(b.onTransform, b.position.slice(), b.quaternion.slice(), b);
  }
  /** Run the simulation forward immediately (used to settle props). */
  settle(seconds = 2) { for (let t = 0; t < seconds; t += 1 / 30) this.update(1 / 30); }

  _step(dt, remaining) {
    const B = this.bodies, g = this.gravity;
    for (const b of B) {
      if (b.kinematic) {
        if (b.kinTarget) {
          const T = 1 / (dt * remaining), p = b.position, t = b.kinTarget.p;
          for (let k = 0; k < 3; k++) b.velocity[k] = (t[k] - p[k]) * T;
          const w = this._qErr(b.quaternion, b.kinTarget.q);
          for (let k = 0; k < 3; k++) b.angularVelocity[k] = w[k] * T;
          b.kinMoving = true;
        } else if (b.kinMoving) { b.velocity.fill(0); b.angularVelocity.fill(0); b.kinMoving = false; }
        continue;
      }
      if (this.fields.length) this._fields(b, dt);
      if (b.asleep) continue;
      b.age += dt;
      const v = b.velocity, w = b.angularVelocity;
      if (b.held) this._hold(b, dt);
      else {
        v[1] -= g * b.gravityScale * dt;
        if (b.buoyancy > 0 || b.waterDrag > 0) this._buoy(b, dt);
      }
      v[0] += b.force[0] * b.im * dt; v[1] += b.force[1] * b.im * dt; v[2] += b.force[2] * b.im * dt;
      const tq = b.torque, I = b.I;
      if (tq[0] || tq[1] || tq[2]) { w[0] += (I[0] * tq[0] + I[1] * tq[1] + I[2] * tq[2]) * dt; w[1] += (I[3] * tq[0] + I[4] * tq[1] + I[5] * tq[2]) * dt; w[2] += (I[6] * tq[0] + I[7] * tq[1] + I[8] * tq[2]) * dt; }
      const ld = Math.exp(-b.linearDamping * dt), ad = Math.exp(-(b.angularDamping + (b.grounded ? b.rolling : 0)) * dt);
      for (let k = 0; k < 3; k++) { v[k] *= ld; w[k] *= ad; }
      const sp = Math.hypot(v[0], v[1], v[2]); if (sp > 80) for (let k = 0; k < 3; k++) v[k] *= 80 / sp;
      const ws = Math.hypot(w[0], w[1], w[2]); if (ws > 40) for (let k = 0; k < 3; k++) w[k] *= 40 / ws;
      b.grounded = false;
    }
    if (remaining === 1) for (const b of B) { b.force[0] = b.force[1] = b.force[2] = 0; b.torque[0] = b.torque[1] = b.torque[2] = 0; }

    // ---- contacts ----
    const C = [];
    const next = new Map();
    for (const b of B) if (!b.asleep && !b.kinematic && b.collideWorld) this._world(b, C, next);
    // broad phase: sort and sweep on x
    const S = B.length > 1 ? B.slice().sort((a, c) => (a.position[0] - a.s.bound) - (c.position[0] - c.s.bound)) : B;
    for (let i = 0; i < S.length; i++) {
      const a = S[i]; if (!a.collideBodies) continue;
      const maxX = a.position[0] + a.s.bound + MARGIN;
      for (let j = i + 1; j < S.length; j++) {
        const c = S[j];
        if (c.position[0] - c.s.bound > maxX) break;
        if (!c.collideBodies) continue;
        const aAct = !a.asleep && (!a.kinematic || a.kinMoving), cAct = !c.asleep && (!c.kinematic || c.kinMoving);
        if ((!aAct && !cAct) || (a.kinematic && c.kinematic)) continue;
        if (a.group && a.group === c.group) continue;
        const rr = a.s.bound + c.s.bound + MARGIN;
        const dx = a.position[0] - c.position[0], dy = a.position[1] - c.position[1], dz = a.position[2] - c.position[2];
        if (dx * dx + dy * dy + dz * dz > rr * rr) continue;
        const [A, O] = a.id < c.id || (typeof a.id !== typeof c.id && String(a.id) < String(c.id)) ? [a, c] : [c, a];
        this._tmp.length = 0;
        collide(A.s, O.s, this._tmp, MARGIN);
        if (!this._tmp.length) continue;
        for (const [s, o] of [[A, O], [O, A]]) if (s.asleep) {
          const rel = Math.hypot(o.velocity[0], o.velocity[1], o.velocity[2]) + Math.hypot(...o.angularVelocity) * o.s.bound;
          if (rel > 0.25 || o.held || o.kinematic || this._tmp.some((k) => k.d > 0.03)) this.wake(s);
        }
        this._add(A, O, A.id + '|' + O.id, C, next, null);
      }
    }
    this.cache = next;
    this.stats.contacts = C.length;
    this._solve(C, dt);

    // ---- integrate ----
    for (const b of B) {
      if (b.asleep) continue;
      const p = b.position, v = b.velocity, w = b.angularVelocity;
      if (b.kinematic) {
        if (!b.kinTarget) continue;
        if (remaining === 1) { for (let k = 0; k < 3; k++) p[k] = b.kinTarget.p[k]; for (let k = 0; k < 4; k++) b.quaternion[k] = b.kinTarget.q[k]; b.kinTarget = null; }
        else { for (let k = 0; k < 3; k++) p[k] += v[k] * dt; integrateQ(b.quaternion, w[0], w[1], w[2], dt); }
        b._sync(); b.dirty = true; continue;
      }
      let mx = v[0] * dt, my = v[1] * dt, mz = v[2] * dt;
      const ml = Math.hypot(mx, my, mz);
      if (ml > b.s.minExt * 0.9 && b.collideWorld && this.env.collision) {
        // continuous guard against tunnelling through thin colliders
        const d = [mx / ml, my / ml, mz / ml];
        const hit = this.env.collision.raycast(p, d, ml + b.s.minExt, { terrain: false, filter: (c) => !b.ignore.has(c) && (!b.filter || b.filter(c)) });
        if (hit) { const k = Math.max(0, hit.distance - b.s.minExt * 0.8); mx = d[0] * k; my = d[1] * k; mz = d[2] * k; }
      }
      p[0] += mx + b.pv[0] * dt; p[1] += my + b.pv[1] * dt; p[2] += mz + b.pv[2] * dt;
      integrateQ(b.quaternion, w[0] + b.pw[0], w[1] + b.pw[1], w[2] + b.pw[2], dt);
      b.pv[0] = b.pv[1] = b.pv[2] = b.pw[0] = b.pw[1] = b.pw[2] = 0;
      if (!isFinite(p[0] + p[1] + p[2] + b.quaternion[3])) { p[0] = b.s.x; p[1] = b.s.y; p[2] = b.s.z; b.quaternion.splice(0, 4, 0, 0, 0, 1); v.fill(0); w.fill(0); }
      b._sync(); b.dirty = true;
      // safety net for bodies that fell out of the world
      if (p[1] < -400 || (b.underground && b.age > 20 && v[1] < -30)) { this._events.push(() => { this.sleep(b); }); v.fill(0); }
      // sleep
      if (b.canSleep && !b.held) {
        const e = v[0] * v[0] + v[1] * v[1] + v[2] * v[2], r = (w[0] * w[0] + w[1] * w[1] + w[2] * w[2]) * Math.max(0.05, b.s.bound * b.s.bound);
        if (e < 0.006 && r < 0.006 && (b.grounded || b.submerged > 0.05 || b.gravityScale === 0)) {
          b.sleepTime += dt;
          if (b.sleepTime > (b.submerged > 0.05 ? 3 : 0.6)) { b.asleep = true; v.fill(0); w.fill(0); b._updateInv(); if (b.onSleep) this._events.push(() => this._call(b.onSleep, b)); }
        } else b.sleepTime = 0;
      }
    }
  }

  _qErr(q, t) {
    // rotation vector taking q to t
    let s = q[0] * t[0] + q[1] * t[1] + q[2] * t[2] + q[3] * t[3] < 0 ? -1 : 1;
    const e = qmul([t[0] * s, t[1] * s, t[2] * s, t[3] * s], [-q[0], -q[1], -q[2], q[3]]);
    const l = Math.hypot(e[0], e[1], e[2]); if (l < 1e-7) return [0, 0, 0];
    const a = 2 * Math.atan2(l, e[3]) / l; return [e[0] * a, e[1] * a, e[2] * a];
  }

  _hold(b, dt) {
    const H = b.held, p = b.position, v = b.velocity, w = b.angularVelocity;
    const k = H.stiffness, c = 2 * H.damping * Math.sqrt(k);
    let ax = (H.target[0] - p[0]) * k, ay = (H.target[1] - p[1]) * k, az = (H.target[2] - p[2]) * k;
    const al = Math.hypot(ax, ay, az); if (al > H.maxAccel) { const s = H.maxAccel / al; ax *= s; ay *= s; az *= s; }
    const dmp = 1 / (1 + c * dt);
    v[0] = (v[0] + ax * dt) * dmp; v[1] = (v[1] + ay * dt) * dmp; v[2] = (v[2] + az * dt) * dmp;
    const sp = Math.hypot(v[0], v[1], v[2]); if (sp > H.maxSpeed) for (let i = 0; i < 3; i++) v[i] *= H.maxSpeed / sp;
    if (H.rotation) {
      const e = this._qErr(b.quaternion, H.rotation), ka = H.angularStiffness, ca = 1 / (1 + 1.4 * Math.sqrt(ka) * dt);
      for (let i = 0; i < 3; i++) w[i] = (w[i] + e[i] * ka * dt) * ca;
    } else { const ca = Math.exp(-3 * dt); for (let i = 0; i < 3; i++) w[i] *= ca; }
  }

  _fields(b, dt) {
    if (b.held || !b.windFactor) return;
    const p = b.position;
    for (const f of this.fields) {
      const dx = p[0] - f.position[0], dy = p[1] - f.position[1], dz = p[2] - f.position[2];
      let d = Math.hypot(dx, dy, dz);
      if (f.type === 'vortex') { d = Math.hypot(dx, dz); if (dy < -2 || dy > (f.height || f.radius * 1.5)) continue; }
      if (d > f.radius) continue;
      const fade = isFinite(f.life) ? Math.min(1, (f.life - f.age) / 0.8, f.age / 0.3 + 0.2) : 1;
      const fall = 1 - (d / f.radius) ** 2;
      // heavier bodies respond less
      const k = f.strength * fall * fade * b.windFactor * Math.min(1.5, Math.max(0.35, Math.pow(8 / Math.max(b.mass, 0.5), 0.35)));
      let ax = 0, ay = 0, az = 0;
      if (f.type === 'vortex') {
        const il = 1 / Math.max(d, 0.3), rx = dx * il, rz = dz * il;
        const hgt = f.height || f.radius * 1.5, up = Math.max(0, 1 - dy / hgt);
        ax = (-rz * f.swirl - rx * f.inward) * k; az = (rx * f.swirl - rz * f.inward) * k; ay = f.lift * up * fall * fade * Math.min(1.5, Math.max(0.35, Math.pow(8 / Math.max(b.mass, 0.5), 0.35)));
      } else if (f.type === 'directional') { const D = f.direction || [1, 0, 0]; ax = D[0] * k; ay = D[1] * k + f.lift * fall; az = D[2] * k; }
      else if (f.type === 'custom' && f.fn) { const o = f.fn(b) || [0, 0, 0]; ax = o[0]; ay = o[1]; az = o[2]; }
      else { const il = 1 / Math.max(d, 0.2); ax = dx * il * k; ay = dy * il * k + f.lift * fall; az = dz * il * k; }
      if (b.asleep) { if (Math.hypot(ax, ay, az) < 1.5) continue; this.wake(b); }
      const v = b.velocity;
      v[0] += ax * dt; v[1] += ay * dt; v[2] += az * dt;
      const drag = Math.exp(-(f.drag ?? 0.8) * dt); v[0] *= drag; v[2] *= drag; if (f.type === 'vortex') v[1] *= Math.exp(-0.6 * dt);
      const ph = (b._ph ??= Math.random() * 100) + this.time;
      b.angularVelocity[0] += Math.sin(ph * 3.1) * k * 0.3 * dt; b.angularVelocity[1] += k * 0.25 * dt; b.angularVelocity[2] += Math.cos(ph * 2.3) * k * 0.3 * dt;
    }
  }

  _buoy(b, dt) {
    const W = this.env.water?.(); if (!W) return;
    const p = b.position, s = b.s, level = W.level ?? 0;
    if (p[1] - s.bound > level + 3) { b.submerged = 0; b.inWater = false; return; }
    if (!b._wchk || this.time - b._wchk > 0.5) {
      b._wchk = this.time || 1e-3;
      let depth = 0; try { depth = W.depthAt ? W.depthAt(p[0], p[2]) : 1; } catch { depth = 0; }
      b._wet = depth > 0.02 && !this.env.isInterior?.(p);
    }
    if (!b._wet) { b.submerged = 0; b.inWater = false; return; }
    const h0 = W.heightAt(p[0], p[2]);
    if (p[1] - s.bound > h0 + 0.3) { b.submerged = 0; b.inWater = false; return; }
    const R = s.R, pts = [];
    let ext;
    if (s.type === SPHERE) { pts.push([0, 0, 0]); ext = s.r; }
    else if (s.type === CAPSULE) { for (const t of [-1, 0, 1]) pts.push([R[1] * s.hh * t, R[4] * s.hh * t, R[7] * s.hh * t]); ext = s.r; }
    else {
      ext = (Math.abs(R[3]) * s.hx + Math.abs(R[4]) * s.hy + Math.abs(R[5]) * s.hz) * 0.5;
      for (let i = 0; i < 8; i++) { const x = (i & 1 ? 0.5 : -0.5) * s.hx, y = (i & 2 ? 0.5 : -0.5) * s.hy, z = (i & 4 ? 0.5 : -0.5) * s.hz; pts.push([R[0] * x + R[1] * y + R[2] * z, R[3] * x + R[4] * y + R[5] * z, R[6] * x + R[7] * y + R[8] * z]); }
    }
    let n = [0, 1, 0]; try { if (W.normalAt && pts.length > 1) n = W.normalAt(p[0], p[2]) || n; } catch {}
    const share = 1 / pts.length, g = this.gravity * b.gravityScale;
    let sub = 0;
    const v = b.velocity, w = b.angularVelocity;
    for (const [rx, ry, rz] of pts) {
      const h = h0 - (n[0] * rx + n[2] * rz) / Math.max(n[1], 0.5);
      const f = Math.min(1, Math.max(0, (h - (p[1] + ry) + ext) / (2 * ext)));
      if (f <= 0) continue;
      sub += f * share;
      const vx = v[0] + w[1] * rz - w[2] * ry, vy = v[1] + w[2] * rx - w[0] * rz, vz = v[2] + w[0] * ry - w[1] * rx;
      const m = b.mass * share * dt, dr = Math.min(b.waterDrag * f, 0.5 / dt);
      applyImp(b, rx, ry, rz, -vx * dr * 0.6 * m, (g * b.buoyancy * f - vy * dr * 1.4) * m, -vz * dr * 0.6 * m);
    }
    if (sub > 0) {
      const ad = Math.exp(-1.5 * sub * dt); w[0] *= ad; w[1] *= ad; w[2] *= ad;
      if (!b.inWater && v[1] < -1.2) {
        const e = { position: [p[0], h0, p[2]], speed: -v[1], radius: s.bound, body: b };
        this._events.push(() => { if (b.onSplash) this._call(b.onSplash, e); this.env.onSplash?.(e); });
      }
      // gentle drift with the wind
      if (this.env.windAt && sub < 0.95) { const wd = this.env.windAt(p); v[0] += wd[0] * 0.02 * dt; v[2] += wd[2] * 0.02 * dt; }
    }
    b.inWater = sub > 0.01; b.submerged = sub;
  }

  _world(b, C, next) {
    const s = b.s, r = s.bound + MARGIN, col = this.env.collision;
    const tmp = this._tmp;
    if (this.env.heightAt && !b.underground) {
      const h = this.env.heightAt(s.x, s.z);
      if (s.y - r * 1.3 < h) {
        tmp.length = 0;
        if (!this.env.isHole?.(s.x, h, s.z)) { collideGround(s, this.env.heightAt, tmp, MARGIN); if (tmp.length) this._add(b, STATIC, b.id + '|g', C, next, null); }
      }
    }
    if (!col) return;
    const prov = (col.world || col).groundProviders;
    if (prov && prov.length) {
      for (let i = 0; i < prov.length; i++) {
        const fn = prov[i], top = s.y + 0.1;
        const h = fn(s.x, s.z, top);
        if (h > s.y - r && h <= top) { tmp.length = 0; collideGround(s, (x, z) => { const y = fn(x, z, top); return y <= top + 0.5 ? y : -Infinity; }, tmp, MARGIN); if (tmp.length) this._add(b, STATIC, b.id + '|p' + i, C, next, null); }
      }
    }
    const list = col.query([s.x - r, s.y - r, s.z - r], [s.x + r, s.y + r, s.z + r], undefined, this._q);
    for (const c of list) {
      if (b.ignore.has(c) || (b.filter && !b.filter(c))) continue;
      tmp.length = 0;
      if (c.type === 'box') {
        const B = this._sbox; B.x = c.center[0]; B.y = c.center[1]; B.z = c.center[2]; B.hx = c.half[0]; B.hy = c.half[1]; B.hz = c.half[2];
        const R = B.R; R[0] = c.cos; R[1] = 0; R[2] = c.sin; R[3] = 0; R[4] = 1; R[5] = 0; R[6] = -c.sin; R[7] = 0; R[8] = c.cos;
        collide(s, B, tmp, MARGIN);
      } else if (c.type === 'sphere') {
        const B = this._ssph; B.x = c.center[0]; B.y = c.center[1]; B.z = c.center[2]; B.r = c.radius; collide(s, B, tmp, MARGIN);
      } else if (c.type === 'cylinder' || c.type === 'ramp') {
        let H = this.hulls.get(c);
        const key = c.center[0] + c.center[1] * 3.1 + c.center[2] * 7.3 + c.yaw;
        if (!H || H.key !== key) { H = makeHull(c); H.key = key; this.hulls.set(c, H); }
        const sph = c.type === 'cylinder' ? (x, y, z) => sphereCyl(x, y, z, s.r, c, tmp, MARGIN) : (x, y, z) => sphereHull(x, y, z, s.r, H, tmp, MARGIN);
        if (s.type === SPHERE) sph(s.x, s.y, s.z);
        else if (s.type === CAPSULE) for (const t of [-1, -0.5, 0, 0.5, 1]) sph(s.x + s.R[1] * s.hh * t, s.y + s.R[4] * s.hh * t, s.z + s.R[7] * s.hh * t);
        else boxHull(s, H, tmp, MARGIN);
      }
      if (tmp.length) this._add(b, STATIC, b.id + '|c' + c.id, C, next, c);
    }
  }

  _add(A, B, key, C, next, collider) {
    const prev = this.cache.get(key), list = [];
    const fr = Math.sqrt(A.friction * B.friction), rest = Math.max(A.restitution, B === STATIC ? 0 : B.restitution);
    let impact = 0, hit = null;
    for (const t of this._tmp) {
      const c = { A, B, nx: t.nx, ny: t.ny, nz: t.nz, d: t.d, px: t.px, py: t.py, pz: t.pz, jn: 0, j1: 0, j2: 0, jp: 0, fr, rest, collider };
      c.ax = t.px - A.position[0]; c.ay = t.py - A.position[1]; c.az = t.pz - A.position[2];
      c.bx = t.px - B.position[0]; c.by = t.py - B.position[1]; c.bz = t.pz - B.position[2];
      if (c.ny > 0.5) A.grounded = true; if (c.ny < -0.5) B.grounded = true;
      // tangents
      let tx, ty, tz;
      if (Math.abs(c.nx) < 0.7) { tx = 0; ty = c.nz; tz = -c.ny; } else { tx = -c.nz; ty = 0; tz = c.nx; }
      const l = Math.hypot(tx, ty, tz); c.tx = tx / l; c.ty = ty / l; c.tz = tz / l;
      c.ux = c.ny * c.tz - c.nz * c.ty; c.uy = c.nz * c.tx - c.nx * c.tz; c.uz = c.nx * c.ty - c.ny * c.tx;
      const vn = this._rel(c, c.nx, c.ny, c.nz);
      c.vn0 = vn;
      if (-vn > impact) { impact = -vn; hit = c; }
      if (prev) for (const o of prev) {
        if (o.used || Math.abs(o.ax - c.ax) + Math.abs(o.ay - c.ay) + Math.abs(o.az - c.az) > 0.04 || o.nx * c.nx + o.ny * c.ny + o.nz * c.nz < 0.95) continue;
        o.used = true; c.jn = o.jn * 0.9;
        const fx = o.tx * o.j1 + o.ux * o.j2, fy = o.ty * o.j1 + o.uy * o.j2, fz = o.tz * o.j1 + o.uz * o.j2;
        c.j1 = fx * c.tx + fy * c.ty + fz * c.tz; c.j2 = fx * c.ux + fy * c.uy + fz * c.uz;
        break;
      }
      list.push(c); C.push(c);
    }
    next.set(key, list);
    if (hit && impact > 1.0 && hit.d > -MARGIN) {
      for (const [me, other, sg] of [[A, B, 1], [B, A, -1]]) {
        if (me === STATIC || this.time - me.lastHit < 0.08) continue;
        me.lastHit = this.time;
        const cb = me.onCollide, g = this.env.onImpact;
        if (!cb && !g) continue;
        const e = { body: me, other: other === STATIC ? null : other, collider, speed: impact, impulse: impact * me.mass, point: [hit.px, hit.py, hit.pz], normal: [hit.nx * sg, hit.ny * sg, hit.nz * sg] };
        this._events.push(() => { if (cb) this._call(cb, e); if (g) g(e); });
      }
    }
  }
  _rel(c, nx, ny, nz, pseudo) {
    const va = pseudo ? c.A.pv : c.A.velocity, wa = pseudo ? c.A.pw : c.A.angularVelocity, vb = pseudo ? c.B.pv : c.B.velocity, wb = pseudo ? c.B.pw : c.B.angularVelocity;
    const x = va[0] + wa[1] * c.az - wa[2] * c.ay - vb[0] - (wb[1] * c.bz - wb[2] * c.by);
    const y = va[1] + wa[2] * c.ax - wa[0] * c.az - vb[1] - (wb[2] * c.bx - wb[0] * c.bz);
    const z = va[2] + wa[0] * c.ay - wa[1] * c.ax - vb[2] - (wb[0] * c.by - wb[1] * c.bx);
    return x * nx + y * ny + z * nz;
  }
  _imp(c, nx, ny, nz, j, pseudo) {
    const ix = nx * j, iy = ny * j, iz = nz * j;
    if (pseudo) { applyImp(c.A, c.ax, c.ay, c.az, ix, iy, iz, c.A.pv, c.A.pw); applyImp(c.B, c.bx, c.by, c.bz, -ix, -iy, -iz, c.B.pv, c.B.pw); }
    else { applyImp(c.A, c.ax, c.ay, c.az, ix, iy, iz); applyImp(c.B, c.bx, c.by, c.bz, -ix, -iy, -iz); }
  }
  _solve(C, dt) {
    const inv = 1 / dt;
    for (const c of C) {
      const m = (x, y, z) => { const k = effMass(c.A, c.ax, c.ay, c.az, x, y, z) + effMass(c.B, c.bx, c.by, c.bz, x, y, z); return k > 0 ? 1 / k : 0; };
      c.mn = m(c.nx, c.ny, c.nz); c.m1 = m(c.tx, c.ty, c.tz); c.m2 = m(c.ux, c.uy, c.uz);
      c.bias = c.d < 0 ? c.d * inv : 0;
      if (c.vn0 < -1.0 && c.d > -MARGIN) c.bias = Math.max(c.bias, -c.rest * c.vn0);
      c.pbias = c.d > SLOP ? Math.min(3, (c.d - SLOP) * 0.25 * inv) : 0;
      if (c.jn) { this._imp(c, c.nx, c.ny, c.nz, c.jn); this._imp(c, c.tx, c.ty, c.tz, c.j1); this._imp(c, c.ux, c.uy, c.uz, c.j2); }
    }
    for (let it = 0; it < this.iterations; it++) {
      for (let i = 0; i < C.length; i++) {
        const c = C[i];
        if (c.jn > 0) {
          let j1 = c.j1 - this._rel(c, c.tx, c.ty, c.tz) * c.m1, j2 = c.j2 - this._rel(c, c.ux, c.uy, c.uz) * c.m2;
          const lim = c.fr * c.jn, l = Math.hypot(j1, j2);
          if (l > lim) { j1 *= lim / l; j2 *= lim / l; }
          this._imp(c, c.tx, c.ty, c.tz, j1 - c.j1); this._imp(c, c.ux, c.uy, c.uz, j2 - c.j2);
          c.j1 = j1; c.j2 = j2;
        }
        const j = Math.max(0, c.jn + (c.bias - this._rel(c, c.nx, c.ny, c.nz)) * c.mn);
        this._imp(c, c.nx, c.ny, c.nz, j - c.jn); c.jn = j;
      }
    }
    for (let it = 0; it < 6; it++) for (const c of C) {
      if (c.pbias <= 0) continue;
      const j = Math.max(0, c.jp + (c.pbias - this._rel(c, c.nx, c.ny, c.nz, true)) * c.mn);
      this._imp(c, c.nx, c.ny, c.nz, j - c.jp, true); c.jp = j;
    }
  }
}
