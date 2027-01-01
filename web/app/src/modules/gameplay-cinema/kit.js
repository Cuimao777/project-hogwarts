// Authoring helpers handed to every film builder.
import * as C from './curve.js';

export function makeKit(ctx, S, world) {
  const P = ctx.plan, T = ctx.terrain, E = ctx.engine;
  const K = {
    ...C, ctx, plan: P, S,
    /** Availability: a service name, 'room:<id>' or 'svc.method'. */
    has(n) {
      if (n.startsWith('room:')) return S.built(n.slice(5));
      const [s, m] = n.split('.'); return S.has(s, m);
    },
    gy: (x, z) => T.heightFast(x, z),
    /** [x, ground + h, z], never below the lake. */
    G: (x, z, h = 1.7) => [x, Math.max(P.waterLevel || 0, T.heightFast(x, z)) + h, z],
    view: (name) => E.viewpoints.get(name) || P.viewpoints[name] || null,
    anchor: (id) => P.anchor(id)?.pos?.slice() || null,
    /** Local frame of a room: (x, y, z) -> world. */
    room(id) { const r = P.room(id); return r ? (x, y, z) => P.toWorld(r, x, y, z) : (x, y, z) => [x, y, z]; },
    /** Frame of a window: d metres outward, s sideways, y up from its centre. */
    window(id) { const w = P.window(id), n = w.normal; return (d, s = 0, y = 0) => [w.pos[0] + n[0] * d + n[2] * s, w.pos[1] + y, w.pos[2] + n[2] * d - n[0] * s]; },
    /** Hour at which the sun has elevation `deg` degrees. */
    sun: (deg, evening = true, season = 'autumn') => world.hourForSun(Math.sin(deg * C.DEG), evening, season),
    sunDir(hour, season = 'autumn') { const W = ctx.world, h = W.hour, s = W.season; W.hour = hour; W.season = typeof season === 'number' ? season : { spring: 0.125, summer: 0.375, autumn: 0.625, winter: 0.875 }[season]; W._celestial(); const d = W.sunDir.slice(); W.hour = h; W.season = s; W._celestial(); return d; },
    /** Camera position `d` from target at compass bearing `az` and height offset `h`. */
    around: (c, az, d, h = 0) => { const v = C.bearing(az); return [c[0] + v[0] * d, c[1] + h, c[2] + v[2] * d]; },
    /** Keep a path above the terrain. */
    clear: (pts, m = 3) => pts.map((p) => [p[0], Math.max(p[1], Math.max(0, T.heightFast(p[0], p[2])) + m), p[2]]),
    /** Shorten a straight move that would run into colliders. */
    fit(a, b, margin = 0.5) {
      const d = C.sub(b, a), L = C.len(d); if (L < 1e-3 || !ctx.collision) return b;
      const hit = ctx.collision.raycast(a, C.mul(d, 1 / L), L + margin, { terrain: false });
      return hit ? C.mad(a, C.mul(d, 1 / L), Math.max(0, hit.distance - margin)) : b;
    },
    castle: [30, 115, -20],
  };
  return K;
}
