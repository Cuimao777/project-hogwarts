// Core WGSL shared by every scene shader: structs, bindings, noise, wind, helpers.
import { VIEW_BLOCK, WORLD_BLOCK, MAX_WIND_SOURCES } from '../uniforms.js';

export const STRUCTS_WGSL = VIEW_BLOCK.wgsl + WORLD_BLOCK.wgsl + /* wgsl */`
const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

struct Material {
  baseColor: vec4f,   // rgb albedo, a opacity
  color2: vec4f,      // rgb secondary albedo, a pattern scale multiplier
  emissive: vec4f,    // rgb emissive, a intensity
  pbr: vec4f,         // x roughness, y metallic, z bump strength, w specular (0.5 = 4% F0)
  weather: vec4f,     // x wetness response, y snow response, z season response, w moss amount
  shade: vec4f,       // x translucency, y clearcoat/sheen, z alpha cutoff, w ior/refraction
  params: vec4f,      // free parameters for the pattern / custom function
  params2: vec4f,
  ids: vec4u,         // x pattern id, y flags, z custom function id, w user
};

const MAT_UNLIT: u32 = 1u;
const MAT_INTERIOR: u32 = 2u;       // never receives snow/wetness; uses interior ambient
const MAT_TRIPLANAR: u32 = 4u;      // pattern uses world position instead of uv
const MAT_GROUP_EMISSIVE: u32 = 8u; // emissive scaled by light group
const MAT_FOLIAGE: u32 = 16u;
const MAT_NIGHT_ONLY: u32 = 32u;    // emissive fades in at night
const MAT_VERTEX_COLOR: u32 = 64u;
const MAT_NO_FOG: u32 = 128u;
const MAT_DOUBLE_SIDED: u32 = 256u;
const MAT_SKY_PORTAL: u32 = 512u;   // enchanted ceiling
const MAT_FLICKER: u32 = 1024u;
const MAT_DECAL_GLASS: u32 = 2048u;
const MAT_SUBSURFACE: u32 = 4096u;  // thick subsurface scattering (skin, wax)

struct Light {
  posRadius: vec4f,   // xyz position, w radius
  color: vec4f,       // rgb * intensity, w source size
  dir: vec4f,         // xyz spot direction, w cos outer (-2 = point)
  extra: vec4f,       // x cos inner, y light group, z volumetric weight, w specular scale
};

struct LightGroup { color: vec4f }; // rgb tint * intensity, a raw intensity

struct Instance {
  m0: vec4f, m1: vec4f, m2: vec4f,
  color: vec4f,
  params: vec4f,
  ids: vec4u,         // x batch, y material override, z light group, w bone base
};
`;

export const NOISE_WGSL = /* wgsl */`
fn saturate1(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn luminance(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hash11(p: f32) -> f32 { var x = fract(p * 0.1031); x *= x + 33.33; x *= x + x; return fract(x); }
fn hash12(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn hash13(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn hash22(p: vec2f) -> vec2f { var p3 = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
fn hash33(p: vec3f) -> vec3f { var p3 = fract(p * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
fn uhash(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn uhashf(x: u32) -> f32 { return f32(uhash(x) & 0xffffffu) / 16777216.0; }

fn vnoise2(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2f(1, 0)), u.x), mix(hash12(i + vec2f(0, 1)), hash12(i + vec2f(1, 1)), u.x), u.y);
}
fn vnoise3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(hash13(i), hash13(i + vec3f(1, 0, 0)), u.x), mix(hash13(i + vec3f(0, 1, 0)), hash13(i + vec3f(1, 1, 0)), u.x), u.y);
  let b = mix(mix(hash13(i + vec3f(0, 0, 1)), hash13(i + vec3f(1, 0, 1)), u.x), mix(hash13(i + vec3f(0, 1, 1)), hash13(i + vec3f(1, 1, 1)), u.x), u.y);
  return mix(a, b, u.z);
}
fn fbm2(p0: vec2f, oct: i32) -> f32 {
  var p = p0; var a = 0.5; var s = 0.0; var n = 0.0;
  for (var i = 0; i < oct; i++) { s += a * vnoise2(p); n += a; a *= 0.5; p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 17.1; }
  return s / n;
}
fn fbm3(p0: vec3f, oct: i32) -> f32 {
  var p = p0; var a = 0.5; var s = 0.0; var n = 0.0;
  for (var i = 0; i < oct; i++) { s += a * vnoise3(p); n += a; a *= 0.5; p = p * 2.03 + vec3f(17.1, 3.7, 9.2); }
  return s / n;
}
// x = distance to nearest, y = edge distance, z = cell hash
fn voronoi2(p: vec2f) -> vec3f {
  let i = floor(p); let f = fract(p);
  var d1 = 8.0; var d2 = 8.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let o = hash22(i + g); let r = g + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hash12(i + g + 7.7); } else if (d < d2) { d2 = d; }
  } }
  return vec3f(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
fn rot2(a: f32) -> mat2x2f { let c = cos(a); let s = sin(a); return mat2x2f(c, s, -s, c); }
`;

// Wind needs `world` in scope.
export const WIND_WGSL = /* wgsl */`
fn simTime() -> f32 { return world.time.x; }

// Returns wind velocity-like vector (m/s-ish, ~ strength*6) at a world position. Shared by foliage, cloth, particles, water.
fn windAt(p: vec3f) -> vec3f {
  let dir = world.wind.xy;
  let strength = world.wind.z;
  let q = p.xz * 0.02 - world.windOffset.xy * 0.02;
  let gust = vnoise2(q) * 0.65 + vnoise2(q * 3.1 + 11.0) * 0.35;
  let g = mix(1.0, gust * 2.0, world.wind.w);
  let t = world.time.x;
  let turb = vec3f(sin(t * 1.7 + p.x * 0.31 + p.y * 0.2), sin(t * 1.3 + p.z * 0.27) * 0.3, cos(t * 1.9 + p.z * 0.29 + p.x * 0.1)) * world.windOffset.w;
  var w = vec3f(dir.x, 0.0, dir.y) * (strength * 6.0 * g) + turb * strength * 2.0;
  let n = min(world.counts.y, ${MAX_WIND_SOURCES}u);
  for (var i = 0u; i < n; i++) {
    let s = world.windSrcPos[i]; let d = world.windSrcDir[i];
    let r = p - s.xyz; let dist = length(r);
    if (dist < s.w) {
      let fall = 1.0 - dist / s.w; let f = fall * fall * d.w;
      if (dot(d.xyz, d.xyz) < 1e-6) { w += (r / max(dist, 1e-3)) * f; } else { w += d.xyz * f; }
    }
  }
  return w;
}
`;

export const GLOBAL_BINDINGS_WGSL = /* wgsl */`
@group(0) @binding(0) var<uniform> view: ViewUniforms;
@group(0) @binding(1) var<uniform> world: WorldUniforms;
@group(0) @binding(2) var<storage, read> materials: array<Material>;
@group(0) @binding(3) var<storage, read> lights: array<Light>;
@group(0) @binding(4) var<storage, read> clusterGrid: array<u32>;
@group(0) @binding(5) var<storage, read> lightGroups: array<LightGroup>;
@group(0) @binding(6) var shadowMap: texture_depth_2d_array;
@group(0) @binding(7) var shadowSampler: sampler_comparison;
@group(0) @binding(8) var shelterMap: texture_depth_2d;
@group(0) @binding(9) var aoTex: texture_2d<f32>;
@group(0) @binding(10) var linearClamp: sampler;
@group(0) @binding(11) var linearRepeat: sampler;
@group(0) @binding(12) var noiseTex: texture_2d<f32>;
@group(0) @binding(13) var envTex: texture_cube<f32>;
@group(0) @binding(14) var noise3Tex: texture_3d<f32>;
@group(0) @binding(15) var<storage, read> gData: array<vec4f>;
@group(0) @binding(16) var gTex0: texture_2d<f32>;
@group(0) @binding(17) var gTex1: texture_2d<f32>;
@group(0) @binding(18) var gTex2: texture_2d<f32>;
@group(0) @binding(19) var gTex3: texture_2d<f32>;
@group(0) @binding(20) var gTexArray: texture_2d_array<f32>;
@group(0) @binding(21) var gTex3D: texture_3d<f32>;
@group(0) @binding(22) var gTex3D1: texture_3d<f32>;
// Extension slots owned by the rendering workstream (see renderer.setExtResource).
@group(0) @binding(23) var<storage, read> rxBuf: array<vec4f>;
@group(0) @binding(24) var<storage, read> rxGrid: array<u32>;
@group(0) @binding(25) var rxViewA: texture_2d<f32>;
@group(0) @binding(26) var rxViewB: texture_2d<f32>;
@group(0) @binding(27) var rxTexA: texture_2d<f32>;
@group(0) @binding(28) var rxTexB: texture_2d<f32>;
@group(0) @binding(29) var rxTexC: texture_2d<f32>;
@group(0) @binding(30) var rxArr: texture_2d_array<f32>;
@group(0) @binding(31) var rxViewVol: texture_3d<f32>;
@group(0) @binding(32) var rxVolA: texture_3d<f32>;
@group(0) @binding(33) var rxVolB: texture_3d<f32>;
@group(0) @binding(34) var rxShadow: texture_depth_2d_array; // cached local-light shadow maps
`;

export const HELPERS_WGSL = /* wgsl */`
// Tileable texture noise. Channels: r = fbm, g = fbm (other seed), b = worley, a = white-ish fine noise. Period = 1.0 uv (8 base cells).
fn tnoise(uv: vec2f) -> vec4f { return textureSampleLevel(noiseTex, linearRepeat, uv, 0.0); }
fn tnoise3(p: vec3f) -> vec4f { return textureSampleLevel(noise3Tex, linearRepeat, p, 0.0); }

fn linearDepth(d: f32) -> f32 { return view.camPos.w / max(d, 1e-9); }
fn worldFromDepth(uv: vec2f, d: f32) -> vec3f {
  let ndc = vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, max(d, 1e-7), 1.0);
  let w = view.invViewProj * ndc;
  return w.xyz / w.w;
}
fn viewRay(uv: vec2f) -> vec3f {
  let ndc = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  let t = view.camFwd.w;
  return normalize(view.camFwd.xyz + view.camRight.xyz * (ndc.x * t * view.camRight.w) + view.camUp.xyz * (ndc.y * t));
}
fn sampleEnv(dir: vec3f, rough: f32) -> vec3f {
  return textureSampleLevel(envTex, linearClamp, dir, rough * (world.render.z - 1.0)).rgb;
}
fn lightGroup(i: u32) -> vec4f { return lightGroups[min(i, arrayLength(&lightGroups) - 1u)].color; }

// 1 = open to the sky, 0 = sheltered by geometry above.
fn skyExposure(p: vec3f, n: vec3f) -> f32 {
  if (world.shelterParams.x < 0.5) { return 1.0; }
  let q = world.shelterMat * vec4f(p + n * world.shelterParams.z * 1.5, 1.0);
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return 1.0; }
  let bias = (0.35 + world.shelterParams.z) / world.shelterParams.y;
  let o = 1.0 / f32(textureDimensions(shelterMap).x);
  var s = textureSampleCompareLevel(shelterMap, shadowSampler, uv, q.z - bias);
  s += textureSampleCompareLevel(shelterMap, shadowSampler, uv + vec2f(o, o) * 1.5, q.z - bias);
  s += textureSampleCompareLevel(shelterMap, shadowSampler, uv - vec2f(o, o) * 1.5, q.z - bias);
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  return mix(1.0, s / 3.0, smoothstep(0.0, 0.05, e));
}

// Clustered lights. clusterGrid layout per cluster: [count, idx0..idxN-1]
fn clusterIndex(fragXY: vec2f, viewDepth: f32) -> u32 {
  let dim = view.clusterDim;
  let cx = min(u32(fragXY.x * view.viewport.z * f32(dim.x)), dim.x - 1u);
  let cy = min(u32(fragXY.y * view.viewport.w * f32(dim.y)), dim.y - 1u);
  let cz = u32(clamp(log(max(viewDepth, view.clusterZ.x)) * view.clusterZ.z + view.clusterZ.w, 0.0, f32(dim.z - 1u)));
  return (cz * dim.y + cy) * dim.x + cx;
}
fn clusterBase(ci: u32) -> u32 { return ci * (view.clusterDim.w + 1u); }
fn clusterCount(ci: u32) -> u32 { return min(clusterGrid[clusterBase(ci)], view.clusterDim.w); }
fn clusterLight(ci: u32, i: u32) -> Light { return lights[clusterGrid[clusterBase(ci) + 1u + i]]; }

// Pass kind of the mesh fragment being shaded (255 outside the mesh pipeline). Lets chunks vary behaviour per pass.
var<private> gMeshPass: u32 = 255u;
var<private> gMeshCustom: bool = false;
var<private> gNormalVar: f32 = 0.0; // screen-space variance of the geometric normal (for specular AA)

// Receiver context of the mesh fragment being shaded, for local-light hooks.
var<private> gSurfN: vec3f;      // geometric normal (zero outside the mesh pipeline)
var<private> gSurfPix: vec2f;    // fragment coordinate
var<private> gSurfTrans: f32;    // translucency of the surface

// Plain distance / cone falloff without local-light hooks.
fn lightFalloff(l: Light, p: vec3f) -> f32 {
  let d = l.posRadius.xyz - p; let d2 = dot(d, d); var r2 = l.posRadius.w * l.posRadius.w;
  if (d2 >= r2) { return 0.0; }
  if (l.dir.w < -2.5) {
    // hierarchical light LOD (see LightSystem.filter): -3 = near part of a split light, -4 = aggregate far part
    let dist = sqrt(d2);
    var w: f32;
    if (l.dir.w > -3.5) { w = 1.0 - smoothstep(l.posRadius.w * 0.5, l.posRadius.w, dist); r2 = l.dir.x * l.dir.x; }
    else { w = select(1.0, smoothstep(l.dir.x * 0.5, l.dir.x, dist), l.dir.x > 0.0); }
    let x = d2 / r2; let win = saturate1(1.0 - x * x);
    return w * win * win / (d2 + l.color.w * l.color.w + 0.01);
  }
  let x = d2 / r2; let win = saturate1(1.0 - x * x);
  var att = win * win / (d2 + l.color.w * l.color.w + 0.01);
  if (l.dir.w > -1.5) { att *= smoothstep(l.dir.w, l.extra.x, dot(-d * inverseSqrt(max(d2, 1e-8)), l.dir.xyz)); }
  return att;
}
fn lightAttenuation(l: Light, p: vec3f) -> f32 {
  let att = lightFalloff(l, p);
  if (att > 0.0) { return lightHook(l, p, att); }
  return att;
}
`;
// Optional refinement of every local light (shadows, leak masking). A library may define its own.
export const LIGHT_HOOK_WGSL = 'fn lightHook(l: Light, p: vec3f, att: f32) -> f32 { return att; }\n';

export const SURFACE_WGSL = /* wgsl */`
struct SurfaceInput {
  worldPos: vec3f,
  localPos: vec3f,
  normal: vec3f,      // geometric world normal (flipped for back faces)
  tangent: vec4f,
  uv: vec2f,          // meters for generated geometry
  color: vec4f,       // vertex color * instance color
  extra: vec4f,       // x ao, y wind weight, z wear, w moss
  user: vec2f,        // per-vertex user data
  instParams: vec4f,  // per-instance params
  instOrigin: vec3f,
  V: vec3f,           // surface -> camera
  dist: f32,
  fragCoord: vec2f,
  frontFacing: bool,
  group: u32,
  matId: u32,
  mat: Material,
  footprint: f32,     // approx world size of a pixel (for filtering procedural detail)
};

struct Surface {
  albedo: vec3f,
  alpha: f32,
  normal: vec3f,
  roughness: f32,
  metallic: f32,
  specular: f32,
  ao: f32,
  emissive: vec3f,
  translucency: f32,  // foliage / cloth / skin back-lighting
  sheen: f32,
  height: f32,        // 0..1 micro height, used for puddles/snow fill
  cavity: f32,        // 0..1 where moss/dirt collects
  interior: f32,      // 0 outdoors .. 1 indoors (no weather, interior ambient)
  snowMask: f32,      // multiplier on snow accumulation
  wetMask: f32,
};

fn defaultSurface(si: SurfaceInput) -> Surface {
  var s: Surface;
  let m = si.mat;
  s.albedo = m.baseColor.rgb * si.color.rgb;
  s.alpha = m.baseColor.a * si.color.a;
  s.normal = si.normal;
  s.roughness = m.pbr.x;
  s.metallic = m.pbr.y;
  s.specular = m.pbr.w;
  s.ao = si.extra.x;
  s.emissive = m.emissive.rgb * m.emissive.a;
  s.translucency = m.shade.x;
  s.sheen = m.shade.y;
  s.height = 0.5;
  s.cavity = 0.0;
  s.interior = select(0.0, 1.0, (m.ids.y & MAT_INTERIOR) != 0u);
  s.snowMask = m.weather.y;
  s.wetMask = m.weather.x;
  return s;
}

// Perturb normal from a tangent-space slope (dh/du, dh/dv).
fn perturbNormal(si: SurfaceInput, g: vec2f) -> vec3f {
  let t = si.tangent.xyz; let b = cross(si.normal, t) * si.tangent.w;
  return normalize(si.normal - (t * g.x + b * g.y));
}
// Fade factor for procedural detail of a given feature size (meters).
fn detailFade(si: SurfaceInput, featureSize: f32) -> f32 {
  return saturate1(featureSize / max(si.footprint * 2.0, 1e-5) - 0.5);
}
`;
