// Height fog with sun in-scattering, drifting valley mist and aerial perspective.
export const FOG_WGSL = /* wgsl */`
fn fogPhase(mu: f32, g: f32) -> f32 { let g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }

// Integrated exponential height fog between two points.
fn heightFogOD(ro: vec3f, rd: vec3f, dist: f32, dens: f32, falloff: f32, base: f32) -> f32 {
  let h0 = ro.y - base;
  let k = rd.y * falloff;
  let a = dens * exp(-clamp(h0, -50.0, 4000.0) * falloff);
  if (abs(k * dist) < 1e-3) { return a * dist; }
  return a * (1.0 - exp(clamp(-k * dist, -80.0, 40.0))) / k;
}

fn fogEval(camPos: vec3f, p: vec3f) -> vec4f {
  let v = p - camPos; let dist = length(v); let rd = v / max(dist, 1e-4);
  let d = max(dist - world.fogParams2.y, 0.0);
  var od = heightFogOD(camPos, rd, d, world.fogColor.w, world.fogParams.x, world.fogParams.y);
  // thin uniform aerial layer
  od += d * 0.00002 * world.fogParams2.x;

  // low drifting mist over the lake and valley floors
  let mist = world.weather3.w;
  if (mist > 0.01) {
    let mid = camPos + rd * min(d, 600.0) * 0.5;
    let q = mid.xz * 0.0016 + world.windOffset.xy * 0.0006 + vec2f(world.time.x * 0.002, 0.0);
    let n = tnoise(q).r * 0.65 + tnoise(q * 3.1 - world.time.x * 0.003).g * 0.35;
    let m = mix(1.0, smoothstep(0.3, 0.75, n) * 1.8, world.fogParams2.z);
    od += heightFogOD(camPos, rd, min(d, 2500.0), mist * 0.0022 * m, 0.07, world.world.x + 2.0);
  }
  // indoors: strongly reduced
  od *= mix(1.0, 0.15, world.camInterior.w * (1.0 - smoothstep(30.0, 120.0, dist)));
  let T = max(exp(-od), 1.0 - world.fogParams.w);

  let L = world.lightDir.xyz; let mu = dot(rd, L);
  // in-scattered colour: horizon sky tint plus forward-scattered key light
  var amb = world.fogColor.rgb;
  let sunAmt = world.lightColor.rgb * (fogPhase(mu, world.fogParams.z) * 0.9 + 0.02);
  amb = mix(amb, amb * vec3f(0.85, 0.95, 1.1), 0.5);
  var ins = amb * 0.85 + sunAmt * 0.3;
  ins += vec3f(0.6, 0.65, 0.8) * world.lightning.x * 0.05;
  return vec4f(ins * (1.0 - T), T);
}

fn applyFog(color: vec3f, p: vec3f) -> vec3f {
  if (world.render.y < 0.5) { return color; }
  let f = fogEval(view.camPos.xyz, p);
  // slight blue shift with distance (aerial perspective)
  let dist = distance(view.camPos.xyz, p);
  let ap = (1.0 - exp(-dist * 0.00008 * world.fogParams2.x)) * world.groundColor.w;
  let c = mix(color, color * vec3f(0.8, 0.9, 1.05) + world.skyZenith.rgb * 0.25, ap * 0.6);
  return c * f.a + f.rgb;
}
`;
