// Shared world simulation state: calendar, sun & moon, weather, wetness, snow, season, wind, lightning.
import { clamp, saturate, lerp, smoothstep, v3, DEG, noise2, rng } from './math.js';
import { MAX_WIND_SOURCES } from './uniforms.js';

/** Weather parameter vector. All values blend smoothly between presets. */
export const WEATHER_DEFAULTS = {
  cloudCover: 0.3, cloudDensity: 0.5, rain: 0, snowfall: 0, fog: 0.05, mist: 0.1,
  wind: 0.3, gust: 0.4, storm: 0, lightning: 0, overcast: 0, wetness: 0, snow: -1, // snow: -1 = follow season
  visibility: 1, starBoost: 1, moonBoost: 1,
};

export const WEATHER_PRESETS = {
  clear:        { cloudCover: 0.12, cloudDensity: 0.4, fog: 0.02, mist: 0.05, wind: 0.25 },
  cloudy:       { cloudCover: 0.5, cloudDensity: 0.6, fog: 0.06, wind: 0.45, overcast: 0.15 },
  partlycloudy: { cloudCover: 0.35, cloudDensity: 0.55, fog: 0.04, wind: 0.35 },
  fog:          { cloudCover: 0.7, cloudDensity: 0.6, fog: 1.0, mist: 1.0, wind: 0.1, overcast: 0.6, wetness: 0.3, visibility: 0.15 },
  overcast:     { cloudCover: 0.95, cloudDensity: 0.8, fog: 0.15, wind: 0.4, overcast: 0.85, visibility: 0.7 },
  rain:         { cloudCover: 0.9, cloudDensity: 0.8, rain: 0.35, fog: 0.25, mist: 0.3, wind: 0.45, overcast: 0.8, wetness: 0.8, visibility: 0.55 },
  storm:        { cloudCover: 1.0, cloudDensity: 1.0, rain: 1.0, fog: 0.4, mist: 0.4, wind: 1.1, gust: 0.9, storm: 0.8, overcast: 1, wetness: 1, visibility: 0.35 },
  thunderstorm: { cloudCover: 1.0, cloudDensity: 1.0, rain: 1.0, fog: 0.35, mist: 0.3, wind: 1.2, gust: 1, storm: 1, lightning: 1, overcast: 1, wetness: 1, visibility: 0.35 },
  afterrain:    { cloudCover: 0.35, cloudDensity: 0.6, fog: 0.1, mist: 0.5, wind: 0.2, wetness: 1.0, overcast: 0.1 },
  snow:         { cloudCover: 0.85, cloudDensity: 0.7, snowfall: 0.4, fog: 0.25, wind: 0.3, overcast: 0.7, snow: 0.8, visibility: 0.5 },
  blizzard:     { cloudCover: 1.0, cloudDensity: 1.0, snowfall: 1.0, fog: 0.7, wind: 1.6, gust: 1, storm: 0.7, overcast: 1, snow: 1, visibility: 0.15 },
  aftersnow:    { cloudCover: 0.1, cloudDensity: 0.4, fog: 0.06, mist: 0.4, wind: 0.1, snow: 1 },
  starry:       { cloudCover: 0.03, cloudDensity: 0.3, fog: 0.02, mist: 0.1, wind: 0.1, starBoost: 1.8, moonBoost: 0.25 },
  moonlit:      { cloudCover: 0.2, cloudDensity: 0.5, fog: 0.05, mist: 0.25, wind: 0.2, moonBoost: 1.6 },
};
const WEATHER_ALIASES = { sunny: 'clear', lightrain: 'rain', drizzle: 'rain', heavyrain: 'storm', thunder: 'thunderstorm', lightsnow: 'snow', mist: 'fog', stars: 'starry', moon: 'moonlit', fair: 'partlycloudy' };

export const SEASONS = { spring: 0.125, summer: 0.375, autumn: 0.625, fall: 0.625, winter: 0.875 };

export function seasonWeights(p) {
  // weights centered on mid-season, smooth partition of unity
  const w = [0, 1, 2, 3].map((i) => {
    let d = Math.abs(((p - (i * 0.25 + 0.125)) % 1 + 1) % 1); d = Math.min(d, 1 - d);
    return 1 - smoothstep(0.06, 0.19, d);
  });
  const s = w.reduce((a, b) => a + b, 0) || 1;
  return w.map((x) => x / s);
}

export function parseTime(t) {
  if (typeof t === 'number') return t;
  const named = { dawn: 6, sunrise: 6.6, morning: 9, noon: 12.5, day: 13, afternoon: 15.5, golden: 17.6, dusk: 18.4, sunset: 18.2, night: 23, midnight: 0 };
  if (named[t] !== undefined) return named[t];
  const m = /^(\d+):(\d+)$/.exec(String(t));
  return m ? +m[1] + m[2] / 60 : parseFloat(t);
}

/** Default sim seconds per in-world day (80 minutes, 200 s per hour), long enough for students to walk between lessons. */
export const DEFAULT_DAY_LENGTH = 4800;

export class WorldState {
  constructor(events) {
    this.events = events;
    this.rand = rng(1234);
    // calendar
    this.hour = 15.5;          // 0..24
    this.day = 0;              // integer day counter
    this.dayLength = DEFAULT_DAY_LENGTH; // sim seconds per 24h (0 = hold time of day)
    this.daysPerYear = 0;      // >0 => season advances automatically with days
    this.latitude = 57;
    this.northOffset = 0;      // radians; rotates compass. World: -Z north, +X east.
    // season
    this.season = SEASONS.autumn;
    this.seasonW = seasonWeights(this.season);
    // weather
    this.presets = { ...WEATHER_PRESETS };
    this.weatherName = 'partlycloudy';
    this.weather = { ...WEATHER_DEFAULTS, ...WEATHER_PRESETS.partlycloudy };
    this.weatherTarget = { ...this.weather };
    this.weatherFrom = { ...this.weather };
    this.transition = 1; this.transitionDur = 0;
    this.wetness = 0; this.puddles = 0; this.snowCover = 0; this.weatherSnow = 0;
    this.overrides = {};       // e.g. { snowCover: 0.5, wetness: 1 }
    // wind
    this.wind = { angle: 0.6, dir: [1, 0], strength: 0.35, gust: 0.4, turbulence: 0.5, offset: [0, 0], sources: [] };
    this.cloudOffset = [0, 0];
    // lightning
    this.lightning = { flash: 0, position: [0, 1500, -3000], dir: [0, 0.3, -1], seed: 0, age: 99, strokes: [], next: 4 };
    // celestial (derived)
    this.sunDir = [0, 1, 0]; this.moonDir = [0, -1, 0]; this.moonPhase = 0.5;
    this.moonPhaseOverride = null;
    this.moonDirOverride = null;   // optional fixed [x,y,z] for staging
    this.daylight = 1; this.night = 0;
    // environment lighting (derived by environmentModel; rendering module may replace it)
    this.env = {
      sunColor: [1, 1, 1], sunIntensity: 1, moonColor: [0.5, 0.6, 1], moonIntensity: 0,
      lightDir: [0, 1, 0], lightColor: [1, 1, 1], lightIsMoon: false, shadowStrength: 1,
      skyZenith: [0.2, 0.3, 0.5], skyHorizon: [0.5, 0.6, 0.7], ground: [0.1, 0.09, 0.08], ambient: 1,
      fogColor: [0.6, 0.65, 0.7], fogDensity: 0.0002, fogFalloff: 0.004, fogBase: 0, fogAnisotropy: 0.6, fogMax: 1,
      aerial: 1, fogStart: 0, fogNoise: 0.5, exposure: 1,
      interiorAmbient: [0.03, 0.025, 0.02],
    };
    this.environmentModel = defaultEnvironment;
    this.waterLevel = 0;
    this.interior = 0;         // 0..1 how enclosed the camera is
    this.interiorRoom = null;
    this.custom = {};          // free-form shared key/values
    this._lastHourInt = Math.floor(this.hour);
    this.update(0, 0);
  }

  // ---------- time ----------
  setTime(t) {
    const h = parseTime(t); if (!isFinite(h)) return;
    this.hour = ((h % 24) + 24) % 24; this._lastHourInt = Math.floor(this.hour);
    this.update(0, this._t || 0);
    this.events?.emit('time:set', { hour: this.hour });
  }
  get timeString() { const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  get totalHours() { return this.day * 24 + this.hour; }
  get weekday() { return this.day % 7; }
  /** Sim seconds per in-world hour; falls back to the default pace while time of day is held. */
  get secondsPerHour() { return (this.dayLength > 0 ? this.dayLength : DEFAULT_DAY_LENGTH) / 24; }

  // ---------- season ----------
  /** `{ quiet: true }` skips the season:changed event, for continuous drift inside a shot. */
  setSeason(s, opts) {
    const p = typeof s === 'string' && SEASONS[s.toLowerCase()] !== undefined ? SEASONS[s.toLowerCase()] : parseFloat(s);
    if (!isFinite(p)) return;
    const before = this.seasonName;
    this.season = ((p % 1) + 1) % 1; this.seasonW = seasonWeights(this.season);
    this.snowCover = Math.max(this.seasonalSnow, this.weatherSnow);
    if (before !== this.seasonName && !opts?.quiet) this.events?.emit('season:changed', { season: this.seasonName, phase: this.season });
  }
  get seasonName() { return ['spring', 'summer', 'autumn', 'winter'][Math.floor(this.season * 4) % 4]; }
  /** Snow that the season alone implies. */
  get seasonalSnow() { return smoothstep(0.35, 0.9, this.seasonW[3]); }
  get temperature() { const w = this.seasonW; return w[0] * 9 + w[1] * 17 + w[2] * 8 + w[3] * -3 + Math.sin(((this.hour - 9) / 24) * Math.PI * 2) * 3; }

  // ---------- weather ----------
  resolveWeather(name) { const k = String(name).toLowerCase().replace(/[\s_-]/g, ''); return WEATHER_ALIASES[k] || k; }
  registerWeather(name, params) { this.presets[name] = params; }
  /** setWeather('rain', transitionSeconds=20) or setWeather({rain:0.5,...}, t). */
  setWeather(w, transition = 20) {
    let target, name;
    if (typeof w === 'string') {
      name = this.resolveWeather(w);
      if (!this.presets[name]) { console.warn(`[world] unknown weather '${w}'`); return false; }
      target = { ...WEATHER_DEFAULTS, ...this.presets[name] };
    } else { name = w.name || 'custom'; target = { ...this.weatherTarget, ...w }; delete target.name; }
    const prev = this.weatherName;
    this.weatherName = name;
    this.weatherFrom = { ...this.weather };
    this.weatherTarget = target;
    this.transitionDur = transition; this.transition = transition > 0 ? 0 : 1;
    if (transition <= 0) {
      this.weather = { ...target };
      this.wetness = Math.max(target.wetness, target.rain > 0 ? 1 : 0);
      this.puddles = this.wetness * (target.rain > 0.5 || name === 'afterrain' ? 1 : 0.6);
      this.weatherSnow = Math.max(0, target.snow);
    }
    this.events?.emit('weather:changed', { weather: name, previous: prev, transition, params: target });
    this.update(0, this._t || 0);
    return true;
  }

  // ---------- wind ----------
  setWind({ angle, strength, gust, dir } = {}) {
    if (dir) angle = Math.atan2(dir[1] ?? dir[2], dir[0]);
    if (angle !== undefined) this.wind.angle = angle;
    if (strength !== undefined) this.overrides.wind = strength;
    if (gust !== undefined) this.wind.gust = this.overrides.gust = gust;
  }
  /** Local wind source. {position, radius, direction (vector, omit for radial blast), strength, life} */
  addWindSource(o) {
    const s = { position: [0, 0, 0], radius: 10, direction: null, strength: 5, life: Infinity, age: 0, ...o };
    this.wind.sources.push(s);
    if (this.wind.sources.length > MAX_WIND_SOURCES) this.wind.sources.shift();
    s.remove = () => { const i = this.wind.sources.indexOf(s); if (i >= 0) this.wind.sources.splice(i, 1); };
    return s;
  }
  /** CPU approximation of the shared wind field (m/s). */
  windAt(p) {
    const w = this.wind, q = [p[0] * 0.02 - w.offset[0] * 0.02, p[2] * 0.02 - w.offset[1] * 0.02];
    const g = lerp(1, (noise2(q[0], q[1]) * 0.5 + 0.5) * 2, w.gust);
    const out = [w.dir[0] * w.strength * 6 * g, 0, w.dir[1] * w.strength * 6 * g];
    for (const s of w.sources) {
      const r = v3.sub(p, s.position), d = v3.len(r);
      if (d < s.radius) { const f = (1 - d / s.radius) ** 2 * s.strength; const dir = s.direction || v3.scale(r, 1 / Math.max(d, 1e-3)); for (let k = 0; k < 3; k++) out[k] += dir[k] * f; }
    }
    return out;
  }

  // ---------- lightning ----------
  /** Trigger a strike. {position:[x,y,z], intensity=1, duration} */
  /** o: {position, intensity, hold, seed (repeatable bolt), strokes: [[time, amplitude, decay], ...]} */
  strike(o = {}) {
    const L = this.lightning, r = o.seed !== undefined && o.seed !== null ? rng(o.seed) : this.rand;
    const a = r() * Math.PI * 2, d = r.range(1200, 4000);
    L.position = o.position || [Math.cos(a) * d, r.range(700, 1400), Math.sin(a) * d];
    L.dir = v3.norm(L.position); L.seed = r() * 1000; L.age = 0; L.intensity = o.intensity ?? 1;
    L.strokes = o.hold ? [[0, 1, o.hold]] : [[0, 1, 0.08], [0.12, 0.6, 0.06], [0.22 + r() * 0.1, 0.9, 0.12], [0.45, 0.35, 0.2]];
    L.hold = !!o.hold;
    if (Array.isArray(o.strokes) && o.strokes.length) { L.strokes = o.strokes.map((s) => [s[0], s[1], s[2]]); L.hold = false; }
    this._evalLightning();
    this.events?.emit('weather:lightning', { position: L.position, intensity: L.intensity, seed: L.seed, distance: v3.len(L.position) });
    return L;
  }
  _evalLightning() {
    const L = this.lightning; let f = 0;
    for (const [t, a, d] of L.strokes) { const x = L.age - t; if (x >= 0) f = Math.max(f, a * (L.hold && x < d ? 1 : Math.exp(-Math.max(0, x - (L.hold ? d : 0)) / (d * 0.8 + 0.02)))); }
    L.flash = f < 0.003 ? 0 : f * (L.intensity || 1);
  }

  // ---------- simulation ----------
  update(dt, t) {
    this._t = t;
    if (dt > 0) {
      if (this.dayLength > 0) {
        const dh = (dt * 24) / this.dayLength;
        this.hour += dh;
        while (this.hour >= 24) { this.hour -= 24; this.day++; this.events?.emit('time:day', { day: this.day }); }
        if (this.daysPerYear > 0) this.setSeason(this.season + dh / 24 / this.daysPerYear);
        const hi = Math.floor(this.hour);
        if (hi !== this._lastHourInt) { this._lastHourInt = hi; this.events?.emit('time:hour', { hour: hi, day: this.day }); }
      }
      if (this.transition < 1) {
        this.transition = Math.min(1, this.transition + dt / this.transitionDur);
        const k = smoothstep(0, 1, this.transition);
        for (const key in this.weatherTarget) {
          if (key === 'snow') continue;
          this.weather[key] = lerp(this.weatherFrom[key], this.weatherTarget[key], k);
        }
        this.weather.snow = this.weatherTarget.snow;
        if (this.transition >= 1) this.events?.emit('weather:settled', { weather: this.weatherName });
      }
      const W = this.weather;
      // surface wetness integrates rainfall and dries with sun & wind
      const drying = (0.004 + 0.012 * this.daylight * (1 - W.overcast) + 0.004 * W.wind);
      if (W.rain > 0.02) this.wetness = Math.min(1, this.wetness + dt * (0.03 + W.rain * 0.12));
      else this.wetness = Math.max(this.transition >= 1 && this.weatherName === 'fog' ? W.wetness : 0, this.wetness - dt * drying);
      if (W.rain > 0.2 && this.wetness > 0.6) this.puddles = Math.min(1, this.puddles + dt * W.rain * 0.04);
      else this.puddles = Math.max(0, this.puddles - dt * drying * 0.4);
      // weather-driven snow accumulates while snowing and melts slowly afterwards; seasonal snow follows the season directly
      const target = Math.max(0, W.snow);
      if (this.weatherSnow < target) this.weatherSnow = Math.min(target, this.weatherSnow + dt * (0.01 + W.snowfall * 0.04));
      else if (this.weatherSnow > target) this.weatherSnow = Math.max(target, this.weatherSnow - dt * (0.002 + 0.01 * saturate(this.temperature / 10)));

      // wind
      const w = this.wind;
      w.angle += noise2(t * 0.01, 3.3) * dt * 0.02;
      w.offset[0] += w.dir[0] * w.strength * 6 * dt; w.offset[1] += w.dir[1] * w.strength * 6 * dt;
      this.cloudOffset[0] += w.dir[0] * (8 + w.strength * 20) * dt; this.cloudOffset[1] += w.dir[1] * (8 + w.strength * 20) * dt;
      for (const s of [...w.sources]) { s.age += dt; if (s.age > s.life) s.remove(); }
      // lightning
      const L = this.lightning; L.age += dt;
      if (W.lightning > 0.05) { L.next -= dt * W.lightning; if (L.next <= 0) { this.strike({ intensity: this.rand.range(0.5, 1.2) }); L.next = this.rand.range(3, 11); } }
      this._evalLightning();
    }
    this.snowCover = Math.max(this.seasonalSnow, this.weatherSnow);

    const W = this.weather, w = this.wind;
    w.dir = [Math.cos(w.angle), Math.sin(w.angle)];
    w.strength = this.overrides.wind ?? W.wind;
    w.gust = this.overrides.gust ?? W.gust;
    this._celestial();
    this.environmentModel(this, this.env);
  }
  get effectiveWetness() { return this.overrides.wetness ?? this.wetness; }
  get effectiveSnow() { return this.overrides.snowCover ?? this.snowCover; }

  _celestial() {
    // Solar declination from season (0 = March equinox).
    const decl = 23.44 * DEG * Math.sin(this.season * Math.PI * 2) * 0.75; // softened so winter days aren't too short
    const lat = this.latitude * DEG * 0.85;
    const body = (hourAngle, dec) => {
      const H = hourAngle;
      const east = -Math.cos(dec) * Math.sin(H);
      const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(H) * Math.sin(lat);
      const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(H) * Math.cos(lat);
      const c = Math.cos(this.northOffset), s = Math.sin(this.northOffset);
      const x = east, z = -north;
      return v3.norm([x * c - z * s, up, x * s + z * c]);
    };
    const H = ((this.hour - 12.5) / 24) * Math.PI * 2;
    this.sunDir = body(H, decl);
    this.moonPhase = this.moonPhaseOverride ?? (((0.42 + this.totalHours / 24 / 29.5) % 1) + 1) % 1;
    // Art-directed lunar path: the moon rises in the north-east after dusk, crosses the northern sky behind the
    // castle (as seen from the lake) at a modest elevation, and sets in the west before dawn.
    if (this.moonDirOverride) this.moonDir = v3.norm(this.moonDirOverride);
    else {
      const u = ((((this.hour - 18.5 + (this.moonPhase - 0.5) * 2) % 24) + 24) % 24) / 12; // 0..1 over the night
      const az = (45 - 130 * u) * DEG;                      // compass bearing, 0 = north, 90 = east
      const el = (u <= 1 ? 6 + 19 * Math.sin(Math.PI * Math.pow(u, 0.7)) : -30 * Math.sin(Math.PI * (u - 1))) * DEG;
      const e2 = u <= 1 ? el * Math.min(1, u * 12 + 0.2) * Math.min(1, (1 - u) * 12 + 0.2) : el;
      this.moonDir = [Math.sin(az) * Math.cos(e2), Math.sin(e2), -Math.cos(az) * Math.cos(e2)];
    }
    this.daylight = smoothstep(-0.12, 0.25, this.sunDir[1]);
    this.night = 1 - smoothstep(-0.14, 0.06, this.sunDir[1]);
  }

  /** Approximate sunrise/sunset hours for the current season. */
  sunTimes() {
    const save = this.hour; let rise = 6, set = 18, prev = null;
    for (let h = 0; h <= 24; h += 0.1) { this.hour = h; this._celestial(); const y = this.sunDir[1]; if (prev !== null) { if (prev < 0 && y >= 0) rise = h; if (prev >= 0 && y < 0) set = h; } prev = y; }
    this.hour = save; this._celestial();
    return { rise, set };
  }

  snapshot() {
    return { hour: this.hour, time: this.timeString, day: this.day, season: this.season, seasonName: this.seasonName, weather: this.weatherName,
      params: { ...this.weather }, wetness: this.effectiveWetness, snowCover: this.effectiveSnow, puddles: this.puddles,
      wind: { dir: this.wind.dir, strength: this.wind.strength }, sunDir: this.sunDir, moonDir: this.moonDir, daylight: this.daylight, night: this.night, lightning: this.lightning.flash };
  }
}

/** Fallback environment derivation (replaced by the rendering module). */
export function defaultEnvironment(W, E) {
  const d = W.daylight, oc = W.weather.overcast;
  const warm = smoothstep(0.0, 0.4, W.sunDir[1]);
  E.sunIntensity = 4 * smoothstep(-0.02, 0.15, W.sunDir[1]) * (1 - oc * 0.85);
  E.sunColor = v3.lerp([1, 0.45, 0.2], [1, 0.95, 0.88], warm);
  E.moonIntensity = 0.08 * W.night;
  E.lightIsMoon = W.sunDir[1] < -0.05;
  E.lightDir = E.lightIsMoon ? W.moonDir : W.sunDir;
  E.lightColor = E.lightIsMoon ? v3.scale(E.moonColor, E.moonIntensity) : v3.scale(E.sunColor, E.sunIntensity);
  E.skyZenith = v3.lerp([0.004, 0.006, 0.012], [0.15, 0.3, 0.6], d);
  E.skyHorizon = v3.lerp([0.008, 0.01, 0.018], [0.5, 0.6, 0.7], d);
  E.ground = v3.scale(E.skyHorizon, 0.25);
  E.fogColor = E.skyHorizon; E.fogDensity = 0.00015 + W.weather.fog * 0.004;
  E.exposure = lerp(6, 1, d);
}
