import { SLOW_KEY } from './keymap.js';
import { getLang, setLang } from '../../i18n/lang.js';
// Gameplay core: mode state machine, input routing, public service.
import { clamp, v3, m4, call, has, val, store, camToPlanYaw, camYawTo, warnOnce } from './util.js';
import { MODES, weatherName, seasonName, placeName } from './names.js';
import { createServices } from './services.js';
import { createPhysics } from './physics.js';
import { createPlaces } from './places.js';
import { createWalker } from './walk.js';
import { createInteraction } from './interaction.js';
import { createFreeCam, createBroomFlight } from './fly.js';
import { createOwlMode } from './owl.js';
import { createCinematic } from './cinematic.js';
import { createDirector } from './director.js';
import { createTimelapse } from './timelapse.js';
import { createSandbox } from './sandbox.js';
import { createFx } from './fx.js';
import { createBroom } from './broom.js';
import { createUI } from './ui/index.js';

const ALIASES = {
  cine: 'cinematic', cinema: 'cinematic', tour: 'cinematic', auto: 'cinematic', 1: 'cinematic',
  walk: 'explore', walking: 'explore', fps: 'explore', firstperson: 'explore', exploration: 'explore', 2: 'explore',
  broom: 'fly', flying: 'fly', flight: 'fly', broomstick: 'fly', 3: 'fly',
  freecam: 'free', freecamera: 'free', noclip: 'free', ghost: 'free', spectator: 'free',
  owls: 'owl', 4: 'owl', photo: 'director', camera: 'director', 5: 'director',
  lapse: 'timelapse', time: 'timelapse', 6: 'timelapse', frozen: 'freeze', pause: 'freeze', 7: 'freeze',
  sand: 'sandbox', god: 'sandbox', 8: 'sandbox',
};
export function normMode(n) {
  const k = String(n ?? '').toLowerCase().replace(/[\s_\-]/g, '');
  if (k === 'free' || MODES.some((m) => m.id === k)) return k;
  return ALIASES[k] || null;
}
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'KeyC', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
const TOOL_MODES = new Set(['director', 'timelapse', 'sandbox']);
const VIEWS = ['establishing', 'lake', 'lake_low', 'aerial', 'west', 'front', 'gorge', 'courtyard', 'great_hall', 'library', 'gryffindor_common', 'slytherin_common', 'ravenclaw_common', 'hufflepuff_common', 'pitch', 's1_reveal', 's5_year', 'far_peak'];

export async function createGame(ctx) {
  const E = ctx.engine, cam = ctx.camera, clock = ctx.clock, W = ctx.world, params = ctx.params;
  const wantMode = params.get('mode');
  const uiAllowed = !ctx.isCapture || params.has('ui') || !!wantMode;

  const G = {
    ctx, mode: null, submode: null, resumeMode: null, resumeSub: null, active: false, inspected: null, ui: null, broom: null,
    settings: Object.assign({ sensitivity: 1, invertY: false, stairAssist: true, whispers: true, autoLock: true, hints: true }, ctx.isCapture ? {} : store('settings') || {}),
  };
  G.saveSettings = () => { if (!ctx.isCapture) store('settings', G.settings); };

  // ------------------------------------------------------------ input facade
  const raw = ctx.input.raw;
  const virt = new Set();
  const I = (G.input = {
    lookX: 0, lookY: 0, wheel: 0, blocked: false, extraX: 0, extraY: 0,
    down: (...c) => !I.blocked && c.some((k) => raw.keys.has(k) || virt.has(k)),
    // analogue stick (touch): x right, y forward
    stickX: 0, stickY: 0, extraWheel: 0,
    axis: (neg, pos) => { const d = (I.down(pos) ? 1 : 0) - (I.down(neg) ? 1 : 0); if (d || I.blocked || !(I.stickX || I.stickY)) return d; const a = (k) => (k === 'KeyW' ? I.stickY : k === 'KeyS' ? -I.stickY : k === 'KeyD' ? I.stickX : k === 'KeyA' ? -I.stickX : 0); return a(pos) || -a(neg); },
    moving: () => I.down('KeyW', 'KeyA', 'KeyS', 'KeyD') || (!I.blocked && Math.hypot(I.stickX, I.stickY) > 0.5),
    hold(code, on = true) { if (code === 'ControlLeft' || code === 'ControlRight') code = SLOW_KEY; /* legacy automation alias */ if (on) virt.add(code); else virt.delete(code); },
    look(dx, dy) { I.extraX += dx; I.extraY += dy; },
  });
  let dragDist = 0, dragBtn = -1;

  G.svc = createServices(ctx);
  G.phys = createPhysics(ctx, G.svc);
  G.places = createPlaces(ctx, G.svc, G.phys);
  G.fx = createFx(ctx);
  const svc = G.svc;

  const timers = [];
  G.after = (s, fn) => timers.push({ t: s, fn });
  G.toast = (t, o) => G.ui?.toast(t, o);
  G.fadeThrough = (fn) => G.fx.through(fn, 0.3, 0.5);

  G.free = createFreeCam(G);
  G.walker = createWalker(G);
  G.interaction = createInteraction(G);
  G.flight = createBroomFlight(G);
  G.owl = createOwlMode(G);
  G.cinematic = createCinematic(G);
  G.director = createDirector(G);
  G.timelapse = createTimelapse(G);
  G.sandbox = createSandbox(G);

  const ctrlFor = (mode, sub) => ({ cinematic: G.cinematic, explore: G.walker, fly: sub === 'free' ? G.free : G.flight, owl: G.owl, director: G.director, timelapse: G.timelapse, freeze: G.free, sandbox: G.sandbox })[mode];

  // ------------------------------------------------------------ broom (lazy in dormant captures)
  let broomP = null;
  const ensureBroom = () => (broomP ||= createBroom(ctx).then((b) => { G.broom = b; b.batch.owner = ctx.id; if (G.mode === 'fly' && G.submode === 'broom') G.flight.show(true); return b; }).catch((e) => { console.warn('[gameplay] broom unavailable:', e); return null; }));
  if (!ctx.isCapture || normMode(wantMode) === 'fly') await ensureBroom();
  if (uiAllowed) G.fx.ensure();

  // ------------------------------------------------------------ controllers registered with the engine
  // Gameplay steps inside module update (after the world moved, before platform deltas are cleared),
  // so the registered controllers are markers that let other modules see and pre-empt ownership.
  let claiming = false;
  const marker = { update() {}, gameplay: true };
  ctx.registerController('gameplay', marker);
  G.claimController = () => {
    if (E.activeController === marker) return;
    claiming = true; try { ctx.setController('gameplay'); } finally { claiming = false; }
  };
  G.external = false;
  ctx.events.on('controller:changed', (e) => {
    if (claiming || !G.active) return;
    if (e.name === 'gameplay') { G.external = false; return; }
    // Another module took the camera.
    G.external = true;
    if (G.mode === 'cinematic' && G.cinematic.external) return;
    syncMagic();
  });

  // ------------------------------------------------------------ magic gating
  function magicWanted() {
    if (!G.active || clock.frozen || G.external) return false;
    if (G.ui?.modal) return false;
    if (G.mode === 'explore') return G.walker.state !== 'follow' && G.walker.state !== 'ride';
    return G.mode === 'fly';
  }
  function syncMagic() { if (G.active) svc.magic.setEnabled(magicWanted()); }
  G.syncMagic = syncMagic;

  // ------------------------------------------------------------ pointer lock
  const wantsLock = () => G.settings.autoLock && !ctx.isCapture && (G.mode === 'explore' || (G.mode === 'fly' && G.submode === 'broom') || G.mode === 'owl');
  G.lock = () => { if (!ctx.isCapture && !G.touch) ctx.input.lockPointer(); };
  G.unlock = () => ctx.input.unlockPointer();
  let hadLock = false;
  G.suspendLock = () => { if (raw.mouse.locked) { hadLock = true; G.unlock(); } };
  G.restoreLock = () => { if (hadLock && wantsLock() && !G.ui?.modal) G.lock(); hadLock = false; };

  // ------------------------------------------------------------ mode switching
  function ensureUI() {
    if (!G.ui && uiAllowed) {
      if (ctx.isCapture && ctx.ui.root) ctx.ui.root.style.display = '';
      G.ui = createUI(G);
    }
    return G.ui;
  }
  function activate() {
    if (G.active) return;
    G.active = true;
    ensureUI();
  }

  let internalFreeze = false;
  const setFrozen = (f) => { internalFreeze = true; try { clock.freeze(f); } finally { internalFreeze = false; } };

  function leave(next, suspend) {
    const c = ctrlFor(G.mode, G.submode);
    if (G.mode === 'explore') { G.interaction.clear(); if (!suspend) G.inspect(null); }
    try { c?.exit({ suspend, to: next }); } catch (e) { warnOnce('exit' + G.mode, e); }
  }

  function setMode(name, opts = {}) {
    let m = normMode(name);
    if (!m) { console.warn(`[gameplay] unknown mode '${name}'`); return false; }
    let sub = null;
    if (m === 'free') { m = 'fly'; sub = 'free'; }
    else if (m === 'fly') sub = opts.submode === 'free' || opts.free ? 'free' : 'broom';
    activate();

    if (m === 'owl' && !opts.resume && !G.owl.available()) {
      G.toast(svc.owls.available ? ['此刻没有猫头鹰在外', 'No owls about just now'] : ['猫头鹰尚未归巢', 'The owls have not arrived']);
      if (!G.mode) return setMode('free', { silent: true });
      return false;
    }
    if (m === G.mode && sub === G.submode && !opts.force && !G.external) {
      if (m === 'timelapse' && opts.scale) G.timelapse.setScale(opts.scale);
      if (m === 'owl' && opts.owl !== undefined) G.owl.attach(opts.owl, opts.control);
      return true;
    }
    const prev = G.mode, prevSub = G.submode;

    if (m === 'freeze') {
      G.resumeMode = prev && prev !== 'freeze' ? prev : G.resumeMode;
      G.resumeSub = prev && prev !== 'freeze' ? prevSub : G.resumeSub;
      if (prev === 'cinematic' && !G.cinematic.external) { G.resumeMode = 'fly'; G.resumeSub = 'free'; leave(m, false); }
      else if (prev) leave(m, true);
      G.frozenFrom = { position: cam.position.slice(), yaw: cam.yaw, pitch: cam.pitch, fov: cam.fov };
      setFrozen(true);
    } else if (prev === 'freeze') {
      const back = opts.resume || (m === G.resumeMode && sub === G.resumeSub && opts.resume !== false && !opts.fresh);
      leave(m, false);
      if (back) {
        opts = { ...opts, resume: true };
        if (G.frozenFrom && (m === 'explore' || m === 'owl' || (m === 'fly' && sub === 'broom'))) Object.assign(cam, { fov: G.frozenFrom.fov });
      } else if (G.resumeMode) {
        const c = ctrlFor(G.resumeMode, G.resumeSub);
        if (G.resumeMode === 'explore') G.inspect(null);
        try { c?.exit({ to: m }); } catch (e) { warnOnce('exit2', e); }
      }
      G.resumeMode = G.resumeSub = null;
      setFrozen(false);
    } else {
      if (prev) leave(m, false);
      if (clock.frozen && !opts.keepFrozen) setFrozen(false);
    }

    G.external = false;
    G.mode = m; G.submode = sub;
    G.claimController();
    if (m === 'fly' && sub === 'broom') ensureBroom();
    if (m !== 'director' && !(prev === 'freeze' && opts.resume)) { cam.roll = 0; if (prev === 'director' || (m === 'fly' && sub === 'free' && prev && prev !== 'cinematic' && prev !== 'freeze')) cam.fov = 55; }
    if (m === 'freeze') G.freeSpeedBefore = G.free.speed;
    let ok = true;
    try { ok = ctrlFor(m, sub).enter({ ...opts, from: prev }) !== false; }
    catch (e) { console.error(e); ok = false; }
    if (!ok) { G.mode = 'fly'; G.submode = 'free'; G.free.enter(); }
    if (G.mode === 'freeze') { G.free.speed = Math.min(G.free.speed, prev === 'explore' ? 6 : 30); }
    else if (prev === 'freeze' && G.freeSpeedBefore) G.free.speed = G.freeSpeedBefore;

    if (!wantsLock() && raw.mouse.locked && G.mode !== 'freeze') G.unlock();
    else if (opts.gesture && wantsLock()) G.lock();
    G.ui?.onMode(G.mode, G.submode, { prev, silent: opts.silent });
    syncMagic();
    updatePlayer();
    ctx.events.emit('gameplay:mode', { mode: G.mode, submode: G.submode, previous: prev });
    return ok;
  }
  G.setMode = setMode;

  function unfreeze() {
    const m = G.resumeMode || 'fly', sub = G.resumeMode ? G.resumeSub : 'free';
    return setMode(m === 'fly' && sub === 'free' ? 'free' : m, { resume: true, silent: true });
  }
  G.unfreeze = unfreeze;

  ctx.events.on('time:freeze', () => {
    if (internalFreeze || !G.active || G.mode === 'freeze') return;
    if (TOOL_MODES.has(G.mode)) { G.ui?.refresh(); syncMagic(); return; }
    if (G.external && !(G.mode === 'cinematic')) return;
    setMode('freeze');
  });
  ctx.events.on('time:resume', () => {
    if (internalFreeze || !G.active) return;
    if (G.mode === 'freeze') unfreeze(); else { G.ui?.refresh(); syncMagic(); }
  });

  // ------------------------------------------------------------ player mirror
  const player = (G.player = { position: [0, 0, 0], yaw: 0, camYaw: 0, pitch: 0, forward: [0, 0, -1], eye: [0, 0, 0], velocity: [0, 0, 0], speed: 0, state: 'none', onGround: false, room: null, mode: null, active: false, boat: null, following: null, radius: 0.3, height: 1.78 });
  function updatePlayer() {
    const m = G.mode === 'freeze' ? G.resumeMode : G.mode, sub = G.mode === 'freeze' ? G.resumeSub : G.submode;
    const Wk = G.walker;
    let pos, yaw, pitch, vel = [0, 0, 0], state = m || 'none';
    if (m === 'explore') { pos = Wk.body.position; yaw = Wk.yaw; pitch = Wk.pitch; vel = Wk.body.velocity; state = Wk.state === 'swim' && Wk.diving ? 'dive' : Wk.state; }
    else if (m === 'fly' && sub === 'broom') { pos = G.flight.pos; yaw = G.flight.yaw; pitch = G.flight.pitch; vel = G.flight.vel; state = 'broom'; }
    else { pos = cam.position; yaw = cam.yaw; pitch = cam.pitch; if (m === 'fly') { state = 'free'; vel = E.controllers.get('fly')?.vel || vel; } }
    player.position[0] = pos[0]; player.position[1] = pos[1]; player.position[2] = pos[2];
    player.camYaw = yaw; player.yaw = camToPlanYaw(yaw); player.pitch = pitch;
    const c = Math.cos(pitch);
    player.forward = [-Math.sin(yaw) * c, Math.sin(pitch), -Math.cos(yaw) * c];
    player.eye = m === 'explore' ? [pos[0], pos[1] + Wk.eye, pos[2]] : [pos[0], pos[1], pos[2]];
    player.velocity = [vel[0], vel[1], vel[2]]; player.speed = Math.hypot(vel[0], vel[1], vel[2]);
    player.state = state; player.mode = G.mode; player.active = G.active && (m === 'explore' || (m === 'fly' && sub === 'broom'));
    player.onGround = m === 'explore' && Wk.body.onGround;
    player.room = m === 'explore' ? ctx.plan.roomAt(pos[0], pos[1] + 1, pos[2])?.id || null : W.interiorRoom;
    player.boat = Wk.boat ? Wk.boat.id : null; player.following = Wk.follow ? Wk.follow.id : null;
    player.frozen = clock.frozen;
    player.thirdPerson = (m === 'fly' && sub === 'broom' && G.flight.view === 'chase') || (m === 'explore' && Wk.state === 'follow');
  }

  // ------------------------------------------------------------ teleport
  function teleport(target, opts = {}) {
    if (target && typeof target === 'object' && !Array.isArray(target)) opts = { ...target, ...opts };
    // A transform matrix (portal traversal) keeps momentum.
    if (target && (ArrayBuffer.isView(target) && target.length === 16 || target.matrix)) return transform(target.matrix || target);
    const savedBypass = new Set(G.phys.state.bypass);
    const r = G.places.resolve(target, opts);
    G.phys.state.bypass = savedBypass;
    if (!r) { console.warn('[gameplay] unknown teleport target', target); return false; }
    activate();
    const om = opts.mode && normMode(opts.mode);
    const go = () => {
      if (om) setMode(om, { silent: true, fresh: true, keep: om === 'explore' || om === 'fly' });
      if (!G.mode) setMode('free', { silent: true });
      if (G.mode === 'cinematic' || G.mode === 'owl') setMode('free', { silent: true });
      if (G.mode === 'explore' && r.isView && !r.room && opts.walk !== true && (opts.view || r.eye[1] - Math.max(0, ctx.terrain.heightAt(r.eye[0], r.eye[2])) > 25)) setMode('free', { silent: true });
      if (G.mode === 'explore') {
        let feet = r.feet, yaw = r.yaw ?? G.walker.yaw, pitch = r.pitch ?? 0;
        if (!feet) {
          feet = [r.eye[0], r.eye[1] - G.walker.EYE, r.eye[2]];
          if (r.room && r.isView) { const a = G.places.roomArrival(r.room); feet = a.feet; }
        }
        if (r.look) { const d = v3.sub(r.look, [feet[0], feet[1] + 1.6, feet[2]]); yaw = camYawTo(d[0], d[2]); if (r.pitch === undefined) pitch = clamp(Math.atan2(d[1], Math.hypot(d[0], d[2])), -0.5, 0.5); }
        G.walker.place(feet, yaw, pitch);
      } else {
        G.phys.state.bypass = G.mode === 'freeze' ? savedBypass : new Set();
        let eye, look = r.look, fov;
        if (r.view && !r.raw && !opts.exact) { eye = r.view.position.slice(); look = r.view.target; fov = r.view.fov; }
        else if (r.eye) { eye = r.eye.slice(); fov = r.fov; }
        else {
          const lift = r.room ? 1.7 : r.outdoor && G.mode === 'fly' && G.submode === 'broom' ? 25 : r.outdoor ? 6 : 1.7;
          eye = [r.feet[0], r.feet[1] + lift, r.feet[2]];
          if (!r.room && !look) look = [eye[0] - Math.sin(r.yaw) * 50, eye[1] - lift * 0.3, eye[2] - Math.cos(r.yaw) * 50];
        }
        if (G.mode === 'fly' && G.submode === 'broom') {
          if (r.room && r.view) eye = [eye[0], Math.max(eye[1], r.room.y + 1.8), eye[2]];
          G.flight.place(eye, r.yaw ?? cam.yaw, r.pitch ?? 0);
          if (look) G.flight.face(look);
        } else {
          cam.position = eye;
          if (look) cam.lookAt(look); else { if (r.yaw !== undefined) cam.yaw = r.yaw; cam.pitch = r.pitch ?? (r.raw ? cam.pitch : 0); }
          if (fov && G.mode !== 'director') cam.fov = fov;
          if (G.mode === 'director') { G.director.stop(); G.director.sync(); } else G.free.enter();
        }
        cam.cut = true;
      }
      ctx.events.emit('camera:cut', { view: r.id, source: 'gameplay' });
      ctx.events.emit('gameplay:teleport', { target: r.id ?? target, position: cam.position.slice() });
      updatePlayer();
      G.locT = 1; G.forceWhisper = true;
    };
    if (opts.fade) G.fadeThrough(go); else go();
    return true;
  }
  G.teleport = teleport;

  function transform(M) {
    const f = m4.transformDir(M, cam.forward);
    cam.position = m4.transformPoint(M, cam.position);
    cam.lookAt(v3.add(cam.position, f)); cam.cut = true;
    if (G.mode === 'explore') { if (G.walker.state === 'walk' || G.walker.state === 'swim') G.walker.warp(M); }
    else if (G.mode === 'fly' && G.submode === 'broom') { const F = G.flight, d = m4.transformDir(M, [-Math.sin(F.yaw), 0, -Math.cos(F.yaw)]); F.pos = m4.transformPoint(M, F.pos); F.yaw = camYawTo(d[0], d[2]); F.vel = m4.transformDir(M, F.vel); }
    else { if (G.mode === 'director') G.director.sync(); const v = E.controllers.get('fly')?.vel; if (v && v.length === 3) { const w = m4.transformDir(M, v); v[0] = w[0]; v[1] = w[1]; v[2] = w[2]; } }
    updatePlayer();
    return true;
  }

  /** Fast travel from the map: walk there when on foot, otherwise fly. */
  G.travel = (id) => {
    const p = G.places.list().find((x) => x.id === id);
    const o = { fade: true };
    if (p?.view) return teleport(id, { ...o, view: true, mode: G.mode === 'explore' || G.mode === 'cinematic' || G.mode === 'owl' ? 'free' : undefined });
    if (G.mode === 'cinematic' || G.mode === 'owl' || !G.mode) o.mode = p?.room ? 'explore' : 'free';
    if (G.mode === 'explore' && p?.room && !G.places.walkable(id) && svc.interiors.known(id)) G.toast(['此处尚未布置', 'This room is still bare']);
    return teleport(id, o);
  };

  // ------------------------------------------------------------ npc inspection
  G.inspect = (id) => {
    if (id === null || id === undefined) { if (G.inspected !== null) { G.inspected = null; G.ui?.inspect(null); } return false; }
    const n = svc.npcs.get(id); if (!n) return false;
    G.inspected = id; G.ui?.inspect(n);
    return true;
  };
  G.follow = (id) => {
    if (id === null || id === undefined) { G.walker.unfollow(); return true; }
    if (!svc.npcs.get(id)) return false;
    if (G.mode !== 'explore') setMode('explore', { keep: true, silent: true });
    G.walker.placed = true;
    const ok = G.walker.startFollow(id);
    if (ok) { G.inspected = id; G.ui?.inspect(svc.npcs.get(id), true); }
    syncMagic(); updatePlayer();
    return ok;
  };
  G.onFollow = (n) => { if (!n) { G.inspected = null; G.ui?.inspect(null); } G.after(0, syncMagic); };
  G.onOwl = (o, changed) => G.ui?.owl(o, changed);

  // ------------------------------------------------------------ screenshots
  G.screenshot = async (w, h, name) => {
    const api = window.hogwarts;
    if (!api?.screenshot) return null;
    const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
    name = name || `screenshots/hogwarts-${stamp}${w ? `-${w}x${h}` : ''}.png`;
    G.shooting = true;
    try {
      const out = await api.screenshot(name, w ? { width: w, height: h } : {});
      G.toast(['已留影 ' + String(out).split(/[\\/]/).pop(), 'Saved ' + String(out).split(/[\\/]/).pop()]);
      return out;
    } catch (e) { G.toast(['留影失败', 'Screenshot failed']); console.warn(e); return null; }
    finally { G.shooting = false; }
  };

  // ------------------------------------------------------------ key handling
  let vi = -1, di = 0;
  const DEBUG_CYCLE = ['none', 'wireframe', 'normals', 'depth', 'albedo', 'material', 'shadows', 'lod', 'ao', 'lights'];
  function cycleWeather(d) {
    const l = Object.keys(W.presets), i = l.indexOf(W.weatherName), w = l[(i + d + l.length) % l.length];
    W.setWeather(w, clock.frozen ? 0 : 4); G.toast(weatherName(w)); G.ui?.refresh();
  }
  function nextView(d) {
    const l = VIEWS.filter((v) => E.viewpoints.has(v) && (!E.viewpoints.get(v).interior || G.places.walkable(v) || svc.interiors.isBuilt(v)));
    if (!l.length) return;
    vi = (vi + d + l.length) % l.length;
    const v = l[vi];
    if (G.mode === 'explore') teleport(v, { fade: !ctx.isCapture });
    else { teleport(v, { view: true }); G.toast(placeName(v, E.viewpoints.get(v).label || ctx.plan.room(v)?.name)); }
  }
  G.nextView = nextView;

  function onKey(e) {
    if (!G.active) {
      // Dormant capture with ?ui: only an explicit mode or panel key wakes gameplay.
      if (!uiAllowed) return false;
      if (/^Digit[1-8]$/.test(e.code)) { /* handled below */ }
      else if (['F3', 'KeyH', 'KeyM', 'Tab'].includes(e.code)) { ensureUI(); }
      else return false;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const code = e.code, sh = e.shiftKey, ui = G.ui;
    if (e.repeat) return code === 'Tab' || code === 'F3' || code === SLOW_KEY || /^Digit/.test(code);
    if (code === SLOW_KEY) return G.active;

    const dm = /^(?:Digit|Numpad)([1-8])$/.exec(code);
    if (dm) {
      const m = MODES[+dm[1] - 1].id;
      ui?.closeModal();
      if (m === 'fly' && G.mode === 'fly') setMode(G.submode === 'free' ? 'fly' : 'free', { gesture: true });
      else if (m === 'freeze' && G.mode === 'freeze') unfreeze();
      else if (m === 'timelapse' && G.mode === 'timelapse') G.timelapse.cycle();
      else if (m === 'owl' && G.mode === 'owl') G.owl.cycle(1);
      else setMode(m, { gesture: true });
      return true;
    }

    switch (code) {
      case 'F3': ensureUI()?.toggle('debug'); return true;
      case 'KeyH': ensureUI()?.toggle('help'); return true;
      case 'KeyM': ensureUI()?.toggle('map'); return true;
      case 'Tab': ensureUI()?.toggle('menu'); return true;
      case 'Escape':
        if (ui?.closeTop()) return true;
        if (G.inspected !== null && G.walker.state !== 'follow') { G.inspect(null); return true; }
        if (G.mode === 'director' && G.director.playing) { G.director.stop(); return true; }
        if (G.mode === 'explore' && G.walker.state === 'follow') { G.walker.unfollow(); return true; }
        if (performance.now() - (G.unlockedAt || 0) < 400) return true;
        ui?.toggle('menu'); return true;
    }
    if (!G.active) return false;
    switch (code) {
      case 'F2': setMode(G.mode === 'fly' && G.submode === 'free' ? 'fly' : 'free', { gesture: true }); return true;
      case 'F4': { const l = DEBUG_CYCLE.filter((m) => m in ctx.renderer.debugModes); di = (l.indexOf(ctx.renderer.debugName || 'none') + (sh ? -1 : 1) + l.length) % l.length; ctx.renderer.setDebugMode(l[di]); G.toast(l[di] === 'none' ? ['正常画面', 'Normal view'] : ['调试视图 ' + l[di], 'Debug view: ' + l[di]]); ui?.refresh('debug'); return true; }
      case 'F8': G.screenshot(3840, 2160); return true;
      case 'KeyO': toggleMute(); return true;
      case 'KeyI': ui?.toggleHidden(); return true;
      case 'KeyP': if (raw.mouse.locked) G.unlock(); else G.lock(); return true;
      case 'KeyT': W.setTime(W.hour + (sh ? -1 : 1)); G.toast([W.timeString, '']); ui?.refresh(); return true;
      case 'KeyN': cycleWeather(sh ? -1 : 1); return true;
      case 'KeyJ': W.setSeason(W.season + (sh ? -0.25 : 0.25)); W.update(0, clock.time); G.toast(seasonName(W.seasonName)); ui?.refresh(); return true;
    }
    if (ui?.modal) return MOVE_KEYS.includes(code) || code === 'Enter' || code === 'KeyR' || code === 'KeyV';

    const enter = code === 'Enter' || code === 'NumpadEnter';
    switch (G.mode) {
      case 'cinematic':
        if (MOVE_KEYS.includes(code)) { setMode('free'); return false; }
        if (enter || code === 'KeyR' || code === 'KeyV') { G.cinematic.next(); return true; }
        break;
      case 'explore': {
        const Wk = G.walker;
        if (code === 'KeyE') { G.interaction.refresh(); G.interaction.act(); G.interaction.refresh(); return true; }
        if (code === 'KeyR') { if (Wk.state === 'follow') { Wk.cyclePace(); G.ui?.el.card?.refresh(); return true; } if (Wk.state === 'walk' || Wk.state === 'swim') Wk.jump(); return false; }
        if (enter) {
          if (Wk.state === 'follow') { Wk.unfollow(); return true; }
          if (G.inspected !== null) { G.follow(G.inspected); return true; }
          const t = G.interaction.refresh(); if (t?.type === 'npc') { G.follow(t.npc.id); return true; }
          return false;
        }
        break;
      }
      case 'fly':
        if (G.submode === 'broom' && enter) { G.flight.toggleView(); return true; }
        break;
      case 'owl':
        if (code === 'KeyV') { G.owl.cycle(sh ? -1 : 1); return true; }
        if (enter) { G.owl.setControl(G.owl.control === 'possess' ? 'follow' : 'possess'); return true; }
        if (code === 'KeyR') { G.owl.toggleView(); return true; }
        break;
      case 'director':
        if (enter) { const i = G.director.addKey(); G.toast([`关键帧 ${i + 1}`, `Keyframe ${i + 1}`]); return true; }
        if (code === 'KeyR') { if (G.director.playing) G.director.stop(); else G.director.play(); return true; }
        break;
      case 'timelapse':
        if (code === 'KeyR') { G.timelapse.cycle(sh ? -1 : 1); return true; }
        if (enter) { G.timelapse.pause(); return true; }
        break;
    }
    if (code === 'KeyV') { nextView(sh ? -1 : 1); return true; }
    return false;
  }
  function toggleMute() {
    const a = svc.audio.svc();
    if (!a) { G.toast(['万籁俱寂', 'No sound']); return; }
    const m = !(val(a, 'muted', 'isMuted'));
    if (has(a, 'setMuted')) call(a, 'setMuted', m); else if (has(a, 'mute')) call(a, 'mute', m); else if (has(a, 'toggleMute')) call(a, 'toggleMute');
    G.toast(m ? ['静音', 'Muted'] : ['声音开启', 'Sound on']);
    G.ui?.refresh('menu');
  }
  G.toggleMute = toggleMute;

  ctx.input.on('keydown', onKey, 50);
  // Listed for discoverability; the handler above consumes these first.
  if (uiAllowed) ctx.input.bind('stats', 'F3', () => ensureUI()?.toggle('debug'), 'Debug panel');

  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) G.unlockedAt = performance.now(); });

  ctx.input.on('mousedown', (e) => {
    dragDist = 0; dragBtn = e.button;
    if (!G.active) return false;
    if (G.ui?.modal) { G.ui.closeModal(); return true; }
    if (!raw.mouse.locked && wantsLock() && e.isTrusted) { G.lock(); G.lockClick = true; return true; }
    G.lockClick = false;
    // In tool modes the mouse belongs to the camera.
    if (TOOL_MODES.has(G.mode) || G.mode === 'cinematic' || G.mode === 'freeze' || G.mode === 'owl') return true;
    return false;
  }, 50);
  ctx.input.on('mouseup', (e) => {
    const click = dragBtn === 0 && dragDist < 5;
    dragBtn = -1;
    if (G.lockClick) { G.lockClick = false; return true; }
    if (G.active && G.mode === 'director' && click && e.button === 0) {
      const r = E.canvas.getBoundingClientRect();
      G.director.autoFocus = false;
      G.director.focusAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, { instant: ctx.isCapture });
      return true;
    }
    return false;
  }, 50);
  ctx.input.on('wheel', () => {
    if (G.active && G.mode === 'cinematic' && !G.ui?.modal) setMode('free');
    return false;
  }, 50);

  // ------------------------------------------------------------ per-frame
  function gatherInput(dt) {
    const m = raw.mouse;
    I.blocked = !!G.ui?.modal;
    let dx = 0, dy = 0;
    if (!I.blocked) {
      if (m.locked || (m.buttons & 3)) { dx = m.dx; dy = m.dy; }
      if (m.buttons) dragDist += Math.abs(m.dx) + Math.abs(m.dy);
      if (G.mode === 'cinematic' && (m.buttons & 3) && dragDist > 6) setMode('free');
    }
    // guard against the occasional huge spike browsers emit on lock
    if (Math.abs(dx) > 1500 || Math.abs(dy) > 1500) dx = dy = 0;
    const k = 0.0023 * G.settings.sensitivity;
    I.lookX = dx * k + I.extraX; I.lookY = dy * k * (G.settings.invertY ? -1 : 1) + I.extraY;
    I.extraX = I.extraY = 0;
    const turn = 1.7 * dt;
    I.lookX += I.axis('ArrowLeft', 'ArrowRight') * turn; I.lookY += I.axis('ArrowUp', 'ArrowDown') * turn * 0.8;
    I.wheel = I.blocked ? 0 : m.wheel + I.extraWheel; I.extraWheel = 0;
  }

  function step(dt) {
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const f = timers.splice(i, 1)[0].fn; try { f(); } catch (e) { warnOnce('timer', e); } }
    G.fx.update(dt);
    if (G.active && G.mode) {
      gatherInput(dt);
      const ext = G.external || (G.mode === 'cinematic' && G.cinematic.external && E.activeController !== marker);
      if (G.mode === 'cinematic' && G.cinematic.external) {
        if (I.moving()) setMode('free'); else G.cinematic.update(dt);
      } else if (!ext) {
        if (G.mode === 'explore' && I.wheel && G.walker.state !== 'follow' && svc.magic.enabled && svc.magic.canSelect) {
          const carry = svc.magic.carrying && raw.actions?.get(I.wheel > 0 ? 'magic_prev' : 'magic_next');
          if (carry) { try { carry.fn({}); } catch (e) { warnOnce('carry', e); } } else { svc.magic.cycle(I.wheel > 0 ? 1 : -1); G.ui?.spell(true); }
        }
        // the body obeys the simulation clock only in that it stops when frozen; speed stays real-time
        try { ctrlFor(G.mode, G.submode).update(dt); G.errs = 0; }
        catch (e) {
          // Never strand the user: report once and fall back to the free camera.
          if (!G.errs) ctx.error(e);
          if ((G.errs = (G.errs || 0) + 1) > 3 && !(G.mode === 'fly' && G.submode === 'free')) { G.errs = 0; setMode('free', { fresh: true }); }
        }
        if (G.mode === 'explore') { G.interaction.update(dt); if (G.lastWalkState !== G.walker.state) { G.lastWalkState = G.walker.state; syncMagic(); } }
      }
      updatePlayer();
      trackLocation(dt);
    }
    G.ui?.update(dt);
  }

  G.locT = 1; G.location = null;
  const seen = new Map();
  function trackLocation(dt) {
    if ((G.locT += dt) < 0.4) return;
    G.locT = 0;
    const loc = G.places.locate(cam.position);
    if (loc.id === G.location?.id && !G.forceWhisper) return;
    G.location = loc;
    const force = G.forceWhisper; G.forceWhisper = false;
    ctx.events.emit('gameplay:location', { id: loc.id, name: loc.name[1] || loc.name[0], nameZh: loc.name[0] });
    if (!G.settings.whispers || !(G.mode === 'explore' || G.mode === 'fly' || G.mode === 'owl')) return;
    if (!loc.named) { if (force) G.ui?.whisper(null); return; }
    const now = clock.realTime, last = seen.get(loc.id);
    if (!force && last !== undefined && now - last < 90) return;
    seen.set(loc.id, now);
    G.ui?.whisper(loc);
  }

  // ------------------------------------------------------------ boot
  function boot() {
    const m = normMode(wantMode);
    if (ctx.isCapture) {
      if (m) setMode(m, { silent: !params.has('announce'), initial: true, scale: params.get('lapse') || undefined });
      else if (uiAllowed) { ensureUI(); if (params.has('stats')) G.ui.toggle('debug', true); }
      if (params.get('panel')) ensureUI()?.toggle(params.get('panel'), true);
      if (m && params.has('stats')) G.ui?.toggle('debug', true);
      return;
    }
    activate();
    const fixedCam = params.has('view') || params.has('cam');
    if (m) setMode(m, { initial: true, scale: params.get('lapse') || undefined });
    else if (fixedCam) setMode('free', { silent: true, keepFrozen: true });
    else setMode('cinematic', { initial: true, silent: true, keepFrozen: true });
    if (clock.frozen && G.mode !== 'freeze' && !TOOL_MODES.has(G.mode)) setMode('freeze', { silent: true });
    if (!params.has('notitle') && !fixedCam) G.ui?.title();
    if (params.has('stats')) G.ui?.toggle('debug', true);
    if (params.get('panel')) G.ui?.toggle(params.get('panel'), true);
  }

  // ------------------------------------------------------------ controls for the sandbox
  const reg = (k, d) => ctx.control(k, d);
  if (!ctx.isCapture || uiAllowed) {
    reg('language', { type: 'select', label: '语言 Language', options: [['en', 'English'], ['zh', '中文']], get: getLang, set: setLang });
    reg('sensitivity', { type: 'range', label: '视角灵敏度 Look sensitivity', min: 0.2, max: 3, step: 0.05, get: () => G.settings.sensitivity, set: (v) => { G.settings.sensitivity = v; G.saveSettings(); } });
    reg('invertY', { type: 'toggle', label: '反转纵轴 Invert Y', get: () => G.settings.invertY, set: (v) => { G.settings.invertY = v; G.saveSettings(); } });
    reg('headBob', { type: 'range', label: '步伐起伏 Head bob', min: 0, max: 2, step: 0.1, get: () => G.walker.settings.bob, set: (v) => (G.walker.settings.bob = v) });
    reg('walkSpeed', { type: 'range', label: '步行速度 Walk speed', min: 1, max: 8, step: 0.1, get: () => G.walker.settings.walkSpeed, set: (v) => (G.walker.settings.walkSpeed = v) });
    reg('fov', { type: 'range', label: '视野 Field of view', min: 45, max: 90, step: 1, get: () => G.walker.settings.fov, set: (v) => (G.walker.settings.fov = v) });
    reg('broomCollision', { type: 'toggle', label: '扫帚碰撞 Broom collision', get: () => G.flight.settings.collision, set: (v) => (G.flight.settings.collision = v) });
    reg('broomSpeed', { type: 'range', label: '扫帚速度 Broom speed', min: 10, max: 120, step: 2, get: () => G.flight.settings.maxSpeed, set: (v) => (G.flight.settings.maxSpeed = v) });
    reg('stairAssist', { type: 'toggle', label: '楼梯辅助 Stair assist', get: () => G.settings.stairAssist, set: (v) => { G.settings.stairAssist = v; G.saveSettings(); } });
    reg('dayLength', { type: 'select', label: '一日长度 Day length', options: ['24 min', '48 min', '80 min', '120 min', 'hold'], get: () => (W.dayLength > 0 ? `${Math.round(W.dayLength / 60)} min` : 'hold'), set: (v) => { W.dayLength = v === 'hold' ? 0 : parseFloat(v) * 60; } });
    reg('whispers', { type: 'toggle', label: '地名提示 Place names', get: () => G.settings.whispers, set: (v) => { G.settings.whispers = v; G.saveSettings(); } });
  }

  // ------------------------------------------------------------ public API
  const api = {
    get mode() { return G.mode; },
    get submode() { return G.submode; },
    get previousMode() { return G.resumeMode; },
    get active() { return G.active; },
    modes: MODES.map((m) => m.id),
    setMode: (name, opts) => setMode(name, opts || {}),
    player,
    get thirdPerson() { return !!player.thirdPerson; },
    teleport,
    /** Apply a rigid transform to camera and player, preserving velocity (portal traversal). */
    transform,
    places: () => G.places.list().map(({ id, group, zh, en, pos }) => ({ id, group, zh, en, position: pos })),
    get location() { return G.location ? { id: G.location.id, zh: G.location.name[0], en: G.location.name[1] } : null; },
    inspect: (id) => G.inspect(id),
    follow: (id) => G.follow(id),
    board: (id) => { if (!svc.boats.get(id)) return false; if (G.mode !== 'explore') setMode('explore', { keep: true, silent: true }); G.walker.placed = true; const ok = G.walker.board(id); updatePlayer(); return ok; },
    leaveBoat: () => G.walker.disembark(),
    /** Sit the player on a seat record {pos, yaw, height}; null stands up. */
    sit: (seat) => { if (!seat) { G.walker.stand(); return true; } if (G.mode !== 'explore') setMode('explore', { keep: true, silent: true }); G.walker.placed = true; return G.walker.sit(seat); },
    interact: () => { G.interaction.refresh(); return G.interaction.act(); },
    get target() { const t = G.interaction.target; return t ? { type: t.type, id: t.item?.id ?? t.npc?.id ?? t.id ?? t.door?.id, action: t.action, label: t.label } : null; },
    owl: { select: (id, control) => setMode('owl', { owl: id, control }), next: () => G.owl.cycle(1), prev: () => G.owl.cycle(-1), possess: (on = true) => G.owl.setControl(on ? 'possess' : 'follow'), get id() { return G.owl.id; }, get control() { return G.owl.control; } },
    director: G.director,
    timelapse: G.timelapse,
    trigger: (id, o) => G.sandbox.trigger(id, o),
    events: () => G.sandbox.events.map((e) => ({ id: e.id, available: !!e.can() })),
    screenshot: (w, h, name) => G.screenshot(w, h, name),
    // UI hooks for cinematics and other teams
    toast: (t, o) => G.toast(t, o),
    whisper: (t) => G.ui?.whisper({ id: 'custom', name: Array.isArray(t) ? t : [String(t), ''] }),
    subtitle: (t, seconds) => G.ui?.subtitle(t, seconds),
    setUIVisible: (v) => G.ui?.setHidden(!v),
    showPanel: (name, on = true) => ensureUI()?.toggle(name, on),
    fade: (v) => G.fx.setFade(v),
    setLetterbox: (a) => G.fx.setLetterbox(a || 0),
    get inputCaptured() { return !!G.ui?.modal; },
    get uiVisible() { return !!G.ui && !G.ui.hidden; },
    /** Close any open menu or map without recapturing the pointer. */
    closePanel: () => { if (!G.ui?.modal) return false; G.ui.closeModal(); G.unlock(); return true; },
    /** Leave freeze mode for the mode it interrupted. */
    unfreeze: () => (G.mode === 'freeze' ? unfreeze() : false),
    get externalCinematic() { return G.mode === 'cinematic' && !!G.cinematic.external; },
    /** Finish any running fade transition at once. */
    cancelFade: () => G.fx.cancel(),
    syncMagic: () => syncMagic(),
    /** Hand the camera to another module (true) or take it back (false). */
    suspend(on = true) { if (on) { G.external = true; G.flight.show(false); } else { G.external = false; G.claimController(); if (G.mode === 'explore') G.walker.adoptExternal(); if (G.mode === 'fly' && G.submode === 'broom') { G.flight.place(cam.position, cam.yaw, cam.pitch); G.flight.show(true); } } syncMagic(); },
    // test & automation hooks
    input: { hold: (c, on) => I.hold(c, on), look: (dx, dy) => I.look(dx, dy), release: () => { virt.clear(); I.stickX = I.stickY = 0; },
      stick: (x, y) => { I.stickX = clamp(+x || 0, -1, 1); I.stickY = clamp(+y || 0, -1, 1); }, wheel: (d) => { I.extraWheel += d; } },
    /** Advance gameplay (and the simulation) by `seconds` without rendering. */
    async step(seconds = 1, dt = 1 / 60, { render = false } = {}) {
      const n = Math.max(1, Math.round(seconds / dt));
      for (let i = 0; i < n; i++) { G.stepping = true; try { E.frame(dt, { render }); } finally { G.stepping = false; } if (render && i % 10 === 9) await ctx.device.queue.onSubmittedWorkDone(); }
      return { ...player, position: player.position.slice() };
    },
    ready: () => ensureBroom().then(() => true),
    debug: G,
  };
  G.api = api;

  let lastFrame = -1, booted = false;
  ctx.events.once('engine:ready', () => { booted = true; boot(); });
  G.frame = (simDt) => {
    if (!booted) { if (window.hogwarts?.status === 'ready') { booted = true; boot(); } else return; }
    if (clock.frame === lastFrame) return; // hogwarts.advance(): simulation only
    lastFrame = clock.frame;
    if (G.shooting) return;
    // high-res screenshots and benchmarks taken through the engine hold the camera still
    if (!ctx.isCapture && E.manual && !clock.fixedStep && !G.stepping) return;
    G.stepped = clock.frame;
    step(clock.realDt);
  };
  G.late = () => { if (G.active && G.mode === 'explore' && !G.external && lastFrame === clock.frame && G.stepped === clock.frame) { G.walker.lateCarry(); updatePlayer(); } };
  updatePlayer();
  return G;
}
