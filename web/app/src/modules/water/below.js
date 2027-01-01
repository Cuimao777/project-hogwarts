// The surface seen from underneath. The medium between camera and surface is applied later
// by the composite pass.
import { REFRACT_WGSL } from './refract.js';

export const BELOW_WGSL = REFRACT_WGSL + /* wgsl */`
@group(2) @binding(5) var lkDomeT: texture_2d<f32>;

// Radiance of the world above in direction T.
fn lkAbove(T: vec3f, lod: f32) -> vec3f {
  let sky = sampleEnv(T, 0.1 + lod * 0.08);
  if (lkU.reflCam.w < 1.5) {
    let q = lkProj(view.viewProj, view.camPos.xyz + T * 400.0);
    let e = lkEdge(q.xy, 0.15) * step(0.0, q.z);
    if (e > 0.0 && lkDepthAt(q.xy) <= 0.0) { return mix(sky, lkSceneAt(q.xy), e); }
    return sky;
  }
  var direct = vec3f(0.0); var e = 0.0;
  if (lkU.below.x < 0.5) {
    let c = lkU.reflVP * vec4f(T, 0.0);
    if (c.w > 1e-4) {
      let n = c.xy / c.w; let uv = vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5);
      e = lkEdge(uv, 0.08);
      if (e > 0.0) { direct = lkReflSample(uv, lod); }
      if (e >= 1.0) { return direct; }
    }
  }
  let duv = lkDomeUV(T);
  let dm = textureSampleLevel(lkDomeT, linearClamp, duv, lod + 0.15);
  var fill = sky;
  if (dm.a < 0.98) {
    let wide = textureSampleLevel(lkDomeT, linearClamp, duv, 5.0);
    fill = mix(sky, wide.rgb / max(wide.a, 1e-3), saturate(wide.a * 3.0));
  }
  fill = dm.rgb + fill * (1.0 - dm.a);
  return mix(fill, direct, e);
}

// Transmitted direction for a ray rd meeting a facet whose upward normal is up. w = margin inside the window.
fn lkTransmit(rd: vec3f, up: vec3f, ic: f32) -> vec4f {
  let ci = clamp(dot(rd, up), -1.0, 1.0);
  let i = acos(ci);
  let o = min(lkRefractOut(i, ic), 1.56);
  var t = rd - up * ci; let tl = length(t);
  t = select(vec3f(1, 0, 0), t / max(tl, 1e-5), tl > 1e-5);
  let T = t * sin(o) + up * cos(o);
  return vec4f(normalize(vec3f(T.x, max(T.y, 0.01), T.z)), ic - i);
}

// Smooth travelling undulation. Returns (slope.xy, curvature), each roughly unit variance.
fn lkSwell(q0: vec2f, t: f32) -> vec3f {
  let wd = lkU.wind.xy; let ws = vec2f(-wd.y, wd.x);
  let q = q0 + 0.25 * vec2f(sin(q0.y * 1.7 + t * 0.21) + 0.5 * sin(q0.x * 2.9 - t * 0.3), sin(q0.x * 1.9 - t * 0.17) + 0.5 * sin(q0.y * 3.3 + t * 0.26));
  var o = vec3f(0.0);
  var ang = array<f32, 7>(0.0, 0.75, -0.9, 1.9, -2.3, 0.35, -0.4);
  var fr = array<f32, 7>(5.0, 6.3, 7.9, 9.7, 11.3, 14.1, 17.3);
  var am = array<f32, 7>(1.0, 0.85, 0.75, 0.6, 0.55, 0.45, 0.4);
  for (var i = 0; i < 7; i++) {
    let d = wd * cos(ang[i]) + ws * sin(ang[i]);
    let ph = dot(q, d) * fr[i] - t * sqrt(fr[i]) * 0.75 + f32(i) * 1.7;
    let env = 0.65 + 0.35 * sin(dot(q, vec2f(-d.y, d.x)) * fr[i] * 0.37 + f32(i) * 2.3 + t * 0.2);
    // slightly peaked crests
    let c = cos(ph) + 0.25 * cos(2.0 * ph);
    o += vec3f(d * c, -sin(ph)) * am[i] * env;
  }
  return o * 1.5;
}

// Band-limited FFT ripples, roughly unit variance.
fn lkRip(uv: vec2f, layer: i32, lod: f32) -> vec3f {
  let s = textureSampleLevel(lkSlopeT, linearRepeat, uv, layer, lod);
  let a = textureSampleLevel(lkAuxT, linearRepeat, uv, layer, lod);
  return vec3f(s.xy * 8.0, -(a.y + a.z) * 8.0);
}

// Mirror image of nearby submerged geometry, found in screen space. a = confidence.
fn lkMirrorBelow(P: vec3f, R: vec3f, jit: f32) -> vec4f {
  var s = 0.6 + jit * 0.6;
  for (var i = 0; i < 10; i++) {
    let X = P + R * s;
    let q = lkProj(view.viewProj, X);
    if (q.z <= 0.0 || any(q.xy < vec2f(0.0)) || any(q.xy > vec2f(1.0))) { break; }
    let d = lkDepthAt(q.xy);
    if (d > 0.0) {
      let dz = q.z - linearDepth(d);
      if (dz > 0.0 && dz < 1.0 + s * 0.5) {
        let H = worldFromDepth(q.xy, d);
        if (H.y < lkU.time.z - 0.1) {
          let T = exp(-lkU.ext.g * s * 1.2);
          return vec4f(lkSceneAt(q.xy), T * lkEdge(q.xy, 0.12));
        }
      }
    }
    s = s * 1.45 + 0.4;
  }
  return vec4f(0.0);
}

fn lkShadeBelow(P: vec3f, V: vec3f, g: vec2f, vari: f32, uv: vec2f, dist: f32, thick: f32, rawD: f32, harb: f32, ice: f32, ddx: vec2f, ddy: vec2f) -> vec3f {
  let rd = -V;
  let ic = lkCritInc();
  let p = P.xz;
  let t = lkU.time.x;
  let wob = lkU.below.y;
  let fp = max(length(ddx), length(ddy));
  let fpMin = min(length(ddx), length(ddy));

  // Pattern scale follows the viewer's depth so the undulation keeps a readable angular size.
  let cdep = clamp(-lkU.time.w, 1.5, 16.0);
  let zl = log2(cdep / 1.5);
  let z0 = floor(zl); let zf = smoothstep(0.0, 1.0, zl - z0);
  var sw = vec3f(0.0); var rp = vec3f(0.0); var fn2 = vec2f(0.0); var cz = 0.0; var czf = 0.0; var patchN = 0.5;
  for (var k = 0; k < 2; k++) {
    let w = select(1.0 - zf, zf, k == 1);
    if (w < 0.01) { continue; }
    let sc = 1.25 * exp2(z0 + f32(k));
    let q = p / sc + (z0 + f32(k)) * 3.7;
    let fq = (fp * 0.6 + fpMin * 0.4) / sc;
    sw += lkSwell(q * 0.8, t) * w * (1.0 - smoothstep(0.08, 0.4, fq));
    let tile = 4.0;
    let l0 = log2(max(fq * 256.0 / tile, 1e-3));
    rp += lkRip(q / tile, 1, max(2.3, l0 + 0.5)) * w;
    let tile2 = 1.7;
    let l1 = log2(max(fq * 256.0 / tile2, 1e-3));
    fn2 += textureSampleLevel(lkSlopeT, linearRepeat, q.yx / tile2 + 0.21, 2, max(1.5, l1 + 0.3)).yx * 6.5 * w;
    cz += textureSampleLevel(lkCaustT, linearRepeat, q / tile, 1, max(1.2, l0 + 1.0)).r * w;
    czf += textureSampleLevel(lkCaustT, linearRepeat, q.yx / tile2 + 0.21, 0, max(1.0, l1 + 1.0)).r * w;
    patchN += (lkBake(q / 9.0 + vec2f(t * 0.004, t * 0.003), 1, 4.0).r - 0.5) * w;
  }
  let nrm = inverseSqrt((1.0 - zf) * (1.0 - zf) + zf * zf);
  sw *= nrm; rp *= nrm; fn2 *= nrm; cz = 1.0 + (cz - 1.0) * nrm; czf = 1.0 + (czf - 1.0) * nrm;
  patchN = 0.5 + (patchN - 0.5) * nrm * 2.0;
  let sea = saturate(lkU.sea.x * 1.5);
  let amp = (0.85 + 0.7 * sea) * wob * (1.0 - harb * 0.6);
  let rough = smoothstep(0.35, 0.75, patchN);   // patches where ripples run

  let i0 = acos(clamp(rd.y, -1.0, 1.0));
  let rimD = ic - i0;                       // > 0 inside the window
  let nearRim = exp(-abs(rimD) * 6.0);
  let fw = rd.xz / max(length(rd.xz), 0.05);

  // ---- window shape ----
  let gw = (sw.xy * 0.016 + rp.xy * 0.006 * (0.5 + rough)) * amp + g * 0.2;
  let upT = normalize(vec3f(-gw.x, 1.0, -gw.y));
  let R4 = lkTransmit(rd, upT, ic);
  let gf = gw + (sw.xy * 0.005 + rp.xy * 0.026 + fn2 * 0.016) * amp * (0.5 + 0.7 * rough);
  let upF = normalize(vec3f(-gf.x, 1.0, -gf.y));
  let mF = ic - acos(clamp(dot(rd, upF), -1.0, 1.0));
  let soft = 0.005 + sqrt(vari) * 0.4 + clamp(fp * 0.02, 0.0, 0.04);
  let mE = mix(R4.w, mF, 0.75);
  let open = smoothstep(-soft, soft, mE);

  // ---- total internal reflection ----
  let L0 = lkU.light.rgb;
  let med = lkU.scatW.rgb;
  let gr = (sw.xy * 0.07 + rp.xy * 0.05 * (0.5 + rough) + fn2 * 0.02) * max(amp, 0.3) + g * 0.5;
  var N = normalize(vec3f(gr.x, -1.0, gr.y));
  if (dot(N, V) < 0.03) { N = normalize(N + V * (0.03 - dot(N, V))); }
  let Rr = reflect(rd, N);
  let Rd = normalize(vec3f(Rr.x, -abs(Rr.y) - 0.02, Rr.z));
  let R0 = normalize(vec3f(rd.x, -abs(rd.y) - 0.02, rd.z));
  let base = lkInscatter(P - vec3f(0, 0.05, 0), R0, 200.0) * lkPhaseW(R0);
  var tir = lkInscatter(P - vec3f(0, 0.05, 0), Rd, 200.0) * lkPhaseW(Rd);
  let facet = clamp(dot(gr, fw) / 0.08, -2.0, 2.0);
  let far = smoothstep(0.02, 0.3, rd.y);
  tir = mix(base, tir, 0.5 + 0.5 * far);
  tir *= mix(0.9, clamp(0.6 + 0.3 * facet, 0.28, 1.3), far);
  tir *= mix(1.0, 0.82 + 0.2 * min(cz, 3.0), far);
  // mirrored lakebed in the shallows
  let fd = lkField(p);
  let bedD = max(-fd.x, 0.5);
  let tb = bedD / max(-Rd.y, 0.08);
  if (tb < 40.0) {
    let bp = p + Rd.xz * tb;
    let bd = max(-lkField(bp).x, 0.3);
    let bc = textureSampleLevel(lkCaustT, linearRepeat, bp / 6.5, 0, 3.0).r;
    let bn = lkBake(bp / 23.0, 1, 4.0).r;
    let bedC = vec3f(0.16, 0.14, 0.10) * (0.6 + 0.8 * bn) * L0 * lkDown(bd) * (0.6 + 0.5 * min(bc, 2.5));
    let Tb = exp(-lkU.ext.rgb * tb * 1.3);
    tir = mix(tir, bedC * (0.8 + 0.25 * facet), Tb * 0.7);
  }
  // mirrored objects standing under the surface
  if (open < 0.99 && dist < 40.0 && lkU.misc.z > 0.5) {
    let Rm = normalize(mix(R0, Rd, 0.6));
    let mr = lkMirrorBelow(P, Rm, ign(uv * view.viewport.xy));
    tir = mix(tir, mr.rgb * 0.85, mr.a * 0.8);
  }
  // silvery sheen: facets just outside the window catch light scattered under the surface
  let toward = saturate(1.0 + min(rimD, 0.0) * 3.0);
  let sheen = toward * toward * saturate(0.2 + 0.6 * facet + 0.25 * (cz - 1.0));
  let silver = mix(med, vec3f(0.07, 0.085, 0.095), 0.55);
  tir += L0 * silver * sheen * 1.1;
  // thin bright lines where facets focus
  let lines = smoothstep(1.3, 3.0, cz) * far;
  let lines2 = smoothstep(1.6, 3.5, czf) * far * (0.3 + rough);
  tir += L0 * silver * (lines * (0.2 + 0.6 * toward) + lines2 * (0.1 + 0.4 * toward));

  // ---- light through the window ----
  var trans = vec3f(0.0);
  var tr = 0.0;
  let u = saturate(R4.w / ic);            // 0 at the rim, 1 overhead
  if (open > 0.001) {
    // liquid wobble applied in output space so it stays even across the window
    let T0 = R4.xyz;
    // scenery low over the horizon keeps a smoother, gentler undulation so its silhouette survives
    let low = 1.0 - smoothstep(0.3, 0.75, T0.y);
    let off = (sw.xy * mix(0.021, 0.016, low) + rp.xy * mix(0.009, 0.004, low) * (0.4 + 1.0 * rough) + fn2 * 0.003 * rough * (1.0 - low)) * amp * (1.0 + nearRim * 0.2);
    let T = normalize(vec3f(T0.x + off.x, max(T0.y + dot(off, fw) * 0.7, 0.01), T0.z + off.y));
    let path = dist * lkU.below.z;
    let lod = 0.2 + min(sqrt(vari) * 3.0, 1.0) + (1.0 - smoothstep(0.0, 0.07, u)) * 0.8 + clamp((path - 3.0) * 0.12, 0.0, 2.2) + rough * 0.3;
    trans = lkAbove(T, lod);
    // faint dispersion toward the rim
    let disp = (1.0 - smoothstep(0.0, 0.3, u)) * 0.007;
    if (disp > 0.001) {
      let o2 = vec3f(fw.x, 0.0, fw.y) * disp;
      trans = vec3f(lkAbove(normalize(T + o2), lod).r, trans.g, lkAbove(normalize(T - o2), lod).b);
    }
    if (lkU.reflCam.w < 1.5) { // otherwise both are baked into the capture, masked by scenery
      let cap = 12.0 / max(world.world.y, 0.05);
      trans = trans / (1.0 + luminance(trans) / cap);
      let sd = max(dot(T, world.lightDir.xyz), 0.0);
      trans += world.lightColor.rgb * (pow(sd, 400.0) * 3.0 + pow(sd, 30.0) * 0.15) * (1.0 - world.fogParams2.w * 0.8) * lkHorizon(p);
    }

    // focusing by the wave lenses
    trans *= clamp(1.0 + (sw.z * 0.12 + rp.z * 0.08 * (0.4 + rough)) * min(amp, 1.5), 0.7, 1.4);
    trans *= 0.93 + 0.08 * min(cz, 3.0);
    // steep ripple faces flash back the depths in thin slivers, mostly near the rim and in rough patches
    let face = dot(fn2, fw) * 0.9 + dot(rp.xy, fw) * 0.45 + sw.z * 0.2;
    let edgeK = exp(-max(rimD, 0.0) * 7.0);
    let brk = smoothstep(2.0, 2.5, face + rough * 0.4 + edgeK * 1.3) * saturate(wob) * (0.25 + 0.75 * edgeK);
    // Fresnel loss toward the rim
    let so = min(lkRefractOut(ic - max(mF, 0.0), ic), 1.5707);
    let F = lkFresnel(cos(so));
    tr = open * (1.0 - min(F, 0.5) * 0.6) * (1.0 - brk * 0.7);

    // absorption that grows with the path through the water, beyond what the composite adds
    let A = exp(-vec3f(0.22, 0.065, 0.105) * (path + 1.3));
    let veil = L0 * med * 2.4;
    trans = mix(trans, vec3f(luminance(trans)), 0.08 + 0.25 * (1.0 - A.g));
    trans = trans * A * lkU.tune2.z * 1.3 + veil * (1.0 - A.g) * mix(0.8, 0.6, low);
    trans *= 1.0 - harb * 0.9;
  }
  var c = mix(tir, trans, tr);

  // shimmering rim where the window closes
  let rimW = 0.010 + soft;
  let m1 = R4.w / (rimW * 1.6); let m2 = mE / rimW;
  let rim = exp(-m1 * m1);
  let rim2 = exp(-m2 * m2);
  let flick = saturate(0.3 + 0.45 * rp.z + 0.5 * (czf - 0.8) + 0.3 * sw.z);
  let rimC = mix(vec3f(1.0, 0.86, 0.72), vec3f(0.6, 0.95, 1.0), saturate(m2 * 0.5 + 0.5));
  let glow = exp(-abs(R4.w) * 16.0);
  c += L0 * (rimC * (rim * 0.07 + rim2 * 0.32) * (0.3 + 1.6 * flick * flick) + vec3f(0.6, 0.95, 1.0) * glow * 0.02) * (1.0 - harb) * lkU.below.w;

  // geometry standing in the water just above (hulls, piers, rocks)
  if (rawD > 0.0 && thick < 6.0) {
    let q = clamp(uv + gw * 0.3, vec2f(0.001), vec2f(0.999));
    let nearC = lkSceneAt(select(uv, q, lkDepthAt(q) > 0.0));
    c = mix(nearC, c, smoothstep(1.5, 6.0, thick) * 0.7 + 0.3 * (1.0 - tr) * smoothstep(0.2, 1.5, thick));
  }
  c = mix(c, L0 * 0.12, ice * 0.8);
  return c;
}
`;
