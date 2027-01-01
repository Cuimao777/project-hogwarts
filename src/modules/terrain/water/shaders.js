import { LAND_COMMON } from '../shared.wgsl.js';
import { TNOISE } from '../texgen.js';

// rg = ripple normal, b = foam lace, a = streaks (stretched along v)
export const FLOW_GEN = TNOISE + /* wgsl */`
@group(0) @binding(0) var o: texture_storage_2d<rgba8unorm, write>;
fn hgt(uv: vec2f) -> f32 {
  let w = vec2f(fb(uv, 4, 3, 71u), fb(uv, 4, 3, 72u)) * 0.08;
  return fb(uv + w, 5, 5, 73u) + (rg(uv + w, vec2i(6, 10), 3, 74u) - 0.5) * 0.25;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 512.0; let e = 1.5 / 512.0;
  let dx = hgt(uv + vec2f(e, 0)) - hgt(uv - vec2f(e, 0)); let dy = hgt(uv + vec2f(0, e)) - hgt(uv - vec2f(0, e));
  let n = normalize(vec3f(-dx * 14.0, -dy * 14.0, 1.0));
  let w = vec2f(fb(uv, 6, 3, 81u), fb(uv, 6, 3, 82u)) * 0.06;
  let v1 = vor(uv + w, vec2i(10), 83u, 1.0); let v2 = vor(uv + w, vec2i(28), 84u, 1.0);
  let lace = (1.0 - smoothstep(0.0, 0.25, v1.d2 - v1.d1)) * 0.5 + (1.0 - smoothstep(0.0, 0.3, v2.d2 - v2.d1)) * 0.35;
  let foam = sat(lace * 0.45 + fb(uv + w, 8, 5, 85u) * 1.3 + 0.3);
  let streak = sat(fba(uv + w * 0.5, vec2i(24, 3), 5, 86u) * 1.5 + 0.5);
  textureStore(o, id.xy, vec4f(n.xy * 0.5 + 0.5, foam, streak));
}`;

export const WATER_CODE = LAND_COMMON + '//#ADAPTER\n' + /* wgsl */`
@group(3) @binding(5) var flowTex: texture_2d<f32>;
fn fl(uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(flowTex, linearRepeat, uv, lod); }
fn flowLod(dist: f32, scale: f32) -> f32 { return max(log2(dist * 2.0 * view.camFwd.w * view.viewport.w * 512.0 / scale), 0.0); }
fn waterLight(P: vec3f, N: vec3f, frag: vec2f) -> vec3f {
  var sh = 0.0;
  if (dot(world.lightColor.rgb, vec3f(1.0)) > 1e-4) { sh = sunShadow(P, N, frag); }
  return world.lightColor.rgb * sh;
}
fn foamLight(P: vec3f, N: vec3f, sun: vec3f, frag: vec2f) -> vec3f {
  let d = saturate1(dot(N, world.lightDir.xyz) * 0.6 + 0.4);
  return (sun * d / PI + ambientDiffuse(P, N, 0.0) + landFlash(P, N)) * vec3f(0.72, 0.75, 0.76);
}
fn softDepth(si: SurfaceInput) -> f32 {
  let d = sceneDepthAt(si.fragCoord);
  let vz = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  return (linearDepth(d) - vz) * si.dist / max(vz, 1e-3);
}
`;

export const NOSURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }`;

// Stream ribbon. uv = (across m, along m); user = (flow time, speed); color = (across -1..1 enc, turbulence, fade, wake)
export const STREAM_VERT = `fn customVertex(v: ptr<function, VertexData>) {
  let t = world.time.x; let turb = (*v).color.g;
  (*v).worldPos.y += sin((*v).uv.y * 1.3 - t * 5.0 + (*v).uv.x) * 0.06 * turb;
}`;
export const STREAM_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let P = si.worldPos; let V = si.V; let t = world.time.x;
  let across = si.color.r * 2.0 - 1.0; let turb = si.color.g; let fade = si.color.b; let wake = si.color.a;
  let uvS = si.fragCoord * view.viewport.zw;
  let thick = max(softDepth(si), 0.0);
  let vdepth = thick * max(V.y, 0.15);

  // two-phase advection in metres keeps ripples isotropic at any speed
  let sp = clamp(si.user.y, 0.8, 6.0);
  let lod = flowLod(si.dist, 4.0);
  let jit = lnoise(P.xz / 30.0, 0.0).r;
  let ph0 = fract(t * 0.4 + jit); let ph1 = fract(t * 0.4 + jit + 0.5);
  let wph = abs(ph0 * 2.0 - 1.0);
  let o0 = vec2f(0.0, -(ph0 - 0.5) * sp * 2.5); let o1 = vec2f(3.1, 1.7 - (ph1 - 0.5) * sp * 2.5);
  let st = vec2f(1.0, 1.0 / (1.2 + turb * 1.6));
  let m0 = (si.uv + o0) * st; let m1 = (si.uv + o1) * st;
  let a = mix(fl(m0 / 5.0, lod), fl(m1 / 5.0, lod), wph);
  let b = mix(fl(m0 / 2.1 + 0.3, lod + 1.0), fl(m1 / 2.1 + 0.6, lod + 1.0), wph);
  let c = mix(fl(m0 / 12.0 + 0.5, max(lod - 1.0, 0.0)), fl(m1 / 12.0 + 0.1, max(lod - 1.0, 0.0)), wph);
  var dn = ((a.xy - 0.5) * 1.1 + (b.xy - 0.5) * 0.7 + (c.xy - 0.5) * 0.8) * (1.0 + (1.0 - abs(wph * 2.0 - 1.0)) * 0.4);
  // calm glides between riffles
  let calm = smoothstep(0.3, 0.7, lnoise(P.xz / 40.0, 0.0).g);
  dn *= (0.22 + 0.3 * calm) + turb * 1.0;
  var G = si.normal; if (G.y < 0.0) { G = -G; }
  let T = normalize(si.tangent.xyz); let B = cross(G, T);
  let N = normalize(G + (B * dn.x + T * dn.y) * 0.6);

  let sun = waterLight(P + vec3f(0, 0.2, 0), vec3f(0, 1, 0), si.fragCoord);
  let amb = ambientDiffuse(P, vec3f(0, 1, 0), 0.0);

  // refraction and peaty absorption
  var ruv = uvS + dn * 0.02 * saturate1(thick);
  let rd = sceneDepthAt(ruv * view.viewport.xy);
  let vz = dot(P - view.camPos.xyz, view.camFwd.xyz);
  if (linearDepth(rd) < vz) { ruv = uvS; }
  let bg = sceneColorAt(ruv);
  let Tr = exp(-vec3f(0.55, 0.75, 1.3) * min(thick, 8.0) * 0.8);
  let body = vec3f(0.03, 0.028, 0.018) * (amb + sun * 0.25 / PI);
  var col = bg * Tr + body * (1.0 - Tr);

  // reflection
  var R = reflect(-V, N); R.y = abs(R.y) + 0.02; R = normalize(R);
  // surroundings: banks and canopy hide the low sky
  let F = landFields(P.xz);
  let ahead = P.xz + R.xz / max(length(R.xz), 1e-3) * 18.0;
  let Fa = landFieldRaw(ahead, 1);
  let can = max(F.canopy, Fa.x);
  let S = landSeasonAvg();
  let leafy = can * max(S.green, Fa.y);
  let bankH = max(landHeight(ahead) - P.y, 0.0) / 18.0;
  let gapN = lnoise(R.xz / (R.y + 0.3) * 0.35 + P.xz / 200.0, 2.0).r;
  let horizon = 0.06 + min(bankH, 1.5) * 0.5 + leafy * 0.5 + (gapN - 0.5) * 0.5;
  let skyVis = smoothstep(horizon - 0.2, horizon + 0.3, R.y / max(length(R.xz), 0.05) * 0.7) * (1.0 - leafy * 0.35);
  let env = sampleEnv(R, 0.06 + turb * 0.25) * world.skyZenith.w;
  var sc = mix(vec3f(0.06, 0.058, 0.05), landCanopyCol(Fa.y, F.forbid, gapN, 0.5), saturate1(leafy * 1.5));
  sc = mix(vec3f(luminance(sc)), sc, 0.6);
  let surround = sc * (amb * 1.3 + world.lightColor.rgb * 0.12 * gapN) + env * 0.06;
  let refl = mix(surround, env, skyVis);
  let fres = (0.02 + 0.98 * pow(1.0 - saturate1(dot(N, V)), 5.0)) * 0.9;
  col = mix(col, refl, fres);
  let H = normalize(V + world.lightDir.xyz);
  col += sun * min(pow(saturate1(dot(N, H)), 600.0) * 8.0, 16.0) * (1.0 - turb * 0.6);

  // foam: rapids, banks, wakes behind stones
  let lace = a.b * 0.55 + b.b * 0.45;
  let streak = c.a * 0.5 + a.a * 0.5;
  let edge = 1.0 - smoothstep(0.0, 0.25, vdepth);
  // standing waves fixed to the bed break rapids into steps
  let steps = lnoise(P.xz / 14.0, 0.0).r;
  var amt = turb * (0.5 + 0.9 * smoothstep(0.35, 0.65, steps)) + wake * 0.75 + edge * (0.08 + turb * 0.3);
  // from afar a steep burn reads as broken threads of white, not a painted ribbon
  amt *= mix(1.0, 0.45 + 0.4 * smoothstep(0.4, 0.7, lnoise(P.xz / 60.0, 0.0).g), smoothstep(120.0, 500.0, si.dist));
  amt = saturate1(amt * (0.5 + c.b));
  // long streaks of foam drawn out by the current, laced with finer bubbles
  let pat = (lace - 0.5) * 1.2 + (streak - 0.5) * 1.2 + 0.55;
  let foam = smoothstep(0.9 - amt * 0.8, 1.45 - amt * 0.8, pat) * saturate1(amt * 3.0);
  let fc = foamLight(P, normalize(G + N), sun, si.fragCoord) * (0.65 + 0.4 * lace);
  // aerated water under the foam turns milky
  col = mix(col, fc * vec3f(0.42, 0.45, 0.42), saturate1(amt * 0.8) * 0.45);
  col = mix(col, fc, foam * 0.8);

  // shelf ice along the margins in deep winter
  let ice = smoothstep(0.5, 1.0, world.weather2.y) * (1.0 - smoothstep(0.1, 0.5, vdepth + (c.b - 0.5) * 0.4)) * (1.0 - turb);
  col = mix(col, foamLight(P, vec3f(0, 1, 0), sun, si.fragCoord) * 0.9, ice);

  col = applyFog(col, P);
  let wob = lnoise(P.xz / 9.0, 0.0).g;
  let alpha = smoothstep(0.0, 0.08 + wob * 0.25, vdepth) * fade * (1.0 - smoothstep(0.7, 0.98, abs(across) + (steps - 0.5) * 0.3));
  return vec4f(mix(sceneColorAt(uvS), col, alpha), 1.0);
}`;

// Waterfall sheets. uv = (across m, flow seconds); user = (drop fraction, seed); color = (across enc, opacity, layer, 1)
export const FALL_VERT = `fn fallVert(v: ptr<function, VertexData>) {
  let d = (*v).user.x; let t = world.time.x;
  let n = sin((*v).uv.y * 5.0 - t * 5.0 + (*v).uv.x * 0.7) * 0.5 + sin((*v).uv.x * 1.9 + t * 2.0) * 0.5;
  (*v).worldPos += (*v).worldNormal * n * d * 0.5 * (*v).color.b;
  (*v).worldPos += vec3f(world.wind.x, 0.0, world.wind.y) * d * d * world.wind.z * 1.5;
}`;
export const FALL_SHADE = /* wgsl */`
fn fallShade(si: SurfaceInput, s: Surface) -> vec4f {
  let P = si.worldPos; let t = world.time.x;
  let across = si.color.r * 2.0 - 1.0; let d = si.user.x; let seed = si.user.y; let layer = si.color.b; let hit = si.color.a;
  let ft = si.uv.y - t;
  let lod = flowLod(si.dist, 6.0);
  let x = si.uv.x + seed * 37.0;
  // comets of water: stretched streaks with lumpy heads
  let s1 = fl(vec2f(x / 7.0, ft * 1.1), lod);
  let s2 = fl(vec2f(x / 2.9 + 0.3, ft * 2.1 + 0.4), lod + 1.0);
  let s3 = fl(vec2f(x / 17.0 + 0.7, ft * 0.7), max(lod - 1.0, 0.0));
  let s4 = fl(vec2f(x / 11.0 + 0.1, ft * 2.6), lod);
  // fixed strands across the lip
  let strands = lnoise(vec2f(x / 23.0, seed), 0.0).r * 0.6 + lnoise(vec2f(x / 7.0, seed + 0.5), 1.0).g * 0.4;
  // pulses of heavier water travelling down
  let pulse = lnoise(vec2f(x / 30.0, ft * 0.22 + seed), 1.0).g;
  let body = (s1.a - 0.5) * 0.9 + (s2.a - 0.5) * 0.6 + (s3.a - 0.5) * 0.8 + (s4.b - 0.5) * 0.9 + (pulse - 0.5) * 0.9 + 0.55;
  let edgeN = (s3.b - 0.5) * 0.7 + (s1.a - 0.5) * 0.4 + (pulse - 0.5) * 0.6;
  let prof = 1.0 - smoothstep(0.25, 1.0, abs(across) + edgeN);
  // glassy at the lip, aerating and breaking into ropes as it falls
  let aer = smoothstep(0.0, 0.08, d + (s2.a - 0.5) * 0.08);
  let breakup = mix(0.22, 0.55, smoothstep(0.05, 1.0, d)) + layer * 0.14 - hit * 0.25;
  var dens = smoothstep(breakup - 0.15, breakup + 0.3, body * (0.5 + 0.8 * prof) + (strands - 0.5) * 0.9 * aer - (1.0 - prof) * 0.5);
  dens = mix(prof * 0.85, dens, aer);
  var alpha = dens * si.color.g;
  alpha *= smoothstep(0.0, 1.5, softDepth(si)) * (1.0 - smoothstep(0.9, 1.0, d + (s1.a - 0.5) * 0.08));
  alpha *= smoothstep(-0.02, 0.0, d);
  // thin out when seen edge-on
  var N = si.normal; if (dot(N, si.V) < 0.0) { N = -N; }
  alpha *= mix(0.3, 1.0, smoothstep(0.05, 0.45, abs(dot(N, si.V))));
  if (alpha < 0.004) { discard; }

  let sun = waterLight(P + N * 2.0, N, si.fragCoord);
  let Nn = normalize(N + vec3f((s1.x - 0.5) * 1.5, 0.35 + (s4.y - 0.5) * 1.5, (s2.x - 0.5) * 1.5));
  let amb = ambientDiffuse(P, Nn, 0.0);
  let L = world.lightDir.xyz;
  let diff = saturate1(dot(Nn, L) * 0.5 + 0.5);
  let fwd = pow(saturate1(dot(si.V, -L)), 6.0) * 0.6;
  // inner layers sit in the shade of the outer ones; dense cores are brighter than thin veils
  let depthK = mix(0.62, 1.08, saturate1(layer * 1.3));
  let shadeV = (0.45 + 0.7 * saturate1((body - 0.3) * 1.7) * (0.75 + 0.45 * strands)) * depthK * (1.0 + hit * 0.2);
  var white = (sun * (diff + fwd) / PI + amb * 1.05 + landFlash(P, Nn)) * vec3f(0.74, 0.78, 0.81) * shadeV;
  let R = reflect(-si.V, Nn);
  let glass = sampleEnv(normalize(vec3f(R.x, abs(R.y), R.z)), 0.1) * world.skyZenith.w * 0.5 + vec3f(0.02, 0.03, 0.03) * amb;
  var col = mix(glass, white, saturate1(aer * 1.2 + (s2.b - 0.4)));
  col = applyFog(col, P);
  return vec4f(col * alpha, alpha);
}`;

// Foam pool. uv = offset from impact in metres; user = (radius, seed)
export const POOL_SHADE = /* wgsl */`
fn poolShade(si: SurfaceInput, s: Surface) -> vec4f {
  let P = si.worldPos; let t = world.time.x; let r = si.user.x;
  let q = si.uv / r; let d = length(q);
  if (d > 1.0) { discard; }
  let dir = q / max(d, 1e-3);
  let lod = flowLod(si.dist, 8.0);
  // two-phase radial advection
  let ph0 = fract(t * 0.12); let ph1 = fract(t * 0.12 + 0.5);
  let w = abs(ph0 * 2.0 - 1.0);
  let base = si.uv / 9.0;
  let a = fl(base - dir * ph0 * 1.2, lod); let b = fl(base - dir * ph1 * 1.2 + 0.5, lod);
  let c = fl(si.uv / 3.7 - dir * 0.0 + vec2f(t * 0.03, -t * 0.02), lod + 1.0);
  let m = mix(a, b, w);
  let ring = 0.5 + 0.5 * sin(d * 28.0 - t * 3.0 + m.a * 6.0);
  let big = lnoise(si.uv / (r * 1.5) + si.user.y, 1.0).r;
  let amt = (1.0 - smoothstep(0.0, 0.9, d + (m.a - 0.5) * 0.4 + (big - 0.5) * 0.6));
  let pat = m.b * 0.7 + c.b * 0.45 + ring * 0.1;
  var alpha = smoothstep(1.05 - amt * 0.8, 1.45 - amt * 0.8, pat + amt * 0.15) * saturate1(amt * 2.5) * 0.75 * si.color.r;
  alpha *= smoothstep(0.0, 0.5, softDepth(si));
  let sun = waterLight(P + vec3f(0, 0.5, 0), vec3f(0, 1, 0), si.fragCoord);
  let col = applyFog(foamLight(P, vec3f(0, 1, 0), sun, si.fragCoord) * (0.6 + 0.4 * pat), P);
  return vec4f(col * alpha, alpha);
}`;

// Spray and mist billboards.
// instParams = (seed, kind, scale, phase). Instance matrix columns carry: m0.xyz = outward dir*spread, m1.y = rise.
export const MIST_VERT = /* wgsl */`
fn mistVert(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; let M = (*v).model;
  let outv = vec3f(M[0].x, 0.0, M[0].z); let rise = M[1].y; let sidev = vec3f(M[2].x, 0.0, M[2].z);
  let kind = ip.y; let sc = ip.z;
  var life = 11.0;
  if (kind > 2.5) { life = 16.0; } else if (kind > 1.5) { life = 4.5; } else if (kind > 0.5) { life = 2.4; }
  life *= 0.7 + 0.6 * fract(ip.x * 7.13);
  let tt = world.time.x / life + ip.w; let age = fract(tt); let cyc = floor(tt);
  let r = hash33(vec3f(ip.x * 91.7, cyc, kind));
  var p = (*v).origin + sidev * (r.x - 0.5) + outv * (r.y - 0.3) * 0.2;
  let wind = vec3f(world.wind.x, 0.0, world.wind.y) * world.wind.z;
  var size: f32; var alpha: f32; var asp = vec2f(1.0);
  let e = 1.0 - (1.0 - age) * (1.0 - age);
  let curl = vec3f(sin(age * 5.0 + r.x * 20.0), 0.0, cos(age * 4.0 + r.y * 20.0)) * sc * 0.5 * age;
  if (kind < 0.5) {        // rolling mist
    p += outv * e * (0.4 + r.z) + sidev * (r.x - 0.5) * e + vec3f(0, rise * e * (0.3 + r.y), 0) + wind * age * life * 1.5 + curl;
    size = sc * mix(0.45, 1.7, age); alpha = 0.04; asp = vec2f(1.35, 0.85);
  } else if (kind < 1.5) { // thrown spray
    let tt2 = age * life;
    p += outv * tt2 * (0.4 + r.z * 0.8) + vec3f(0, rise * (0.5 + r.y) * tt2 - 4.9 * tt2 * tt2 * 0.6, 0);
    size = sc * mix(0.4, 1.5, age); alpha = 0.16; asp = vec2f(0.9, 1.2);
  } else if (kind < 2.5) { // veil peeling off the falling column
    p += vec3f(0, -rise * age, 0) + outv * age * (0.3 + r.z) + wind * age * 3.0 + curl;
    size = sc * mix(0.5, 1.6, age); alpha = 0.04; asp = vec2f(0.8, 1.5);
  } else {                 // low drift over the water
    p += outv * age * (0.5 + r.z) + sidev * (r.y - 0.5) * age * 1.5 + vec3f(0, rise * r.z, 0) + wind * age * life + curl;
    size = sc * mix(0.6, 1.8, age); alpha = 0.035; asp = vec2f(2.2, 0.55);
  }
  alpha *= smoothstep(0.0, 0.25, age) * (1.0 - smoothstep(0.4, 1.0, age));
  let dist = distance(p, view.camPos.xyz);
  alpha *= smoothstep(size * 0.3, size * 1.5, dist) * land.misc.y;
  let rot = (r.z - 0.5) * 0.5 + age * (r.x - 0.5) * 0.6;
  let c = rot2(rot) * ((*v).localPos.xy * asp);
  (*v).worldPos = p + (view.camRight.xyz * c.x + view.camUp.xyz * c.y) * size;
  // light once per sprite
  let L = world.lightDir.xyz; let V = normalize(view.camPos.xyz - p);
  var sh = 1.0; if (dot(world.lightColor.rgb, vec3f(1.0)) > 1e-4) { sh = sunShadow(p, L, vec2f(0.0)); } else { sh = 0.0; }
  let fwd = pow(saturate1(dot(V, -L)), 5.0);
  let lit = (world.lightColor.rgb * sh * (0.55 + fwd * 1.5) / PI + ambientDiffuse(p, vec3f(0, 1, 0), 0.0)) * 0.85 * (0.9 + 0.12 * (*v).localPos.y);
  (*v).color = vec4f(applyFog(lit, p), alpha);
  (*v).uv = (*v).localPos.xy;
  (*v).user = vec2f(size, r.x * 10.0 + age * 0.25);
  (*v).worldNormal = V;
}`;
export const MIST_SHADE = /* wgsl */`
fn mistShade(si: SurfaceInput, s: Surface) -> vec4f {
  let r = length(si.uv); if (r > 1.0 || si.color.a < 0.002) { discard; }
  let n = lnoise(si.uv * 0.18 + si.user.y, 2.0);
  let n2 = lnoise(si.uv * 0.4 + si.user.y * 1.7 + n.rg * 0.2, 2.0).g;
  let fall = (1.0 - r * r); 
  var a = fall * fall * (0.35 + 1.3 * smoothstep(0.25, 0.8, n.r * 0.65 + n2 * 0.45));
  a *= si.color.a * smoothstep(0.0, si.user.x * 1.2, softDepth(si));
  a = saturate1(a);
  return vec4f(si.color.rgb * a, a);
}`;

// Falls, pools and mist share one transparent pipeline; extra.y selects the kind.
export const FX_CODE = WATER_CODE + FALL_VERT + MIST_VERT + FALL_SHADE + POOL_SHADE + MIST_SHADE;
export const FX_VERT = `fn customVertex(v: ptr<function, VertexData>) {
  let k = (*v).extra.y;
  if (k > 0.75) { mistVert(v); } else if (k < 0.25) { fallVert(v); }
}`;
export const FX_SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let k = si.extra.y;
  if (k > 0.75) { return mistShade(si, s); }
  if (k > 0.25) { return poolShade(si, s); }
  return fallShade(si, s);
}`;
