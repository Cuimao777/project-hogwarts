// Borrowing the world for a few minutes, and giving it back exactly as it was.
import { safe, norm, lerp, clamp, hashString } from './util.js';

export const LOOK = {
  hour: 21.6, season: 0.625,
  weather: { name: 'starry', cloudCover: 0.06, cloudDensity: 0.35, rain: 0, snowfall: 0, fog: 0.03, mist: 0.22, wind: 0.12, gust: 0.2, storm: 0, lightning: 0, overcast: 0, wetness: 0, snow: 0, visibility: 1, starBoost: 1.7, moonBoost: 0.75 },
};

/** Choose where on the lake the boat travels, from the plan alone. */
export function chooseStage(plan) {
  const B = (plan.buildings || []).filter((b) => b.tier === 'primary' && b.center);
  let cx = 0, cz = 0, top = 0, n = 0;
  for (const b of B) { cx += b.center[0]; cz += b.center[1]; top = Math.max(top, b.apexY || b.topY || 0); n++; }
  if (n) { cx /= n; cz /= n; } else { cx = 30; cz = -20; top = 240; }
  const rail = plan.rails?.black_lake;
  const aim = rail?.[3]?.target || [cx, (plan.G || 64) + (top - (plan.G || 64)) * 0.22, cz];
  const route = plan.boatRoute?.path || plan.rails?.boat_crossing;
  const ri = plan.boatRoute?.revealIndex ?? 8;
  let p = [270, 0, 500];
  if (route && route[ri + 2]) {
    // a little way past the reveal point, where the castle fills the frame
    const a = route[ri + 2], b = route[ri + 3] || a;
    p = [lerp(a[0], b[0], 0.25), 0, lerp(a[2], b[2], 0.25)];
  }
  // angular extent of the castle from here
  const d = norm([aim[0] - p[0], 0, aim[2] - p[2]]);
  const yaw = Math.atan2(-d[0], -d[2]); // stage -Z faces the castle
  const dist = Math.hypot(aim[0] - p[0], aim[2] - p[2]);
  let lo = 0, hi = 0, el = 0;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const b of B) {
    const x = b.center[0] - p[0], z = b.center[1] - p[2];
    const lx = c * x - s * z, lz = s * x + c * z;
    const az = Math.atan2(lx, -lz); lo = Math.min(lo, az); hi = Math.max(hi, az);
    el = Math.max(el, Math.atan2(b.apexY || b.topY || 0, Math.hypot(lx, lz)));
  }
  return { origin: p, yaw, aim, dist, top, halfW: Math.max(0.25, (hi - lo) / 2), mid: (hi + lo) / 2, el: el || 0.4 };
}

// moon high over the left shoulder, so its glitter stays off the water ahead
export const MOON = [-0.8, 0.55, 0.25];

const CAMK = ['yaw', 'pitch', 'roll', 'fov', 'near', 'exposure', 'focusDistance', 'aperture', 'shutter'];

export class Takeover {
  constructor(ctx) { this.ctx = ctx; this.saved = null; }
  svc(n) { return this.ctx.services.get(n); }

  begin(stage) {
    const ctx = this.ctx, W = ctx.world, cam = ctx.camera, r = ctx.renderer, E = ctx.engine;
    const gp = this.svc('gameplay'), mg = this.svc('magic'), au = this.svc('audio'), at = this.svc('atmosphere'), wa = this.svc('water'), bo = this.svc('boats');
    const S = (this.saved = {});

    // gameplay first: an external cinematic may hand state back when it stops
    S.gp = gp && gp.active ? { mode: gp.mode, sub: gp.submode } : null;
    if (S.gp) {
      safe(() => { if (gp.inputCaptured) gp.debug?.ui?.closeModal?.(true); });
      if (gp.mode === 'freeze') safe(() => { if (gp.debug?.unfreeze) gp.debug.unfreeze(); else gp.setMode('free', { silent: true }); });
      if (gp.mode === 'cinematic' && (gp.debug?.cinematic?.external || (!gp.debug && this.svc('cinematics')))) { safe(() => gp.setMode('free', { silent: true })); S.resumeCine = true; }
      safe(() => gp.debug?.fx?.cancel?.());
    } else {
      const ci = this.svc('cinematics');
      if (ci && safe(() => ci.active || ci.playing || ci.isPlaying, false)) safe(() => ci.stop?.());
    }
    S.ctrl = E.activeController?.name || null;
    S.cam = { position: [...cam.position] }; for (const k of CAMK) S.cam[k] = cam[k];
    S.frozen = ctx.clock.frozen; S.timeScale = ctx.clock.timeScale;
    S.magic = mg ? safe(() => mg.enabled, undefined) : undefined;

    if (S.gp) safe(() => gp.suspend(true));
    if (S.gp?.mode === 'director') safe(() => gp.director?.stop?.());
    ctx.registerController('letter', { update() {} });
    if (!S.gp) ctx.setController('letter');
    if (mg?.setEnabled) safe(() => mg.setEnabled(false));
    ctx.input.unlockPointer();
    if (ctx.clock.frozen) ctx.clock.freeze(false);
    ctx.clock.timeScale = 1;

    // hide other interfaces
    S.ui = [];
    for (const el of ctx.ui.root.children) if (el.dataset.owner !== ctx.id) { S.ui.push([el, el.style.visibility]); el.style.visibility = 'hidden'; }

    // world
    S.w = { hour: W.hour, day: W.day, dayLength: W.dayLength, daysPerYear: W.daysPerYear, season: W.season, weatherName: W.weatherName, weather: { ...W.weather }, weatherTarget: { ...W.weatherTarget }, weatherFrom: { ...W.weatherFrom },
      transition: W.transition, transitionDur: W.transitionDur, wetness: W.wetness, puddles: W.puddles, weatherSnow: W.weatherSnow, overrides: { ...W.overrides }, wind: W.wind.angle, moonDir: W.moonDirOverride, moonPhase: W.moonPhaseOverride };
    S.mask = r.mainView.mask;
    S.post = { ...ctx.post.settings };
    if (at) { S.tune = at.tune ? { ...at.tune } : null; S.feat = at.features ? { ...at.features } : null; S.sea = safe(() => at.cloudSea, 0) || 0; if (S.sea) safe(() => at.setCloudSea(0)); }
    if (wa?.settings) S.water = { ...wa.settings };
    if (bo?.settings) { S.boats = { ...bo.settings }; bo.settings.ambient = false; }

    W.dayLength = 0; W.daysPerYear = 0; W.overrides = {};
    W.setSeason(LOOK.season);
    W.setWeather({ ...LOOK.weather }, 0);
    W.wetness = 0; W.puddles = 0; W.weatherSnow = 0;
    W.wind.angle = 0.6;
    const md = stage.dirW(norm(MOON));
    if (at?.setMoonDir) { at.setMoonDir(md); at.setMoonPhase?.(0.42); } else { W.moonDirOverride = md; W.moonPhaseOverride = 0.42; }
    W.setTime(LOOK.hour);
    W.update(0, ctx.clock.time);

    // every window alight
    S.groups = [];
    const L = ctx.lights, names = new Set();
    for (const rm of ctx.plan.rooms || []) if (rm.lightGroup) names.add(rm.lightGroup);
    for (const w of ctx.plan.windows || []) if (w.lightGroup) names.add(w.lightGroup);
    for (const g of L.groupList) if (/^(castle:(glow|lamps)|facade:|room:)/.test(g.name)) names.add(g.name);
    for (const n of names) {
      const g = L.groupByName.get(n); if (!g) continue;
      S.groups.push({ g, manual: g.manual, intensity: g.intensity, target: g.target, fade: g.fade });
      const h = (hashString(n) % 1000) / 1000;
      const v = /^castle:/.test(n) ? 1 : h < 0.08 ? 0.35 : 0.85 + h * 0.3;
      S.groups[S.groups.length - 1].v = v;
      g.manual = true; g.target = g.intensity = v; g.fade = 0; L._writeGroup(g);
    }
    const owner = ctx.engine.services.owners?.get('castle');
    S.glow = [];
    for (const [k, v] of [['glow', 2.4], ['extra', 2.0], ['lifeGlow', 1.6]]) {
      const gc = owner && E.controls.get(owner + '.' + k);
      if (gc?.get && gc.set) { const was = safe(() => gc.get(), null); if (typeof was === 'number') { S.glow.push([gc, was, Math.max(was, v)]); safe(() => gc.set(Math.max(was, v))); } }
    }
    if (at?.tune) for (const [k, v] of [['sky', 0.75], ['haze', 0.6], ['aerial', 0.75]]) if (typeof at.tune[k] === 'number') at.tune[k] *= v;

    Object.assign(ctx.post.settings, { autoExposure: 0, exposureBias: 0, fade: 1, motionBlur: 0, saturation: 1, contrast: 1, vignette: 0.35, bloom: 0.08 });
    if (wa?.settings) Object.assign(wa.settings, { waves: 0.8, mist: 0.25, glitter: 0.6 });

    // sound
    if (au) {
      S.mood = safe(() => au.moodSetting ?? 'auto', 'auto');
      safe(() => au.setMood('silence'));
      safe(() => au.stopAll?.());
      this.ambience(0);
    }

    // a lantern on the water for glints, and a few distant companions
    this.lamp = ctx.lights.add({ position: [0, -100, 0], color: [1, 0.6, 0.28], intensity: 0, radius: 10, size: 0.15, flicker: 0.08, volumetric: 0.3, enabled: false, tag: 'letter' });
    this.lamp.owner = ctx.id;
    this.fleet = [];
    this.stage = stage;
    cam.roll = 0; cam.exposure = 0; cam.shutter = 0; cam.near = 0.03;
    r.refreshEnvironment?.(); at?.refresh?.();
  }

  /** 0 silences the world's own ambience; 1 lets the night lake through softly. */
  ambience(k, alt = 0) {
    const au = this.svc('audio'); if (!au?.setEnvironment) return;
    const q = Math.round(k * 20) / 20, a = Math.round(alt / 10) * 10;
    const key = q + ':' + a; if (key === this._amb) return; this._amb = key;
    safe(() => au.setEnvironment({ wind: 0.08 * q, gust: 0, rain: 0, snow: 0, storm: 0, altitude: a, interior: 0, open: 0, underwater: 0, depth: 0, lake: 0.5 * q, stream: 0, falls: 0, forest: 0, trees: 0, day: 0, night: 0, dawn: 0, summer: 0, crowd: 0, rush: 0, drips: 0, clock: 0, feast: 0, magicRoom: 0, fire: 0, frozen: 0 }));
  }

  /** Castle lights, held low behind the fog and brought up as it parts. */
  castleLight(k) {
    const S = this.saved; if (!S) return;
    const q = Math.round(clamp(k) * 24) / 24; if (q === this._cl) return; this._cl = q;
    for (const [gc, , v] of S.glow) safe(() => gc.set(v * lerp(0.15, 1, q)));
    if (!S.glow.length) for (const e of S.groups) { e.g.target = e.g.intensity = e.v * lerp(0.2, 1, q); this.ctx.lights._writeGroup(e.g); }
    const bo = this.svc('boats');
    if (bo?.settings && typeof S.boats?.lantern === 'number') bo.settings.lantern = S.boats.lantern * lerp(0.25, 1, q);
  }

  showWorld(on) {
    const r = this.ctx.renderer, at = this.svc('atmosphere');
    // another module (a pocket interior letting go) may rewrite the mask under us
    if (this._wrote !== undefined && r.mainView.mask !== this._wrote && r.mainView.mask !== 0) { this.saved.mask = r.mainView.mask; this._shown = undefined; }
    if (this._shown === on) return; this._shown = on;
    r.mainView.mask = on ? this.saved.mask : 0;
    this._wrote = r.mainView.mask;
    if (at?.features && this.saved.feat) at.features.fog = on ? this.saved.feat.fog : false;
    if (on) { r.refreshEnvironment?.(); }
  }

  /** Distant lantern boats crossing ahead. */
  companions(on) {
    const bo = this.svc('boats'); if (!bo?.launch) return;
    if (on === !!this.fleet.length || (on && this._tried)) return;
    if (!on) { for (const id of this.fleet) safe(() => bo.remove(id)); this.fleet = []; this._tried = false; return; }
    this._tried = true;
    const st = this.stage;
    const lanes = [[-70, -150], [-95, -190], [-58, -215], [85, -170], [110, -230], [-130, -260], [60, -260]];
    for (const [x, z] of lanes) {
      const a = st.toWorld([x, 0, z]), b = st.toWorld([x * 0.5, 0, z - 260]);
      const id = safe(() => bo.launch([a, b], { speed: 1.6, lantern: true, startAt: 0.05, dock: false, persist: false }), null);
      if (id != null) this.fleet.push(id);
    }
  }

  end() {
    const S = this.saved; if (!S) return;
    const ctx = this.ctx, W = ctx.world, cam = ctx.camera, r = ctx.renderer;
    const gp = this.svc('gameplay'), mg = this.svc('magic'), au = this.svc('audio'), at = this.svc('atmosphere'), wa = this.svc('water'), bo = this.svc('boats');
    this.companions(false);
    this.lamp?.remove(); this.lamp = null;
    this.wake?.remove?.(); this.wake = null;
    if (this._wrote !== undefined && r.mainView.mask !== this._wrote && r.mainView.mask !== 0) S.mask = r.mainView.mask;
    r.mainView.mask = S.mask; this._shown = undefined; this._wrote = undefined; this._amb = null; this._cl = undefined;

    const w = S.w;
    W.overrides = { ...w.overrides };
    W.day = w.day; W.dayLength = w.dayLength; W.daysPerYear = w.daysPerYear;
    if (at?.setMoonDir) { at.setMoonDir(w.moonDir); at.setMoonPhase?.(w.moonPhase); }
    W.moonDirOverride = w.moonDir; W.moonPhaseOverride = w.moonPhase;
    W.setSeason(w.season);
    W.setWeather({ ...w.weatherTarget, name: w.weatherName }, 0);
    Object.assign(W, { weatherName: w.weatherName, weather: { ...w.weather }, weatherFrom: { ...w.weatherFrom }, transition: w.transition, transitionDur: w.transitionDur, wetness: w.wetness, puddles: w.puddles, weatherSnow: w.weatherSnow });
    W.wind.angle = w.wind;
    W.setTime(w.hour);
    W.update(0, ctx.clock.time);

    for (const { g, manual, intensity, target, fade } of S.groups) { g.manual = manual; g.intensity = intensity; g.target = target; g.fade = fade; ctx.lights._writeGroup(g); }
    safe(() => this.svc('roomLights')?.schedule?.refresh?.());
    for (const [gc, was] of S.glow) safe(() => gc.set(was));
    Object.assign(ctx.post.settings, S.post);
    if (at) { if (S.tune) Object.assign(at.tune, S.tune); if (S.feat) Object.assign(at.features, S.feat); if (S.sea) safe(() => at.setCloudSea(S.sea)); }
    if (S.water && wa?.settings) Object.assign(wa.settings, S.water);
    if (S.boats && bo?.settings) Object.assign(bo.settings, S.boats);

    cam.position = [...S.cam.position]; for (const k of CAMK) cam[k] = S.cam[k];
    cam.cut = true;
    for (const [el, v] of S.ui) el.style.visibility = v;

    if (au) { safe(() => au.setEnvironment?.(null)); safe(() => au.stopAll?.()); safe(() => au.setMood(S.mood)); }
    ctx.clock.timeScale = S.timeScale;
    if (S.gp && gp) {
      safe(() => gp.suspend(false));
      // suspend() may nudge the camera; put it back once more for the free modes
      if (gp.mode !== 'explore' && !(gp.mode === 'fly' && gp.submode === 'broom')) { cam.position = [...S.cam.position]; for (const k of CAMK) cam[k] = S.cam[k]; }
      else for (const k of ['fov', 'near', 'exposure', 'aperture', 'focusDistance', 'roll', 'shutter']) cam[k] = S.cam[k];
      if (S.resumeCine) safe(() => gp.setMode('cinematic', { silent: true }));
      safe(() => gp.debug?.syncMagic?.());
    } else {
      ctx.setController(S.ctrl && ctx.engine.controllers.has(S.ctrl) ? S.ctrl : 'fly');
      if (mg?.setEnabled && S.magic !== undefined) safe(() => mg.setEnabled(S.magic));
      if (S.frozen) ctx.clock.freeze(true);
    }
    ctx.engine.controllers.delete('letter');
    r.refreshEnvironment?.(); ctx.post.resetExposure?.(); safe(() => at?.refresh?.());
    ctx.events.emit('camera:cut', { source: 'letter' });
    this.saved = null;
  }
}
