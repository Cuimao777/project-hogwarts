// Surface response to season, moss, wetness, puddles and snow.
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

fn applyWeather(si: SurfaceInput, s: ptr<function, Surface>) {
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
  let outdoors = 1.0 - interior;
  let N = si.normal;
  let nz = tnoise(P.xz * 0.09 + P.y * 0.05);
  let nz2 = tnoise(P.xz * 0.011 + vec2f(P.y * 0.02, 0.0)).g;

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

  let wetG = world.weather2.x * (*s).wetMask;
  let snowG = world.weather2.y * (*s).snowMask;
  // permanent dampness just above the waterline
  let shore = (1.0 - smoothstep(0.0, 1.2 + nz.r, P.y - world.world.x)) * (*s).wetMask;
  if (wetG + snowG + shore <= 0.001) { return; }
  let expo = skyExposure(P, N) * outdoors;

  // ---- wetness ----
  var wet = max(wetG * mix(0.25, 1.0, expo) * mix(0.65, 1.0, saturate1(N.y + 0.3)), shore * 0.9);
  wet = saturate1(wet * (0.75 + nz.g * 0.5));
  if (wet > 0.001) {
    let porous = (1.0 - (*s).metallic) * smoothstep(0.3, 0.9, (*s).roughness);
    (*s).albedo *= mix(1.0, 0.55, wet * porous);
    (*s).roughness = mix((*s).roughness, min((*s).roughness, 0.18), wet * 0.85);
    // puddles
    let pud = world.weather2.z * (*s).wetMask * expo * smoothstep(0.93, 0.99, N.y);
    if (pud > 0.01) {
      let pn = tnoise(P.xz * 0.045).r + (0.5 - (*s).height) * 0.15;
      let pm = smoothstep(0.62 - pud * 0.12, 0.66 - pud * 0.12, pn);
      var pnrm = vec3f(0, 1, 0);
      if (world.weather.y > 0.01 && pm > 0.0) {
        let cellp = P.xz * 2.5; let ci = floor(cellp); let h = hash22(ci);
        let t = fract(world.time.x * 1.3 + h.x * 7.0);
        let dv = fract(cellp) - 0.5 - (h - 0.5) * 0.4; let dl = length(dv);
        let ring = sin((dl - t * 0.5) * 60.0) * exp(-abs(dl - t * 0.5) * 18.0) * (1.0 - t);
        pnrm = normalize(vec3f(dv.x * ring * 2.0, 1.0, dv.y * ring * 2.0));
      }
      (*s).albedo *= mix(1.0, 0.6, pm);
      (*s).roughness = mix((*s).roughness, 0.03, pm);
      (*s).normal = normalize(mix((*s).normal, pnrm, pm));
    }
  }

  // ---- snow ----
  if (snowG > 0.001) {
    let slope = mix(N.y, (*s).normal.y, 0.35);
    // heavier cover holds on steeper slopes
    let thresh = mix(0.85, 0.38, snowG);
    let n = (nz.r - 0.5) * 0.35 + (nz2 - 0.5) * 0.3 + ((*s).height - 0.5) * 0.25;
    var cover = smoothstep(thresh - 0.08, thresh + 0.12, slope + n);
    cover *= smoothstep(0.0, 0.35, snowG * 1.3 - nz2 * 0.4 + 0.1);
    cover *= smoothstep(0.25, 0.75, expo + (nz.g - 0.5) * 0.4);
    cover *= smoothstep(-0.2, 0.6, P.y - world.world.x);
    // wind-packed rime on exposed steep faces in deep winter
    let rime = smoothstep(0.75, 1.0, snowG) * smoothstep(0.55, 0.8, nz.g + (*s).cavity * 0.3) * 0.35 * expo * step(-0.2, N.y);
    cover = saturate1(max(cover, rime)) * saturate1((*s).snowMask);
    let sn = tnoise(P.xz * 0.7);
    let snowCol = vec3f(0.86, 0.89, 0.94) * (0.94 + 0.08 * sn.r);
    (*s).albedo = mix((*s).albedo, snowCol, cover);
    (*s).roughness = mix((*s).roughness, 0.55 + sn.g * 0.2, cover);
    (*s).metallic *= 1.0 - cover;
    (*s).translucency = mix((*s).translucency, 0.1, cover);
    let bumpN = normalize(vec3f((sn.r - 0.5) * 0.5, 1.0, (sn.g - 0.5) * 0.5));
    (*s).normal = normalize(mix((*s).normal, normalize(N + (bumpN - vec3f(0, 1, 0)) + vec3f(0, 0.3, 0)), cover * 0.8));
    (*s).ao = mix((*s).ao, 1.0, cover * 0.5);
  }
}
`;
