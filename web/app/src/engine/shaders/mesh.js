// Mesh pipeline template. Custom shaders plug into customVertex / customSurface / customShade / customAlpha.

export const SCENE_BINDINGS_WGSL = /* wgsl */`
@group(1) @binding(0) var<storage, read> instances: array<Instance>;
@group(1) @binding(1) var<storage, read> bones: array<vec4f>; // 3 vec4 rows per bone

@group(2) @binding(0) var sceneColorTex: texture_2d<f32>; // opaque scene copy (water/transparent/refractive passes only)
@group(2) @binding(1) var sceneDepthTex: texture_depth_2d; // opaque depth (same passes)
@group(2) @binding(2) var viewTex: texture_2d<f32>;        // secondary view bound to this batch (portal / reflection)
@group(2) @binding(3) var sceneNormalTex: texture_2d<f32>;
struct ViewTexInfo { viewProj: mat4x4f, params: vec4f }; // params.x = 1 if a secondary view is bound and valid
@group(2) @binding(4) var<uniform> viewTexInfo: ViewTexInfo;

fn hasViewTex() -> bool { return viewTexInfo.params.x > 0.5; }
// For createReflectionView() the exact lookup is vec2f(1.0 - screenUV.x, screenUV.y).
fn reflectionUV(fragCoord: vec2f) -> vec2f { let uv = fragCoord * view.viewport.zw; return vec2f(1.0 - uv.x, uv.y); }
// Project a world position into the bound secondary view.
fn viewTexUV(worldPos: vec3f) -> vec2f {
  let c = viewTexInfo.viewProj * vec4f(worldPos, 1.0);
  let n = c.xy / max(c.w, 1e-5);
  return vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5);
}

fn sceneDepthAt(fragCoord: vec2f) -> f32 {
  let dim = vec2i(textureDimensions(sceneDepthTex));
  return textureLoad(sceneDepthTex, clamp(vec2i(fragCoord), vec2i(0), dim - 1), 0);
}
fn sceneColorAt(uv: vec2f) -> vec3f { return textureSampleLevel(sceneColorTex, linearClamp, uv, 0.0).rgb; }
fn viewTexAt(uv: vec2f) -> vec4f { return textureSampleLevel(viewTex, linearClamp, uv, 0.0); }
`;

export const VERTEX_WGSL = /* wgsl */`
struct VSIn {
  @location(0) pos: vec3f,
  @location(1) ids: u32,
  @location(2) normal: vec3f,
  @location(3) extra: vec4f,
  @location(4) uv: vec2f,
  @location(5) color: vec4f,
  @location(6) tangent: vec4f,
  @location(7) boneIds: vec4u,
  @location(8) weights: vec4f,
  @location(9) user: vec2f,
  @location(10) inst: u32,
};

struct VertexData {
  localPos: vec3f,
  localNormal: vec3f,
  worldPos: vec3f,
  worldNormal: vec3f,
  worldTangent: vec3f,
  uv: vec2f,
  color: vec4f,
  extra: vec4f,
  user: vec2f,
  instParams: vec4f,
  origin: vec3f,
  instIndex: u32,
  vertexIndex: u32,
  model: mat4x4f,
};

struct VSOut {
  @builtin(position) @invariant clip: vec4f,
  @location(0) worldPos: vec3f,
  @location(1) normal: vec3f,
  @location(2) uv: vec2f,
  @location(3) color: vec4f,
  @location(4) extra: vec4f,
  @location(5) tangent: vec4f,
  @location(6) localPos: vec3f,
  @location(7) user: vec2f,
  @location(8) @interpolate(flat) ids: vec4u, // mat, group, inst, lod
};

fn instMatrix(i: Instance) -> mat4x4f {
  return mat4x4f(vec4f(i.m0.x, i.m1.x, i.m2.x, 0), vec4f(i.m0.y, i.m1.y, i.m2.y, 0), vec4f(i.m0.z, i.m1.z, i.m2.z, 0), vec4f(i.m0.w, i.m1.w, i.m2.w, 1));
}
fn boneMatrix(i: u32) -> mat4x4f {
  let b = min(i * 3u, arrayLength(&bones) - 3u);
  let r0 = bones[b]; let r1 = bones[b + 1u]; let r2 = bones[b + 2u];
  return mat4x4f(vec4f(r0.x, r1.x, r2.x, 0), vec4f(r0.y, r1.y, r2.y, 0), vec4f(r0.z, r1.z, r2.z, 0), vec4f(r0.w, r1.w, r2.w, 1));
}
`;

export const DEFAULT_HOOKS = {
  vertex: `fn customVertex(v: ptr<function, VertexData>) { (*v).worldPos = defaultVertexAnim((*v).worldPos, (*v).origin, (*v).extra.y, (*v).user); }`,
  surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { evalMaterial(si, s); }`,
  shade: `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return defaultShade(si, s); }`,
  // Optional cheap alpha for shadow + prepass of cutout materials:
  // fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32
  alpha: null,
};

export const alphaTestWGSL = (hasCustomAlpha) => hasCustomAlpha
  ? `fn cutoutAlpha(i: VSOut) -> f32 { return customAlpha(i.uv, i.color, i.worldPos, i.ids.x, i.user); }`
  : `fn cutoutAlpha(i: VSOut) -> f32 {
  let m = materials[i.ids.x];
  if (ALPHA_FROM_SURFACE || m.ids.z != 0u) { let si = makeInput(i, true); var s = defaultSurface(si); customSurface(si, &s); return s.alpha; }
  return m.baseColor.a * i.color.a;
}`;

export const MESH_MAIN_WGSL = /* wgsl */`
override PASS_KIND: u32 = 0u; // 0 opaque, 1 cutout, 2 transparent, 3 additive, 4 water/refractive, 5 portal, 6 skywindow

fn buildVertex(v: VSIn, vi: u32) -> VSOut {
  let idx = v.inst & 0x0fffffffu;
  let inst = instances[idx];
  var lp = v.pos; var ln = v.normal; var lt = v.tangent.xyz;
  let wsum = dot(v.weights, vec4f(1.0));
  if (wsum > 0.001) {
    let b = inst.ids.w;
    var sk = boneMatrix(b + v.boneIds.x) * v.weights.x;
    if (v.weights.y > 0.0) { sk += boneMatrix(b + v.boneIds.y) * v.weights.y; }
    if (v.weights.z > 0.0) { sk += boneMatrix(b + v.boneIds.z) * v.weights.z; }
    if (v.weights.w > 0.0) { sk += boneMatrix(b + v.boneIds.w) * v.weights.w; }
    sk = sk * (1.0 / wsum);
    lp = (sk * vec4f(lp, 1.0)).xyz;
    ln = (sk * vec4f(ln, 0.0)).xyz;
    lt = (sk * vec4f(lt, 0.0)).xyz;
  }
  let M = instMatrix(inst);
  let R = mat3x3f(M[0].xyz, M[1].xyz, M[2].xyz);
  // inverse-transpose for scale-correct normals
  let sc2 = vec3f(dot(R[0], R[0]), dot(R[1], R[1]), dot(R[2], R[2]));
  var d: VertexData;
  d.localPos = lp; d.localNormal = ln;
  d.worldPos = (M * vec4f(lp, 1.0)).xyz;
  d.worldNormal = normalize(R * (ln / max(sc2, vec3f(1e-12))));
  d.worldTangent = R * lt;
  d.uv = v.uv; d.color = v.color * inst.color; d.extra = v.extra; d.user = v.user;
  d.instParams = inst.params; d.origin = M[3].xyz; d.instIndex = idx; d.vertexIndex = vi; d.model = M;
  customVertex(&d);
  var o: VSOut;
  o.clip = view.viewProj * vec4f(d.worldPos, 1.0);
  o.worldPos = d.worldPos; o.normal = d.worldNormal; o.uv = d.uv; o.color = d.color; o.extra = d.extra;
  o.tangent = vec4f(d.worldTangent, v.tangent.w); o.localPos = d.localPos; o.user = d.user;
  var matId = v.ids & 0xffffu;
  if (inst.ids.y != 0xffffffffu) { matId = inst.ids.y; }
  var grp = v.ids >> 16u;
  if (inst.ids.z != 0u) { grp = inst.ids.z; }
  o.ids = vec4u(matId, grp, idx, v.inst >> 28u);
  return o;
}

@vertex fn vsMain(v: VSIn, @builtin(vertex_index) vi: u32) -> VSOut { return buildVertex(v, vi); }

fn clipped(p: vec3f) -> bool { return dot(view.clipPlane.xyz, p) + view.clipPlane.w < 0.0; }

// local-light shadow maps: geometry inside the fixture around the light (view.params.z) does not occlude
@fragment fn fsShadowLocal(i: VSOut) {
  let d = i.worldPos - view.camPos.xyz;
  if (dot(d, d) < view.params.z * view.params.z) { discard; }
  if (PASS_KIND == 1u && cutoutAlpha(i) < materials[i.ids.x].shade.z) { discard; }
}

@fragment fn fsShadowClip(i: VSOut) {
  if (cutoutAlpha(i) < materials[i.ids.x].shade.z) { discard; }
}

@fragment fn fsPrepass(i: VSOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if ((view.info.z & 1u) != 0u && clipped(i.worldPos)) { discard; }
  let m = materials[i.ids.x];
  if (PASS_KIND == 1u && cutoutAlpha(i) < m.shade.z) { discard; }
  gMeshPass = PASS_KIND; gMeshCustom = ALPHA_FROM_SURFACE;
  var n = normalize(i.normal); if (!ff) { n = -n; }
  // w: roughness in 0..1; -1 marks enchanted-ceiling (sky) pixels
  return vec4f(n, select(max(prepassSurface(i.worldPos, n, m), 0.0), -1.0, PASS_KIND == 6u));
}

fn makeInput(i: VSOut, ff: bool) -> SurfaceInput {
  var si: SurfaceInput;
  let inst = instances[i.ids.z];
  si.worldPos = i.worldPos; si.localPos = i.localPos;
  var n = normalize(i.normal); if (!ff) { n = -n; }
  si.normal = n;
  var t = i.tangent.xyz - n * dot(n, i.tangent.xyz);
  if (dot(t, t) < 1e-8) { t = select(vec3f(1, 0, 0), vec3f(0, 0, 1), abs(n.x) > 0.9); t = t - n * dot(n, t); }
  si.tangent = vec4f(normalize(t), select(1.0, -1.0, i.tangent.w < 0.0));
  si.uv = i.uv; si.color = i.color; si.extra = i.extra; si.user = i.user;
  si.instParams = inst.params; si.instOrigin = vec3f(inst.m0.w, inst.m1.w, inst.m2.w);
  let tv = view.camPos.xyz - i.worldPos;
  si.dist = length(tv); si.V = tv / max(si.dist, 1e-6);
  si.fragCoord = i.clip.xy; si.frontFacing = ff;
  si.group = i.ids.y; si.matId = i.ids.x; si.mat = materials[i.ids.x];
  let facing = max(abs(dot(n, si.V)), 0.15);
  si.footprint = si.dist * 2.0 * view.camFwd.w * view.viewport.w / sqrt(facing);
  return si;
}

fn finishSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let fl = si.mat.ids.y;
  if ((fl & MAT_GROUP_EMISSIVE) != 0u) { (*s).emissive *= lightGroup(si.group).rgb; }
  if ((fl & MAT_NIGHT_ONLY) != 0u) { (*s).emissive *= mix(0.04, 1.0, world.skyHorizon.w); }
  if ((fl & MAT_FLICKER) != 0u) {
    let ph = hash13(floor(si.worldPos * 0.5)) * 100.0 + f32(si.group);
    let t = world.time.x;
    (*s).emissive *= 0.86 + 0.08 * sin(t * 9.0 + ph) + 0.06 * sin(t * 23.0 + ph * 1.7);
  }
}

fn defaultShade(si: SurfaceInput, s: Surface) -> vec4f {
  let fl = si.mat.ids.y;
  var c: vec3f;
  if ((fl & MAT_UNLIT) != 0u) { c = s.albedo * s.alpha + s.emissive; if (PASS_KIND != 3u) { c = s.albedo + s.emissive; } }
  else { c = shadeSurface(si, s); }
  if (PASS_KIND == 3u) {
    var a = s.emissive + select(vec3f(0), s.albedo, (fl & MAT_UNLIT) != 0u);
    a *= s.alpha;
    if ((fl & MAT_NO_FOG) == 0u && world.render.y > 0.5) { a *= fogEval(view.camPos.xyz, si.worldPos).a; }
    return vec4f(a, 0.0);
  }
  if ((fl & MAT_NO_FOG) == 0u) { c = applyFog(c, si.worldPos); }
  if (PASS_KIND == 2u) {
    // premultiplied; keep reflections on glass at grazing angles
    let fr = pow(1.0 - saturate1(dot(s.normal, si.V)), 5.0);
    let a = clamp(s.alpha + fr * (1.0 - s.alpha) * 0.8, 0.0, 1.0);
    return vec4f(c * a + s.emissive * (1.0 - a), a);
  }
  return vec4f(c, 1.0);
}

@fragment fn fsMain(i: VSOut, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let gn = normalize(i.normal); let gdx = dpdx(gn); let gdy = dpdy(gn);
  gNormalVar = dot(gdx, gdx) + dot(gdy, gdy);
  if ((view.info.z & 1u) != 0u && clipped(i.worldPos)) { discard; }
  let si = makeInput(i, ff);
  gMeshPass = PASS_KIND; gMeshCustom = CUSTOM_SHADE;
  if (PASS_KIND == 6u) {
    if (view.info.y != 0u) { return vec4f(0.2, 0.4, 1.0, 1.0); }
    return vec4f(skyBackground(-si.V, si.fragCoord) * si.mat.baseColor.rgb, 1.0);
  }
  if (PASS_KIND == 5u) {
    let uv = si.fragCoord * view.viewport.zw;
    return vec4f(viewTexAt(uv).rgb * si.color.rgb, 1.0);
  }
  var s = defaultSurface(si);
  customSurface(si, &s);
  if (PASS_KIND == 1u && s.alpha < si.mat.shade.z) { discard; }
  finishSurface(si, &s);
  if (PASS_KIND <= 2u) { applyWeather(si, &s); }
  gSurfN = si.normal; gSurfPix = si.fragCoord; gSurfTrans = s.translucency;
  /*DEBUG_BRANCH*/
  var o = customShade(si, s);
  // guard against NaN / inf fireflies
  if (any(o != o)) { o = vec4f(0, 0, 0, o.a); }
  return vec4f(clamp(o.rgb, vec3f(0.0), vec3f(60000.0)), saturate1(o.a));
}

@fragment fn fsWire(i: VSOut) -> @location(0) vec4f {
  return vec4f(hash33(vec3f(f32(i.ids.x) * 1.7, 3.1, 7.3)) * 0.7 + 0.3, 1.0);
}
`;

const DEBUG_COLOR_WGSL = /* wgsl */`fn debugColor(si: SurfaceInput, s: Surface, i: VSOut) -> vec3f {
  switch (view.info.y) {
    case 1u: { return s.normal * 0.5 + 0.5; }
    case 2u: { let d = log2(1.0 + si.dist) / 12.0; return vec3f(1.0 - d); }
    case 3u: { return s.albedo; }
    case 4u: { return hash33(vec3f(f32(si.matId) * 1.7, 3.1, 7.3)) * 0.8 + 0.1; }
    case 5u: { return mix(vec3f(0.03, 0.04, 0.07) * (0.5 + saturate1(dot(si.normal, si.V))), vec3f(1.0), sunShadow(si.worldPos, si.normal, si.fragCoord)); }
    case 6u: { let l = i.ids.w; return select(select(select(vec3f(0.9, 0.1, 0.6), vec3f(0.9, 0.2, 0.1), l == 2u), vec3f(0.95, 0.8, 0.1), l == 1u), vec3f(0.1, 0.8, 0.2), l == 0u) * (0.4 + 0.6 * saturate1(dot(si.normal, si.V))); }
    case 7u: { return vec3f(s.ao * textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r); }
    case 8u: { return vec3f(s.roughness, s.metallic, 0.0); }
    case 9u: { let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz)); let k = f32(clusterCount(ci)) / 32.0; return vec3f(k, saturate1(1.0 - abs(k - 0.5) * 2.0) * step(0.001, k), 0.1); }
    case 10u: { let c = cascadeIndex(si.worldPos); let sh = sunShadow(si.worldPos, si.normal, si.fragCoord); return (hash33(vec3f(f32(c) + 2.0, 1.0, 5.0)) * 0.7 + 0.3) * (0.3 + 0.7 * sh); }
    case 11u: { return vec3f(skyExposure(si.worldPos, si.normal)); }
    case 12u: { return si.extra.xyz; }
    case 13u: { return vec3f(fract(si.uv), 0.0); }
    case 14u: { var w = s; w.albedo = vec3f(0.6); w.metallic = 0.0; w.emissive = vec3f(0); return shadeSurface(si, w) * world.world.y * 0.5; }
    case 15u: { return select(vec3f(0.05), hash33(vec3f(f32(si.group), 1.3, 2.9)) * (0.2 + lightGroup(si.group).a), si.group != 0u); }
    default: { return customDebug(view.info.y, si, s); }
  }
}

`;

/** Debug views are compiled into separate pipelines on demand: inlining them everywhere nearly doubles compile time. */
export function meshMainWGSL(debug) {
  if (!debug) return MESH_MAIN_WGSL;
  return DEBUG_COLOR_WGSL + MESH_MAIN_WGSL.replace('/*DEBUG_BRANCH*/', `if (view.info.y != 0u && view.info.x == 0u) {
    if (PASS_KIND == 2u || PASS_KIND == 3u) { discard; }
    return vec4f(debugColor(si, s, i), 1.0);
  }`);
}
