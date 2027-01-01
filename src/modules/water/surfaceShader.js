import { GRID_WGSL } from './grid.js';
import { OPTICS_WGSL } from './optics.js';
import { BELOW_WGSL } from './below.js';
import { MASS_WGSL } from './mass.js';

export const SURF_SPEC = ['t', 'd', 't', 't', 't', 't'];

export const SURFACE_WGSL = GRID_WGSL + OPTICS_WGSL + MASS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkSceneC: texture_2d<f32>;
@group(2) @binding(1) var lkSceneD: texture_depth_2d;
@group(2) @binding(2) var lkReflT: texture_2d<f32>;
@group(2) @binding(3) var lkStreakT: texture_2d<f32>;
@group(2) @binding(4) var lkSceneN: texture_2d<f32>;

struct LkV {
  @builtin(position) clip: vec4f,
  @location(0) wp: vec3f,
  @location(1) base: vec3f,   // analytic h, gx, gz
};

@vertex fn lkVs(@builtin(vertex_index) vi: u32, @location(0) a: vec4f, @location(1) b: vec4f) -> LkV {
  var o: LkV;
  let lvl = lkU.time.z;
  let g = lkGridVertex(vi, a, b, view.camPos.xyz, lvl, lkU.envp.z);
  let fd = lkField(g.xy);
  let w = lkHeight(g.xy, fd, g.z * 3.0);
  var h = w.x;
  // ice holds the surface flat
  h *= 1.0 - lkIceCover(g.xy, fd) ;
  o.wp = vec3f(g.x, lvl + h, g.y);
  o.base = w;
  o.clip = view.viewProj * vec4f(o.wp, 1.0);
  return o;
}

fn lkDepthAt(uv: vec2f) -> f32 { return textureLoad(lkSceneD, vec2i(clamp(uv * view.viewport.xy, vec2f(0.0), view.viewport.xy - 1.0)), 0); }
fn lkSceneAt(uv: vec2f) -> vec3f { return textureSampleLevel(lkSceneC, linearClamp, uv, 0.0).rgb; }
fn lkProj(vp: mat4x4f, p: vec3f) -> vec3f { let c = vp * vec4f(p, 1.0); let n = c.xy / max(c.w, 1e-5); return vec3f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5, c.w); }
fn lkEdge(uv: vec2f, m: f32) -> f32 { let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y)); return smoothstep(0.0, m, e); }

fn lkFresnel(c: f32) -> f32 { let m = 1.0 - clamp(c, 0.0, 1.0); let m2 = m * m; return 0.02 + 0.98 * m2 * m2 * m; }

// Exact unpolarised Fresnel for light going from water (n1) to air.
fn lkFresnelIn(cosi: f32, eta: f32) -> f32 {
  let s2 = eta * eta * (1.0 - cosi * cosi);
  if (s2 >= 1.0) { return 1.0; }
  let ct = sqrt(1.0 - s2);
  let rs = (eta * cosi - ct) / (eta * cosi + ct); let rp = (eta * ct - cosi) / (eta * ct + cosi);
  return 0.5 * (rs * rs + rp * rp);
}

// Beckmann slope-space specular for a distant source. Returns radiance factor (without Fresnel).
fn lkSpec(N: vec3f, V: vec3f, L: vec3f, sig2: f32) -> f32 {
  let H = normalize(V + L);
  let nh = dot(N, H);
  if (nh <= 0.0) { return 0.0; }
  let c2 = nh * nh; let t2 = (1.0 - c2) / c2;
  let D = exp(-t2 / sig2) / (PI * sig2 * c2 * c2);
  let nv = max(dot(N, V), 0.02);
  // Smith masking approximation for Beckmann
  let a = nv / sqrt(sig2 * max(1.0 - nv * nv, 1e-4));
  let G = select((3.535 * a + 2.181 * a * a) / (1.0 + 2.276 * a + 2.577 * a * a), 1.0, a >= 1.6);
  return D * G / (4.0 * nv);
}

// ---- rain ----
fn lkRainLayer(p: vec2f, t: f32, scale: f32, dens: f32, seed: f32) -> vec3f {
  let g = p * scale; let ci = floor(g); let f = fract(g);
  var o = vec3f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let c = ci + vec2f(f32(x), f32(y));
    let h = hash22(c + seed);
    let tt = t * (0.9 + h.x * 0.5) + h.y * 7.0;
    let cyc = floor(tt); let ph = fract(tt);
    let h2 = hash22(c * 1.37 + cyc * 0.71 + seed);
    if (fract(h2.x * 13.7 + h2.y * 3.1) > dens) { continue; }
    let ctr = vec2f(f32(x), f32(y)) + h2;
    let dv = f - ctr; let d = length(dv) + 1e-4;
    let r = ph * 1.25;
    let q = d - r;
    let env = exp(-q * q * 22.0) * (1.0 - ph) * (1.0 - ph) * smoothstep(0.0, 0.05, ph);
    let w = sin(q * 38.0) * env;
    o += vec3f(dv / d * w, exp(-d * d * 2500.0) * smoothstep(0.08, 0.0, ph));
  } }
  return o;
}

// ---- analytic Kelvin wake ----
fn lkKelvin(p: vec2f) -> vec4f {
  var o = vec4f(0.0);
  let n = i32(lkU.counts2.y);
  for (var i = 0; i < n; i++) {
    let a = lkU.wakes[i * 2]; let b = lkU.wakes[i * 2 + 1];
    let r = p - a.xy;
    let x = -dot(r, a.zw);               // distance behind the bow
    let len = b.w;
    if (x < -1.0 || x > len) { continue; }
    let side = vec2f(-a.w, a.z);
    let ys = dot(r, side); let y = abs(ys);
    let arm = b.y * 0.3 + max(x, 0.0) * 0.354;
    if (y > arm + 3.0 + x * 0.12) { continue; }
    let spd = max(b.x, 0.8);
    let k = clamp(9.81 / (spd * spd), 3.2, 9.0);
    let nz = lkBake(p / 9.0 + vec2f(lkU.time.x * 0.01, 0.0), 1, 2.0);
    let fade = exp(-x / (len * 0.3)) * (1.0 - smoothstep(len * 0.6, len, x)) * smoothstep(-0.5, 2.0, x) * b.z;
    let q = y - arm + (nz.r - 0.5) * (0.3 + x * 0.06);
    let wid = 0.45 + x * 0.11;
    // asymmetric envelope: sharp outside, trailing crests inside
    let qq = select(q / (wid * 1.8), q / (wid * 0.7), q > 0.0);
    let envA = exp(-qq * qq);
    // divergent crests feathered across the arm
    let ph = (x * 0.62 + y * 0.78) * k * 1.3 + (nz.g - 0.5) * 3.0;
    let dA = (a.zw * -0.62 + side * sign(ys) * 0.78);
    let brk = 0.45 + 1.1 * nz.b;
    let amp = 0.11 * fade * envA * brk / (1.0 + x * 0.05);
    var g = dA * (cos(ph) + 0.35 * cos(ph * 2.0 + 1.0)) * amp;
    // transverse waves inside the wedge
    let inside = smoothstep(0.5, -1.5, q);
    g += -a.zw * cos(x * k * 0.8 + y * y * 0.05 + nz.r * 2.0) * 0.025 * fade * inside;
    let core = exp(-y * y / (b.y * b.y * (0.2 + x * 0.015)));
    o += vec4f(g, core * fade, envA * fade * exp(-x * 0.3) * brk);
  }
  return o;
}

struct LkN { g: vec2f, v: f32, J: f32, h: f32, fine: vec2f };

fn lkSlopes(p: vec2f, dx: vec2f, dy: vec2f, sc: vec4f) -> LkN {
  var o: LkN; o.g = vec2f(0.0); o.v = 0.0; o.J = 1.0; o.h = 0.0; o.fine = vec2f(0.0);
  for (var i = 0; i < 4; i++) {
    let s = sc[i];
    if (s < 1e-3) { continue; }
    let il = 1.0 / lkU.cascL[i];
    let t = textureSampleGrad(lkSlopeT, lkAniso, p * il, i, dx * il, dy * il);
    o.g += t.xy * s;
    o.v += max(t.z - dot(t.xy, t.xy), 0.0) * s * s;
    if (i < 2) { o.J = min(o.J, t.w); }
    if (i >= 2) { o.fine += t.xy * s; }
  }
  return o;
}

fn lkReflSample(uv: vec2f, lod: f32) -> vec3f { return textureSampleLevel(lkReflT, linearClamp, uv, lod).rgb; }

${BELOW_WGSL}
@fragment fn lkFs(i: LkV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  
  let P = i.wp; let p = P.xz;
  let cam = view.camPos.xyz;
  let toC = cam - P; let dist = length(toC); let V = toC / dist;
  let t = lkU.time.x; let lvl = lkU.time.z;
  let uv = i.clip.xy * view.viewport.zw;
  var ddx = dpdx(p); var ddy = dpdy(p);
  let fp = max(length(ddx), length(ddy));
  let fpMin = min(length(ddx), length(ddy));

  let fd = lkField(p);
  let harb = lkHarbourShelter(p);
  // masks
  if (lkU.counts.w > 0.5 && lkU.envp.w > 0.5 && lkInDry(vec3f(p.x, lvl, p.y))) { discard; }
  if (lkU.counts.z > 0.5 && dist < 120.0 && lkInHull(P)) { discard; }

  // which side are we looking from?
  var below = !ff;
  let mode = lkU.cam.w;
  if (mode < 0.5) { below = false; } else if (mode < 1.5 || mode > 2.5) { below = true; }
  else { below = lkUnderAt(uv) > 0.0; }

  let rawD = textureLoad(lkSceneD, vec2i(i.clip.xy), 0);
  let vz = max(dot(-toC, view.camFwd.xyz), 1e-3);
  let rayK = dist / vz;
  let sceneDist = select(1e6, linearDepth(rawD) * rayK, rawD > 0.0);
  let thick = max(sceneDist - dist, 0.0);

  // ---------- slopes ----------
  let sea = lkU.sea.x;
  let macroN = lkBake(p / 900.0 + lkU.drift.xy * 0.0004, 1, 0.0);
  let midN = lkBake(p / 160.0 - lkU.drift.xy * 0.004, 1, clamp(log2(fp / 0.16), 0.0, 8.0));
  // cat's paws: gust patches drifting over otherwise calm water
  let gustN = macroN.r * 0.55 + midN.g * 0.45;
  let calm = 1.0 - smoothstep(0.25, 0.8, sea);
  let gust = mix(1.0, mix(0.45, 1.8, smoothstep(0.36, 0.68, gustN)), (0.5 + 0.5 * calm) * lkU.wind.w);
  let shelterK = mix(0.45, 1.0, fd.z) * (1.0 - harb * 0.75);

  let rip = lkRipple(p);
  let wk = lkWake(p);
  var kel = vec4f(0.0);
  if (lkU.counts2.y > 0.5) { kel = lkKelvin(p); }
  var ex = vec4f(0.0);
  if (lkU.counts.x + lkU.counts.y > 0.5) {
    let w1 = lkBake(p / 13.0 + vec2f(t * 0.01, 0.0), 1, 2.5); let w2 = lkBake(p / 4.3 - vec2f(0.0, t * 0.02), 1, 2.0);
    ex = lkExtra(p + (midN.rg - 0.5) * 1.2 + (w1.rg - 0.5) * 1.6 + (w2.gr - 0.5) * 0.35);
    // crests of an impact ring fragment into arcs
    let arc = smoothstep(0.3, 0.62, w1.b * 0.6 + w2.r * 0.4);
    ex = vec4f(ex.x, ex.yz * (0.45 + 1.1 * arc), ex.w * (0.5 + 0.8 * arc));
  }

  var turb = saturate(wk.y * 0.7 + kel.z * 0.8 + ex.w * 0.25);
  if (turb > 0.01) { turb *= 0.3 + 1.2 * smoothstep(0.3, 0.7, lkBake(p / 7.0 + vec2f(t * 0.015, t * 0.01), 1, 2.0).g + (midN.b - 0.5) * 0.5); }
  var sc = lkU.casc * shelterK;
  // slow lapping in the cavern
  sc += vec4f(0.0, 0.05, 0.07, 0.03) * harb;
  sc = vec4f(sc.x * mix(1.0, gust, 0.5), sc.y * mix(1.0, gust, 0.8), sc.zw * gust);
  // far-field structure: wind lanes and slicks drawn out along the wind, legible from altitude
  let farK = smoothstep(120.0, 700.0, dist);
  var lane = 0.5; var lane2 = 0.5;
  if (farK > 0.0) {
    let wd0 = lkU.wind.xy; let pq = p - lkU.drift.xy * 0.5 + (macroN.rg - 0.5) * 50.0;
    let wq0 = vec2f(dot(pq, wd0), dot(pq, vec2f(-wd0.y, wd0.x)));
    let l0 = clamp(log2(fp * 1024.0 / 260.0), 0.0, 8.0);
    let n0 = lkBake(vec2f(wq0.x / 1400.0, wq0.y / 260.0), 1, l0);
    let n1 = lkBake(vec2f(wq0.x / 520.0, wq0.y / 110.0) + 0.4, 1, l0 + 1.2);
    lane = smoothstep(0.2, 0.8, n0.r * 0.65 + n1.g * 0.35);
    lane2 = n1.a * n0.b;
    sc *= mix(1.0, mix(0.6, 1.5, lane), farK);
  }
  // slicks behind hulls flatten the finest ripples; churn raises mid ripples
  sc.w *= 1.0 - 0.6 * saturate(wk.z);
  sc.z += turb * 0.35; sc.y += turb * 0.12; sc.w += turb * 0.15;
  // local wind sources (ventus)
  if (world.counts.y > 0u) {
    for (var k = 0u; k < min(world.counts.y, 16u); k++) {
      let s = world.windSrcPos[k]; let d = length(P - s.xyz);
      if (d < s.w) { let f = (1.0 - d / s.w); let e = f * f * min(world.windSrcDir[k].w * 0.12, 1.2); sc.z += e * 0.6; sc.w += e * 0.6; sc.y += e * 0.2; }
    }
  }

  // gentle domain warp on the largest cascade hides tiling from altitude
  let warp = (macroN.gb - 0.5) * 18.0 * smoothstep(100.0, 600.0, dist);
  var S = lkSlopes(p + warp, ddx, ddy, sc);
  let att = lkAtt(fd);
  var g = S.g + (i.base.yz - ex.yz) * 0.5 * smoothstep(0.3, 0.9, sea);
  var vari = S.v + 0.00002;
  var gi = rip.xy * 2.5 + ex.yz * 2.0;
  // steep impact slopes saturate softly and carry chop, so they do not mirror one flat sheet of sky
  let gil = length(gi);
  if (gil > 0.02) {
    let il = 1.0 / lkU.cascL.z;
    let ch = textureSampleGrad(lkSlopeT, lkAniso, p * il * 0.8, 2, ddx * il, ddy * il).xy;
    let ch2 = textureSampleGrad(lkSlopeT, lkAniso, p.yx * il * 0.37 + 0.5, 2, ddx.yx * il * 0.4, ddy.yx * il * 0.4).yx;
    let k = min(gil - 0.02, 0.5);
    gi = gi * (0.3 * (1.0 - exp(-gil / 0.3)) / gil) + (ch * 0.3 + ch2 * 0.35) * k;
  }
  g += gi + kel.xy;
  if (farK > 0.0) {
    // broad undulation so the far sheet is not one flat tone
    g += (vec2f(macroN.b, midN.r) - 0.5) * 0.02 * farK;
    vari += farK * (0.001 + 0.006 * lane) * (0.5 + sea);
  }

  // rain
  var rainHit = 0.0;
  let rain = lkU.sea.w * (1.0 - harb);
  if (rain > 0.01) {
    let near = 1.0 - smoothstep(0.01, 0.06, fpMin + fp * 0.15);
    if (near > 0.0) {
      var rr = lkRainLayer(p, t * 1.1, 1.7, rain * 0.9 + 0.1, 0.0);
      rr += lkRainLayer(p + 3.1, t * 1.3, 2.9, rain, 17.0) * 0.8;
      if (rain > 0.5) { rr += lkRainLayer(p + 7.7, t * 1.5, 4.3, rain - 0.3, 41.0) * 0.7; }
      g += rr.xy * 0.32 * near; rainHit = rr.z * near;
    }
    vari += rain * 0.004 * (1.0 - near * 0.7);
  }

  // ---------- ice ----------
  var ice = 0.0; var iceT = vec4f(0.0); var iceRim = 0.0;
  if (lkU.env.z > 0.01) {
    ice = lkIceCover(p, fd);
    if (ice > 0.001) {
      let lod = clamp(log2(fp * 1024.0 / 14.0), 0.0, 9.0);
      iceT = lkBake(p / 14.0, 3, lod);
      let iceT2 = lkBake(p / 3.7 + 0.5, 3, lod + 1.9);
      let rag = lkBake(p / 6.0, 0, lod + 1.2);
      // plates break away toward open water
      let plate = ice + (iceT.w - 0.5) * 0.55 * (1.0 - smoothstep(0.6, 1.0, ice));
      let solid = smoothstep(0.30, 0.36, plate + (rag.b - 0.5) * 0.25);
      let gapW = (1.0 - smoothstep(0.3, 0.75, plate)) ;
      let floe = solid * (1.0 - smoothstep(0.1, 0.6, iceT.x * 1.5 + gapW * 0.5) * step(0.15, gapW));
      iceRim = (1.0 - smoothstep(0.3, 0.6, plate)) ;
      ice = floe * smoothstep(0.0, 0.08, ice + 0.02);
      iceT = vec4f(max(iceT.x * 0.7 * smoothstep(0.35, 0.6, rag.b + 0.1), iceT2.x * 0.3), iceT.y * 0.6 + iceT2.y * 0.4, rag.r, iceT.w);
      g *= 1.0 - ice; vari = mix(vari, 0.0006, ice);
    }
  }

  var N = normalize(vec3f(-g.x, 1.0, -g.y));

  if (view.info.y != 0u) {
    var dc = vec3f(0.1, 0.3, 0.5);
    if (view.info.y == 1u) { dc = N * 0.5 + 0.5; }
    else if (view.info.y == 2u) { dc = vec3f(1.0 - log2(1.0 + dist) / 12.0); }
    else if (view.info.y == 5u) { dc = vec3f(sunShadow(P, vec3f(0, 1, 0), i.clip.xy)); }
    else if (view.info.y == 8u) { dc = vec3f(sqrt(sqrt(vari)), 0.0, 0.0); }
    return vec4f(dc, 1.0);
  }

  // =====================================================================
  if (below) {
    return vec4f(lkShadeBelow(P, V, g, vari, uv, dist, thick, rawD, harb, ice, ddx, ddy), 1.0);
  }
  // =====================================================================

  // keep normals facing the viewer
  let nv0 = dot(N, V);
  if (nv0 < 0.03) { N = normalize(N + V * (0.03 - nv0)); }
  let nv = max(dot(N, V), 0.0);
  let sig = sqrt(vari);

  // Fresnel with slope-variance awareness (mean Fresnel of a rough sea is lower at grazing angles)
  let F0 = lkFresnel(nv);
  let Fr = 0.02 + 0.98 * pow(1.0 - nv, 5.0 * exp(-2.69 * sig)) / (1.0 + 22.7 * pow(sig, 1.5));
  var F = mix(F0, min(F0, Fr), 0.7);
  F = mix(F, F * mix(0.9, 1.3, lane) + 0.004 * lane, farK);

  let L = world.lightDir.xyz;
  let keyC = world.lightColor.rgb;
  var sh = 1.0;
  if (dot(keyC, vec3f(1.0)) > 1e-4) { sh = sunShadow(P + vec3f(0, 0.05, 0), vec3f(0, 1, 0), i.clip.xy); }
  sh *= (1.0 - harb) * lkHorizon(p);

  // ---------- refraction ----------
  let bedP = cam - V * min(sceneDist, dist + 400.0);
  let vdepth = max(P.y - bedP.y, 0.0);
  let Tr0 = refract(-V, N, 1.0 / 1.333);
  let pathFlat = min(thick, 60.0);
  // refracted path is shorter than the straight one at grazing angles
  let rpath = min(vdepth / max(-Tr0.y, 0.25), pathFlat + 0.5);
  var ruv = uv; var rth = rpath; var rvd = vdepth;
  {
    let off = (Tr0 - refract(-V, vec3f(0, 1, 0), 0.75)) * min(rpath, 4.0) * 0.9;
    let q = lkProj(view.viewProj, P + off - V * 0.01);
    let cand = clamp(q.xy, vec2f(0.001), vec2f(0.999));
    let d2 = lkDepthAt(cand);
    let sd2 = select(1e6, linearDepth(d2) * rayK, d2 > 0.0);
    if (sd2 > dist) {
      ruv = cand;
      let bp = cam - V * min(sd2, dist + 400.0);
      rvd = max(P.y - bp.y, 0.0);
      rth = min(rvd / max(-Tr0.y, 0.25), max(sd2 - dist, 0.0) + 0.5);
    }
  }
  let ext = lkU.absorb.rgb;
  let lightIn = lkU.light.rgb * (1.0 - harb * 0.93);
  let ambIn = lkAmbientIn() * (1.0 - harb * 0.93);
  let keyIn = keyC * max(L.y, 0.0) * sh;

  var body: vec3f;
  {
    let T = exp(-ext * rth);
    var bedC = vec3f(0.0);
    if (rth < 40.0) { bedC = lkSceneAt(ruv); }
    // in-scattered light of the water column seen from above
    let mu = dot(-Tr0, L);
    let phase = 0.6 + 2.5 * lkHG(dot(Tr0, -lkU.lightDirW.xyz) * -1.0, 0.7);
    var inscat = lkU.scatter.rgb * (ambIn + keyIn * (0.25 + 0.5 * phase) / PI * 1.6);
    // subsurface glow through backlit crests
    let crest = saturate(i.base.x / max(lkU.sea.y, 0.05) * 0.8 + 0.2);
    let back = pow(saturate(dot(normalize(vec3f(L.x, 0.0, L.z) + 1e-5), -normalize(vec3f(V.x, 0.0, V.z) + 1e-5))), 3.0);
    let sss = crest * (0.25 + back) * saturate(sea) * (1.0 - nv * 0.5);
    inscat += lkU.scatter.rgb * vec3f(0.8, 1.5, 1.2) * keyC * sh * sss * 0.35;
    inscat *= mix(1.0, 0.85 + 0.35 * lane + 0.4 * (macroN.g - 0.5) + 0.25 * smoothstep(0.45, 0.8, lane2), farK);
    body = bedC * T + inscat * (1.0 - T);
  }

  // ---------- reflection ----------
  var Nd = N;
  // art control over distortion strength
  Nd = normalize(vec3f(N.x * lkU.tune.y, N.y, N.z * lkU.tune.y));
  var R = reflect(-V, Nd);
  if (R.y < 0.005) { R.y = abs(R.y) * 0.5 + 0.005; R = normalize(R); }
  var refl: vec3f;
  var glit = vec3f(0.0);
  let skyR = sampleEnv(R, clamp(sig * 3.0, 0.0, 1.0));
  if (lkU.reflCam.w > 0.5 && lkU.reflCam.w < 1.5) {
    let R0 = vec3f(-V.x, V.y, -V.z);
    let Pf = vec3f(P.x, lvl, P.z);
    let b0 = lkProj(lkU.reflVP, Pf + R0 * 500.0);
    let zr = textureSampleLevel(lkReflT, linearClamp, b0.xy, 1.0).a * 10.0;
    let D = clamp(zr * rayK - dist, 2.0, 6000.0);
    let q = lkProj(lkU.reflVP, Pf + R * D);
    var ruv2 = q.xy;
    // lobe footprint: perturb slope along and across the view direction
    let fw = normalize(vec2f(-V.x, -V.z) + vec2f(1e-5, 0.0));
    let sd = vec2f(-fw.y, fw.x);
    let sg = clamp(sig * 0.9, 0.002, 0.25);
    let n1 = normalize(Nd + vec3f(fw.x, 0.0, fw.y) * sg);
    var R1 = reflect(-V, n1); R1.y = max(R1.y, 0.003);
    let q1 = lkProj(lkU.reflVP, Pf + normalize(R1) * D);
    var ext1 = q1.xy - ruv2;
    let el = length(ext1); if (el > 0.12) { ext1 *= 0.12 / el; }
    let n2 = normalize(Nd + vec3f(sd.x, 0.0, sd.y) * sg);
    let q2 = lkProj(lkU.reflVP, Pf + normalize(reflect(-V, n2)) * D);
    let ew = min(length((q2.xy - ruv2) * lkU.reflInfo.xy), 64.0);
    let lod = clamp(log2(max(max(ew, length(ext1 * lkU.reflInfo.xy) * 0.3), 1.0)), 0.0, lkU.reflInfo.w - 1.0);
    let cuv = clamp(ruv2, vec2f(0.002), vec2f(0.998));
    if (length(ext1 * lkU.reflInfo.xy) > 2.0) {
      let j = ign(i.clip.xy) - 0.5;
      var acc = vec3f(0.0); var ws = 0.0;
      for (var k = -2; k <= 2; k++) {
        let o = (f32(k) + j) * 0.6; let w = exp(-o * o * 1.2);
        acc += lkReflSample(clamp(cuv + ext1 * o, vec2f(0.002), vec2f(0.998)), lod) * w; ws += w;
      }
      refl = acc / ws;
    } else { refl = lkReflSample(cuv, lod); }
    let edge = lkEdge(ruv2, 0.03) * step(0.0, q.z);
    refl = mix(select(skyR, refl, harb > 0.5), refl, edge);

    // vertically stretched glitter of bright sources, broken into dashes by the wave facets
    if (lkU.tune.x > 0.0) {
      let rms = max(sqrt(dot(sc, sc) * LK_MSS * 0.5), 0.002);
      let along = dot(g, fw) / rms; let across = dot(g, sd) / rms;
      // Glints are laid out in view-angle space so they keep a plausible size at grazing angles:
      // short horizontal dashes, each borrowing light from its own patch of the source.
      let graze = 1.0 - smoothstep(0.03, 0.25, V.y);
      let az = atan2(fw.x, fw.y) / 6.2831853;   // whole turns, so the pattern wraps cleanly
      let dep = asin(clamp(V.y, 0.0, 1.0));
      let jit0 = vec2f(across * 0.03, along * 0.05);
      let f1 = lkBake(vec2f(az * 24.0, dep * 60.0) + jit0 * 0.4 + vec2f(t * 0.004, t * 0.012), 1, 1.5);
      let f2 = lkBake(vec2f(az * 70.0, dep * 170.0) + jit0 - vec2f(t * 0.006, -t * 0.02) + 0.37, 1, 1.5);
      let jit = (vec2f(f1.r, f2.g) - 0.5) * 2.4 + vec2f(clamp(across, -2.0, 2.0), clamp(along, -2.0, 2.0)) * 0.3;
      let guv = mix(b0.xy, ruv2, vec2f(0.85, 0.35)) + jit * vec2f(0.0025 + 0.004 * graze, 0.008);
      let st = textureSampleLevel(lkStreakT, linearClamp, clamp(guv, vec2f(0.001), vec2f(0.999)), 0.0).rgb;
      let dash0 = smoothstep(0.15, 1.7, abs(along + 0.3)) * (0.6 + 0.8 * midN.b);
      let fleck = smoothstep(0.47, 0.68, f2.b * 0.6 + f1.g * 0.4 + along * 0.04);
      let dash = mix(dash0, (0.12 + 1.5 * fleck) * (0.3 + 0.9 * dash0), 0.25 + 0.45 * graze);
      let resolved = 1.0 - smoothstep(0.5, 2.0, sig / rms);
      let sp = mix(0.8, dash * 2.6, 0.4 + 0.6 * resolved);
      glit = st * sp * lkU.tune.x * edge * mix(0.7, 1.0, smoothstep(0.004, 0.03, V.y));
      let gl = luminance(glit) * world.world.y;
      glit *= 1.0 / (1.0 + gl * 0.15);
    }
  } else {
    refl = skyR * (1.0 - harb * 0.95);
  }
  refl *= lkU.tune.z;

  // ---------- sun / moon glitter ----------
  var spec = vec3f(0.0);
  {
    let isMoon = world.lightColor.w > 0.5;
    let Ls = select(world.sunDir.xyz, world.moonDir.xyz, isMoon);
    if (Ls.y > -0.02 && sh > 0.001) {
      let srcR = select(0.0047, 0.012, isMoon);
      let s2 = max(vari, 0.0) + srcR * srcR * 0.5 + 0.00008;
      var sp = lkSpec(N, V, Ls, s2);
      // unresolved facets sparkle instead of forming a smooth sheen
      let gl = lkGlitter(p, fp, t, g);
      let rough = smoothstep(0.0005, 0.01, vari);
      sp *= mix(1.0, gl, rough * 0.85);
      let Fs = lkFresnel(max(dot(V, normalize(V + Ls)), 0.0));
      let gain = select(0.6, 1.2, isMoon);
      spec = keyC * min(sp * Fs * gain, 400.0 / max(world.world.y * max(luminance(keyC), 1e-3), 1e-3) ) * sh;
      let cap = select(24.0, 5.0, isMoon) / max(world.world.y, 0.05);
      spec = spec / (1.0 + luminance(spec) / cap);
    }
  }

  // ---------- local lights ----------
  var loc = vec3f(0.0); var locDiff = vec3f(0.0);
  {
    let ci = clusterIndex(i.clip.xy, vz); let cnt = min(clusterCount(ci), 16u);
    for (var k = 0u; k < cnt; k++) {
      let l = clusterLight(ci, k); let at = lightAttenuation(l, P);
      if (at > 0.0) { locDiff += l.color.rgb * at; }
    }
    let ng = i32(lkU.counts2.x);
    for (var k = 0; k < ng; k++) {
      let a = lkU.glints[k * 2]; let c = lkU.glints[k * 2 + 1];
      let dl = a.xyz - P; let d2 = dot(dl, dl); let Ll = dl * inverseSqrt(d2);
            let ang = a.w * a.w / d2;
      let s2 = vari + ang * 0.5 + 0.0004 + c.w;
      let H = V + Ll;
      if (H.y <= 0.0) { continue; }
      let Hn = normalize(H);
      // anisotropic slope lobe: stretched along the line of sight, as real glitter paths are
      let fw = normalize(dl.xz + vec2f(1e-5, 0.0)); let sd = vec2f(-fw.y, fw.x);
      let hs = Hn.xz / max(Hn.y, 0.05) - N.xz / max(N.y, 0.2);
      let e = vec2f(dot(hs, fw), dot(hs, sd));
      let own = step(0.0006, c.w);
      let sa = s2 * 5.0 + mix(0.0025, 0.004, own); let sb = s2 * 0.8 + mix(0.00012, 0.0002, own);
      let m2 = e.x * e.x / sa + e.y * e.y / sb;
      if (m2 > 10.0) { continue; }
      let D = exp(-m2) / (PI * sqrt(sa * sb));
      let sp = D / (4.0 * max(nv, 0.05)) * lkFresnel(max(dot(V, Hn), 0.0)) * smoothstep(10.0, 6.0, m2);
      let brk = mix(0.25 + 1.8 * smoothstep(0.2, 1.6, abs(dot(g, fw)) / max(sqrt(dot(sc, sc) * LK_MSS * 0.5), 0.002)), 1.0, own * 0.5);
      loc += c.rgb * sp * brk / (d2 + 4.0) * 0.5;
    }
    loc = min(loc, vec3f(30.0 / max(world.world.y, 0.05)));
  }
  body += mix(lkU.scatter.rgb, vec3f(dot(lkU.scatter.rgb, vec3f(0.333))), 0.6) * locDiff * 0.12;

  var col = mix(body, refl, F) + spec + loc + glit * max(F, 0.25);
  if (lkU.mass[1].w > 0.001) { col = lkMass(col, P, -V, g); }

  // ---------- foam ----------
  var foam = 0.0;
  {
    let near = 1.0 - smoothstep(250.0, 900.0, dist);
    // contact & shoreline: use vertical depth, and for steep contacts the horizontal gap
    let sn = textureLoad(lkSceneN, vec2i(i.clip.xy), 0).xyz;
    let steep = 1.0 - smoothstep(0.5, 0.85, sn.y);
    let gap = mix(vdepth, min(vdepth, thick * 0.5), steep);
    let energy = 0.12 + sea * 1.0;
    let reach = (0.05 + 0.5 * sea * sea + 0.1 * sea) * mix(1.0, 0.8, steep);
    if (gap < reach * 4.0 && near > 0.0 && rawD > 0.0) {
      let nz = lkBake(p / 23.0, 1, 1.0);
      let ph = t * (0.9 + sea * 0.5) + nz.r * 9.0 + dot(p, vec2f(0.05, 0.03));
      let lap = sin(gap / reach * 5.0 - ph * 1.6);
      let surge = 0.5 + 0.5 * sin(ph * 0.8);
      let edgeF = 1.0 - smoothstep(0.0, reach * (0.35 + 0.5 * surge), gap);
      let bands = smoothstep(0.55, 1.0, lap) * (1.0 - smoothstep(reach * 0.5, reach * 3.5, gap)) * smoothstep(0.3, 0.6, nz.g);
      foam = (edgeF * 0.6 + bands * 0.5 * smoothstep(0.15, 0.6, sea)) * min(energy * 1.3, 1.2) * near * (1.0 - harb * 0.8);
    }
    // whitecaps
    if (lkU.env.w > 0.01) {
      let crest = smoothstep(0.1, 0.7, i.base.x / max(lkU.sea.y, 0.1));
      let il = 1.0 / lkU.cascL.x; let il2 = 1.0 / lkU.cascL.y;
      let ax = textureSampleGrad(lkAuxT, lkAniso, (p + warp) * il, 0, ddx * il, ddy * il);
      let ax2 = textureSampleGrad(lkAuxT, lkAniso, (p + warp) * il2, 1, ddx * il2, ddy * il2);
      let comp = -(ax.y + ax.z) * 1.6 - (ax2.y + ax2.z) * 2.4;
      let brk = lkBake(p / 37.0 + lkU.drift.xy * 0.01, 1, clamp(log2(fp * 28.0), 0.0, 8.0));
      let wdir = lkU.wind.xy; let wq = vec2f(dot(p, wdir), dot(p, vec2f(-wdir.y, wdir.x)));
      // crests break in short, ragged segments across the wind
      let seg = lkBake(vec2f(wq.x / 14.0 - t * 0.05, wq.y / 30.0), 1, clamp(log2(fp * 50.0), 0.0, 8.0));
      var wc = smoothstep(0.8, 2.0, comp + crest * 0.5 + ax.x * 0.15 + (brk.b - 0.5) * 1.0 + (seg.g - 0.5) * 1.3);
      // breaking lips on the lee face of the higher crests
      let lee = -dot(i.base.yz, wdir) / max(lkU.sea.y * 0.12, 0.02);
      let lip = smoothstep(0.3, 0.55, i.base.x / max(lkU.sea.y, 0.1) + (seg.b - 0.5) * 0.6) * smoothstep(0.0, 0.9, lee) * smoothstep(0.45, 0.65, seg.r + (brk.g - 0.5) * 0.8);
      wc = max(wc, lip * 1.2 * min(lkU.look.z, 1.2));
      let resid = smoothstep(0.6, 2.2, ax.x + (brk.r - 0.5) * 2.0 + (seg.a - 0.6) * 1.5) * 0.35;
      // wind-drawn streaks of old foam
      let streak = lkBake(vec2f(wq.x / 160.0 - t * 0.003, wq.y / 22.0 + brk.g * 0.3), 1, clamp(log2(fp * 40.0), 0.0, 8.0)).a;
      foam = max(foam, (wc * 0.85 + resid * 0.8 + smoothstep(0.75, 1.0, streak) * 0.22) * lkU.env.w * att);
    }
    if (rip.z + wk.x + wk.w > 0.01) {
      let ch = lkBake(p / 4.1 + vec2f(t * 0.02, -t * 0.013), 1, clamp(log2(fp * 250.0), 0.0, 8.0));
      let rag = smoothstep(0.3, 0.75, ch.b * 0.6 + ch.r * 0.4 + (ch.a - 0.6) * 0.5);
      foam = max(foam, min(rip.z * (0.35 + 0.9 * rag), 0.62));
      foam = max(foam, min((wk.x * 0.7 + wk.w * 0.25) * (0.5 + 0.8 * rag), 0.6));
    }
    foam = max(foam, kel.w * 0.45 + kel.z * 0.2 * smoothstep(0.4, 1.0, kel.z));
    foam = max(foam, lkFalls(p, t));
    foam *= 1.0 - ice;
  }
  let ambUp = lkAmbientUp(P) * (1.0 - harb * 0.9);
  if (foam > 0.01) {
    let fl = clamp(log2(fp * 1024.0 / 3.1), 0.0, 10.0);
    let fl2 = clamp(log2(fp * 1024.0 / 11.0), 0.0, 10.0);
    let dr = lkU.drift.xy * 0.05;
    let fw2 = (lkBake(p / 5.3 + dr * 0.02, 1, 3.0).rg - 0.5) * 0.9;
    let f1 = textureSampleGrad(lkBakeT, lkAniso, (p + dr + fw2) / 3.1 + g * 0.02, 0, ddx / 3.1, ddy / 3.1);
    let f2 = textureSampleGrad(lkBakeT, lkAniso, (p - dr * 0.7 - fw2 * 2.0) / 11.0, 0, ddx / 11.0, ddy / 11.0);
    let pat = f1.r * 0.5 + f2.r * 0.4 + f1.b * 0.15 + (f1.g - 0.4) * 0.25;
    let cov = saturate(foam);
    let fm = smoothstep(1.0 - cov, 1.0 - cov + 0.35, pat * 1.15 + 0.1) ;
    let fa = mix(fm, cov * 0.6, smoothstep(4.0, 8.0, fl)) * saturate(cov * 3.0);
    let diff = ambUp + keyC * sh * (max(dot(N, L), 0.0) * 0.8 + 0.2) / PI + locDiff / PI;
    let fcol = vec3f(0.62, 0.66, 0.67) * diff * (0.7 + 0.4 * f1.g);
    // aerated water under the foam
    col += lkU.scatter.rgb * 3.0 * (ambUp + keyIn * 0.3) * cov * mix(0.5, 0.6 * smoothstep(0.3, 0.8, pat + f2.b * 0.3 - 0.1), 1.0 - lkU.env.w);
    col = mix(col, fcol, fa * (0.45 + 0.4 * cov));
  }
  col += (ambUp + keyC * sh * 0.2) * rainHit * 0.25;

  // ---------- ice shading ----------
  if (ice > 0.001) {
    let drift = lkBake(p / 23.0, 1, 1.0);
    let shoreK = 1.0 - saturate(fd.y / 10.0);
    let frost = smoothstep(0.3, 0.8, iceT.y + (drift.r - 0.5) * 0.7 + shoreK * 0.25);
    let snowC = smoothstep(0.55, 0.8, drift.b * 0.7 + iceT.y * 0.3 + shoreK * 0.3 - 0.05) * world.weather2.y;
    let diff = ambUp + keyC * sh * max(L.y, 0.0) / PI + locDiff / PI;
    // clear black ice with milky veils and trapped bubbles
    let deep = body * 0.7 + vec3f(0.015, 0.03, 0.035) * diff;
    var ic = mix(deep, refl, clamp(F + 0.03, 0.0, 1.0));
    let veil = vec3f(0.36, 0.43, 0.46) * diff;
    ic = mix(ic, veil, saturate(frost * 0.6 + iceT.x * 0.55 + iceRim * 0.35 + smoothstep(0.6, 0.9, iceT.z) * 0.15 * frost));
    let Ni = normalize(vec3f((iceT.y - 0.5) * 0.06, 1.0, (iceT.w - 0.5) * 0.04));
    ic += min(keyC * sh * lkSpec(Ni, V, L, 0.003) * lkFresnel(max(dot(V, normalize(V + L)), 0.0)) * 0.5, vec3f(8.0));
    ic = mix(ic, vec3f(0.78, 0.81, 0.86) * diff, snowC * 0.85);
    col = mix(col, ic, ice);
  }

  col = applyFog(col, P);

  // soft intersection
  let soft = saturate(thick / (0.04 + 0.10 * sea + fp * 1.5));
  let edgeA = mix(soft, 1.0, ice * 0.7);
  col = mix(lkSceneAt(uv), col, edgeA);

  if (lkU.tune.w > 0.5) {
    let m = i32(lkU.tune.w);
    if (m == 1) { col = refl; } else if (m == 2) { col = body; } else if (m == 3) { col = vec3f(F); } else if (m == 4) { col = glit * 4.0; }
    else if (m == 5) { col = N * 0.5 + 0.5; col = vec3f(g * 5.0 + 0.5, 0.5); } else if (m == 6) { col = vec3f(sig * 10.0); } else if (m == 7) { col = vec3f(foam, turb, 0.0); }
    else if (m == 8) { col = textureSampleLevel(lkCaustT, linearRepeat, p / 5.3, 0, 0.0).rgb * 0.3; }
  }
  if (any(col != col)) { col = vec3f(0.0); }
  return vec4f(clamp(col, vec3f(0.0), vec3f(30000.0)), 1.0);
}
`;
