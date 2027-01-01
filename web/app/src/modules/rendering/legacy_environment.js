// CPU-side environment model: derives light colours, ambient, fog and exposure from world state.
import { v3, lerp, smoothstep, saturate, mix } from './legacy_util.js';

// Transmittance of sunlight through the atmosphere for a given elevation (matches the sky shader approximately).
export function sunTransmittance(y) {
  const zen = Math.acos(Math.max(-1, Math.min(1, y)));
  const deg = (zen * 180) / Math.PI;
  const am = 1 / (Math.max(y, 0) + 0.15 * Math.pow(Math.max(93.885 - Math.min(deg, 93), 0.5), -1.253));
  const ext = [0.045 + 0.03, 0.105 + 0.035, 0.26 + 0.04];
  return ext.map((e) => Math.exp(-e * Math.min(am, 40)));
}

export function environmentModel(W, E) {
  const w = W.weather, sy = W.sunDir[1];
  const oc = saturate(w.overcast), cover = w.cloudCover;
  const day = smoothstep(-0.1, 0.3, sy);
  const twi = smoothstep(-0.22, 0.02, sy) * (1 - smoothstep(0.05, 0.4, sy)); // twilight amount
  const night = W.night;

  // --- sun ---
  const T = sunTransmittance(Math.max(sy, 0.0));
  const sunUp = smoothstep(-0.03, 0.06, sy);
  const cloudBlock = lerp(1, 0.12, smoothstep(0.3, 1, oc)) * lerp(1, 0.8, cover * 0.5);
  E.sunColor = T;
  E.sunIntensity = 6.0 * sunUp * cloudBlock * (1 - w.fog * 0.5);

  // --- moon ---
  const moonUp = smoothstep(-0.02, 0.2, W.moonDir[1]);
  const phase = 0.35 + 0.65 * Math.sin(W.moonPhase * Math.PI);
  E.moonColor = [0.55, 0.68, 1.0];
  E.moonIntensity = 0.16 * moonUp * phase * w.moonBoost * night * lerp(1, 0.25, oc);

  // --- key light ---
  const useMoon = sy < -0.06;
  E.lightIsMoon = useMoon;
  if (useMoon) {
    E.lightDir = W.moonDir[1] < 0.15 ? v3.norm([W.moonDir[0], 0.15, W.moonDir[2]]) : W.moonDir;
    E.lightColor = v3.scale(E.moonColor, E.moonIntensity * smoothstep(-0.06, -0.14, sy));
  } else {
    E.lightDir = sy < 0.05 ? v3.norm([W.sunDir[0], 0.05, W.sunDir[2]]) : W.sunDir;
    E.lightColor = v3.scale(T, E.sunIntensity);
  }
  E.shadowStrength = useMoon ? 0.85 * moonUp : sunUp * lerp(1, 0.5, oc);

  // --- ambient ---
  const grey = (c, k) => { const l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return mix(c, [l, l, l * 1.05], k); };
  let zen = mix([0.016, 0.022, 0.04], [0.20, 0.34, 0.62], day);
  let hor = mix([0.024, 0.032, 0.052], [0.52, 0.62, 0.74], day);
  zen = mix(zen, [0.16, 0.17, 0.30], twi * 0.6);
  hor = mix(hor, [0.62, 0.36, 0.24], twi * 0.65 * (1 - oc));
  const stormDim = 1 - w.storm * 0.55 - oc * 0.2;
  zen = v3.scale(grey(mix(zen, v3.scale(hor, 0.8), oc * 0.7), oc * 0.8), stormDim);
  hor = v3.scale(grey(hor, oc * 0.8), stormDim);
  const flash = W.lightning.flash;
  E.skyZenith = v3.add(zen, [flash * 0.12, flash * 0.13, flash * 0.17]);
  E.skyHorizon = v3.add(hor, [flash * 0.1, flash * 0.11, flash * 0.15]);
  const snow = W.effectiveSnow;
  const groundAlb = mix([0.16, 0.15, 0.11], [0.6, 0.62, 0.66], snow);
  const incoming = v3.add(v3.scale(E.lightColor, Math.max(E.lightDir[1], 0) * 0.32), zen);
  E.ground = v3.mul(groundAlb, incoming);
  E.ambient = lerp(1.0, 0.8, day * (1 - oc));

  // --- fog ---
  E.fogColor = mix(hor, zen, 0.15);
  E.fogDensity = 0.00006 + w.fog * w.fog * 0.006 + w.fog * 0.0006 + w.rain * 0.0006 + w.snowfall * 0.0012;
  E.fogFalloff = lerp(0.0035, 0.006, w.fog);
  E.fogBase = 10;
  E.fogAnisotropy = 0.65;
  E.fogMax = 1;
  E.aerial = 1;
  E.fogNoise = 0.3 + w.mist * 0.7;

  // --- exposure (scene-referred multiplier) ---
  const key = Math.log2(lerp(1, 0.6, oc * day));
  let ev = lerp(1.7, -0.6, smoothstep(-0.16, 0.35, sy));
  ev -= key * 0.8;
  ev += W.interior * lerp(-0.6, 1.6, day);
  E.exposure = Math.pow(2, ev);
  E.interiorAmbient = v3.add(v3.scale(mix(hor, [1, 0.8, 0.6], 0.3), 0.10), [0.02, 0.015, 0.01]);
}
