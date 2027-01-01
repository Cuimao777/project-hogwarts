// World-state control for cinematics: snapshot, discontinuous application at cuts, continuous tracks, restore.
import { WEATHER_DEFAULTS, SEASONS, seasonWeights, parseTime } from '../../engine/worldState.js';
import { clamp, lerp, sat, smooth, norm, bearing, isVec } from './curve.js';

export const seasonPhase = (s) => (typeof s === 'string' && SEASONS[s.toLowerCase()] !== undefined ? SEASONS[s.toLowerCase()] : parseFloat(s));
const hourDiff = (a, b) => { const d = Math.abs(a - b) % 24; return Math.min(d, 24 - d); };
const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };

/** Find the hour at which the sun stands at elevation `y` (sine of elevation) on the given side of noon. */
export function hourForSun(W, y, evening = true, season) {
  const saveH = W.hour, saveS = W.season;
  if (season !== undefined) W.season = seasonPhase(season);
  const at = (h) => { W.hour = h; W._celestial(); return W.sunDir[1]; };
  let lo = 12.5, hi = evening ? 24 : 0.5;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (at(m) > y) lo = m; else hi = m; }
  W.hour = saveH; W.season = saveS; W._celestial();
  return (lo + hi) / 2;
}

const SUN_NAMES = { golden: [0.13, true], sunset: [0.04, true], dusk: [-0.05, true], blue: [-0.1, true], late: [0.24, true], dawn: [0.06, false], sunrise: [0.02, false], firstlight: [-0.08, false], morning: [0.3, false] };

export function createWorldDriver(ctx) {
  const W = ctx.world, E = ctx.engine, R = ctx.renderer, post = ctx.post;
  const svc = (n) => { const s = ctx.services.get(n); return s && !s.fallback ? s : null; };
  const atmo = () => svc('atmosphere');
  let saved = null;
  const touched = { tune: new Set(), post: new Set(), water: new Set(), grade: false, sea: false, moon: false, groups: new Map(), controls: new Map(), pinned: new Map(), glow: false };
  let cur = { clouds: 0, absHour: null, sea: 0, gradeKey: '', weatherKey: '' };

  // ---------------------------------------------------------------- snapshots
  function snapshot() {
    const A = atmo(), water = svc('water');
    return {
      hour: W.hour, day: W.day, dayLength: W.dayLength, daysPerYear: W.daysPerYear, season: W.season,
      weatherName: W.weatherName, weather: { ...W.weather }, weatherTarget: { ...W.weatherTarget }, weatherFrom: { ...W.weatherFrom }, transition: W.transition, transitionDur: W.transitionDur,
      wetness: W.wetness, puddles: W.puddles, weatherSnow: W.weatherSnow, overrides: { ...W.overrides },
      windAngle: W.wind.angle, moonDirOverride: W.moonDirOverride, moonPhaseOverride: W.moonPhaseOverride, timeScale: ctx.clock.timeScale,
      tune: A?.tune ? { ...A.tune } : null, post: { ...post.settings }, water: water?.settings ? { ...water.settings } : null,
      sea: safe(() => A?.cloudSea, 0) || 0,
      grade: safe(() => A?.gradeOverride ?? A?.getGradeOverride?.(), null),
    };
  }
  function begin() {
    if (saved) return;
    saved = snapshot();
    W.dayLength = 0; W.daysPerYear = 0; ctx.clock.timeScale = 1;
    cur = { absHour: null, sea: saved.sea, gradeKey: '', weatherKey: '' };
  }
  function restore({ keepWorld = false } = {}) {
    if (!saved) return;
    const S = saved, A = atmo(), water = svc('water');
    saved = null;
    releaseGroups();
    for (const [id, v] of touched.controls) safe(() => E.controls.get(id)?.set?.(v));
    touched.controls.clear(); touched.pinned.clear();
    if (A?.tune && S.tune) for (const k of touched.tune) A.tune[k] = S.tune[k];
    for (const k of touched.post) post.settings[k] = S.post[k];
    if (water?.settings && S.water) for (const k of touched.water) water.settings[k] = S.water[k];
    if (touched.grade) safe(() => A?.setGrade?.(S.grade || null));
    if (touched.sea) safe(() => A?.setCloudSea?.(S.sea, 0));
    if (touched.moon) { W.moonDirOverride = S.moonDirOverride; W.moonPhaseOverride = S.moonPhaseOverride; }
    touched.tune.clear(); touched.post.clear(); touched.water.clear(); touched.grade = touched.sea = touched.moon = false;
    W.lightning.age = 99; W.lightning.hold = false; W._evalLightning?.();
    ctx.clock.timeScale = S.timeScale;
    W.dayLength = S.dayLength; W.daysPerYear = S.daysPerYear;
    if (!keepWorld) {
      W.overrides = { ...S.overrides };
      W.wind.angle = S.windAngle;
      if (Math.abs(W.season - S.season) > 1e-6) W.setSeason(S.season);
      W.setWeather({ ...S.weatherTarget, name: S.weatherName }, 0);
      W.weather = { ...S.weather }; W.weatherTarget = { ...S.weatherTarget }; W.weatherFrom = { ...S.weatherFrom };
      W.transition = S.transition; W.transitionDur = S.transitionDur;
      W.wetness = S.wetness; W.puddles = S.puddles; W.weatherSnow = S.weatherSnow;
      W.day = S.day;
      W.setTime(S.hour);
    } else {
      W.overrides = { ...S.overrides };
      W.weatherTarget = { ...W.weather }; W.transition = 1;
      W.update(0, ctx.clock.time);
    }
    R.refreshEnvironment?.(); post.resetExposure?.();
  }

  // ---------------------------------------------------------------- helpers
  function resolveHour(t, season) {
    if (t === undefined || t === null) return undefined;
    if (typeof t === 'number') return t;
    if (typeof t === 'object') return hourForSun(W, t.sun ?? 0.1, t.evening ?? !t.morning, season ?? W.season);
    if (SUN_NAMES[t]) return hourForSun(W, SUN_NAMES[t][0], SUN_NAMES[t][1], season ?? W.season);
    return parseTime(t);
  }
  /** 'moonlit' | {base:'moonlit', fog:0.4} | {fog:0.4} -> {name, params} */
  function resolveWeather(w) {
    if (!w) return null;
    if (typeof w === 'string') { const name = W.resolveWeather(w); return W.presets[name] ? { name, params: { ...WEATHER_DEFAULTS, ...W.presets[name] } } : null; }
    const { base, name: nm, ...rest } = w;
    const b = base || nm;
    const name = b ? W.resolveWeather(b) : 'custom';
    const pre = b && W.presets[name] ? W.presets[name] : b ? {} : W.weatherTarget;
    return { name: b ? name : 'custom', params: { ...WEATHER_DEFAULTS, ...pre, ...rest } };
  }
  const moonVec = (m) => (!m ? null : m.length === 2 ? bearing(m[0], m[1]) : norm(m));

  function setGroup(name, v, fade = 0) {
    const L = ctx.lights, g = L.groupByName?.get(name); if (!g) return;
    if (!touched.groups.has(name)) touched.groups.set(name, { manual: !!g.manual, target: g.target });
    L.setGroup(name, v, { fade });
  }
  function releaseGroups() {
    if (!touched.groups.size) return;
    const L = ctx.lights;
    for (const [name, o] of touched.groups) { const g = L.groupByName.get(name); if (!g) continue; if (o.manual) L.setGroup(name, o.target, { fade: 0 }); else { g.manual = false; if (!/^(room|facade):/.test(name)) L.setGroup(name, o.target, { fade: 0, manual: false }); } }
    touched.groups.clear();
    safe(() => ctx.services.get('roomLights')?.schedule?.refresh?.());
  }
  /** Light a share of the castle's windows. */
  function lightCastle(share = 0.85, level = 1, rest) {
    const L = ctx.lights; if (!L.groupList) return;
    for (const g of L.groupList) {
      if (!/^(room|facade):/.test(g.name)) continue;
      let h = 2166136261; for (let i = 0; i < g.name.length; i++) h = Math.imul(h ^ g.name.charCodeAt(i), 16777619);
      const u = ((h >>> 0) % 1000) / 1000;
      if (u < share) setGroup(g.name, level * (0.65 + 0.35 * ((u * 13.7) % 1)));
      else if (rest !== undefined) setGroup(g.name, rest);
    }
  }
  /** A control held for the whole session, across cuts. */
  function pin(id, v) { if (control(id, v)) touched.pinned.set(id, v); }
  function control(id, v) {
    const c = E.controls?.get(id); if (!c?.set) return false;
    if (!touched.controls.has(id)) touched.controls.set(id, safe(() => c.get?.()));
    safe(() => c.set(v)); return true;
  }

  function applyLook(env, keep) {
    const A = atmo(), water = svc('water');
    // anything the previous shot changed and this one does not mention returns to its saved value
    if (!keep) {
      if (A?.tune) for (const k of touched.tune) if (!env.tune || !(k in env.tune)) A.tune[k] = saved.tune[k];
      for (const k of touched.post) if (!env.post || !(k in env.post)) post.settings[k] = saved.post[k];
      if (water?.settings) for (const k of touched.water) if (!env.water || !(k in env.water)) water.settings[k] = saved.water[k];
      if (touched.grade && !env.grade) { safe(() => A?.setGrade?.(saved.grade || null)); cur.gradeKey = ''; }
      if (touched.sea && env.cloudSea === undefined) setSea(saved.sea, true);
      if (touched.moon) { if (env.moon === undefined) W.moonDirOverride = saved.moonDirOverride; if (env.moonPhase === undefined) W.moonPhaseOverride = saved.moonPhaseOverride; }
      for (const [id, v] of touched.controls) if (!env.controls || !(id in env.controls)) safe(() => E.controls.get(id)?.set?.(touched.pinned.has(id) ? touched.pinned.get(id) : v));
      releaseGroups();
    }
    if (env.tune) setTune(env.tune);
    if (env.post) setPost(env.post);
    if (env.water) setWater(env.water);
    if (env.grade) setGrade(env.grade);
    if (env.cloudSea !== undefined) setSea(env.cloudSea, true);
    if (env.moon !== undefined) { touched.moon = true; W.moonDirOverride = moonVec(env.moon); }
    if (env.moonPhase !== undefined) { touched.moon = true; W.moonPhaseOverride = env.moonPhase; }
    if (env.controls) for (const k in env.controls) control(k, env.controls[k]);
    if (env.lights) {
      if (env.lights.castle !== undefined) lightCastle(typeof env.lights.castle === 'number' ? env.lights.castle : env.lights.castle.share, env.lights.castle.level ?? 1, env.lights.castle.rest);
      for (const k in env.lights) if (k !== 'castle') setGroup(ctx.plan.roomById[k]?.lightGroup || k, env.lights[k]);
    }
  }
  function setTune(o) { const T = atmo()?.tune; if (!T || !saved) return; for (const k in o) { if (k === 'indoorDust' && !touched.tune.has(k) && saved.tune) saved.tune[k] = T[k]; touched.tune.add(k); T[k] = o[k]; } }
  function setPost(o) { for (const k in o) { touched.post.add(k); post.settings[k] = o[k]; } }
  function setWater(o) { const s = svc('water')?.settings; if (!s) return; for (const k in o) if (k in s) { touched.water.add(k); s[k] = o[k]; } }
  function setGrade(g) {
    const A = atmo(); if (!A?.setGrade) return;
    const key = JSON.stringify(g, (k, v) => (typeof v === 'number' ? Math.round(v * 500) / 500 : v));
    if (key === cur.gradeKey) return;
    cur.gradeKey = key; touched.grade = true; safe(() => A.setGrade(g));
  }
  function setSea(k, jump) {
    const A = atmo(); if (!A?.setCloudSea) return;
    k = sat(k); if (Math.abs(k - cur.sea) < 1e-4 && touched.sea) return;
    touched.sea = true; cur.sea = k;
    safe(() => A.setCloudSea(k, 0));
  }

  // ---------------------------------------------------------------- discontinuous application at a cut
  function apply(env = {}, { keep = false, day } = {}) {
    if (!saved) begin();
    W.dayLength = 0;
    let jumped = false;
    if (env.season !== undefined) { const p = seasonPhase(env.season); if (isFinite(p) && Math.abs(p - W.season) > 1e-4) { W.setSeason(p); jumped = true; } }
    const wx = resolveWeather(env.weather);
    if (wx) {
      const key = JSON.stringify(wx);
      if (key !== cur.weatherKey || W.weatherName !== wx.name) {
        W.setWeather({ ...wx.params, name: wx.name }, 0);
        cur.weatherKey = key;
      }
    }
    if (!keep) {
      W.overrides = {};
      if (env.wind === undefined) W.wind.angle = saved.windAngle;
      if (env.clouds) W.cloudOffset = [env.clouds[0], env.clouds[1]];
      W.lightning.age = 99; W.lightning.hold = false; W._evalLightning?.();
    }
    if (env.snow !== undefined) W.overrides.snowCover = env.snow;
    if (env.wet !== undefined) W.overrides.wetness = env.wet;
    if (env.wind !== undefined) { if (typeof env.wind === 'number') W.wind.angle = env.wind; else { if (env.wind.angle !== undefined) W.wind.angle = env.wind.angle; if (env.wind.strength !== undefined) W.overrides.wind = env.wind.strength; if (env.wind.gust !== undefined) W.overrides.gust = env.wind.gust; } }
    applyLook(env, keep);
    const d = env.day ?? day;
    if (d !== undefined && W.day !== d) { W.day = d; jumped = true; }
    const h = resolveHour(env.time, env.season);
    if (h !== undefined && isFinite(h)) {
      const hh = ((h % 24) + 24) % 24;
      if (jumped || hourDiff(hh, W.hour) > 0.02 || env.forceJump) W.setTime(hh);
      cur.absHour = W.day * 24 + h;
      cur.hourBase = W.day * 24;
    } else {
      if (jumped) W.setTime(W.hour);
      cur.hourBase = W.day * 24; cur.absHour = W.day * 24 + W.hour;
    }
    W.update(0, ctx.clock.time);
  }

  // ---------------------------------------------------------------- continuous tracks
  /**
   * Drive time of day toward `h` (hours, may exceed 24). The world's own clock does the advancing through
   * dayLength, so crowds, owls, bells and audio recognise a time-lapse instead of a string of jumps.
   * Called before world.update with the dt that update is about to consume.
   */
  function driveTime(h, dt, before) {
    const target = cur.hourBase + h;
    let now = W.day * 24 + W.hour;
    const d = target - now;
    if (before && dt > 0 && d > 1e-6 && d < Math.max(0.45, dt * 12)) { W.dayLength = (dt * 24) / d; return; }
    W.dayLength = 0;
    if (Math.abs(d) < 1e-7) return;
    if (Math.abs(d) > 0.45) { W.day = Math.floor(target / 24); W.setTime(target - W.day * 24); return; }
    W.day = Math.floor(target / 24); W.hour = target - W.day * 24;
    W._lastHourInt = Math.floor(W.hour);
    if (!before) W.update(0, ctx.clock.time);
  }
  function driveSeason(p, quiet = true) {
    p = ((p % 1) + 1) % 1;
    if (Math.abs(p - W.season) < 1e-7) return;
    if (!quiet) { W.setSeason(p); return; }
    // season:changed resets temporal history mid-shot, so drift quietly
    if (W.setSeason.length > 1) { W.setSeason(p, { quiet: true }); return; }
    W.season = p; W.seasonW = seasonWeights(p);
    W.snowCover = Math.max(W.seasonalSnow, W.weatherSnow);
  }
  function driveWeather(o) {
    for (const k in o) if (k in W.weather) { W.weather[k] = o[k]; if (W.transition >= 1) W.weatherTarget[k] = o[k]; }
    cur.weatherKey = '';
  }
  /** Blend toward another preset over `seconds`, letting the renderer cross-fade its cloud character too. */
  function blendWeather(w, seconds) {
    const wx = resolveWeather(w); if (!wx) return;
    W.setWeather({ ...wx.params, name: wx.name }, seconds);
    cur.weatherKey = '';
  }

  return {
    begin, restore, apply, driveTime, driveSeason, driveWeather, blendWeather, resolveHour, resolveWeather,
    setTune, setPost, setWater, setGrade, setSea, setGroup, lightCastle, releaseGroups, control, pin,
    setMoon(m) { touched.moon = true; W.moonDirOverride = moonVec(m); },
    holdTime() { W.dayLength = 0; },
    get active() { return !!saved; },
    get saved() { return saved; },
    hourForSun: (y, evening, season) => hourForSun(W, y, evening, season),
  };
}
