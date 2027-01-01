// Interior materials + the shared interior surface shader.
import { MATS } from './matdefs.js';
import { setMatResolver } from './matdefs.js';
import { bakeTextures } from './textures.js';

export const ROOM_VEC4 = 8;
export const MAX_ROOMS = 2048;
export const MAX_GROUPS = 8192;

const CODE = /* wgsl */`
struct IntCfg { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: x master gain, y bounce gain, z daylight gain, w exposure compensation
// b: x haze density, y sun gain, z light gain, w debug
// c: xyz haze tint, w engine ambient gain
// d: x dielectric env gain
@group(3) @binding(0) var<uniform> icfg: IntCfg;
@group(3) @binding(1) var itexA: texture_2d_array<f32>;
@group(3) @binding(2) var itexB: texture_2d_array<f32>;
@group(3) @binding(3) var ismp: sampler;
@group(3) @binding(4) var<storage, read> irooms: array<vec4f>;
@group(3) @binding(5) var<storage, read> izones: array<f32>;

var<private> i_room: u32;
var<private> i_mode: u32;
var<private> i_cav: f32;

fn iRoom(k: u32) -> vec4f { return irooms[min(i_room, ${MAX_ROOMS - 1}u) * ${ROOM_VEC4}u + k]; }
fn iLevel() -> f32 { let r4 = iRoom(4u); let r7 = iRoom(7u); if (r4.z < 0.5) { return 1.0; } return max(lightGroup(u32(r4.z)).a * r7.y, r7.x); }
fn iComp() -> f32 { return mix(1.0, clamp(2.0 / max(world.world.y, 0.05), 0.25, 4.0), icfg.a.w); }

fn iSky() -> vec3f {
  // irradiance-ish sky colour arriving through windows
  let s = mix(world.skyHorizon.rgb, world.skyZenith.rgb, 0.4) * world.skyZenith.w;
  return s + world.lightColor.rgb * 0.06 * (1.0 - world.lightColor.w * 0.7);
}

struct IAmb { diff: vec3f, warm: vec3f, sky: vec3f, dir: vec3f, up: f32 };
fn iLocal(p: vec3f, r0: vec4f, r1: vec4f) -> vec2f { let d = p.xz - r0.xz; return vec2f(d.x * r1.z - d.y * r1.w, d.x * r1.w + d.y * r1.z); }

// Opt-in model for a tall top-lit shaft (r7.z > 0): daylight pours down the axis, lamp bounce gathers low down.
// r7.w scales engine ambient, r5.z is the share of daylight reaching the floor, r6.w the share of bounce reaching the top.
fn iShaft(p: vec3f, n: vec3f, r7: vec4f) -> IAmb {
  let r0 = iRoom(0u); let r1 = iRoom(1u); let r2 = iRoom(2u); let r3 = iRoom(3u); let r5 = iRoom(5u); let r6 = iRoom(6u);
  var o: IAmb;
  let hN = saturate1((p.y - r0.y) / max(r0.w, 1.0));
  let q = p.xz - r0.xz;
  let rad = saturate1(max(abs(q.x), abs(q.y)) / max(r1.x, 1.0));
  let inward = -q / max(length(q), 1.0);
  let toAxis = dot(n.xz, inward) * smoothstep(0.1, 0.6, rad);
  // key from high above, slightly off axis so that opposite faces differ
  let key = saturate1(dot(n, normalize(vec3f(inward.x * 0.55 + 0.35, 1.0, inward.y * 0.55 + 0.25))) * 0.75 + 0.25);
  let open = mix(1.0, 0.62, smoothstep(0.7, 1.0, rad));
  let grad = mix(r5.z, 1.0, hN * hN * (1.6 - 0.6 * hN));
  o.sky = iSky() * r2.w * grad * (0.22 + 1.25 * key + 0.2 * toAxis) * open * icfg.a.z;
  o.sky += vec3f(0.6, 0.7, 1.0) * world.lightning.x * r2.w * grad * 0.6;
  let low = mix(1.0, r6.w, smoothstep(0.25, 0.95, hN));
  o.warm = r2.rgb * iLevel() * low * (0.7 + 0.35 * n.y + 0.25 * max(-n.y, 0.0) + 0.15 * n.x) * icfg.a.y;
  var eng = vec3f(0.0); if (icfg.c.w > 0.0 && r7.w > 0.0) { eng = ambientDiffuse(p, n, 1.0) * r7.w * icfg.c.w; }
  o.diff = (o.warm + o.sky + r3.rgb * (0.75 + 0.35 * n.y + 0.15 * toAxis) + r6.rgb * (0.5 + 0.6 * max(-n.y, 0.0)) * low) * iComp() + eng;
  o.dir = vec3f(0.0);
  o.up = hN;
  return o;
}

fn iAmbient(p: vec3f, n: vec3f) -> IAmb {
  let r7 = iRoom(7u);
  if (r7.z > 0.5) { return iShaft(p, n, r7); }
  let r0 = iRoom(0u); let r1 = iRoom(1u); let r2 = iRoom(2u); let r3 = iRoom(3u); let r4 = iRoom(4u); let r5 = iRoom(5u); let r6 = iRoom(6u);
  var o: IAmb;
  let g = iLevel();
  let hN = saturate1((p.y - r0.y) / max(r0.w, 1.0));
  // warm bounce: strongest at mid height, floors receive from above, ceilings get bounce from the floor
  let vert = mix(0.75, 1.0, smoothstep(0.0, 0.3, hN)) * mix(1.0, r6.w, smoothstep(0.45, 1.0, hN));
  let dirw = 0.8 + 0.2 * n.y + 0.12 * max(-n.y, 0.0);
  o.warm = r2.rgb * g * vert * dirw * icfg.a.y;
  // daylight
  let wd = vec3f(r4.x, 0.0, r4.y);
  let wl = length(r4.xy);
  var facing = 0.65 + 0.35 * n.y;
  var fall = 1.0;
  if (wl > 0.01) {
    facing = 0.55 + 0.6 * max(dot(n, normalize(wd / wl + vec3f(0, 0.35, 0))), 0.0) * wl + 0.25 * max(n.y, 0.0) + (1.0 - wl) * 0.2;
    let lp = iLocal(p, r0, r1);
    let ext = abs(r1.x) + abs(r1.y);
    let toward = dot(p.xz - r0.xz, r4.xy / wl) / max(ext * 0.5, 1.0);
    fall = mix(1.0, clamp(0.75 + 0.6 * toward, 0.35, 1.5), wl);
  }
  let sky = iSky();
  o.sky = sky * r2.w * facing * fall * icfg.a.z * (0.8 + 0.4 * hN);
  o.sky += vec3f(0.6, 0.7, 1.0) * world.lightning.x * r2.w * 0.6;
  var eng = vec3f(0.0); if (icfg.c.w > 0.0) { eng = ambientDiffuse(p, n, 1.0); }
  o.diff = (o.warm + o.sky) * iComp() + r3.rgb * (0.8 + 0.2 * n.y) * iComp() + r6.rgb * (0.6 + 0.4 * max(-n.y, 0.0) + 0.3 * max(n.y, 0.0)) * iComp() + eng * icfg.c.w;
  o.dir = wd;
  o.up = hN;
  return o;
}

// Procedural interior reflection: dim room with a bright band of windows / lamps.
fn iEnv(p: vec3f, R: vec3f, rough: f32, amb: IAmb) -> vec3f {
  let r0 = iRoom(0u); let r1 = iRoom(1u); let r2 = iRoom(2u); let r4 = iRoom(4u);
  let sharp = 1.0 - rough;
  let base = amb.diff * 0.55;
  let horizon = smoothstep(-0.5, 0.1, R.y) * (1.0 - smoothstep(0.3, 0.9, R.y));
  // parallax-ish box projection for structure
  let lp = iLocal(p, r0, r1);
  let lr = vec2f(R.x * r1.z - R.z * r1.w, R.x * r1.w + R.z * r1.z);
  let ext = max(r1.xy, vec2f(1.0));
  let inv = 1.0 / (abs(lr) + 1e-4);
  let tx = (select(-ext.x, ext.x, lr.x > 0.0) - lp.x) * sign(lr.x + 1e-6) * inv.x;
  let tz = (select(-ext.y, ext.y, lr.y > 0.0) - lp.y) * sign(lr.y + 1e-6) * inv.y;
  let ty = select((p.y - r0.y) / max(-R.y, 1e-3), (r0.y + r0.w - p.y) / max(R.y, 1e-3), R.y > 0.0);
  let t = max(min(min(abs(tx), abs(tz)), abs(ty)), 0.0);
  let hit = vec3f(lp + lr * t, p.y - r0.y + R.y * t);
  let along = select(hit.x, hit.y, abs(tx) < abs(tz));
  let blur = 0.1 + rough * 1.5;
  let bay = abs(fract(along / 5.0) - 0.5) * 5.0; let bid = hash11(floor(along / 5.0) + select(3.0, 17.0, abs(tx) < abs(tz)) + sign(lr.x + lr.y) * 5.0);
  let onWall = step(min(abs(tx), abs(tz)), abs(ty));
  let win = (1.0 - smoothstep(0.9 - blur * 0.5, 0.9 + blur, bay)) * smoothstep(1.0 - blur, 1.4 + blur * 0.3, hit.z) * (1.0 - smoothstep(3.8 - blur * 0.3, 4.4 + blur, hit.z)) * onWall;
  let ly = hit.z - (1.5 + bid * 2.0); let lamp = exp(-(bay * bay * 0.5 + ly * ly * 0.6) / (0.25 + rough * 3.0)) * onWall * step(0.35, bid);
  let comp = iComp();
  var c = base * (0.55 + 0.6 * horizon) * mix(0.6, 1.0, smoothstep(-0.6, 0.2, R.y));
  let wl = length(r4.xy);
  let side = select(1.0, 0.3 + 0.7 * saturate1(dot(normalize(R.xz + 1e-5), r4.xy / max(wl, 1e-3)) * 0.5 + 0.5 + (1.0 - wl)), wl > 0.01);
  c += iSky() * r2.w * icfg.a.z * comp * win * 5.0 * side * mix(1.0, 0.4, rough);
  c += amb.warm * comp * lamp * 5.0 * (1.0 - rough * 0.7);
  c *= 0.7 + 0.6 * tnoise3(R * 0.35 + 0.5).r;
  return mix(c, base, rough * rough * 0.8);
}

fn iGGX(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn iEnvBRDF(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let r = rough * c0 + c1; let a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let ab = vec2f(-1.04, 1.04) * a004 + r.zw; return f0 * ab.x + ab.y;
}
fn iLight(N: vec3f, V: vec3f, L: vec3f, diff: vec3f, f0: vec3f, a: f32, nv: f32, sheen: f32, trans: f32) -> vec3f {
  let nl = dot(N, L);
  var res = vec3f(0.0);
  if (nl > 0.0) {
    let H = normalize(L + V); let nh = saturate1(dot(N, H)); let vh = saturate1(dot(V, H));
    let F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
    let k = a * 0.5; let vis = 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k));
    res = (diff * (1.0 - F) / PI + min(iGGX(nh, a) * vis * F, vec3f(40.0))) * nl;
    if (sheen > 0.0) { res += (diff + 0.04) * sheen * pow(1.0 - nv, 3.0) * nl * 0.6; }
  }
  if (trans > 0.0) { res += diff * trans * (saturate1(-nl) * 0.5 + 0.15) / PI; }
  return res;
}
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  if ((*v).instParams.x > 0.5) { (*v).user.x = (*v).instParams.x; }
  if ((*v).instParams.w > 0.5 && (*v).user.y < 0.5) { (*v).color = vec4f((*v).color.rgb / max(instances[(*v).instIndex].color.rgb, vec3f(0.004)), (*v).color.a); }
  let w = (*v).extra.y;
  if (w > 0.001) {
    let p = (*v).worldPos; let t = world.time.x;
    let s = vec3f(sin(t * 1.3 + p.x * 0.7 + p.y * 0.9), 0.0, cos(t * 1.1 + p.z * 0.8 + p.y * 0.7)) * 0.035 + vec3f(sin(t * 3.1 + p.y * 3.0 + p.x), 0.0, sin(t * 2.7 + p.z * 2.0)) * 0.008;
    (*v).worldPos += s * w;
  }
}`;

const SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat;
  i_room = u32(max(si.user.x, 0.0) + 0.5);
  let mode = u32(m.params.z + 0.5); i_mode = mode;
  let layer = i32(m.params.x);
  let r5 = iRoom(5u); let r0 = iRoom(0u);
  var alb = m.baseColor.rgb;
  var rough = m.pbr.x;
  var ao = si.extra.x;
  var cav = 0.0; var hgt = 0.5;
  let wp = si.worldPos;
  if (layer >= 0) {
    let uv = vec2f(si.uv.x, -si.uv.y) * m.params.y;
    let texPerM = 1024.0 * m.params.y;
    let lod = max(log2(max(si.footprint * texPerM, 1e-4)) - 0.3, 0.0);
    let A = textureSampleLevel(itexA, ismp, uv, layer, lod);
    let B = textureSampleLevel(itexB, ismp, uv, layer, lod);
    let tc = A.rgb * A.rgb;
    hgt = B.b; cav = 1.0 - B.a;
    let g = (B.rg - 0.5) * 6.0 * m.pbr.z;
    (*s).normal = perturbNormal(si, g);
    if (mode == 1u || mode == 7u) { alb = tc * m.baseColor.rgb; rough = clamp(A.a + (m.pbr.x - m.params2.x), 0.04, 1.0); }
    else if (mode == 2u) { alb = mix(m.baseColor.rgb * (0.85 + 0.3 * tc.g), m.color2.rgb, tc.r * 0.8); rough = m.pbr.x + (A.a - 0.18); }
    else if (mode == 3u) { let b = mix(m.baseColor.rgb, m.color2.rgb, tc.g); alb = mix(b * (0.85 + 0.3 * tc.b), mix(m.color2.rgb, m.baseColor.rgb, 0.5), tc.r * 0.6); rough = m.pbr.x + (A.a - 0.3); }
    else { alb = m.baseColor.rgb * tc * 2.0; rough = clamp(m.pbr.x + (A.a - m.params2.x), 0.04, 1.0); }
    ao *= mix(1.0, B.a, 0.8);
  } else {
    let n = tnoise3(wp * 0.9).r;
    rough = clamp(rough + (n - 0.5) * 0.12, 0.04, 1.0);
    alb *= 0.94 + 0.12 * n;
  }
  alb *= si.color.rgb;

  // macro variation breaks tiling on architecture
  let mac = m.params.w;
  if (mac > 0.0) {
    let q = wp * 0.045;
    let n1 = tnoise3(q).rg; let n2 = tnoise3(wp * 0.21 + 0.37).r;
    let v = (n1.r - 0.5) * 0.9 + (n2 - 0.5) * 0.35;
    alb *= 1.0 + v * mac * 0.8;
    alb *= mix(vec3f(1.0), mix(vec3f(1.06, 1.0, 0.93), vec3f(0.94, 1.0, 1.06), n1.g), mac);
    rough = clamp(rough + (n2 - 0.5) * 0.2 * mac, 0.05, 1.0);
    // grime rising from the floor and soot near the ceiling
    let hy = wp.y - r0.y;
    let isWall = 1.0 - abs(si.normal.y);
    let gr = saturate1((1.0 - smoothstep(0.0, 0.9 + n2 * 0.8, hy)) * isWall) * r5.y;
    let streak = tnoise(vec2f((wp.x + wp.z) * 0.25, wp.y * 0.02)).g;
    let st = smoothstep(0.55, 0.85, streak) * isWall * r5.y;
    alb *= 1.0 - (gr * 0.35 + st * 0.25) * mac;
  }
  // wear on edges, grime / damp from vertices and room
  let wear = si.extra.z;
  if (wear > 0.01) {
    let wn = tnoise3(wp * 3.1).g;
    let w = wear * smoothstep(0.3, 0.7, wn + wear * 0.3);
    alb = mix(alb, alb * 1.35 + 0.012, w * 0.7);
    rough = mix(rough, rough * 0.75, w);
  }
  let damp = max(si.extra.w, r5.x * (0.4 + 0.6 * tnoise3(wp * 0.13).g) * (1.0 - smoothstep(0.5, 4.0, wp.y - r0.y) * 0.6));
  if (damp > 0.01 && m.pbr.y < 0.5) {
    let dn = saturate1(damp * (0.6 + cav * 1.5 + (tnoise3(wp * 0.7).r - 0.5)));
    alb *= 1.0 - dn * 0.45;
    rough = mix(rough, 0.3, dn * 0.7);
  }
  i_cav = cav;
  (*s).albedo = alb; (*s).roughness = rough; (*s).ao = ao; (*s).cavity = cav; (*s).height = hgt;
  (*s).interior = 1.0;
  let t = world.time.x;
  let em = m.emissive.a;
  switch mode {
    case 5u: {
      var k = 1.0;
      if (m.params2.y > 0.5) { k = max(iLevel(), m.params2.z); k *= 0.93 + 0.07 * sin(t * 7.0 + wp.x * 3.0 + wp.z * 2.0); }
      if (si.instParams.y > 0.5) { k = si.instParams.z; }
      (*s).emissive = si.color.rgb * em * k * iComp();
      (*s).albedo = m.baseColor.rgb * si.color.rgb;
    }
    case 6u: {
      let q = wp.xz * 3.0;
      let n = tnoise(q * 0.15 + vec2f(t * 0.03, t * 0.02)).r;
      let v = voronoi2(q * 2.5 + vec2f(0.0, t * 0.4));
      let bub = smoothstep(0.35, 0.0, v.x) * (0.5 + 0.5 * sin(t * 4.0 + v.z * 40.0));
      (*s).emissive = si.color.rgb * em * (0.35 + 0.9 * n + bub * 1.2) * iComp();
      (*s).albedo = si.color.rgb * 0.1;
      (*s).normal = normalize(si.normal + vec3f(n - 0.5, 0.0, bub - 0.3) * 0.3);
    }
    case 7u: {
      let sky = iSky() * 2.2 + world.lightColor.rgb * 0.12;
      var c: vec3f;
      if (m.params2.y > 0.5) { c = alb * (sky * 1.6 + vec3f(0.02, 0.025, 0.04)) * em; (*s).albedo = alb * 0.15; }
      else {
        let q = vec2f(si.uv.x + si.uv.y, si.uv.x - si.uv.y) * 5.0; let f = abs(fract(q) - 0.5);
        let lead = smoothstep(0.44, 0.48, max(f.x, f.y)) * detailFade(si, 0.05);
        let id = hash12(floor(q));
        let outside = mix(world.groundColor.rgb * 1.5 + sky * 0.3, sky * 1.3, smoothstep(-0.3, 0.4, -si.V.y + (id - 0.5) * 0.1));
        c = outside * (0.8 + 0.3 * id) * (1.0 - lead * 0.85) * si.color.rgb * 1.1 * em;
        (*s).albedo = vec3f(0.02);
      }
      (*s).emissive = c + vec3f(0.5, 0.6, 0.9) * world.lightning.x;
      (*s).roughness = 0.2;
    }
    case 8u: {
      let q = si.uv * 6.0; let id = floor(q); let f = fract(q) - 0.5; let h = hash22(id);
      let d = length(f - (h - 0.5) * 0.6); let mag = hash12(id + 3.3);
      let star = smoothstep(0.06 + si.footprint * 6.0, 0.0, d) * step(0.72, mag) * (0.6 + 0.4 * sin(t * (1.0 + mag * 2.0) + mag * 90.0));
      let neb = tnoise(si.uv * 0.05).r;
      (*s).albedo = m.baseColor.rgb * (0.6 + neb);
      (*s).emissive = (vec3f(1.0, 0.9, 0.75) * star * 3.0 * mag + vec3f(0.01, 0.015, 0.04) * neb * 1.5) * em * si.color.rgb * iComp();
    }
    case 10u: {
      let fr = pow(1.0 - saturate1(dot((*s).normal, si.V)), 3.0);
      let n = tnoise3(wp * 2.0 + vec3f(0, t * 0.1, 0)).r;
      (*s).emissive = si.color.rgb * em * (0.25 + n * 0.8 + fr) * iComp();
      (*s).albedo = si.color.rgb * 0.25;
    }
    case 11u: {
      let q = si.uv * 2.0; let r = length(q); let a = atan2(q.y, q.x);
      let sw = vec2f(a / TAU + r * 0.6 - t * 0.05, r * 0.5 - t * 0.04);
      let n = tnoise(sw).r * 0.6 + tnoise(sw * 2.3 + 0.5).g * 0.4;
      (*s).emissive = si.color.rgb * em * (smoothstep(0.35, 0.8, n) * 1.6 + 0.15) * iComp();
      (*s).albedo = si.color.rgb * 0.1;
    }
    case 12u: {
      let n = tnoise3(wp * 1.5 + vec3f(0, -t * 0.15, 0)).r;
      let heat = saturate1((1.0 - hgt) * 1.6 + (n - 0.5) * 1.5 - 0.2);
      (*s).emissive = mix(vec3f(0.6, 0.06, 0.01), vec3f(1.0, 0.45, 0.1), heat) * heat * heat * em * iComp();
      (*s).albedo = m.baseColor.rgb;
    }
    default: {}
  }
}`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let N = s.normal; let V = si.V; let nv = max(dot(N, V), 1e-3);
  let rough = clamp(s.roughness, 0.05, 1.0); let a = rough * rough;
  let diff = s.albedo * (1.0 - s.metallic);
  let f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic);
  let r3 = iRoom(3u); let r4 = iRoom(4u); let r5 = iRoom(5u);
  var ao = s.ao;
  if (view.info.x == 0u && world.render.x > 0.0) { ao *= mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, world.render.x); }
  let micro = mix(1.0, ao, 0.55); // partial occlusion of direct light for depth in creases
  var ssC = 1.0;
  if (view.info.x == 0u && world.render.x > 0.0 && icfg.d.y > 0.5) { ssC = mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).b, 0.7); }
  var col = vec3f(0.0);
  // sun / moon through openings
  let L = world.lightDir.xyz; let gnl = dot(si.normal, L);
  if (r3.w > 0.001 && (gnl > -0.05 || s.translucency > 0.0) && world.shadowParams.w > 0.5) {
    var sh = sunShadow(si.worldPos, select(si.normal, L, gnl < 0.0), si.fragCoord);
    let k = max(world.lightDir.w, 0.05); sh = saturate1((sh - (1.0 - k)) / k);
    sh *= smoothstep(-0.05, 0.15, gnl) * r3.w;
    if (sh > 0.001) { col += iLight(N, V, L, diff, f0, a, nv, s.sheen, s.translucency) * world.lightColor.rgb * sh * icfg.b.y; }
  }
  let vd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  let ci = clusterIndex(si.fragCoord, vd);
  let cnt = clusterCount(ci);
  let la = max(a, 0.02);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    var att = lightAttenuation(l, si.worldPos);
    if (att <= 0.0) { continue; }
    let lg = u32(l.extra.y);
    var gain = 1.0;
    if (lg > 0u) {
      let z = izones[min(lg, ${MAX_GROUPS - 1}u)];
      if (z > 0.5) { gain = icfg.b.z * iComp(); if (r4.w > 0.5 && abs(z - r4.w) > 0.5) { continue; } }
    }
      let dv = l.posRadius.xyz - si.worldPos; let dist = max(length(dv), 1e-3);
      var rad = l.color.rgb * att * gain;
      let pk = max(rad.r, max(rad.g, rad.b));
      if (pk > 10.0) { rad *= (10.0 + (pk - 10.0) / (1.0 + (pk - 10.0) / 20.0)) / pk; }
      col += iLight(N, V, dv / dist, diff, f0, clamp(la + l.color.w / (2.0 * max(dist, 0.1)), la, 1.0), nv, s.sheen, s.translucency) * rad;
  }
  col *= micro * ssC;
  let amb = iAmbient(si.worldPos, N);
  col += diff * amb.diff * ao * icfg.a.x;
  if (s.sheen > 0.0) { col += (diff + 0.03) * amb.diff * s.sheen * pow(1.0 - nv, 3.0) * 0.8 * ao; }
  let R = reflect(-V, N);
  let specOcc = saturate1(ao * 1.3 - 0.15 + (1.0 - rough) * 0.2) * saturate1(1.0 + dot(R, si.normal));
  var env = iEnv(si.worldPos, R, rough, amb);
  if (i_mode == 9u) { env *= 2.5; }
  col += env * iEnvBRDF(f0, rough, nv) * specOcc * icfg.a.x * mix(icfg.d.x * (1.0 - smoothstep(0.35, 0.85, rough) * 0.7), 1.0, s.metallic);
  col += s.emissive;
  // interior haze for depth in large volumes
  let hz = r5.w * icfg.b.x;
  if (hz > 0.0) {
    let f = 1.0 - exp(-max(si.dist - 4.0, 0.0) * hz);
    var hc = (amb.warm * 0.5 + amb.sky * 0.6 + r3.rgb) * iComp() * icfg.c.rgb + iRoom(6u).rgb * 0.5 * iComp();
    if (iRoom(7u).z > 0.5) { let h2 = iRoom(2u); hc = (iSky() * h2.w * mix(r5.z, 1.0, amb.up * amb.up) * icfg.a.z * 0.22 + h2.rgb * iLevel() * icfg.a.y * 0.3 * (1.0 - amb.up * 0.6) + r3.rgb) * iComp() * icfg.c.rgb; }
    col = mix(col, hc, min(f, 0.75));
  }
  if (icfg.b.w > 0.5) { col = amb.diff; }
  if (PASS_KIND == 2u) { return vec4f(col * s.alpha, s.alpha); }
  return vec4f(col, 1.0);
}`;

const GLASS_SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  i_room = u32(max(si.user.x, 0.0) + 0.5); i_mode = u32(si.mat.params.z + 0.5);
  (*s).albedo = si.mat.baseColor.rgb * si.color.rgb;
  if (i_mode == 14u) {
    let t = world.time.x; let q = si.worldPos.xz;
    let a = tnoise(q * 0.35 + vec2f(t * 0.02, t * 0.013)).rg - 0.5; let b = tnoise(q * 0.9 - vec2f(t * 0.03, -t * 0.02)).rg - 0.5;
    (*s).normal = normalize(vec3f(a.x * 0.25 + b.x * 0.15, 1.0, a.y * 0.25 + b.y * 0.15));
  }
}`;
const GLASS_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let N = s.normal; let V = si.V; let nv = max(dot(N, V), 1e-3);
  let F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let amb = iAmbient(si.worldPos, N);
  let R = reflect(-V, N);
  var refl = iEnv(si.worldPos, R, 0.05, amb) * 1.8;
  var lit = amb.diff;
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 24u);
  var spec = vec3f(0.0);
  let r4 = iRoom(4u);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i); let att = lightAttenuation(l, si.worldPos); if (att <= 0.0) { continue; }
    let lg = u32(l.extra.y); var gain = 1.0;
    if (lg > 0u) { let z = izones[min(lg, ${MAX_GROUPS - 1}u)]; if (z > 0.5) { gain = icfg.b.z * iComp(); if (r4.w > 0.5 && abs(z - r4.w) > 0.5) { continue; } } }
    let Ld = normalize(l.posRadius.xyz - si.worldPos); let c = l.color.rgb * att * gain;
    lit += c / PI * 0.6;
    spec += c * min(iGGX(saturate1(dot(N, normalize(Ld + V))), 0.06) * 0.02, 20.0);
  }
  let op = si.mat.baseColor.a * si.color.a;
  if (i_mode == 14u) {
    let body = s.albedo * lit;
    let a = clamp(op + F, 0.0, 1.0);
    return vec4f(body * op * (1.0 - F) + refl * (F + 0.08) + spec, a);
  }
  let a = clamp(op + F * 0.8, 0.0, 1.0);
  return vec4f(s.albedo * lit * op * 0.6 + refl * (F + 0.06) + spec, a);
}`;

// average roughness baked into each layer, so material roughness acts as an offset
const AVG_R = { ashlar: 0.82, bigashlar: 0.82, rubble: 0.88, flags: 0.65, trim: 0.78, plaster: 0.9, wood: 0.55, planks: 0.55, parquet: 0.4, panel: 0.5, metal: 0.45, cloth: 0.9, leather: 0.5, brick: 0.88, books: 0.55, rug: 0.95, tapestry: 0.95, paper: 0.85, board: 0.78, straw: 0.7, rock: 0.8, tiles: 0.5, damask: 0.75, carving: 0.8, wicker: 0.7, leaves: 0.55, chart: 0.7, earth: 0.9, runes: 0.8, glass: 0.2, bark: 0.9, coffer: 0.55, jars: 0.2, quilt: 0.85 };

export async function createMaterials(ctx, opts = {}) {
  const gpu = ctx.gpu;
  const tex = await bakeTextures(ctx, opts.texRes || 1024, ctx.background);
  const cfg = new Float32Array([1, 0.45, 0.6, 0.3, 0.6, 1, 1, 0, 1, 1, 1, 0.8, 0.6, 0, 0, 0]);
  const cfgBuf = gpu.createBuffer({ label: 'interiors.cfg', data: cfg, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rooms = new Float32Array(MAX_ROOMS * ROOM_VEC4 * 4);
  const roomBuf = gpu.createBuffer({ label: 'interiors.rooms', size: rooms.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const zones = new Float32Array(MAX_GROUPS);
  const zoneBuf = gpu.createBuffer({ label: 'interiors.zones', size: zones.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const smp = ctx.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 8 });
  const bindings = [{ type: 'uniform', resource: cfgBuf }, { type: 'textureArray', resource: tex.viewA }, { type: 'textureArray', resource: tex.viewB }, { type: 'sampler', resource: smp }, { type: 'storage', resource: roomBuf }, { type: 'storage', resource: zoneBuf }];
  const [shader, glass] = await Promise.all([
    ctx.renderer.createShader({ name: 'interiors_surface', code: CODE, bindings, vertex: VERT, surface: SURF, shade: SHADE }),
    ctx.renderer.createShader({ name: 'interiors_glass', code: CODE, bindings, vertex: VERT, surface: GLASS_SURF, shade: GLASS_SHADE }),
  ]);

  for (const d of Object.values(MATS)) {
    const special = d.modeId >= 5;
    const p2y = d.modeId === 7 ? d.p || 0 : d.grouped || 0;
    ctx.materials.register(d.full, {
      color: d.color, color2: d.color2 || d.color, roughness: d.rough ?? 0.7, metallic: d.metal || 0, bump: d.bump ?? 1, specular: d.spec ?? 0.5,
      emissive: [1, 1, 1], emissiveIntensity: d.emit || 0, opacity: d.opacity ?? 1,
      sheen: d.sheen || 0, translucency: d.trans || 0, interior: true, pattern: 'flat',
      params: [d.layer, 1 / d.size, d.modeId, d.macro || 0],
      params2: [AVG_R[d.tex] ?? d.rough ?? 0.7, special ? p2y : 0, d.floorGlow ?? 0, 0],
      renderClass: d.cls || 'opaque', doubleSided: d.cls === 'transparent', castShadow: !d.cls,
      shader: d.cls ? glass : shader,
    });
  }
  setMatResolver((n) => ctx.materials.id(n));

  let dirty0 = Infinity, dirty1 = 0, zDirty = true;
  if (ctx.services.get('atmosphere')?.roomAt) cfg[13] = 1;
  gpu.write(cfgBuf, cfg);
  const api = {
    shader, glass, tex, cfg, bindings, code: CODE,
    /** Write lighting record for room slot i. */
    setRoom(i, r) {
      if (i >= MAX_ROOMS) return;
      const o = i * ROOM_VEC4 * 4, f = rooms;
      const b = r.bounce || [0.1, 0.06, 0.03], base = r.base || [0.01, 0.01, 0.012], f2 = r.fill || [0, 0, 0], wd = r.winDir || [0, 0];
      f.set([r.center?.[0] ?? 0, r.y ?? 0, r.center?.[1] ?? 0, r.h ?? 5, r.half?.[0] ?? 5, r.half?.[1] ?? 5, Math.cos(r.yaw || 0), Math.sin(r.yaw || 0),
        b[0], b[1], b[2], r.day ?? 0, base[0], base[1], base[2], r.sun ?? 1, wd[0], wd[1], r.group || 0, r.zone || 0,
        r.damp || 0, r.grime ?? 0.5, r.dayFloor || 0, r.haze || 0, f2[0], f2[1], f2[2], r.topFall ?? 0.6, r.min ?? 0, r.gain ?? 1, r.shaft ? 1 : 0, r.engine ?? 1], o);
      dirty0 = Math.min(dirty0, i); dirty1 = Math.max(dirty1, i + 1);
    },
    setLevel(i, min, gain = 1) { const o = i * ROOM_VEC4 * 4 + 28; rooms[o] = min; rooms[o + 1] = gain; dirty0 = Math.min(dirty0, i); dirty1 = Math.max(dirty1, i + 1); },
    setZone(group, zone) { if (group < MAX_GROUPS) { zones[group] = zone; zDirty = true; } },
    setCfg(i, v) { cfg[i] = v; gpu.write(cfgBuf, cfg); },
    flush() {
      if (dirty1 > dirty0) { const s = ROOM_VEC4 * 4; gpu.write(roomBuf, rooms.subarray(dirty0 * s, dirty1 * s), dirty0 * s * 4); dirty0 = Infinity; dirty1 = 0; }
      if (zDirty) { gpu.write(zoneBuf, zones); zDirty = false; }
    },
  };
  api.setRoom(0, { center: [0, 0], y: 0, h: 1000, half: [500, 500], bounce: [0.08, 0.06, 0.04], day: 0.1, topFall: 1 });
  api.flush();
  return api;
}
