// Volumetric fog: froxel volume (sun shafts, local lights, drifting mist, interior dust) for the near
// range, analytic continuation beyond it, combined with physical aerial perspective.
import { groups, all } from './common.js';

export const FOGLIB_WGSL = /* wgsl */`
fn fogPhase(mu: f32, g: f32) -> f32 { let g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1.0 + g2 - 2.0 * g * mu, 1e-3), 1.5)); }

// Integrated exponential height fog between two points.
fn heightFogOD(ro: vec3f, rd: vec3f, dist: f32, dens: f32, falloff: f32, base: f32) -> f32 {
  let h0 = ro.y - base;
  let k = rd.y * falloff;
  let a = dens * exp(-clamp(h0, -50.0, 4000.0) * falloff);
  if (abs(k * dist) < 1e-3) { return a * dist; }
  return a * (1.0 - exp(clamp(-k * dist, -80.0, 40.0))) / k;
}

fn rxFogPhase(mu: f32) -> f32 {
  let g = rxP(RX_FOG0).w;
  let p = mix(rxHG(mu, g), rxHG(mu, -0.2), 0.3); return p / (1.0 + p * 1.8);
}
fn rxMistNoise(p: vec3f) -> f32 {
  let w = rxP(RX_FOGWIND).xyz;
  let a = tnoise((p.xz - w.xz) * 0.0011).r;
  let b = tnoise((p.xz - w.xz * 1.7) * 0.0043 + vec2f(p.y * 0.004, 0.3)).g;
  return a * 0.65 + b * 0.35;
}
// Outdoor extinction (1/m) at p. x = total, y = mist share used for shaping.
fn rxFogDensity(p: vec3f, noisy: bool) -> f32 {
  let F0 = rxP(RX_FOG0); let F1 = rxP(RX_FOG1); let F7 = rxP(RX_FOG7);
  var d = F0.x * exp(-clamp(p.y - F0.z, -50.0, 4000.0) * F0.y) + F7.x;
  if (F1.x + F1.z + F7.y > 1e-6) {
    var n = 0.5;
    if (noisy) { n = rxMistNoise(p); }
    let m = mix(1.0, smoothstep(0.28, 0.72, n) * 2.0, F1.w);
    // lake mist hugging the water
    let hl = max(p.y - world.world.x, 0.0);
    let top = F1.y * (0.5 + n);
    d += F1.x * exp(-hl / top) * m;
    // valley mist pooling in hollows of the terrain
    if (F1.z > 1e-6) {
      let t = rxTerrainFar(p.xz);
      let hv = p.y - (t.a + F7.z);
      let pool = saturate1(1.0 - (t.r - t.a) / 60.0);
      d += F1.z * exp(-max(hv, 0.0) / (F7.z * 0.8 + 8.0)) * m * mix(0.35, 1.0, pool) * step(-30.0, p.y - t.r);
    }
    // drifting banks around the high ridges
    if (F7.y > 1e-6) {
      let band = exp(-abs(p.y - F7.w) / 90.0);
      d += F7.y * band * smoothstep(0.45, 0.75, n) * 2.0;
    }
  }
  return d;
}
// Analytic optical depth of the same medium.
fn rxFogOD(ro: vec3f, rd: vec3f, dist: f32) -> f32 {
  let F0 = rxP(RX_FOG0); let F1 = rxP(RX_FOG1); let F7 = rxP(RX_FOG7);
  var od = heightFogOD(ro, rd, dist, F0.x, F0.y, F0.z) + F7.x * dist;
  if (F1.x > 1e-6) {
    let mid = ro + rd * min(dist, 800.0) * 0.6;
    let m = mix(1.0, smoothstep(0.28, 0.72, rxMistNoise(mid)) * 2.0, F1.w * 0.7);
    od += heightFogOD(vec3f(ro.x, max(ro.y, world.world.x), ro.z), rd, min(dist, 4000.0), F1.x * m, 1.0 / F1.y, world.world.x);
  }
  if (F1.z > 1e-6) {
    // two-tap estimate of terrain-following mist
    let L = min(dist, 5000.0);
    var acc = 0.0;
    let nk = i32(rxP(RX_QUAL2).y);
    for (var i = 0; i < nk; i++) {
      let q = ro + rd * L * (0.3 + 0.33 * f32(i));
      let t = rxTerrainFar(q.xz);
      let hv = max(q.y - (t.a + F7.z), 0.0);
      let pool = saturate1(1.0 - (t.r - t.a) / 60.0);
      acc += exp(-hv / (F7.z * 0.8 + 8.0)) * mix(0.35, 1.0, pool);
    }
    let seg = min(L, (F7.z * 0.8 + 8.0) * 3.0 / max(abs(rd.y), 0.02));
    od += F1.z * acc / 3.0 * max(seg, L * 0.3);
  }
  if (F7.y > 1e-6) {
    let L = min(dist, 6000.0);
    let q = ro + rd * L * 0.8;
    od += F7.y * exp(-abs(q.y - F7.w) / 90.0) * smoothstep(0.45, 0.75, rxMistNoise(q)) * 2.0 * min(L, 600.0);
  }
  return od;
}
// Dawn mist glows from every side: a broad multiple-scattering lobe on top of the forward peak.
fn rxMistPhase(mu: f32) -> f32 {
  let g = rxP(RX_FOG11).y;
  return rxFogPhase(mu) + g * (0.09 + 0.12 * pow(saturate1(mu * 0.5 + 0.5), 2.0));
}
fn rxFogLight(rd: vec3f, vis: f32) -> vec3f {
  let F2 = rxP(RX_FOG2); let F6 = rxP(RX_FOG6);
  return (rxP(RX_FOG5).rgb * F2.w + F6.rgb * rxMistPhase(dot(rd, world.lightDir.xyz)) * vis) * F2.rgb;
}
// Gusting sheets in a blizzard: 0 in the clear gaps, 1 inside a gust.
fn rxGust(p: vec3f) -> f32 {
  let wd = normalize(world.wind.xy + vec2f(1e-4, 0.0));
  let q = p - rxP(RX_FOGWIND).xyz * 2.2;
  let a = dot(q.xz, wd); let b = dot(q.xz, vec2f(-wd.y, wd.x));
  let n = textureSampleLevel(gTex3D1, linearRepeat, vec3f(a / 420.0, q.y / 160.0 + a / 900.0, b / 260.0), 1.0);
  let n2 = textureSampleLevel(gTex3D1, linearRepeat, vec3f(a / 130.0, q.y / 50.0, b / 90.0) + n.a * 0.25, 1.0).r;
  return smoothstep(0.4, 0.66, n.r * 0.72 + n2 * 0.28 + (n.a - 0.5) * 0.25);
}
// Analytic fog + cheap aerial perspective for secondary views.
fn rxAerialCheap(rd: vec3f, dist: f32) -> vec4f {
  let A = rxP(RX_ATMO);
  let ext = 0.0000185 * A.z;
  let T = exp(-ext * min(dist, A.y * 1000.0));
  let c = atSkyLUT(normalize(vec3f(rd.x, max(rd.y, 0.03), rd.z)));
  return vec4f(c * (1.0 - T), T);
}
fn rxFogAnalytic(ro: vec3f, rd: vec3f, t0: f32, t1: f32) -> vec4f {
  let dist = max(t1 - t0, 0.0);
  if (dist <= 0.0) { return vec4f(0, 0, 0, 1); }
  let o = ro + rd * t0;
  let T = exp(-rxFogOD(o, rd, dist) * rxP(RX_FOG5).w);
  return vec4f(rxFogLight(rd, rxP(RX_FOG6).w) * (1.0 - T), T);
}
// Valley haze: an art-directed layer that pools between the ridges and separates the castle from the hills.
// FOG8: x density, y scale height, z clear radius around the castle, w start distance
// FOG9: rgb ambient colour, w opacity cap ; FOG10: rgb sunlit colour, w layering
fn rxHaze(ro: vec3f, rd: vec3f, dist: f32, taps: i32) -> vec4f {
  let H = rxP(RX_FOG8);
  if (H.x <= 0.0 || dist <= H.w) { return vec4f(0, 0, 0, 1); }
  let A = rxP(RX_FOG9); let B = rxP(RX_FOG10);
  let t1 = min(dist, 9000.0); let len = t1 - H.w;
  let mu = dot(rd, world.lightDir.xyz);
  let ph = 0.55 + 1.6 * pow(saturate1(mu * 0.5 + 0.5), 4.0) + 0.25 * saturate1(-mu);
  let wind = rxP(RX_FOGWIND).xz;
  var L = vec3f(0.0); var T = 1.0; var tp = H.w;
  for (var i = 0; i < taps; i++) {
    let f = (f32(i) + 1.0) / f32(taps);
    let tn = H.w + len * f * (0.55 + 0.45 * f);
    let ds = tn - tp; let tm = tp + ds * 0.6; tp = tn;
    let q = ro + rd * tm;
    let tr = rxTerrainFar(q.xz);
    let fl = max(tr.a, 0.0);
    let hv = max(q.y - fl, 0.0);
    // clear air over the castle grounds
    let open = smoothstep(H.z * 0.6, H.z * 1.8, length(q.xz - vec2f(40.0, -30.0)));
    let ramp = smoothstep(H.w, H.w * 3.0 + 300.0, tm);
    var d = H.x * (exp(-hv / H.y) + 0.06 * exp(-max(q.y, 0.0) / 600.0)) * mix(0.15, 1.0, open) * ramp;
    // hollows hold more
    d *= mix(1.35, 0.8, saturate1((tr.b - 0.6) / 0.35));
    let lit = smoothstep(-30.0, 60.0, q.y - tr.g);
    if (B.w > 0.0) {
      // drifting strata for dawn mist
      let n = tnoise((q.xz - wind) * 0.0004).r;
      let n2 = tnoise((q.xz - wind * 1.5) * 0.0011 + 0.37).g;
      let bank = smoothstep(0.38, 0.66, n * 0.65 + n2 * 0.35);
      // a second, looser veil riding above the pooled layer
      let v = (hv - 110.0 - (n - 0.5) * 200.0) / 60.0;
      let veil = H.x * 0.7 * exp(-v * v) * smoothstep(0.45, 0.7, n2 * 0.5 + n * 0.5) * open * ramp;
      d = mix(d, d * (0.3 + 1.7 * bank) + veil, B.w);
    }
    let st = exp(-d * ds);
    let c = A.rgb + B.rgb * ph * mix(0.25, 1.0, lit);
    L += T * c * (1.0 - st); T *= st;
  }
  // soft cap so far ridges never wash out completely
  let o = 1.0 - T;
  let k = 1.0 / sqrt(1.0 + o * o / (A.w * A.w));
  return vec4f(L * k, 1.0 - o * k);
}
fn rxOver(a: vec4f, b: vec4f) -> vec4f { return vec4f(a.rgb + b.rgb * a.a, a.a * b.a); } // a in front of b

fn rxFroxelW(z: f32) -> f32 { let F = rxP(RX_FOG3); return log(max(z, F.y) / F.y) / log(F.x / F.y); }
fn rxFroxelZ(w: f32) -> f32 { let F = rxP(RX_FOG3); return F.y * pow(F.x / F.y, w); }
fn rxFroxel(uv: vec2f, z: f32) -> vec4f {
  let n = f32(textureDimensions(rxViewVol).z);
  let w = rxFroxelW(z);
  // slice i stores the integral up to its far edge
  let s = textureSampleLevel(rxViewVol, linearClamp, vec3f(uv, max(w - 0.5 / n, 0.5 / n)), 0.0);
  return mix(vec4f(0, 0, 0, 1), s, saturate1(w * n));
}
fn rxHasFroxel() -> bool { return textureDimensions(rxViewVol).x > 1u; }

fn rxFogFull(camPos: vec3f, p: vec3f) -> vec4f {
  let v = p - camPos; let dist = length(v); let rd = v / max(dist, 1e-4);
  if (rxP(RX_FOG4).w < 0.5) { return vec4f(0, 0, 0, 1); }
  let cam = rxP(RX_CAMROOM);
  let none = vec4f(0, 0, 0, 1);
  let fro = rxHasFroxel();
  var f = none; var ap = none; var t0 = 0.0;
  let apK = smoothstep(20.0, 120.0, dist);
  if (fro) {
    let s = rxScreenUV(p);
    let far = rxP(RX_FOG3).x;
    f = rxFroxel(s.xy, min(s.z, far));
    t0 = far / max(dot(rd, view.camFwd.xyz), 0.05);
    ap = mix(none, atAerial(s.xy, dist), apK * select(1.0, 0.0, cam.w > 0.5));
  } else {
    if (camPos.z < -5000.0) { return none; }
    if (view.info.x == 1u && rd.y > 1e-3 && camPos.y < world.world.x) { t0 = min((world.world.x - camPos.y) / rd.y, dist); }
    ap = mix(none, rxAerialCheap(rd, dist - t0), apK);
  }
  if (dist > t0) { f = rxOver(f, rxFogAnalytic(camPos, rd, t0, dist)); }
  if (!fro && view.info.x != 1u && cam.y > 0.5) { f = mix(f, none, cam.y * (1.0 - smoothstep(30.0, 120.0, dist))); }
  if (cam.w < 0.5) {
    let o = select(camPos, camPos + rd * t0, !fro);
    let hz = rxHaze(vec3f(o.x, max(o.y, world.world.x), o.z), rd, select(dist, dist - t0, !fro), select(3, i32(rxP(RX_FOG11).w), fro));
    ap = rxOver(hz, ap);
  }
  return rxOver(f, ap);
}
fn rxSkyHaze(ro: vec3f, d: vec3f) -> vec4f {
  let k = 1.0 - smoothstep(0.0, 0.18, d.y);
  if (k <= 0.0) { return vec4f(0, 0, 0, 1); }
  return mix(vec4f(0, 0, 0, 1), rxHaze(ro, d, 6000.0, 3), k * 0.6);
}
fn rxSkyDist(rd: vec3f) -> f32 { return mix(9000.0, 3000.0, saturate1(rd.y * 2.0)) * mix(1.0, 0.65, rxP(RX_CLOUD5).z * rxP(RX_CLOUD5).y * saturate1(rd.y * 4.0 + 0.3)); }
fn rxSkyFog(c: vec3f, d: vec3f) -> vec3f {
  if (rxP(RX_FOG4).w < 0.5) { return c; }
  let o = vec3f(view.camPos.x, max(view.camPos.y, world.world.x + 2.0), view.camPos.z);
  var f = rxFogAnalytic(o, d, 0.0, rxSkyDist(d));
  f = rxOver(f, rxSkyHaze(o, d));
  return c * f.a + f.rgb;
}
fn rxSkyFogView(c: vec3f, d: vec3f, frag: vec2f) -> vec3f {
  if (rxP(RX_FOG4).w < 0.5 || rxP(RX_CAMROOM).w > 0.5) { return c; }
  let ro = view.camPos.xyz;
  if (rxHasFroxel()) {
    let far = rxP(RX_FOG3).x;
    var f = rxFroxel(frag * view.viewport.zw, far);
    let tFar = far / max(dot(d, view.camFwd.xyz), 0.05);
    f = rxOver(f, rxFogAnalytic(ro, d, tFar, max(rxSkyDist(d), tFar)));
    f = rxOver(f, rxSkyHaze(ro, d));
    return c * f.a + f.rgb;
  }
  return rxSkyFog(c, d);
}
`;

export const FOG_WGSL = /* wgsl */`
// Opaque main-view surfaces receive fog in a full-screen pass, so custom shaders get it too.
fn fogEval(camPos: vec3f, p: vec3f) -> vec4f {
  if (gMeshPass <= 1u && rxP(RX_FOG4).w > 1.5 && rxHasFroxel()) { return vec4f(0, 0, 0, 1); }
  return rxFogFull(camPos, p);
}
fn applyFog(color: vec3f, p: vec3f) -> vec3f {
  if (world.render.y < 0.5) { return color; }
  let f = fogEval(view.camPos.xyz, p);
  return color * f.a + f.rgb;
}
`;

const K_INJECT = /* wgsl */`
struct FU { a: vec4f, b: vec4f, prevVP: mat4x4f };
@group(1) @binding(0) var<uniform> FU_: FU;
@group(1) @binding(1) var hist: texture_3d<f32>;
@group(1) @binding(2) var outV: texture_storage_3d<rgba16float, write>;

fn fShadow(p: vec3f) -> f32 {
  if (world.shadowParams.w < 0.5) { return 1.0; }
  let n = i32(world.shadowParams.y);
  for (var i = 0; i < n; i++) {
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xyz;
    if (all(abs(q.xy) < vec2f(0.98)) && q.z > 0.0 && q.z < 1.0) {
      return mix(1.0, textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i, q.z - 0.0003), world.lightDir.w);
    }
  }
  return 1.0;
}

@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(outV);
  if (any(id >= dim)) { return; }
  let fd = vec3f(dim);
  let fr = FU_.a.x;
  let j = fract(vec3f(ign(vec2f(id.xy) + f32(id.z) * 7.13), ign(vec2f(id.yx) + 31.7 + f32(id.z) * 3.1), ign(vec2f(id.xy) * 1.37 + f32(id.z) * 11.3)) + fr * vec3f(0.7548777, 0.5698403, 0.618034));
  let uv = (vec2f(id.xy) + 0.5 + (j.xy - 0.5) * 0.8) / fd.xy;
  let z = rxFroxelZ((f32(id.z) + j.z) / fd.z);
  let rd = viewRay(uv);
  let cs = max(dot(rd, view.camFwd.xyz), 0.05);
  let p = view.camPos.xyz + rd * (z / cs);

  let F2 = rxP(RX_FOG2); let F3 = rxP(RX_FOG3); let F4 = rxP(RX_FOG4); let F6 = rxP(RX_FOG6);
  let room = rxRoomAt(p, 0.0);
  var inside = 0.0;
  if (room != 0u) { inside = (1.0 - rxRoomOpen(room) * 0.6) * rxRoomEnclosed(room); }
  let mu = dot(rd, world.lightDir.xyz);

  var ext = 0.0; var L = vec3f(0.0);
  var scatL = 0.0; // scattering coefficient seen by local lights
  let needSun = dot(F6.rgb, vec3f(1.0)) > 1e-5;
  var vis = 1.0;
  if (needSun) { vis = fShadow(p) * rxCloudShadow(p); if (inside < 0.5) { vis *= rxFarShadow(p); } }

  if (inside < 1.0) {
    var d = rxFogDensity(p, true);
    // fine 3D breakup
    let w = rxP(RX_FOGWIND).xyz;
    let n3 = textureSampleLevel(gTex3D1, linearRepeat, (p - w) * vec3f(0.006, 0.012, 0.006), 1.0).r;
    d *= mix(1.0, 0.4 + 1.2 * n3, rxP(RX_FOG1).w * 0.6);
    let F11 = rxP(RX_FOG11);
    if (F11.x > 0.0) {
      let g = rxGust(p);
      let nearK = smoothstep(4.0, 40.0, z);
      d *= mix(1.0, mix(0.5, 0.22 + 1.9 * g * g, nearK), F11.x);
    }
    if (F11.y > 0.0) {
      // stratified dawn mist
      let s = textureSampleLevel(gTex3D1, linearRepeat, (p - w) * vec3f(0.0015, 0.012, 0.0015), 1.0).a;
      d *= mix(1.0, 0.4 + 1.3 * smoothstep(0.25, 0.75, s), F11.y * 0.8);
    }
    d *= (1.0 - inside) * rxP(RX_FOG5).w;
    if (p.y < world.world.x - 1.0) { d = 0.0; }
    // extra scattering medium that only carries shafts, keeping clear air crisp
    let shaft = F4.z * exp(-max(p.y - world.world.x, 0.0) / 250.0) * (1.0 - inside);
    let ph = rxFogPhase(mu);
    L += (rxP(RX_FOG5).rgb * F2.w * d + F6.rgb * vis * (rxMistPhase(mu) * d + ph * shaft)) * F2.rgb;
    ext += d;
    scatL += d + shaft + 0.0015 * (1.0 - inside);
  }
  if (inside > 0.0) {
    let w = rxP(RX_FOGWIND).w;
    let n3 = textureSampleLevel(gTex3D1, linearRepeat, p * 0.05 + vec3f(w * 0.004, -w * 0.002, w * 0.003), 0.0).r;
    let d = F3.w * inside * (0.5 + n3);
    let amb = rxRoom(room, 2u).rgb + rxRoom(room, 5u).rgb;
    let ph = mix(rxHG(mu, 0.55), 0.0796, 0.45);
    let own = FU_.a.w > 0.5 && f32(room) == rxP(RX_CAMROOM).x;
    L += select(F6.rgb * ph * vis * d * F4.y * 0.6 * rxP(RX_CAMROOM).y, vec3f(0.0), own) * vec3f(1.0, 0.95, 0.88) + amb * d * 0.15;
    ext += d * 0.2;
    scatL += d * 0.3;
  }
  // lightning
  let fl = rxP(RX_FLASH);
  if (fl.w > 0.0) {
    let f2 = rxP(RX_FLASH2); let f3 = rxP(RX_FLASH3);
    let q = p - vec3f(f3.x, clamp(p.y, f3.y, fl.y), f3.z);
    L += f2.rgb * fl.w * (ext + 0.0002) * (0.008 + 0.6 / (1.0 + dot(q, q) / 90000.0)) * (1.0 - inside * 0.7);
  }
  // local lights
  if (F3.z > 0.0 && world.counts.x > 0u) {
    let ci = clusterIndex(uv * view.viewport.xy, z);
    let cnt = clusterCount(ci);
    let maxL = u32(FU_.a.z);
    let stride = max(1u, (cnt + maxL - 1u) / maxL);
    let start = u32(j.x * f32(stride) + fr) % stride;
    var acc = vec3f(0.0);
    let cell = z * 2.0 * view.camFwd.w / fd.y;
    for (var i = start; i < cnt; i += stride) {
      let li = clusterGrid[clusterBase(ci) + 1u + i];
      let l = lights[li];
      let dv = l.posRadius.xyz - p; let d2 = dot(dv, dv);
      rxOwnLeak = true;
      var att = lightAttenuation(l, p);
      if (att <= 0.0) { continue; }
      let s2 = d2 + l.color.w * l.color.w + 0.01;
      att *= s2 / (s2 + 0.3 + cell * cell * 2.0);
      let lr = u32(rxBuf[RX_LIGHT_BASE + li].x);
      att *= rxLeak(lr, room);
      acc += l.color.rgb * att * l.extra.z * mix(0.0796, rxHG(dot(rd, dv * inverseSqrt(max(d2, 1e-8))), 0.4), 0.5);
    }
    acc = acc * f32(stride);
    L += min(acc, vec3f(40.0)) * scatL * F3.z;
  }
  var cur = vec4f(L, ext);
  // temporal reprojection
  if (FU_.a.y < 1.0) {
    let cuv = (vec2f(id.xy) + 0.5) / fd.xy;
    let cz = rxFroxelZ((f32(id.z) + 0.5) / fd.z);
    let crd = viewRay(cuv);
    let cp = view.camPos.xyz + crd * (cz / max(dot(crd, view.camFwd.xyz), 0.05));
    let pc = FU_.prevVP * vec4f(cp, 1.0);
    if (pc.w > 0.0) {
      let q = vec3f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5, rxFroxelW(pc.w));
      if (all(q > vec3f(0.0)) && all(q < vec3f(1.0))) { cur = mix(textureSampleLevel(hist, linearClamp, q, 0.0), cur, FU_.a.y); }
    }
  }
  textureStore(outV, id, cur);
}`;

const K_INTEGRATE = /* wgsl */`
@group(1) @binding(0) var src: texture_3d<f32>;
@group(1) @binding(1) var outV: texture_storage_3d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(outV);
  if (any(id.xy >= dim.xy)) { return; }
  let rd = viewRay((vec2f(id.xy) + 0.5) / vec2f(dim.xy));
  let k = 1.0 / max(dot(rd, view.camFwd.xyz), 0.05);
  var L = vec3f(0.0); var T = 1.0; var z0 = 0.0;
  for (var i = 0u; i < dim.z; i++) {
    let z1 = rxFroxelZ(f32(i + 1u) / f32(dim.z));
    let ds = (z1 - z0) * k; z0 = z1;
    let s = textureLoad(src, vec3u(id.xy, i), 0);
    let x = s.a * ds; let st = exp(-x);
    let integ = select((1.0 - st) / max(x, 1e-4), 1.0 - 0.5 * x, x < 1e-3);
    L += T * s.rgb * ds * integ;
    T *= st;
    textureStore(outV, vec3u(id.xy, i), vec4f(min(L, vec3f(1000.0)), T));
  }
}`;

// Half-resolution raymarched key-light shafts for interiors, sharper than the froxel grid.
const SHAFT_C = /* wgsl */`
struct HU { a: vec4f, prevVP: mat4x4f }; // w, h, frame, reset
@group(1) @binding(0) var<uniform> H: HU;
@group(1) @binding(1) var depthT: texture_depth_2d;
fn hShadow(p: vec3f) -> f32 {
  let n = min(i32(world.shadowParams.y), 3);
  for (var i = 0; i < n; i++) {
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xyz;
    if (all(abs(q.xy) < vec2f(0.98)) && q.z > 0.0 && q.z < 1.0) {
      return textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i, q.z - 0.0002);
    }
  }
  return 0.0;
}
`;
const K_SHAFT = SHAFT_C + /* wgsl */`
@group(1) @binding(2) var hist: texture_2d<f32>;
@group(1) @binding(3) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= H.a.xy)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / H.a.xy;
  let fd = vec2f(textureDimensions(depthT));
  let d = textureLoad(depthT, vec2i(uv * fd), 0);
  let rd = viewRay(uv);
  let cs = max(dot(rd, view.camFwd.xyz), 0.05);
  let dist = select(80.0, min(linearDepth(d) / cs, 90.0), d > 0.0);
  let ro = view.camPos.xyz;
  let room = u32(rxP(RX_CAMROOM).x);
  let j = fract(ign(vec2f(id.xy)) + H.a.z * 0.618034);
  let n = 28; let ds = dist / f32(n);
  let t = rxP(RX_FOGWIND).w;
  var acc = 0.0;
  for (var i = 0; i < n; i++) {
    let p = ro + rd * ((f32(i) + j) * ds);
    let v = hShadow(p);
    if (v > 0.0 && rxRoomSDF(room, p) < 0.5) {
      let nz = textureSampleLevel(gTex3D1, linearRepeat, p * 0.045 + vec3f(t * 0.004, -t * 0.002, t * 0.003), 0.0).r;
      acc += v * (0.55 + 0.9 * nz);
    }
  }
  acc *= ds * rxCloudShadow(ro);
  // thin beams read crisply; a fully sunlit volume saturates instead of whiting out
  acc = 14.0 * (1.0 - exp(-acc / 14.0));
  let mu = dot(rd, world.lightDir.xyz);
  let ph = mix(rxHG(mu, 0.6), 0.0796, 0.5);
  var c = rxP(RX_FOG6).rgb * ph * acc * rxP(RX_FOG3).w * rxP(RX_FOG4).y * vec3f(1.0, 0.95, 0.88);
  if (H.a.w < 0.5) {
    let pc = H.prevVP * vec4f(ro + rd * dist, 1.0);
    let puv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
    if (pc.w > 0.0 && all(puv > vec2f(0.0)) && all(puv < vec2f(1.0))) {
      let h = textureSampleLevel(hist, linearClamp, puv, 0.0);
      if (abs(h.a - dist) < dist * 0.1 + 0.3) { c = mix(h.rgb, c, 0.12); }
    }
  }
  textureStore(outT, id.xy, vec4f(c, dist));
}`;

const F_COMP = /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;
@group(1) @binding(1) var normT: texture_2d<f32>;
@group(1) @binding(2) var shaftT: texture_2d<f32>;
fn shafts(uv: vec2f, dist: f32) -> vec3f {
  let dim = vec2f(textureDimensions(shaftT));
  if (dim.x <= 1.0) { return vec3f(0.0); }
  var acc = vec3f(0.0); var ws = 0.0;
  let dd = min(dist, 90.0);
  for (var k = 0; k < 4; k++) {
    let o = (vec2f(f32(k & 1), f32(k >> 1)) - 0.5) * 1.5 / dim;
    let s = textureSampleLevel(shaftT, linearClamp, uv + o, 0.0);
    let w = 1.0 / (0.02 + abs(s.a - dd) / (dd + 0.5));
    acc += s.rgb * w; ws += w;
  }
  return acc / ws;
}
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let d = textureLoad(depthT, px, 0);
  if (d <= 0.0) { discard; }
  let p = worldFromDepth(i.uv, d);
  let sh = shafts(i.uv, distance(p, view.camPos.xyz));
  if (textureLoad(normT, px, 0).w < 0.0) { return vec4f(sh, 0.0); }
  let f = rxFogFull(view.camPos.xyz, p);
  return vec4f(f.rgb + sh, 1.0 - f.a);
}`;

export async function createFog(kit, lib) {
  const { r, gpu } = kit;
  const [kI, kG, fC, kH] = await Promise.all([
    kit.kernel('fog.inject', K_INJECT, ['u', '3', 'W:rgba16float'], { lib }),
    kit.kernel('fog.integrate', K_INTEGRATE, ['3', 'W:rgba16float'], { lib }),
    kit.fullscreen('fog.comp', F_COMP, ['d', 't', 't'], { lib, blend: kit.ctx.BLEND.premult }),
    kit.kernel('fog.shafts', K_SHAFT, ['u', 'd', 't', 'w:rgba16float'], { lib }),
  ]);
  if (!all(kI, kG, fC, kH)) return null;
  const U = kit.ubo('fogU', 24), HU = kit.ubo('shaftU', 20);
  let S = null, frame = 0, age = 0, HS = null, hAge = 0, shafts = false;
  const prev = new Float32Array(16);
  const api = {
    res: [160, 90, 64], maxLights: 12,
    reset() { age = 0; hAge = 0; },
    prepare(view, fast, wantShafts) {
      const key = api.res.join();
      if (!S || S.key !== key) {
        if (S) S.tex.forEach((t) => t.destroy());
        const [w, h, d] = api.res;
        const mk = (l) => kit.tex(l, w, h, 'rgba16float', { d });
        const a = mk('fogA'), b = mk('fogB'), o = mk('fogOut');
        S = { key, w, h, d, tex: [a, b, o], i: 0,
          gI: [kI.bind(U.buf, a.view, b.view), kI.bind(U.buf, b.view, a.view)],
          gG: [kG.bind(b.view, o.view), kG.bind(a.view, o.view)] };
        r.setExtResource('rxViewVol', o.view, view); age = 0;
      }
      if (!HS || HS.ver !== view.version) {
        if (HS) { HS.a.destroy(); HS.b.destroy(); }
        const w = Math.max(8, view.width >> 1), h = Math.max(8, view.height >> 1);
        const a = kit.tex('shaftA', w, h), b = kit.tex('shaftB', w, h);
        HS = { ver: view.version, w, h, a, b, g: kH.bind(HU.buf, view.depthView, b.view, a.view),
          c0: fC.bind(view.depthView, view.normalView, r.dummy.clear), c1: fC.bind(view.depthView, view.normalView, a.view) };
        hAge = 0;
      }
      if (wantShafts && !shafts) hAge = 0;
      shafts = !!wantShafts;
      const blend = age === 0 ? 1 : Math.max(fast ? 0.4 : 0.08, 1 / (age + 1));
      U.data.set([frame % 1024, blend, api.maxLights, shafts ? 1 : 0, 0, 0, 0, 0]);
      U.data.set(prev, 8); U.upload();
      if (shafts) { HU.data.set([HS.w, HS.h, frame % 1024, hAge === 0 ? 1 : 0]); HU.data.set(prev, 4); HU.upload(); }
    },
    run(enc, view) {
      const g0 = r.extBindGroup(view, ['rxViewVol', 'rxViewA', 'rxViewB', 'gTex0']);
      const p = gpu.beginComputePass(enc, 'rx.fog');
      kI.run(p, S.gI[S.i], groups(S.w, 4), groups(S.h, 4), groups(S.d, 4), g0);
      kG.run(p, S.gG[S.i], groups(S.w), groups(S.h), 1, g0);
      p.end();
      S.i ^= 1; frame++; age++; prev.set(view.viewProj);
    },
    traceShafts(enc, view) {
      if (!shafts) return;
      const p = gpu.beginComputePass(enc, 'rx.shafts');
      kH.run(p, HS.g, groups(HS.w), groups(HS.h), 1, r.extBindGroup(view, ['rxViewA', 'rxViewB', 'gTex0']));
      p.end();
      enc.copyTextureToTexture({ texture: HS.a }, { texture: HS.b }, [HS.w, HS.h]); hAge++;
    },
    composite(enc, view) { fC.draw(enc, view.colorView, shafts ? HS.c1 : HS.c0, { g0: view.globalBG, load: 'load', label: 'rx.fogComp' }); },
    disable(view) { if (S) { S.tex.forEach((t) => t.destroy()); S = null; r.setExtResource('rxViewVol', null, view); } },
  };
  return api;
}
