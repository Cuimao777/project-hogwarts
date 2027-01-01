// Physically based atmosphere (after Hillaire 2020). Distances in km.
// The same medium model runs on the CPU (for light colours / ambient) and on the GPU (LUTs).

export const RG = 6360, RT = 6460;
export const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3];
export const MIE_S = 3.996e-3, MIE_A = 0.444e-3, MIE_H = 1.2, RAY_H = 8.0;
export const OZONE = [0.650e-3, 1.881e-3, 0.085e-3];
export const SUN_TOA = 7.4; // scene-unit irradiance at top of atmosphere => ~6 at the ground on a clear noon

const ozoneD = (h) => Math.max(0, 1 - Math.abs(h - 25) / 15);

/** CPU transmittance from altitude h (km) toward zenith cosine mu. */
export function transmittance(h, mu, mie = 1, ozone = 1) {
  // ground intersection
  const r = RG + h;
  const disc = r * r * (mu * mu - 1) + RG * RG;
  let vis = 1;
  if (mu < 0 && disc > 0) {
    // soft terminator
    const horizon = -Math.sqrt(Math.max(0, 1 - (RG * RG) / (r * r)));
    vis = Math.max(0, 1 - (horizon - mu) * 60);
    if (vis <= 0) return [0, 0, 0];
    mu = Math.max(mu, horizon + 1e-4);
  }
  const tMax = -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT));
  const N = 32; let od = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    // quadratic spacing
    const a = (i / N) ** 2 * tMax, b = ((i + 1) / N) ** 2 * tMax, t = (a + b) / 2, dt = b - a;
    const hh = Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG;
    const dr = Math.exp(-hh / RAY_H), dm = Math.exp(-hh / MIE_H) * mie, dz = ozoneD(hh) * ozone;
    for (let k = 0; k < 3; k++) od[k] += (RAYLEIGH[k] * dr + (MIE_S + MIE_A) * dm + OZONE[k] * dz) * dt;
  }
  return od.map((o) => Math.exp(-o) * vis);
}

/** Coarse CPU sky radiance along dir d for light L (unit irradiance), including a crude multiple-scattering term. */
export function skyCPU(d, L, h = 0.1, mie = 1, ozone = 1, steps = 12) {
  const r = RG + h, mu = Math.max(d[1], 0.01);
  const dl = Math.hypot(d[0], mu, d[2]); const D = [d[0] / dl, mu / dl, d[2] / dl];
  const tMax = Math.min(-r * D[1] + Math.sqrt(r * r * (D[1] * D[1] - 1) + RT * RT), 400);
  const c = D[0] * L[0] + D[1] * L[1] + D[2] * L[2];
  const pr = (3 / (16 * Math.PI)) * (1 + c * c), g = 0.8, pm = ((1 - g * g) / (4 * Math.PI)) / Math.pow(1 + g * g - 2 * g * c, 1.5);
  const T = [1, 1, 1], acc = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) ** 2 * tMax, b = ((i + 1) / steps) ** 2 * tMax, t = (a + b) / 2, dt = b - a;
    const px = D[0] * t, py = r + D[1] * t, pz = D[2] * t, pr_ = Math.hypot(px, py, pz), hh = pr_ - RG;
    const lmu = (px * L[0] + py * L[1] + pz * L[2]) / pr_;
    const dr = Math.exp(-hh / RAY_H), dm = Math.exp(-hh / MIE_H) * mie, dz = ozoneD(hh) * ozone;
    const TL = transmittanceFast(hh, lmu, mie, ozone);
    for (let k = 0; k < 3; k++) {
      const sr = RAYLEIGH[k] * dr, sm = MIE_S * dm, ext = sr + (MIE_S + MIE_A) * dm + OZONE[k] * dz;
      const ms = (sr + sm) * 0.08 * Math.max(0, Math.min(1, (lmu + 0.25) * 2.5)) * 0.5;
      const S = (sr * pr + sm * pm) * TL[k] + ms * (0.3 + 0.7 * TL[k]);
      const st = Math.exp(-ext * dt);
      acc[k] += T[k] * (S - S * st) / Math.max(ext, 1e-7);
      T[k] *= st;
    }
  }
  return acc;
}
function transmittanceFast(h, mu, mie, ozone) {
  // Chapman-like approximation
  const r = RG + Math.max(h, 0);
  const horizon = -Math.sqrt(Math.max(0, 1 - (RG * RG) / (r * r)));
  if (mu < horizon - 0.01) return [0, 0, 0];
  const m = Math.max(mu, 0.0);
  const am = 1 / (m + 0.50572 * Math.pow(Math.max(96.07995 - (Math.acos(Math.min(1, m)) * 180) / Math.PI, 6.08), -1.6364));
  const A = Math.min(am, 38);
  const fade = Math.min(1, Math.max(0, (mu - horizon + 0.01) / 0.03));
  const cr = RAY_H * Math.exp(-h / RAY_H) * A, cm = MIE_H * Math.exp(-h / MIE_H) * A * mie, co = 15 * Math.min(A, 12) * ozone;
  return [0, 1, 2].map((k) => Math.exp(-(RAYLEIGH[k] * cr + (MIE_S + MIE_A) * cm + OZONE[k] * co)) * fade);
}

const v3s = (a) => `vec3f(${a.map((v) => v.toExponential(4)).join(', ')})`;

// Atlas layout in rxTexA (256 x 256):
//  rows 0..127   : sky-view LUT 256x128
//  rows 128..191 : transmittance LUT 256x64
//  rows 192..255 : spare (ambient probes etc.)
export const ATMO_WGSL = /* wgsl */`
const AT_RG: f32 = ${RG}.0;
const AT_RT: f32 = ${RT}.0;
const AT_RAY = ${v3s(RAYLEIGH)};
const AT_OZO = ${v3s(OZONE)};
const AT_MIE_S: f32 = ${MIE_S};
const AT_MIE_A: f32 = ${MIE_A};

struct AtMedium { scatR: vec3f, scatM: f32, ext: vec3f };
fn atMedium(h: f32) -> AtMedium {
  let mie = rxP(RX_SUN_TOA).w; let oz = rxP(RX_ATMO).w;
  let dr = exp(-max(h, 0.0) / ${RAY_H}.0); let dm = exp(-max(h, 0.0) / ${MIE_H}) * mie;
  let dz = max(0.0, 1.0 - abs(h - 25.0) / 15.0) * oz;
  var m: AtMedium; m.scatR = AT_RAY * dr; m.scatM = AT_MIE_S * dm;
  m.ext = m.scatR + vec3f((AT_MIE_S + AT_MIE_A) * dm) + AT_OZO * dz;
  return m;
}
fn atSphere(ro: vec3f, rd: vec3f, R: f32) -> f32 {
  let b = dot(ro, rd); let c = dot(ro, ro) - R * R; let d = b * b - c;
  if (d < 0.0) { return -1.0; }
  let s = sqrt(d); let t0 = -b - s; let t1 = -b + s;
  if (t0 > 0.0) { return t0; } return select(-1.0, t1, t1 > 0.0);
}
fn atTransUV(h: f32, mu: f32) -> vec2f {
  let H = sqrt(AT_RT * AT_RT - AT_RG * AT_RG); let r = AT_RG + h; let rho = sqrt(max(r * r - AT_RG * AT_RG, 0.0));
  let disc = r * r * (mu * mu - 1.0) + AT_RT * AT_RT; let d = max(0.0, -r * mu + sqrt(max(disc, 0.0)));
  let dmin = AT_RT - r; let dmax = rho + H;
  return vec2f((d - dmin) / (dmax - dmin), rho / H);
}
fn atSkyUV(d: vec3f) -> vec2f {
  let u = atan2(d.z, d.x) / TAU + 0.5;
  let l = asin(clamp(d.y, -1.0, 1.0));
  let v = 0.5 - 0.5 * sign(l) * sqrt(abs(l) / (PI * 0.5));
  return vec2f(u, v);
}
fn atSkyDir(uv: vec2f) -> vec3f {
  let a = (uv.x - 0.5) * TAU; let s = (0.5 - uv.y) * 2.0; let l = sign(s) * s * s * PI * 0.5;
  return vec3f(cos(l) * cos(a), sin(l), cos(l) * sin(a));
}
// Samples of the shared atlas.
fn atSkyLUT(d: vec3f) -> vec3f {
  let uv = atSkyUV(d);
  return textureSampleLevel(rxTexA, linearRepeat, vec2f(uv.x, clamp(uv.y * 128.0, 0.5, 127.5) / 256.0), 0.0).rgb;
}
// Blue-hour grade: pulls the magenta cast of single-scattered twilight toward deep blue away from the sun.
fn atTwilight(c: vec3f, d: vec3f) -> vec3f {
  let k = rxP(RX_SKY_NIGHT).w;
  if (k <= 0.0) { return c; }
  let toward = saturate1(dot(normalize(d.xz + vec2f(1e-5, 0.0)), normalize(world.sunDir.xz + vec2f(1e-5, 0.0))));
  let keep = toward * toward * toward * exp(-max(d.y, 0.0) * 7.0);
  let l = rxLuma(c);
  return mix(c, l * vec3f(0.42, 0.78, 1.75), k * (1.0 - keep));
}
fn atTrans(h: f32, mu: f32) -> vec3f {
  let uv = atTransUV(clamp(h, 0.0, 99.0), mu);
  let r = AT_RG + h; let hor = -sqrt(max(1.0 - (AT_RG * AT_RG) / (r * r), 0.0));
  let vis = smoothstep(hor - 0.01, hor + 0.005, mu);
  return textureSampleLevel(rxTexA, linearClamp, vec2f(clamp(uv.x, 0.002, 0.998), (128.0 + clamp(uv.y * 64.0, 0.5, 63.5)) / 256.0), 0.0).rgb * vis;
}
`;

const GEN_COMMON = /* wgsl */`
@group(1) @binding(0) var tLut: texture_2d<f32>;
@group(1) @binding(1) var msLut: texture_2d<f32>;
fn lutT(h: f32, mu: f32) -> vec3f {
  let r = AT_RG + max(h, 0.0); let hor = -sqrt(max(1.0 - (AT_RG * AT_RG) / (r * r), 0.0));
  let vis = smoothstep(hor - 0.012, hor + 0.004, mu);
  return textureSampleLevel(tLut, linearClamp, atTransUV(clamp(h, 0.0, 99.0), max(mu, hor)), 0.0).rgb * vis;
}
fn lutMS(h: f32, mu: f32) -> vec3f { return textureSampleLevel(msLut, linearClamp, vec2f(clamp(mu * 0.5 + 0.5, 0.02, 0.98), clamp(h / 100.0, 0.02, 0.98)), 0.0).rgb; }
fn phaseR(c: f32) -> f32 { return 0.0596831 * (1.0 + c * c); }
fn phaseM(c: f32) -> f32 { let g = 0.8; let k = 3.0 / (8.0 * PI) * (1.0 - g * g) / (2.0 + g * g); return k * (1.0 + c * c) / pow(1.0 + g * g - 2.0 * g * c, 1.5); }

struct AtmoOut { L: vec3f, T: vec3f };
// Integrate in-scattering for sun + moon along a ray. ro relative to planet centre.
fn atIntegrate(ro: vec3f, rd: vec3f, tMax: f32, steps: i32, mieK: f32) -> AtmoOut {
  let sunD = world.sunDir.xyz; let moonD = world.moonDir.xyz;
  let sunE = rxP(RX_SUN_TOA).rgb; let moonE = rxP(RX_MOON_TOA).rgb;
  let cs = dot(rd, sunD); let cm = dot(rd, moonD);
  let prs = phaseR(cs); let pms = phaseM(cs) * mieK; let prm = phaseR(cm); let pmm = phaseM(cm) * mieK;
  let doMoon = moonE.b > 1e-5; let doSun = sunE.r > 1e-5;
  var L = vec3f(0.0); var T = vec3f(1.0); var tPrev = 0.0;
  for (var i = 0; i < steps; i++) {
    let t1 = tMax * pow((f32(i) + 1.0) / f32(steps), 2.0);
    let dt = t1 - tPrev; let t = tPrev + dt * 0.4; tPrev = t1;
    let p = ro + rd * t; let r = length(p); let h = max(r - AT_RG, 0.0); let up = p / r;
    let m = atMedium(h);
    var S = vec3f(0.0);
    let sc = m.scatR + vec3f(m.scatM);
    if (doSun) { let mu = dot(up, sunD); S += sunE * ((m.scatR * prs + m.scatM * pms) * lutT(h, mu) + sc * lutMS(h, mu)); }
    if (doMoon) { let mu = dot(up, moonD); S += moonE * ((m.scatR * prm + m.scatM * pmm) * lutT(h, mu) + sc * lutMS(h, mu)); }
    let ext = max(m.ext, vec3f(1e-7)); let st = exp(-ext * dt);
    L += T * (S - S * st) / ext; T *= st;
  }
  var o: AtmoOut; o.L = L; o.T = T; return o;
}
`;

const K_TRANS = /* wgsl */`
@group(1) @binding(0) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(256.0, 64.0);
  let H = sqrt(AT_RT * AT_RT - AT_RG * AT_RG); let rho = H * uv.y; let r = sqrt(rho * rho + AT_RG * AT_RG);
  let dmin = AT_RT - r; let dmax = rho + H; let d = dmin + uv.x * (dmax - dmin);
  var mu = 1.0; if (d > 0.0) { mu = clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0); }
  var od = vec3f(0.0); let n = 40;
  for (var i = 0; i < n; i++) { let t = (f32(i) + 0.5) / f32(n) * d; let h = sqrt(r * r + t * t + 2.0 * r * mu * t) - AT_RG; od += atMedium(h).ext * (d / f32(n)); }
  textureStore(outT, id.xy, vec4f(exp(-od), 1.0));
}`;

const K_MS = GEN_COMMON + /* wgsl */`
@group(1) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 32.0;
  let mu = uv.x * 2.0 - 1.0; let h = max(uv.y * 100.0, 0.05);
  let ro = vec3f(0.0, AT_RG + h, 0.0); let L = vec3f(sqrt(max(1.0 - mu * mu, 0.0)), mu, 0.0);
  var Lum = vec3f(0.0); var Fms = vec3f(0.0);
  for (var k = 0; k < 16; k++) {
    // fibonacci sphere
    let z = 1.0 - (f32(k) + 0.5) / 8.0; let a = f32(k) * 2.39996; let s = sqrt(1.0 - z * z);
    let rd = vec3f(cos(a) * s, z, sin(a) * s);
    let tg = atSphere(ro, rd, AT_RG); let tt = atSphere(ro, rd, AT_RT);
    let tMax = select(tt, tg, tg > 0.0);
    var T = vec3f(1.0); let n = 16; let dt = tMax / f32(n);
    for (var i = 0; i < n; i++) {
      let p = ro + rd * (f32(i) + 0.5) * dt; let r = length(p); let hh = r - AT_RG; let m = atMedium(hh);
      let sc = m.scatR + vec3f(m.scatM); let ext = max(m.ext, vec3f(1e-7)); let st = exp(-ext * dt);
      let S = sc * lutT(hh, dot(p / r, L)) * 0.0795775;
      Lum += T * (S - S * st) / ext; Fms += T * (sc - sc * st) / ext; T *= st;
    }
    if (tg > 0.0) { let p = ro + rd * tg; let n2 = normalize(p); Lum += T * lutT(0.0, dot(n2, L)) * max(dot(n2, L), 0.0) * 0.3 / PI; }
  }
  Lum /= 16.0; Fms /= 16.0;
  textureStore(outT, id.xy, vec4f(Lum / (1.0 - min(Fms, vec3f(0.95))), 1.0));
}`;

const K_SKY = GEN_COMMON + /* wgsl */`
@group(1) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.y >= 128u) {
    if (id.y < 192u) { textureStore(outT, id.xy, textureLoad(tLut, vec2u(id.x, id.y - 128u), 0)); }
    return;
  }
  let uv = (vec2f(id.xy) + 0.5) / vec2f(256.0, 128.0);
  let rd = atSkyDir(uv);
  // below the horizon keep a horizon-coloured value; terrain normally covers it
  let rdc = normalize(vec3f(rd.x, max(rd.y, 0.003), rd.z));
  let ro = vec3f(0.0, AT_RG + rxP(RX_ATMO).x, 0.0);
  let tMax = min(atSphere(ro, rdc, AT_RT), 900.0);
  let o = atIntegrate(ro, rdc, tMax, 32, 1.0);
  let tint = rxP(RX_SKY_TINT);
  var c = rxSat(o.L * tint.rgb, tint.w);
  let y = rdc.y;
  c = atTwilight(c, rdc);
  // art-directed glows along the horizon
  let sh = normalize(world.sunDir.xz + vec2f(1e-5, 0.0)); let dh = normalize(rd.xz + vec2f(1e-5, 0.0));
  let az = dot(sh, dh);
  let g1 = rxP(RX_SKY_GLOW); let g2 = rxP(RX_SKY_GLOW2);
  c += g1.rgb * pow(saturate1(az * 0.5 + 0.5), 3.0) * exp(-y / max(g1.w, 0.01));
  c += g2.rgb * pow(saturate1(0.5 - az * 0.5), 2.0) * exp(-abs(y - 0.1) / max(g2.w, 0.01));
  // night base
  let n1 = rxP(RX_SKY_NIGHT); let n2 = rxP(RX_SKY_NIGHT2);
  c += mix(n2.rgb, n1.rgb, pow(saturate1(y), 0.5));
  // overcast dome (CIE-like: brighter overhead)
  let oc = rxP(RX_SKY_OC);
  c = mix(c, oc.rgb * (0.75 + 0.5 * y), oc.w);
  if (rd.y < 0.0) { c *= mix(1.0, 0.7, saturate1(-rd.y * 4.0)); }
  textureStore(outT, id.xy, vec4f(max(c, vec3f(0.0)), 1.0));
}`;

// Aerial perspective froxels for the main view. Density is exaggerated by RX_ATMO.z for a grander sense of scale.
const K_AP = GEN_COMMON + /* wgsl */`
@group(1) @binding(2) var outS: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 32.0;
  let rd = viewRay(uv);
  let A = rxP(RX_ATMO); let G = rxP(RX_SKY_GRAD); let tint = rxP(RX_SKY_TINT);
  let ro = vec3f(0.0, AT_RG + A.x, 0.0);
  let sunD = world.sunDir.xyz; let moonD = world.moonDir.xyz;
  let sunE = rxP(RX_SUN_TOA).rgb * G.w; let moonE = rxP(RX_MOON_TOA).rgb;
  let cs = dot(rd, sunD); let cm = dot(rd, moonD);
  let prs = phaseR(cs); let pms = min(phaseM(cs), 0.8) * 0.7; let prm = phaseR(cm); let pmm = min(phaseM(cm), 2.5);
  let sh = normalize(world.sunDir.xz + vec2f(1e-5, 0.0)); let az = dot(sh, normalize(rd.xz + vec2f(1e-5, 0.0)));
  let g1 = rxP(RX_SKY_GLOW);
  let g2 = rxP(RX_SKY_GLOW2);
  let amb = G.rgb + g1.rgb * pow(saturate1(az * 0.5 + 0.5), 3.0) * exp(-max(rd.y, 0.0) / max(g1.w, 0.01)) * 0.8 + g2.rgb * pow(saturate1(0.5 - az * 0.5), 2.0) * exp(-abs(rd.y - 0.1) / max(g2.w, 0.01)) * 0.7;
  var L = vec3f(0.0); var T = vec3f(1.0); var tPrev = 0.0;
  let rdc = normalize(vec3f(rd.x, max(rd.y, -0.02), rd.z));
  for (var i = 0; i < 32; i++) {
    let f = (f32(i) + 1.0) / 32.0; let t1 = f * f * A.y; let dt = (t1 - tPrev); let t = tPrev + dt * 0.5; tPrev = t1;
    let p = ro + rdc * t; let r = length(p); let h = max(r - AT_RG, 0.0); let up = p / r;
    // hold back near the camera so the midground stays crisp while far ridges layer
    let m = atMedium(h); let k = A.z * mix(0.35, 1.35, smoothstep(0.25, 2.2, t));
    let sc = m.scatR + vec3f(m.scatM);
    let mu = dot(up, sunD); let mm = dot(up, moonD);
    var S = sunE * ((m.scatR * prs + m.scatM * pms) * lutT(h, mu) + sc * lutMS(h, mu));
    S += moonE * ((m.scatR * prm + m.scatM * pmm) * lutT(h, mm) + sc * lutMS(h, mm));
    let ext = max(m.ext * k, vec3f(1e-7)); let st = exp(-ext * dt);
    let src = atTwilight(rxSat(S * k * tint.rgb, tint.w), rdc) + amb * ext;
    L += T * (src - src * st) / ext; T *= st;
    textureStore(outS, vec3u(id.xy, u32(i)), vec4f(L, dot(T, vec3f(0.3, 0.5, 0.2))));
  }
}`;

export const AP_WGSL = /* wgsl */`
// returns inscatter.rgb, transmittance
fn atAerial(uv: vec2f, distM: f32) -> vec4f {
  let range = rxP(RX_ATMO).y * 1000.0;
  let f = sqrt(saturate1(distM / range));
  let w = f - 0.5 / 32.0;
  var a = textureSampleLevel(rxVolA, linearClamp, vec3f(uv, max(w, 0.5 / 32.0)), 0.0);
  let fade = saturate1(f * 32.0);
  return mix(vec4f(0.0, 0.0, 0.0, 1.0), a, fade);
}
`;

export async function createAtmo(kit) {
  const lib = kit.r.libraryWGSL({ lighting: false });
  const tT = kit.tex('atmoT', 256, 64), tMS = kit.tex('atmoMS', 32, 32), atlas = kit.tex('atmoAtlas', 256, 256);
  const ap = kit.tex('atmoAP', 32, 32, 'rgba16float', { d: 32 });
  const o = { lib };
  const [kT, kMS, kSky, kAP] = await Promise.all([
    kit.kernel('atmo.trans', K_TRANS, ['w:rgba16float'], o),
    kit.kernel('atmo.ms', K_MS, ['t', 't', 'w:rgba16float'], o),
    kit.kernel('atmo.sky', K_SKY, ['t', 't', 'w:rgba16float'], o),
    kit.kernel('atmo.ap', K_AP, ['t', 't', 'W:rgba16float'], o),
  ]);
  if (!kT || !kMS || !kSky || !kAP) return null;
  const gT = kT.bind(tT.view), gMS = kMS.bind(tT.view, kit.r.dummy.black, tMS.view);
  const gSky = kSky.bind(tT.view, tMS.view, atlas.view), gAP = kAP.bind(tT.view, tMS.view, ap.view);
  let key = '';
  return {
    atlas, ap,
    update(enc, view, mediumKey) {
      const g0 = kit.r.extBindGroup(view, 'all');
      const pass = kit.gpu.beginComputePass(enc, 'rx.atmo');
      if (key !== mediumKey) { key = mediumKey; kT.run(pass, gT, 32, 8, 1, g0); kMS.run(pass, gMS, 4, 4, 1, g0); }
      kSky.run(pass, gSky, 32, 24, 1, g0);
      kAP.run(pass, gAP, 4, 4, 1, g0);
      pass.end();
    },
  };
}
