// Minimal fallback implementations of the overridable shader chunks.
// The real implementations live in src/modules/rendering/*.js and replace these via renderer.overrideChunk().
// Each chunk's public function signatures below are the CONTRACT.

export const FALLBACK_CHUNKS = {
  // Sky radiance seen along dir. skyRadiance: cheap, no sun disk (used for env lighting / reflections).
  // skyBackground: full quality background for the main view (sun, moon, stars, clouds).
  sky: /* wgsl */`
fn skyRadiance(dir: vec3f) -> vec3f {
  let up = mix(world.skyHorizon.rgb, world.skyZenith.rgb, pow(saturate1(dir.y), 0.5));
  return select(mix(world.skyHorizon.rgb, world.groundColor.rgb, saturate1(-dir.y * 4.0)), up, dir.y >= 0.0);
}
fn skyBackground(dir: vec3f, fragCoord: vec2f) -> vec3f {
  return skyRadiance(dir) + world.sunColor.rgb * smoothstep(0.9995, 0.9998, dot(dir, world.sunDir.xyz)) * 20.0;
}`,

  // Visibility of the dominant directional light. 1 = lit.
  shadow: /* wgsl */`
fn sunShadow(p: vec3f, n: vec3f, fragCoord: vec2f) -> f32 { return 1.0; }
fn cascadeIndex(p: vec3f) -> i32 { return -1; }`,

  // Weathering applied after the material: season tint, moss, wetness, snow.
  weather: /* wgsl */`
fn applyWeather(si: SurfaceInput, s: ptr<function, Surface>) {
  let snow = world.weather2.y * (*s).snowMask * (1.0 - (*s).interior) * smoothstep(0.5, 0.8, si.normal.y);
  (*s).albedo = mix((*s).albedo, vec3f(0.85), snow);
}`,

  // Indirect diffuse irradiance arriving at p from direction n.
  ambient: /* wgsl */`
fn ambientDiffuse(p: vec3f, n: vec3f, interior: f32) -> vec3f {
  let sky = mix(world.groundColor.rgb, mix(world.skyHorizon.rgb, world.skyZenith.rgb, saturate1(n.y)), saturate1(n.y * 0.5 + 0.5));
  return mix(sky * world.skyZenith.w, world.camInterior.rgb, interior);
}
fn ambientSpecular(p: vec3f, r: vec3f, rough: f32, interior: f32) -> vec3f {
  return mix(sampleEnv(r, rough) * world.skyZenith.w, world.camInterior.rgb, interior);
}`,

  lighting: /* wgsl */`
fn shadeSurface(si: SurfaceInput, s: Surface) -> vec3f {
  let ndl = max(dot(s.normal, world.lightDir.xyz), 0.0);
  var c = s.albedo * (world.lightColor.rgb * ndl * sunShadow(si.worldPos, si.normal, si.fragCoord) / PI + ambientDiffuse(si.worldPos, s.normal, s.interior) * s.ao);
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = clusterCount(ci);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    c += s.albedo / PI * l.color.rgb * lightAttenuation(l, si.worldPos) * max(dot(s.normal, normalize(l.posRadius.xyz - si.worldPos)), 0.0);
  }
  return c + s.emissive;
}`,

  // Atmospheric perspective + fog between camera and p. Returns final color.
  // fogInscatter returns (rgb inscatter, a transmittance) for additive/premultiplied users.
  fog: /* wgsl */`
fn fogEval(camPos: vec3f, p: vec3f) -> vec4f {
  let d = distance(camPos, p);
  let t = exp(-d * world.fogColor.w);
  return vec4f(world.fogColor.rgb * (1.0 - t), t);
}
fn applyFog(color: vec3f, p: vec3f) -> vec3f {
  if (world.render.y < 0.5) { return color; }
  let f = fogEval(view.camPos.xyz, p);
  return color * f.a + f.rgb;
}`,

  // Default vertex animation for wind-weighted vertices.
  vertexAnim: /* wgsl */`
fn defaultVertexAnim(worldPos: vec3f, origin: vec3f, weight: f32, user: vec2f) -> vec3f {
  if (weight <= 0.001) { return worldPos; }
  let w = windAt(origin + vec3f(0, 1, 0));
  let t = world.time.x;
  let ph = dot(origin, vec3f(0.37, 0.11, 0.71));
  let sway = 0.75 + 0.25 * sin(t * 1.6 + ph) + 0.12 * sin(t * 3.7 + ph * 1.3);
  let flutter = vec3f(sin(t * 7.0 + worldPos.x * 2.1 + worldPos.y), sin(t * 6.1 + worldPos.z * 2.3), cos(t * 6.7 + worldPos.y * 1.7)) * 0.012 * (0.3 + world.wind.z);
  return worldPos + (w * 0.06 * sway + flutter) * weight * weight;
}`,
};

export const CHUNK_ORDER = ['sky', 'shadow', 'weather', 'ambient', 'lighting', 'fog', 'vertexAnim', 'patterns'];
