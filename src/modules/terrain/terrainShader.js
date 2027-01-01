import { LAND_COMMON } from './shared.wgsl.js';
import { MAT } from './texgen.js';
import { C } from './util.js';

export const MAT_BINDINGS = /* wgsl */`
@group(3) @binding(5) var matA: texture_2d_array<f32>;
@group(3) @binding(6) var matB: texture_2d_array<f32>;
@group(3) @binding(7) var matS: sampler;
@group(3) @binding(8) var landShadowTex: texture_2d<f32>;
${Object.entries(MAT).map(([k, v]) => `const M_${k.toUpperCase()}: i32 = ${v};`).join('\n')}
`;

export const MAT_LIB = /* wgsl */`
struct MS { c: vec3f, h: f32, n: vec2f, r: f32, ao: f32 };
var<private> gDx: vec2f; var<private> gDy: vec2f;

fn msamp(l: i32, uv: vec2f, k: f32) -> MS {
  let a = textureSampleGrad(matA, matS, uv, l, gDx * k, gDy * k);
  let b = textureSampleGrad(matB, matS, uv, l, gDx * k, gDy * k);
  return MS(a.rgb, a.a, b.xy * 2.0 - 1.0, b.z, b.w);
}
// Anti-tiled lookup: two differently transformed taps cross-faded by low-frequency noise.
fn mtile(l: i32, p: vec2f, scale: f32, sel: f32) -> MS {
  let k = 1.0 / scale;
  let idx = sel * 8.0; let i = floor(idx); let fr = fract(idx);
  let o1 = sin(vec2f(3.0, 7.0) * (i + 1.0)); let o2 = sin(vec2f(3.0, 7.0) * (i + 2.0));
  let a = msamp(l, p * k + o1, k);
  let b = msamp(l, p * k + o2, k);
  let t = smoothstep(0.2, 0.8, fr + (b.h - a.h) * 0.6);
  return MS(mix(a.c, b.c, t), mix(a.h, b.h, t), mix(a.n, b.n, t), mix(a.r, b.r, t), mix(a.ao, b.ao, t));
}
fn mmix(a: MS, b: MS, t: f32) -> MS { return MS(mix(a.c, b.c, t), mix(a.h, b.h, t), mix(a.n, b.n, t), mix(a.r, b.r, t), mix(a.ao, b.ao, t)); }

// Set up anisotropic gradients for a ground plane projection.
fn landFootprint(si: SurfaceInput, N: vec3f) {
  let px = si.dist * 2.0 * view.camFwd.w * view.viewport.w;
  let V = si.V; let nv = max(abs(dot(N, V)), 0.08);
  var d = V.xz; let l = length(d); d = select(vec2f(1, 0), d / l, l > 1e-4);
  gDy = d * px / nv; gDx = vec2f(-d.y, d.x) * px;
}

// Height-aware blend weight.
fn hb(w: f32, ha: f32, hb_: f32, soft: f32) -> f32 {
  let a = ha + (1.0 - w) * 1.2; let b = hb_ + w * 1.2;
  let m = max(a, b) - soft;
  let wa = max(a - m, 0.0); let wb = max(b - m, 0.0);
  return saturate1(wb / max(wa + wb, 1e-4)) * smoothstep(0.0, 0.08, w) + 0.0 * w;
}
fn hblend(w: f32, ha: f32, hB: f32) -> f32 {
  if (w <= 0.001) { return 0.0; } if (w >= 0.999) { return 1.0; }
  return saturate1(hb(w, ha, hB, 0.25));
}

// ---- triplanar rock ----
struct RS { c: vec3f, n: vec3f, h: f32, r: f32, ao: f32 };
fn rockTri(P: vec3f, N: vec3f, scale: f32, px: f32, l: i32) -> RS {
  var w = pow(abs(N), vec3f(6.0)); w = w / (w.x + w.y + w.z);
  let k = 1.0 / scale; let g = vec2f(px * k * 1.2, 0.0); let g2 = vec2f(0.0, px * k * 1.2);
  var o: RS; o.c = vec3f(0.0); o.n = vec3f(0.0); o.h = 0.0; o.r = 0.0; o.ao = 0.0;
  // strata dip slightly across the world
  let Q = vec3f(P.x, P.y + P.x * 0.18 + P.z * 0.1, P.z);
  if (w.x > 0.02) {
    let uv = vec2f(Q.z, -Q.y) * k; let a = textureSampleGrad(matA, matS, uv, l, g, g2); let b = textureSampleGrad(matB, matS, uv, l, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.x; o.h += a.a * w.x; o.r += b.z * w.x; o.ao += b.w * w.x; o.n += vec3f(0.0, -t.y, t.x) * w.x;
  }
  if (w.y > 0.02) {
    let uv = Q.xz * k + 0.31; let a = textureSampleGrad(matA, matS, uv, l, g, g2); let b = textureSampleGrad(matB, matS, uv, l, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.y; o.h += a.a * w.y; o.r += b.z * w.y; o.ao += b.w * w.y; o.n += vec3f(t.x, 0.0, t.y) * w.y;
  }
  if (w.z > 0.02) {
    let uv = vec2f(Q.x, -Q.y) * k + 0.57; let a = textureSampleGrad(matA, matS, uv, l, g, g2); let b = textureSampleGrad(matB, matS, uv, l, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.z; o.h += a.a * w.z; o.r += b.z * w.z; o.ao += b.w * w.z; o.n += vec3f(t.x, -t.y, 0.0) * w.z;
  }
  return o;
}
fn rmix(a: RS, b: RS, t: f32) -> RS { return RS(mix(a.c, b.c, t), mix(a.n, b.n, t), mix(a.h, b.h, t), mix(a.r, b.r, t), mix(a.ao, b.ao, t)); }

var<private> gLedge: f32 = 0.4;
// Multi-scale gneiss. Returns albedo in c and a world normal offset in n.
fn rockSurface(P: vec3f, N: vec3f, dist: f32, px: f32) -> RS {
  let big = lnoise(P.xz / 900.0 + P.y / 2000.0, 0.0);
  let mid = lnoise(vec2f(P.x + P.z * 0.6, P.y * 1.3 + P.z * 0.5) / 160.0, log2(max(px * 3.2, 1.0)));
  var r: RS;
  let nearW = 1.0 - smoothstep(25.0, 90.0, dist);
  let farW = smoothstep(180.0, 700.0, dist);
  if (farW < 0.999) {
    r = rockTri(P, N, 23.0, px, M_ROCK);
    if (nearW > 0.001) {
      let d = rockTri(P + 3.7, N, 4.3, px, M_ROCK2);
      let comb = RS(r.c * (0.55 + d.c * 0.9), r.n * 0.8 + d.n * 0.9, r.h * 0.5 + d.h * 0.5, d.r, r.ao * mix(1.0, d.ao, 0.8));
      r = rmix(r, comb, nearW);
    }
  }
  gLedge = 0.4;
  if (farW > 0.001) {
    let cr = rockTri(P + 11.0, N, 170.0, px, M_CRAG);
    let cr2 = rockTri(P + 57.0, N, 61.0, px, M_CRAG);
    let t = cr.c.r * 0.65 + cr2.c.r * 0.35;
    gLedge = mix(0.4, cr.c.g * 0.7 + cr2.c.g * 0.3, farW);
    let fr = RS(vec3f(t * 1.05), cr.n * 1.1 + cr2.n * 0.6, cr.h * 0.6 + cr2.h * 0.4, 0.85, mix(1.0, cr.ao * cr2.ao, 0.8));
    if (farW < 0.999) { r = rmix(r, fr, farW); } else { r = fr; }
  }
  // province tint: grey gneiss, warmer schist, dark basalt-like bands
  var base = mix(${C('#5f5e5b')}, ${C('#6a645c')}, smoothstep(0.35, 0.65, big.r));
  base = mix(base, ${C('#4e5054')}, smoothstep(0.5, 0.75, big.g) * 0.7);
  base *= 0.75 + 0.5 * mid.r;
  // vertical water staining
  let sx = vec2f((P.x * 0.8 + P.z * 0.6) / 140.0 + big.r, P.y / 500.0);
  let streak = lnoise(sx, log2(max(px * 8.0, 1.0))).g;
  let stain = smoothstep(0.5, 0.75, streak) * (1.0 - abs(N.y) * 0.7);
  var c = base * (mix(vec3f(0.45), r.c, 0.8) * 2.1);
  c *= 1.0 - stain * 0.22;
  // lichen flecks
  let lich = smoothstep(0.62, 0.8, mid.a * 0.6 + r.h * 0.5) * smoothstep(0.2, 0.8, N.y + 0.3);
  c = mix(c, c * vec3f(1.15, 1.15, 0.95) + vec3f(0.02, 0.022, 0.015), lich * 0.5);
  r.c = c; r.r = clamp(r.r - stain * 0.15, 0.5, 1.0);
  return r;
}

// Long range terrain shadow baked per sun direction.
fn landShadow(p: vec3f) -> f32 {
  let uv = (p.xz - land.fld0.xy) * land.fld0.z;
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  let s = textureSampleLevel(landShadowTex, linearClamp, select((p.xz - land.fld1.xy) * land.fld1.z, uv, e > 0.0), 0.0);
  var sh: f32;
  if (e > 0.0) { sh = s.r; } else { sh = s.g; }
  if (e > 0.0 && e < 0.05) { sh = mix(textureSampleLevel(landShadowTex, linearClamp, (p.xz - land.fld1.xy) * land.fld1.z, 0.0).g, s.r, e / 0.05); }
  return sh;
}
// Apply far terrain shadow where cascades end.
fn landFarShadow(p: vec3f, dist: f32) -> f32 {
  if (land.tune2.y < 0.5) { return 1.0; } // the renderer provides its own
  let cnt = i32(world.shadowParams.y);
  var far = 0.0; if (cnt > 0) { far = world.shadowSplits[cnt - 1]; }
  let w = smoothstep(far * 0.7, far * 1.05, dist);
  if (w <= 0.0) { return 1.0; }
  return mix(1.0, landShadow(p), w * world.lightDir.w);
}
var<private> gShadow: f32 = 1.0;
fn landShade(si: SurfaceInput, s: Surface) -> vec4f {
  // one call site: each inlined copy of shadeSurface adds over a second of compile time
  var c = shadeSurface(si, s);
  if (gShadow < 0.999) {
    let lit = c;
    let amb = s.albedo * ambientDiffuse(si.worldPos, s.normal, 0.0) * s.ao;
    c = mix(min(amb, lit), lit, gShadow);
  }
  return vec4f(applyFog(c, si.worldPos), 1.0);
}

// Snow lying on high ground outside winter, lingering in gullies and on north faces.
fn landAltSnow(P: vec3f, N: vec3f, curv: f32, nz: f32) -> f32 {
  let p = world.season.x;
  // snowline height over the year
  let q = landGrow(p);
  var line = 1500.0;
  line = mix(line, 520.0, 1.0 - smoothstep(0.0, 0.3, q));
  line = mix(line, 1050.0, smoothstep(0.1, 0.3, q) * (1.0 - smoothstep(0.3, 0.4, q)));
  line = mix(line, 1350.0, smoothstep(0.25, 0.4, q));
  line = mix(line, 950.0, smoothstep(0.55, 0.68, q));
  line = mix(line, 300.0, smoothstep(0.68, 0.8, q));
  let north = saturate1(-N.z * 1.5 + 0.3);
  let h = P.y + (0.5 - curv) * 500.0 + north * 120.0 + (nz - 0.5) * 260.0;
  return smoothstep(line, line + 120.0, h);
}
`;

export const terrainCode = (holes) => LAND_COMMON + MAT_BINDINGS + MAT_LIB + holes + /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  // CDLOD morph. instParams: x = morph start, y = 1/(morph end - start), z = grid quads, w = level
  let ip = (*v).instParams;
  var g = (*v).localPos.xz;
  var sc = (*v).model[0].x;
  if (ip.z < 20.0) { g = floor(g * 0.5); sc *= 2.0; }
  let w0 = (*v).origin.xz + g * sc;
  let h0 = landHeight(w0);
  let d = distance(vec3f(w0.x, h0, w0.y), land.cam.xyz);
  let m = saturate1((d - ip.x) * ip.y);
  let fr = fract(g * 0.5) * 2.0;
  let xz = w0 - fr * sc * m;
  let h = select(h0, landHeight(xz), m > 0.0);
  (*v).worldPos = vec3f(xz.x, h, xz.y);
  let e = max(landCell(xz), sc);
  (*v).worldNormal = landNormal(xz, e);
  (*v).user = vec2f(ip.w, m);
}
`;

export const TERRAIN_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let P = si.worldPos; let dist = si.dist;
  let px = dist * 2.0 * view.camFwd.w * view.viewport.w;
  let cell = landCell(P.xz);
  var N = landNormal(P.xz, max(cell, px * 1.5));
  let F = landFields(P.xz);
  let slope = length(N.xz) / max(N.y, 0.05);   // rise over run
  landFootprint(si, N);

  let nl = log2(max(px * 512.0, 1.0));
  let n0 = lnoise(P.xz / 3100.0, max(nl - 11.6, 0.0));
  let pth = landPath(P.xz);
  let CV = landCover(P.xz, P.y, F, pth, nl);
  let n1 = CV.n1; let n2 = CV.n2; let n3 = CV.n3;
  let S = landSeason((n1.r - 0.5) * 0.05 + (n2.g - 0.5) * 0.02);
  let near = 1.0 - smoothstep(40.0, 160.0, dist);
  let sel = n2.r;

  // macro breakup texture at two scales
  let mac = msamp(M_MACRO, P.xz / 420.0, 1.0 / 420.0);
  var mac2 = msamp(M_MACRO, rot2(2.1) * P.xz / 71.0 + (n1.rg - 0.5) * 0.6, 1.0 / 71.0);
  let mac3 = msamp(M_MACRO, rot2(0.4) * P.xz / 23.0, 1.0 / 23.0);
  mac2 = mmix(mac2, mac3, 0.45);

  // ---------- ground layers ----------
  let moist = CV.moist;
  let gv = CV.gv;
  var gcol = landGrassCol(S, gv, moist);
  gcol = mix(gcol, landLawnCol(S, gv), F.lawn);
  // montane moss heath
  let alpine = smoothstep(550.0, 900.0, P.y + (n1.r - 0.5) * 300.0);
  gcol = mix(gcol, mix(${C('#66634f')}, ${C('#585c4a')}, n2.r), alpine * 0.7);

  var gm: MS;
  let gfar = MS(vec3f(0.40 + (mac2.c.g - 0.4) * 0.16 + (mac.c.g - 0.4) * 0.12 + (n3.r - 0.5) * 0.08), 0.4 + mac2.c.g * 0.3, (mac2.n + mac.n) * 0.3, 0.9, 0.88 + mac2.c.g * 0.12);
  if (near > 0.0) {
    var gn = mtile(M_GRASS, P.xz, 3.1, sel);
    // second, larger and rotated scale hides repetition
    let g2 = msamp(M_GRASS, rot2(1.3) * P.xz / 8.3, 1.0 / 8.3);
    gn.c = gn.c * (0.72 + g2.c * 0.65); gn.n = gn.n * 0.5 + g2.n * 0.2;
    gm = mmix(gfar, gn, near);
  } else { gm = gfar; }
  var alb = gcol * gm.c * 2.5;
  // sward relief that carries on past the end of the blade grass
  let sw = lnoise(P.xz / 5.3, max(nl - 2.4, 0.0));
  let sward = smoothstep(0.35, 0.68, sw.r * 0.55 + n3.g * 0.45 + (n2.r - 0.5) * 0.6);
  alb *= mix(1.0, mix(0.82, 1.14, sward), (1.0 - F.lawn * 0.7) * (1.0 - smoothstep(150.0, 500.0, dist)));
  let flw = landFlowers(P.xz, nl);
  if (flw.a > 0.01) {
    let farF = smoothstep(30.0, 200.0, dist);
    let speck = mix(smoothstep(0.5, 0.8, sw.a * 0.6 + gm.h * 0.6) * 0.6, 0.55 + (mac3.c.g - 0.4) * 0.8 + (n3.r - 0.5) * 0.4, farF);
    // spring meadows carry their colour furthest
    let fk = mix(0.7, mix(0.5, 0.85, S.spring), farF);
    alb = mix(alb, flw.rgb * 0.8, saturate1(flw.a * speck * fk) * (1.0 - F.lawn * mix(0.7, 0.45, S.spring)) * (1.0 - smoothstep(300.0, 500.0, P.y)) * smoothstep(4.0, 12.0, P.y));
  }
  var hgt = gm.h; var tn = gm.n * 0.6; var rough = 0.92; var ao = mix(1.0, gm.ao, 0.8);

  // peat & bog in wet hollows
  var bog = 0.0;
  if (moist > 0.6 && F.lawn < 0.9) {
    let Nb = landNormal(P.xz, 14.0); let sb = length(Nb.xz) / max(Nb.y, 0.05);
    bog = smoothstep(0.72, 0.9, moist + (n3.r - 0.5) * 0.2) * (1.0 - smoothstep(0.04, 0.12, sb)) * (1.0 - F.lawn) * (1.0 - smoothstep(0.2, 0.6, F.canopy)) * smoothstep(0.4, 0.65, n1.r + mac2.c.b * 0.3);
  }
  // heather
  let hw = CV.heath;
  if (hw > 0.01) {
    var m = MS(vec3f(0.42 + (mac2.c.g - 0.4) * 0.3, 0.35 + (mac.c.g - 0.4), n2.r), mac2.c.g, mac2.n * 0.6, 0.9, 0.8);
    if (near > 0.0) { m = mmix(m, mtile(M_HEATHER, P.xz, 4.3, sel), near); }
    let w = mix(hw, hblend(hw, hgt, m.h), 0.6) * 0.92;
    var hc = landHeatherCol(S, saturate1(m.c.b * 0.6 + n1.g * 0.6 - 0.1));
    var S2 = S; S2.bloom = 0.0;
    hc = mix(landHeatherCol(S2, 0.5), hc * 1.1, saturate1(m.c.g * 1.5));
    alb = mix(alb, hc * m.c.r * 2.0, w); hgt = mix(hgt, m.h, w); tn = mix(tn, m.n, w); ao = mix(ao, m.ao, w);
  }
  // bracken
  let bw = CV.bracken;
  if (bw > 0.01) {
    var m = MS(vec3f(0.45 + (mac2.c.g - 0.4) * 0.3), mac2.c.g, mac2.n * 0.6, 0.85, 0.8);
    if (near > 0.0) { m = mmix(m, mtile(M_BRACKEN, P.xz, 5.3, sel), near); }
    let w = mix(bw, hblend(bw, hgt, m.h), 0.5) * 0.9;
    alb = mix(alb, landBrackenCol(S, gv) * m.c * 2.1, w); hgt = mix(hgt, m.h, w); tn = mix(tn, m.n * 0.6, w); ao = mix(ao, m.ao, w * 0.7);
  }
  // gorse
  let gorse = landGorse(P.xz, nl) * (1.0 - F.lawn * 0.9) * (1.0 - smoothstep(250.0, 420.0, P.y)) * smoothstep(0.04, 0.2, slope + CV.bracken * 0.3 + CV.heath * 0.2) * smoothstep(4.0, 12.0, P.y);
  if (gorse > 0.01) {
    let dots = mix(smoothstep(0.35, 0.6, mac3.c.g + (0.5 - n3.b) * 0.5 + 0.12), 0.75, smoothstep(400.0, 1500.0, dist));
    let gw = gorse * smoothstep(50.0, 150.0, dist);
    alb = mix(alb, ${C('#3e4a2c')}, gw * 0.5);
    alb = mix(alb, ${C('#d0a820')} * (0.75 + 0.4 * n3.a), gw * dots * 0.8);
  }
  // forest floor: litter, moss cushions and creeping green
  let ff = CV.forest;
  if (ff > 0.01) {
    var m = MS(vec3f(0.4, 0.5, 0.5), 0.4, vec2f(0.0), 0.85, 0.9);
    var cu = MS(vec3f(0.4, 0.5, 0.5), 0.4, vec2f(0.0), 0.9, 0.9);
    if (near > 0.0) {
      m = mmix(m, mtile(M_LITTER, P.xz, 2.0, sel), near);
      cu = mmix(cu, msamp(M_HEATHER, rot2(0.8) * P.xz / 2.6, 1.0 / 2.6), near);
    }
    let w = hblend(ff * 0.9, hgt, m.h + 0.1);
    var lc = mix(${C('#3e3228')}, mix(${C('#5c4630')}, ${C('#7a5c3c')}, m.c.g), m.c.b);
    lc = mix(lc, ${C('#6a4a30')}, m.c.b * step(0.7, fract(m.c.g * 5.0)) * 0.5);
    lc = mix(lc, mix(${C('#7e6038')}, ${C('#6a4632')}, m.c.g), S.autumn * (1.0 - F.conifer) * m.c.b * 0.7);
    lc *= (m.c.r * 2.5) * (0.8 + 0.4 * sw.g);
    let mossy = smoothstep(0.4, 0.6, n2.g * 0.8 + (moist - 0.5) * 0.6 + (n3.g - 0.5) * 0.6 + (sw.r - 0.5) * 0.5 + F.forbid * 0.08 + F.conifer * 0.06 + 0.04 + (cu.h - 0.4) * 0.6);
    let mc = landMossCol(S) * mix(vec3f(0.85, 1.0, 0.9), vec3f(1.15, 1.05, 0.8), sw.g) * (0.45 + cu.c.r * 1.6);
    let green = smoothstep(0.45, 0.65, n3.r * 0.6 + sw.g * 0.5 + (n2.r - 0.5) * 0.5) * S.green * (1.0 - F.conifer * 0.5);
    lc = mix(lc, gcol * gm.c * 2.0 * vec3f(0.85, 0.95, 0.85), green * 0.5 * (1.0 - F.forbid * 0.6));
    lc = mix(lc, mc, mossy * 0.9);
    lc *= 1.0 - F.forbid * 0.08;
    alb = mix(alb, lc, w); hgt = mix(hgt, mix(m.h, cu.h, mossy), w); tn = mix(tn, mix(m.n, cu.n, mossy) * 1.1, w); ao = mix(ao, mix(m.ao, cu.ao, mossy), w * 0.8);
  }
  // soil: bog peat, stream mud, worn verges
  let bank = CV.bank;
  let verge = (1.0 - smoothstep(0.0, 1.5 + n3.g * 2.0, pth.x)) * 0.6;
  let soilW = max(max(bog * 0.7, bank * 0.7), verge * (1.0 - F.lawn * 0.5));
  if (soilW > 0.01) {
    var m = MS(vec3f(0.5), 0.5, vec2f(0.0), 0.7, 1.0);
    if (near > 0.0) { m = mmix(m, mtile(M_SOIL, P.xz, 3.7, sel), near); }
    let w = hblend(soilW, hgt, m.h);
    var sc = mix(${C('#4a3b2c')}, ${C('#3a2e24')}, max(bog, bank * 0.6));
    sc = mix(sc, ${C('#5e5c34')}, bog * smoothstep(0.4, 0.65, n3.g) * 0.7);
    alb = mix(alb, sc * m.c * 2.0, w); hgt = mix(hgt, m.h, w); tn = mix(tn, m.n, w);
    rough = mix(rough, mix(0.85, 0.62, max(bog, bank)), w);
  }

  // scree
  let scrW = saturate1(F.scree * 1.4 + (n2.r - 0.5) * 0.8 + (mac.c.r - 0.5) * 0.8 - 0.3) * smoothstep(0.05, 0.3, F.scree) * (1.0 - F.canopy);
  let scrW2 = max(scrW, alpine * smoothstep(0.45, 0.7, mac.c.b + (n2.g - 0.5) * 0.5) * 0.8);
  if (scrW2 > 0.01) {
    var m = MS(vec3f(0.5 + (mac2.c.g - 0.4) * 0.3 + (mac.c.r - 0.5) * 0.2), 0.5, mac2.n * 0.5, 0.8, 0.9);
    if (near > 0.0) { m = mmix(m, mtile(M_SCREE, P.xz, 4.1, sel), near); }
    let w = hblend(scrW2, hgt, m.h);
    alb = mix(alb, ${C('#6e6c68')} * m.c * 2.0 * (0.8 + 0.4 * n1.g), w); hgt = mix(hgt, m.h, w); tn = mix(tn, m.n, w); ao = mix(ao, m.ao, w); rough = mix(rough, 0.8, w);
  }

  // shore shingle and lake bed
  // shingle lies on gentle bars; steep cut banks stay earthy or turfed
  let barW = (1.0 - smoothstep(-0.8, 0.6 + n2.g * 3.0 * (1.0 - smoothstep(0.2, 0.6, slope)), pth.z + (n3.r - 0.5) * 2.5));
  let shW = max(CV.shore, barW * 0.95);
  if (shW > 0.01) {
    var m = MS(vec3f(0.5), 0.5, vec2f(0.0), 0.7, 1.0);
    if (near > 0.0) { m = mmix(m, mmix(mtile(M_SHINGLE, P.xz, 1.7, sel), msamp(M_SCREE, P.xz / 3.1, 1.0 / 3.1), smoothstep(0.4, 0.7, n3.g) * 0.6), near); }
    let w = hblend(shW, hgt, m.h + 0.1);
    var sc = mix(${C('#6e6962')}, ${C('#5f5a52')}, n2.g) * mix(vec3f(0.5), m.c, 0.75) * 2.0;
    sc = mix(sc, ${C('#3a352c')} * m.c * 2.0, smoothstep(0.0, 6.0, -P.y));
    alb = mix(alb, sc, w); hgt = mix(hgt, m.h, w); tn = mix(tn, m.n, w); ao = mix(ao, m.ao, w); rough = mix(rough, 0.75, w);
  }

  // ---------- rock ----------
  let outcrop = (mac.c.b - 0.5) * 0.5 + (n2.r - 0.5) * 0.35 + (mac2.c.b - 0.5) * 0.25;
  // grass and heath hold on surprisingly steep Highland slopes; rock breaks through on ribs and high faces
  let veg = 1.0 - smoothstep(250.0, 900.0, P.y);
  var rw = smoothstep(0.8, 1.15, slope + outcrop * 1.5 + (F.curv - 0.5) * 1.2 + alpine * 0.2 - veg * 0.22 - F.canopy * 0.25);
  // broken outcrops stepping across open hillsides
  let farH = smoothstep(120.0, 400.0, dist) * (1.0 - F.lawn) * (1.0 - smoothstep(0.3, 0.7, F.canopy));
  if (farH > 0.01 && slope > 0.25) {
    let ob = msamp(M_MACRO, rot2(1.2) * P.xz / 190.0 + 0.4, 1.0 / 190.0);
    let strata = 0.5 + 0.5 * sin((P.y + P.x * 0.12 + (n1.r - 0.5) * 160.0) / 9.0);
    let oc = ob.c.b * 0.55 + mac2.c.b * 0.3 + strata * 0.22 + (F.curv - 0.5) * 1.2 + slope * 0.35 + smoothstep(100.0, 500.0, P.y) * 0.12 - 0.2;
    rw = max(rw, smoothstep(0.58, 0.66, oc) * smoothstep(0.25, 0.45, slope) * farH * 0.95);
  }
  rw = max(rw, F.rock * smoothstep(0.25, 0.6, slope + outcrop));
  rw = max(rw, smoothstep(0.72, 0.85, mac.c.b * 0.7 + n1.r * 0.45 + (F.curv - 0.5)) * smoothstep(150.0, 400.0, P.y) * 0.9);
  var wn = normalize(N + vec3f(tn.x, 0.0, tn.y));
  var rockAmt = 0.0;
  // knobbly relief and drainage striping on open hillsides beyond the near field
  let hill = smoothstep(0.15, 0.5, slope) * smoothstep(60.0, 250.0, dist) * (1.0 - F.lawn);
  if (hill > 0.01 && rw < 0.99) {
    let cr = rockTri(P + 57.0, N, 61.0, px, M_CRAG);
    let c2 = msamp(M_CRAG, (P.xz + 131.0) / 230.0 + P.y / 900.0, 1.0 / 230.0);
    let cr2 = RS(c2.c, vec3f(c2.n.x, 0.0, c2.n.y), c2.h, c2.r, c2.ao);
    wn = normalize(wn + (cr.n * 0.6 + cr2.n * 0.7) * hill);
    alb *= mix(1.0, (0.62 + cr.c.r * 0.55 + cr2.c.r * 0.35) * (1.0 - cr.c.b * 0.25 - cr2.c.b * 0.25), hill);
    // patches of heath, bracken and bilberry mottling the sward
    let mot = smoothstep(0.45, 0.65, cr2.c.g * 0.6 + mac2.c.g * 0.6);
    let motc = mix(landHeatherCol(S, n2.r), landBrackenCol(S, n1.g), smoothstep(0.4, 0.6, n1.g)) * 1.1;
    alb = mix(alb, motc * (0.7 + cr.c.r * 0.6), mot * hill * 0.45 * (1.0 - alpine));
    ao *= mix(1.0, cr.ao * cr2.ao, hill * 0.8);
  }
  if (rw > 0.01) {
    let r = rockSurface(P, N, dist, px);
    let w = hblend(rw, hgt * 0.8, r.h);
    var rc = r.c;
    // turf and heath clinging to ledges and gullies
    let turf = smoothstep(0.45, 0.8, N.y * 0.8 + (gLedge - 0.4) * 0.9 + (n3.g - 0.5) * 0.3 + (mac2.c.g - 0.4) * 0.4 - r.h * 0.3 + veg * 0.12) * (1.0 - alpine * 0.7);
    let tc = mix(gcol, landHeatherCol(S, n2.r) * 1.1, saturate1(F.heather * 1.5 + (n1.g - 0.5)));
    rc = mix(rc, tc * 0.85 * (0.7 + r.h * 0.6), turf * 0.75);
    alb = mix(alb, rc, w); wn = normalize(mix(wn, normalize(N + r.n * 1.1), w));
    rough = mix(rough, r.r, w); ao = mix(ao, r.ao, w); hgt = mix(hgt, r.h, w); rockAmt = w;
  }

  // ---------- paths ----------
  var pm = 0.0;
  if (pth.x < 3.0) {
    let pw = CV.path;
    if (pw > 0.01) {
      var m = MS(vec3f(0.5), 0.5, vec2f(0.0), 0.85, 1.0);
      if (near > 0.0) { m = mmix(m, mtile(M_PATH, P.xz, 3.3, sel), near); }
      pm = hblend(pw * mix(0.8, 1.0, pth.y), hgt, m.h);
      let pc = mix(${C('#5e4c3a')}, ${C('#857a6a')}, pth.y) * m.c * 2.0;
      alb = mix(alb, pc, pm); wn = normalize(mix(wn, normalize(N + vec3f(m.n.x, 0.0, m.n.y)), pm));
      rough = mix(rough, m.r, pm); hgt = mix(hgt, m.h, pm); ao = mix(ao, m.ao, pm);
    }
  }

  // ---------- distant canopy ----------
  let canopyFar = smoothstep(0.15, 0.7, F.canopy) * smoothstep(land.tune2.x * 0.5, land.tune2.x, dist);
  let under = smoothstep(0.2, 0.9, F.canopy);
  if (canopyFar > 0.0) {
    let cc = landCanopyCol(F.conifer, F.forbid, n2.r, select(n1.g * 0.7, 0.4 + landGrove(P.xz) * 0.5, S.spring > 0.3)) * (0.55 + mac2.c.g * 0.9);
    alb = mix(alb, cc, canopyFar * 0.85);
  }
  // drainage lines darken and green the hillsides; ribs dry out
  let runnel = smoothstep(0.25, 0.7, F.flow) * smoothstep(0.15, 0.5, slope) * (1.0 - F.lawn);
  alb *= mix(vec3f(1.0), vec3f(0.72, 0.78, 0.72), runnel * (1.0 - rockAmt * 0.5));
  alb *= 1.0 + (F.curv - 0.5) * 0.35 * smoothstep(100.0, 600.0, dist);
  // macro tonal variation
  alb *= 0.82 + 0.36 * n0.r;
  alb *= mix(vec3f(1.0), vec3f(1.06, 1.0, 0.92), n0.g);

  // wind sheen rolling over open grass at mid distance
  let open = (1.0 - rockAmt) * (1.0 - under) * (1.0 - pm);
  if (open > 0.1 && dist < 900.0) {
    let gust = landGust(P.xz);
    alb *= 1.0 + gust * 0.10 * open * saturate1(world.wind.z * 1.5) * (1.0 - smoothstep(300.0, 900.0, dist));
  }

  // ---------- wetness ----------  (own response; engine weather still adds its share through wetMask)
  // With the full renderer, rain wetness, puddles and lying snow go through applyWeather (footprints, SSR).
  let ext = land.tune2.z;
  let wetG = world.weather2.x * (1.0 - ext);
  let shoreWet = 1.0 - smoothstep(0.1, 0.9 + n3.r * 0.6, P.y);
  let wet = max(max(wetG, shoreWet * (1.0 - ext * 0.5)), max(bank * 0.7, bog * 0.4));
  let porous = mix(0.3, 1.0, max(rockAmt, max(pm, soilW)));
  alb *= mix(1.0, mix(0.75, 0.55, porous), wet);
  rough = mix(rough, mix(0.7, 0.4, porous), wet * 0.9);
  var spec = mix(0.25, 0.45, max(wet * porous, rockAmt * 0.6));
  // puddles in ruts and hollows
  let pud = max(world.weather2.z, wetG * 0.5) * (1.0 - smoothstep(0.03, 0.12, slope)) * (1.0 - ext);
  if (pud > 0.01) {
    let pn = n3.g * 0.6 + n2.r * 0.5 + (0.5 - hgt) * 0.3 + pm * 0.18 + bog * 0.2 + (0.5 - F.curv) * 0.5;
    let pw = smoothstep(0.78 - pud * 0.15, 0.82 - pud * 0.15, pn) * (1.0 - rockAmt);
    alb *= 1.0 - pw * 0.5; rough = mix(rough, 0.04, pw); wn = normalize(mix(wn, vec3f(0, 1, 0), pw)); spec = mix(spec, 0.5, pw);
  }

  // ---------- snow ----------
  var cover = 0.0;
  let altS = landAltSnow(P, N, F.curv, n1.r * 0.6 + mac.c.r * 0.4);
  let sg = max(S.snow * (1.0 - ext), altS * (1.0 - S.snow * ext));
  if (sg > 0.001 && P.y > -0.5) {
    let up = mix(N.y, wn.y, 0.4);
    let hold = up + (0.5 - F.curv) * 0.5 + (n2.r - 0.5) * 0.25 + (mac.c.r - 0.5) * 0.3 + (hgt - 0.5) * -0.2;
    let th = mix(1.0, 0.55, sg);
    cover = smoothstep(th - 0.06, th + 0.1, hold);
    cover *= smoothstep(0.0, 0.3, sg * 1.4 - (n1.g * 0.5 + n3.r * 0.3) + 0.15);
    cover *= 1.0 - pm * 0.3 * (0.5 + n3.g);
    cover *= 1.0 - under * 0.45 * (1.0 - canopyFar);
    cover *= smoothstep(0.0, 0.8, P.y) * smoothstep(-0.5, 1.0, pth.z);
    if (cover > 0.0) {
      var expo = 1.0;
      if (dist < 250.0) { expo = mix(skyExposure(P, N), 1.0, smoothstep(150.0, 250.0, dist)); }
      cover *= mix(0.35, 1.0, smoothstep(0.2, 0.8, expo + (n3.r - 0.5) * 0.5));
      var m = MS(vec3f(0.5), 0.5, mac2.n * 0.25, 0.6, 1.0);
      if (near > 0.0) { m = mmix(m, msamp(M_SNOW, P.xz / 6.0, 1.0 / 6.0), near); }
      alb = mix(alb, LAND_SNOW * (0.94 + m.c.r * 0.12), cover);
      wn = normalize(mix(wn, normalize(N + vec3f(m.n.x, 0.0, m.n.y) * 0.8 + vec3f(tn.x, 0.0, tn.y) * 0.15), cover));
      rough = mix(rough, m.r, cover); ao = mix(ao, 1.0, cover * 0.7); spec = mix(spec, 0.4, cover);
    }
  }

  (*s).albedo = alb;
  (*s).normal = wn;
  (*s).roughness = rough;
  (*s).specular = spec;
  (*s).ao = ao * mix(mix(0.45, 0.7, ext), 1.0, F.ao) * (1.0 - under * mix(0.35, 0.15, ext) * (1.0 - canopyFar) * (0.4 + 0.6 * max(S.green, F.conifer)));
  (*s).height = saturate1(hgt - pm * 0.2 + (1.0 - porous) * 0.6);
  (*s).cavity = 1.0 - ao;
  // paths are trodden, stream beds and steep rock shed snow, gullies hold it
  (*s).snowMask = ext * saturate1(1.0 - pm * 0.22 * (0.5 + n3.g) - under * 0.3) * smoothstep(-0.5, 1.0, pth.z) * (1.0 - smoothstep(1.3, 2.4, slope + (F.curv - 0.5) * 0.8 + (n2.r - 0.5) * 0.5) * 0.7);
  (*s).wetMask = ext * mix(0.6, 1.0, porous);
  (*s).sheen = 0.25 * open * (1.0 - cover);
  gShadow = landFarShadow(P, dist);
  if (land.tune.z > 0.5) { (*s).albedo = mix(vec3f(F.canopy, F.heather, F.moist), vec3f(si.user.x / 10.0), 0.0); }
}
`;

export const TERRAIN_SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return landShade(si, s); }`;
