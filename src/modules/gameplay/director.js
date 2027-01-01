import { SLOW_KEY } from './keymap.js';
// DIRECTOR: lens controls, smoothed dolly camera, keyframed spline moves.
import { clamp, lerp, damp, v3, wrapAngle, makeSpline, store, catmullRom } from './util.js';

export const LETTERBOX = [[0, '关', 'Off'], [1.85, '1.85:1', ''], [2.39, '2.39:1', ''], [2.76, '2.76:1', ''], [4 / 3, '4:3', ''], [1, '1:1', '']];

export function createDirector(G) {
  const { ctx, input, fx } = G, cam = ctx.camera;
  const S = {
    speed: 12, smoothing: 0.6, keys: [], duration: 12, loop: false, ease: true, playing: false, t: 0, autoFocus: false,
    hideOnPlay: true, vel: [0, 0, 0], tYaw: 0, tPitch: 0, focusTarget: null, afT: 0, spline: null, showPath: false, saved: null,
  };
  const stored = ctx.isCapture ? null : store('director');
  if (stored && Array.isArray(stored.keys)) { S.keys = stored.keys.filter((k) => k && Array.isArray(k.position)); S.duration = stored.duration || 12; S.loop = !!stored.loop; }
  const persist = () => { if (!ctx.isCapture) store('director', { keys: S.keys, duration: S.duration, loop: S.loop }); };

  const grab = () => ({ position: cam.position.slice(), yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, focal: cam.focalLength, focus: cam.focusDistance, aperture: cam.aperture, exposure: cam.exposure });
  function changed() { S.spline = null; persist(); layer?.invalidate(); G.ui?.refresh('director'); }

  function addKey(k = grab()) { S.keys.push({ ...grab(), ...k }); changed(); return S.keys.length - 1; }
  function removeKey(i = S.keys.length - 1) { if (i >= 0 && i < S.keys.length) { S.keys.splice(i, 1); changed(); } }
  function updateKey(i) { if (S.keys[i]) { S.keys[i] = grab(); changed(); } }
  function clearKeys() { stop(); S.keys = []; changed(); }
  function gotoKey(i) { const k = S.keys[i]; if (!k) return; stop(); applyKey(k); sync(); cam.cut = true; }
  function applyKey(k) {
    cam.position = k.position.slice(); cam.yaw = k.yaw; cam.pitch = k.pitch; cam.roll = k.roll;
    cam.focalLength = k.focal; cam.focusDistance = k.focus; cam.aperture = k.aperture; cam.exposure = k.exposure;
    S.focusTarget = null;
  }
  function sync() { S.tYaw = cam.yaw; S.tPitch = cam.pitch; S.vel = [0, 0, 0]; }

  function build() {
    if (S.spline) return S.spline;
    const K = S.keys; if (K.length < 2) return null;
    let yaw = K[0].yaw;
    const ch = K.map((k, i) => { yaw = i ? yaw + wrapAngle(k.yaw - yaw) : k.yaw; return [yaw, k.pitch, k.roll, Math.log(k.focal), Math.log(Math.max(0.1, k.focus)), k.aperture, k.exposure]; });
    const path = makeSpline(K.map((k) => k.position), { closed: S.loop && K.length > 2 });
    // Mix arc length with uniform spacing so that pure pans (no translation) still get time.
    S.spline = { path, ch, closed: S.loop && K.length > 2 };
    return S.spline;
  }
  function sample(u) {
    const sp = build(); if (!sp) return null;
    u = clamp(u, 0, 1);
    const e = S.ease && !sp.closed ? lerp(u, u * u * (3 - 2 * u), 0.8) : u;
    const s = lerp(sp.path.param(e), e * sp.path.segs, 0.35);
    const c = catmullRom(sp.ch, s / sp.path.segs, sp.closed);
    return { position: sp.path.atParam(s), yaw: c[0], pitch: c[1], roll: c[2], focal: Math.exp(c[3]), focus: Math.exp(c[4]), aperture: Math.max(0, c[5]), exposure: c[6] };
  }
  function play(from = 0) {
    if (S.keys.length < 2) { G.toast(['至少需要两个关键帧', 'Two keyframes are needed']); return false; }
    S.spline = null; S.playing = true; S.t = from; S.focusTarget = null;
    applyKey(sample(from)); cam.cut = true;
    if (S.hideOnPlay) G.ui?.setPanelHidden(true);
    layer && (layer.enabled = false);
    G.ui?.refresh('director');
    ctx.events.emit('gameplay:playback', { playing: true });
    return true;
  }
  function stop() {
    if (!S.playing) return;
    S.playing = false; sync();
    G.ui?.setPanelHidden(false);
    if (layer) layer.enabled = S.showPath;
    G.ui?.refresh('director');
    ctx.events.emit('gameplay:playback', { playing: false });
  }
  function seek(u) { const k = sample(u); if (k) { S.t = u; applyKey(k); sync(); } }

  let layer = null;
  function setShowPath(on) {
    S.showPath = on;
    if (on && !layer) layer = ctx.debug.layer('gameplay.path', (L) => {
      const sp = build();
      if (sp) { const pts = []; for (let i = 0; i <= 120; i++) pts.push(sample(i / 120).position); L.path(pts, [1, 0.75, 0.3]); }
      for (const k of S.keys) {
        const c = Math.cos(k.pitch), f = [-Math.sin(k.yaw) * c, Math.sin(k.pitch), -Math.cos(k.yaw) * c];
        L.cross(k.position, 0.4, [1, 0.9, 0.6]); L.line(k.position, v3.mad(k.position, f, 2), [0.9, 0.5, 0.2]);
      }
    }, { onTop: true });
    if (layer) { layer.enabled = on && !S.playing; layer.invalidate(); }
  }

  async function focusAt(u, v, { instant = false, quiet = false } = {}) {
    const d = await fx.depthAt(u, v);
    if (G.mode !== 'director') return null;
    const dist = clamp(isFinite(d) ? d : 5000, 0.15, 5000);
    if (!cam.aperture && !quiet) cam.aperture = 2.8;
    if (instant) { cam.focusDistance = dist; S.focusTarget = null; } else S.focusTarget = dist;
    if (!quiet) G.ui?.focusMark(u, v, dist);
    return dist;
  }

  function update(dt) {
    if (S.playing) {
      if (input.moving()) { stop(); return; }
      S.t += dt / Math.max(0.5, S.duration);
      if (S.t >= 1) { if (S.loop) { S.t %= 1; if (S.keys.length <= 2) cam.cut = true; } else { S.t = 1; applyKey(sample(1)); stop(); return; } }
      applyKey(sample(S.t));
      return;
    }
    // someone else moved the camera
    if (Math.abs(wrapAngle(cam.yaw - (S.lastYaw ?? cam.yaw))) > 1e-4 || Math.abs(cam.pitch - (S.lastPitch ?? cam.pitch)) > 1e-4) sync();
    S.tYaw -= input.lookX * (cam.fov / 55);
    S.tPitch = clamp(S.tPitch - input.lookY * (cam.fov / 55), -1.55, 1.55);
    const lam = lerp(30, 1.5, Math.pow(S.smoothing, 0.7));
    cam.yaw = damp(cam.yaw, S.tYaw, lam, dt); cam.pitch = damp(cam.pitch, S.tPitch, lam, dt);
    S.lastYaw = cam.yaw; S.lastPitch = cam.pitch;
    if (input.wheel) { S.speed = clamp(S.speed * Math.pow(0.85, input.wheel), 0.1, 1000); G.ui?.refresh('director'); }
    const f = cam.forward, r = cam.right;
    const ax = input.axis('KeyA', 'KeyD'), az = input.axis('KeyS', 'KeyW'), ay = (input.down('KeyE') ? 1 : 0) - (input.down('KeyQ', 'KeyC') ? 1 : 0);
    const sp = S.speed * (input.down('ShiftLeft', 'ShiftRight') ? 4 : 1) * (input.down(SLOW_KEY) ? 0.2 : 1);
    const a = 1 - Math.exp(-lam * 0.8 * dt);
    for (let i = 0; i < 3; i++) { const t = (f[i] * az + r[i] * ax + (i === 1 ? ay : 0)) * sp; S.vel[i] += (t - S.vel[i]) * a; cam.position[i] += S.vel[i] * dt; }

    if (S.autoFocus && (S.afT -= dt) <= 0) { S.afT = 0.25; focusAt(0.5, 0.5, { quiet: true }); }
    if (S.focusTarget !== null) {
      const l = damp(Math.log(cam.focusDistance), Math.log(S.focusTarget), 7, dt);
      cam.focusDistance = Math.exp(l);
      if (Math.abs(l - Math.log(S.focusTarget)) < 0.005) { cam.focusDistance = S.focusTarget; S.focusTarget = null; }
    }
  }

  return Object.assign(S, {
    update, addKey, removeKey, updateKey, clearKeys, gotoKey, play, stop, seek, sample, focusAt, setShowPath, persist,
    sync() { sync(); S.lastYaw = cam.yaw; S.lastPitch = cam.pitch; },
    setLoop(v) { S.loop = !!v; changed(); },
    setLetterbox(a) { S.letterbox = a; fx.setLetterbox(a); },
    reset() { Object.assign(cam, { fov: 55, roll: 0, exposure: 0, aperture: 0, focusDistance: 20, shutter: 0 }); S.focusTarget = null; S.autoFocus = false; this.setLetterbox(0); G.ui?.refresh('director'); },
    load(keys, o = {}) { S.keys = keys.map((k) => { const c = { ...grab(), ...k }; if (k.target) { const d = v3.norm(v3.sub(k.target, k.position)); c.yaw = Math.atan2(-d[0], -d[2]); c.pitch = Math.asin(d[1]); delete c.target; } return c; }); if (o.duration) S.duration = o.duration; if (o.loop !== undefined) S.loop = !!o.loop; changed(); },
    enter() {
      if (S.saved) Object.assign(cam, S.saved); else { cam.roll = 0; }
      if (ctx.world.interior > 0.5 && S.speed > 6) S.speed = 3; else if (ctx.world.interior < 0.5 && S.speed <= 3) S.speed = 12;
      this.sync();
      if (S.letterbox) fx.setLetterbox(S.letterbox);
      if (S.showPath) setShowPath(true);
    },
    exit() {
      stop();
      S.saved = { fov: cam.fov, roll: cam.roll, exposure: cam.exposure, aperture: cam.aperture, focusDistance: cam.focusDistance, shutter: cam.shutter };
      Object.assign(cam, { roll: 0, exposure: 0, aperture: 0, shutter: 0 });
      fx.setLetterbox(0);
      if (layer) layer.enabled = false;
    },
  });
}
