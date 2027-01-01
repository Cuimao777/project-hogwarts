// Shared vocabulary for the films.
import { add, sub, mul, mad, mix, norm, flat, rightOf, rel, bearing, lerp, clamp, sat, smooth, DEG, dist, len, track, slerpDir, spline, easing } from '../curve.js';

export const CASTLE = [25, 112, -15];

/** Compass bearing from a to b, degrees. */
export const bearingTo = (a, b) => Math.atan2(b[0] - a[0], -(b[2] - a[2])) / DEG;

/** Signed shortest turn from bearing a to b, degrees. */
export const angleDiff = (a, b) => ((((b - a) % 360) + 540) % 360) - 180;

/** Look target placing `subject` with a given pitch (degrees) regardless of distance. */
export const lookPitch = (from, toward, pitch, yawOff = 0) => mad(from, bearing(bearingTo(from, toward) + yawOff, pitch), 500);

/** Multi-stroke lightning that reads on film. */
export const STROKES = [[0, 0.55, 0.07], [0.13, 1.0, 0.12], [0.34, 0.45, 0.08], [0.46, 0.85, 0.16], [0.75, 0.3, 0.35]];
export const STROKES_SHORT = [[0, 0.7, 0.06], [0.11, 1.0, 0.14], [0.36, 0.5, 0.25]];

/** A slow dolly described in the frame of a viewpoint. */
export function dolly(K, view, { from = [0, 0, 0], to = [0, 0, 4], look0 = [0, 0, 0], look1 = [0, 0, 0], fit = false } = {}) {
  const v = typeof view === 'string' ? K.view(view) : view;
  if (!v) return null;
  const f = flat(sub(v.target, v.position));
  const a = rel(v.position, f, ...from); let b = rel(v.position, f, ...to);
  if (fit) b = K.fit(a, b, 0.6);
  return { cam: [a, b], look: [rel(v.target, f, ...look0), rel(v.target, f, ...look1)] };
}

/** Yaw (atan2(x, z)) facing from a to b. */
export const yawTo = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);

/** The same motion the rig gives a plain path, as a function, for staging against it. */
export function mover(pts, dur, ease = 'glide') {
  if (typeof pts[0] === 'number') return () => pts;
  const sp = spline(pts), e = easing(ease);
  return (t) => sp.at(e(sat(t / dur)));
}

/**
 * A rig that rides with a live actor. `off` is [right, up, forward] in the actor's smoothed heading frame
 * (or a fixed world direction). `aim` offsets the look point; `toward` pulls the gaze toward a landmark.
 */
export function ride(name, { off, aim = [0, 0, 0], frame, toward, pull = 0, turn = 1.5, minY } = {}) {
  const O = track(off), A = track(aim), W = track(pull);
  const state = (t, s) => {
    const p = s.pose(name); if (!p) return null;
    const key = '_ride_' + name;
    let st = s.data[key];
    const f = flat(p.velocity && len(p.velocity) > 1 ? p.velocity : p.forward);
    if (!st || t < st.t || t - st.t > 1) st = s.data[key] = { t, f };
    else if (t > st.t && !s._probe) { st.f = flat(mix(st.f, f, 1 - Math.exp(-turn * (t - st.t)))); st.t = t; }
    return { p: p.position, f: frame || st.f };
  };
  return {
    cam: (t, s) => { const r = state(t, s); if (!r) return s.cam.slice(); const c = rel(r.p, r.f, ...O(t)); if (minY !== undefined) c[1] = Math.max(minY, c[1]); return c; },
    look: (t, s) => {
      const r = state(t, s); if (!r) return mad(s.cam, s.fwd, 10);
      const l = rel(r.p, r.f, ...A(t)), w = W(t);
      if (!toward || w <= 0) return l;
      const c = s._pos || rel(r.p, r.f, ...O(t));
      return mad(c, slerpDir(norm(sub(l, c)), norm(sub(toward, c)), w), dist(c, l));
    },
  };
}

/** Cue for an owl that crosses the view at time `t`. Offsets and `dir` are [right, up, forward] in the view frame. */
export function owlPass(t, camAt, lookAt, o = {}) {
  const lead = Math.min(t, o.lead ?? 1.2), sp = o.speed || 12;
  const fn = (s) => {
    const c = camAt(t), v = norm(sub(lookAt(t), c)), f = flat(v), r = rightOf(f), slope = v[1] / Math.max(0.2, Math.hypot(v[0], v[2]));
    const at = (x, y, z) => rel(c, f, x, y + z * slope, z);
    const near = at(o.r ?? 0, o.u ?? 1.5, o.f ?? 8);
    const d = o.dir || [1, 0, 0.3];
    const dir = norm([r[0] * d[0] + f[0] * d[2], d[1], r[2] * d[0] + f[2] * d[2]]);
    s.owl({ spawn: true, species: o.species || 'snowy', near, dir, target: o.target ? at(...o.target) : undefined, speed: sp, lead: Math.max(0.5, sp * lead), scale: o.scale || 1.5, carry: o.carry }, o.light ? 'owl' : undefined);
    if (o.light) s.light({ position: near, color: [0.75, 0.85, 1], intensity: o.light, radius: 6, follow: (q) => { const p = q.pose('owl')?.position; return p && add(mad(p, norm(sub(q.cam, p)), 2), [0, 1.2, 0]); } });
    if (o.hoot) s.sound('owl', { volume: 0.5, delay: lead + 0.6 });
  };
  return o.name ? [t - lead, o.name, fn] : [t - lead, fn];
}

export const NIGHT_LAKE = {
  time: 21.2, season: 'autumn',
  weather: { base: 'starry', cloudCover: 0.14, cloudDensity: 0.5, fog: 0.03, mist: 0.08, wind: 0.1, starBoost: 2.4, moonBoost: 0.8 },
  water: { leaves: 0, mist: 0.2, waves: 0.7 },
  lights: { castle: { share: 0.92, level: 1 } },
  controls: { 'castle.glow': 1.5 },
};
