// Self-contained lighting for the pocket rooms: one shadowed key light, a grid of point lights,
// gradient ambient, a floor occlusion field and height fog.
import { m4, v3 } from '../../../engine/math.js';
import { SURF_WGSL, BRDF_WGSL } from '../kit/shade.js';

export const MAX_DYN = 6;
const PER_CELL = 12;

// uniform layout (vec4s)
// 0-3 shadow matrix (world -> shadow clip)
// 4 keyDir.xyz, shadow texel   5 keyCol.rgb, shadow bias
// 6 ambTop.rgb, gain           7 ambBot.rgb, time-independent exposure comp
// 8 fogCol.rgb, density        9 fog: base y, falloff, max, scatter
// 10 grid origin.xyz, 0        11 grid inv cell.xyz, 0     12 grid dims
// 13 room min.xyz, ao radius   14 room max.xyz, ao strength
// 15 env window col, refl      16 env lamp col, grad
// 17 misc: height darkening start, range, amount, dyn count
// 18 fill dir, 19 fill col
// 20.. dyn lights (pos r, col)
// then: vol min + density, vol max + max dist, tone (contrast, pivot, saturation, 0)
const NU = 23 + MAX_DYN * 2;

export const ROOM_WGSL = /* wgsl */`
struct EnRoom { sm: mat4x4f, keyDir: vec4f, keyCol: vec4f, ambTop: vec4f, ambBot: vec4f, fog: vec4f, fog2: vec4f, gO: vec4f, gI: vec4f, gD: vec4f,
  bmin: vec4f, bmax: vec4f, envW: vec4f, envL: vec4f, misc: vec4f, fillDir: vec4f, fillCol: vec4f, dyn: array<vec4f, ${MAX_DYN * 2}>, vol0: vec4f, vol1: vec4f, tone: vec4f };
@group(3) @binding(3) var<uniform> enR: EnRoom;
@group(3) @binding(4) var<storage, read> enLD: array<vec4f>;
@group(3) @binding(5) var enShadow: texture_depth_2d;
@group(3) @binding(6) var enOcc: texture_2d<f32>;

fn enShadowAt(p: vec3f, n: vec3f, fc: vec2f) -> f32 {
  if (enR.keyDir.w <= 0.0) { return 1.0; }
  let q = (enR.sm * vec4f(p + n * enR.keyCol.w * 1.5, 1.0)).xyz;
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  if (any(uv < vec2f(0)) || any(uv > vec2f(1)) || q.z > 1.0) { return enR.fillDir.w; }
  let z = q.z - 0.0008;
  let a = 0.6; let r = enR.keyDir.w * 1.3;
  let o = vec2f(cos(a), sin(a)) * r; let o2 = vec2f(-o.y, o.x);
  var s = textureSampleCompareLevel(enShadow, shadowSampler, uv + o, z);
  s += textureSampleCompareLevel(enShadow, shadowSampler, uv - o, z);
  s += textureSampleCompareLevel(enShadow, shadowSampler, uv + o2, z);
  s += textureSampleCompareLevel(enShadow, shadowSampler, uv - o2, z);
  return s * 0.25;
}
fn enShadow1(p: vec3f) -> f32 {
  let q = (enR.sm * vec4f(p, 1.0)).xyz;
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  if (any(uv < vec2f(0)) || any(uv > vec2f(1))) { return 0.0; }
  return textureSampleCompareLevel(enShadow, shadowSampler, uv, q.z - 0.001);
}
fn enFlick(ph: f32, amt: f32) -> f32 {
  let t = world.time.x;
  return 1.0 + amt * (sin(t * 9.0 + ph) * 0.5 + sin(t * 15.7 + ph * 1.7) * 0.3 + sin(t * 4.3 + ph * 2.9) * 0.4);
}
fn enFogT(d: f32, y0: f32, y1: f32) -> f32 {
  let h = max((y0 + y1) * 0.5 - enR.fog2.x, 0.0);
  let k = enR.fog.w * exp(-h * enR.fog2.y);
  return max(exp(-d * k), 1.0 - enR.fog2.z);
}
fn enFog(c: vec3f, p: vec3f) -> vec3f {
  let v = p - view.camPos.xyz; let d = length(v);
  let T = enFogT(d, view.camPos.y, p.y);
  let sc = pow(saturate1(dot(v / max(d, 1e-3), enR.keyDir.xyz)), 6.0) * enR.fog2.w;
  return c * T + (enR.fog.rgb + enR.keyCol.rgb * sc * 0.05) * (1.0 - T);
}
// in-scattering of the key light along the view ray
fn enVolume(p: vec3f, fc: vec2f) -> vec3f {
  if (enR.vol0.w <= 0.0) { return vec3f(0); }
  let o = view.camPos.xyz; var d = p - o; let L = length(d); d /= max(L, 1e-4);
  let inv = 1.0 / select(d, vec3f(1e-5), abs(d) < vec3f(1e-5));
  let ta = (enR.vol0.xyz - o) * inv; let tb = (enR.vol1.xyz - o) * inv;
  let t0 = max(max(max(min(ta.x, tb.x), min(ta.y, tb.y)), min(ta.z, tb.z)), 0.0);
  let t1 = min(min(min(max(ta.x, tb.x), max(ta.y, tb.y)), max(ta.z, tb.z)), min(L, enR.vol1.w));
  if (t1 <= t0) { return vec3f(0); }
  let n = select(8, 12, t1 - t0 > 20.0); let st = (t1 - t0) / f32(n);
  let j = ign(fc + vec2f(fract(world.time.x * 7.13) * 61.0, 0.0));
  var acc = 0.0;
  for (var i = 0; i < n; i++) {
    let q = o + d * (t0 + (f32(i) + j) * st);
    let s = enShadow1(q);
    if (s > 0.0) { acc += s * (0.55 + 0.9 * tnoise3(q * 0.021 + vec3f(world.time.x * 0.004, 0.0, 0.0)).r); }
  }
  let mu = dot(d, enR.keyDir.xyz); let g = 0.55;
  let ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5);
  return enR.keyCol.rgb * acc * st * enR.vol0.w * (0.35 + 0.25 * ph);
}
fn enTone(c0: vec3f) -> vec3f {
  var c = c0;
  let l = max(luminance(c), 1e-6);
  if (enR.tone.x != 1.0) { c *= pow(clamp(l / enR.tone.y, 0.02, 30.0), enR.tone.x - 1.0); }
  c = max(mix(vec3f(luminance(c)), c, enR.tone.z), vec3f(0));
  return c * enR.ambTop.w;
}
fn enCell(p: vec3f) -> u32 {
  let c = clamp(vec3i(floor((p - enR.gO.xyz) * enR.gI.xyz)), vec3i(0), vec3i(enR.gD.xyz) - 1);
  let d = vec3i(enR.gD.xyz);
  return u32(enR.gO.w) + u32((c.z * d.y + c.y) * d.x + c.x) * ${PER_CELL / 4}u;
}
fn enPL(b: EnB, p: vec3f, lp: vec4f, lc: vec3f, wrapd: f32) -> vec3f {
  let d = lp.xyz - p; let d2 = dot(d, d); let r2 = lp.w * lp.w;
  if (d2 >= r2) { return vec3f(0); }
  let x = d2 / r2; let w = 1.0 - x * x;
  let att = w * w / (d2 + 0.6);
  let L = d * inverseSqrt(max(d2, 1e-4));
  var o = enLight(b, L, lc * att);
  if (wrapd > 0.0) { o += b.d * lc * att * wrapd * saturate1(0.5 - dot(b.N, L) * 0.5) / PI; }
  return o;
}
fn enAmbient(p: vec3f, n: vec3f) -> vec3f {
  var a = mix(enR.ambBot.rgb, enR.ambTop.rgb, n.y * 0.5 + 0.5);
  let hk = saturate1((p.y - enR.bmin.y - enR.misc.x) / max(enR.misc.y, 0.01));
  a *= 1.0 - hk * enR.misc.z;
  return a;
}
fn enRoomAO(p: vec3f, n: vec3f) -> f32 {
  let r = enR.bmin.w;
  let q = p + n * r * 0.5;
  let lo = q - enR.bmin.xyz; let hi = enR.bmax.xyz - q;
  let e = min(lo, hi);
  // darkening where two room boundaries meet
  let f = saturate(e / r);
  let s = f.x + f.y + f.z;
  var ao = mix(1.0, saturate1(0.35 + 0.33 * s), enR.bmax.w);
  let uv = (p.xz - enR.bmin.xz) / (enR.bmax.xz - enR.bmin.xz);
  let oc = textureSampleLevel(enOcc, linearClamp, uv, 0.0);
  let h = p.y - enR.bmin.y;
  let near = (1.0 - smoothstep(0.0, 0.35 + oc.g * 2.5, h)) * mix(0.45, 1.0, saturate1(n.y));
  ao *= 1.0 - oc.r * near * 0.7;
  return ao;
}

fn enShadeRoom(si: SurfaceInput, s: Surface) -> vec3f {
  let b = enMake(s, si.V);
  let p = si.worldPos;
  var ao = s.ao * enRoomAO(p, si.normal);
  if (view.info.x == 0u && world.render.x > 0.0) { ao *= mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, 0.8); }
  var c = vec3f(0);
  // key
  if (enR.keyCol.r + enR.keyCol.g + enR.keyCol.b > 0.0) {
    let nl = dot(si.normal, enR.keyDir.xyz);
    if (nl > -0.1 || b.tr > 0.0) { let sh = enShadowAt(p, si.normal, si.fragCoord); if (sh > 0.0) { c += enLight(b, enR.keyDir.xyz, enR.keyCol.rgb * sh); } }
  }
  c += enLight(b, enR.fillDir.xyz, enR.fillCol.rgb) * ao;
  // point lights
  let base = enCell(p);
  var loc = vec3f(0);
  let micro = mix(1.0, ao, 0.6);
  for (var k = 0u; k < ${PER_CELL / 4}u; k++) {
    let ids = enLD[base + k];
    if (ids.x < 0.0) { break; }
    for (var j = 0u; j < 4u; j++) {
      let id = ids[j]; if (id < 0.0) { break; }
      let li = u32(id) * 3u;
      let lp = enLD[li];
      let d = lp.xyz - p; let d2 = dot(d, d);
      if (d2 >= lp.w * lp.w) { continue; }
      let lc = enLD[li + 1u]; let lx = enLD[li + 2u];
      var col = lc.rgb;
      if (lc.w > 0.0) { col *= enFlick(f32(li) * 0.731, lc.w); }
      if (lx.w > -1.5) { col *= smoothstep(lx.w, lx.w + 0.25, dot(normalize(p - lp.xyz), lx.xyz)); }
      loc += col * saturate1(1.0 - d2 / (lp.w * lp.w)) / (d2 + 2.0);
      c += enPL(b, p, lp, col, 0.12) * micro;
    }
  }
  let nd = u32(enR.misc.w);
  for (var i = 0u; i < nd; i++) { c += enPL(b, p, enR.dyn[i * 2u], enR.dyn[i * 2u + 1u].rgb, 0.1); }
  // engine lights (spells cast inside the room)
  if (world.counts.x > 0u && view.camPos.z < -5000.0) {
    let ci = clusterIndex(si.fragCoord, dot(p - view.camPos.xyz, view.camFwd.xyz));
    let n = min(clusterCount(ci), 8u);
    for (var i = 0u; i < n; i++) { let l = clusterLight(ci, i); let at = lightAttenuation(l, p); if (at > 0.0) { c += enLight(b, normalize(l.posRadius.xyz - p), l.color.rgb * at); } }
  }
  let amb = enAmbient(p, s.normal);
  c += b.d * amb * ao;
  if (b.sheen > 0.0) { c += b.d * b.sheen * pow(1.0 - b.nv, 3.0) * amb * ao; }
  let R = reflect(-si.V, s.normal);
  let l1 = loc / PI; let la = amb + l1 / (1.0 + luminance(l1) * 2.0) * 0.5;
  var env: vec3f;
  if (s.roughness > 0.7 && s.metallic < 0.1) { env = mix(la * 0.25, la * 1.2 + enR.ambTop.rgb * 0.5, smoothstep(-0.6, 0.9, R.y)) + enR.envW.rgb * (0.4 + 2.0 * luminance(la)) * 0.1; }
  else { env = enFakeEnv(R, s.roughness, la * 1.2 + enR.ambTop.rgb * 0.5, la * 0.25, enR.envW.rgb * (0.4 + 2.0 * luminance(la)), enR.envL.rgb * (0.3 + luminance(la) * 3.0)); }
  let so = saturate1(ao * 1.2 - 0.1 + (1.0 - s.roughness) * 0.2);
  c += env * enEnvB(b.f0, s.roughness, b.nv) * so * enR.envW.w;
  return c + s.emissive;
}
`;

const POCKET_SURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  enSurface(si, s);
  let mode = i32(si.mat.params.z + 0.5);
  if (mode == 4 && si.mat.params2.w > 0.0) { (*s).emissive *= enFlick(dot(floor(si.worldPos * 0.7), vec3f(1.3, 2.1, 0.7)), si.mat.params2.w); }
  if (mode == 4 || mode == 6) { (*s).emissive *= (1.0 - si.extra.w) * (1.0 - si.instParams.x) * (1.0 + si.instParams.y); }
}`;
const POCKET_SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  var c: vec3f;
  if (i32(si.mat.params.z + 0.5) == 4) { c = s.emissive; } else { c = enShadeRoom(si, s); }
  return vec4f(enTone(enFog(c, si.worldPos) + enVolume(si.worldPos, si.fragCoord)), 1.0);
}`;

// Effects: flames, glows, shafts, dust. uv in -1..1 or 0..1; user.x = kind, user.y = seed.
const FX_CODE = BRDF_WGSL + ROOM_WGSL + /* wgsl */`
fn enFxN(p: vec2f) -> f32 { return tnoise(p).r; }
`;
const FX_VERT = `fn customVertex(v: ptr<function, VertexData>) {
  let kind = i32((*v).user.x + 0.5); let sd = (*v).user.y;
  let t = world.time.x;
  if (kind == 0 || kind == 1 || kind == 4) {
    // billboard around the centre stored in localNormal (offset encoded): localPos = centre, extra-free; size in tangent-less form via normal.xy
    let c = (*v).worldPos; let size = (*v).localNormal.xy; let q = (*v).uv;
    var right = view.camRight.xyz; var up = view.camUp.xyz;
    if (kind == 0) { let tc = normalize(view.camPos.xyz - c); right = normalize(cross(vec3f(0, 1, 0), tc) + vec3f(1e-5, 0, 0)); up = vec3f(0, 1, 0); }
    var w = c;
    if (kind == 4) {
      let R = (*v).localNormal.z;
      w += vec3f(sin(t * 0.13 + sd * 40.0), sin(t * 0.09 + sd * 17.0), cos(t * 0.11 + sd * 29.0)) * R;
      w += vec3f(sin(t * 0.7 + sd * 90.0), cos(t * 0.6 + sd * 50.0), sin(t * 0.5 + sd * 70.0)) * 0.05;
    }
    let sc = length((*v).model[0].xyz);
    (*v).worldPos = w + (right * q.x * size.x + up * q.y * size.y) * sc;
    (*v).localPos = w;
    (*v).worldNormal = vec3f(0, 1, 0);
  }
}`;
const FX_SURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}`;
const FX_SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let kind = i32(si.user.x + 0.5); let sd = si.user.y; let t = world.time.x;
  let q = si.uv; var c = vec3f(0);
  let I = si.color.rgb * (si.extra.x * si.extra.x * 32.0) * si.extra.z * (1.0 - si.instParams.x);
  let sceneD = linearDepth(sceneDepthAt(si.fragCoord));
  let myD = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  let gap = max(sceneD - myD, 0.0);
  switch (kind) {
    case 0: { // flame, q.y -1..1 bottom..top
      let y = q.y * 0.5 + 0.5;
      let big = si.extra.y;
      if (big > 0.5) {
        let w1 = tnoise(vec2f(q.x * 0.18 + sd * 3.1, y * 0.22 - t * 0.32)).rg - 0.5;
        let n = tnoise(vec2f(q.x * 0.30 + sd * 7.0 + w1.x * 0.25, y * 0.30 - t * 0.55 + w1.y * 0.2)).r;
        let n2 = tnoise(vec2f(q.x * 0.7 - sd * 5.0, y * 0.6 - t * 0.9)).g;
        let x = q.x + w1.x * 1.1 * y;
        let body = saturate1(1.0 - x * x * (1.0 + y * 1.6));
        let f = saturate1((body * (1.15 - y * 1.25) + (n - 0.5) * 1.5 * (0.35 + y) + (n2 - 0.5) * 0.5) * 1.5 - 0.12) * smoothstep(0.0, 0.2, y) * (1.0 - smoothstep(0.75, 1.0, abs(q.x)));
        let ramp = mix(vec3f(0.75, 0.10, 0.01), vec3f(1.0, 0.40, 0.07), smoothstep(0.05, 0.5, f));
        c = mix(ramp, vec3f(1.0, 0.72, 0.36), smoothstep(0.5, 1.0, f)) * f * f * luminance(I) * 1.3;
        c *= smoothstep(0.0, 0.25, gap);
      } else {
        let x = q.x + sin(t * 7.0 + sd * 20.0) * 0.10 * y + sin(t * 13.0 + sd * 9.0) * 0.04 * y;
        let w = 0.62 * sin(PI * pow(saturate1(y), 0.62));
        let f = saturate1(1.0 - abs(x) / max(w, 1e-3));
        let core = smoothstep(0.3, 1.0, f) * (1.0 - y * 0.8);
        c = I * (smoothstep(0.0, 0.7, f) * vec3f(1.0, 0.6, 0.3) + core * vec3f(1.0, 0.95, 0.8));
      }
    }
    case 1: { // glow halo
      let r = length(q);
      let g = exp(-r * r * 5.0) * (1.0 - smoothstep(0.6, 1.0, r));
      c = I * g * g * 1.5 * enFlick(sd * 50.0, 0.08) * smoothstep(0.0, 0.6, gap + 0.25);
    }
    case 2: { // light shaft sheet: q.x across -1..1, q.y along 0..1
      let across = 1.0 - smoothstep(0.2, 1.0, abs(q.x));
      let along = smoothstep(0.0, 0.12, q.y) * (1.0 - smoothstep(0.45, 1.0, q.y));
      let n = enFxN(vec2f(q.x * 0.8 + sd, q.y * 0.15 + t * 0.01)) * 0.7 + enFxN(vec2f(q.x * 2.5 + sd * 2.0, t * 0.02)) * 0.5;
      let facing = abs(dot(si.normal, si.V));
      c = I * across * along * (0.35 + n) * smoothstep(0.0, 0.5, facing) * smoothstep(0.0, 2.5, gap) * smoothstep(0.5, 4.0, si.dist);
    }
    case 3: { // flat glow card / pool
      let r = length(q); let g = saturate1(1.0 - r);
      c = I * g * g;
    }
    case 4: { // mote
      let r = length(q); let g = saturate1(1.0 - r);
      var lit = 1.0;
      if (si.extra.y > 0.5) { lit = enShadow1(si.localPos) * 1.0; } else { lit = 0.5 + 0.5 * sin(t * (0.8 + fract(sd * 7.0)) + sd * 100.0); }
      c = I * g * g * lit * smoothstep(0.3, 1.5, si.dist);
    }
    case 5: { // magic circle on a surface, q -1..1
      let r = length(q); let a = atan2(q.y, q.x);
      var m = smoothstep(0.02, 0.0, abs(r - 0.95)) + smoothstep(0.012, 0.0, abs(r - 0.86)) + smoothstep(0.015, 0.0, abs(r - 0.55));
      let seg = (a + t * 0.1 * (sd - 0.5) * 4.0) / TAU * 36.0;
      let gl = step(0.45, hash12(vec2f(floor(seg * 3.0), floor((r - 0.86) * 40.0) + floor(sd * 10.0)))) * step(0.885, r) * step(r, 0.93) * step(0.15, fract(seg));
      let k = 3.0; var star = 0.0;
      for (var i = 0; i < 2; i++) {
        let aa = a + f32(i) * PI / 3.0 + t * 0.04;
        let sec = TAU / k; let la = (fract(aa / sec) - 0.5) * sec;
        star += smoothstep(0.012, 0.0, abs(r * cos(la) - 0.275)) * step(r, 0.56);
      }
      let pet = abs(fract((a - t * 0.03) / TAU * 12.0) - 0.5);
      star += smoothstep(0.012, 0.0, abs(r - 0.70 - 0.08 * cos(pet * TAU))) ;
      star += smoothstep(0.01, 0.0, abs(r - 0.2));
      let pulse = 0.75 + 0.25 * sin(t * 1.5 - r * 6.0 + sd * 9.0);
      c = I * (m + gl * 0.6 + star * 0.7 + exp(-r * r * 3.0) * 0.08) * pulse * step(r, 1.0);
    }
    case 7: { c = I * (1.0 - abs(q.x)) * smoothstep(0.0, 0.15, q.y) * (1.0 - smoothstep(0.85, 1.0, q.y)); }
    default: { // rising sparkle column / generic shimmer sheet
      let n = enFxN(vec2f(q.x * 1.5 + sd, q.y * 0.6 - t * 0.25));
      let e = (1.0 - abs(q.x)) * sin(saturate1(q.y) * PI);
      c = I * smoothstep(0.45, 0.8, n) * e * smoothstep(0.0, 1.0, gap);
    }
  }
  let T = enFogT(si.dist, view.camPos.y, si.worldPos.y);
  return vec4f(c * mix(1.0, T, 0.7) * enR.ambTop.w, 0.0);
}`;

const DEPTH_WGSL = `
@group(0) @binding(0) var<uniform> M: mat4x4f;
@group(0) @binding(1) var<storage, read> X: array<mat4x4f>;
@vertex fn vs(@location(0) p: vec3f, @builtin(instance_index) i: u32) -> @builtin(position) vec4f { return M * X[i] * vec4f(p, 1.0); }`;

export async function createPocketLighting(ctx, kit) {
  const gpu = ctx.gpu;
  const dummyU = gpu.createBuffer({ size: NU * 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const dummyS = gpu.createBuffer({ data: new Float32Array(64).fill(-1), usage: GPUBufferUsage.STORAGE });
  const D = ctx.renderer.dummy;
  const tail = (u, s, sh, oc) => [{ type: 'uniform', resource: u }, { type: 'storage', resource: s }, { type: 'depth', resource: sh }, { type: 'texture', resource: oc }];
  const bindings = [...kit.bindings, ...tail(dummyU, dummyS, D.depth, D.clear)];
  const [shader, fx] = await Promise.all([
    ctx.renderer.createShader({ name: 'ench_pocket', bindings, code: SURF_WGSL + BRDF_WGSL + ROOM_WGSL, vertex: kit.vertex, surface: POCKET_SURF, shade: POCKET_SHADE }),
    ctx.renderer.createShader({ name: 'ench_pocketfx', bindings, code: FX_CODE, vertex: FX_VERT, surface: FX_SURF, shade: FX_SHADE }),
  ]);
  kit.defs.flame = ['plaster', 1, 4, [0, 0, 0], 0.5, { em: [1, 1, 1], ei: 5, aux: 0.18 }];
  kit.defs.ember = ['rubble', 1, 4, [0, 0, 0], 0.5, { em: [1, 1, 1], ei: 2.5, aux: 0.3 }];
  kit.register('p', shader, kit.ids.p);
  // flag light-passing materials so they land in their own submesh (batches never cast engine shadows)
  for (const n of ['glazing', 'glazingBig', 'glow', 'glowSoft', 'glowHot', 'flame', 'ember']) {
    kit.ids.p[n] = ctx.materials.register(`ench_p_${n}_ns`, { base: `ench_p_${n}`, castShadow: true });
  }
  kit.ids.p.fx = ctx.materials.register('ench_p_fx', { shader: fx, renderClass: 'additive', doubleSided: true, castShadow: false, unlit: true });
  // two-sided variants for cloth and thin things
  for (const n of ['cloth', 'velvet', 'damask', 'paper', 'burlap', 'iron', 'brass', 'gold', 'rug', 'leather', 'steel', 'bronze', 'wood']) kit.ids.p[n + '2'] = ctx.materials.register(`ench_p_${n}2`, { base: `ench_p_${n}`, doubleSided: true });

  const { module } = gpu.shader(DEPTH_WGSL, 'ench_depth');
  const depthPipe = await gpu.renderPipeline({ label: 'ench_depth', layout: 'auto', vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 64, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less', depthBias: 2, depthBiasSlopeScale: 2 } });

  const sys = { shader, fx, bindings, kit };

  /** o: lighting description in world space. */
  sys.createRig = (o) => {
    const U = new Float32Array(NU * 4);
    const set = (i, a, w = 0) => { U[i * 4] = a[0]; U[i * 4 + 1] = a[1]; U[i * 4 + 2] = a[2]; U[i * 4 + 3] = w; };
    const ubuf = gpu.createBuffer({ size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label: 'ench.rig' });
    const min = o.min, max = o.max, size = v3.sub(max, min);

    // ---- light grid
    const lights = o.lights || [];
    const cell = o.cell || Math.max(2, Math.max(size[0], size[2]) / 40);
    const dims = size.map((s) => Math.max(1, Math.min(48, Math.ceil(s / cell))));
    const cs = size.map((s, i) => s / dims[i]);
    const nc = dims[0] * dims[1] * dims[2];
    const L = new Float32Array((lights.length * 3 + nc * (PER_CELL / 4)) * 4);
    lights.forEach((l, i) => {
      const k = l.i ?? 10, c = l.c || [1, 0.6, 0.3];
      L.set([l.p[0], l.p[1], l.p[2], l.r || 10, c[0] * k, c[1] * k, c[2] * k, l.flicker || 0], i * 12);
      if (l.dir) { const d = v3.norm(l.dir); L.set([d[0], d[1], d[2], Math.cos(((l.angle || 50) * Math.PI) / 180)], i * 12 + 8); } else L.set([0, 0, 0, -2], i * 12 + 8);
    });
    const g0 = lights.length * 3;
    L.fill(-1, g0 * 4);
    const cand = [];
    for (let z = 0; z < dims[2]; z++) for (let y = 0; y < dims[1]; y++) for (let x = 0; x < dims[0]; x++) {
      const lo = [min[0] + x * cs[0], min[1] + y * cs[1], min[2] + z * cs[2]];
      cand.length = 0;
      for (let i = 0; i < lights.length; i++) {
        const l = lights[i], r = l.r || 10; let d2 = 0, c2 = 0;
        for (let a = 0; a < 3; a++) { const v = l.p[a], q = Math.max(lo[a], Math.min(lo[a] + cs[a], v)); d2 += (v - q) ** 2; c2 += (v - lo[a] - cs[a] / 2) ** 2; }
        if (d2 < r * r) cand.push([(l.i ?? 10) * (1 - d2 / (r * r)) / (c2 + 4), i]);
      }
      cand.sort((a, b) => b[0] - a[0]);
      const base = (g0 + ((z * dims[1] + y) * dims[0] + x) * (PER_CELL / 4)) * 4;
      for (let k = 0; k < Math.min(PER_CELL, cand.length); k++) L[base + k] = cand[k][1];
    }
    const sbuf = gpu.createBuffer({ data: L, usage: GPUBufferUsage.STORAGE, label: 'ench.lights' });

    // ---- shadow map
    let shadowView = D.depth, shadowTex = null;
    const key = o.key;
    if (key) {
      const dir = v3.norm(key.dir), S = key.size || 2048;
      const ctr = v3.lerp(min, max, 0.5), rad = v3.len(size) / 2;
      const V = m4.lookAt(v3.mad(ctr, dir, rad), ctr, Math.abs(dir[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0]);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (let i = 0; i < 8; i++) { const p = m4.transformPoint(V, [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const P = m4.ortho(x0, x1, y0, y1, -rad * 0.5 + (key.near || 0), rad * 2.2);
      // ortho() maps -n..-f; shift so that geometry above the box still casts
      const SM = m4.multiply(P, V);
      U.set(SM, 0);
      shadowTex = gpu.createTexture({ label: 'ench.shadow', size: [S, S], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
      shadowView = shadowTex.createView();
      set(4, dir, 1 / S); set(5, key.col, Math.max(x1 - x0, y1 - y0) / S);
    } else { set(4, [0, 1, 0], 0); set(5, [0, 0, 0], 0); }

    // ---- occlusion field
    const occ = o.occ;
    let occView = D.clear;
    if (occ) {
      const t = gpu.createTexture({ size: [occ.w, occ.h], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
      gpu.device.queue.writeTexture({ texture: t }, occ.data, { bytesPerRow: occ.w * 4 }, [occ.w, occ.h]);
      occView = t.createView();
    }
    const rig = { U, o, gain: o.gain ?? 1, dyn: [] };
    const fill = () => {
      set(6, o.ambTop || [0.05, 0.05, 0.05], rig.gain * (rig.comp ?? 1)); set(7, o.ambBot || [0.03, 0.025, 0.02], 0);
      const f = o.fog || {};
      set(8, f.col || [0, 0, 0], f.density || 0); U.set([f.base ?? min[1], f.falloff || 0, f.max ?? 0.9, f.scatter || 0], 36);
      set(10, min, g0); set(11, cs.map((c) => 1 / c)); set(12, dims);
      set(13, min, o.aoRadius ?? 3); set(14, max, o.aoStrength ?? 0.6);
      set(15, o.envWin || [0.3, 0.3, 0.35], o.refl ?? 1); set(16, o.envLamp || [1.0, 0.6, 0.3], 0);
      const hd = o.heightFade || [0, 1, 0];
      U.set([hd[0], hd[1], hd[2], Math.min(MAX_DYN, rig.dyn.length)], 68);
      set(18, v3.norm(o.fill?.dir || [0.3, 0.8, 0.5]), key?.outside ?? 1); set(19, o.fill?.col || [0, 0, 0]);
      if (key) set(5, key.col, U[23]);
      for (let i = 0; i < Math.min(MAX_DYN, rig.dyn.length); i++) { const l = rig.dyn[i]; set(20 + i * 2, l.p, l.r); set(21 + i * 2, v3.scale(l.c, l.i)); }
      const vb = 20 + MAX_DYN * 2, V = o.vol;
      if (V && key) { set(vb, V.min || min, V.density); set(vb + 1, V.max || max, V.dist || 80); } else set(vb, [0, 0, 0], 0);
      U.set([o.contrast ?? 1.12, o.pivot ?? 0.04, o.saturation ?? 1.0, 0], (vb + 2) * 4);
      gpu.write(ubuf, U);
    };
    rig.update = fill; fill();
    const res = [...kit.bindings.map((b) => b.resource), ubuf, sbuf, shadowView, occView];
    rig.bindGroup = shader.makeBindGroup ? shader.makeBindGroup(res) : null;
    rig.res = res;
    /** casters: [{mesh, matrices:[mat4]}] */
    rig.bake = (casters) => {
      if (!shadowTex || !depthPipe) return;
      let n = 0; for (const c of casters) n += c.matrices.length;
      if (!n) return;
      const X = new Float32Array(n * 16); let k = 0;
      for (const c of casters) { c.first = k; for (const m of c.matrices) X.set(m, 16 * k++); }
      const xb = gpu.createBuffer({ data: X, usage: GPUBufferUsage.STORAGE });
      const mb = gpu.createBuffer({ data: U.slice(0, 16), usage: GPUBufferUsage.UNIFORM });
      const enc = gpu.device.createCommandEncoder();
      const p = enc.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: shadowView, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' } });
      p.setPipeline(depthPipe); p.setBindGroup(0, gpu.bindGroup(depthPipe, [mb, xb]));
      for (const c of casters) {
        p.setVertexBuffer(0, c.mesh.vbuf); p.setIndexBuffer(c.mesh.ibuf, 'uint32');
        for (const sm of c.mesh.submeshes) if (sm.renderClass === 'opaque' && !sm.castShadow) p.drawIndexed(sm.count, c.matrices.length, sm.first, 0, c.first);
      }
      p.end(); gpu.device.queue.submit([enc.finish()]);
      xb.destroy(); mb.destroy();
    };
    return rig;
  };
  return sys;
}
