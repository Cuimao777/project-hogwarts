// `physics` service: compact rigid-body simulation for props, debris and floating objects.
import { PhysicsWorld } from './world.js';

export default {
  id: 'water-physics',
  order: 25, // early, so interior and grounds authors can add bodies during their own init
  init(ctx) {
    const { collision, terrain, plan, events } = ctx;
    let lastSplash = 0;
    const W = new PhysicsWorld({
      collision,
      heightAt: (x, z) => terrain.heightAt(x, z),
      isHole: (x, y, z) => terrain.isHole(x, y, z),
      water: () => ctx.services.get('water'),
      isInterior: (p) => { const r = plan.roomAt(p[0], p[1], p[2]); return !!r && !r.outdoor && !/harbou?r/.test(r.id + (r.kind || '')); },
      windAt: (p) => ctx.world.windAt(p),
      onSplash: (e) => {
        const strength = Math.min(2, 0.3 + e.speed * 0.15 * Math.min(2, 0.5 + e.radius * 2));
        try { ctx.services.get('water')?.disturb?.({ position: e.position, radius: Math.max(0.5, e.radius * 3), strength }); } catch {}
        events.emit('physics:splash', { position: e.position, speed: e.speed, radius: e.radius, body: e.body });
        if (W.time - lastSplash > 0.15) {
          lastSplash = W.time;
          events.emit('fx:burst', { kind: 'splash', position: e.position, scale: Math.min(2, 0.5 + e.radius * 2) });
          events.emit('audio:play', { name: 'splash', position: e.position, volume: Math.min(1, strength * 0.6) });
        }
      },
      onImpact: (e) => { if (e.speed > 2.5) events.emit('physics:impact', { position: e.point, normal: e.normal, speed: e.speed, body: e.body, other: e.other }); },
      onError: (e) => ctx.error(e),
    });
    this.W = W;

    const api = {
      world: W,
      addBody: (o) => W.addBody(o),
      removeBody: (b) => W.removeBody(b),
      getBody: (id) => W.get(id),
      list: () => W.bodies.slice(),
      count: () => W.bodies.length,
      clear: (f) => W.clear(f),
      /** impulse(body, [x,y,z] in N*s, worldPoint?) */
      impulse: (b, v, at) => W.impulse(b, v, at),
      applyImpulse: (b, v, at) => W.impulse(b, v, at),
      angularImpulse: (b, t) => W.angularImpulse(b, t),
      applyForce: (b, f, at) => W.applyForce(b, f, at),
      setVelocity: (b, v, w) => W.setVelocity(b, v, w),
      setAngularVelocity: (b, w) => W.setVelocity(b, null, w),
      setTransform: (b, p, q) => W.setTransform(b, p, q),
      setPosition: (b, p) => W.setTransform(b, p),
      setRotation: (b, q) => W.setTransform(b, null, q),
      teleport: (b, p, q) => W.setTransform(b, p, q),
      setKinematic: (b, on = true) => W.setKinematic(b, on),
      moveKinematic: (b, p, q) => W.moveKinematic(b, p, q),
      setKinematicTarget: (b, p, q) => W.moveKinematic(b, p, q),
      hold: (b, target, o) => W.hold(b, target, o),
      setHeld: (b, on, target, o) => W.setHeld(b, on, target, o),
      setTarget: (b, p, q) => W.setTarget(b, p, q),
      setHoldTarget: (b, p, q) => W.setTarget(b, p, q),
      release: (b, v) => W.release(b, v),
      setMass: (b, m) => W.setMass(b, m),
      setGravityScale: (b, g) => W.setGravityScale(b, g),
      wake: (b) => W.wake(b),
      sleep: (b) => W.sleep(b),
      getMatrix: (b, out) => W.getMatrix(b, out),
      query: (p, r) => W.query(p, r),
      raycast: (o, d, max, f) => W.raycast(o, d, max, f),
      explode: (p, r, s) => W.explode(p, r, s),
      addField: (o) => W.addField(o),
      settle: (s) => W.settle(s),
      findByItem: (item) => W.bodies.find((b) => b.item === item || (item && (b.item === item.id || b.userData === item))) || null,
      get gravity() { return W.gravity; }, set gravity(g) { W.gravity = g; for (const b of W.bodies) W.wake(b); },
      get enabled() { return W.enabled; }, set enabled(v) { W.enabled = !!v; },
      stats: W.stats,
    };
    ctx.services.provide('physics', api);

    // Other teams' gusts nudge light bodies too.
    events.on('wind:gust', (e) => {
      if (!e || e.source === 'magic' || !e.position || !W.bodies.length) return;
      W.addField({ type: e.direction ? 'directional' : 'radial', position: e.position, radius: e.radius || 10, direction: e.direction, strength: Math.min(12, (e.strength || 5) * 0.8), lift: 2, life: Math.min(6, e.life || 2) });
    });

    ctx.stats('physicsBodies', () => W.bodies.length);
    ctx.stats('physicsAwake', () => W.stats.awake);
    ctx.control('gravity', { type: 'range', label: 'Gravity (m/s²)', min: 0, max: 25, step: 0.1, get: () => api.gravity, set: (v) => (api.gravity = v) });
    ctx.control('enabled', { type: 'toggle', label: 'Physics simulation', get: () => W.enabled, set: (v) => (W.enabled = !!v) });
    ctx.control('wakeAll', { type: 'button', label: 'Wake all bodies', action: () => W.bodies.forEach((b) => W.wake(b)) });
    ctx.debug.layer('physics', (L) => {
      for (const b of W.bodies) {
        const c = b.asleep ? [0.3, 0.5, 1] : b.held ? [1, 0.8, 0.2] : b.kinematic ? [1, 0.4, 0.2] : [0.3, 1, 0.5], s = b.s, R = s.R, p = b.position;
        const T = (x, y, z) => [p[0] + R[0] * x + R[1] * y + R[2] * z, p[1] + R[3] * x + R[4] * y + R[5] * z, p[2] + R[6] * x + R[7] * y + R[8] * z];
        if (s.type === 0) L.sphere(p, s.r, c);
        else if (s.type === 2) { L.sphere(T(0, s.hh, 0), s.r, c); L.sphere(T(0, -s.hh, 0), s.r, c); for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) L.line(T(x * s.r, s.hh, z * s.r), T(x * s.r, -s.hh, z * s.r), c); }
        else {
          const P = [...Array(8)].map((_, i) => T(i & 1 ? s.hx : -s.hx, i & 2 ? s.hy : -s.hy, i & 4 ? s.hz : -s.hz));
          for (let i = 0; i < 8; i++) for (const k of [1, 2, 4]) if (!(i & k)) L.line(P[i], P[i | k], c);
        }
      }
    }, { onTop: true, dynamic: true });
  },
  update(dt) { this.W.update(dt); },
};
