// Surface response to season, moss, wetness, puddles, snow accumulation and footprints.
export const WEATHER_WGSL = /* wgsl */`
fn seasonTint(alb: vec3f, amount: f32, rnd: f32, rnd2: f32) -> vec3f {
  let w = world.seasonW;
  let l = luminance(alb);
  let spring = alb * vec3f(1.05, 1.3, 0.8) + vec3f(0.01, 0.02, 0.0);
  let summer = alb * vec3f(0.9, 1.05, 0.85);
  var autumn = mix(vec3f(0.62, 0.20, 0.03), vec3f(0.75, 0.48, 0.06), rnd2);
  autumn = mix(autumn, vec3f(0.42, 0.07, 0.03), smoothstep(0.6, 0.9, rnd));
  autumn *= clamp(l * 3.2, 0.3, 0.9); autumn = mix(vec3f(luminance(autumn)), autumn, 0.8);
  // individual trees turn at slightly different times
  let turn = saturate1(w.z * 1.6 - rnd * 0.6 + 0.1 * w.z);
  let winter = mix(vec3f(l), vec3f(0.16, 0.12, 0.09), 0.7) * 0.8;
  var c = (spring * w.x + summer * w.y + alb * w.z + winter * w.w);
  c = mix(c, autumn, turn * step(0.001, w.z));
  return mix(alb, c, amount);
}
// Footprint field: x = depression 0..1, y = raised rim.
fn rxPrint(p: vec3f) -> vec2f {
  let M = rxP(RX_PRINT);
  if (M.w < 0.5) { return vec2f(0.0); }
  let rel = (p.xz - M.xy) * M.z;
  let e = max(abs(rel.x), abs(rel.y));
  if (e > 0.5) { return vec2f(0.0); }
  let uv = p.xz * M.z;
  let dim = vec2f(textureDimensions(gTex2));
  let c = vec2i(fract(uv) * dim);
  let h = textureLoad(gTex2, c, 0);
  if (abs(h.b - p.y) > 1.5) { return vec2f(0.0); }
  let s = textureSampleLevel(gTex2, linearRepeat, uv, 0.0);
  return s.rg * (1.0 - smoothstep(0.42, 0.5, e));
}

fn rxPuddleField(p: vec3f) -> f32 {
  return tnoise(p.xz * 0.035).r * 0.65 + tnoise(p.xz * 0.13 + 0.4).g * 0.35;
}
fn rxPuddleMask(field: f32, level: f32) -> f32 {
  let th = mix(0.72, 0.53, level);
  return smoothstep(th, th + 0.035, field) * smoothstep(0.0, 0.15, level);
}
fn rxRipples(p: vec2f, t: f32) -> vec2f {
  var o = vec2f(0.0);
  let nk = i32(rxP(RX_QUAL2).y);
  for (var k = 0; k < nk; k++) {
    let g = p * (2.2 + f32(k) * 0.9) + f32(k) * 7.3; let c = floor(g); let h = hash22(c + f32(k) * 3.0);
    let ph = fract(t * (1.1 + h.y * 0.5) + h.x * 5.0);
    let dv = fract(g) - 0.5 - (h - 0.5) * 0.35; let l = length(dv) + 1e-4;
    let x = l - ph * 0.42;
    o += dv / l * sin(x * 55.0) * exp(-abs(x) * 16.0) * (1.0 - ph) * (1.0 - ph);
  }
  return o;
}

// Roughness hint for the prepass so SSR runs on wet ground and puddles.
fn prepassSurface(p: vec3f, n: vec3f, m: Material) -> f32 {
  var r = m.pbr.x;
  let W = rxP(RX_WET);
  // custom surfaces (terrain) often drive wetMask themselves
  // (only rough ground; the water team tags lakebed pixels with roughness 0.67-0.69, which must pass through)
  let wm = select(m.weather.x, 1.0, gMeshCustom && m.weather.x <= 0.0 && r > 0.8 && gMeshPass <= 1u && p.y > world.world.x);
  let wet = max(world.weather2.x, W.x) * wm;
  if (wet > 0.05 && (m.ids.y & MAT_INTERIOR) == 0u && n.y > 0.8 && world.weather2.y < 0.5) {
    r = min(r, mix(r, select(0.3, 0.7, r > 0.88), saturate1(wet)));
    if (W.x > 0.05 && n.y > 0.95 && rxPuddleMask(rxPuddleField(p) + 0.03, W.x) > 0.0) { r = 0.05; }
  }
  return r;
}

var<private> rxSnow: f32; // snow cover laid by applyWeather, read by shadeSurface

// Extra hold for steep roofs in surfaces that evaluate their own snow.
fn rxRoofSnowHold(ny: f32) -> f32 { return rxP(RX_SNOW2).x * smoothstep(0.02, 0.2, ny); }

// Wind-carved drifts: elongated swells across the prevailing wind. Returns height 0..1.
fn rxDrift(q: vec2f, sc: f32) -> f32 {
  let r = vec2f(q.x * 0.83 + q.y * 0.56, q.y * 0.83 - q.x * 0.56) * sc;
  let w = textureSampleLevel(gTex3D1, linearRepeat, vec3f(r * 0.5, 0.3), 2.5).a - 0.5;
  let a = textureSampleLevel(gTex3D1, linearRepeat, vec3f(r.x * 2.2 + w * 0.4, r.y * 0.8, 0.6), 3.0).a;
  let b = textureSampleLevel(gTex3D1, linearRepeat, vec3f(r.x * 4.0, r.y * 1.8 + w * 0.3, 0.1), 3.0).r;
  let ridge = 1.0 - abs(a * 2.0 - 1.0);
  return saturate1((ridge * ridge * 0.6 + b * 0.4 - 0.5) * 1.6 + 0.5);
}

fn applyWeather(si: SurfaceInput, s: ptr<function, Surface>) {
  rxSnow = 0.0;
  let m = si.mat;
  let P = si.worldPos;
  // ---- season ----
  if (m.weather.z > 0.0) {
    let r1 = hash13(floor(si.instOrigin) + 0.5); let r2 = hash13(floor(si.instOrigin) * 1.7 + 9.1);
    let big = tnoise(P.xz * 0.004).r;
    (*s).albedo = seasonTint((*s).albedo, m.weather.z, fract(r1 + big), fract(r2 * 0.7 + tnoise3(P * 0.05).r * 0.6));
  }
  let interior = (*s).interior;
  if (interior > 0.99) { return; }
  var outdoors = 1.0 - interior;
  let N = si.normal;
  let nz = tnoise(P.xz * 0.09 + P.y * 0.05);
  let nz2 = tnoise(P.xz * 0.011 + vec2f(P.y * 0.02, 0.0)).g;
  let foliage = (m.ids.y & MAT_FOLIAGE) != 0u;

  // ---- moss & weathering ----
  let mossAmt = m.weather.w + si.extra.w;
  if (mossAmt > 0.0) {
    let north = saturate1(0.5 - N.z * 0.5);
    let up = saturate1(N.y * 0.8 + 0.3);
    let mm = mossAmt * (0.35 + north * 0.5 + (*s).cavity * 0.8) * up + (nz.r - 0.5) * 0.9 + (nz2 - 0.5) * 0.8;
    let moss = smoothstep(0.45, 0.7, mm) * outdoors;
    let mc = mix(vec3f(0.05, 0.075, 0.02), vec3f(0.11, 0.12, 0.035), nz.g) * mix(vec3f(1.0), vec3f(1.3, 0.9, 0.6), world.seasonW.z);
    (*s).albedo = mix((*s).albedo, mc, moss * 0.85);
    (*s).roughness = mix((*s).roughness, 0.95, moss);
  }
  (*s).albedo *= 1.0 + si.extra.z * 0.25;

  let W = rxP(RX_WET); let SN = rxP(RX_SNOW);
  let wetG = max(world.weather2.x, SN.z * 0.5) * (*s).wetMask;
  let pudG = W.x * (*s).wetMask;
  let snowG = world.weather2.y * (*s).snowMask;
  let shore = (1.0 - smoothstep(0.0, 1.2 + nz.r, P.y - world.world.x)) * (*s).wetMask;
  if (wetG + snowG + shore + pudG + SN.y <= 0.001) { return; }
  // geometry standing inside an enclosed room stays dry even without the interior flag
  if (rxP(RX_GRID).w > 0.5 && si.dist < 400.0) {
    let rid = rxRoomAt(P + N * 0.3, -0.2);
    if (rid != 0u && rxRoomEnclosed(rid) > 0.5) { outdoors *= rxRoomOpen(rid) * 0.5; if (outdoors <= 0.01) { return; } }
  }
  let expo = skyExposure(P, N) * outdoors;
  let near = detailFade(si, 0.08);

  // ---- wetness ----
  let windward = saturate1(0.5 - dot(N.xz, world.wind.xy) * 0.8 * min(world.wind.z, 1.0));
  var wet = max(wetG * mix(0.2, 1.0, expo) * mix(0.55 + 0.4 * windward, 1.0, saturate1(N.y + 0.2)), shore * 0.9);
  // runoff streaks on walls
  if (wetG > 0.01 && abs(N.y) < 0.6) {
    let st = tnoise(vec2f((P.x + P.z) * 0.35, P.y * 0.03 + world.time.x * 0.02 * W.z)).g;
    wet *= 0.7 + 0.6 * st;
  }
  // drying is patchy: hollows stay wet longest
  let dryN = nz.g * 0.6 + (1.0 - (*s).height) * 0.4;
  wet = saturate1(wet * 1.5 - (1.0 - dryN) * 0.5 * (1.0 - wet * 0.6)) * step(0.001, wet);
  // vegetation and loose soil hold water as a dull sheen, hard surfaces as a film
  let alb0 = (*s).albedo;
  let grassy = select(smoothstep(0.86, 0.93, (*s).roughness) * 0.8, 1.0, foliage || (alb0.g > alb0.r * 1.1 && (*s).roughness > 0.75));
  if (wet > 0.001) {
    let porous = (1.0 - (*s).metallic) * smoothstep(0.25, 0.85, (*s).roughness);
    let dark = mix(1.0, mix(0.5, 0.72, grassy), wet * porous);
    (*s).albedo = rxSat((*s).albedo * dark, 1.0 + 0.25 * wet * porous);
    (*s).roughness = mix((*s).roughness, min((*s).roughness, mix(0.28, 0.62, grassy)), wet * 0.85);
    (*s).specular = mix((*s).specular, max((*s).specular, mix(0.5, 0.4, grassy)), wet);
    // glistening droplets
    let gl = (W.w + SN.z) * detailFade(si, 0.03) * wet;
    if (gl > 0.01) {
      let cell = floor(P * 70.0); let h = hash33(cell);
      if (h.x > 0.985) { (*s).normal = normalize((*s).normal + (h - 0.5) * 0.8 * saturate1(gl)); (*s).roughness = mix((*s).roughness, 0.15, saturate1(gl)); }
    }
  }
  // puddles
  if (pudG > 0.01 && N.y > 0.9) {
    let field = rxPuddleField(P) + (0.5 - (*s).height) * mix(0.12, 0.04, grassy);
    let lvl = pudG * smoothstep(0.3, 0.8, expo) * mix(1.0, 0.6, grassy);
    let flat_ = smoothstep(0.93, 0.985, N.y);
    let pm = rxPuddleMask(field, lvl) * flat_;
    let damp = rxPuddleMask(field + 0.06, lvl) * flat_;
    (*s).albedo *= mix(1.0, 0.7, damp);
    (*s).roughness = mix((*s).roughness, min((*s).roughness, mix(0.25, 0.5, grassy)), damp);
    if (pm > 0.0) {
      var g = vec2f(0.0);
      if (W.z > 0.01) { g = rxRipples(P.xz, world.time.x) * W.z * 0.35 * detailFade(si, 0.3); }
      g += (tnoise(P.xz * 0.4 + world.windOffset.xy * 0.05).rg - 0.5) * 0.03 * world.wind.z;
      (*s).albedo *= mix(1.0, 0.55, pm);
      (*s).roughness = mix((*s).roughness, 0.04, pm);
      (*s).specular = mix((*s).specular, 0.35, pm);
      (*s).metallic *= 1.0 - pm;
      (*s).normal = normalize(mix((*s).normal, normalize(vec3f(g.x, 1.0, g.y)), pm));
    }
  }

  // ---- frost ----
  if (SN.y > 0.01 && snowG < 0.3) {
    let f = SN.y * expo * smoothstep(0.3, 0.9, N.y) * smoothstep(0.35, 0.7, nz.r + nz.a * 0.3) * (*s).snowMask;
    (*s).albedo = mix((*s).albedo, vec3f(0.55, 0.6, 0.68), f * 0.45);
  }

  // ---- snow ----
  if (snowG > 0.001) {
    let slope = mix(N.y, (*s).normal.y, 0.3);
    // aspect: north faces and windward faces hold more; sun-facing south slopes shed sooner
    let aspect = -N.z * 0.10 + (windward - 0.5) * 0.12;
    let alt = saturate1((P.y - 150.0) / 500.0) * 0.15;
    let amt = saturate1(snowG + alt * snowG);
    let thresh = mix(0.88, 0.27, amt);
    let n = (nz.r - 0.5) * 0.35 + (nz2 - 0.5) * 0.3 + ((*s).height - 0.5) * mix(0.1, 0.3, 1.0 - amt);
    var cover = smoothstep(thresh - 0.07, thresh + 0.1, slope + n + aspect);
    // partial cover fills crevices first
    let fillv = amt * 1.35 - (nz2 * 0.45 + nz.g * 0.25 + (*s).height * 0.3) * 0.8 + 0.05;
    cover *= smoothstep(0.0, 0.3, fillv);
    cover *= smoothstep(0.25, 0.75, expo + (nz.g - 0.5) * 0.4);
    cover *= smoothstep(-0.2, 0.6, P.y - world.world.x);
    // wind-packed rime on exposed steep faces
    let rime = smoothstep(0.7, 1.0, amt) * smoothstep(0.55, 0.8, nz.g + (*s).cavity * 0.3 + (windward - 0.5) * 0.3) * 0.4 * expo * step(-0.2, N.y);
    cover = saturate1(max(cover, rime)) * saturate1((*s).snowMask);
    if (cover > 0.001) {
      let mid = detailFade(si, 0.6);
      let q = P.xz;
      let s0 = tnoise(q * 0.21).r; let sx = tnoise(q * 0.21 + vec2f(0.01, 0.0)).r; let sz = tnoise(q * 0.21 + vec2f(0.0, 0.01)).r;
      let f0 = tnoise(q * 1.3).g; let fx = tnoise(q * 1.3 + vec2f(0.012, 0.0)).g; let fz = tnoise(q * 1.3 + vec2f(0.0, 0.012)).g;
      var g = vec2f(sx - s0, sz - s0) * 3.5 * mid + vec2f(fx - f0, fz - f0) * 2.0 * near;
      // drifts at three scales, each fading before it aliases
      let dk = rxP(RX_SNOW2).y * smoothstep(0.5, 0.85, N.y);
      var drift = 0.0; var dw = 0.0;
      if (dk > 0.0) {
        var sc = 0.004; var amp = 0.5;
        let nk = i32(rxP(RX_QUAL2).z);
        for (var k = 0; k < nk; k++) {
          let feat = 0.08 / sc; // metres per feature
          let wgt = detailFade(si, feat * 0.5) * select(1.0, 1.0 - smoothstep(feat * 150.0, feat * 400.0, si.dist), k > 0);
          if (wgt > 0.01) {
            let e = feat * 0.2;
            let h0 = rxDrift(q, sc); let hx = rxDrift(q + vec2f(e, 0.0), sc); let hz = rxDrift(q + vec2f(0.0, e), sc);
            g += vec2f(hx - h0, hz - h0) * amp * 1.6 * wgt * dk;
            drift += (h0 - 0.55) * wgt; dw += wgt;
          }
          sc *= 5.0; amp *= 0.6;
        }
      }
      drift = clamp(drift / max(dw, 1.0) * 2.5, -1.0, 1.0) * dk;
      // hollows between drifts sit in cooler, slightly dimmer light
      var snowCol = vec3f(0.80, 0.83, 0.88) * (0.95 + 0.07 * s0) * mix(vec3f(1.0), vec3f(0.84, 0.9, 1.0), saturate1(-drift)) * (1.0 + 0.04 * max(drift, 0.0));
      var sao = 1.0 - saturate1(-drift) * 0.25;
      var srough = 0.6 + f0 * 0.15;
      // footprints
      if (si.dist < 40.0 && N.y > 0.6) {
        let e = 0.035; var fp = vec2f(0.0); var fpx = fp; var fpz = fp;
        let nk = select(0, i32(rxP(RX_QUAL2).z), rxP(RX_PRINT).w > 0.5);
        for (var k = 0; k < nk; k++) {
          let v = rxPrint(P + vec3f(select(0.0, e, k == 1), 0.0, select(0.0, e, k == 2)));
          if (k == 0) { fp = v; } else if (k == 1) { fpx = v; } else { fpz = v; }
        }
        let hC = fp.y * 0.3 - fp.x; let hX = fpx.y * 0.3 - fpx.x; let hZ = fpz.y * 0.3 - fpz.x;
        g = g * (1.0 - fp.x) + vec2f(hX - hC, hZ - hC) * 3.2;
        snowCol *= mix(vec3f(1.0), vec3f(0.52, 0.6, 0.76), fp.x);
        sao = 1.0 - fp.x * 0.55;
        srough = mix(srough, 0.4, fp.x);
        // deep prints in thin snow reveal the ground
        cover *= 1.0 - fp.x * (1.0 - smoothstep(0.3, 0.7, amt)) * 0.8;
      }
      var sn = normalize(N + vec3f(-g.x, 0.25 * (1.0 - dk * 0.6), -g.y));
      rxSnow = cover;
      (*s).albedo = mix((*s).albedo, snowCol, cover);
      (*s).roughness = mix((*s).roughness, srough, cover);
      (*s).specular = mix((*s).specular, 0.4, cover);
      (*s).metallic *= 1.0 - cover;
      (*s).translucency = mix((*s).translucency, 0.12, cover);
      (*s).sheen = mix((*s).sheen, 0.0, cover);
      (*s).normal = normalize(mix((*s).normal, sn, cover * 0.9));
      (*s).ao = mix((*s).ao, 1.0, cover * 0.5) * mix(1.0, sao, cover);
    }
  }
}
`;
