// Cinematics director: compiles films, runs the timeline, owns the camera while playing and restores the world after.
import { clamp, sat, lerp, smooth, smoother, track, isKeys, isVec, DEG, dist, sub, norm, add, mad, focalToFov, rng, easing } from './curve.js';
import { compileRig, aim, shakeAt } from './rig.js';
import { createWorldDriver, seasonPhase } from './world.js';
import { createServices, createScope } from './stage.js';
import { createSound } from './sound.js';
import { makeKit } from './kit.js';
import { createAtmos } from './atmos.js';
import { FILMS, ALIASES, ATTRACT } from './films/index.js';

const WORLD_TRACKS = ['time', 'season', 'fog', 'mist', 'weather', 'snow', 'wet', 'wind', 'cloudSea', 'tune', 'grade', 'post', 'water', 'candles', 'sky', 'moon', 'clouds', 'rush'];
const WEATHER_KEYS = ['cloudCover', 'cloudDensity', 'rain', 'snowfall', 'fog', 'mist', 'wind', 'gust', 'storm', 'lightning', 'overcast', 'visibility', 'starBoost', 'moonBoost'];

export function createCinema(ctx, overlay, opts = {}) {
  const E = ctx.engine, cam = ctx.camera, clock = ctx.clock, W = ctx.world, R = ctx.renderer;
  const S = createServices(ctx);
  const world = createWorldDriver(ctx);
  const settings = { letterbox: ctx.params.has('cinebox') ? +ctx.params.get('cinebox') : null, titles: ctx.params.get('cinetitles') !== '0', hideUI: true, warm: 6, speed: 1, restore: 'auto' };
  const registry = new Map();
  for (const f of FILMS) registry.set(f.id, f);

  const D = { ctx, S, world, offline: false, usedMagic: false, log: [], warned: new Set() };
  D.sound = createSound(D);
  D.atmos = createAtmos(ctx);
  D.warn = (k, e) => { const key = k + String(e?.message || e); if (D.warned.has(key)) return; D.warned.add(key); console.warn(`[cinema] ${k}:`, e?.stack || e); D.log.push({ t: +st.t.toFixed(2), what: 'error:' + k, ok: false, info: String(e?.message || e) }); };
  D.note = (what, ok, info) => { if (D.log.length < 2000) D.log.push({ t: +st.t.toFixed(2), shot: st.shot?.id, what, ok: !!ok, ...(info !== undefined && typeof info !== 'object' ? { info } : {}) }); };
  D.time = () => st.t;
  D.predict = (dt) => {
    if (!st.shot) return { pos: cam.position.slice(), look: mad(cam.position, cam.forward, 10), fwd: cam.forward };
    const sc = st.scope, t = clamp(st.t - st.shot.start + dt, 0, st.shot.dur);
    sc._probe = true;
    try { const r = st.shot.rig.eval(t, sc); return { pos: r.pos.slice(), look: r.look.slice(), fwd: norm(sub(r.look, r.pos)) }; } finally { sc._probe = false; }
  };

  const st = { film: null, t: 0, shot: null, index: -1, scope: null, root: null, playing: false, paused: false, loop: false, opts: {}, cueI: 0, gcueI: 0, busy: false, needWarm: 0, hold: false, saved: null, attract: null, lastSound: null, handle: null, fadeOut: null, ended: false, skip: null };

  // ------------------------------------------------------------------ compile
  const kit = makeKit(ctx, S, world);
  function resolveId(id) {
    if (id === undefined || id === null || id === '' || id === true) return 'attract';
    if (typeof id === 'object') return id.id || id.name;
    const k = String(id).toLowerCase();
    return registry.has(k) || k === 'attract' ? k : ALIASES[k] || k;
  }
  function compile(id) {
    let def = typeof id === 'object' && id.shots ? id : registry.get(resolveId(id));
    if (!def && resolveId(id) === 'attract') def = registry.get(attractList()[0]);
    if (!def) return null;
    if (typeof def.build === 'function') def = { ...def, ...def.build(kit) };
    const shots = [];
    let t = 0;
    for (const raw of def.shots || []) {
      let sh = typeof raw === 'function' ? raw(kit) : raw;
      if (!sh) continue;
      if (sh.needs && ![].concat(sh.needs).every((n) => kit.has(n))) { if (sh.alt) sh = typeof sh.alt === 'function' ? sh.alt(kit) : sh.alt; else if (sh.optional) continue; }
      if (!sh) continue;
      const c = { ...sh, id: sh.id || 'shot' + shots.length, index: shots.length, start: t, dur: Math.max(0.05, +sh.dur || 5) };
      c.rig = compileRig(c);
      c.wt = {};
      const src = { ...(sh.tracks || {}) };
      for (const k of WORLD_TRACKS) if (src[k] === undefined && sh[k] !== undefined) src[k] = sh[k];
      for (const k in src) {
        let v = src[k];
        if (k === 'weather' && v && !isKeys(v) && typeof v !== 'function') { c.wt.weather = Object.fromEntries(Object.entries(v).map(([q, x]) => [q, track(x)])); continue; }
        if (k === 'season' && isKeys(v)) v = v.map(([a, b, e]) => [a, seasonPhase(b), ...(e ? [e] : [])]);
        c.wt[k] = track(v, sh.interp?.[k] || 'smooth');
      }
      c.custom = Object.entries(sh.drive || {}).map(([k, d]) => ({ k, tr: track(d.track ?? d.keys), fn: d.fn || d }));
      c.cues = (sh.cues || []).map(normCue).filter(Boolean).sort((a, b) => a.t - b.t);
      c.env = { ...(def.env || {}), ...(sh.env || {}) };
      for (const k of ['tune', 'post', 'water', 'lights', 'controls']) if (def.env?.[k] && sh.env?.[k]) c.env[k] = { ...def.env[k], ...sh.env[k] };
      shots.push(c); t += c.dur;
    }
    if (!shots.length) return null;
    return { ...def, id: def.id || 'custom', shots, duration: t, gcues: (def.cues || []).map(normCue).filter(Boolean).sort((a, b) => a.t - b.t) };
  }
  function normCue(c) {
    if (!c) return null;
    if (Array.isArray(c)) { const [t, a, b, d] = c; if (typeof a === 'function') return { t, name: b || a.name || 'cue', fn: a, quiet: !b }; return typeof b === 'function' ? { t, name: a, fn: b, data: d } : { t, name: a, data: b }; }
    return { t: c.t ?? c.at ?? 0, name: c.name || c.cue || 'cue', fn: c.fn || c.run, data: c.data, quiet: c.quiet, once: c.once };
  }

  // ------------------------------------------------------------------ world tracks
  function envAt(sh, t) {
    const env = { ...sh.env };
    if (sh.wt.season) env.season = ((sh.wt.season(t) % 1) + 1) % 1;
    if (sh.wt.time) env.time = sh.wt.time(t);
    return env;
  }
  function applyTracks(sh, t, dt, before) {
    const w = sh.wt, sc = st.scope;
    if (w.season) world.driveSeason(w.season(t, sc), sh.seasonEvents !== true);
    if (w.time) world.driveTime(w.time(t, sc), dt, before);
    let wx = null;
    if (w.weather) { wx = {}; if (typeof w.weather === 'function') Object.assign(wx, w.weather(t, sc)); else for (const k in w.weather) wx[k] = w.weather[k](t, sc); }
    if (w.fog) (wx ||= {}).fog = w.fog(t, sc);
    if (w.mist) (wx ||= {}).mist = w.mist(t, sc);
    if (wx) world.driveWeather(wx);
    if (w.snow) W.overrides.snowCover = w.snow(t, sc);
    if (w.wet) W.overrides.wetness = w.wet(t, sc);
    if (w.wind) W.overrides.wind = w.wind(t, sc);
    if (w.cloudSea) world.setSea(w.cloudSea(t, sc));
    if (w.tune) world.setTune(w.tune(t, sc));
    if (w.grade) world.setGrade(w.grade(t, sc));
    if (w.post) world.setPost(w.post(t, sc));
    if (w.water) world.setWater(w.water(t, sc));
    if (w.moon) world.setMoon(w.moon(t, sc));
    if (w.clouds) { const c = w.clouds(t, sc); W.cloudOffset = [c[0], c[1]]; }
    if (w.candles || w.sky) sc.hall(w.candles ? w.candles(t, sc) : undefined, w.sky ? w.sky(t, sc) : undefined);
    if (w.rush) D.sound.rush(w.rush(t, sc));
    for (const c of sh.custom) { try { c.fn(c.tr ? c.tr(t, sc) : t, sc, t); } catch (e) { D.warn(sh.id + '.' + c.k, e); } }
    if (!before && (w.season || wx || w.moon)) W.update(0, clock.time);
  }

  // ------------------------------------------------------------------ camera
  let lastYaw = 0;
  function applyCamera(sh, t) {
    D.atmos.t = st.t;
    const rig = sh.rig, sc = st.scope;
    const { pos, look } = rig.eval(t, sc);
    let fov = rig.focal ? focalToFov(rig.focal(t, sc)) : rig.fov ? rig.fov(t, sc) : 50;
    const aspect = R.width / R.height;
    const a = aim(pos, look, fov, aspect, rig.frame ? rig.frame(t, sc) : null, lastYaw);
    lastYaw = a.yaw;
    let roll = rig.roll ? rig.roll(t, sc) * DEG : 0;
    if (rig.shake) { const amp = rig.shake(t, sc); if (amp > 0) { const k = shakeAt(t, amp * DEG, sh.index + 1, sh.shakeFreq || 1); a.yaw += k[0]; a.pitch += k[1]; roll += k[2]; } }
    cam.position = [pos[0], pos[1], pos[2]];
    cam.yaw = a.yaw; cam.pitch = clamp(a.pitch, -1.565, 1.565); cam.roll = roll; cam.fov = fov;
    cam.exposure = rig.exposure ? rig.exposure(t, sc) : 0;
    cam.aperture = rig.aperture ? Math.max(0, rig.aperture(t, sc)) : 0;
    if (cam.aperture > 0) cam.focusDistance = Math.max(0.1, rig.focus ? rig.focus(t, sc, pos, look) : dist(pos, look));
    cam.shutter = rig.shutter ? rig.shutter(t, sc) : 0;
    cam.near = rig.near ? rig.near(t, sc) : 0.05;
    sc._look = look;
  }

  // ------------------------------------------------------------------ overlay
  function applyOverlay() {
    const F = st.film, sh = st.shot; if (!F || !sh) return;
    const t = st.t, lt = t - sh.start;
    let fade = 0, color = [0, 0, 0];
    const take = (v, c) => { if (v > fade) { fade = v; color = c || [0, 0, 0]; } };
    const fi = st.opts.fadeIn ?? F.fadeIn ?? 0, fo = st.opts.fadeOut ?? F.fadeOut ?? 0;
    if (fi > 0 && t < fi) take(1 - smooth(0, fi, t), F.fadeColor);
    if (fo > 0 && t > F.duration - fo) take(smooth(F.duration - fo, F.duration - Math.min(0.1, fo * 0.1), t), F.fadeColor);
    if (sh.fadeIn && lt < sh.fadeIn) take(1 - smooth(0, sh.fadeIn, lt), sh.fadeColor);
    if (sh.fadeOut && lt > sh.dur - sh.fadeOut) take(smooth(sh.dur - sh.fadeOut, sh.dur, lt), sh.fadeColor);
    if (sh._fade) take(sat(sh._fade(lt, st.scope)), sh.fadeColor);
    if (st.skip) take(st.skip.k);
    if (st.opts.noFade) fade = 0;
    overlay.fade = fade; overlay.color = color;
    const box = st.opts.letterbox ?? settings.letterbox ?? sh.letterbox ?? F.letterbox ?? 2.2;
    overlay.aspect = box || 0; overlay.bars = 1;
    // titles
    let shown = false;
    if (settings.titles && st.opts.titles !== false) for (const ti of F.titles || []) {
      if (t < ti.t || t > ti.t + ti.dur) continue;
      const u = t - ti.t, f = ti.fade ?? 1.2;
      overlay.setTitle(ti);
      overlay.title = smooth(0, f, u) * (1 - smooth(ti.dur - f, ti.dur, u)) * (ti.alpha ?? 0.92);
      overlay.reveal = (1 - smooth(0, f * 1.4, u)) * 0.8;
      shown = true; break;
    }
    if (!shown) overlay.title = 0;
    overlay.sync();
  }

  // ------------------------------------------------------------------ simulation helpers
  function sim(dt) {
    const saved = clock.dt;
    st.busy = true;
    try { clock.dt = dt; clock.time += dt; E.simulate(dt); E.worldHooks.preRender?.(E); }
    finally { clock.dt = saved; st.busy = false; }
  }
  function reseed(k) { if (D.offline && D.seed !== undefined) Math.random = rng(String(D.seed) + ':' + k); }

  // ------------------------------------------------------------------ cues
  const ACTIONS = {
    mood: (sc, d) => D.sound.mood(d.mood || d),
    sound: (sc, d) => D.sound.play(d.sound || d.name || d, typeof d === 'object' ? d : {}),
    lightning: (sc, d) => sc.strike(d), strike: (sc, d) => sc.strike(d),
    meteors: (sc, d) => sc.meteors(d), meteor: (sc, d) => sc.meteors(d),
    owl: (sc, d) => sc.owl(d), squid: (sc, d) => sc.squid(d), ghost: (sc, d) => sc.ghost(d),
    crowd: (sc, d) => sc.crowd(d.stage || d.name, d), react: (sc, d) => sc.react(d.kind, d.position, d.radius, d),
    bell: (sc, d) => sc.bell(d?.kind, d), stairs: (sc, d) => sc.stairs(d?.ids || d), portraits: (sc, d) => sc.portraits(d?.level ?? 1, d?.seconds),
    letter: (sc, d) => sc.letter(d.path, d), cast: (sc, d) => sc.cast(d.spell, d), burst: (sc, d) => sc.burst(d.kind, d.position, d),
    door: (sc, d) => sc.door(d.id, d.open ?? true, d.instant), spawn: (sc, d) => sc.spawn(d.kind, d),
    weather: (sc, d) => world.blendWeather(d.weather ?? d.to, d.over ?? d.seconds ?? 5),
    emit: (sc, d) => ctx.events.emit(d.type, d.payload || {}),
    train: (sc, d) => sc.train(d),
  };
  function fire(c, sc) {
    const d = c.data;
    try {
      if (c.fn) c.fn(sc, d);
      else if (ACTIONS[c.name]) ACTIONS[c.name](sc, d || {});
      if (d && typeof d === 'object') {
        if (d.mood && c.name !== 'mood') D.sound.mood(d.mood);
        if (d.sound && c.name !== 'sound') D.sound.play(d.sound, d);
      } else if (c.name === 'reveal' && !c.fn) D.sound.mood('reveal');
    } catch (e) { D.warn('cue ' + c.name, e); }
    if (!c.quiet && !st.seeking) {
      const data = {};
      if (d && typeof d === 'object') for (const k in d) if (typeof d[k] !== 'function' && k !== 'sound' && k !== 'mood' && k !== 'sfx') data[k] = d[k];
      if (D.sound.current) data.score = D.sound.current;
      ctx.events.emit('cinematic:cue', { id: st.film.id, cue: c.name, data: { ...data, t: +st.t.toFixed(3), shot: st.shot?.id } });
    }
  }
  function runCues(lt) {
    const sh = st.shot;
    while (st.gcueI < st.film.gcues.length && st.film.gcues[st.gcueI].t <= st.t + 1e-6) fire(st.film.gcues[st.gcueI++], st.root);
    while (st.cueI < sh.cues.length && sh.cues[st.cueI].t <= lt + 1e-6) fire(sh.cues[st.cueI++], st.scope);
  }

  // ------------------------------------------------------------------ shots
  function leaveShot() {
    if (st.shot && st.scope) { try { st.shot.exit?.(st.scope); } catch (e) { D.warn(st.shot.id, e); } st.scope._end(); }
    st.scope = null; st.shot = null;
    if (D.usedMagic) { D.usedMagic = false; S.call('magic', 'clear'); }
  }
  function enterShot(i, lt = 0, { continuous = false } = {}) {
    const F = st.film, sh = F.shots[i];
    const cont = continuous && sh.cut === false;
    if (cont) { // carry staging across a seamless join
      const prev = st.scope; st.scope = createScope(D, st.root, F.id + '/' + sh.id);
      const ns = st.scope; ns.data = prev.data; ns.cleanup(() => prev._end()); ns.tick((dt) => prev._tick(dt));
      const f0 = ns.find; ns.find = (n) => prev.find(n) && !ns._own?.has(n) ? (prev.find(n)) : f0(n);
      const a0 = ns.actor; ns._own = new Set(); ns.actor = (n, a) => { ns._own.add(n); return a0(n, a); };
    } else { leaveShot(); st.scope = createScope(D, st.root, F.id + '/' + sh.id); }
    st.shot = sh; st.index = i; st.cueI = 0; st.t = sh.start + lt;
    const sc = st.scope; sc.dur = sh.dur; sc.t = 0; sc.time = st.t; sc.shot = sh; sc.kit = kit;
    sh._fade = sh.fade !== undefined ? track(sh.fade) : null;
    sh.rig.reset();
    reseed(F.id + '/' + sh.id);
    D.sound.mute(true);
    st.seeking = lt > 0.01;
    try {
      if (!cont) {
        const env = envAt(sh, 0);
        world.apply(env, { day: F.day });
        // place the camera first so that streaming and crowd tiers see the new location
        try { applyCamera(sh, 0); } catch (e) { D.warn(sh.id, e); }
        cam.cut = true;
        ctx.events.emit('camera:cut', { view: 'cinema:' + sh.id, source: 'cinematic' });
        sim(0); // let deferred settlers consume the time jump before anything is staged
        if (sh.pre) { try { sh.pre(sc); } catch (e) { D.warn(sh.id + '.pre', e); } }
      } else if (sh.env && Object.keys(F.shots[i].env).length && sh.applyEnv) world.apply(sh.applyEnv, { keep: true });
      if (sh.mood) D.sound.mood(sh.mood);
      D.sound.env(sh.ambience || F.ambience || null);
      if (!sh.wt.rush) D.sound.rush(sh.rush || 0);
      applyTracks(sh, 0, 0, false);
      const pre = cont ? 0 : sh.preroll || 0;
      sc.t = -pre;
      if (sh.setup) { try { sh.setup(sc); } catch (e) { D.warn(sh.id + '.setup', e); } }
      if (pre > 0 && !cont) {
        const step = sh.prerollStep || (D.offline ? 1 / 15 : 1 / 8), n = Math.ceil(pre / step);
        for (let k = 0; k < n; k++) { sc.t = -pre + k * step; sc._tick(step); sim(step); }
        sc.t = 0;
      }
      sc.t = 0;
      if (sh.ready) { try { sh.ready(sc); } catch (e) { D.warn(sh.id + '.ready', e); } }
      sh.rig.reset();
      try { applyCamera(sh, 0); } catch (e) { D.warn(sh.id, e); }
      if (lt > 0.01) fastForward(lt);
    } finally { D.sound.mute(false); st.seeking = false; }
    if (lt > 0.01) {
      // recover the mood in force
      let m = sh.mood || inheritedMood(); for (const c of sh.cues) if (c.t <= lt) { if (c.name === 'mood') m = c.data?.mood || c.data; else if (c.data?.mood) m = c.data.mood; }
      if (m) D.sound.mood(m);
    }
    runCues(lt);
    try { applyCamera(sh, lt); } catch (e) { D.warn(sh.id, e); }
    if (!cont) {
      cam.cut = true;
      ctx.events.emit('camera:cut', { view: 'cinema:' + sh.id, source: 'cinematic' });
      E.worldHooks.preRender?.(E);
      sim(0);
      R.refreshEnvironment?.(); ctx.post.resetExposure?.();
      S.call('atmosphere', 'refresh');
      st.needWarm = sh.warm ?? (D.offline ? 24 : settings.warm);
    }
    applyOverlay();
    D.sound.sample(true);
    if (!st.seeking) ctx.events.emit('cinematic:shot', { id: F.id, shot: sh.id, index: i, t: st.t });
  }
  /** The mood left in force by earlier shots. */
  function inheritedMood() {
    const F = st.film; let m = F.mood;
    const take = (c) => { if (c.name === 'mood') m = c.data?.mood || c.data; else if (c.data?.mood) m = c.data.mood; else if (c.name === 'reveal' && !c.fn) m = 'reveal'; };
    for (let i = 0; i < st.index; i++) { const s = F.shots[i]; if (s.mood) m = s.mood; s.cues.forEach(take); }
    return m;
  }
  function fastForward(lt) {
    const sh = st.shot, sc = st.scope;
    // simulate the run-up; beyond `maxFF` seconds jump ahead, still firing state cues
    const maxFF = st.opts.maxFF ?? sh.maxFF ?? 40;
    let t = 0;
    runCues(0);
    if (lt > maxFF) { t = lt - maxFF; sc.t = t; st.t = sh.start + t; applyTracks(sh, t, 0, false); runCues(t); }
    const step = lt - t > 12 ? 1 / 10 : 1 / 20;
    while (t < lt - 1e-6) {
      const dt = Math.min(step, lt - t); t += dt;
      sc.t = t; st.t = sc.time = sh.start + t;
      applyTracks(sh, t, dt, true);
      runCues(t);
      sc._tick(dt); st.root._tick(dt);
      try { sh.update?.(sc, t, dt); } catch (e) { D.warn(sh.id, e); }
      try { applyCamera(sh, t); } catch (e) { D.warn(sh.id, e); }
      sim(dt);
    }
    world.holdTime();
  }

  // ------------------------------------------------------------------ per frame
  function advance(dt, before) {
    if (!st.playing || st.busy) return;
    if (st.skip) {
      const k = st.skip; k.t += dt;
      if (!k.done) { k.k = sat(k.t / 0.35); if (k.t >= 0.35) { k.done = true; k.t = 0; k.fn(); if (!st.playing) return; } }
      else { k.k = 1 - sat(k.t / 0.5); if (k.t >= 0.5) st.skip = null; }
    }
    if (st.paused || st.hold || dt <= 0) { world.holdTime(); return; }
    const F = st.film;
    let t = st.t + dt * settings.speed;
    if (t >= F.duration - 1e-6) {
      if (D.offline || st.opts.holdEnd) { st.t = F.duration; st.ended = true; world.holdTime(); applyOverlay(); return; }
      return finish();
    }
    let i = st.index;
    while (i < F.shots.length - 1 && t >= F.shots[i + 1].start - 1e-6) i++;
    if (i !== st.index) {
      // fire anything left in the outgoing shot only when it continues seamlessly
      if (F.shots[i].cut === false) { runCues(st.shot.dur); enterShot(i, 0, { continuous: true }); }
      else { enterShot(i, 0); st.t = t; st.scope.t = t - st.shot.start; applyCamera(st.shot, st.scope.t); applyOverlay(); return; }
    }
    const sh = st.shot, sc = st.scope, lt = t - sh.start, sdt = dt * settings.speed;
    st.t = t; sc.t = lt; sc.time = t; st.root.t = t; st.root.time = t;
    applyTracks(sh, lt, dt, before);
    runCues(lt);
    st.root._tick(sdt); sc._tick(sdt);
    if (sh.update) { try { sh.update(sc, lt, sdt); } catch (e) { D.warn(sh.id, e); } }
    try { applyCamera(sh, lt); } catch (e) { D.warn(sh.id, e); }
    applyOverlay();
    D.sound.sample(false);
  }
  function late() {
    if (!st.playing || st.busy || !st.shot) return;
    if (clock.frozen) return;
    if (st.shot.rig.live || st.shot.late) {
      try { st.shot.late?.(st.scope, st.scope.t); applyCamera(st.shot, st.scope.t); } catch (e) { D.warn(st.shot.id, e); }
    }
    // Live playback: settle temporal effects and exposure before the first visible frame of a shot.
    if (st.needWarm > 0 && !D.offline && !E.manual) {
      const n = st.needWarm; st.needWarm = 0;
      warmSync(n);
    }
  }
  function warmSync(n) {
    st.busy = true;
    const savedDt = clock.dt, dl = W.dayLength;
    try {
      clock.dt = 0; W.dayLength = 0;
      for (let i = 0; i < n; i++) {
        if (i === n - 1 || i === 1) ctx.post.resetExposure();
        cam.update(R.width / R.height);
        R.render(cam, W, clock);
      }
    } catch (e) { D.warn('warm', e); settings.warm = 0; }
    finally { clock.dt = savedDt; W.dayLength = dl; st.busy = false; }
  }

  // ------------------------------------------------------------------ ownership of camera and UI
  let styleEl = null, claimed = false, prevCtrl = null;
  const ctrl = { cinema: true, update() {} };
  ctx.registerController('cinema', ctrl);
  function hideUI(on) {
    if (typeof document === 'undefined') return;
    if (on && !styleEl) { styleEl = document.createElement('style'); styleEl.dataset.owner = ctx.id; styleEl.textContent = '.gp .layer.hud, .gp .layer.tools { opacity: 0 !important; visibility: hidden !important; }'; document.head.appendChild(styleEl); }
    else if (!on && styleEl) { styleEl.remove(); styleEl = null; }
  }
  function acquire(o) {
    st.saved = { position: cam.position.slice(), yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, fov: cam.fov, near: cam.near, exposure: cam.exposure, focusDistance: cam.focusDistance, aperture: cam.aperture, shutter: cam.shutter };
    world.begin();
    const g = S.get('gameplay');
    prevCtrl = E.activeController?.name || null;
    claimed = false;
    if (o.source !== 'gameplay' && !D.offline) {
      if (g?.active) { S.call('gameplay', 'suspend', true); claimed = 'gp'; }
      else if (!ctx.isCapture) { ctx.setController('cinema'); claimed = 'ctrl'; }
    }
    if (settings.hideUI && o.hideUI !== false && !ctx.isCapture) hideUI(true);
    // keep ambient directors quiet while we stage
    world.pin('water.ambientFleet', false);
    world.pin('interiors.autoStairs', false);
    world.pin('interiors-halls.autodoors', false);
    if (S.has('squid', 'setFrequency')) world.pin('characters-creatures.squid_freq', 0);
  }
  function release(o = {}) {
    const g = S.get('gameplay');
    const keep = o.keepWorld ?? (settings.restore === 'keep' || (settings.restore === 'auto' && st.opts.source === 'gameplay' && o.reason === 'stopped' && !st.opts.restore));
    if (keep && st.shot) {
      // hand the world back in a sane state: no authored weather extremes beyond the preset in use
      const name = W.presets[W.weatherName] ? W.weatherName : null;
      world.restore({ keepWorld: true });
      if (name) W.setWeather(name, 8);
    } else world.restore();
    if (st.saved) {
      const s = st.saved;
      Object.assign(cam, { roll: s.roll, near: s.near, exposure: s.exposure, focusDistance: s.focusDistance, aperture: s.aperture, shutter: s.shutter });
      const keepCam = o.keepCamera ?? st.opts.keepCamera ?? (st.opts.source === 'gameplay');
      if (!keepCam) { Object.assign(cam, { position: s.position, yaw: s.yaw, pitch: s.pitch, fov: s.fov }); cam.cut = true; ctx.events.emit('camera:cut', { source: 'cinematic' }); }
      else { cam.fov = clamp(cam.fov, 40, 70); cam.pitch = clamp(cam.pitch, -1.2, 1.2); }
    }
    hideUI(false);
    if (claimed === 'gp' && g) S.call('gameplay', 'suspend', false);
    else if (claimed === 'ctrl' && E.activeController === ctrl) ctx.setController(prevCtrl && E.controllers.has(prevCtrl) ? prevCtrl : 'fly');
    claimed = false;
  }

  // ------------------------------------------------------------------ transport
  const nativeRandom = Math.random;
  function start(id, o = {}) {
    let film;
    try { film = compile(id); } catch (e) { D.warn('compile ' + id, e); return false; }
    if (!film) { console.warn(`[cinema] unknown sequence '${id}'`); return false; }
    const chaining = st.playing;
    if (chaining) teardown('replaced', true);
    else { D.offline = !!o.offline; D.seed = o.seed ?? 1; if (D.offline) { D.immediate = R.immediate; R.immediate = true; } acquire(o); }
    st.film = film; st.src = id; st.opts = o; st.loop = !!o.loop; st.playing = true; st.paused = !!o.paused; st.ended = false; st.t = 0; st.gcueI = 0; st.hold = false;
    D.log = [];
    st.root = createScope(D, null, film.id); st.root.dur = film.duration; st.root.kit = kit;
    D.sound.begin(!!o.record);
    if (film.mood) D.sound.mood(film.mood, { immediate: true });
    if (film.fogbank || film.shots.some((s) => s.fogbank)) D.atmos.ensure();
    if (!D.prewarmed && S.has('creatures', 'prewarm')) { D.prewarmed = true; try { S.call('creatures', 'prewarm', ['hippogriff', 'unicorn'])?.catch?.(() => {}); } catch {} }
    if (film.setup) { try { film.setup(st.root); } catch (e) { D.warn(film.id, e); } }
    ctx.events.emit('cinematic:start', { id: film.id, title: film.title, duration: film.duration, source: o.source || 'api' });
    const t0 = clamp(+o.at || 0, 0, Math.max(0, film.duration - 1e-3));
    seekTo(t0);
    return true;
  }
  function seekTo(t) {
    const F = st.film; t = clamp(+t || 0, 0, Math.max(0, F.duration - 1e-3));
    let i = 0; while (i < F.shots.length - 1 && t >= F.shots[i + 1].start - 1e-6) i++;
    // seamless joins need their lead-in shot
    let j = i; while (j > 0 && F.shots[j].cut === false) j--;
    st.ended = false;
    leaveShot();
    st.gcueI = 0;
    while (st.gcueI < F.gcues.length && F.gcues[st.gcueI].t < F.shots[j].start - 1e-6) { const c = F.gcues[st.gcueI++]; if (c.name === 'mood') D.sound.mood(c.data?.mood || c.data); }
    if (j > 0 && !F.shots[j].mood) { st.index = j; const m = inheritedMood(); if (m) D.sound.mood(m); }
    if (j < i) {
      enterShot(j, F.shots[j].dur - 1e-3);
      for (let k = j + 1; k <= i; k++) { enterShot(k, 0, { continuous: true }); const lt = k < i ? F.shots[k].dur - 1e-3 : t - F.shots[k].start; if (lt > 0.01) { D.sound.mute(true); st.seeking = true; try { fastForward(lt); } finally { D.sound.mute(false); st.seeking = false; } } }
      applyCamera(st.shot, st.scope.t); cam.cut = true; applyOverlay();
    } else enterShot(i, t - F.shots[i].start);
  }
  function teardown(reason, keepOwnership) {
    const F = st.film;
    leaveShot();
    if (st.root) { try { F.exit?.(st.root); } catch (e) { D.warn(F.id, e); } st.root._end(); st.root = null; }
    const l = D.sound.end();
    if (l) st.lastSound = D.sound.finish(l, F.duration, F.audio || {});
    st.playing = false; st.skip = null; st.needWarm = 0;
    if (!keepOwnership) { release({ reason }); overlay.clear(); if (D.offline) { Math.random = nativeRandom; R.immediate = D.immediate; } D.offline = false; }
    st.last = { id: F.id, t: st.t, duration: F.duration };
    ctx.events.emit('cinematic:end', { id: F.id, reason, completed: reason === 'end' });
  }
  function finish() {
    const F = st.film, o = st.opts;
    if (st.attract) { nextAttract(); return; }
    if (st.loop && o.source !== 'gameplay') { start(registry.has(F.id) ? F.id : st.src, { ...o, at: 0 }); return; }
    if (st.loop && o.source === 'gameplay') {
      // a single film requested through CINEMATIC mode flows on into the attract loop
      if (o.repeat) { start(F.id, o); return; }
      beginAttract(o, F.id); return;
    }
    teardown('end');
    st.opts.onEnd?.(F.id);
    if (o.then && !st.playing) start(o.then, { ...o, then: undefined, at: 0 });
  }

  // ------------------------------------------------------------------ attract loop
  function attractList() { return ATTRACT.filter((e) => { const id = typeof e === 'string' ? e : e.id; const f = registry.get(id); return f && (!f.needs || [].concat(f.needs).every((n) => kit.has(n))); }).map((e) => (typeof e === 'string' ? e : e.id)); }
  function beginAttract(o = {}, after) {
    const list = attractList(); if (!list.length) return false;
    let i = after ? (list.indexOf(after) + 1) % list.length : 0;
    if (after && !list.includes(after)) { const k = list.indexOf(after.replace(/_\d+$/, '')); i = k >= 0 ? (k + 1) % list.length : Math.min(2, list.length - 1); }
    st.attract = { list, i };
    return playAttract(o);
  }
  function playAttract(o) {
    const A = st.attract;
    for (let k = 0; k < A.list.length; k++) {
      const id = A.list[A.i % A.list.length];
      const f = registry.get(id);
      // gameplay keeps its own title and key hints over the loop
      if (start(id, { ...o, loop: true, attract: true, at: A.n ? 0 : o.at || 0, fadeIn: Math.max(f.fadeIn ?? 0, A.n ? 1.0 : 0.6), fadeOut: Math.max(f.fadeOut ?? 0, 1.0), hideUI: o.hideUI ?? o.source !== 'gameplay' })) { A.n = (A.n || 0) + 1; return true; }
      A.i = (A.i + 1) % A.list.length;
    }
    st.attract = null; return false;
  }
  function nextAttract() { const A = st.attract; A.i = (A.i + 1) % A.list.length; if (!playAttract(st.opts)) stop(); }

  function stop() {
    if (!st.playing) return false;
    st.attract = null;
    teardown('stopped');
    return true;
  }
  function handle() {
    const h = { id: st.film.id, get time() { return st.t; }, get duration() { return st.film?.duration || 0; }, get playing() { return st.playing && st.handle === h; }, stop: () => (st.handle === h ? stop() : false), seek: (t) => api.seek(t) };
    st.handle = h; return h;
  }

  function play(id, o = {}) {
    if (id && typeof id === 'object' && !id.shots) { o = id; id = id.id; }
    o = { ...(o || {}) };
    const key = typeof id === 'object' && id?.shots ? id : resolveId(id);
    // Through gameplay when it is running, so that input, freeze and hand-back behave.
    const g = S.get('gameplay');
    if (o.source !== 'gameplay' && !o.offline && !o.direct && g?.active && typeof key === 'string') {
      if (key !== 'attract' && !registry.has(key)) { console.warn(`[cinema] unknown sequence '${id}'`); return false; }
      pendingOpts = o;
      try { g.setMode('cinematic', { id: key, force: true, silent: true }); } finally { pendingOpts = null; }
      return st.playing ? st.handle : false;
    }
    if (key === 'attract') { if (o.offline) return start(attractList()[0], o) ? handle() : false; return beginAttract(o) ? handle() : false; }
    if (o.source === 'gameplay' && !o.attract) { const f = registry.get(key); if (f?.needs && ![].concat(f.needs).every((n) => kit.has(n))) return false; }
    st.attract = null;
    return start(key, o) ? handle() : false;
  }
  let pendingOpts = null, urlId = ctx.params.get('cine');
  const urlOpts = () => { const o = {}; if (ctx.params.has('cinet')) o.at = +ctx.params.get('cinet'); if (ctx.params.has('cineloop')) o.repeat = true; return o; };

  // ------------------------------------------------------------------ frame hooks
  let preRan = false;
  const offPre = ctx.addSystem(() => { preRan = true; if (st.playing && !st.busy) { try { advance(clock.dt, true); } catch (e) { D.warn('advance', e); stop(); } } }, { realTime: true });
  // run ahead of every other pre-step system
  if (E.systems?.length) { const me = E.systems.pop(); E.systems.unshift(me); }
  const offs = [
    ctx.events.on('audio:play', (e) => D.sound.heard(e)),
    ctx.events.on('gameplay:mode', (e) => {
      if (!st.playing || D.offline) return;
      if (e.mode === 'freeze') { overlay.aspect = 0; overlay.fade = 0; overlay.title = 0; overlay.sync(); hideUI(false); st.frozenOut = true; }
      else if (st.frozenOut && e.mode === 'cinematic') { st.frozenOut = false; cam.cut = true; applyCamera(st.shot, st.scope.t); applyOverlay(); if (settings.hideUI && st.opts.hideUI !== false && !ctx.isCapture) hideUI(true); }
    }),
    ctx.input.on('keydown', (e) => {
      if (!st.playing || D.offline || claimed !== 'ctrl') return false;
      if (e.code === 'Escape') { stop(); return true; }
      if (e.code === 'Enter' || e.code === 'ArrowRight') { api.next(); return true; }
      return false;
    }, 60),
  ];

  const info = (f) => ({ id: f.id, title: f.title || f.id, titleZh: f.titleZh || '', kind: f.kind || 'film', duration: f.duration ?? (f.shots ? f.shots.reduce((a, s) => a + (s.dur || 0), 0) : 0), description: f.description || '', available: !f.needs || [].concat(f.needs).every((n) => kit.has(n)) });

  const api = {
    /** play(id, {at, loop, paused, fadeIn, fadeOut, letterbox, keepCamera, onEnd}) -> handle | false */
    play: (id, o) => play(id, { ...(o || {}), ...(pendingOpts || {}) }),
    stop,
    /** Ids of playable films. list({all:true}) includes ambient pieces; list({info:true}) returns records. */
    list(o = {}) {
      const all = [...registry.values()].filter((f) => o.all || o.info === 'all' || !f.hidden);
      if (o.info || o.details) return [{ id: 'attract', title: 'Attract loop', titleZh: '巡游', kind: 'loop', duration: 0, available: true }, ...all.map(info)];
      return all.map((f) => f.id);
    },
    info: (id) => { const f = registry.get(resolveId(id)); return f ? info(f) : null; },
    /** CINEMATIC mode entry. */
    enter(o = {}) {
      if (urlId) { const id = urlId; urlId = null; const k = resolveId(id); if (k === 'attract' || registry.has(k)) return play(k, { ...o, ...urlOpts() }); console.warn(`[cinema] unknown ?cine=${id}`); }
      return play('attract', o);
    },
    start(o = {}) { return typeof o === 'string' ? api.play(o) : api.enter(o); },
    tour(o = {}) { return api.play('tour', o); },
    exit: () => stop(),
    default: 'attract',
    seek(t) { if (!st.playing) return false; seekTo(t); return st.t; },
    get time() { return st.playing ? st.t : 0; },
    get duration() { return st.playing ? st.film.duration : 0; },
    get playing() { return st.playing; },
    get isPlaying() { return st.playing; },
    get active() { return st.playing; },
    get current() { return st.playing ? st.film.id : null; },
    get id() { return st.playing ? st.film.id : null; },
    get shot() { return st.playing && st.shot ? { id: st.shot.id, index: st.index, t: st.t - st.shot.start, duration: st.shot.dur } : null; },
    get progress() { return st.playing ? st.t / st.film.duration : 0; },
    get attract() { return !!st.attract; },
    pause(p = true) { st.paused = !!p; return st.paused; },
    resume() { st.paused = false; },
    get paused() { return st.paused; },
    /** Skip to the next shot, or to the next film of the attract loop. */
    next() {
      if (!st.playing) return false;
      const go = () => {
        if (st.attract && (st.film.kind !== 'ambient' && st.film.kind !== 'tour' || st.index >= st.film.shots.length - 1)) return nextAttract();
        let i = st.index + 1; while (i < st.film.shots.length && st.film.shots[i].cut === false) i++;
        if (i < st.film.shots.length) seekTo(st.film.shots[i].start);
        else if (st.opts.source === 'gameplay') beginAttract(st.opts, st.film.id);
        else finish();
      };
      if (ctx.isCapture || D.offline) go(); else st.skip = { t: 0, k: 0, fn: go };
      return true;
    },
    skip() { return api.next(); },
    prev() { if (!st.playing) return false; const i = st.t - st.shot.start > 2 ? st.index : Math.max(0, st.index - 1); seekTo(st.film.shots[i].start); return true; },
    shots(id) { const F = id ? compile(id) : st.film; return F ? F.shots.map((s) => ({ id: s.id, start: +s.start.toFixed(3), duration: s.dur, cues: s.cues.filter((c) => !c.quiet).map((c) => ({ t: +(s.start + c.t).toFixed(2), name: c.name })) })) : []; },
    /** Register a custom film definition. */
    register(def) { if (!def?.id) return false; registry.set(def.id, def); return true; },
    unregister(id) { return registry.delete(id); },
    settings,
    setLetterbox(a) { settings.letterbox = a === null || a === undefined ? null : +a; if (st.playing) applyOverlay(); },
    /** What the staging calls of the current or last film achieved. */
    report: () => ({ log: D.log.slice(), missing: [...S.missing], failures: Object.fromEntries(S.failures) }),
    soundtrack: () => (st.playing && D.sound.log ? D.sound.finish(D.sound.log, st.film.duration, st.film.audio || {}) : st.lastSound),

    // ---- offline rendering interface (tools/cinema-render.mjs)
    offline: {
      begin(id, o = {}) { stop(); return !!start(id, { ...o, offline: true, source: 'render' }); },
      /** Advance exactly one output frame. Returns true when a cut happened and warm-up frames are wanted. */
      async frame(dt, first = false) {
        if (!st.playing) return -1;
        if (!first) {
          clock.fixedStep = dt;
          E.frame(dt, { render: false });
        }
        const n = st.needWarm; st.needWarm = 0;
        return n;
      },
      async render() { E.worldHooks.preRender?.(E); R.render(cam, W, clock); if (R.pending?.size) await R.whenIdle(); },
      /** Render `n` frames with the simulation held so streaming, TAA and exposure settle. */
      async warm(n = 20) {
        const savedDt = clock.dt, dl = W.dayLength, sh = cam.shutter;
        st.busy = true; clock.dt = 0; W.dayLength = 0; cam.shutter = 0;
        try {
          if (D.atmos.loading) await D.atmos.loading;
          if (R.pending?.size) await R.whenIdle();
          for (let i = 0; i < n; i++) {
            if (i === 0 || i === Math.floor(n / 2) || i === n - 1) ctx.post.resetExposure();
            if (i === 1) R.refreshEnvironment?.();
            E.modules.update(0, 'update'); E.modules.update(0, 'lateUpdate');
            if (st.shot) { applyTracks(st.shot, st.scope.t, 0, false); }
            E.worldHooks.preRender?.(E);
            R.render(cam, W, clock);
            if (R.pending?.size) await R.whenIdle();
            if (i % 6 === 5) await ctx.device.queue.onSubmittedWorkDone();
          }
        } finally { clock.dt = savedDt; W.dayLength = dl; cam.shutter = sh; st.busy = false; }
        await ctx.device.queue.onSubmittedWorkDone();
      },
      /** Advance without rendering (for contact sheets). */
      skip(seconds, step = 1 / 15) {
        let left = seconds;
        while (left > 1e-6 && st.playing && !st.ended) {
          const dt = Math.min(step, left); left -= dt;
          const saved = clock.dt; clock.dt = dt; clock.time += dt;
          advance(dt, true); preRan = true; E.simulate(dt); preRan = false; late(); E.worldHooks.preRender?.(E); clock.dt = saved;
        }
        return st.t;
      },
      end() { stop(); return st.lastSound; },
      get ended() { return st.ended; },
    },
    debug: { D, st, kit, compile, overlay },
  };

  // ------------------------------------------------------------------ lifecycle
  const core = {
    api,
    update(dt) {
      // hogwarts.advance() simulates without running pre-step systems
      if (st.busy) return;
      if (!preRan && st.playing && dt > 0) advance(dt, false);
      preRan = false;
    },
    lateUpdate() { late(); },
    ready() {
      if (urlId && !st.playing) {
        const g = S.get('gameplay'), id = urlId; urlId = null;
        play(id, g?.active ? urlOpts() : { ...urlOpts(), direct: true });
      }
    },
    dispose() { stop(); D.atmos.dispose(); offPre(); offs.forEach((f) => f?.()); hideUI(false); },
  };
  return core;
}
