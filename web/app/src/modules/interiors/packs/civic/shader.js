// Procedural surfaces and translucent effects for the civic pack, layered on the shared interior shaders.
// Every material keeps its plain defineMat() look if these fail to compile.
import { MATS } from '../../lib.js';
import { PAT, POOL } from './mats.js';
import { paintAtlas, ATLAS } from './art.js';

export const LIVE = { surf: false, fx: false, U: new Float32Array(16), buf: null, ctx: null };
/** Push a live parameter to the shaders. */
export function setU(i, v) { if (LIVE.U[i] === v) return; LIVE.U[i] = v; if (LIVE.buf) LIVE.ctx.gpu.write(LIVE.buf, LIVE.U); }

const COMMON = /* wgsl */`
@group(3) @binding(6) var<storage, read> cvU: array<vec4f>;
fn cvOdd(x: f32) -> f32 { return x - 2.0 * floor(x * 0.5); }
fn cvAA(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(-w, w, d); }
fn cvBox(p: vec2f, b: vec2f, r: f32) -> f32 { let q = abs(p) - b + r; return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r; }
fn cvFrame(n: vec3f) -> mat3x3f {
  var t = vec3f(1.0, 0.0, 0.0);
  if (abs(n.y) < 0.9) { t = normalize(cross(vec3f(0.0, 1.0, 0.0), n)); }
  else { t = normalize(t - n * dot(t, n)); }
  return mat3x3f(t, cross(n, t), n);
}
fn cvPert(n: vec3f, g: vec2f) -> vec3f { let F = cvFrame(n); return normalize(n - F[0] * g.x - F[1] * g.y); }
fn cvLight(l: Light, p: vec3f, zone: f32) -> vec3f {
  let att = lightAttenuation(l, p);
  if (att <= 0.0) { return vec3f(0.0); }
  let lg = u32(l.extra.y); var gain = 1.0;
  if (lg > 0u) { let z = izones[min(lg, 8191u)]; if (z > 0.5) { gain = icfg.b.z * iComp(); if (zone > 0.5 && abs(z - zone) > 0.5) { return vec3f(0.0); } } }
  var rad = l.color.rgb * att * gain;
  let pk = max(rad.r, max(rad.g, rad.b));
  if (pk > 10.0) { rad *= (10.0 + (pk - 10.0) / (1.0 + (pk - 10.0) / 20.0)) / pk; }
  return rad;
}
fn cvCaustic(p: vec2f, t: f32) -> f32 {
  let w = tnoise(p * 0.11 + vec2f(t * 0.011, t * 0.007)).rg - 0.5;
  let a = voronoi2(p * 1.7 + w * 2.2 + vec2f(t * 0.12, 0.0)).y;
  let b = voronoi2(p * 2.3 - w * 2.0 + vec2f(3.1, -t * 0.15)).y;
  return pow(saturate1(1.0 - a * 2.0), 2.5) * 0.6 + pow(saturate1(1.0 - b * 2.2), 2.5) * 0.4;
}
fn cvDay() -> f32 { return world.groundColor.w; }
fn cvSkyLight() -> vec3f { return iSky() * 2.2 + world.lightColor.rgb * 0.12; }
`;

const CODE = /* wgsl */`
@group(3) @binding(7) var cvArt: texture_2d<f32>;
fn cvSampleArt(uv: vec2f, fp: f32, density: f32) -> vec3f {
  let lod = max(log2(max(fp * density, 1e-4)) - 0.4, 0.0);
  let c = textureSampleLevel(cvArt, ismp, uv, lod).rgb;
  return c * c * (c * 0.3 + 0.7);
}
fn cvMarble(uv: vec2f, fp: f32) -> vec2f {
  let lod = max(log2(max(fp * 340.0, 1e-4)) - 0.3, 0.0);
  let A = textureSampleLevel(itexA, ismp, uv / 3.0, 12, lod).rgb;
  return A.rg * A.rg;
}
fn cvTex(uv: vec2f, layer: i32, size: f32, fp: f32) -> vec4f {
  let lod = max(log2(max(fp * 1024.0 / size, 1e-4)) - 0.3, 0.0);
  let A = textureSampleLevel(itexA, ismp, vec2f(uv.x, -uv.y) / size, layer, lod);
  return vec4f(A.rgb * A.rgb, A.a);
}
fn cvTexB(uv: vec2f, layer: i32, size: f32, fp: f32) -> vec4f {
  let lod = max(log2(max(fp * 1024.0 / size, 1e-4)) - 0.3, 0.0);
  return textureSampleLevel(itexB, ismp, vec2f(uv.x, -uv.y) / size, layer, lod);
}

// ---------------------------------------------------------------- bath water
fn cvPool(p: vec2f, m: Material) -> f32 { return cvBox(p, m.params2.yz, m.params2.w); }
fn cvWave(p: vec2f, t: f32, ag: f32) -> vec2f {
  let a = tnoise(p * 0.13 + vec2f(t * 0.011, t * 0.008)).rg - 0.5;
  let b = tnoise(p * 0.37 + vec2f(-t * 0.018, t * 0.015)).rg - 0.5;
  let c = tnoise(p * 1.1 + vec2f(t * 0.04, -t * 0.035)).rg - 0.5;
  return (a * 0.12 + b * 0.1 + c * 0.045) * (1.0 + ag * 1.5) + c * ag * 0.3;
}
fn cvPoolFloor(p: vec2f, m: Material, aa: f32) -> vec3f {
  let d = -cvPool(p, m);
  let w = max(aa, 0.004);
  let white = vec3f(0.6, 0.64, 0.62); let aqua = vec3f(0.4, 0.54, 0.55); let teal = vec3f(0.1, 0.26, 0.3); let gold = vec3f(0.55, 0.42, 0.2);
  // large pale tiles laid on the diagonal
  let g = vec2f(p.x + p.y, p.x - p.y) * 1.6;
  let id = floor(g); let gf = abs(fract(g) - 0.5);
  let fade = saturate1(1.0 - aa * 12.0);
  var c = mix(white, aqua, 0.25 + 0.6 * cvOdd(id.x + id.y));
  c *= mix(1.0, 0.95 + 0.1 * hash12(id), fade);
  c *= 1.0 - 0.12 * smoothstep(0.46, 0.5, max(gf.x, gf.y)) * fade;
  // a single quiet rosette under the chandelier and two small ones
  for (var i = -1; i <= 1; i++) {
    let mc = vec2f(0.0, f32(i) * m.params2.z * 0.6);
    let R = select(0.9, 1.7, i == 0);
    let v = (p - mc) / R; let r = length(v);
    if (r < 1.1) {
      let an = atan2(v.y, v.x); let e = w / R + 0.01;
      let pet = 0.55 + 0.25 * cos(an * 8.0);
      c = mix(c, teal, cvAA(abs(r - 0.95) - 0.03, e) * 0.7);
      c = mix(c, mix(teal, aqua, 0.35), cvAA(r - pet, e) * 0.75);
      c = mix(c, white, cvAA(r - (0.3 + 0.15 * cos(an * 8.0 + PI)), e) * 0.8);
      c = mix(c, gold, cvAA(r - 0.12, e) * 0.8);
    }
  }
  // border
  c = mix(c, teal, cvAA(abs(d - 0.5) - 0.07, w) * 0.8);
  c = mix(c, gold, cvAA(abs(d - 0.64) - 0.02, w) * 0.7);
  return c;
}

fn cvWater(si: SurfaceInput) -> vec3f {
  let m = si.mat; let t = world.time.x;
  let p = si.uv; let V = si.V;
  let ag = si.extra.z; let foamK = si.extra.w;
  let edge = max(-cvPool(p, m), 0.0);
  let r0 = iRoom(0u); let r1 = iRoom(1u); let r4 = iRoom(4u);
  // world <-> pool axes (pool uv is aligned with the room)
  let ax = vec2f(r1.z, -r1.w); let az = vec2f(r1.w, r1.z);
  var g = cvWave(p, t, ag);
  g += normalize(p + 1e-3) * sin(edge * 14.0 - t * 4.0) * 0.04 * ag;
  g *= 1.0 - 0.6 * saturate1(si.footprint * 12.0);
  let gw = ax * g.x + az * g.y;
  let N = normalize(vec3f(gw.x, 1.0, gw.y));
  let nv = max(dot(N, V), 0.02);
  let F = 0.03 + 0.97 * pow(1.0 - nv, 5.0);

  let amb = iAmbient(si.worldPos, vec3f(0, 1, 0));
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 32u);
  var lit = amb.diff; var spec = vec3f(0.0); var key = vec3f(0.0);
  let R = reflect(-V, N);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    let c = cvLight(l, si.worldPos, r4.w);
    if (c.r + c.g + c.b <= 0.0) { continue; }
    let dv = l.posRadius.xyz - si.worldPos; let dist = max(length(dv), 1e-3); let L = dv / dist;
    let nl = max(L.y, 0.0);
    lit += c * nl / PI;
    key += c * nl / PI;
    let H = normalize(L + V); let nh = saturate1(dot(N, H));
    let a = clamp(0.05 + l.color.w / (3.0 * dist), 0.05, 0.4);
    spec += c * min(iGGX(nh, a) * 0.25 / max(nv, 0.2), 40.0) * (0.03 + 0.97 * pow(1.0 - saturate1(dot(V, H)), 5.0) + 0.03);
  }

  // refracted view into the basin, gentler than the reflected ripple
  let D = ${POOL.depth.toFixed(2)};
  let Nr = normalize(vec3f(gw.x * 0.45, 1.0, gw.y * 0.45));
  let T = refract(-V, Nr, 0.75);
  let tl = vec2f(dot(T.xz, ax), dot(T.xz, az));
  let ty = min(T.y, -0.05);
  var s = D / -ty;
  let hb = m.params2.yz;
  let inv = 1.0 / (abs(tl) + 1e-4);
  let tw = (hb - p * sign(tl)) * inv;
  var wall = false;
  let sw = min(tw.x, tw.y);
  if (sw < s) { s = max(sw, 0.0); wall = true; }
  let hit = p + tl * s; let dep = -ty * s;
  let aa = si.footprint * (1.0 + s * 0.3) + 0.004;
  var alb: vec3f; var cp: vec2f;
  if (wall) {
    let along = select(hit.y, hit.x, tw.y < tw.x);
    cp = vec2f(along, dep);
    let q = cp * 4.0; let f = abs(fract(q) - 0.5);
    alb = vec3f(0.55, 0.6, 0.6) * (0.95 + 0.1 * hash12(floor(q)));
    alb = mix(alb, vec3f(0.12, 0.28, 0.32), cvAA(abs(dep - 0.22) - 0.06, aa) * 0.8);
    alb *= 1.0 - 0.1 * smoothstep(0.45, 0.5, max(f.x, f.y));
    alb *= 0.8 - 0.25 * saturate1(dep / D);
  } else {
    cp = hit; alb = cvPoolFloor(hit, m, aa);
  }
  let caus = cvCaustic(cp * 0.7, t * 0.8) * (1.0 - 0.7 * saturate1(aa * 15.0));
  let occl = mix(0.7, 1.0, smoothstep(0.0, 1.0, -cvPool(hit, m) + select(0.0, 0.5, wall)));
  let under = alb * (lit * (0.8 + caus * 0.5) + key * caus * 0.6) * occl;
  // absorption and the soft milkiness of bath water
  let path = s + dep * 0.5;
  let tint = si.color.rgb;
  let ext = vec3f(0.8, 0.27, 0.24) * (vec3f(1.5) - tint * 0.7);
  let tr = exp(-ext * path);
  let scat = vec3f(0.035, 0.17, 0.2) * tint * lit * 1.5;
  var body = under * tr + scat * (1.0 - tr);
  body += vec3f(0.012, 0.05, 0.055) * tint * cvU[0].w * iComp() * (0.8 + caus * 0.5);

  // reflection: the shared probe plus the chandelier and the far window
  var refl = iEnv(si.worldPos, R, 0.05, amb) * 1.4 + lit * 0.08;
  let rl = vec2f(dot(R.xz, ax), dot(R.xz, az));
  let ch = cvU[0].xyz; // chandelier offset from pool centre (x, height, z)
  if (R.y > 0.02) {
    let k = ch.y / R.y; let q = p + rl * k - ch.xz;
    let rr = length(q); let an = atan2(q.y, q.x);
    let r1q = (rr - 1.5) * 3.0; let r2q = (rr - 0.95) * 3.5; let ring = exp(-r1q * r1q) + exp(-r2q * r2q) * 0.8 + exp(-rr * rr * 1.5) * 0.6;
    let beads = 0.6 + 0.4 * sin(an * 16.0);
    refl += vec3f(1.0, 0.62, 0.3) * ring * beads * 1.8 * iLevel() * iComp();
    let kc = 4.9 / R.y; let qc = p + rl * kc;
    let rib = smoothstep(0.36, 0.48, abs(fract(qc.y / 4.5) - 0.5));
    refl *= mix(0.9, 1.15, rib);
  }
  if (rl.y > 0.05) {
    let k = (m.params2.z + cvU[1].x) / rl.y; let q = vec2f(p.x + rl.x * k, R.y * k);
    let w = cvBox(q - vec2f(0.0, 2.6), vec2f(2.4, 1.9), 1.2);
    let inside = 1.0 - smoothstep(-0.3, 0.4, w);
    let hue = mix(vec3f(0.12, 0.4, 0.6), vec3f(0.9, 0.6, 0.25), smoothstep(1.5, 3.5, q.y + sin(q.x * 2.0) * 0.5));
    refl += hue * inside * (0.3 + cvDay() * 1.0) * iComp();
  }
  var col = mix(body, refl, F) + spec;

  // floating suds: a soft veil breaking into fine bubbles
  let drift = vec2f(t * 0.01, t * 0.006);
  let n1 = tnoise(p * 0.17 + drift).r; let n2 = tnoise(p * 0.7 - drift * 2.0).g;
  let fk = foamK + (1.0 - smoothstep(0.0, 0.7, edge)) * 0.4 + ag * 0.45 + cvU[1].z * 0.25;
  let cov = smoothstep(0.15, 0.95, fk + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.25);
  let near = saturate1(1.0 - si.footprint * 40.0);
  var grain = 0.75;
  if (near > 0.01 && cov > 0.01) {
    let cell = voronoi2(p * 26.0 + drift * 60.0 + n2 * 2.0);
    let bub = smoothstep(0.0, 0.3, cell.y);
    grain = mix(0.75, 0.55 + 0.45 * bub + (cell.z - 0.5) * 0.3, near);
  }
  let suds = saturate1(cov * cov * (0.6 + 0.5 * grain) + cov * 0.15);
  let fcol = vec3f(0.85) * mix(vec3f(1.0), tint, 0.4) * (lit * 0.95 + 0.015 * iComp()) * (0.88 + 0.16 * grain);
  col = mix(col, fcol, suds * 0.9);
  return col;
}

// ---------------------------------------------------------------- soft foam and polished gold
struct CvLit { amb: IAmb, wrap: vec3f, diff: vec3f, spec: vec3f };
fn cvGather(si: SurfaceInput, N: vec3f, a: f32) -> CvLit {
  var o: CvLit;
  let r4 = iRoom(4u);
  o.amb = iAmbient(si.worldPos, N);
  o.wrap = vec3f(0.0); o.diff = vec3f(0.0); o.spec = vec3f(0.0);
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 32u);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i);
    let c = cvLight(l, si.worldPos, r4.w);
    if (c.r + c.g + c.b <= 0.0) { continue; }
    let dv = l.posRadius.xyz - si.worldPos; let dist = max(length(dv), 1e-3); let L = dv / dist;
    let nl = dot(N, L);
    o.diff += c * max(nl, 0.0) / PI;
    o.wrap += c * saturate1(nl * 0.45 + 0.55) / PI;
    let la = clamp(a + l.color.w / (2.5 * max(dist, 0.1)), a, 1.0);
    o.spec += c * min(iGGX(saturate1(dot(N, normalize(L + si.V))), la) * 0.25, 30.0) * saturate1(nl * 4.0);
  }
  return o;
}
fn cvHaze(si: SurfaceInput, col: vec3f, amb: IAmb) -> vec3f {
  let hz = iRoom(5u).w * icfg.b.x;
  if (hz <= 0.0) { return col; }
  let f = 1.0 - exp(-max(si.dist - 4.0, 0.0) * hz);
  let hc = (amb.warm * 0.5 + amb.sky * 0.6 + iRoom(3u).rgb) * iComp() * icfg.c.rgb + iRoom(6u).rgb * 0.5 * iComp();
  return mix(col, hc, min(f, 0.75));
}
fn cvFoam(si: SurfaceInput) -> vec3f {
  let wp = si.worldPos;
  let uv = wp.xz + vec2f(wp.y * 0.6, -wp.y * 0.45);
  let near = saturate1(1.0 - si.footprint * 60.0);
  let mid = saturate1(1.0 - si.footprint * 18.0);
  let n = tnoise(uv * 0.5).rg;
  var N = si.normal; var k = 1.0; var glint = 0.0;
  // billows
  let b = tnoise(uv * 1.6).rg - 0.5;
  N = normalize(N + vec3f(b.x, 0.0, b.y) * 0.25 * mid);
  if (mid > 0.01) {
    let c0 = voronoi2(uv * 14.0);
    let h0 = hash22(vec2f(c0.z * 57.0, 1.0)) - 0.5;
    N = normalize(N + vec3f(h0.x, 0.0, h0.y) * 0.18 * mid);
    k = mix(1.0, 0.94 + 0.08 * smoothstep(0.0, 0.4, c0.y), mid);
  }
  if (near > 0.01) {
    let c1 = voronoi2(uv * 45.0); let c2 = voronoi2(uv * 110.0 + 7.0);
    let rim = smoothstep(0.0, 0.3, c1.y) * 0.5 + smoothstep(0.0, 0.3, c2.y) * 0.5;
    k *= mix(1.0, 0.88 + 0.16 * rim, near);
    let h2 = hash22(vec2f(c1.z * 91.0, 3.0)) - 0.5;
    N = normalize(N + vec3f(h2.x, 0.0, h2.y) * 0.4 * near);
    glint = step(0.85, c1.z) * smoothstep(0.3, 0.0, c1.x) * near + step(0.9, c2.z) * smoothstep(0.35, 0.0, c2.x) * near;
  }
  let L = cvGather(si, N, 0.12);
  let nv = saturate1(dot(N, si.V));
  let irid = 0.5 + 0.5 * cos(TAU * (vec3f(0.0, 0.33, 0.67) + n.r * 2.0 + nv * 1.3));
  let alb = vec3f(0.9) * si.color.rgb * k * mix(vec3f(1.0), irid * 0.5 + 0.75, 0.22) * (0.95 + 0.1 * n.g);
  // light soaks through the suds, so creases stay luminous and slightly cool
  let occ = mix(vec3f(0.7, 0.76, 0.86), vec3f(1.0), si.extra.x);
  var col = alb * (L.amb.diff * (1.1 + 0.3 * N.y) + mix(L.wrap, L.diff, 0.5) * 1.15 + 0.02 * iComp()) * occ;
  col += L.spec * (0.05 + glint * 0.8);
  col += alb * (L.amb.diff + L.wrap) * pow(1.0 - nv, 3.0) * 0.25;
  return cvHaze(si, col, L.amb);
}
fn cvGold(si: SurfaceInput, s: Surface) -> vec3f {
  let N = s.normal; let V = si.V; let nv = max(dot(N, V), 1e-3);
  let rough = clamp(s.roughness, 0.08, 1.0);
  let f0 = s.albedo;
  let L = cvGather(si, N, max(rough * rough, 0.03));
  let R = reflect(-V, N);
  let base = L.amb.diff + L.wrap * 0.9;
  // a bright marble hall: pale walls, darker floor, a band of lamps
  let up = smoothstep(-0.6, 0.5, R.y);
  let band = exp(-(R.y - 0.25) * (R.y - 0.25) * 18.0);
  let an = atan2(R.z, R.x);
  let panes = 0.5 + 0.5 * sin(an * 7.0 + si.worldPos.x * 0.3 + si.worldPos.z * 0.2);
  let dark = exp(-(R.y + 0.05) * (R.y + 0.05) * 30.0);
  let structure = mix(0.25, 1.15, up) * (1.0 - 0.55 * dark) + band * (0.3 + 2.0 * panes * panes) * (1.0 - rough * 0.8);
  let env = base * structure * si.mat.params2.y + iEnv(si.worldPos, R, rough, L.amb) * 0.8;
  let ao = s.ao;
  var col = env * iEnvBRDF(f0, rough, nv) * ao + L.spec * f0 * 1.2 * ao + f0 * L.diff * 0.06 * ao;
  return cvHaze(si, col, L.amb);
}

// ---------------------------------------------------------------- patterns
fn cvMosaic(uv: vec2f, v: f32, aa: f32) -> vec3f {
  // uv in metres; v across a band 0..0.4 for variant 0, field for variant 1
  let q = uv * 50.0; let id = floor(q); let f = fract(q) - 0.5; let h = hash12(id);
  let fade = saturate1(1.0 - aa * 60.0);
  let c0 = mix(uv, (id + 0.5) / 50.0, fade);
  let ivory = vec3f(0.6, 0.58, 0.53); let teal = vec3f(0.1, 0.2, 0.21); let gold = vec3f(0.5, 0.36, 0.15); let navy = vec3f(0.06, 0.1, 0.16); let pale = vec3f(0.36, 0.42, 0.42);
  var c = ivory;
  if (v < 0.5) {
    let y = c0.y;
    c = navy;
    if (y < 0.03 || y > 0.37) { c = gold; }
    else if (y < 0.06 || y > 0.34) { c = ivory; }
    else {
      // guilloche: two interlaced strands
      let x = c0.x / 0.42 * TAU; let k = (y - 0.2) / 0.14;
      let w1 = sin(x) * 0.55; let w2 = -w1;
      let over = select(w2, w1, cos(x) > 0.0);
      if (abs(k - w1) < 0.2 || abs(k - w2) < 0.2) { c = ivory * 0.85; }
      if (abs(k - over) < 0.2) { c = ivory; }
      let e = vec2f((fract(c0.x / 0.21) - 0.5) * 1.5, k);
      if (length(e) < 0.2) { c = gold; }
      if (abs(k) > 0.85) { c = teal; }
    }
  } else {
    let g = fract(c0 / 0.6) - 0.5; let a = abs(g);
    let r = length(g); let an = atan2(g.y, g.x);
    c = ivory * 0.95;
    if (r < 0.2 + 0.08 * cos(an * 8.0)) { c = pale; }
    if (r < 0.1 + 0.04 * cos(an * 8.0 + PI)) { c = teal; }
    if (r < 0.04) { c = gold; }
    if (length(vec2f(0.5) - a) < 0.1) { c = teal; }
    if (abs(a.x + a.y - 0.5) < 0.015) { c = pale; }
  }
  let grout = smoothstep(0.38, 0.5, max(abs(f.x), abs(f.y)));
  return c * mix(0.96, (0.88 + 0.24 * h) * (1.0 - grout * 0.35), fade);
}

fn cvTartan(uv: vec2f, base: vec3f, aa: f32) -> vec3f {
  let s = 0.2; let q = fract(uv / s);
  let dark = base * 0.35; let acc = vec3f(0.3, 0.22, 0.1);
  let bx = cvAA(abs(q.x - 0.3) - 0.14, aa * 5.0); let by = cvAA(abs(q.y - 0.3) - 0.14, aa * 5.0);
  let lx = cvAA(abs(q.x - 0.72) - 0.02, aa * 5.0); let ly = cvAA(abs(q.y - 0.72) - 0.02, aa * 5.0);
  let mx = cvAA(abs(q.x - 0.3) - 0.012, aa * 5.0); let my = cvAA(abs(q.y - 0.3) - 0.012, aa * 5.0);
  var c = mix(base, dark, (bx + by) * 0.4);
  c = mix(c, acc, max(lx, ly) * 0.4);
  c = mix(c, vec3f(0.3, 0.28, 0.25), max(mx, my) * 0.25);
  let tw = 0.9 + 0.2 * step(0.5, fract((uv.x + uv.y) * 160.0));
  return c * mix(tw, 1.0, saturate1(aa * 200.0));
}

fn cvRugPal(v: f32, i: i32) -> vec3f {
  // field, dark, light, accent, second
  if (v < 0.5) { switch i { case 0: { return vec3f(0.12, 0.028, 0.022); } case 1: { return vec3f(0.03, 0.03, 0.045); } case 2: { return vec3f(0.22, 0.17, 0.11); } case 3: { return vec3f(0.2, 0.12, 0.05); } default: { return vec3f(0.06, 0.08, 0.07); } } }
  if (v < 1.5) { switch i { case 0: { return vec3f(0.035, 0.045, 0.075); } case 1: { return vec3f(0.1, 0.032, 0.026); } case 2: { return vec3f(0.22, 0.18, 0.13); } case 3: { return vec3f(0.19, 0.12, 0.06); } default: { return vec3f(0.08, 0.1, 0.11); } } }
  if (v < 2.5) { switch i { case 0: { return vec3f(0.17, 0.16, 0.135); } case 1: { return vec3f(0.08, 0.1, 0.11); } case 2: { return vec3f(0.28, 0.26, 0.22); } case 3: { return vec3f(0.17, 0.12, 0.08); } default: { return vec3f(0.11, 0.13, 0.12); } } }
  switch i { case 0: { return vec3f(0.04, 0.065, 0.045); } case 1: { return vec3f(0.085, 0.032, 0.025); } case 2: { return vec3f(0.22, 0.18, 0.12); } case 3: { return vec3f(0.19, 0.13, 0.06); } default: { return vec3f(0.05, 0.055, 0.08); } }
}
// small floral scatter: returns (petal, heart, leaf)
fn cvFloret(q: vec2f, s: f32, aa: f32) -> vec3f {
  var g = q / s; g.x += 0.5 * cvOdd(floor(g.y));
  let id = floor(g); let h = hash22(id);
  let fc = (fract(g) - 0.5) - (h - 0.5) * 0.2;
  let r = length(fc); let an = atan2(fc.y, fc.x) + h.x * 6.0;
  let w = aa / s;
  let pet = cvAA(r - 0.16 - 0.07 * cos(an * 6.0), w);
  let heart = cvAA(r - 0.07, w);
  let lq = rot2(h.y * 6.28) * fc;
  let leaf = cvAA(length(vec2f(abs(lq.x) - 0.32, lq.y) * vec2f(1.0, 2.4)) - 0.13, w);
  let far = saturate1(w * 4.0 - 0.3);
  return mix(vec3f(pet, heart, leaf), vec3f(0.12, 0.02, 0.06), far);
}
// q in metres from centre, hs half size
fn cvRug(q: vec2f, hs: vec2f, v: f32, aa: f32) -> vec3f {
  let a = abs(q);
  let e = hs - a; let d = min(e.x, e.y);
  let B = clamp(min(hs.x, hs.y) * 0.28, 0.16, 0.5);
  let c0 = cvRugPal(v, 0); let c1 = cvRugPal(v, 1); let c2 = cvRugPal(v, 2); let c3 = cvRugPal(v, 3); let c4 = cvRugPal(v, 4);
  var c = c0;
  if (d < B) {
    let along = select(q.y, q.x, e.y < e.x);
    let k = d / B; let wk = aa / B;
    c = c1;
    if (k < 0.07) { c = c0 * 0.7; }
    else if (k < 0.2 || k > 0.86) {
      let z = abs(fract(along / 0.06) - 0.5);
      c = mix(c0, c3, mix(cvAA(z - 0.2, aa * 16.0), 0.4, saturate1(aa * 40.0)) * 0.7);
    } else {
      let per = B * 0.7;
      let idx = floor(along / per);
      let b = vec2f((fract(along / per) - 0.5) * per, (k - 0.53) * B) / (B * 0.3);
      let r = length(b); let an = atan2(b.y, b.x);
      let w = aa / (B * 0.3);
      let vine = abs(b.y - sin(along / per * PI) * 0.5);
      c = mix(c, c4 * 1.5, cvAA(vine - 0.06, w) * 0.8);
      let odd = cvOdd(idx);
      let fl = select(c0 * 1.25 + 0.01, c3, odd > 0.5);
      c = mix(c, fl, cvAA(r - 0.5 - 0.16 * cos(an * select(8.0, 4.0, odd > 0.5)), w) * 0.85);
      c = mix(c, c1, cvAA(r - 0.3, w));
      c = mix(c, c2, cvAA(r - 0.15, w) * 0.8);
      let lf = vec2f(abs(b.x) - 1.0, abs(b.y) - 0.55);
      c = mix(c, c4 * 1.6, cvAA(length(lf * vec2f(1.0, 1.8)) - 0.25, w) * 0.8);
    }
    c = mix(c, c2, (cvAA(abs(k - 0.2) - 0.012, wk) + cvAA(abs(k - 0.86) - 0.012, wk)) * 0.6);
    return c;
  }
  let fs = hs - B;
  // trellis and florets
  let tq = vec2f(q.x + q.y, q.x - q.y) / 0.3;
  let tf = abs(fract(tq) - 0.5);
  let trellis = mix(cvAA(0.5 - max(tf.x, tf.y) - 0.02, aa * 4.0), 0.08, saturate1(aa * 40.0));
  let F = cvFloret(q, 0.16, aa);
  let F2 = cvFloret(q + 3.1, 0.27, aa);
  c = mix(c, c1, trellis * 0.5);
  c = mix(c, c4 * 1.4, max(F.z, F2.z) * 0.6);
  c = mix(c, c1 * 1.2, F.x * 0.65);
  c = mix(c, mix(c0, c3, 0.7), F2.x * 0.5);
  c = mix(c, c2, max(F.y, F2.y) * 0.4);
  let inner = mix(mix(c1, c4 * 1.4, F.x * 0.6), c3, F2.y * 0.7);
  // corner spandrels
  let cs = min(fs.x, fs.y) * 0.7;
  let cq = (fs - a) / cs; let cd = length(cq) + 0.04 * sin(atan2(cq.y, cq.x) * 14.0);
  c = mix(c, c3, cvAA(cd - 1.04, aa / cs) * 0.8);
  c = mix(c, inner, cvAA(cd - 1.0, aa / cs));
  c = mix(c, c2, cvAA(abs(cd - 0.72) - 0.015, aa / cs) * 0.6);
  // medallions repeated along the long axis
  let lng = max(fs.x, fs.y); let sht = min(fs.x, fs.y);
  let lq = select(q.yx, q, fs.x > fs.y);
  let n = max(1.0, floor(lng / sht * 0.8 + 0.3));
  let seg = lng * 2.0 / n;
  let mq = vec2f((fract((lq.x + lng) / seg) - 0.5) * seg, lq.y) / vec2f(min(seg * 0.4, sht * 1.05), sht * 0.7);
  let ma = atan2(mq.y, mq.x);
  let md = length(mq) * (1.0 + 0.3 * abs(sin(ma * 2.0))) + 0.035 * sin(ma * 20.0);
  let w = aa / sht;
  c = mix(c, c3, cvAA(md - 1.04, w) * 0.8);
  c = mix(c, inner, cvAA(md - 1.0, w));
  c = mix(c, c2, cvAA(abs(md - 0.84) - 0.012, w) * 0.6);
  c = mix(c, mix(c0 * 1.15, c1, F.x * 0.6), cvAA(md - 0.62 - 0.08 * cos(ma * 8.0), w));
  c = mix(c, c2, cvAA(md - 0.28 - 0.06 * cos(ma * 8.0), w) * 0.75);
  c = mix(c, c4, cvAA(md - 0.14, w));
  return c;
}
`;

const SURF = /* wgsl */`
    case 30u: { (*s).emissive = vec3f(0.0); }
    case 31u: { (*s).emissive = vec3f(0.0); }
    case 32u: { // marble slabs
      let sz = m.params2.yz; let v = m.params2.w;
      var p = si.uv / sz;
      if (v < 0.5) { p.x += 0.5 * cvOdd(floor(p.y)); }
      let id = floor(p); let f = fract(p); let h = hash22(id + 3.7);
      let e = min(min(f.x, 1.0 - f.x) * sz.x, min(f.y, 1.0 - f.y) * sz.y);
      let aa = max(si.footprint, 0.001);
      var mu = si.uv + h * 7.0;
      if (h.x > 0.5) { mu = vec2f(-mu.y, mu.x); }
      let mb = cvMarble(mu, si.footprint);
      var base = m.baseColor.rgb * (0.94 + 0.1 * h.y) * (0.93 + 0.14 * mb.y);
      var c = mix(base, m.color2.rgb, mb.x * (0.25 + 0.4 * h.x));
      var joint = cvAA(e - 0.0025, aa);
      if (v > 0.5) {
        // small cabochons at the crossings
        let cq = (0.5 - abs(f - 0.5)) * sz; let cd = cq.x + cq.y;
        let dotm = cvAA(cd - 0.07, aa);
        c = mix(c, vec3f(0.2, 0.24, 0.23) * (0.9 + mb.x * 1.5), dotm);
        joint = max(joint * (1.0 - dotm), cvAA(abs(cd - 0.07) - 0.0025, aa));
      }
      let fade = detailFade(si, 0.02);
      c *= 1.0 - joint * 0.35 * fade;
      (*s).albedo = c * si.color.rgb;
      let wear = tnoise(wp.xz * 0.2 + wp.y * 0.1).r;
      (*s).roughness = m.pbr.x + (wear - 0.5) * 0.1 + joint * 0.3;
      (*s).normal = cvPert(si.normal, (h - 0.5) * 0.01);
      (*s).ao = si.extra.x;
      (*s).emissive = vec3f(0.0);
    }
    case 33u: {
      (*s).albedo = cvMosaic(si.uv, m.params2.z, si.footprint) * si.color.rgb;
      let h = hash22(floor(si.uv * 50.0)) - 0.5;
      (*s).normal = cvPert(si.normal, h * 0.1 * detailFade(si, 0.03));
      (*s).roughness = 0.28; (*s).emissive = vec3f(0.0);
    }
    case 34u: { // painted stained glass
      var c = cvSampleArt(si.uv, si.footprint, max(si.user.y, 100.0));
      let day = cvDay();
      let sky = cvSkyLight();
      let n = tnoise(si.uv * 9.0).r; let n2 = tnoise(si.uv * 40.0).g;
      let grain = 0.8 + 0.4 * n + (n2 - 0.5) * 0.25;
      let rich = 1.0 - m.params2.z;
      c = max(mix(vec3f(luminance(c)), c, 1.0 + 0.25 * rich), vec3f(0.0));
      // enchanted glazing keeps a glow after dark
      let night = vec3f(0.7, 0.72, 0.9) * mix(0.95, 0.2, m.params2.z) * iComp() * (0.92 + 0.08 * sin(t * 0.7 + si.uv.y * 20.0));
      let dayl = mix(sky, vec3f(luminance(sky)), 0.6 * rich) * mix(1.5, 0.85, rich);
      let src = dayl * day + night * (1.0 - day * 0.8);
      let shimmer = 1.0 + cvU[1].y * (0.5 + 0.5 * sin(t * 6.0 - si.uv.y * 60.0)) * 0.8;
      (*s).emissive = c * src * m.params2.y * grain * shimmer * si.color.rgb + vec3f(0.5, 0.6, 0.9) * world.lightning.x * c;
      (*s).albedo = c * 0.06 + 0.005;
      (*s).normal = si.normal; (*s).roughness = 0.3; (*s).ao = 1.0;
    }
    case 35u: { // leaded glazing
      let v = m.params2.y; let uv = si.uv;
      let sky = cvSkyLight();
      var q = vec2f(uv.x + uv.y * 0.7, uv.x - uv.y * 0.7) * 4.2;
      if (v > 0.5 && v < 1.5) { q = uv * vec2f(4.0, 3.0); }
      let f = abs(fract(q) - 0.5); let id = hash12(floor(q) + 11.0);
      let aa = si.footprint * 4.2;
      let fade = detailFade(si, 0.05);
      let lead = mix(0.12, smoothstep(0.455 - aa, 0.475, max(f.x, f.y)), fade);
      let vy = -si.V.y + (id - 0.5) * 0.08;
      let hz = (wp.x + wp.z) * 0.02 + si.V.x * 0.8 + si.V.z * 0.6;
      let hills = 0.02 + 0.12 * tnoise(vec2f(hz * 0.5, 0.3)).r;
      let cloud = 0.85 + 0.35 * tnoise(vec2f(hz * 0.7, vy * 2.5)).g;
      let outside = mix(world.groundColor.rgb * 1.2 + sky * vec3f(0.3, 0.36, 0.32), sky * 1.25 * cloud, smoothstep(hills - 0.06, hills + 0.06, vy));
      var tintc = vec3f(1.0, 0.97, 0.9);
      if (v < 0.5) { if (id > 0.93) { tintc = vec3f(1.0, 0.8, 0.45); } else if (id < 0.05) { tintc = vec3f(0.7, 0.85, 1.0); } }
      var k = (0.82 + 0.28 * id) * (0.9 + 0.2 * tnoise(uv * 0.7).r);
      if (v > 1.5) { // grimy, broken
        let gr = fbm2(uv * 2.5, 3);
        k *= 0.3 + 0.7 * smoothstep(0.3, 0.7, gr);
        tintc = vec3f(0.8, 0.95, 0.9);
        if (id > 0.96) { k = 1.1; tintc = vec3f(0.9, 0.97, 1.0); }
        let cr = abs(fract(q).x - fract(q).y * 0.8 - 0.1);
        if (id < 0.2) { k *= 1.0 - 0.7 * cvAA(cr - 0.01, aa); }
      }
      (*s).emissive = outside * tintc * k * (1.0 - lead * 0.9) * si.color.rgb * 1.1 * em + vec3f(0.5, 0.6, 0.9) * world.lightning.x;
      (*s).albedo = vec3f(0.02); (*s).roughness = 0.2;
    }
    case 36u: { // painted art
      let v = m.params2.y;
      var c = cvSampleArt(si.uv, si.footprint, max(si.user.y, 100.0));
      (*s).normal = si.normal; (*s).emissive = vec3f(0.0); (*s).ao = si.extra.x;
      if (v > 1.5) {
        let w = 0.85 + 0.3 * tnoise(wp.xy * 6.0 + wp.z * 3.0).r;
        let th = 0.92 + 0.16 * sin(si.uv.y * 9000.0) * detailFade(si, 0.004);
        c = mix(vec3f(luminance(c)), c, 0.75) * w * th * 0.85; (*s).roughness = 0.95;
      } else if (v > 0.5) {
        let b = tnoise(si.uv * vec2f(30.0, 50.0)).rg - 0.5;
        (*s).normal = cvPert(si.normal, b * 0.25);
        c *= 0.9 + 0.2 * tnoise(si.uv * 6.0).r; (*s).roughness = 0.4 + b.x * 0.2;
      } else { (*s).roughness = 0.85; c *= 0.8; }
      (*s).albedo = c * si.color.rgb * m.baseColor.rgb;
    }
    case 37u: { // flaking paint on boards
      let uv = si.uv;
      let A = cvTex(si.uv, 5, 1.2, si.footprint).rgb * 2.0;
      let n = fbm2(uv * vec2f(7.0, 3.0), 4); let n2 = vnoise2(uv * vec2f(60.0, 18.0));
      let hy = wp.y - r0.y;
      let amt = m.params2.y + (1.0 - smoothstep(0.0, 1.0, hy)) * 0.1 + si.extra.z * 0.2;
      let fld = n + (n2 - 0.5) * 0.1 + (luminance(A) - 1.0) * 0.12;
      let th = 1.0 - amt;
      let aa = 0.008 + si.footprint * 3.0;
      let bare = smoothstep(th - aa, th + aa, fld);
      let lip = smoothstep(th - 0.035, th, fld) * (1.0 - bare);
      let wood = vec3f(0.075, 0.062, 0.05) * A;
      let streak = tnoise(vec2f((wp.x + wp.z) * 0.8, wp.y * 0.08)).g;
      var paint = m.baseColor.rgb * si.color.rgb * (0.85 + 0.25 * n2) * (0.85 + 0.15 * luminance(A));
      paint *= 1.0 - 0.4 * smoothstep(0.45, 0.8, streak);
      paint = mix(paint, paint * 1.35, lip * 0.6);
      let crack = cvAA(voronoi2(uv * vec2f(22.0, 11.0)).y - 0.03, 0.03) * detailFade(si, 0.02);
      paint *= 1.0 - crack * 0.3;
      var c = mix(paint, wood * (1.0 - 0.5 * (1.0 - smoothstep(th, th + 0.03, fld))), bare);
      let grime = (1.0 - smoothstep(0.0, 0.9 + n * 0.6, hy));
      c = mix(c, c * vec3f(0.45, 0.48, 0.4), grime * 0.8);
      (*s).albedo = c;
      (*s).roughness = mix(0.5, 0.85, bare);
      (*s).normal = cvPert((*s).normal, vec2f(lip, -lip) * 0.5);
    }
    case 38u: { // old glazed wall tiles
      let sz = m.params2.yz;
      var p = si.uv / sz; p.x += 0.5 * cvOdd(floor(p.y));
      let id = floor(p); let f = fract(p); let h = hash12(id);
      let e = min(min(f.x, 1.0 - f.x) * sz.x, min(f.y, 1.0 - f.y) * sz.y);
      let aa = max(si.footprint, 0.0015);
      let hy = wp.y - r0.y;
      let big = tnoise(si.uv * 0.12).r;
      let streak = tnoise(vec2f(si.uv.x * 0.5, si.uv.y * 0.04)).g;
      var c = m.baseColor.rgb * (0.8 + 0.3 * h);
      let row = floor(hy / sz.y + (0.5 - f.y));
      if (row == 10.0) { c = vec3f(0.04, 0.075, 0.06) * (0.8 + 0.4 * h); }
      if (row < 2.0) { c = vec3f(0.05, 0.05, 0.045) * (0.8 + 0.4 * h); }
      let grout = mix(cvAA(e - 0.004, aa), 0.1, saturate1(aa * 30.0 - 0.3));
      var rough = 0.2 + h * 0.2;
      let cl = tnoise((id * sz) * 0.21 + 0.4).g;
      let missing = step(1.02, h * 0.6 + 0.3 + (cl - 0.5) * 1.3);
      let cr = voronoi2(si.uv * 9.0 + h * 10.0).y;
      let crack = cvAA(cr - 0.02, 0.02) * step(0.75, fract(h * 7.0)) * detailFade(si, 0.02);
      c *= 1.0 - crack * 0.5;
      c = mix(c, vec3f(0.06, 0.056, 0.045), grout * 0.85);
      rough = mix(rough, 0.9, grout);
      let mort = cvTex(si.uv, 4, 1.5, si.footprint).rgb * 2.0;
      c = mix(c, vec3f(0.1, 0.095, 0.085) * mort * (0.7 + 0.3 * smoothstep(0.0, 0.02, e)), missing); rough = mix(rough, 0.95, missing);
      let dirt = saturate1((1.0 - smoothstep(0.1, 1.3, hy + (big - 0.5) * 1.2)) * 0.85 + smoothstep(0.5, 0.8, streak) * 0.7);
      c = mix(c, c * vec3f(0.5, 0.48, 0.36), dirt);
      (*s).albedo = c * si.color.rgb; (*s).roughness = mix(rough, 0.55, dirt * 0.6);
      let bev = (f - 0.5) * (1.0 - smoothstep(0.0, 0.012, e)) * 1.2;
      (*s).normal = cvPert(si.normal, -bev * detailFade(si, 0.03));
      (*s).ao = si.extra.x * (1.0 - missing * 0.3);
    }
    case 39u: { // sodden flagstones with standing water
      let uv = si.uv;
      let A = cvTex(uv, 2, 4.0, si.footprint); let B = cvTexB(uv, 2, 4.0, si.footprint);
      let n = tnoise(wp.xz * 0.06).r * 0.55 + tnoise(wp.xz * 0.2).g * 0.3 + tnoise(wp.xz * 0.7).r * 0.15;
      let lvl = n + si.extra.w * 0.28 + (0.5 - B.b) * 0.04;
      let wet = smoothstep(0.36, 0.52, lvl);
      let pool = smoothstep(0.545, 0.6, lvl);
      var c = m.baseColor.rgb * A.rgb * 2.0 * si.color.rgb;
      c *= mix(1.0, 0.55, wet);
      let moss = smoothstep(0.55, 0.75, tnoise(wp.xz * 0.3).r) * (1.0 - B.a);
      c = mix(c, vec3f(0.03, 0.04, 0.018), saturate1(moss * 1.5));
      (*s).albedo = mix(c, c * 0.4, pool);
      (*s).roughness = mix(mix(0.7, 0.36, wet) + (A.a - 0.65) * 0.4, 0.1, pool);
      (*s).specular = mix(0.5, 0.75, pool);
      // drip rings
      let cellp = wp.xz / 1.7; let cid = floor(cellp); let ch = hash22(cid);
      let ph = fract(t * 0.45 + ch.x * 7.0);
      let dv = (fract(cellp) - 0.3 - ch * 0.4) * 1.7; let dl = length(dv);
      let ring = sin((dl - ph * 0.5) * 60.0) * exp(-abs(dl - ph * 0.5) * 14.0) * (1.0 - ph) * step(0.4, ch.y);
      let rn = normalize(vec3f(dv.x, 0.0, dv.y) / max(dl, 1e-3) * ring * 0.1 + vec3f(0, 1, 0));
      (*s).normal = normalize(mix((*s).normal, rn, pool));
      (*s).ao = mix((*s).ao, si.extra.x, pool);
      i_mode = 9u;
    }
    case 40u: { // foxed looking glass
      let k = m.params2.y; let uv = si.uv;
      let n = fbm2(uv * 4.0, 4); let n2 = vnoise2(uv * 45.0); let sp = voronoi2(uv * 30.0);
      let edge = si.extra.w;
      let fld = n + edge * 0.22 + (n2 - 0.5) * 0.08;
      let fox = smoothstep(0.62, 0.8, fld) * k;
      let spots = step(0.7, sp.z) * smoothstep(0.35, 0.1, sp.x) * k * smoothstep(0.45, 0.65, fld);
      let haze = tnoise(uv * 0.8).r;
      let dmg = saturate1(fox * 0.85 + spots * 0.6);
      let tarn = mix(vec3f(1.0), vec3f(0.85, 0.8, 0.68), k);
      (*s).albedo = mix(m.baseColor.rgb * si.color.rgb * tarn * (1.0 - 0.35 * haze * k), vec3f(0.12, 0.11, 0.09), dmg * 0.8);
      (*s).metallic = 1.0 - dmg * 0.6;
      (*s).roughness = mix(m.pbr.x + haze * 0.15 * k, 0.6, dmg);
      (*s).normal = cvPert(si.normal, (tnoise(uv * 0.5).rg - 0.5) * 0.02 * k);
      i_mode = select(40u, 9u, k < 0.5);
    }
    case 41u: { // crazed, stained earthenware
      let q = wp;
      let n = fbm3(q * 14.0, 3); let n2 = vnoise3(q * 70.0);
      let streak = vnoise3(q * vec3f(22.0, 2.0, 22.0)) * 0.6 + vnoise3(q * vec3f(60.0, 5.0, 60.0)) * 0.4;
      let chip = smoothstep(0.7, 0.715, n + (n2 - 0.5) * 0.1 + si.extra.z * 0.16);
      var c = m.baseColor.rgb * si.color.rgb;
      let stain = saturate1(smoothstep(0.4, 0.85, streak) * 0.55 + si.extra.w * (0.4 + n * 0.8));
      c = mix(c, c * vec3f(0.62, 0.52, 0.36), stain * 0.75);
      let F = cvFrame(si.normal);
      let cuv = vec2f(dot(wp, F[0]), dot(wp, F[1]));
      let craze = cvAA(voronoi2(cuv * 45.0).y - 0.04, 0.04) * detailFade(si, 0.01);
      c *= 1.0 - craze * 0.18;
      c = mix(c, vec3f(0.2, 0.18, 0.15) * (0.75 + 0.5 * n2), chip);
      (*s).albedo = c; (*s).roughness = mix(0.22 + stain * 0.3, 0.85, chip);
    }
    case 42u: { // woven cloths
      let v = m.params2.y; let uv = si.uv; let aa = max(si.footprint, 0.0008);
      let weave = 0.85 + 0.3 * hgt;
      var c = m.baseColor.rgb * si.color.rgb;
      if (v < 0.5) { c = cvTartan(uv, c * 0.8, aa); }
      else if (v < 1.5) { let s = fract(uv.x / 0.06); c = mix(m.baseColor.rgb, m.baseColor.rgb * si.color.rgb * 0.6, cvAA(abs(s - 0.5) - 0.12, aa * 16.0)); }
      else if (v < 2.5) { // blanket with woven bands; uv.y measured from the hem
        let y = uv.y;
        let band = cvAA(abs(y - 0.16) - 0.035, aa) + cvAA(abs(y - 0.25) - 0.012, aa) + cvAA(abs(y - 0.29) - 0.012, aa);
        c = mix(c, m.baseColor.rgb * 0.95, saturate1(band) * 0.75);
      } else {
        let y = uv.y;
        let band = cvAA(abs(y - 0.08) - 0.018, aa) + cvAA(abs(y - 0.125) - 0.006, aa);
        c = mix(m.baseColor.rgb, m.baseColor.rgb * si.color.rgb, saturate1(band));
        c *= 0.92 + 0.16 * vnoise2(uv * 300.0) * detailFade(si, 0.004);
      }
      (*s).albedo = c * weave;
    }
    case 43u: {
      // half extents packed in user.y
      let pk = floor(si.user.y / 1000.0);
      let hs = max(vec2f(pk, si.user.y - pk * 1000.0) * 0.05, vec2f(0.3));
      let aa = max(si.footprint, 0.002);
      // knots quantise the drawing
      let kq = mix(si.uv, (floor(si.uv / 0.006) + 0.5) * 0.006, saturate1(1.0 - aa * 150.0));
      var c = cvRug(kq, hs, m.params2.y, aa);
      let n = tnoise(wp.xz * 0.35).r; let n2 = tnoise(wp.xz * 3.0).g;
      let abrash = tnoise(vec2f(0.3, si.uv.y * 0.4 + hs.x)).r;
      let wear = smoothstep(0.45, 0.8, tnoise(wp.xz * 0.12 + 0.3).r);
      c *= (0.8 + 0.4 * n) * (0.85 + 0.3 * n2) * (0.88 + 0.24 * abrash);
      c = mix(c, vec3f(luminance(c)) * vec3f(1.15, 1.0, 0.85), 0.25);
      c = mix(c, vec3f(luminance(c)) * 1.25 + 0.008, wear * 0.4);
      (*s).albedo = c * si.color.rgb;
    }
    case 44u: { // lamplit silk shade
      var k = max(iLevel(), m.params2.z * 0.0 + 0.3);
      k *= 0.95 + 0.05 * sin(t * 6.0 + wp.x * 3.0 + wp.z * 2.0);
      let nv = saturate1(abs(dot(si.normal, si.V)));
      let pleat = 0.8 + 0.2 * sin(si.uv.x * 160.0);
      let c = si.color.rgb;
      (*s).emissive = c * c * 1.4 * em * k * pleat * (0.45 + 0.75 * nv) * iComp();
      (*s).albedo = c * 0.3; (*s).roughness = 0.7;
    }
    case 45u: { // damp, blistered plaster
      let uv = si.uv; let hy = wp.y - r0.y;
      let n = fbm2(uv * 0.55, 4); let n2 = vnoise2(uv * 9.0) * 0.6 + vnoise2(uv * 30.0) * 0.4;
      let streak = tnoise(vec2f(uv.x * 0.35, uv.y * 0.03)).g;
      let fld = n + (n2 - 0.5) * 0.08 + (1.0 - smoothstep(0.5, 2.5, hy)) * 0.08;
      let off = smoothstep(0.615, 0.625, fld);
      let rim = smoothstep(0.6, 0.615, fld) * (1.0 - off);
      var c = alb;
      let tide = abs(hy - 1.6 - (n - 0.5) * 1.5);
      c *= 1.0 - 0.4 * smoothstep(0.45, 0.85, streak);
      c = mix(c, c * vec3f(0.6, 0.62, 0.5), (1.0 - smoothstep(0.5, 2.2 + n, hy)) * 0.7);
      c *= 1.0 - 0.25 * cvAA(tide - 0.03, 0.05);
      let under = cvTex(uv, 1, 3.2, si.footprint).rgb * 2.0 * vec3f(0.1, 0.1, 0.092);
      c = mix(c * (1.0 + rim * 0.15), under * (0.7 + 0.3 * smoothstep(0.62, 0.66, fld)), off);
      (*s).albedo = c;
      (*s).roughness = mix(0.85, 0.45, smoothstep(0.6, 0.9, streak) * 0.7);
    }
    case 46u: { // coffered vault with painted panels and drifting caustics
      let uv = si.uv; let aa = max(si.footprint, 0.002);
      let cell = m.params2.yz;
      let q = uv / cell; let id = floor(q); let f = (fract(q) - 0.5) * cell;
      let hs = cell * 0.5;
      let d = cvBox(f, hs - 0.09, 0.02);          // < 0 inside the coffer
      let plaster = vec3f(0.6, 0.585, 0.55);
      let neb = tnoise(uv * 0.1).r;
      let sky = m.baseColor.rgb * (0.85 + 0.3 * neb);
      let gilt = vec3f(0.6, 0.43, 0.18);
      // stepped recess
      let s1 = cvAA(d, aa); let s2 = cvAA(d + 0.07, aa); let s3 = cvAA(d + 0.12, aa);
      var c = plaster * (0.92 + 0.1 * neb);
      c = mix(c, plaster * 0.72, s1);
      c = mix(c, plaster * 0.9, s2);
      c = mix(c, sky, s3);
      var gold = cvAA(abs(d + 0.15) - 0.012, aa);
      // rosette
      let r = length(f); let an = atan2(f.y, f.x);
      let ros = cvAA(r - (0.13 + 0.06 * cos(an * 8.0)) * min(hs.x, hs.y) * 1.6, aa);
      gold = max(gold, ros);
      // four small stars
      let sq = abs(f) - hs * 0.55;
      let st = cvAA(min(abs(sq.x) * 4.0 + abs(sq.y), abs(sq.y) * 4.0 + abs(sq.x)) - 0.07, aa * 2.0);
      gold = max(gold, st * 0.8);
      c = mix(c, gilt, gold);
      c *= 1.0 - 0.5 * cvAA(r - 0.04, aa);
      // bevel shading of the recess
      let e = hs - 0.09 - abs(f);
      let dirv = select(vec2f(0.0, sign(f.y)), vec2f(sign(f.x), 0.0), e.x < e.y);
      let bev = s1 * (1.0 - s3);
      (*s).normal = cvPert(si.normal, -dirv * bev * 0.6);
      (*s).albedo = c * si.color.rgb;
      (*s).ao = si.extra.x * mix(1.0, 0.8, s1 * (1.0 - s2));
      (*s).metallic = gold * 0.5; (*s).roughness = mix(0.85, 0.4, gold);
      let caus = cvCaustic(wp.xz * 0.5, t * 0.7) * si.extra.w;
      (*s).emissive = vec3f(0.4, 0.75, 0.8) * caus * (0.012 + cvDay() * 0.06) * iComp() + gilt * gold * 0.01 * iComp();
    }
    case 47u: { // cut stones
      let N = si.normal; let nv = saturate1(dot(N, si.V));
      let fr = pow(1.0 - nv, 3.0);
      let h = hash13(floor(N * 4.0 + wp * 3.0));
      let tw = 0.6 + 0.4 * sin(t * 2.0 + h * 40.0 + dot(si.V, vec3f(9.0, 7.0, 8.0)));
      let c = si.color.rgb;
      (*s).albedo = c * 0.35;
      (*s).emissive = c * em * (0.3 + 1.0 * h * tw * nv + fr * 0.4) * iComp() * (0.6 + 0.4 * iLevel());
      (*s).roughness = 0.06;
    }
    case 48u: { // still water in a basin, with the odd drip
      let p = wp.xz;
      let g = (tnoise(p * 1.5 + t * 0.03).rg - 0.5) * 0.06;
      let cellp = p / 0.8; let ch = hash22(floor(cellp));
      let ph = fract(t * 0.6 + ch.x * 5.0);
      let dv = (fract(cellp) - 0.5) * 0.8; let dl = length(dv);
      let ring = sin((dl - ph * 0.35) * 90.0) * exp(-abs(dl - ph * 0.35) * 20.0) * (1.0 - ph) * 0.25;
      let o = g + dv / max(dl, 1e-3) * ring;
      (*s).normal = normalize(vec3f(o.x, 1.0, o.y));
      (*s).albedo = m.baseColor.rgb * si.color.rgb;
      (*s).roughness = 0.05; (*s).specular = 0.8;
    }
    case 49u: { // polished gold, shaded by cvGold
      (*s).albedo = m.baseColor.rgb * si.color.rgb;
      (*s).roughness = m.pbr.x + (tnoise3(wp * 4.0).r - 0.5) * 0.08;
      (*s).normal = si.normal; (*s).emissive = vec3f(0.0);
    }
    case 50u: { // bottled remedy: extra.w marks the empty neck
      let N = si.normal; let nv = saturate1(dot(N, si.V));
      let fill = 1.0 - smoothstep(0.35, 0.65, si.extra.w);
      let c = si.color.rgb;
      let core = pow(nv, 1.5);
      let deep = c * c * 1.3 + c * 0.15;
      let body = deep * (0.18 + 0.9 * core * core);
      let empty = mix(vec3f(0.035, 0.04, 0.038), c * 0.2, 0.4);
      (*s).albedo = mix(empty, body * 0.75, fill);
      let amb = iAmbient(wp, N).diff;
      (*s).emissive = deep * fill * (0.1 + core * core * core) * (m.params2.y * iComp() * 1.2 + luminance(amb) * 0.5);
      (*s).roughness = 0.08; (*s).specular = 0.7;
      i_mode = 9u;
    }
    case 51u: { // inlaid marble roundel, uv -1..1
      let q = si.uv; let r = length(q); let an = atan2(q.y, q.x); let aa = max(si.footprint * m.params2.y, 0.002);
      let mb = cvMarble(wp.xz, si.footprint);
      let white = vec3f(0.7, 0.69, 0.66) * (0.94 + 0.12 * mb.y);
      let green = vec3f(0.07, 0.13, 0.12) * (0.8 + mb.x * 2.0);
      let grey = vec3f(0.36, 0.37, 0.37) * (0.9 + 0.2 * mb.y);
      let ochre = vec3f(0.45, 0.32, 0.17);
      var c = white;
      c = mix(c, green, cvAA(abs(r - 0.93) - 0.05, aa));
      c = mix(c, ochre, cvAA(abs(r - 0.85) - 0.008, aa));
      // compass star with split points
      let seg = an / TAU * 16.0; let k = fract(seg) - 0.5; let odd = cvOdd(floor(seg));
      let len = select(0.8, 0.52, odd > 0.5);
      let wid = (1.0 - r / len) * 0.5;
      let star = cvAA((abs(k) - wid) * r * 0.4, aa) * step(r, len);
      let tone = select(select(green, grey, odd > 0.5), select(grey, white * 0.8, odd > 0.5), k > 0.0);
      c = mix(c, tone, star);
      c = mix(c, ochre, cvAA(abs(r - 0.3) - 0.01, aa));
      c = mix(c, ochre, cvAA(r - 0.1, aa));
      c = mix(c, white * 0.8, mb.x * 0.2);
      (*s).albedo = c; (*s).roughness = 0.22; (*s).normal = si.normal;
    }
    default: {}`;

const SHADE_WRAP = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  if (i_mode == 30u) { return vec4f(cvWater(si), 1.0); }
  if (i_mode == 31u) { return vec4f(cvFoam(si), 1.0); }
  if (i_mode == 49u) { return vec4f(cvGold(si, s), 1.0); }
  return cvBaseShade(si, s);
}`;

// ---------------------------------------------------------------- translucent effects
// Vertex channel user.y selects the animation: 0 none, >= 10 rising bubble (value - 10 = travel).
const FXV = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  if ((*v).instParams.x > 0.5) { (*v).user.x = (*v).instParams.x; }
  let kind = (*v).user.y; let t = world.time.x;
  if (kind >= 10.0) {
    // bubble: uv = horizontal drift, extra.x = radius
    let rad = (*v).extra.x * 0.5;
    let off = (*v).localNormal * rad;
    let c = (*v).worldPos - off;
    let travel = kind - 10.0;
    let seed = (*v).extra.z; let sp = 0.12 + (*v).extra.w * 0.25;
    let ph = fract(t * sp / max(travel, 0.5) + seed * 7.31);
    let grow = smoothstep(0.0, 0.08, ph) * (1.0 - smoothstep(0.93, 0.97, ph));
    let boost = 1.0 + cvU[1].z * 0.6;
    let wob = vec3f(sin(t * 0.7 + seed * 40.0) * 0.25 + sin(t * 1.9 + seed * 13.0) * 0.05, 0.0, cos(t * 0.6 + seed * 31.0) * 0.25) * (0.3 + ph);
    let sq = 1.0 + 0.06 * sin(t * 5.0 + seed * 50.0);
    let o2 = off * vec3f(sq, 2.0 - sq, sq) * grow * boost;
    (*v).worldPos = c + vec3f((*v).uv.x * ph, travel * ph, (*v).uv.y * ph) + wob + o2;
    (*v).uv = vec2f(seed, ph);
  } else {
    let w = (*v).extra.y;
    if (w > 0.001) {
      let p = (*v).worldPos;
      (*v).worldPos += vec3f(sin(t * 1.1 + p.x * 0.7 + p.y * 0.9), 0.0, cos(t * 0.9 + p.z * 0.8 + p.y * 0.7)) * 0.05 * w;
    }
  }
}`;
const FXS = /* wgsl */`fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { i_room = u32(max(si.user.x, 0.0) + 0.5); }`;
const FXC = /* wgsl */`
fn cvSoft(si: SurfaceInput, k: f32) -> f32 {
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let d = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  return saturate1((sd - d) / k);
}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let kind = i32(si.mat.params.z + 0.5);
  let t = world.time.x; let V = si.V; var N = si.normal;
  let r4 = iRoom(4u);
  let amb = iAmbient(si.worldPos, vec3f(0, 1, 0));
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 16u);
  var lit = amb.diff; var spec = vec3f(0.0);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i); let c = cvLight(l, si.worldPos, r4.w);
    if (c.r + c.g <= 0.0) { continue; }
    let L = normalize(l.posRadius.xyz - si.worldPos);
    lit += c / PI * 0.5;
    if (kind <= 2) { let nh = saturate1(dot(N, normalize(L + V))); spec += c * min(pow(nh, 300.0) * 6.0 + pow(nh, 40.0) * 0.08, 8.0); }
  }
  let tint = si.color.rgb; let A = si.color.a;
  switch kind {
    case 1: { // soap bubble
      let nv = saturate1(abs(dot(N, V)));
      let fr = pow(1.0 - nv, 2.2);
      let sw = tnoise(N.xy * 0.4 + vec2f(si.uv.x * 3.0, t * 0.03 + N.y * 0.3)).r;
      let film = 0.5 + 0.5 * cos(TAU * (vec3f(0.0, 0.33, 0.67) + sw * 1.6 + nv * 1.2 + si.uv.x));
      let irid = mix(vec3f(1.0), film, 0.55) * tint;
      let R = reflect(-V, N);
      let env = iEnv(si.worldPos, R, 0.05, amb);
      let k = 0.05 + fr * 0.8;
      let fadeN = smoothstep(1.0, 3.0, si.dist) * A;
      let col = (env * 1.6 + lit * 0.5) * irid * k + spec * 1.0;
      return vec4f(col * fadeN, (0.02 + fr * 0.25) * fadeN);
    }
    case 2: { // falling water: uv.y metres along the stream
      let nv = saturate1(abs(dot(N, V)));
      let st = tnoise(vec2f(si.uv.x * 3.0, si.uv.y * 0.35 - t * 1.6)).r;
      let st2 = tnoise(vec2f(si.uv.x * 7.0 + 0.3, si.uv.y * 1.1 - t * 2.6)).g;
      let body = smoothstep(0.25, 0.75, st * 0.6 + st2 * 0.5);
      let fr = pow(1.0 - nv, 2.0);
      let a = saturate1((0.18 + body * 0.5 + fr * 0.3) * A);
      let col = (lit * 0.9 + 0.01) * tint * (0.5 + body) * a + spec * (0.5 + body) * A + iEnv(si.worldPos, reflect(-V, N), 0.1, amb) * fr * 0.5 * A;
      return vec4f(col, a * 0.7);
    }
    case 3: { // drifting vapour card: uv 0..1
      let q = si.uv * 2.0 - 1.0;
      let wp = si.worldPos;
      let n1 = tnoise(vec2f(wp.x * 0.07 + wp.z * 0.05 + t * 0.006, wp.y * 0.09 - t * 0.02 + wp.z * 0.03)).r;
      let n2 = tnoise(vec2f(wp.z * 0.16 - wp.x * 0.1 - t * 0.01, wp.y * 0.2 + wp.x * 0.05 - t * 0.035) + n1 * 0.4).g;
      let mask = (1.0 - smoothstep(0.2, 1.0, length(q)));
      let face = smoothstep(0.1, 0.6, abs(dot(N, V)));
      let a = saturate1((n1 * 0.65 + n2 * 0.5 - 0.42) * 2.4) * mask * A * face * cvSoft(si, 0.8) * smoothstep(0.8, 3.5, si.dist) * (1.0 - 0.5 * smoothstep(8.0, 24.0, si.dist)) * (1.0 + cvU[1].z);
      return vec4f(lit * tint * a * 0.95, a * 0.8);
    }
    case 4: { // sheer gauze
      let nv = abs(dot(N, V));
      let a = saturate1(A * (0.35 + 0.65 * pow(1.0 - nv, 1.5)) * (0.85 + 0.3 * tnoise(si.uv * 3.0).r));
      let back = iSky() * iRoom(2u).w * 0.5;
      return vec4f((lit + back) * tint * a, a);
    }
    case 5: { // caustic light thrown on a wall
      let q = si.uv * 2.0 - 1.0; let mask = 1.0 - smoothstep(0.3, 1.0, length(q));
      let c = cvCaustic(vec2f(si.worldPos.x + si.worldPos.z, si.worldPos.y) * 0.8, t);
      return vec4f(tint * c * mask * A * (luminance(lit) * 0.6 + 0.02), 0.0);
    }
    case 7: { // window light thrown across the floor: uv 0..1 over the opening, extra.z lights across, extra.w moonlight share
      let q = si.uv; let n = max(floor(si.extra.z * 8.0 + 0.5), 1.0);
      let soft = 0.03 + q.y * 0.05;
      let x = abs(q.x - 0.5) * 2.0;
      let arch = 1.0 - smoothstep(0.62, 1.0, q.y + x * x * 0.3);
      var m = (1.0 - smoothstep(1.0 - soft * 3.0, 1.0, x)) * smoothstep(0.0, soft * 2.0, q.y) * arch;
      let cell = fract(q.x * n);
      if (n > 1.0) { m *= smoothstep(0.02, 0.06 + soft, min(cell, 1.0 - cell) + select(0.0, 1.0, (q.x < 0.5 / n) || (q.x > 1.0 - 0.5 / n))); }
      m *= smoothstep(0.01, 0.03 + soft * 0.5, abs(q.y - 0.4));
      let lq = vec2f(q.x * 2.0 + q.y * 3.0, q.x * 2.0 - q.y * 3.0) * 3.0; let lf = abs(fract(lq) - 0.5);
      m *= 1.0 - 0.35 * smoothstep(0.38, 0.5, max(lf.x, lf.y));
      m *= 0.75 + 0.5 * tnoise(q * vec2f(0.8, 0.3) + si.worldPos.xz * 0.05).r;
      let day = cvDay();
      let sun = mix(cvSkyLight(), vec3f(luminance(cvSkyLight())) * vec3f(1.15, 1.0, 0.8), 0.6) * 0.22 * day;
      let moon = vec3f(0.4, 0.55, 1.0) * 0.2 * si.extra.w * (1.0 - day) * iComp();
      let bg = sceneColorAt(si.fragCoord * view.viewport.zw);
      let k = m * A * (1.0 - q.y * 0.5);
      return vec4f((sun * (0.35 + min(bg * 6.0, vec3f(1.5))) + moon * (0.6 + min(bg * 4.0, vec3f(1.0)))) * tint * k, 0.0);
    }
    case 8: { // cabinet glass with a soft sheen
      let nv = saturate1(abs(dot(N, V)));
      let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
      let env = iEnv(si.worldPos, reflect(-V, N), 0.15, amb);
      return vec4f(min(env, vec3f(2.0)) * (fr * 0.6 + 0.02) + lit * 0.01, 0.03 + fr * 0.4);
    }
    case 9: { // a falling drip: uv.x across, uv.y metres fallen; user.y unused, extra.z seed
      let seed = si.extra.z; let per = 1.3 + seed * 2.2; let ph = fract(t / per + seed * 3.7) * per;
      let y = 4.9 * ph * ph; let len = 0.03 + ph * 0.12;
      let a = (1.0 - smoothstep(0.0, len, abs(si.uv.y - y))) * (1.0 - abs(si.uv.x * 2.0 - 1.0));
      let fd = a * A * smoothstep(1.5, 4.0, si.dist);
      return vec4f((lit * 1.5 + 0.02) * tint * fd, fd * 0.2);
    }
    default: { // coloured light spilled from stained glass: uv in the art atlas
      let c0 = textureSampleLevel(cvArtF, ismp, si.uv, 5.0).rgb;
      let c = c0 * c0;
      let day = cvDay();
      let src = (cvSkyLight() * 0.5 * day + vec3f(0.05, 0.06, 0.08) * (1.0 - day)) ;
      return vec4f(c * src * A * tint * 1.8, 0.0);
    }
  }
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }`;

async function atlasTexture(ctx) {
  const gpu = ctx.gpu, S = ATLAS, mips = Math.log2(S) + 1, U = GPUTextureUsage;
  const cv = paintAtlas();
  const tex = gpu.createTexture({ label: 'civic.art', size: [S, S], format: 'rgba8unorm', mipLevelCount: mips, usage: U.TEXTURE_BINDING | U.COPY_DST | U.RENDER_ATTACHMENT });
  gpu.device.queue.copyExternalImageToTexture({ source: cv }, { texture: tex }, [S, S]);
  const pipe = await gpu.fullscreen('civic_mip', MIP, { format: 'rgba8unorm' });
  if (!pipe) throw new Error('mip pipeline');
  const smp = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const enc = gpu.device.createCommandEncoder();
  for (let m = 1; m < mips; m++) {
    const a = tex.createView({ baseMipLevel: m - 1, mipLevelCount: 1 }), b = tex.createView({ baseMipLevel: m, mipLevelCount: 1 });
    const p = enc.beginRenderPass({ colorAttachments: [{ view: b, loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(pipe); p.setBindGroup(0, gpu.bindGroup(pipe, [a, smp])); p.draw(3); p.end();
  }
  gpu.device.queue.submit([enc.finish()]);
  return tex.createView();
}

export async function installShaders(W, ctx) {
  const M = W.mats; if (!M?.shader?.hooks?.surface || !ctx.gpu) return;
  LIVE.ctx = ctx;
  LIVE.U.set([0, 3.2, 0, 0.5, 6, 0, 0, 0]);
  const buf = (LIVE.buf = ctx.gpu.createBuffer({ label: 'civic.u', data: LIVE.U, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST }));
  let art = null;
  try { if (typeof OffscreenCanvas !== 'undefined') art = await atlasTexture(ctx); } catch (e) { console.warn('[civic] art', e); }
  if (!art) return;
  const bindings = [...M.bindings, { type: 'storage', resource: buf }, { type: 'texture', resource: art }];
  const src = M.shader.hooks.surface, at = src.lastIndexOf('default: {}');
  if (at < 0) return;
  const surface = src.slice(0, at) + SURF.trim() + src.slice(at + 'default: {}'.length);
  const shade = M.shader.hooks.shade.replace('fn customShade(', 'fn cvBaseShade(') + SHADE_WRAP;
  const [sh, fx] = await Promise.all([
    ctx.renderer.createShader({ name: 'interiors_civic', code: M.code + COMMON + CODE, bindings, vertex: M.shader.hooks.vertex, surface, shade }),
    ctx.renderer.createShader({ name: 'interiors_civic_fx', code: M.code + COMMON + '@group(3) @binding(7) var cvArtF: texture_2d<f32>;\n', bindings, vertex: FXV, surface: FXS, shade: FXC }),
  ]);
  const okS = sh && !sh.failed, okF = fx && !fx.failed;
  if (!okS) console.warn('[civic] surface shader unavailable');
  if (!okF) console.warn('[civic] fx shader unavailable');
  for (const [name, P] of Object.entries(PAT)) {
    const d = MATS[name], cur = d && ctx.materials.get(d.full); if (!cur) continue;
    const p = cur.def.params, p2 = cur.def.params2;
    if (P.fx) { if (okF) ctx.materials.update(d.full, { shader: fx, params: [p[0], p[1], P.fx, 0], params2: [0, ...P.p], doubleSided: P.fx !== 1 }); continue; }
    if (!okS) continue;
    const patch = { shader: sh, params: [p[0], p[1], P.id, p[3]], params2: [p2[0], ...P.p] };
    if (P.id === 32) { patch.params = [-1, 1, 32, 0]; }
    if (P.id === 33 || P.id === 34 || P.id === 36) { patch.params = [-1, 1, P.id, 0]; patch.color = [1, 1, 1]; }
    if (P.id === 34 || P.id === 31) patch.castShadow = false;
    if (P.id === 37) patch.params = [5, 1 / 1.2, 37, 0];
    if (P.id === 38) patch.params = [-1, 1, 38, 0];
    if (P.id === 45) patch.params = [p[0], p[1], 45, 0.6];
    ctx.materials.update(d.full, patch);
  }
  LIVE.surf = !!okS; LIVE.fx = !!okF;
}
