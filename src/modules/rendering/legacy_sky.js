// Baseline sky: analytic single scattering, sun, moon, stars, milky way and a layered 2.5D cloud deck.
export const SKY_WGSL = /* wgsl */`
const SKY_RAYLEIGH = vec3f(0.0464, 0.1085, 0.265);
const CLOUD_H: f32 = 1500.0;

fn skyPhaseR(c: f32) -> f32 { return 0.0596831 * (1.0 + c * c); }
fn skyPhaseM(c: f32, g: f32) -> f32 { let g2 = g * g; return 0.0795775 * (1.0 - g2) / pow(max(1.0 + g2 - 2.0 * g * c, 1e-4), 1.5); }
fn skyOvercast() -> f32 { return world.fogParams2.w; }

fn skyAirmass(y: f32) -> f32 { return 1.0 / (max(y, 0.0) + 0.025 + 0.06 * exp(-max(y, 0.0) * 12.0)) ; }

// Clear-sky scattering for one light.
fn skyScatter(d: vec3f, L: vec3f, E: f32) -> vec3f {
  let y = max(d.y, 0.0);
  let mu = dot(d, L);
  let odV = min(1.0 / (y * 0.96 + 0.045), 22.0);           // view airmass
  let lz = L.y;
  let odL = 1.0 / (max(lz, 0.0) + 0.045);                    // light airmass
  let beta = SKY_RAYLEIGH * vec3f(1.0, 0.92, 1.0) * 0.9;
  let mie = vec3f(0.035 + world.weather.w * 0.08);
  // light reaching the scattering volume; high atmosphere stays lit after sunset
  let twilight = smoothstep(-0.28, 0.08, lz);
  let lowness = exp(-max(lz, 0.0) * 5.0);
  // ozone absorption keeps the twilight zenith blue instead of teal
  let ozone = vec3f(0.03, 0.045, 0.004) * (1.0 + lowness * 2.0);
  let sunT = exp(-(beta + mie + ozone) * min(odL, 24.0) * mix(0.6, 0.22, smoothstep(0.0, 0.5, y)));
  let ext = exp(-(beta + mie) * odV);
  let scat = (beta * skyPhaseR(mu) + mie * skyPhaseM(mu, 0.76)) / (beta + mie);
  var c = (1.0 - ext) * scat * sunT * E * twilight;
  // multiple-scattering fill keeps twilight skies blue overhead
  let ms = vec3f(0.10, 0.16, 0.30) * (1.0 - ext.g * 0.6) * twilight * E * 0.012 * (0.4 + smoothstep(-0.2, 0.3, lz));
  c = mix(c, c * vec3f(0.85, 0.8, 1.25) + vec3f(0.02, 0.03, 0.08) * twilight * E * 0.05, lowness * smoothstep(0.05, 0.5, y));
  c += ms * mix(vec3f(1.0), vec3f(1.2, 0.75, 1.1), lowness * 0.6);
  // ozone-ish deepening
  return c;
}

fn skyClear(d: vec3f) -> vec3f {
  let dd = normalize(vec3f(d.x, max(d.y, 0.0), d.z));
  var c = skyScatter(dd, world.sunDir.xyz, 22.0);
  c += skyScatter(dd, world.moonDir.xyz, world.moonColor.w * 1.6 + 0.01) * vec3f(0.6, 0.75, 1.1);
  // night airglow base
  let n = world.skyHorizon.w;
  c += mix(vec3f(0.014, 0.019, 0.032), vec3f(0.004, 0.006, 0.014), pow(dd.y, 0.45)) * n;
  // overcast dome
  let oc = skyOvercast();
  let lum = world.skyHorizon.rgb;
  let dome = mix(lum * 1.05, world.skyZenith.rgb * 1.1, pow(dd.y, 0.6));
  return mix(c, dome, oc * 0.85);
}

fn cloudDensity(p: vec2f, oct: i32) -> f32 {
  let cover = world.weather.x;
  let q = rot2(0.5) * ((p + world.weather3.yz) * 0.000045);
  let warp = tnoise(q * 0.7 + 0.3).rg - 0.5;
  let base = tnoise(q + warp * 0.12).r;
  let det = tnoise(rot2(1.3) * q * 3.1 + warp * 0.2);
  var n = base * 0.68 + det.g * 0.32;
  if (oct > 1) { let f = tnoise(rot2(2.1) * q * 9.3 + det.rg * 0.05); n += (f.r - 0.5) * 0.16 + (f.g - 0.5) * 0.06; n -= (1.0 - f.b) * 0.03; }
  let big = tnoise(q * 0.31 + 0.71).g;
  let cv = clamp(cover + (big - 0.5) * 0.7, 0.0, 1.0);
  let th = mix(0.70, 0.30, cv);
  return smoothstep(th - 0.02, th + mix(0.2, 0.13, world.weather3.x), n);
}

// returns premultiplied cloud colour + coverage
fn skyClouds(d: vec3f, ro: vec3f, oct: i32) -> vec4f {
  if (d.y < 0.005 || world.weather.x < 0.01) { return vec4f(0.0); }
  let t = (CLOUD_H - min(ro.y, CLOUD_H - 200.0)) / (d.y + 0.03);
  let p = ro.xz + d.xz * t;
  let dens = cloudDensity(p, oct);
  if (dens <= 0.001) { return vec4f(0.0); }
  let L = world.lightDir.xyz;
  let ls = L.xz / max(length(L.xz), 0.2);
  var sh = cloudDensity(p + ls * 350.0, 1);
  if (oct > 1) { sh = sh * 0.55 + cloudDensity(p + ls * 900.0, 1) * 0.5 + cloudDensity(p + ls * 120.0, 2) * 0.35; }
  let thick = world.weather3.x;
  let trans = exp(-sh * mix(1.2, 3.0, thick));
  let mu = dot(d, L);
  let phase = 0.6 + skyPhaseM(mu, 0.6) * 3.0 + 0.4 * (1.0 - dens);
  // clouds catch sunlight a little after the ground loses it
  let sunUp = smoothstep(-0.12, 0.05, world.sunDir.y);
  let warm = mix(vec3f(1.0, 0.42, 0.22), vec3f(1.0, 0.96, 0.9), smoothstep(0.0, 0.35, world.sunDir.y));
  let direct = warm * 5.0 * sunUp * (1.0 - skyOvercast() * 0.8) + world.moonColor.rgb * 1.6;
  let amb = mix(world.skyHorizon.rgb, world.skyZenith.rgb, 0.5) * 1.25;
  let storm = world.weather2.w;
  var col = amb * mix(1.0, 0.55, dens * thick) + direct * trans * phase * 0.16 * (1.0 - storm * 0.7);
  col *= 1.0 - storm * 0.45 * dens;
  // lightning inside the deck
  let fl = world.lightning.x;
  if (fl > 0.0) {
    let dl = length(p - world.lightningPos.xz);
    col += vec3f(0.75, 0.82, 1.0) * fl * (exp(-dl / 1200.0) * 3.0 + 0.05) * (0.5 + dens);
  }
  let fade = smoothstep(0.0, 0.16, d.y);
  let a = dens * mix(0.75, 1.0, thick) * fade;
  return vec4f(col * a, a);
}

fn skyRadiance(d: vec3f) -> vec3f {
  var c = skyClear(d);
  let cl = skyClouds(d, vec3f(0.0, 100.0, 0.0), 1);
  c = c * (1.0 - cl.a) + cl.rgb;
  c = mix(c, world.fogColor.rgb, world.weather.w * 0.7 * exp(-max(d.y, 0.0) * 4.0));
  if (d.y < 0.0) { c = mix(c, world.groundColor.rgb + world.skyHorizon.rgb * 0.1, smoothstep(0.0, 0.25, -d.y)); }
  return c;
}

fn starField(d: vec3f) -> vec3f {
  // rotate with time of day around a tilted pole
  let ang = world.clock.y * TAU;
  let pole = normalize(vec3f(0.0, 0.84, -0.54));
  let ca = cos(ang); let sa = sin(ang);
  let r = d * ca + cross(pole, d) * sa + pole * dot(pole, d) * (1.0 - ca);
  var col = vec3f(0.0);
  // milky way
  let mwN = normalize(vec3f(0.8, 0.35, 0.48));
  let band = exp(-pow(abs(dot(r, mwN)) * 4.5, 2.0));
  if (band > 0.01) {
    let n = tnoise3(r * 1.3).r; let n2 = tnoise3(r * 3.1 + 0.5).g; let dust = smoothstep(0.45, 0.7, tnoise3(r * 2.3 + 0.2).r);
    let core = 0.5 + 0.5 * dot(r, normalize(vec3f(-0.5, 0.3, 0.8)));
    col += mix(vec3f(0.35, 0.42, 0.7), vec3f(0.9, 0.7, 0.55), core * n) * band * smoothstep(0.25, 0.8, n * 0.7 + n2 * 0.5) * (1.0 - dust * 0.7) * 0.07 * (0.5 + core);
  }
  for (var k = 0; k < 2; k++) {
    let sc = select(260.0, 110.0, k == 0);
    let p = r * sc; let cell = floor(p); let h = hash33(cell + f32(k) * 17.0);
    let thresh = select(0.90 - band * 0.3, 0.965, k == 0);
    if (h.x > thresh) {
      let sp = cell + 0.25 + 0.5 * hash33(cell + 3.3);
      let dist = length(p - sp);
      let mag = pow(h.y, 8.0) * select(1.2, 7.0, k == 0) + 0.06;
      let tw = 0.75 + 0.25 * sin(world.time.x * (2.0 + h.z * 5.0) + h.y * 100.0);
      let tint = mix(vec3f(1.0, 0.8, 0.65), vec3f(0.7, 0.8, 1.0), h.z);
      col += tint * mag * tw * smoothstep(select(0.3, 0.13, k == 0), 0.0, dist) * 0.3;
    }
  }
  return col;
}

fn skyBackground(d: vec3f, fragCoord: vec2f) -> vec3f {
  var c = skyClear(d);
  let oc = skyOvercast();
  let horizonMask = smoothstep(-0.01, 0.02, d.y);
  // stars
  let night = world.skyHorizon.w * (1.0 - oc);
  if (night > 0.01 && d.y > 0.0) {
    let boost = f32(world.counts.z) / 100.0;
    c += starField(d) * night * boost * smoothstep(0.0, 0.25, d.y);
  }
  // sun disk
  let sd = dot(d, world.sunDir.xyz);
  let sunVis = (1.0 - oc * 0.95) * horizonMask;
  let sunTint = mix(vec3f(1.0, 0.35, 0.1), vec3f(1.0, 0.95, 0.85), smoothstep(0.0, 0.4, world.sunDir.y));
  c += sunTint * (smoothstep(0.99985, 0.99992, sd) * 400.0 + pow(max(sd, 0.0), 900.0) * 6.0 + pow(max(sd, 0.0), 60.0) * 0.25) * sunVis * smoothstep(-0.05, 0.02, world.sunDir.y);
  // moon
  let md = world.moonDir.xyz; let mdot = dot(d, md);
  if (mdot > 0.99) {
    let mr = 0.012;
    let tx = normalize(cross(md, vec3f(0, 1, 0))); let ty = cross(tx, md);
    let q = vec2f(dot(d, tx), dot(d, ty)) / mr; let r2 = dot(q, q);
    if (r2 < 1.0) {
      let nrm = vec3f(q, sqrt(1.0 - r2));
      let ph = world.moonDir.w * TAU;
      let ld = vec3f(sin(ph), 0.1, -cos(ph));
      let lit = smoothstep(-0.05, 0.25, dot(nrm, ld));
      let maria = 0.65 + 0.35 * smoothstep(0.35, 0.65, tnoise(q * 0.18 + 0.4).r);
      let edge = smoothstep(1.0, 0.9, r2);
      c = mix(c, c * 0.3 + vec3f(0.9, 0.93, 1.0) * (lit * maria * 2.2 + 0.01), edge * horizonMask * (1.0 - oc) * mix(0.35, 1.0, world.skyHorizon.w));
    }
  }
  c += vec3f(0.5, 0.6, 0.9) * (pow(max(mdot, 0.0), 300.0) * 0.08 + pow(max(mdot, 0.0), 20.0) * 0.015) * world.skyHorizon.w * (1.0 - oc * 0.7);

  let cl = skyClouds(d, view.camPos.xyz, select(1, 2, view.info.x == 0u));
  c = c * (1.0 - cl.a) + cl.rgb;

  // lightning bolt
  let fl = world.lightning.x;
  if (fl > 0.01) {
    let ld = world.lightning.yzw;
    let az = atan2(d.x, d.z) - atan2(ld.x, ld.z);
    let azw = az - TAU * round(az / TAU);
    let seed = world.lightningPos.w;
    let jag = (vnoise2(vec2f(d.y * 18.0, seed)) - 0.5) * 0.08 + (vnoise2(vec2f(d.y * 70.0, seed + 5.0)) - 0.5) * 0.02;
    let top = max(ld.y, 0.12) + 0.08;
    let bolt = smoothstep(0.0025, 0.0, abs(azw * cos(asin(clamp(d.y, -1.0, 1.0))) + jag)) * step(0.0, d.y) * step(d.y, top);
    c += vec3f(0.8, 0.85, 1.0) * (bolt * 30.0 + exp(-abs(azw) * 12.0) * exp(-abs(d.y - top * 0.6) * 6.0) * 0.6) * fl;
  }
  // horizon haze / fog
  let haze = exp(-max(d.y, 0.0) * mix(14.0, 3.0, world.weather.w));
  c = mix(c, world.fogColor.rgb, saturate1(haze * (0.35 + world.weather.w)) * (0.5 + 0.5 * world.weather.w) + world.weather.w * world.weather.w * 0.6 * (1.0 - haze));
  if (d.y < 0.0) { c = mix(c, world.fogColor.rgb * 0.6, smoothstep(0.0, 0.2, -d.y)); }
  return c;
}
`;
