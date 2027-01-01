// WGSL shared by every landscape shader: data access, seasons, palette, wind.
import { C } from './util.js';

export const LAND_UNIFORMS = ['cam', 'lv0', 'lv1', 'lv2', 'off', 'fld0', 'fld1', 'path', 'tune', 'tune2', 'wind', 'misc', 'lod'];
// lod: x engine lod scale, y tree detail, z fade enabled
// cam: xyz main camera, w = time
// lvN: x0, z0, 1/cell, n
// off: offsets of lv0..2 in landH, w unused
// fld0/fld1: x0, z0, 1/size, texel
// path: x0, z0, 1/size, range
// tune: x wind gain, y grass distance, z debug, w snow bias
// tune2: x canopy tint distance, y own far shadow, z engine weather, w unused
// wind: x grass density, y cover distance
// misc: x falling leaves

export const LAND_BINDINGS = /* wgsl */`
struct LandU { ${LAND_UNIFORMS.map((n) => `${n}: vec4f`).join(', ')} };
@group(3) @binding(0) var<uniform> land: LandU;
@group(3) @binding(1) var<storage, read> landH: array<f32>;
@group(3) @binding(2) var landF: texture_2d_array<f32>;
@group(3) @binding(3) var landPathTex: texture_2d<f32>;
@group(3) @binding(4) var landNoise: texture_2d<f32>;
`;

export const LAND_DATA = /* wgsl */`
fn landFetch(lv: vec4f, off: f32, p: vec2f) -> f32 {
  let n = i32(lv.w);
  let g = clamp((p - lv.xy) * lv.z, vec2f(0.0), vec2f(lv.w - 1.001));
  let i = vec2i(g); let t = g - vec2f(i);
  let k = i32(off) + i.y * n + i.x;
  let a = landH[k]; let b = landH[k + 1]; let c = landH[k + n]; let d = landH[k + n + 1];
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
// distance inside a level's border, in meters
fn landEdge(lv: vec4f, p: vec2f) -> f32 {
  let s = (lv.w - 1.0) / lv.z; let q = p - lv.xy;
  return min(min(q.x, q.y), min(s - q.x, s - q.y));
}
fn landHeight(p: vec2f) -> f32 {
  let e0 = landEdge(land.lv0, p);
  if (e0 > 48.0) { return landFetch(land.lv0, land.off.x, p); }
  var h: f32;
  let e1 = landEdge(land.lv1, p);
  if (e1 > 0.0) { h = landFetch(land.lv1, land.off.y, p); } else { h = landFetch(land.lv2, land.off.z, p); }
  if (e0 > 0.0) { h = mix(h, landFetch(land.lv0, land.off.x, p), smoothstep(0.0, 48.0, e0)); }
  return h;
}
fn landCell(p: vec2f) -> f32 {
  if (landEdge(land.lv0, p) > 24.0) { return 1.0 / land.lv0.z; }
  if (landEdge(land.lv1, p) > 0.0) { return 1.0 / land.lv1.z; }
  return 1.0 / land.lv2.z;
}
fn landNormal(p: vec2f, e: f32) -> vec3f {
  let hx = landHeight(p + vec2f(e, 0.0)) - landHeight(p - vec2f(e, 0.0));
  let hz = landHeight(p + vec2f(0.0, e)) - landHeight(p - vec2f(0.0, e));
  return normalize(vec3f(-hx, 2.0 * e, -hz));
}

struct LandFields { moist: f32, curv: f32, ao: f32, scree: f32, canopy: f32, conifer: f32, heather: f32, bracken: f32, forbid: f32, lawn: f32, rock: f32, flow: f32 };
fn landFieldRaw(p: vec2f, layer: i32) -> vec4f {
  let uv = (p - land.fld0.xy) * land.fld0.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  if (e > 0.06) { return textureSampleLevel(landF, linearClamp, uv, layer, 0.0); }
  let far = textureSampleLevel(landF, linearClamp, (p - land.fld1.xy) * land.fld1.z, layer + 3, 0.0);
  if (e <= 0.0) { return far; }
  return mix(far, textureSampleLevel(landF, linearClamp, uv, layer, 0.0), smoothstep(0.0, 0.06, e));
}
fn landFields(p: vec2f) -> LandFields {
  let a = landFieldRaw(p, 0); let b = landFieldRaw(p, 1); let c = landFieldRaw(p, 2);
  return LandFields(a.x, a.y, a.z, a.w, b.x, b.y, b.z, b.w, c.x, c.y, c.z, c.w);
}
// x: signed distance to path edge (m), y: path kind 0 track .. 1 road, z: distance to stream edge, w: hard exclusion 0..1
fn landPath(p: vec2f) -> vec4f {
  let uv = (p - land.path.xy) * land.path.z;
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(land.path.w, 0.0, land.path.w, 0.0); }
  let s = textureSampleLevel(landPathTex, linearClamp, uv, 0.0);
  return vec4f((s.x - 0.25) * land.path.w, s.y, (s.z - 0.25) * land.path.w, s.w);
}
// mipmapped tileable noise: r fbm, g fbm, b worley, a fine
fn lnoise(uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(landNoise, linearRepeat, uv, lod); }

// ---- ground cover weights shared by terrain shading and vegetation placement ----
struct Cover { n1: vec4f, n2: vec4f, n3: vec4f, heath: f32, bracken: f32, forest: f32, shore: f32, bank: f32, path: f32, moist: f32, gv: f32 };
fn landCover(p: vec2f, y: f32, F: LandFields, pth: vec4f, nl: f32) -> Cover {
  var c: Cover;
  c.n1 = lnoise(p / 610.0, max(nl - 9.25, 0.0));
  c.n2 = lnoise(rot2(0.7) * p / 97.0, max(nl - 6.6, 0.0));
  c.n3 = lnoise(rot2(1.9) * p / 13.0, max(nl - 3.7, 0.0));
  let n4 = lnoise(rot2(2.6) * p / 37.0, max(nl - 5.2, 0.0));
  c.moist = saturate1(F.moist + (c.n2.g - 0.5) * 0.3);
  c.gv = saturate1(c.n1.g * 0.8 + c.n2.r * 0.6 + n4.g * 0.5 - 0.45);
  c.heath = saturate1((F.heather - 0.45 + (c.n2.g - 0.5) * 0.8 + (n4.r - 0.5) * 0.9 + (c.n3.r - 0.5) * 0.4) * 1.6 + 0.3) * smoothstep(0.0, 0.2, F.heather);
  c.bracken = saturate1((F.bracken - 0.45 + (c.n2.r - 0.5) * 0.8 + (n4.g - 0.5) * 0.9 + (c.n3.g - 0.5) * 0.4) * 1.6 + 0.3) * smoothstep(0.0, 0.2, F.bracken);
  c.forest = smoothstep(0.3, 0.8, F.canopy + (c.n2.r - 0.5) * 0.4 + (n4.r - 0.5) * 0.3);
  let shoreTop = 0.8 + c.n1.g * 2.2 + c.n2.r * 1.0;
  c.shore = 1.0 - smoothstep(shoreTop * 0.5, shoreTop, y + (c.n3.r - 0.5) * 0.8);
  c.bank = 1.0 - smoothstep(-0.5, 1.0 + c.n3.r * 2.5, pth.z);
  let rag = mix(1.0, 0.45, smoothstep(0.6, 1.0, pth.y));
  c.path = 1.0 - smoothstep(-0.6, 0.5, pth.x + ((c.n3.r - 0.5) * 1.4 + (c.n2.g - 0.5)) * rag);
  return c;
}
`;

export const LAND_SEASON = /* wgsl */`
// ---- calendar. phase 0 = March equinox; 0.125 spring, 0.375 summer, 0.625 autumn, 0.875 winter ----
fn landPhase() -> f32 { return world.season.x; }
// smooth window on the yearly circle
fn landWin(p: f32, a: f32, b: f32, c: f32, d: f32) -> f32 { return smoothstep(a, b, p) * (1.0 - smoothstep(c, d, p)); }
// phase shifted so that winter is contiguous: returns value in [-0.1, 0.9)
fn landGrow(p: f32) -> f32 { return select(p, p - 1.0, p > 0.9); }

struct LandSeason { green: f32, lush: f32, autumn: f32, dormant: f32, bloom: f32, spring: f32, snow: f32 };
fn landSeason(jitter: f32) -> LandSeason {
  let p = landGrow(fract(world.season.x + jitter));
  var s: LandSeason;
  s.green = landWin(p, -0.02, 0.10, 0.56, 0.74);      // living green ground
  s.spring = landWin(p, -0.01, 0.07, 0.18, 0.30);     // fresh growth
  s.lush = landWin(p, 0.14, 0.28, 0.48, 0.60);        // high summer
  s.autumn = landWin(p, 0.47, 0.60, 0.80, 0.899);     // russet
  s.dormant = 1.0 - s.green;
  s.bloom = landWin(p, 0.34, 0.42, 0.47, 0.54);       // ling heather
  s.snow = world.weather2.y;
  return s;
}
fn landSeasonAvg() -> LandSeason { return landSeason(0.0); }

// ---- palette (linear albedo) ----
fn landGrassCol(s: LandSeason, v: f32, moist: f32) -> vec3f {
  let summer = mix(${C('#666a44')}, ${C('#4c5c38')}, moist);
  let spring = mix(${C('#8a9a48')}, ${C('#76943e')}, moist);
  let autumn = mix(${C('#7a6e52')}, ${C('#64603f')}, moist);
  let winter = mix(${C('#7a6c50')}, ${C('#625a40')}, moist);
  var c = mix(winter, summer, s.green);
  c = mix(c, spring, s.spring);
  c = mix(c, autumn, s.autumn * (0.8 - moist * 0.4));
  // tussock variation between olive and straw
  return c * mix(vec3f(0.84, 0.93, 0.9), vec3f(1.16, 1.06, 0.94), v);
}
fn landLawnCol(s: LandSeason, v: f32) -> vec3f {
  var c = mix(${C('#62603f')}, ${C('#55613f')}, s.green);
  c = mix(c, ${C('#7e9a42')}, s.spring);
  c = mix(c, ${C('#6a683e')}, s.autumn * 0.7);
  return c * (0.9 + 0.2 * v);
}
fn landHeatherCol(s: LandSeason, v: f32) -> vec3f {
  var c = mix(${C('#463a30')}, ${C('#4f4a36')}, s.green * 0.8);
  c = mix(c, ${C('#5a4030')}, s.autumn * 0.7);
  let bloom = mix(${C('#5e4c5a')}, ${C('#6c5866')}, v);
  return mix(c, bloom, s.bloom * (0.3 + 0.5 * v));
}
fn landBrackenCol(s: LandSeason, v: f32) -> vec3f {
  var c = mix(${C('#5e4430')}, ${C('#58663f')}, s.lush);
  c = mix(c, ${C('#7a8a44')}, s.spring * 0.7);
  let rust = mix(${C('#744c32')}, ${C('#86623c')}, v);
  return mix(c, rust, smoothstep(0.1, 0.8, s.autumn) * (0.35 + 0.65 * s.green + 0.3));
}
fn landMossCol(s: LandSeason) -> vec3f { return mix(mix(${C('#56622f')}, ${C('#6a7a34')}, s.spring * 0.6), ${C('#5e5a34')}, s.autumn * 0.6); }

// Groves of blossom trees.
fn landGrove(p: vec2f) -> f32 {
  let a = lnoise(rot2(0.9) * p / 700.0 + 0.21, 0.0).g;
  let b = lnoise(rot2(2.0) * p / 230.0 + 0.63, 0.0).r;
  return smoothstep(0.56, 0.62, a * 0.6 + b * 0.5 - 0.03);
}
// Drifts of wildflowers in open meadow. rgb colour, a strength.
fn landFlowers(p: vec2f, nl: f32) -> vec4f {
  let ph = landGrow(world.season.x);
  let on = landWin(ph, 0.03, 0.1, 0.44, 0.56);
  if (on <= 0.0) { return vec4f(0.0); }
  let a = lnoise(rot2(1.1) * p / 260.0 + 0.13, max(nl - 8.0, 0.0));
  let b = lnoise(rot2(2.3) * p / 47.0 + 0.71, max(nl - 5.6, 0.0));
  let m = smoothstep(0.5, 0.62, a.r * 0.65 + b.g * 0.45 - 0.02);
  let fam = fract(a.g * 2.3 + b.r * 0.35);
  let summer = smoothstep(0.16, 0.28, ph);
  var spr = mix(${C('#e0b81c')}, ${C('#ecd890')}, smoothstep(0.45, 0.52, fam));
  spr = mix(spr, ${C('#ece8e0')}, smoothstep(0.68, 0.74, fam));
  spr = mix(spr, ${C('#b890c8')}, smoothstep(0.88, 0.93, fam));
  var smr = mix(${C('#d4b430')}, ${C('#dcdad0')}, smoothstep(0.3, 0.38, fam));
  smr = mix(smr, ${C('#a8689a')}, smoothstep(0.58, 0.66, fam));
  smr = mix(smr, ${C('#7c7cb8')}, smoothstep(0.82, 0.9, fam));
  return vec4f(mix(spr, smr, summer), m * on);
}
// Gorse in flower on rough ground, strongest in spring.
fn landGorse(p: vec2f, nl: f32) -> f32 {
  let ph = landGrow(world.season.x);
  let on = landWin(ph, -0.04, 0.06, 0.2, 0.32);
  if (on <= 0.0) { return 0.0; }
  let a = lnoise(rot2(0.4) * p / 340.0 + 0.57, max(nl - 8.4, 0.0));
  let b = lnoise(rot2(1.7) * p / 80.0 + 0.29, max(nl - 6.3, 0.0));
  return smoothstep(0.5, 0.6, a.g * 0.65 + b.r * 0.5 - 0.04) * on;
}

// Distant canopy colour used to tint terrain under and beyond the trees.
fn landCanopyCol(conifer: f32, forbid: f32, v: f32, v2: f32) -> vec3f {
  let p = landGrow(fract(world.season.x + (v - 0.5) * 0.05));
  let leaf = landWin(p, 0.0, 0.09, 0.66, 0.76);
  let turn = smoothstep(0.50, 0.62, p);
  var broad = mix(${C('#94a84a')}, ${C('#4c5e36')}, smoothstep(0.15, 0.28, p));
  broad = mix(broad, mix(${C('#f0dcd8')}, ${C('#eab0c4')}, v), landWin(p, 0.04, 0.09, 0.16, 0.21) * smoothstep(0.6, 0.75, v2) * 0.7);
  let aut = mix(mix(${C('#9a844c')}, ${C('#866640')}, smoothstep(0.3, 0.7, v2)), ${C('#7a5440')}, smoothstep(0.75, 0.95, v));
  broad = mix(broad, aut, turn);
  broad = mix(${C('#4a403a')}, broad, leaf);
  var pine = mix(${C('#34423a')}, ${C('#3c4a3c')}, v2);
  pine = mix(pine, ${C('#56643e')}, landWin(p, 0.06, 0.12, 0.18, 0.26) * 0.3);
  var c = mix(broad, pine, conifer);
  return mix(c, c * vec3f(0.65, 0.7, 0.7), forbid);
}
const LAND_SNOW = vec3f(0.80, 0.83, 0.88);
`;

export const LAND_WIND = /* wgsl */`
// Rolling gust fronts travelling downwind, 0..1. Shared by grass, canopy and terrain sheen.
fn landGust(p: vec2f) -> f32 {
  let dir = world.wind.xy;
  let t = world.time.x;
  let along = dot(p, dir); let across = dot(p, vec2f(-dir.y, dir.x));
  let travel = dot(world.windOffset.xy, dir) * 2.2 + t * 1.5;
  let q = vec2f((along - travel) / 90.0, across / 160.0);
  let n = textureSampleLevel(landNoise, linearRepeat, q * 0.35, 0.0).r;
  let n2 = textureSampleLevel(landNoise, linearRepeat, vec2f((along - travel * 1.3) / 40.0, across / 60.0) * 0.3 + 0.37, 0.0).g;
  let wave = 0.5 + 0.5 * sin((along - travel) * 0.11 + n * 9.0);
  return saturate1(smoothstep(0.3, 0.75, n * 0.75 + n2 * 0.45 + wave * 0.25 - 0.2));
}
// Returns (wind vector in m/s-ish, gust 0..1)
fn landWind(p: vec3f) -> vec4f {
  let w = windAt(p);
  let g = landGust(p.xz);
  let k = (0.55 + g * (0.6 + world.wind.w)) * land.tune.x;
  return vec4f(w * k, g);
}
`;

export const LAND_COMMON = LAND_BINDINGS + LAND_DATA + LAND_SEASON + LAND_WIND;
