// Camera rigs: compile authored camera descriptions into f(t, scope) -> {pos, look}.
import { isVec, isKeys, spline, timedPath, track, easing, clamp, sat, lerp, smooth, add, sub, mul, mad, mix, len, dist, norm, flat, rightOf, rel, rotY, slerpDir, wrapAngle, DEG, wobble, dot } from './curve.js';

/**
 * A point source. Accepted forms:
 *   [x,y,z]                       fixed
 *   [[x,y,z], ...]                spline travelled over the shot with `ease`
 *   [[t,[x,y,z]], ...]            timed spline
 *   (t, scope) => [x,y,z]
 *   { path, ease, speed, from, to }
 *   { keys, easeIn, easeOut }
 *   { attach:'boat', offset:[r,u,f] | track, frame:'heading'|'world'|'full', part, smooth, lead }
 *   { blend:[a, b], w: track }    cross-fade two sources
 */
export function pointSource(def, dur, ease, kind = 'cam') {
  if (def === undefined || def === null) return null;
  let f;
  if (typeof def === 'function') { f = def; f = Object.assign((t, s) => def(t, s), { live: true }); return f; }
  if (isVec(def)) { const p = def.slice(); f = () => p; f.fixed = true; return f; }
  if (Array.isArray(def)) {
    if (isVec(def[0])) return pathSource(def, dur, ease);
    if (isKeys(def)) { const tp = timedPath(def, typeof ease === 'object' && !Array.isArray(ease) ? ease : {}); return Object.assign((t) => tp(t), { spline: tp.spline, timed: tp }); }
    throw new Error('bad ' + kind + ' path');
  }
  if (typeof def === 'string') return attachSource({ attach: def }, dur, ease, kind);
  if (def.attach || def.target) return attachSource(def, dur, ease, kind);
  if (def.keys) { const tp = timedPath(def.keys, def); return Object.assign((t) => tp(t), { spline: tp.spline, timed: tp }); }
  if (def.path) return pathSource(def.path, dur, def.speed ? { speed: def.speed } : def.ease ?? ease, def.from ?? 0, def.to ?? 1);
  if (def.blend) {
    const a = pointSource(def.blend[0], dur, ease, kind), b = pointSource(def.blend[1], dur, ease, kind), w = track(def.w ?? [[0, 0], [dur, 1]]);
    f = (t, s) => { const k = sat(w(t, s)); if (k <= 0) return a(t, s); if (k >= 1) return b(t, s); const A = a(t, s), B = b(t, s); if (kind === 'look' && s?._pos) { const o = s._pos; return mad(o, slerpDir(norm(sub(A, o)), norm(sub(B, o)), k), lerp(dist(A, o), dist(B, o), k)); } return mix(A, B, k); };
    f.live = a.live || b.live; f.reset = () => { a.reset?.(); b.reset?.(); };
    return f;
  }
  if (def.orbit) {
    const o = def.orbit, c = o.center, e = easing(o.ease ?? ease);
    return (t) => { const u = e(sat(t / dur)), a = lerp(o.a0, o.a1, u) * DEG, r = lerp(o.r, o.r1 ?? o.r, u), h = lerp(o.h ?? 0, o.h1 ?? o.h ?? 0, u); return [c[0] + Math.sin(a) * r, c[1] + h, c[2] - Math.cos(a) * r]; };
  }
  throw new Error('bad ' + kind + ' source');
}

function pathSource(pts, dur, ease, from = 0, to = 1) {
  const sp = spline(pts), e = easing(ease);
  const f = (t) => sp.at(lerp(from, to, e(sat(t / dur))));
  f.spline = sp; f.ease = e;
  return f;
}

function attachSource(def, dur, ease, kind) {
  const name = def.attach || def.target;
  const off = track(def.offset ?? [0, 0, 0]);
  const frame = def.frame || 'heading';
  const kPos = def.smooth ?? 0, kHead = def.turn ?? (kind === 'look' ? 3 : 2.5);
  let st = null;
  const f = (t, s) => {
    const p = s.pose(name);
    if (!p) return def.fallback ? (typeof def.fallback === 'function' ? def.fallback(t, s) : def.fallback) : s.cam.slice();
    let base = (def.part && p[def.part]) || p.position;
    let fwd = p.forward || [0, 0, 1];
    if (def.useVelocity && p.velocity && len(p.velocity) > 0.5) fwd = norm(p.velocity);
    const o = off(t, s);
    if (s._probe) return place(base, fwd, o);
    const dt = st ? t - st.t : 0;
    if (!st || dt < 0 || dt > 1 || dist(st.p, base) > (def.snap ?? 60)) st = { p: base.slice(), f: fwd.slice(), t };
    else if (dt > 0) {
      if (kPos > 0) {
        // follow with velocity feed-forward so smoothing removes jitter without lagging behind a steady mover
        const v = p.velocity || [0, 0, 0], pred = mad(st.p, v, dt * (def.feed ?? 1));
        st.p = mix(pred, base, 1 - Math.exp(-kPos * dt));
      } else st.p = base.slice();
      st.f = kHead > 0 ? norm(mix(st.f, fwd, 1 - Math.exp(-kHead * dt))) : fwd.slice();
      st.t = t;
    }
    return place(st.p, st.f, o);
  };
  const place = (b, fwd, o) => {
    if (frame === 'world') return add(b, o);
    if (frame === 'full') { const F = norm(fwd); let R = [-F[2], 0, F[0]]; R = len(R) < 1e-4 ? [1, 0, 0] : norm(R); const U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]]; return [0, 1, 2].map((i) => b[i] + R[i] * o[0] + U[i] * o[1] + F[i] * o[2]); }
    if (Array.isArray(frame)) return rel(b, frame, o[0], o[1], o[2]);
    return rel(b, fwd, o[0], o[1], o[2]);
  };
  f.live = true; f.reset = () => { st = null; };
  return f;
}

/** Compile the camera half of a shot. */
export function compileRig(sh) {
  const dur = sh.dur;
  let cam = pointSource(sh.cam, dur, sh.speed ? { speed: sh.speed } : sh.ease, 'cam');
  let look;
  if (sh.look === 'ahead' || (sh.look && sh.look.ahead !== undefined)) {
    const L = sh.look === 'ahead' ? {} : sh.look, la = L.ahead ?? 0.6, lift = track(L.lift ?? 0), side = track(L.side ?? 0), far = L.far ?? 30;
    look = (t, s) => { const a = cam(Math.max(0, t - la * 0.5), s), b = cam(Math.min(dur, t + la), s); let d = sub(b, a); if (len(d) < 1e-3) d = sub(cam(dur, s), cam(Math.max(0, dur - la), s)); d = norm(d); const p = cam(t, s), r = rightOf(d); return add(mad(mad(p, d, far), r, side(t, s)), [0, lift(t, s), 0]); };
    look.live = cam.live;
  } else look = pointSource(sh.look, dur, sh.lookEase ?? sh.ease, 'look');
  if (!cam) throw new Error(`shot '${sh.id}' has no camera`);
  if (!look) look = (t, s) => add(cam(t, s), [0, 0, -10]);

  const T = (k) => (sh[k] === undefined ? null : track(sh[k], sh.interp?.[k] || 'smooth'));
  const R = {
    cam, look, live: !!(cam.live || look.live),
    fov: T('fov'), focal: T('focal'), roll: T('roll'), exposure: T('exposure'), aperture: T('aperture'), shutter: T('shutter'), near: T('near'),
    frame: T('frame'), shake: T('shake'),
    focus: null,
  };
  // focus: metres | 'look' | [x,y,z] | actor name | {attach} | track
  const fo = sh.focus;
  if (fo !== undefined) {
    if (fo === 'look' || fo === 'auto') R.focus = (t, s, p, l) => dist(p, l);
    else if (isVec(fo) || typeof fo === 'string' || (fo && fo.attach)) { const src = pointSource(typeof fo === 'string' ? { attach: fo } : fo, dur, sh.ease, 'look'); R.focus = (t, s, p, l) => Math.max(0.1, dot(sub(src(t, s), p), norm(sub(l, p)))); }
    else if (typeof fo === 'function') R.focus = fo;
    else { const tr = track(fo); R.focus = (t, s) => tr(t, s); }
  }
  R.reset = () => { cam.reset?.(); look.reset?.(); };
  R.eval = (t, s) => {
    let pos = cam(t, s);
    if (sh.clampY) pos = sh.clampY(pos, t, s);
    s._pos = pos;
    const l = look(t, s);
    return { pos, look: l };
  };
  return R;
}

/** Convert a rig sample into camera angles. `frame` shifts the subject in the frame: [x, y] in -1..1 (x right, y up). */
export function aim(pos, look, fov, aspect, frame, prevYaw = 0) {
  const d = sub(look, pos), l = len(d) || 1, h = Math.hypot(d[0], d[2]);
  let yaw = h / l < 1e-4 ? prevYaw : Math.atan2(-d[0], -d[2]);
  let pitch = Math.asin(clamp(d[1] / l, -1, 1));
  if (frame) {
    const th = Math.tan((fov * DEG) / 2);
    yaw += Math.atan(frame[0] * th * aspect) / Math.max(0.3, Math.cos(pitch));
    pitch -= Math.atan(frame[1] * th);
  }
  return { yaw, pitch };
}

export function shakeAt(t, amp, seed = 1, freq = 1) {
  const q = t * freq;
  return [wobble(q * 1.3, seed) * amp, wobble(q * 1.1, seed + 3) * amp * 0.8, wobble(q * 0.9, seed + 7) * amp * 0.6];
}
