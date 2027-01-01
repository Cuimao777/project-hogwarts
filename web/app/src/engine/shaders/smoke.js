// Shared smoke look for engine particles and any custom smoke shader.
//   smokeDensity(uv, seed, age)        -> x density 0..1, y noise (uv in -1..1, age 0..1)
//   smokeLight(p, V, interior)         -> SmokeLight (evaluate per vertex)
//   smokeShade(L, uv, ldir, den, alb)  -> lit colour (ldir = light direction in billboard space, z toward viewer)
//   smokeFade(dist, size)              -> opacity scale over distance
//   smokeSoft(gap, size)               -> soft intersection with geometry (gap in metres)

export const SMOKE_WGSL = /* wgsl */`
fn smokeNoise(q: vec3f) -> f32 {
  let a = tnoise3(q);
  let b = tnoise3(q * 2.3 + vec3f(a.g, a.r, 0.3) * 0.35);
  return a.r * 0.5 + b.g * 0.32 + (1.0 - abs(b.r * 2.0 - 1.0)) * 0.18;
}
fn smokeDensity(uv: vec2f, seed: f32, age: f32) -> vec2f {
  let r = length(uv);
  if (r >= 1.0) { return vec2f(0.0); }
  let o = vec3f(fract(seed * 7.13), fract(seed * 3.71), fract(seed * 5.17) + age * 0.35);
  let w = tnoise3(vec3f(uv * 0.22, 0.0) + o).rg - 0.5;
  let n = smokeNoise(vec3f(uv * 0.3 + w * (0.25 + age * 0.3), 0.0) + o);
  // soft body whose edge is eaten away as the puff ages
  let body = exp(-r * r * 3.2);
  let ero = mix(0.3, 0.6, age);
  var d = saturate1((body * 0.55 + (n - 0.5) * 2.2 + 0.3 - ero) * 1.8) * saturate1(body * 2.0);
  return vec2f(d * (1.0 - smoothstep(0.6, 1.0, r)), n);
}
struct SmokeLight { amb: vec3f, sun: vec3f };
fn smokeLight(p: vec3f, V: vec3f, interior: f32) -> SmokeLight {
  var o: SmokeLight;
  o.amb = ambientDiffuse(p, vec3f(0, 1, 0), interior) * 0.7 + ambientDiffuse(p, normalize(vec3f(V.x, 0.1, V.z) + vec3f(1e-4, 0, 0)), interior) * 0.3;
  o.sun = vec3f(0.0);
  if (dot(world.lightColor.rgb, vec3f(1.0)) > 1e-5) {
    let mu = dot(-V, world.lightDir.xyz);
    let g = 0.6; let hg = (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
    o.sun = world.lightColor.rgb * (0.16 + min(hg, 1.0) * 0.35) * sunShadow(p, world.lightDir.xyz, vec2f(0.0));
  }
  return o;
}
fn smokeShade(L: SmokeLight, uv: vec2f, ldir: vec3f, den: vec2f, alb: vec3f) -> vec3f {
  let r2 = min(dot(uv, uv), 1.0);
  let n = normalize(vec3f(uv + (den.y - 0.5) * 0.8, sqrt(1.0 - r2) + 0.35));
  let wrapd = saturate1(dot(n, ldir) * 0.6 + 0.45);
  // thin rims glow when backlit; thick cores self-shadow
  let back = saturate1(-ldir.z);
  let rim = back * back * (1.0 - den.x) * 1.2;
  let lit = mix(0.3 + 0.9 * wrapd, 0.55 + rim, back * 0.7) * mix(1.1, 0.8, den.x);
  // bright authored whites are eased toward the albedo of real smoke
  let a2 = alb / (1.0 + max(alb - 0.5, vec3f(0.0)) * 0.8);
  return a2 * (L.amb * (0.8 + 0.35 * den.y) + L.sun * lit);
}
fn smokeFade(dist: f32, size: f32) -> f32 {
  let near = smoothstep(size * 0.5 + 0.1, size * 2.5 + 0.6, dist);
  // small puffs dissolve sooner than large plumes
  let reach = 60.0 + size * 220.0;
  return near * mix(1.0, 0.35, smoothstep(reach * 0.3, reach, dist)) * (1.0 - smoothstep(reach, reach * 2.5, dist));
}
fn smokeSoft(gap: f32, size: f32) -> f32 { let k = saturate1(gap / max(size * 1.2, 0.08)); return k * k * (3.0 - 2.0 * k); }
`;
