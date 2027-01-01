import { LAND_COMMON } from './shared.wgsl.js';
import { MAT_BINDINGS, MAT_LIB } from './terrainShader.js';
import { C, f } from './util.js';
import { GRAIN } from './gen/geology.js';

// Vertex channels: extra.x = ao, extra.y = relative height on the face, extra.z = nearness to the terrain seam,
// extra.w = per-block tone (0 = none), color.r = mossiness, color.g = tint variation, color.b = per-instance scale hint
export const rockCode = (chutes = []) => LAND_COMMON + MAT_BINDINGS + MAT_LIB + /* wgsl */`
// Spray-soaked rock around the great falls.
fn fallWet(P: vec3f) -> f32 {
  var w = 0.0;
  ${chutes.map((c) => `{ let r = P.xz - vec2f(${f(c.L.x)}, ${f(c.L.z)}); let d = vec2f(${f(c.L.dx)}, ${f(c.L.dz)});
    let al = dot(r, d); let ac = abs(dot(r, vec2f(-d.y, d.x))); let k = saturate1(1.0 - P.y / ${f(c.H)});
    let g = ${f(c.hw)} * (1.1 + 1.3 * k * k) + 4.0;
    w = max(w, (1.0 - smoothstep(g * 0.8, g * 1.9 + 6.0, ac)) * smoothstep(-30.0, -8.0, al) * (1.0 - smoothstep(40.0, 70.0, al)) * (1.0 - smoothstep(${f(c.H - 2)}, ${f(c.H + 6)}, P.y))); }`).join('\n  ')}
  return w;
}

// ---- hero rock: the sea stacks and the near face of Raven Head ----
const G_CA = ${f(Math.cos(GRAIN.yaw))}; const G_SA = ${f(Math.sin(GRAIN.yaw))};
const G_DIP = vec2f(${f(GRAIN.dip[0])}, ${f(GRAIN.dip[1])});
fn heroMask(P: vec3f) -> f32 {
  return smoothstep(380.0, 400.0, P.x) * (1.0 - smoothstep(700.0, 760.0, P.x)) * smoothstep(560.0, 600.0, P.z) * (1.0 - smoothstep(960.0, 1000.0, P.z));
}
fn heroHash(n: f32) -> f32 { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
// Triplanar lookup in the structural frame, so lamination follows the bedding of the geometry.
fn heroTri(P: vec3f, N: vec3f, scale: f32, px: f32) -> RS {
  let G = vec3f(P.x * G_CA + P.z * G_SA, P.y + dot(P.xz, G_DIP), -P.x * G_SA + P.z * G_CA);
  let M = vec3f(N.x * G_CA + N.z * G_SA, N.y, -N.x * G_SA + N.z * G_CA);
  var w = pow(abs(M), vec3f(5.0)); w = w / (w.x + w.y + w.z);
  let k = 1.0 / scale; let g = vec2f(px * k * 0.8, 0.0); let g2 = vec2f(0.0, px * k * 0.8);
  var o: RS; o.c = vec3f(0.0); o.n = vec3f(0.0); o.h = 0.0; o.r = 0.0; o.ao = 0.0;
  var n = vec3f(0.0);
  if (w.x > 0.03) {
    let uv = vec2f(G.z, -G.y) * k; let a = textureSampleGrad(matA, matS, uv, M_HERO, g, g2); let b = textureSampleGrad(matB, matS, uv, M_HERO, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.x; o.h += a.a * w.x; o.r += b.z * w.x; o.ao += b.w * w.x; n += vec3f(0.0, -t.y, t.x) * w.x;
  }
  if (w.y > 0.03) {
    let uv = G.xz * k + 0.31; let a = textureSampleGrad(matA, matS, uv, M_HERO, g, g2); let b = textureSampleGrad(matB, matS, uv, M_HERO, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.y; o.h += a.a * w.y; o.r += b.z * w.y; o.ao += b.w * w.y; n += vec3f(t.x, 0.0, t.y) * w.y;
  }
  if (w.z > 0.03) {
    let uv = vec2f(G.x, -G.y) * k + 0.57; let a = textureSampleGrad(matA, matS, uv, M_HERO, g, g2); let b = textureSampleGrad(matB, matS, uv, M_HERO, g, g2); let t = b.xy * 2.0 - 1.0;
    o.c += a.rgb * w.z; o.h += a.a * w.z; o.r += b.z * w.z; o.ao += b.w * w.z; n += vec3f(t.x, -t.y, 0.0) * w.z;
  }
  o.n = vec3f(n.x * G_CA - n.z * G_SA, n.y, n.x * G_SA + n.z * G_CA);
  return o;
}
fn heroSurface(P: vec3f, N: vec3f, V: vec3f, dist: f32, px0: f32) -> RS {
  // keep grazing faces crisp
  let px = px0 * mix(1.6, 1.0, saturate1(abs(dot(N, V)) * 2.0));
  let Q = P - vec3f(500.0, 0.0, 800.0);
  let big = heroTri(Q, N, 41.0, px);
  var c = big.c; var n = big.n * 1.05; var h = big.h; var ao = big.ao; var r = big.r;
  let midW = 1.0 - smoothstep(160.0, 420.0, dist);
  if (midW > 0.01) {
    let m = heroTri(Q + vec3f(5.3, 1.7, 9.1), N, 13.0, px);
    c *= mix(1.0, m.c.g / 0.47, 0.8 * midW); n = n * mix(1.0, 0.8, midW) + m.n * 0.95 * midW; h = mix(h, h * 0.5 + m.h * 0.5, midW); ao *= mix(1.0, m.ao, 0.9 * midW); r = mix(r, m.r, midW);
  }
  let nearW = 1.0 - smoothstep(30.0, 90.0, dist);
  if (nearW > 0.01) {
    let d = heroTri(Q + vec3f(2.1, 7.7, 3.3), N, 3.3, px);
    c *= mix(1.0, d.c.g / 0.47, 0.7 * nearW); n += d.n * 0.75 * nearW; h = mix(h, h * 0.6 + d.h * 0.4, nearW); ao *= mix(1.0, d.ao, 0.7 * nearW);
    let fineW = 1.0 - smoothstep(6.0, 22.0, dist);
    if (fineW > 0.01) {
      let e = heroTri(Q + 1.3, N, 0.7, px);
      c *= mix(1.0, e.c.g / 0.47, 0.6 * fineW); n += e.n * 0.7 * fineW;
    }
  }
  // bedding: packages of beds with their own value, divided by fine partings
  let lod = log2(max(px0 * 512.0, 1.0));
  let wob = lnoise(Q.xz / 70.0, 0.0).r - 0.5;
  let bw = Q.y + dot(Q.xz, G_DIP) + wob * 1.5 + (h - 0.5) * 0.5;
  let side = 1.0 - smoothstep(0.55, 0.85, abs(N.y));
  let pk = bw / 7.0; let pi = floor(pk); let pf = fract(pk);
  let pv = mix(heroHash(pi), heroHash(pi + 1.0), smoothstep(0.85, 1.0, pf));
  let along = dot(Q.xz, vec2f(0.8, 0.6));
  let lam = lnoise(vec2f(along / 60.0, bw / 5.0), max(lod - 3.0, 0.0));
  let sub = bw / 1.7 + lam.r * 1.5; let sf = fract(sub);
  let part = (1.0 - smoothstep(0.0, 0.06 + px0 * 0.6, min(sf, 1.0 - sf))) * smoothstep(0.55, 0.7, lam.g) * (1.0 - smoothstep(0.1, 0.3, px0)) * side;
  n.y += (smoothstep(0.0, 0.1, sf) - smoothstep(0.1, 0.3, sf)) * 0.25 * part + part * select(-0.3, 0.3, sf < 0.5);
  var base = ${C('#5f5d5a')} * (0.88 + 0.24 * pv) * (0.95 + 0.1 * lam.r);
  base *= mix(vec3f(0.99, 1.0, 1.015), vec3f(1.025, 1.0, 0.97), pv);
  // broad weathering, kept gentle
  let broad = lnoise(vec2f(along, Q.y) / 220.0, 0.0);
  base *= 0.86 + 0.28 * broad.g;
  let streak = lnoise(vec2f(along / 90.0, Q.y / 400.0), max(lod - 6.5, 0.0)).g;
  var col = base * clamp((c / 0.47 - 1.0) * 1.3 + 1.0, vec3f(0.5), vec3f(1.6)) * (1.0 - part * 0.25) * (1.0 - smoothstep(0.55, 0.8, streak) * 0.15 * side);
  return RS(col, n, h, clamp(r, 0.6, 1.0), ao);
}
`;

export const ROCK_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  (*v).user = vec2f((*v).extra.x, (*v).extra.y);
  (*v).localPos = vec3f(length((*v).model[0].xyz), (*v).extra.z, (*v).extra.w);
  (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0);
}`;

export const ROCK_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let P = si.worldPos; let N = si.normal; let dist = si.dist;
  let px = dist * 2.0 * view.camFwd.w * view.viewport.w;
  let vao = max(si.user.x, 0.3); let rel = si.user.y;
  let seam = si.localPos.y; let blk = si.localPos.z;
  let mossy = si.color.r; let tint = si.color.g;
  let boulder = si.mat.params.y;
  var scale = 1.0; var r: RS;
  if (boulder > 0.5) {
    // boulders: fine-grained stone scaled to the instance
    scale = clamp(2.5 / max(si.localPos.x, 0.2), 0.8, 6.0);
    let Q = P * scale + si.instOrigin * 0.37;
    let d1 = rockTri(Q, N, 3.1, px * scale, M_ROCK2);
    let d2 = rockTri(Q + 7.1, N, 11.0, px * scale, M_ROCK);
    let tone = mix(vec3f(0.45), d1.c * 0.6 + d2.c * 0.4, 0.85) * 2.1;
    r = RS(${C('#62605c')} * tone, d1.n * 0.7 + d2.n * 0.5, d1.h * 0.6 + d2.h * 0.4, d1.r, d1.ao * mix(1.0, d2.ao, 0.6));
  } else {
    let hero = heroMask(P);
    if (hero < 0.999) { r = rockSurface(P, N, dist, px); }
    // sculpted faces keep crisp fracture detail further out than the heightfield does
    let midW = smoothstep(120.0, 260.0, dist) * (1.0 - smoothstep(900.0, 1800.0, dist)) * step(hero, 0.999);
    if (midW > 0.01) {
      let d = rockTri(P + 19.0, N, 57.0, px, M_ROCK);
      r.n = mix(r.n, d.n * 1.1 + r.n * 0.4, midW);
      r.c *= mix(vec3f(1.0), clamp(d.c * 2.05, vec3f(0.55), vec3f(1.5)), midW * 0.8);
      r.h = mix(r.h, d.h, midW); r.ao *= mix(1.0, d.ao, midW * 0.8);
    }
    if (hero > 0.001) {
      var hr = heroSurface(P, N, si.V, dist, px);
      let farW = smoothstep(500.0, 1400.0, dist);
      if (farW > 0.01) { let cr = rockTri(P + 11.0, N, 170.0, px, M_CRAG); hr.n = mix(hr.n, cr.n * 1.1, farW); hr.c *= mix(1.0, 0.75 + cr.c.r * 0.55, farW); }
      if (hero > 0.999) { r = hr; } else { r = rmix(r, hr, hero); }
    }
  }
  let calm = heroMask(P);
  var wn = normalize(N + r.n * mix(1.15, 0.9, boulder));
  let nl = log2(max(px * 512.0, 1.0));
  let q = vec2f(P.x + P.y * 0.37, P.z - P.y * 0.61);
  let n1 = lnoise(q / 90.0, max(nl - 6.5, 0.0));
  let n2 = lnoise(q / 11.0, max(nl - 3.5, 0.0));
  let S = landSeason((n1.r - 0.5) * 0.04);

  var alb = r.c * (0.85 + 0.3 * tint);
  // each fractured block has its own tone: fresh grey breaks, weathered buff, iron-stained
  if (blk > 0.004) {
    let b = blk;
    alb *= mix(mix(0.84, 1.16, b), mix(0.88, 1.12, b), calm);
    alb *= mix(vec3f(0.98, 1.0, 1.02), vec3f(1.04, 1.005, 0.96), smoothstep(0.35, 0.75, b * 0.6 + n1.r * 0.4));
  }
  // grime in cavities, paler worn edges
  alb *= mix(mix(0.5, 1.15, vao), mix(0.58, 1.15, vao), calm);
  // bedding colour bands following the same dip as the geometry
  let band = lnoise(vec2f((P.x * 0.9 + P.z * 0.3) / 300.0, (P.y + P.x * 0.13) / 40.0), max(nl - 6.0, 0.0)).r;
  alb *= mix(mix(vec3f(0.9, 0.915, 0.95), vec3f(1.08, 1.04, 0.98), smoothstep(0.3, 0.7, band)), vec3f(1.0), calm);

  // seepage streaks darken and gloss the face
  let st = lnoise(vec2f((P.x * 0.7 - P.z * 0.7) / 70.0 + n1.r * 0.3, P.y / 220.0), max(nl - 6.0, 0.0)).g;
  let seep = smoothstep(0.58, 0.78, st) * (1.0 - smoothstep(0.3, 0.7, abs(N.y))) * smoothstep(0.3, 0.6, n1.g);
  alb *= 1.0 - seep * 0.32;
  var rough = mix(max(r.r, 0.6), 0.45, seep * 0.7);

  let up = mix(N.y, wn.y, 0.4);
  let fine = lnoise(q / 2.3, max(nl - 1.2, 0.0));
  let fw = fallWet(P + (n1.rgb - 0.5) * 10.0);

  // lichen: pale grey-green rosettes and ochre crusts on exposed faces
  let lq = lnoise(q / 5.3 + 0.37, max(nl - 2.4, 0.0));
  let expo = smoothstep(0.45, 0.8, vao) * smoothstep(2.5, 7.0, P.y) * (1.0 - fw);
  let lich = smoothstep(0.6, 0.7, lq.r * 0.5 + n1.g * 0.4 + (r.h - 0.5) * 0.3 + (fine.a - 0.5) * 0.2 + 0.08) * expo;
  alb = mix(alb, ${C('#80846f')} * (0.7 + 0.5 * fine.r), lich * mix(0.4, 0.22, calm));
  let ochre = smoothstep(0.7, 0.78, lq.g * 0.6 + n2.r * 0.4 + (fine.g - 0.5) * 0.3 + 0.05) * expo * (1.0 - smoothstep(20.0, 80.0, P.y) * 0.6);
  alb = mix(alb, ${C('#8a6a3a')} * (0.7 + 0.5 * fine.a), ochre * mix(0.22, 0.08, calm));

  // turf and moss on ledges, and turf creeping over the seam with the terrain
  let F = landFields(P.xz);
  let rag = (n2.r - 0.5) * 0.5 + (n1.g - 0.5) * 0.4 + (fine.r - 0.5) * 0.35 - (r.h - 0.5) * 0.4;
  var ledge = smoothstep(0.68, 0.86, up + rag + (mossy - 0.5) * 0.4) * smoothstep(1.0, 5.0, P.y) * (1.0 - boulder * 0.6);
  let creep = smoothstep(0.35, 0.75, seam + rag * 0.9 + (up - 0.5) * 0.5) * smoothstep(0.15, 0.5, up) * smoothstep(0.8, 3.0, P.y) * (1.0 - F.rock * 0.5);
  ledge = max(ledge, creep) * (1.0 - fw * 0.8) * mix(1.0, smoothstep(0.45, 0.7, N.y), calm);
  let moss = smoothstep(0.52, 0.75, n2.g * 0.6 + n1.r * 0.5 + (1.0 - vao) * 0.45 + mossy * 0.45 - 0.22 + saturate1(-N.z) * 0.12 + fw * 0.25) * smoothstep(0.05 - fw * 0.5, 0.55, N.y) * smoothstep(0.5, 3.0, P.y);
  var gcol = landGrassCol(S, n2.a, 0.4);
  gcol = mix(gcol, landHeatherCol(S, n2.r), saturate1(F.heather * 1.3) * 0.7);
  gcol *= (0.6 + 0.5 * fine.a + 0.35 * n2.g);
  alb = mix(alb, landMossCol(S) * (0.5 + 0.8 * fine.g), moss * mix(0.75, 0.5, calm));
  alb = mix(alb, gcol * mix(0.9, 1.05, creep), ledge * 0.92);
  rough = mix(rough, 0.92, max(ledge, moss * 0.7));
  wn = normalize(mix(wn, normalize(N + (fine.rga - 0.5) * 0.8), ledge * 0.6));

  // dark algae band and wet rock at the waterline
  let wl = 1.0 - smoothstep(0.6, 3.2 + n2.r * 2.5 + n1.r * 2.0 + (st - 0.5) * 2.0, P.y);
  let algae = 1.0 - smoothstep(0.2, 1.4 + n2.g, P.y);
  alb = mix(alb, alb * vec3f(0.36, 0.37, 0.35), wl);
  alb = mix(alb, alb * vec3f(0.7, 0.8, 0.55), algae * 0.8);
  let ext = land.tune2.z;
  let soak = max(wl, fw * (0.75 + 0.25 * st));
  let wet = max(soak, world.weather2.x * mix(0.5, 1.0, vao) * (1.0 - ext));
  alb *= mix(1.0, 0.42, fw * (0.8 + 0.2 * st));
  alb *= mix(1.0, 0.6, wet * (1.0 - soak));
  rough = mix(rough, mix(0.22, 0.6, ledge), wet * 0.9);

  // snow on ledges
  var cover = 0.0;
  let sg = max(S.snow * (1.0 - ext), landAltSnow(P, N, 0.5, n1.r) * (1.0 - S.snow * ext));
  if (sg > 0.001) {
    let th = mix(0.95, 0.6, sg);
    cover = smoothstep(th - 0.08, th + 0.1, up + (n2.r - 0.5) * 0.35 + (r.h - 0.5) * 0.2) * smoothstep(0.0, 0.4, sg) * smoothstep(0.2, 1.5, P.y);
    cover *= 0.4 + 0.6 * smoothstep(0.2, 0.6, vao);
    alb = mix(alb, LAND_SNOW, cover); rough = mix(rough, 0.6, cover); wn = normalize(mix(wn, normalize(N + vec3f(0, 0.6, 0)), cover * 0.8));
  }
  (*s).albedo = alb; (*s).normal = wn; (*s).roughness = rough; (*s).specular = mix(0.35, 0.5, wet);
  // undersides catch light bounced off the water and the rock below, so no recess goes black
  let under = smoothstep(0.0, -0.6, N.y);
  wn = normalize(wn + vec3f(0.0, under * (0.5 + 0.3 * calm), 0.0));
  (*s).normal = wn;
  alb = mix(alb, alb * 1.5, under * (0.6 + 0.3 * calm)); (*s).albedo = alb;
  (*s).ao = mix(mix(0.35, 0.42, calm), 1.0, max(vao, under * (0.6 + 0.2 * calm))) * mix(r.ao, 1.0, cover);
  (*s).height = r.h; (*s).cavity = 1.0 - vao;
  (*s).snowMask = ext * (0.5 + 0.5 * smoothstep(0.2, 0.6, vao)) * (1.0 - fw * 0.7); (*s).wetMask = ext * mix(0.6, 1.0, vao);
  gShadow = landFarShadow(P, dist);
}`;
