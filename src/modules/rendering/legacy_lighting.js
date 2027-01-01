// PBR lighting (GGX), hemisphere/env ambient, clustered punctual lights.
export const AMBIENT_WGSL = /* wgsl */`
fn ambientDiffuse(p: vec3f, n: vec3f, interior: f32) -> vec3f {
  let up = n.y;
  let sky = mix(world.skyHorizon.rgb, world.skyZenith.rgb, saturate1(up));
  var out_ = mix(world.groundColor.rgb, sky, smoothstep(-0.6, 0.25, up)) ;
  // large-scale sky occlusion from the top-down shelter map keeps courtyards and eaves grounded
  out_ *= world.skyZenith.w;
  let inside = world.camInterior.rgb * (0.75 + 0.25 * up);
  return mix(out_, inside, interior);
}
fn ambientSpecular(p: vec3f, r: vec3f, rough: f32, interior: f32) -> vec3f {
  let e = sampleEnv(r, rough) * world.skyZenith.w;
  return mix(e, world.camInterior.rgb * 1.5, interior);
}
`;

export const LIGHTING_WGSL = /* wgsl */`
fn dGGX(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn vSmith(nv: f32, nl: f32, a: f32) -> f32 { let k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k)); }
fn fSchlick(f0: vec3f, vh: f32) -> vec3f { return f0 + (1.0 - f0) * pow(1.0 - vh, 5.0); }
fn envBRDF(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let r = rough * c0 + c1; let a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let ab = vec2f(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}

struct Brdf { diff: vec3f, f0: vec3f, a: f32, N: vec3f, V: vec3f, nv: f32, trans: f32, sheen: f32 };

fn evalLight(b: Brdf, L: vec3f, rad: vec3f, specScale: f32) -> vec3f {
  let nl = dot(b.N, L);
  var res = vec3f(0.0);
  if (nl > 0.0) {
    let H = normalize(L + b.V); let nh = saturate1(dot(b.N, H)); let vh = saturate1(dot(b.V, H));
    let F = fSchlick(b.f0, vh);
    let spec = dGGX(nh, b.a) * vSmith(b.nv, nl, b.a) * F;
    res = (b.diff * (1.0 - F) / PI + min(spec, vec3f(60.0)) * specScale) * nl;
    if (b.sheen > 0.0) { res += b.diff * b.sheen * pow(1.0 - b.nv, 3.0) * nl * 0.5; }
  }
  if (b.trans > 0.0) {
    let back = pow(saturate1(dot(b.V, -L)), 4.0) * 0.8 + saturate1(-nl) * 0.35 + 0.1;
    res += b.diff * b.trans * back / PI * vec3f(1.0, 1.05, 0.8);
  }
  return res * rad;
}

fn shadeSurface(si: SurfaceInput, s: Surface) -> vec3f {
  var b: Brdf;
  b.N = s.normal; b.V = si.V; b.nv = max(dot(b.N, b.V), 1e-3);
  let rough = clamp(s.roughness, 0.04, 1.0);
  b.a = rough * rough;
  b.diff = s.albedo * (1.0 - s.metallic);
  b.f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic);
  b.trans = s.translucency; b.sheen = s.sheen;

  var col = vec3f(0.0);
  // key light
  let L = world.lightDir.xyz;
  let gnl = dot(si.normal, L);
  if ((gnl > -0.05 || b.trans > 0.0) && dot(world.lightColor.rgb, vec3f(1.0)) > 1e-5) {
    var sh = sunShadow(si.worldPos, select(si.normal, L, gnl < 0.0), si.fragCoord);
    if (b.trans <= 0.0) { sh *= smoothstep(-0.05, 0.15, gnl); }
    if (sh > 0.001) { col += evalLight(b, L, world.lightColor.rgb * sh, 1.0); }
  }
  // punctual lights
  let vd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  let ci = clusterIndex(si.fragCoord, vd);
  let cnt = clusterCount(ci);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    let att = lightAttenuation(l, si.worldPos);
    if (att > 0.0) { col += evalLight(b, normalize(l.posRadius.xyz - si.worldPos), l.color.rgb * att, l.extra.w); }
  }
  // ambient
  var ao = s.ao;
  if (view.info.x == 0u && world.render.x > 0.0) {
    ao *= mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, world.render.x);
  }
  var skyVis = 1.0;
  if (s.interior < 0.5) { skyVis = mix(0.55, 1.0, skyExposure(si.worldPos + si.normal * 1.5, si.normal)); }
  let irr = ambientDiffuse(si.worldPos, b.N, s.interior) * skyVis;
  col += b.diff * irr * ao;
  if (b.trans > 0.0) { col += b.diff * irr * b.trans * 0.25 * ao; }
  let R = reflect(-b.V, b.N);
  let specOcc = saturate1(ao * 1.2 - 0.1 + (1.0 - rough) * 0.3) * mix(0.4, 1.0, skyVis) * saturate1(1.0 + dot(R, si.normal));
  col += ambientSpecular(si.worldPos, R, rough, s.interior) * envBRDF(b.f0, rough, b.nv) * specOcc * mix(1.0, ao, rough);
  return col + s.emissive;
}
`;
