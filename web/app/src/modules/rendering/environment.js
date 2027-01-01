// CPU-side environment model. Derives light colours, ambient, fog, cloud and exposure parameters
// from the same atmospheric medium the GPU integrates, then applies art direction per look.
import { v3, lerp, smoothstep, saturate, clamp, mix, mul, add, scl, lum, sat, norm1 } from './util.js';
import { transmittance, skyCPU, SUN_TOA } from './atmo.js';

// Legacy helper kept for compatibility.
export function sunTransmittance(y) { return transmittance(0.1, Math.max(y, 0)); }

// Partial white balance against high-sun transmittance so noon light is near neutral.
const TREF = transmittance(0.1, 0.75);
const WB = TREF.map((t) => Math.pow(TREF[1] / t, 0.75));

/** Tunables exposed through controls / atmosphere.tune. */
export const tune = { sun: 1, ambient: 1, sky: 1, aerial: 1, fog: 1, mist: 1, shafts: 1, clouds: 1, stars: 1, moon: 1, indoorDust: 1, gi: 1, localFog: 1, haze: 1, interiorContrast: 1 };

// Per-preset cloud character. Blended alongside the engine's weather transition.
const CLOUD_LOOK = {
  clear:        { type: 0.75, base: 1350, thick: 2600, cirrus: 0.42, towers: 0.45, dark: 0, cov: 0.2 },
  partlycloudy: { type: 0.85, base: 1250, thick: 3000, cirrus: 0.4, towers: 0.8, dark: 0, cov: 0.4 },
  cloudy:       { type: 0.8, base: 1200, thick: 3200, cirrus: 0.35, towers: 0.9, dark: 0.08, cov: 0.56 },
  fog:          { type: 0.1, base: 1250, thick: 2400, cirrus: 0, towers: 0, dark: 0.1 },
  overcast:     { type: 0.25, base: 1250, thick: 2600, cirrus: 0, towers: 0, dark: 0.3, cov: 1 },
  rain:         { type: 0.3, base: 1250, thick: 2800, cirrus: 0, towers: 0.2, dark: 0.35, cov: 0.97 },
  storm:        { type: 0.6, base: 1250, thick: 3400, cirrus: 0, towers: 0.8, dark: 0.5 },
  thunderstorm: { type: 0.75, base: 1250, thick: 3600, cirrus: 0, towers: 1, dark: 0.55 },
  afterrain:    { type: 0.9, base: 1250, thick: 3400, cirrus: 0.3, towers: 1, dark: 0.05, rainbow: 1, drip: 1, cov: 0.46 },
  snow:         { type: 0.2, base: 1200, thick: 2600, cirrus: 0, towers: 0, dark: 0.12, cov: 0.97 },
  blizzard:     { type: 0.3, base: 1200, thick: 3000, cirrus: 0, towers: 0, dark: 0.3 },
  aftersnow:    { type: 0.65, base: 1450, thick: 2400, cirrus: 0.4, towers: 0.35, dark: 0, cov: 0.2 },
  starry:       { type: 0.6, base: 1500, thick: 2000, cirrus: 0.1, towers: 0, dark: 0 },
  moonlit:      { type: 0.7, base: 1350, thick: 2600, cirrus: 0.35, towers: 0.5, dark: 0, cov: 0.32 },
};
const LOOK_KEYS = ['type', 'base', 'thick', 'cirrus', 'towers', 'dark', 'rainbow', 'drip', 'cov'];
function lookFor(name, w, preset) {
  const l = CLOUD_LOOK[name];
  if (l) {
    const o = { rainbow: 0, drip: 0, cov: w.cloudCover, ...l };
    // honour cover edited on top of a preset (sandbox slider), keeping 0 and 1 exact
    const c0 = preset?.cloudCover, c = w.cloudCover;
    if (l.cov !== undefined && c0 !== undefined && Math.abs(c - c0) > 1e-4) o.cov = c < c0 ? (l.cov * c) / c0 : lerp(l.cov, 1, (c - c0) / Math.max(1 - c0, 1e-4));
    return o;
  }
  return { cov: w.cloudCover, type: lerp(0.85, 0.3, w.overcast) + w.storm * 0.4, base: lerp(1350, 1150, w.overcast), thick: 2600 + w.storm * 1000 + w.cloudDensity * 500,
    cirrus: 0.45 * (1 - w.overcast), towers: Math.max(w.storm, 0.7 * w.cloudDensity + 0.2), dark: w.overcast * 0.25 + w.storm * 0.3, rainbow: 0, drip: 0 };
}

export const envState = { cloudSea: 0, camY: 100, drip: 0, look: null, lookFrom: null, lookName: '', lookTarget: null };

function currentLook(W) {
  const S = envState;
  if (S.lookName !== W.weatherName || S.lookRef !== W.weatherTarget) {
    const pre = W.presets?.[W.weatherName];
    S.lookFrom = S.look || lookFor(W.weatherName, W.weatherTarget, pre);
    S.lookTarget = lookFor(W.weatherName, W.weatherTarget, pre);
    S.lookName = W.weatherName; S.lookRef = W.weatherTarget;
  }
  const k = smoothstep(0, 1, W.transition);
  const o = {};
  for (const key of LOOK_KEYS) o[key] = lerp(S.lookFrom[key], S.lookTarget[key], k);
  return (S.look = o);
}

// ---- cached physical sky probes ----
let cache = { key: '', v: null };
function probe(L, mie, oz) {
  const hx = Math.hypot(L[0], L[2]) || 1, fx = L[0] / hx, fz = L[2] / hx;
  const dir = (a, y) => { const c = Math.cos(a), s = Math.sin(a), h = Math.sqrt(1 - y * y); return [(fx * c - fz * s) * h, y, (fz * c + fx * s) * h]; };
  const S = (d) => skyCPU(d, L, 0.1, mie, oz, 10);
  const zen = S([0, 1, 0]);
  const avg = [0, 0, 0], hor = [0, 0, 0], side = [0, 0, 0];
  // cosine-weighted hemisphere estimate
  const rings = [[0.25, 0.25], [0.6, 0.45]];
  for (let k = 0; k < 3; k++) avg[k] += zen[k] * 0.3;
  for (const [y, wgt] of rings) for (let i = 0; i < 4; i++) {
    const c = S(dir(i * Math.PI / 2 + 0.4, y));
    for (let k = 0; k < 3; k++) { avg[k] += (c[k] * wgt) / 4; if (y < 0.3) side[k] += c[k] / 4; }
  }
  for (let i = 0; i < 4; i++) { const c = S(dir(i * Math.PI / 2 + 0.6, 0.06)); for (let k = 0; k < 3; k++) hor[k] += c[k] / 4; }
  return { zen, avg, hor, side };
}

const keepL = (c, ref) => scl(c, lum(ref) / Math.max(lum(c), 1e-6));
const withY = (d, y) => { const h = Math.hypot(d[0], d[2]) || 1, s = Math.sqrt(Math.max(0, 1 - y * y)); return [(d[0] / h) * s, y, (d[2] / h) * s]; };

/** Direct light colour: physical transmittance, softened at grazing angles so golden hour stays golden and usable. */
function directColor(y, alt, mie) {
  const yy = Math.max(y, 0) * 0.85 + 0.03;
  let T = mul(transmittance(alt, yy, mie * 0.8, 1), WB);
  T = sat(T, 1.0);
  return T;
}

export function environmentModel(W, E) {
  const w = W.weather, sy = W.sunDir[1], S = envState;
  const look = currentLook(W);
  const sea = saturate(S.cloudSea);
  const oc = saturate(w.overcast) * (1 - sea * 0.8), cover = saturate(w.cloudCover);
  const storm = w.storm * (1 - sea * 0.7);
  const morning = W.hour < 12.5 ? 1 : 0;
  const sw = W.seasonW;

  // look weights
  const day = smoothstep(-0.1, 0.3, sy);
  const golden = smoothstep(-0.06, 0.03, sy) * (1 - smoothstep(0.16, 0.42, sy));
  const blue = smoothstep(-0.24, -0.1, sy) * (1 - smoothstep(-0.04, 0.04, sy));
  const night = 1 - smoothstep(-0.2, -0.02, sy);
  const dawn = morning * smoothstep(-0.12, 0.02, sy) * (1 - smoothstep(0.1, 0.35, sy));

  // ---- medium ----
  const mie = Math.round((1.2 + w.fog * 3 + golden * 1.2 + dawn * 0.8 + sw[2] * 0.3 - sw[3] * 0.3 + (1 - w.visibility) * 1.5) * 10) / 10;
  const ozone = Math.round((1.2 + blue * 1.6 + golden * 0.6) * 10) / 10;
  const key = `${W.sunDir.map((v) => v.toFixed(3))}|${mie}|${ozone}`;
  if (cache.key !== key) cache = { key, v: sy > -0.32 ? probe(W.sunDir, mie, ozone) : { zen: [0, 0, 0], avg: [0, 0, 0], hor: [0, 0, 0], side: [0, 0, 0] } };
  const P = cache.v;

  // Sky gain: lifts the physical sky toward the established scene scale and stretches twilight.
  const twiGain = lerp(3.2, 1.0, smoothstep(-0.16, 0.25, sy));
  const skyGain = 2.0 * twiGain * tune.sky;
  const sunE = sy > -0.32 ? scl(WB, SUN_TOA) : [0, 0, 0];
  let skyTint = [1, 1, 1];
  const twiK = smoothstep(0.14, -0.03, sy) * 0.9;
  skyTint = mix(skyTint, [1.0, 0.97, 1.0], golden * 0.6);
  skyTint = mix(skyTint, [1.12, 0.95, 0.95], sea * smoothstep(-0.08, 0.04, sy) * (1 - smoothstep(0.3, 0.55, sy)));
  skyTint = scl(skyTint, skyGain);
  const skySat = lerp(1.1, 1.15, golden) * lerp(1, 0.85, dawn * 0.5);

  // ---- direct sun ----
  const Td = directColor(sy, 0.15, mie);
  const sunUp = smoothstep(-0.035, 0.05, sy);
  const cloudBlock = lerp(1, 0.06, smoothstep(0.3, 0.95, oc));
  const fogBlock = 1 - 0.6 * smoothstep(0.2, 1, w.fog);
  // keep low sun energetic enough to read
  const tl = Math.max(lum(Td), 1e-3);
  const lift = lerp(1, Math.min(2.0, 0.72 / tl), golden * 0.8);
  let sunCol = norm1(Td);
  sunCol = mix(sunCol, [1.0, 0.44, 0.12], golden * 0.85 * (1 - morning * 0.6));
  if (morning) sunCol = mix(sunCol, [1.0, 0.7, 0.5], dawn * 0.5);
  // art pass: warmer key, luminance preserved
  const eve = sea * smoothstep(-0.08, 0.04, sy) * (1 - smoothstep(0.3, 0.55, sy));
  const dusk = golden * (1 - morning);
  let warmCol = mul(sunCol, mix([1, 1, 1], [1.03, 1.0, 0.95], day * (1 - golden)));
  warmCol = mix(warmCol, [1.0, 0.39, 0.09], dusk * 0.6);
  warmCol = mix(warmCol, [1.0, 0.6, 0.4], dawn * 0.6);
  warmCol = mix(warmCol, [1.0, 0.5, 0.22], eve * 0.8);
  const l0 = lum(sunCol); sunCol = norm1(warmCol);
  const peak = Math.max(...Td) * Math.min(1.25, l0 / Math.max(lum(sunCol), 1e-3));
  // slightly richer sun to sky ratio in clear weather
  const punch = day * (1 - smoothstep(0.3, 0.9, oc));
  E.sunColor = sunCol;
  E.sunIntensity = 6.6 * peak * lift * sunUp * cloudBlock * fogBlock * tune.sun * (1 - sea * 0.5 * (1 - smoothstep(500, 800, S.camY))) * (1 + 0.06 * punch);

  // ---- moon ----
  const moonUp = smoothstep(-0.03, 0.18, W.moonDir[1]);
  const illum = 0.5 - 0.5 * Math.cos(W.moonPhase * Math.PI * 2);
  const phase = 0.4 + 0.6 * illum;
  E.moonColor = [0.56, 0.7, 1.0];
  const moonK = moonUp * phase * w.moonBoost * tune.moon;
  E.moonIntensity = 0.24 * moonK * W.night * lerp(1, 0.25, oc);

  // ---- key light ----
  const useMoon = sy < -0.07;
  E.lightIsMoon = useMoon;
  if (useMoon) {
    E.lightDir = W.moonDir[1] < 0.2 ? withY(W.moonDir, 0.2) : W.moonDir;
    E.lightColor = scl(E.moonColor, E.moonIntensity * smoothstep(-0.07, -0.16, sy));
  } else {
    // lower, raking key at golden hour
    const ly = sy * lerp(1, 0.85, dusk) * lerp(1, 0.75, eve);
    E.lightDir = ly < 0.06 ? withY(W.sunDir, 0.06) : ly === sy ? W.sunDir : withY(W.sunDir, ly);
    E.lightColor = scl(sunCol, E.sunIntensity);
  }
  E.shadowStrength = useMoon ? 0.9 * moonUp : Math.max(sunUp, 0) * lerp(1, 0.6, oc);

  // ---- sky art layers ----
  const clearK = 1 - oc;
  const glowK = Math.max(smoothstep(-0.2, -0.02, sy) * (1 - smoothstep(0.08, 0.38, sy)), eve);
  const glowCol = mix(morning ? [1.0, 0.58, 0.42] : [1.0, 0.5, 0.2], [0.9, 0.36, 0.22], smoothstep(0.05, -0.1, sy));
  const glow = scl(glowCol, glowK * (morning ? 0.34 : 0.4) * (1 + eve * 0.8) * clearK);
  // warm anti-solar band low in the sky opposite the sun
  const venus = add(scl([0.5, 0.3, 0.36], 0.025 * smoothstep(-0.14, -0.03, sy) * (1 - smoothstep(0.02, 0.12, sy)) * clearK), scl(morning ? [0.75, 0.48, 0.42] : [0.7, 0.42, 0.24], (morning ? 0.24 : 0.18 + eve * 0.3) * Math.max(golden, eve) * (1 - oc) * smoothstep(-0.02, 0.1, sy)));

  const moonSky = moonK * night;
  const nightZen = add([0.0016, 0.003, 0.008], scl([0.003, 0.0065, 0.016], moonSky));
  const nightHor = add([0.008, 0.013, 0.026], scl([0.012, 0.021, 0.04], moonSky));
  const nK = Math.max(night, blue * 0.6);
  const nZen = scl(nightZen, nK), nHor = scl(nightHor, nK);
  const moonE = scl([0.5, 0.68, 1.0], 0.12 * moonSky / Math.max(skyGain, 1) * 2.3);

  const phys = (c) => { const v = sat(mul(mul(c, sunE), skyTint), skySat); return mix(v, scl([0.42, 0.78, 1.75], lum(v)), twiK * 0.85); };
  let zen = add(phys(P.zen), nZen), avg = add(phys(P.avg), mix(nHor, nZen, 0.6)), hor = add(add(phys(P.hor), nHor), scl(glow, 0.25)), side = add(phys(P.side), mix(nHor, nZen, 0.4));

  // overcast dome radiance: fraction of the clear-sky total illuminance diffused by the deck
  const clearTotal = lum(scl(Td, 6.6 * sunUp)) * Math.max(sy, 0.05) / Math.PI + lum(avg);
  const ocLevel = clearTotal * lerp(0.58, 0.26, storm) * lerp(1, 0.85, w.rain);
  const ocTint = mix(mix([0.86, 0.95, 1.08], [0.8, 0.92, 1.05], storm), [1.05, 0.95, 0.9], golden * 0.5);
  let ocCol = add(scl(ocTint, Math.max(ocLevel - lum(avg) * 0.0, 0) * 0.9), scl(mix(nHor, nZen, 0.3), 1.3));
  ocCol = add(ocCol, scl([0.5, 0.65, 1.0], 0.03 * blue));
  const ocBlend = smoothstep(0.3, 0.9, oc);

  // ambient under partial cloud picks up bright cloud bounce
  const cloudBounce = scl(mul(sunCol, [1, 1, 1]), E.sunIntensity * 0.035 * cover * (1 - ocBlend) * Math.max(sy, 0.1));
  zen = mix(add(zen, cloudBounce), scl(ocCol, 1.2), ocBlend);
  avg = mix(add(avg, cloudBounce), scl(ocCol, 1.05), ocBlend);
  hor = mix(hor, scl(ocCol, 0.8), ocBlend);
  side = mix(add(side, cloudBounce), scl(ocCol, 0.9), ocBlend);

  const flash = W.lightning.flash;
  const fl = scl([0.7, 0.78, 1.0], flash * 0.06);

  // Ambient for surfaces. Slightly desaturated and floored so shadowed sides keep form.
  const ambK = lerp(1.05, 1.0, ocBlend) * lerp(1, 0.72, golden) * tune.ambient;
  let ambUp = scl(sat(avg, 0.7), ambK), ambSide = scl(sat(side, 0.65), ambK * 0.75);
  // deeper, cooler shade in clear weather; snowfields take a bluer fill
  const snowK = W.effectiveSnow * day * (1 - ocBlend * 0.6);
  const cool = mix(mix([1, 1, 1], [0.94, 0.99, 1.08], punch), [0.8, 0.95, 1.25], Math.max(dusk, eve * 0.8) * (1 - ocBlend));
  const cool2 = mul(cool, mix([1, 1, 1], [0.9, 1.0, 1.12], snowK));
  const ambD = (1 - 0.1 * punch) * (1 - 0.1 * dusk * (1 - ocBlend));
  ambUp = scl(keepL(mul(ambUp, cool2), ambUp), ambD); ambSide = scl(keepL(mul(ambSide, cool2), ambSide), ambD);
  // night readability fill
  const fill = scl([0.5, 0.65, 1.0], 0.026 * night * (0.7 + 0.3 * Math.min(w.moonBoost, 1.6)));
  ambUp = add(ambUp, fill); ambSide = add(ambSide, scl(fill, 1.1));
  const snow = W.effectiveSnow;
  const groundAlb = mix(mix([0.13, 0.14, 0.08], [0.17, 0.12, 0.07], sw[2]), [0.55, 0.62, 0.72], snow);
  const incoming = add(scl(E.lightColor, (Math.max(E.lightDir[1], 0) / Math.PI) * lerp(1, 0.7, cover)), ambUp);
  const ground = mul(groundAlb, incoming);

  E.skyZenith = add(mix(zen, ambUp, 0.6), fl);
  E.skyHorizon = add(hor, fl);
  E.ground = ground;
  E.ambient = 1.0;

  // ---- fog ----
  const fogW = w.fog * (1 - sea * 0.6);
  const seasonMist = sw[0] * 0.25 + sw[2] * 0.3 + sw[3] * 0.1;
  const mist = saturate(w.mist * 0.8 + dawn * (0.3 + seasonMist * 0.6) * (1 - w.storm) + night * 0.08 + seasonMist * 0.25 * (1 - day * 0.8)) * tune.mist;
  const fogDensity = (0.00004 + (fogW * fogW * 0.0035 + fogW * 0.0004 + w.rain * 0.00035) * lerp(1, 0.7, storm * (1 - w.snowfall)) + w.snowfall * w.snowfall * 0.004 + w.snowfall * 0.0006) * tune.fog;
  E.fogDensity = fogDensity;
  E.fogFalloff = lerp(0.004, 0.0055, fogW);
  E.fogBase = 10;
  E.fogAnisotropy = lerp(0.7, 0.55, fogW);
  E.fogMax = 1;
  E.fogStart = 0;
  E.fogNoise = 0.4 + mist * 0.6;
  const aerial = (5.5 + 1.5 * day * (1 - oc) + fogW * 6 + golden * 2.5 + dawn * 0.5 + oc * 2 + (1 - w.visibility) * 4 + night * 6) * tune.aerial;
  E.aerial = aerial / 7;
  let fogAmb = mix(hor, avg, 0.35);
  fogAmb = mix(fogAmb, scl(ocCol, lerp(0.85, 0.6, storm)), ocBlend);
  // moonlit haze behind the castle separates silhouettes
  fogAmb = add(fogAmb, scl([0.45, 0.62, 1.0], 0.02 * night * (0.5 + 0.5 * Math.min(moonK, 1.6))));
  // dawn mist: cooler body so the sunlit glow reads against it
  fogAmb = mix(fogAmb, keepL(mul(fogAmb, [0.92, 0.95, 1.12]), fogAmb), dawn * clearK);
  fogAmb = add(fogAmb, scl(fl, 0.5));

  // valley haze
  const hazeK = day * (1 - ocBlend * 0.7) * (1 - sea) * (1 - saturate(fogW * 1.5)) * tune.aerial * (tune.haze ?? 1);
  const hl = lum(hor);
  let hazeA = scl(sat(mix(hor, avg, 0.45), 0.95), 0.8);
  hazeA = mix(hazeA, scl([0.55, 0.7, 1.2], hl * 0.36), dusk);
  hazeA = mix(hazeA, scl([0.66, 0.74, 1.15], hl * 0.36), dawn);
  let hazeS = scl(E.lightIsMoon ? [0, 0, 0] : E.lightColor, 0.03);
  hazeS = mix(hazeS, scl(E.lightColor, 0.09), dusk);
  hazeS = mix(hazeS, scl(mul(E.lightColor, [1.0, 0.88, 0.8]), 0.3), dawn);
  const hazeD = (0.00055 + 0.0001 * dusk + 0.00055 * dawn) * hazeK;
  E.fogColor = fogAmb;

  // ---- clouds ----
  const cBase = lerp(look.base, 420, sea), cThick = lerp(look.thick, 400, sea);
  const cAlt = (cBase + Math.min(cThick, 2000) * 0.5) / 1000;
  const cCover = saturate(look.cov * tune.clouds);
  const deck = smoothstep(0.68, 0.9, cCover);
  // above the cloud sea the evening arrives early and rakes low across the swells
  const cGold = Math.max(golden, eve);
  const cloudSunUp = smoothstep(-0.11, 0.02, sy);
  let cSun, cDir, cMoon = 0;
  if (sy > -0.13) {
    // light path to the cloud deck; bias keeps afterglow on the clouds past sunset
    const yy = Math.max(sy + 0.04 + cAlt * 0.012, 0.035);
    let T = sat(mul(transmittance(cAlt + 0.5, yy, mie * 0.7, 1.2), WB), 0.95);
    const pk = Math.max(...T, 1e-3);
    let cc = mix(norm1(T), morning ? [1.0, 0.6, 0.36] : [1.0, 0.5, 0.18], golden * 0.85);
    cc = mix(cc, morning ? [1.0, 0.62, 0.4] : [1.0, 0.55, 0.27], eve * 0.9);
    cc = mix(cc, [1.0, 0.46, 0.26], smoothstep(0.02, -0.08, sy) * 0.6);
    // under a closed deck the light is diffuse and nearly colourless
    cc = mix(cc, [0.85, 0.93, 1.05], Math.max(ocBlend, deck) * 0.9);
    cSun = scl(cc, 6.5 * Math.pow(pk, 0.6) * cloudSunUp * cloudSunUp * lerp(1, 1.25, cGold) * lerp(1, 0.6, smoothstep(0.08, -0.04, sy)));
    cSun = scl(cSun, lerp(1, 0.3, ocBlend) * lerp(1, 0.5, storm));
    cDir = withY(W.sunDir, Math.max(lerp(sy, sy * 0.6, eve), 0.04));
  } else {
    cSun = scl([0.6, 0.72, 1.0], 0.32 * moonK * smoothstep(-0.13, -0.22, sy) * lerp(1, 0.4, ocBlend));
    cDir = withY(W.moonDir, Math.max(W.moonDir[1], 0.15)); cMoon = 1;
  }
  let cAmb = scl(sat(add(phys(P.avg), mix(nHor, nZen, 0.5)), 0.8), 1.1);
  cAmb = scl(cAmb, lerp(1, 0.8, golden));
  cAmb = mix(cAmb, scl([0.62, 0.7, 1.2], lum(cAmb) * 1.4), eve * 0.7);
  cAmb = mix(cAmb, scl(ocCol, lerp(1.25, 1.05, storm)), ocBlend);
  cAmb = add(cAmb, scl([0.5, 0.62, 1.0], 0.012 * night));
  const cirrusSun = sy > -0.16 ? scl(mix(norm1(sat(mul(transmittance(8, Math.max(sy + 0.1, 0.03), 1, 1.5), WB), 0.8)), [0.5, 0.65, 1.0], smoothstep(-0.03, -0.1, sy)), 1.4 * smoothstep(-0.14, 0.0, sy)) : scl([0.6, 0.7, 1], 0.05 * moonK);

  // ---- exposure ----
  let ev = lerp(1.75, -0.6, smoothstep(-0.16, 0.3, sy));
  ev += 0.25 * ocBlend * day + 0.4 * storm * day;
  ev -= 0.35 * snow * day;
  ev -= 0.2 * golden * (1 - oc) * (1 - W.interior) * smoothstep(0.0, 0.1, sy);
  ev += W.interior * lerp(-0.5, 1.7, day);
  E.exposure = Math.pow(2, ev);
  E.interiorAmbient = add(scl(mix(hor, [1, 0.8, 0.6], 0.25), 0.1), [0.018, 0.014, 0.011]);

  // sun disk
  const diskT = mul(transmittance(0.1, Math.max(sy, 0.005), mie, 1), WB);

  E.rx = {
    twiK, mie, ozone, sunE, moonE, skyTint, skySat, glow, glowW: 0.12 + Math.max(golden, eve) * 0.08 + eve * 0.08, venus, nZen, nHor, ocCol, ocBlend,
    aerial, apSun: lerp(1, 0.15, ocBlend), apAmb: add(add(add(mix(nHor, nZen, 0.2), scl(ocCol, lerp(0.8, 0.55, storm) * ocBlend)), scl(morning ? [0.5, 0.42, 0.42] : [0.55, 0.4, 0.28], 0.12 * golden * clearK * smoothstep(-0.02, 0.1, sy))), scl([0.42, 0.6, 1.0], (0.03 + 0.03 * Math.min(moonK, 1.6)) * night)),
    sunDisk: scl(diskT, 900 * (1 - ocBlend * 0.97)),
    ambUp: add(ambUp, fl), ambSide: add(ambSide, fl), ambDown: ground,
    day, golden, blue, night, dawn, oc, storm, mist, morning,
    fogAmb, fogDensity, dusk, eve,
    haze: { d: hazeD, h: lerp(lerp(90, 100, dusk), 70, dawn), a: hazeA, s: hazeS, layer: dawn * clearK, cap: lerp(0.5, 0.7, dawn) },
    cloud: { base: cBase, thick: cThick, cover: cCover, density: lerp(0.7, 1.5, w.cloudDensity), type: look.type, towers: look.towers * (1 - sea),
      skyBase: look.base, skyThick: look.thick, skyTowers: look.towers, deck, storm: saturate(w.storm), curtain: saturate(w.rain * 1.3) * deck * (1 - sea), gold: cGold, eve,
      haze: mix(mix(hor, avg, 0.3), scl([1.0, 0.62, 0.55], lum(hor) * 0.9), eve * 0.55), hazeSun: add(scl(hor, 0.8), scl(cSun, 0.06 + eve * 0.14)),
      cirrus: Math.max(look.cirrus * (1 - ocBlend), sea * 0.45), dark: look.dark * (1 - sea), sea, sun: cSun, dir: cDir, moon: cMoon, amb: cAmb, gnd: scl(ground, 0.8), cirrusSun,
      shadow: lerp(0.75, 0.3, ocBlend) * (1 - sea * 0.5) },
    rainbow: look.rainbow * smoothstep(0.02, 0.1, sy) * (1 - smoothstep(0.55, 0.7, sy)) * (1 - oc),
    drip: look.drip,
    illum, moonK,
  };
  void clamp; void v3;
}
