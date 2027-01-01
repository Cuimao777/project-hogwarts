// Shared surface model and the two lighting paths (castle interiors via the engine, pocket rooms via our own rig).

export const SURF_WGSL = /* wgsl */`
@group(3) @binding(0) var enAlb: texture_2d_array<f32>;
@group(3) @binding(1) var enNrm: texture_2d_array<f32>;
@group(3) @binding(2) var enSmp: sampler;

fn enLin(c: vec3f) -> vec3f { return c * c * (c * 0.305306011 + 0.682171111) + c * 0.012522878; }
fn enLod(si: SurfaceInput, scale: f32) -> f32 { return max(log2(max(si.footprint * scale * 1024.0, 1e-4)) - 0.3, 0.0); }

// params: x layer, y uv scale, z mode, w bump.  params2: x wear, y grime, z mac variation, w aux
fn enSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let P = m.params; let Q = m.params2;
  let mode = i32(P.z + 0.5);
  (*s).interior = 1.0;
  let wear = si.extra.z; let cav = si.extra.w;
  if (mode == 5) { return; }
  if (mode == 4) { // emissive
    (*s).emissive = m.emissive.rgb * m.emissive.a * si.color.rgb;
    (*s).albedo = vec3f(0.0);
    return;
  }
  let layer = i32(P.x + 0.5);
  var uv = si.uv * P.y;
  if (Q.w > 0.5 && mode != 1 && mode != 6) { uv = uv.yx; }
  let lod = enLod(si, P.y);
  let A = textureSampleLevel(enAlb, enSmp, uv, layer, lod);
  let N = textureSampleLevel(enNrm, enSmp, uv, layer, lod);
  var g = (N.xy * 2.0 - 1.0) * P.w;
  if (Q.w > 0.5 && mode != 1 && mode != 6) { g = g.yx; }
  (*s).normal = perturbNormal(si, g);
  (*s).height = A.a;
  let base = m.baseColor.rgb * si.color.rgb;
  var mac = 0.5;
  if (Q.z > 0.0) { mac = tnoise(si.worldPos.xz * 0.071 + si.worldPos.y * 0.053).r; }
  let mv = 1.0 + (mac - 0.5) * Q.z;
  let low = 1.0 - smoothstep(0.15, 0.6, A.a);
  switch (mode) {
    case 0: {
      var c = base * A.rgb * 1.55 * mv;
      if (m.shade.y > 0.0 || Q.w < -0.5) { c = mix(vec3f(luminance(c)), c, 0.78); }
      c = mix(c, c * 1.35 + 0.01, wear * Q.x * smoothstep(0.3, 0.7, A.a));
      let dirt = saturate1(cav * Q.y + low * Q.y * 0.5);
      c *= 1.0 - dirt * 0.6;
      (*s).albedo = c;
      (*s).roughness = clamp(m.pbr.x + (N.z - 0.6) * 0.6 + dirt * 0.2 - wear * Q.x * 0.15, 0.05, 1.0);
      (*s).ao *= 1.0 - low * 0.35 - cav * 0.3;
      (*s).cavity = low;
    }
    case 1: {
      (*s).albedo = enLin(A.rgb) * base * mv * (1.0 - cav * Q.y * 0.6);
      (*s).roughness = clamp(N.z + (m.pbr.x - 0.5), 0.05, 1.0);
      (*s).metallic = max(m.pbr.y, N.w * Q.w);
      (*s).ao *= mix(0.55, 1.0, smoothstep(0.0, 0.5, A.a));
    }
    case 2: { // tarnished metal
      var tarn = saturate1(N.w * Q.y + cav * 0.9 - wear * Q.x);
      var clean = base * (0.75 + 0.3 * A.r);
      var dirty = m.color2.rgb * (0.6 + 0.6 * A.a);
      var rough = m.pbr.x + (N.z - 0.3) * 0.7 + tarn * 0.25 - wear * 0.1;
      var dull = 0.8;
      if (Q.z < 0.0) { // aged plate: blotched oxide, rubbed bright on the edges
        let M2 = textureSampleLevel(enNrm, enSmp, uv * 0.37 + vec2f(0.31, 0.57), layer, max(lod - 1.4, 0.0));
        let M3 = textureSampleLevel(enNrm, enSmp, uv * 2.3 + vec2f(0.11, 0.73), layer, lod + 1.2);
        let blot = smoothstep(0.12, 0.62, M2.w * 0.75 + N.w * 0.55 + (M3.z - 0.3) * 0.6);
        tarn = saturate1(blot * Q.y + cav * 0.9 - wear * Q.x);
        clean = base * (0.82 + 0.25 * A.r) * mv;
        dirty = m.color2.rgb * (0.7 + 0.8 * (M3.z - 0.2));
        rough = m.pbr.x + (N.z - 0.3) * 0.5 + tarn * 0.28 - wear * 0.08;
        dull = 0.7;
        (*s).albedo = mix(clean, dirty, tarn);
      } else { (*s).albedo = mix(clean, dirty, tarn) * mv; }
      (*s).metallic = mix(m.pbr.y, m.pbr.y * dull, tarn);
      (*s).roughness = clamp(rough, 0.08, 1.0);
      (*s).ao *= 1.0 - cav * 0.4;
    }
    case 3: { // gilding over gesso and red bole
      let relief = A.a;
      let dirt = saturate1(cav * 0.9 + (1.0 - smoothstep(0.1, 0.6, relief)) * Q.y * 0.7 + N.w * 0.2);
      let rub = saturate1(wear * Q.x * smoothstep(0.5, 1.0, N.w + (A.r - 0.8)) );
      var c = base * (0.7 + 0.4 * A.r);
      c = mix(c, m.color2.rgb, rub * 0.8);
      c = mix(c, vec3f(0.07, 0.045, 0.022), dirt * 0.8);
      (*s).albedo = c;
      (*s).metallic = m.pbr.y * (1.0 - dirt * 0.8) * (1.0 - rub * 0.7);
      (*s).roughness = clamp(m.pbr.x + (N.z - 0.35) * 0.6 + dirt * 0.35 - wear * 0.08, 0.12, 1.0);
      (*s).ao *= 1.0 - dirt * 0.5;
    }
    case 6: { // backlit glazing
      let q = si.uv * P.y;
      let d = abs(fract(vec2f(q.x + q.y, q.x - q.y)) - 0.5);
      let lead = smoothstep(0.03, 0.09, min(d.x, d.y));
      let cell = hash12(floor(vec2f(q.x + q.y, q.x - q.y)));
      let n = tnoise(si.uv * 0.35).r;
      let fl = mix(1.0, lead, detailFade(si, 0.05 / P.y * 4.0));
      (*s).albedo = vec3f(0.02);
      (*s).emissive = m.emissive.rgb * m.emissive.a * si.color.rgb * (0.25 + 0.75 * fl) * (0.75 + 0.35 * cell) * (0.6 + 0.8 * n) * mix(0.4, 1.0, si.extra.x);
      (*s).roughness = 0.3;
    }
    default: {}
  }
}
`;

export const BRDF_WGSL = /* wgsl */`
fn enD(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn enV(nv: f32, nl: f32, a: f32) -> f32 { let k = a * 0.5; return 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k) + 1e-5); }
fn enF(f0: vec3f, c: f32) -> vec3f { let f = 1.0 - c; let f2 = f * f; return f0 + (1.0 - f0) * f2 * f2 * f; }
fn enEnvB(f0: vec3f, r: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let q = r * c0 + c1; let a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y;
  let ab = vec2f(-1.04, 1.04) * a + q.zw; return f0 * ab.x + ab.y;
}
struct EnB { d: vec3f, f0: vec3f, a: f32, N: vec3f, V: vec3f, nv: f32, sheen: f32, tr: f32 };
fn enMake(s: Surface, V: vec3f) -> EnB {
  var b: EnB; let r = clamp(s.roughness, 0.06, 1.0);
  b.N = s.normal; b.V = V; b.nv = max(dot(s.normal, V), 1e-3); b.a = r * r;
  b.d = s.albedo * (1.0 - s.metallic); b.f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic); b.sheen = s.sheen; b.tr = s.translucency;
  return b;
}
fn enLight(b: EnB, L: vec3f, rad: vec3f) -> vec3f {
  let nl = dot(b.N, L); var o = vec3f(0);
  if (nl > 0.0) {
    let H = normalize(L + b.V); let F = enF(b.f0, saturate1(dot(b.V, H)));
    o = (b.d * (1.0 - F) / PI + min(enD(saturate1(dot(b.N, H)), b.a) * enV(b.nv, nl, b.a) * F, vec3f(40.0))) * nl;
    if (b.sheen > 0.0) { o += (b.d + 0.01) * b.sheen * pow(1.0 - b.nv, 3.0) * nl * 0.25; }
  }
  if (b.tr > 0.0) { o += b.d * b.tr * (saturate1(0.4 - nl * 0.6)) * 0.5 / PI; }
  return o * rad;
}
// Imaginary surroundings for reflections: a dim hall with bright window slits and warm lamps.
fn enFakeEnv(R: vec3f, rough: f32, top: vec3f, bot: vec3f, win: vec3f, lamp: vec3f) -> vec3f {
  let bl = rough * rough;
  var c = mix(bot, top, smoothstep(-0.25 - bl, 0.5 + bl, R.y));
  // dark band at the horizon gives polished metal its contrast
  c *= 1.0 - 0.6 * exp(-R.y * R.y * 18.0) * (1.0 - bl);
  let az = atan2(R.z, R.x);
  let w = 0.07 + bl * 0.45;
  let u = abs(fract(az / TAU * 5.0 + 0.13) - 0.5);
  let slit = (1.0 - smoothstep(w * 0.6, w + 0.03, u)) * smoothstep(0.0 - bl, 0.1, R.y) * (1.0 - smoothstep(0.5, 0.62 + bl, R.y));
  let side = 0.25 + 0.75 * saturate1(sin(az * 1.0 + 1.0) * 0.7 + 0.5);
  c += win * mix(slit * side, 0.10, saturate1(bl * 1.8));
  let cell = vec2f(az / TAU * 12.0, R.y * 4.0); let id = floor(cell); let f = fract(cell) - 0.5;
  let hsh = hash12(id + 3.7);
  let spot = exp(-dot(f, f) / (0.006 + bl * 0.2)) * step(0.7, hsh) * step(abs(R.y - 0.1), 0.4);
  c += lamp * mix(spot * 5.0, 0.2, saturate1(bl * 2.2));
  c += top * 2.0 * pow(saturate1(dot(R, normalize(vec3f(0.4, 0.8, 0.45)))), mix(30.0, 3.0, rough));
  return c;
}
`;
