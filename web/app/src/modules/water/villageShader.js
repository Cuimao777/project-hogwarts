// Self-lit shading for the drowned village. Vertex extra = (ao, sway, silt, algae);
// user.xy = baked cool and warm lamplight. Material params: x algae, y bump, z kind, w glow.
import { U_WGSL } from './util.js';

const CODE = U_WGSL + /* wgsl */`
@group(3) @binding(0) var<uniform> wbU: LkU;
@group(3) @binding(1) var wbBake: texture_2d_array<f32>;
const WB_COOL = vec3f(0.42, 0.78, 0.86);
const WB_WARM = vec3f(0.95, 0.72, 0.38);
fn wbDown(d: f32) -> vec3f { let dd = max(d, 0.0); return exp(-wbU.downK.rgb * (dd / (1.0 + dd * 0.022))); }
fn wbB(uv: vec2f, l: i32, lod: f32) -> vec4f { return textureSampleLevel(wbBake, linearRepeat, uv, l, lod); }
fn wbTri(p: vec3f, w: vec3f, s: f32, l: i32, lod: f32) -> vec4f {
  return wbB(p.zy * s, l, lod) * w.x + wbB(p.xz * s + 0.37, l, lod) * w.y + wbB(p.xy * s + 0.71, l, lod) * w.z;
}
fn wbLocal(si: SurfaceInput, N: vec3f) -> vec3f {
  var o = vec3f(0.0);
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz)); let cnt = min(clusterCount(ci), 8u);
  for (var k = 0u; k < cnt; k++) { let l = clusterLight(ci, k); let at = lightAttenuation(l, si.worldPos); if (at > 0.0) { o += l.color.rgb * at * saturate1(dot(N, normalize(l.posRadius.xyz - si.worldPos)) * 0.8 + 0.2); } }
  return o / PI;
}
// Pools of dim light falling through gaps far above, so the floor is not one even tone.
fn wbPool(p: vec3f) -> f32 {
  let q = p.xz + wbU.lightDirW.xz * 20.0;
  let n = wbB(q / 90.0 + wbU.drift.xy * 0.0005, 1, 4.0).r;
  let n2 = wbB(q / 31.0 - wbU.drift.xy * 0.001, 1, 4.0).g;
  return mix(0.45, 1.5, smoothstep(0.36, 0.66, n * 0.7 + n2 * 0.3));
}`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let w = (*v).extra.y;
  if (w > 0.0) {
    let t = world.time.x; let p = (*v).worldPos;
    let ph = p.x * 0.23 + p.z * 0.19;
    let a = w * w * 0.55;
    let d = vec3f(sin(t * 0.5 + ph) * 0.7 + sin(t * 1.3 + p.y * 1.7 + ph * 3.0) * 0.18, sin(t * 0.7 + ph * 2.0) * 0.12, cos(t * 0.43 + ph * 1.3) * 0.6 + cos(t * 1.1 + p.y * 1.3) * 0.18);
    (*v).worldPos = p + d * a;
  }
}`;

const SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let P = si.worldPos; let N = s.normal; let depth = wbU.time.z - P.y;
  let ssao = mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, world.render.x);
  let ao = s.ao * ssao;
  let kf = wbU.light.w;
  var L = wbU.light.rgb * wbDown(depth);
  L = mix(L, vec3f(luminance(L)) * vec3f(0.85, 1.0, 1.08), 0.6);
  // raking key from high to one side keeps forms legible in the gloom
  let Lk = normalize(vec3f(wbU.lightDirW.x * 0.6 - 0.55, 0.75, wbU.lightDirW.z * 0.6 - 0.35));
  let hemi = 0.12 + 0.88 * pow(saturate1(N.y * 0.5 + 0.5), 1.6);
  let key = saturate1(dot(N, Lk) * 0.9 + 0.1);
  let pool = wbPool(P);
  let hgt = mix(0.7, 1.25, smoothstep(0.0, 16.0, P.y - wbU.misc2.w + 6.0));
  var irr = L * (hemi * 0.42 * ao + key * (0.45 + 0.35 * kf) * pool * hgt * mix(1.0, ao, 0.7)) * ao;
  irr += vec3f(0.0035, 0.0055, 0.0065) * (0.3 + 0.7 * hemi) * ao * wbU.misc3.z;
  let baked = (WB_COOL * si.user.x + WB_WARM * si.user.y) * wbU.misc3.z;
  let pulse = 0.9 + 0.1 * sin(world.time.x * 0.8 + P.x * 0.2 + P.z * 0.13);
  let bumpK = clamp(1.0 + (dot(N, Lk) - dot(si.normal, Lk)) * 1.0, 0.6, 1.35);
  irr += baked * pulse * bumpK * mix(1.0, ao, 0.75) + wbLocal(si, N);
  let rim = pow(1.0 - saturate1(dot(N, si.V)), 4.0) * saturate1(N.y + 0.4);
  return vec4f(s.albedo * irr * wbU.misc2.z + L * rim * 0.05 * ao + s.emissive, 1.0);
}`;

const STONE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let P = si.worldPos; let N = si.normal; let m = si.mat;
  var w = abs(N); w = w * w * w * w; w /= (w.x + w.y + w.z + 1e-4);
  let lod = log2(max(si.footprint * 1024.0, 1.0));
  let kind = m.params.z;
  var col: vec3f; var n = N; var ao = si.extra.x;
  let siltC = vec3f(0.15, 0.142, 0.128);
  if (kind > 1.5) {
    // silt floor
    let a = wbB(P.xz / 23.0, 1, max(lod - 4.5, 0.0));
    let b = wbB(P.xz / 4.1, 1, max(lod - 2.0, 0.0));
    let g = wbB(P.xz / 1.3, 2, max(lod - 0.4, 0.0));
    // current ripples, asymmetric and gently bent
    let cd = vec2f(0.62, 0.78);
    let warpN = wbB(P.xz / 40.0, 1, 5.0).rg - 0.5;
    let ph = (dot(P.xz, cd) + warpN.x * 9.0 + warpN.y * 4.0) * 9.0;
    let ripK = smoothstep(0.35, 0.6, a.b) * (1.0 - smoothstep(0.04, 0.15, si.footprint));
    let r0 = sin(ph + 0.5 * sin(ph)); let r1 = cos(ph + 0.5 * sin(ph));
    col = siltC * (0.75 + 0.5 * a.r) * (0.9 + 0.2 * b.g) * (0.92 + 0.16 * g.w) * (1.0 + r0 * 0.06 * ripK);
    col = mix(col, vec3f(0.07, 0.07, 0.058), smoothstep(0.45, 0.75, a.g + (b.r - 0.5) * 0.3) * 0.6);
    // grit
    let grit = smoothstep(0.6, 0.75, b.b + (a.b - 0.5) * 0.6);
    let pb = wbB(P.xz / 1.6, 2, max(lod - 0.7, 0.0));
    col = mix(col, vec3f(0.07, 0.07, 0.066) * (0.6 + pb.y) * (0.5 + 0.5 * pb.z), grit * 0.5);
    let e = 0.01;
    let bx = wbB(P.xz / 4.1 + vec2f(e, 0.0), 1, max(lod - 2.0, 0.0)).g - b.g; let bz = wbB(P.xz / 4.1 + vec2f(0.0, e), 1, max(lod - 2.0, 0.0)).g - b.g;
    n = normalize(N + vec3f(-bx * 1.5 - cd.x * r1 * 0.22 * ripK, 0.0, -bz * 1.5 - cd.y * r1 * 0.22 * ripK));
  } else {
    let a = wbTri(P, w, 0.11, 1, max(lod - 3.2, 0.0));
    let b = wbTri(P, w, 0.43, 1, max(lod - 1.2, 0.0));
    let c = wbTri(P, w, 0.19, 3, max(lod - 2.4, 0.0));
    let f = wbTri(P, w, 1.3, 0, max(lod + 0.4, 0.0));
    col = mix(m.color2.rgb, m.baseColor.rgb, saturate1((a.r - 0.5) * 1.8 + 0.55 + (b.g - 0.5) * 0.8));
    // bedding planes
    let strata = sin(P.y * 3.1 + a.g * 10.0 + P.x * 0.3) * 0.5 + 0.5;
    col *= (0.8 + 0.3 * strata * step(kind, 0.5)) * (0.8 + 0.4 * f.a) * si.color.rgb;
    let crack = saturate1(c.r * 1.5) * smoothstep(0.35, 0.55, a.b) * step(kind, 0.5);
    col *= 1.0 - crack * 0.6;
    // pitting
    let pit = smoothstep(0.55, 0.8, f.g) * (1.0 - smoothstep(0.02, 0.08, si.footprint));
    col *= 1.0 - pit * 0.3;
    // bump from the noise gradient
    let e = 0.004; let l2 = max(lod - 1.2, 0.0) + 1.0;
    let h0 = wbTri(P, w, 0.43, 1, l2).b;
    let gx = wbTri(P + vec3f(e * 2.3, 0, 0), w, 0.43, 1, l2).b - h0;
    let gy = wbTri(P + vec3f(0, e * 2.3, 0), w, 0.43, 1, l2).b - h0;
    let gz = wbTri(P + vec3f(0, 0, e * 2.3), w, 0.43, 1, l2).b - h0;
    var gr = vec3f(gx, gy, gz) * 6.0 * m.params.y;
    gr -= N * dot(gr, N);

    // algae fur: thick on upward faces and in hollows, streaking down the sides
    let streak = wbB(vec2f((P.x + P.z) * 0.35, P.y * 0.06), 1, max(lod - 1.5, 0.0)).g;
    let amt = si.extra.w * m.params.x;
    let cover = amt * 1.1 + N.y * 0.35 + (a.g - 0.5) * 1.2 + (b.r - 0.5) * 0.5 + (streak - 0.5) * 0.7 + (1.0 - si.extra.x) * 0.3 - 0.6;
    let alg = smoothstep(0.0, 0.3, cover);
    let fib = wbB(vec2f((P.x - P.z) * 1.7, P.y * 0.35 + P.x * 0.2), 0, max(lod, 0.0));
    var ac = mix(vec3f(0.045, 0.055, 0.035), vec3f(0.12, 0.125, 0.075), saturate1(b.b * 1.2 - 0.1 + (fib.a - 0.5)));
    ac = mix(ac, vec3f(0.09, 0.06, 0.045), smoothstep(0.55, 0.7, a.b) * 0.7);
    ac *= 0.65 + 0.7 * fib.g;
    col = mix(col, ac * mix(vec3f(1.0), si.color.rgb, 0.6), alg * 0.92);
    // pale encrustations
    let crust = smoothstep(0.72, 0.8, f.b + (b.g - 0.5)) * (1.0 - alg) * step(kind, 0.5);
    col = mix(col, vec3f(0.3, 0.3, 0.28), crust * 0.2);
    // silt settled on ledges and drifted against the foot
    let silt = saturate1(smoothstep(0.3, 1.1, si.extra.z * 1.1 + (a.r - 0.5) * 0.9 + (b.g - 0.5) * 0.5) * step(0.001, si.extra.z) + smoothstep(0.7, 0.95, N.y + (a.r - 0.5) * 0.6) * 0.45 * step(kind, 0.5));
    col = mix(col, siltC * (0.65 + 0.35 * b.r), silt * 0.8);
    n = normalize(N - gr * (1.0 - silt * 0.7) + (vec3f(fib.r, fib.g, fib.a) - 0.5) * 0.8 * alg);
    ao *= 1.0 - crack * 0.4;
    if (m.params.w > 0.0) {
      let g = smoothstep(0.78, 0.86, f.b) * smoothstep(0.58, 0.7, a.b) * alg;
      (*s).emissive = WB_COOL * g * m.params.w * (0.6 + 0.4 * sin(world.time.x * 0.7 + P.x * 0.3 + P.y * 0.5)) * wbU.misc3.z;
    }
  }
  (*s).albedo = col; (*s).normal = n; (*s).ao = ao;
  (*s).interior = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0;
}`;

const FUR_A = /* wgsl */`
fn wbFurA(uv: vec2f) -> f32 {
  let sd = floor((uv.x + 2.0) / 4.0);
  let x = clamp((uv.x - sd * 4.0) * 0.5 + 0.5, 0.0, 0.999);
  let k = floor(x * 6.0); let fx = fract(x * 6.0) - 0.5;
  let h = hash12(vec2f(k, sd));
  let len = 0.45 + 0.55 * h;
  let t = uv.y / len;
  let wob = sin(uv.y * 9.0 + h * 20.0) * 0.15;
  let wd = 0.55 * (1.0 - t * 0.85);
  return select(0.0, 1.0, t < 1.0 && abs(fx + wob * t) < wd);
}`;
const FUR_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  (*s).alpha = wbFurA(si.uv);
  let n = tnoise(si.worldPos.xz * 0.3 + si.worldPos.y * 0.2).r;
  (*s).albedo = mix(si.mat.baseColor.rgb, si.mat.color2.rgb, saturate1(si.uv.y * 0.8 + (n - 0.5))) * si.color.rgb;
  (*s).normal = normalize(mix(si.normal, vec3f(0, 1, 0), 0.5));
  (*s).emissive = vec3f(0.0);
  (*s).interior = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0;
}`;
const FUR_ALPHA = `fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 { return wbFurA(uv); }`;

const GLOW_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let ph = dot(floor(si.worldPos * 0.5), vec3f(0.7, 1.3, 0.9));
  let pulse = 0.75 + 0.25 * sin(world.time.x * 0.8 + ph);
  let core = pow(saturate1(dot(si.normal, si.V)), 1.5);
  (*s).emissive = si.mat.emissive.rgb * si.mat.emissive.a * si.color.rgb * pulse * (0.3 + core) * clamp(wbU.misc3.z, 0.6, 1.4);
  (*s).interior = 1.0;
}`;
const GLOW_SH = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return vec4f(s.emissive, 1.0); }`;

export async function createVillageShaders(ctx, W, sentinel) {
  const { renderer, materials } = ctx;
  const bindings = [W.meshBindings[0], W.meshBindings[4]];
  const [st, fur, gl] = await Promise.all([
    renderer.createShader({ name: 'water_ruin', code: CODE, bindings, vertex: VERT, surface: STONE, shade: SHADE }),
    renderer.createShader({ name: 'water_fur', code: CODE + FUR_A, bindings, vertex: VERT, surface: FUR_S, shade: SHADE, alpha: FUR_ALPHA }),
    renderer.createShader({ name: 'water_lamp', code: CODE, bindings, vertex: VERT, surface: GLOW_S, shade: GLOW_SH }),
  ]);
  const M = (n, d) => materials.register(n, { shader: st, roughness: sentinel, snow: 0, wet: 0, moss: 0, castShadow: false, emissive: [0, 0, 0], ...d });
  M('water_ruin', { color: [0.21, 0.21, 0.205], color2: [0.075, 0.077, 0.08], params: [1.1, 1.3, 0, 0.03] });
  M('water_silt', { color: [0.2, 0.18, 0.16], color2: [0.1, 0.1, 0.1], params: [0, 1, 2, 0] });
  M('water_stake', { color: [0.14, 0.115, 0.09], color2: [0.06, 0.05, 0.04], params: [0.8, 1.2, 1, 0] });
  M('water_rope', { color: [0.16, 0.14, 0.10], color2: [0.08, 0.07, 0.05], params: [0.6, 0.5, 1, 0] });
  M('water_shell', { color: [0.42, 0.40, 0.35], color2: [0.24, 0.23, 0.2], params: [0.6, 0.5, 1, 0] });
  M('water_husk', { color: [0.22, 0.20, 0.16], color2: [0.09, 0.085, 0.07], params: [0.9, 1.0, 1, 0] });
  M('water_fur', { shader: fur, color: [0.04, 0.05, 0.03], color2: [0.12, 0.12, 0.07], renderClass: 'cutout', doubleSided: true, alphaCutoff: 0.5 });
  M('water_lamp', { shader: gl, color: [0, 0, 0], emissive: [0.8, 0.95, 1.0], emissiveIntensity: 0.6 });
}
