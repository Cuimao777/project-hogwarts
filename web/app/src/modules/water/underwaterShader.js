import { OPTICS_WGSL } from './optics.js';

// Pass 1 (afterSky): relight submerged opaque geometry — downwelling attenuation, caustics, lakebed detail.
export const BED_SPEC = ['t', 'd', 't'];
export const BED_WGSL = OPTICS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkC: texture_2d<f32>;
@group(2) @binding(1) var lkD: texture_depth_2d;
@group(2) @binding(2) var lkNm: texture_2d<f32>;

@fragment fn lkFs(i: LkFS) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let src = textureLoad(lkC, px, 0);
  let d = textureLoad(lkD, px, 0);
  if (d <= 0.0) { return src; }
  let P = worldFromDepth(i.uv, d);
  let depth = lkU.time.z - P.y;
  if (depth <= 0.0) { return src; }
  let cam = view.camPos.xyz;
  let dist = distance(P, cam);
  if (lkU.counts.w > 0.5 && lkInDry(P)) { return src; }
  if (lkU.counts.z > 0.5 && dist < 120.0 && depth < 1.5 && lkInHullI(P, 0.006)) { return src; }
  let fd = lkField(P.xz);
  let harb = lkHarbourShelter(P.xz);
  // geometry buried under land (caves, cellars) is not in the lake
  if (harb <= 0.0 && fd.x > 6.0 && fd.y < -12.0) { return src; }
  let nt = textureLoad(lkNm, px, 0);
  if (abs(nt.w - 0.671875) < 0.002) { return src; }
  var N = nt.xyz; if (dot(N, N) < 0.1) { N = vec3f(0, 1, 0); } N = normalize(N);
  var c = src.rgb;

  // remove aerial fog that the forward pass applied, so it is not tinted twice
  let fpw = dist * 2.0 * view.camFwd.w * view.viewport.w;

  // lakebed micro detail on terrain-like pixels
  let mine = abs(nt.w - 0.6875) < 0.002;
  let onBed = select((1.0 - smoothstep(1.0, 2.5, abs(P.y - lkU.time.z - fd.x))) * smoothstep(0.6, 0.8, N.y) * (1.0 - harb), 0.0, mine);
  let under = lkU.cam.w > 0.5;
  var bedMix = 0.0; var bedAlb = vec3f(0.0); var Nb = N; var relit = vec3f(0.0);
  if (onBed > 0.01 && dist < 120.0 && lkU.misc2.x > 0.0) {
    let fade = onBed * (1.0 - smoothstep(50.0, 120.0, dist)) * lkU.misc2.x;
    let lod = log2(max(fpw * 1024.0 / 2.6, 1.0));
    let m = lkBake(P.xz / 37.0, 1, 2.0);
    let m2 = lkBake(P.xz / 7.0, 1, max(lod - 1.5, 0.0));
    let e = 1.5 / 1024.0 * exp2(lod);
    let puv = P.xz / 2.6;
    let peb = lkBake(puv, 2, lod);
    let px1 = lkBake(puv + vec2f(e, 0.0), 2, lod).x; let pz1 = lkBake(puv + vec2f(0.0, e), 2, lod).x;
    let peb2 = lkBake(P.xz / 7.3 + 0.3, 2, max(lod - 1.5, 0.0));
    let ruv = (P.xz + (m.rg - 0.5) * 6.0) / 6.0; let rl = max(lod - 1.2, 0.0);
    let rip = lkBake(ruv, 3, rl).b; let rz1 = lkBake(ruv + vec2f(0.0, 0.006), 3, rl).b;
    let stony = smoothstep(0.45, 0.62, m.r + (m2.r - 0.5) * 0.3 + (1.0 - smoothstep(0.5, 5.0, depth)) * 0.4 - smoothstep(12.0, 35.0, depth) * 0.25);
    let ripK = (1.0 - stony) * (1.0 - smoothstep(8.0, 25.0, depth)) * smoothstep(0.3, 0.6, m.b);
    // silt
    var silt = mix(vec3f(0.17, 0.14, 0.10), vec3f(0.12, 0.105, 0.08), smoothstep(4.0, 30.0, depth));
    silt *= (0.7 + 0.6 * m2.b) * (0.9 + 0.2 * peb.w) * (1.0 + (rip - 0.5) * 0.35 * ripK);
    silt = mix(silt, vec3f(0.07, 0.085, 0.04), smoothstep(0.5, 0.7, m.g + (m2.g - 0.5) * 0.5) * 0.7);
    // shingle
    var stone = mix(vec3f(0.10, 0.095, 0.09), vec3f(0.26, 0.23, 0.19), peb.y);
    stone = mix(stone, vec3f(0.16, 0.11, 0.07), smoothstep(0.7, 0.9, fract(peb.y * 7.0)));
    stone *= mix(0.3, 1.0, peb.z) * (0.75 + 0.5 * peb2.x) * (0.85 + 0.3 * peb.w);
    bedAlb = mix(silt, stone, stony);
    let gs = vec2f(px1 - peb.x, pz1 - peb.x) / (e * 2.6) * 0.035;
    let gr = vec2f(0.0, (rz1 - rip) / 0.036 * 0.02) * ripK;
    let gg = mix(gr, gs, stony);
    Nb = normalize(N - vec3f(gg.x, 0.0, gg.y) * fade);
    bedMix = fade * select(0.5, 0.9, under);
  }

  let Lw = lkU.lightDirW.xyz;
  let down = lkDown(depth);
  let keyF = lkU.light.w;
  var vis = 1.0;
  if (keyF > 0.02 && dist < 200.0) { vis = sunShadow(P, N, i.pos.xy) * lkHorizon(P.xz); }
  if (bedMix > 0.0) {
    let ao = textureSampleLevel(aoTex, linearClamp, i.uv, 0.0).r;
    relit = bedAlb * (lkU.amb.rgb * ao * (0.6 + 0.4 * Nb.y) + world.lightColor.rgb * (max(dot(Nb, Lw), 0.0) * vis / PI));
    c = mix(c, relit * select(0.8, lkU.misc2.y, under), bedMix);
  }
  // caustics
  var caus = vec3f(1.0);
  let cs = lkU.scatter.w * smoothstep(0.0, 0.6, depth) * (1.0 - smoothstep(14.0, 40.0, depth)) * (1.0 - smoothstep(50.0, 120.0, dist));
  if (cs > 0.01) {
    let facing = saturate(dot(N, Lw) * 1.2 + 0.1);
    let lod = log2(max(fpw * 512.0 / 5.3, 1.0));
    let cc = lkCaustic(P, lod);
    let broad = textureSampleLevel(lkCaustT, linearRepeat, lkSun2Surf(P) / 23.0, 1, 2.0).r;
    let patchy = 0.45 + 0.75 * smoothstep(0.3, 0.7, lkBake(P.xz / 53.0, 1, 3.0).g);
    let k = saturate(cs * facing * vis * patchy);
    caus = mix(vec3f(1.0), clamp(0.3 + cc * (0.65 + 0.35 * broad), vec3f(0.0), vec3f(4.0)), k);
  }
  // The forward renderer lit this as if in air. Replace with underwater illumination.
  let shade = mix(1.0, 0.55 + 0.45 * saturate(N.y * 0.5 + 0.5), 0.5 * (1.0 - keyF));
  var lit = c * down * caus * shade;
  // keep emissive / locally lit things readable: estimate the share owed to local lights
  if (lkU.cam.w > 0.5) {
    let vz = dot(P - cam, view.camFwd.xyz);
    let ci = clusterIndex(i.pos.xy, vz); let cnt = min(clusterCount(ci), 16u);
    var loc = vec3f(0.0);
    for (var k = 0u; k < cnt; k++) {
      let l = clusterLight(ci, k);
      if (l.posRadius.y > lkU.time.z + 0.5) { continue; }
      if (lkU.cam.w > 2.5 && lkInDry(l.posRadius.xyz)) { continue; }
      let at = lightAttenuation(l, P);
      if (at > 0.0) { loc += l.color.rgb * at * (0.35 + 0.65 * saturate(dot(N, normalize(l.posRadius.xyz - P)) * 0.8 + 0.2)); }
    }
    if (dot(loc, loc) > 0.0) {
      let sunE = luminance(world.lightColor.rgb) * (0.3 + 0.7 * saturate(dot(N, world.lightDir.xyz))) * vis / PI + luminance(lkU.amb.rgb);
      let le = luminance(loc) / PI;
      let share = smoothstep(0.0, 0.8, le / (sunE + le + 1e-5));
      lit = mix(lit, src.rgb, share * (1.0 - bedMix)) + bedAlb * loc / PI * bedMix;
    }
    // lamplight of the ruins pooling on the silt and weed
    if (lkU.village.w > 0.0 && distance(P.xz, lkU.village.xy) < lkU.village.z * 2.2) {
      var pool = vec3f(0.0);
      let ng = i32(lkU.counts2.x);
      for (var k = 0; k < ng; k++) {
        let a = lkU.glints[k * 2]; let dv = a.xyz - P; let d2 = dot(dv, dv);
        if (d2 > 200.0) { continue; }
        let w = 1.0 - d2 / 200.0;
        pool += lkU.glints[k * 2 + 1].rgb * (w * w / (d2 + 1.5)) * saturate(dot(Nb, dv * inverseSqrt(d2 + 1e-3)) * 0.75 + 0.25);
      }
      let alb = mix(vec3f(0.12), bedAlb, bedMix);
      lit += alb * pool / PI * lkU.misc3.z;
    }
    let mood = lkU.look.y;
    if (mood > 0.0) {
      let q = P.xz + lkU.lightDirW.xz * 20.0;
      let pn = lkBake(q / 90.0 + lkU.drift.xy * 0.0005, 1, 4.0).r * 0.7 + lkBake(q / 31.0 - lkU.drift.xy * 0.001, 1, 4.0).g * 0.3;
      let pool = mix(0.5, 1.3, smoothstep(0.36, 0.66, pn));
      let grey = vec3f(luminance(lit)) * vec3f(0.85, 1.0, 1.08);
      lit = mix(lit, mix(lit, grey, 0.55) * pool, mood);
    }
    lit *= lkU.misc2.z;
  }
  lit *= 1.0 - harb * 0.6;
  let w = smoothstep(0.0, 0.25, depth);
  return vec4f(mix(src.rgb, lit, w), src.a);
}`;

// Pass 2: light shafts at reduced resolution.
export const RAYS_SPEC = ['d'];
export const RAYS_WGSL = OPTICS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkD: texture_depth_2d;

fn lkShaft(p: vec3f) -> f32 {
  let q = lkSun2Surf(p);
  let a = textureSampleLevel(lkCaustT, linearRepeat, q / 14.0, 1, 3.0).r;
  let b = lkBake(q / 41.0 + lkU.drift.xy * 0.002, 1, 3.0).a;
  let c = textureSampleLevel(lkCaustT, linearRepeat, q / 6.1, 0, 4.5).r;
  let s = smoothstep(0.9, 2.2, a) * 1.6 + smoothstep(1.1, 2.4, c) * 0.5;
  return s * smoothstep(0.35, 0.95, b) * 1.6;
}

@fragment fn lkFs(i: LkFS) -> @location(0) vec4f {
  let dim = vec2f(textureDimensions(lkD));
  let d = textureLoad(lkD, vec2i(min(i.uv * dim, dim - 1.0)), 0);
  let rd = viewRay(i.uv);
  let cam = view.camPos.xyz;
  var tEnd = 1e5;
  if (d > 0.0) { tEnd = linearDepth(d) / max(dot(rd, view.camFwd.xyz), 1e-3); }
  var t0 = 0.0;
  if (lkU.cam.w > 2.5) { t0 = lkDryExit(cam, rd); if (t0 >= tEnd) { return vec4f(0.0, 0.0, 0.0, tEnd); } }
  let ro = cam + rd * t0;
  if (rd.y > 1e-3) { tEnd = min(tEnd, t0 + max(lkU.time.z - ro.y, 0.0) / rd.y + 0.5); }
  let len = min(tEnd - t0, 48.0);
  let n = 32;
  let j = ign(i.pos.xy);
  var acc = vec3f(0.0);
  let ext = lkU.ext.rgb;
  let Lw = lkU.lightDirW.xyz;
  for (var k = 0; k < n; k++) {
    let u = (f32(k) + j) / f32(n);
    let s = u * len; let ds = len / f32(n);
    let p = ro + rd * s;
    let dep = lkU.time.z - p.y;
    if (dep < 0.0) { continue; }
    var v = lkShaft(p);
    if (v > 0.001) {
      let ci = cascadeIndex(p);
      if (ci >= 0) { let q = (world.shadowMats[ci] * vec4f(p, 1.0)).xyz; v *= textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), ci, q.z - 0.0005); }
      acc += v * lkDown(dep) * exp(-ext * s) * ds * exp(-dep * 0.04);
    }
  }
  let mu = dot(rd, Lw);
  let ph = 0.25 + lkHG(mu, 0.55) * 5.0;
  let hz = lkHorizon(ro.xz);
  return vec4f(acc * hz * ph * world.lightColor.rgb * ext * lkU.scatW.rgb * lkU.lightDirW.w, min(tEnd, 60000.0));
}`;

export const BLUR_WGSL = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> dir: vec4f;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let c = textureSampleLevel(src, smp, i.uv, 0.0);
  var acc = c.rgb; var ws = 1.0;
  for (var k = 1; k <= 4; k++) {
    let g = exp(-f32(k * k) / 8.0);
    for (var s = -1; s <= 1; s += 2) {
      let t = textureSampleLevel(src, smp, i.uv + dir.xy * f32(k * s), 0.0);
      let w = g / (1.0 + 8.0 * abs(t.a - c.a) / max(c.a, 1.0));
      acc += t.rgb * w; ws += w;
    }
  }
  return vec4f(acc / ws, c.a);
}`;

// Pass 3: composite absorption, in-scattering, shafts, meniscus.
export const COMP_SPEC = ['t', 'd', 't', 't', 't'];
export const COMP_WGSL = OPTICS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkC: texture_2d<f32>;
@group(2) @binding(1) var lkD: texture_depth_2d;
@group(2) @binding(2) var lkRays: texture_2d<f32>;
@group(2) @binding(3) var lkMask: texture_2d<f32>;
@group(2) @binding(4) var lkNm: texture_2d<f32>;

// Dancing light thrown into the room through submerged windows.
fn lkWindowCaustics(src: vec3f, P: vec3f, px: vec2i) -> vec3f {
  let k = lkU.misc3.x;
  if (k <= 0.0) { return src; }
  let N = normalize(textureLoad(lkNm, px, 0).xyz + vec3f(0, 1e-4, 0));
  var acc = 0.0;
  let n = i32(lkU.counts2.z);
  for (var w = 0; w < n; w++) {
    let a = lkU.wins[w * 2]; let b = lkU.wins[w * 2 + 1];
    let nrm = vec3f(b.x, 0.0, b.y);
    let r = P - a.xyz; let inward = -dot(r, nrm);
    if (inward < -0.5 || inward > 16.0) { continue; }
    let side = vec3f(-nrm.z, 0.0, nrm.x);
    let sx = dot(r, side);
    let spread = 1.0 + inward * 0.35;
    let ex = abs(sx) / (a.w * 0.5 * spread + 0.3); let ey = abs(r.y - inward * 0.12) / (b.z * 0.5 * spread + 0.6);
    let m = (1.0 - smoothstep(0.6, 1.5, max(ex, ey))) * exp(-inward * 0.16);
    if (m < 0.01) { continue; }
    let f = saturate(dot(N, normalize(a.xyz - P)) * 0.7 + 0.3);
    let q = vec2f(sx, r.y + inward * 0.7) / 4.0;
    let c = textureSampleLevel(lkCaustT, linearRepeat, q, 0, 1.0 + inward * 0.15).r;
    acc += m * f * c * b.w;
  }
  let lum = clamp(src, vec3f(0.0), vec3f(2.0));
  return src + (lum * 1.5 + vec3f(0.004)) * vec3f(0.35, 1.0, 0.7) * acc * k;
}

fn lkRaysUp(uv: vec2f, z: f32) -> vec3f {
  let dim = vec2f(textureDimensions(lkRays));
  var acc = vec3f(0.0); var ws = 0.0;
  for (var k = 0; k < 4; k++) {
    let o = (vec2f(f32(k & 1), f32(k >> 1u)) - 0.5) * 1.5 / dim;
    let s = textureSampleLevel(lkRays, linearClamp, uv + o, 0.0);
    let w = 1.0 / (0.1 + abs(s.a - z) / max(z, 1.0));
    acc += s.rgb * w; ws += w;
  }
  return acc / ws;
}

@fragment fn lkFs(i: LkFS) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  var src = textureLoad(lkC, px, 0).rgb;
  let mode = lkU.cam.w;
  let rd = viewRay(i.uv);
  let cam = view.camPos.xyz;
  let d = textureLoad(lkD, px, 0);
  var tEnd = select(1e5, linearDepth(d) / max(dot(rd, view.camFwd.xyz), 1e-3), d > 0.0);

  var under = 1.0; var men = 0.0;
  if (mode > 1.5 && mode < 2.5) {
    let u = lkUnderAt(i.uv);
    let wpx = lkU.misc.y * view.camFwd.w * 2.0 * view.viewport.w; // metres per pixel on the near plane
    let x = u / wpx;
    under = smoothstep(-1.0, 1.0, x);
    men = exp(-abs(x) / 5.0) ;
    let band = exp(-abs(x - 3.0) / 9.0);
    if (band > 0.01) {
      let o = vec2f(0.0, -sign(x - 3.0) * band * 14.0) * view.viewport.zw;
      src = textureSampleLevel(lkC, linearClamp, i.uv + o, 0.0).rgb;
    }
    if (under <= 0.0 && men < 0.01) { return vec4f(src, 1.0); }
  }
  var t0 = 0.0;
  if (mode > 2.5) {
    t0 = lkDryExit(cam, rd);
    let P = cam + rd * min(tEnd, 5000.0);
    if (tEnd <= t0 + 0.02 || (d > 0.0 && lkInDry(P))) { return vec4f(lkWindowCaustics(src, P, px), 1.0); }
  }
  let ro = cam + rd * t0;
  var len = tEnd - t0;
  if (d <= 0.0 || len > 4000.0) {
    len = 4000.0;
    if (rd.y > 1e-3) { len = min(len, max(lkU.time.z - ro.y, 0.0) / rd.y); }
  }
  let ext = lkU.ext.rgb;
  let T = exp(-ext * len);
  var ins = lkInscatter(ro, rd, len) * lkPhaseW(rd);
  ins *= 1.0 - lkU.misc.x * 0.85;
  // slow drifting turbidity variation
  let tq = ro + rd * min(len, 12.0);
  let tv = tnoise3(tq * 0.02 + vec3f(lkU.time.x * 0.004, 0.0, 0.0)).r;
  ins *= 0.85 + 0.3 * tv;
  var Tm = T;
  let mood = lkU.look.y;
  if (mood > 0.0) {
    // In the deeps light comes from far overhead: the murk brightens upward and sinks to black
    // below and in the distance. Drifting banks of silt give it body.
    let up = smoothstep(-0.45, 0.75, rd.y);
    let grad = mix(0.35, 1.9, up * up * (3.0 - 2.0 * up) * 0.6 + up * 0.4);
    let tq2 = ro + rd * min(len, 28.0);
    let bank = tnoise3(tq2 * vec3f(0.012, 0.03, 0.012) + vec3f(lkU.time.x * 0.003, 0.0, 0.002)).g;
    let fall = mix(1.0, 0.6, smoothstep(25.0, 110.0, len) * (1.0 - up));
    let deepC = mix(ins, vec3f(luminance(ins)) * vec3f(0.78, 1.0, 1.15), 0.6);
    ins = mix(ins, deepC * grad * fall * (0.7 + 0.6 * bank), mood);
    // low-lying silt haze
    let hAbove = (ro.y + rd.y * min(len, 60.0)) - (lkU.time.z + lkField(ro.xz + rd.xz * min(len, 60.0)).x);
    let haze = exp(-max(hAbove, 0.0) / 3.0) * (1.0 - exp(-len / 30.0)) * mood;
    Tm *= 1.0 - haze * 0.35;
    ins += deepC * haze * 0.25;
  }
  // faint cold glow hanging over the drowned village, behind the idol
  if (lkU.village.w > 0.0) {
    let vc = vec3f(lkU.village.x, lkU.misc2.w + 6.0, lkU.village.y);
    let tc = clamp(dot(vc - ro, rd), 0.0, len);
    let dv = length((ro + rd * tc - vc) * vec3f(1.0, 1.3, 1.0));
    let rr = lkU.village.z * 0.45;
    ins += vec3f(0.30, 0.55, 0.62) * exp(-dv * dv / (rr * rr)) * lkU.village.w * (1.0 - exp(-len * 0.04));
  }
  var col = src * Tm + ins;
  if (lkU.lightDirW.w > 0.0) { col += lkRaysUp(i.uv, min(tEnd, 60000.0)); }

  // in-scattering from nearby local lights under water
  let ng = i32(lkU.counts2.x);
  for (var k = 0; k < ng; k++) {
    let a = lkU.glints[k * 2];
    if (a.y > lkU.time.z + 0.2) { continue; }
    let c = lkU.glints[k * 2 + 1];
    let tc = dot(a.xyz - ro, rd);
    let h = max(length(a.xyz - ro - rd * tc), 0.6);
    let I = (atan((len - tc) / h) - atan(-tc / h)) / h;
    col += c.rgb * I * ext * mix(lkU.scatW.rgb, vec3f(0.06), 0.6) * 1.1 * exp(-ext * max(tc, 0.0)) * exp(-h * 0.15);
  }

  if (mode > 2.5) {
    col = col * lkU.scatW.w;
  } else {
    col *= lkU.tune2.x;
  }
  if (mode > 1.5 && mode < 2.5) {
    col = mix(src, col, under);
    col = col * (1.0 - men * 0.55) + men * 0.04 * lkU.amb.rgb;
  }
  return vec4f(col, 1.0);
}`;
