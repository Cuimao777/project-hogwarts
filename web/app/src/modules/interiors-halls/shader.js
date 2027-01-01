// Uber surface shader for every halls material.
import { L } from './texgen.js';

export const G_COUNT = 32;      // global vec4s
export const ROOM_STRIDE = 8;
export const MAX_ROOMS = 64;
export const LUT = 4096;        // light group -> room slot
export const ROOM_BASE = G_COUNT;
export const LUT_BASE = ROOM_BASE + MAX_ROOMS * ROOM_STRIDE;
export const EXTRA_BASE = LUT_BASE + LUT / 4;
export const EXTRA_COUNT = 512;
export const BUF_COUNT = EXTRA_BASE + EXTRA_COUNT;

// modes
export const MODE = { std: 0, metal: 1, cloth: 2, art: 3, glow: 4, wax: 5, ember: 6, leaf: 7, gem: 8, glass: 9, flat: 10, food: 11 };

export const COMMON_WGSL = /* wgsl */`
@group(3) @binding(0) var<storage, read> hBuf: array<vec4f>;
fn hG(i: u32) -> vec4f { return hBuf[i]; }
fn hRoom(g: u32) -> u32 {
  let k = min(g, ${LUT - 1}u);
  let v = hBuf[${LUT_BASE}u + k / 4u];
  return u32(v[k % 4u]);
}
fn hR(r: u32, i: u32) -> vec4f { return hBuf[${ROOM_BASE}u + r * ${ROOM_STRIDE}u + i]; }
fn hX(i: u32) -> vec4f { return hBuf[${EXTRA_BASE}u + i]; }

// local air movement indoors: gentle drift + local gust sources
fn hGust(p: vec3f) -> vec3f {
  var w = vec3f(0.0);
  let n = min(world.counts.y, 16u);
  for (var i = 0u; i < n; i++) {
    let s = world.windSrcPos[i]; let d = world.windSrcDir[i];
    let r = p - s.xyz; let dist = length(r);
    if (dist < s.w) {
      let fall = 1.0 - dist / s.w; let f = fall * fall * d.w;
      if (dot(d.xyz, d.xyz) < 1e-6) { w += (r / max(dist, 1e-3)) * f; } else { w += d.xyz * f; }
    }
  }
  return w;
}
`;

const SURF = COMMON_WGSL + /* wgsl */`
@group(3) @binding(1) var hTexA: texture_2d_array<f32>;
@group(3) @binding(2) var hTexB: texture_2d_array<f32>;
@group(3) @binding(3) var hArt: texture_2d_array<f32>;
@group(3) @binding(4) var hSmp: sampler;
@group(3) @binding(5) var hVol: texture_3d<f32>;
@group(3) @binding(6) var hVolD: texture_3d<f32>;

// mip levels follow the size of the bound arrays, which depends on the quality preset
fn hLod(fp: f32) -> f32 { return max(log2(max(fp, 1e-6) * f32(textureDimensions(hTexA).x)) - 0.6, 0.0); }

fn hEnvBRDF(f0: vec3f, rough: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let r = rough * c0 + c1; let a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  let ab = vec2f(-1.04, 1.04) * a004 + r.zw;
  return f0 * ab.x + ab.y;
}
fn hSpec(N: vec3f, V: vec3f, L: vec3f, f0: vec3f, rough: f32) -> vec3f {
  let nl = dot(N, L); if (nl <= 0.0) { return vec3f(0.0); }
  let H = normalize(L + V); let nh = saturate1(dot(N, H)); let nv = max(dot(N, V), 1e-3); let vh = saturate1(dot(V, H));
  let a = max(rough * rough, 0.003); let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0;
  let D = a2 / (PI * d * d); let k = a * 0.5;
  let vis = 0.25 / ((nv * (1.0 - k) + k) * (nl * (1.0 - k) + k));
  let F = f0 + (1.0 - f0) * pow(1.0 - vh, 5.0);
  return min(D * vis * F, vec3f(40.0)) * nl;
}

// Procedural interior reflection environment.
fn hRoomEnv(R: vec3f, rough: f32, room: u32, p: vec3f) -> vec3f {
  let top = hR(room, 2u).rgb; let bot = hR(room, 3u).rgb;
  let glow = hR(room, 4u); let win = hR(room, 5u); let wd = hR(room, 6u);
  let bl = rough * rough;
  var c = mix(bot * 1.5, top * 3.0, smoothstep(-0.5 - bl, 0.6 + bl, R.y));
  let az = atan2(R.z, R.x);
  // broad soft variation so curved metal reads as metal
  let broad = 0.5 + 0.5 * sin(az * 2.0 + 1.3) * sin(R.y * 4.0 + az);
  c += glow.rgb * (0.02 + 0.08 * broad * broad) * smoothstep(-0.6, 0.4, R.y);
  // darker horizon band of furniture
  c *= 1.0 - 0.55 * exp(-abs(R.y + 0.08) * 7.0) * (1.0 - bl);
  // warm sources scattered around the upper hemisphere
  let q = vec2f(az * 2.2 + p.x * 0.15, R.y * 5.0 + p.z * 0.1);
  let cell = floor(q); let f = fract(q) - 0.5;
  let h = hash22(cell + 3.0);
  let dd = length((f - (h - 0.5) * 0.5) * vec2f(1.0, 0.7));
  let spot = (1.0 - smoothstep(0.05, 0.18 + bl * 0.6, dd)) * step(1.0 - glow.w, hash12(cell + 9.0));
  let band = smoothstep(-0.25, 0.05, R.y) * (1.0 - smoothstep(0.5, 0.95, R.y));
  let avg = glow.w * 0.12;
  c += glow.rgb * mix(spot, avg, saturate1(bl * 2.5)) * band;
  // cool window light from the dominant window direction
  let wdir = normalize(vec3f(wd.x, 0.25, wd.y) + vec3f(1e-4, 0, 0));
  let wdot = dot(R, wdir);
  let panes = 0.6 + 0.4 * smoothstep(0.3, 0.5, abs(fract(az * 3.0) - 0.5) * 2.0);
  c += win.rgb * smoothstep(0.55 - bl * 0.6, 0.95, wdot) * mix(panes, 0.8, saturate1(bl * 3.0));
  return c * win.w;
}

// ---- Great Hall helpers ----
fn hHallUVW(p: vec3f) -> vec3f {
  let o = hG(0u); let e = hG(1u);
  return vec3f((p.x - o.x) / e.x * 0.5 + 0.5, (p.y - o.y) / e.y, (p.z - o.z) / e.z * 0.5 + 0.5);
}
// soft occlusion of overhead light by the long tables and benches
fn hTableOcc(p: vec3f, L: vec3f) -> f32 {
  let o = hG(0u); let t = hG(8u); // t: x0 of first table, spacing, z0, z1
  let y = p.y - o.y;
  if (y > 0.74 || p.z < t.z - 1.0 || p.z > t.w + 1.0) { return 1.0; }
  let k = (0.76 - y) / max(L.y, 0.25);
  let x = p.x + L.x * k - t.x;
  let i = clamp(round(x / t.y), 0.0, 3.0);
  let dx = abs(x - i * t.y);
  let zf = smoothstep(t.z - 0.6, t.z + 0.4, p.z) * (1.0 - smoothstep(t.w - 0.4, t.w + 0.6, p.z));
  let soft = 0.15 + (0.76 - y) * 0.5;
  let occ = (1.0 - smoothstep(0.62 - soft, 0.62 + soft, dx)) * 0.75 + (1.0 - smoothstep(0.1, 0.2 + soft, abs(dx - 1.0))) * 0.3 * step(y, 0.42);
  return 1.0 - saturate1(occ) * zf;
}
// 1 over the long tables, falling off into the aisles
fn hOverTables(p: vec3f) -> f32 {
  let t = hG(8u);
  let x = p.x - t.x;
  let i = clamp(round(x / t.y), 0.0, 3.0);
  let dx = abs(x - i * t.y);
  let zf = smoothstep(t.z - 3.0, t.z + 1.0, p.z) * (1.0 - smoothstep(t.w - 1.0, t.w + 3.0, p.z));
  // the outer aisles keep some of the hearth glow near the walls
  let wallK = smoothstep(3.0, 5.5, dx) * 0.35;
  return mix(0.6, max(1.0 - smoothstep(0.8, 2.8, dx), wallK), zf);
}
fn hHallEnv(R: vec3f, rough: f32, p: vec3f, vol: vec3f) -> vec3f {
  let bl = rough * rough;
  let sky = hG(2u).rgb; let cand = hG(5u); let envS = hG(15u);
  let o = hG(0u); let e = hG(1u);
  let lp = p - o.xyz;
  let up = R.y;
  // walls and floor: dim warm stone, with broad variation so curved metal reads as metal
  let az = atan2(R.z, R.x);
  let broad = 0.5 + 0.5 * sin(az * 3.0 + lp.z * 0.2) * sin(up * 5.0 + az);
  var c = mix(vec3f(1.0, 0.75, 0.55) * (vol * 0.3 + sky * 0.12), (vol * (0.35 + 0.6 * broad) + sky * 0.3), smoothstep(-0.25 - bl, 0.3 + bl, up));
  c *= mix(0.35, 1.0, smoothstep(0.0, 0.3 + bl, abs(up - 0.02)));
  // sky opening
  if (up > 0.0) {
    let tY = (e.y * 0.85 - lp.y) / max(up, 0.03);
    let hit = lp.xz + R.xz * tY;
    let soft = 3.0 + bl * 30.0;
    let inside = (1.0 - smoothstep(e.x - soft, e.x + soft * 0.5, abs(hit.x))) * (1.0 - smoothstep(e.z - soft, e.z + soft * 0.5, abs(hit.y)));
    c = mix(c, envS.rgb + hG(2u).w * vec3f(0.8, 0.9, 1.2), inside * 0.9);
  }
  // windows on the west wall and the great end windows
  if (R.x < -0.05) {
    let tX = (-e.x - lp.x) / R.x; let w = lp + R * tX;
    let bay = abs(fract((w.z + 36.0) / 9.0 + 0.5) - 0.5) * 9.0;
    let m = (1.0 - smoothstep(1.8, 2.6 + bl * 6.0, bay)) * smoothstep(5.0, 8.0, w.y) * (1.0 - smoothstep(19.0, 23.0, w.y)) * step(-21.0, w.z);
    c += envS.rgb * 0.8 * m;
  }
  if (abs(R.z) > 0.05) {
    let tZ = (sign(R.z) * e.z - lp.z) / R.z; let w = lp + R * tZ;
    let m = (1.0 - smoothstep(5.0, 7.0 + bl * 10.0, abs(w.x))) * smoothstep(8.0, 14.0, w.y) * (1.0 - smoothstep(28.0, 34.0, w.y));
    c += envS.rgb * vec3f(1.0, 0.85, 0.8) * 0.5 * m;
  }
  // candle cloud
  let lvl = cand.w;
  if (lvl > 0.001 && up > -0.05) {
    var acc = 0.0;
    for (var k = 0; k < 3; k++) {
      let hgt = 4.0 + f32(k) * 2.6;
      let t = (hgt - lp.y) / max(up, 0.04);
      if (t > 0.0) {
        let q = (lp.xz + R.xz * t) / 1.3 + f32(k) * 17.0;
        let cell = floor(q); let f = fract(q) - 0.5 - (hash22(cell) - 0.5) * 0.5;
        let d = length(f);
        let on = step(0.45, hash12(cell + 5.0));
        let rad = 0.035 + bl * 0.5;
        let s = exp(-d * d / (rad * rad)) * on * min(0.004 / (rad * rad), 1.0);
        acc += mix(s * 24.0, 0.22, saturate1(bl * 4.0)) * (1.0 - smoothstep(20.0, 60.0, t));
      }
    }
    c += cand.rgb * acc * lvl * hG(9u).x;
  }
  return c;
}

fn hCaustic(p: vec2f, t: f32) -> f32 {
  var q = p; var c = 0.0;
  let a = tnoise(q * 0.35 + vec2f(t * 0.021, t * 0.013));
  let b = tnoise(q * 0.5 - vec2f(t * 0.017, -t * 0.019) + a.rg * 0.25);
  let d = tnoise(q * 0.8 + vec2f(-t * 0.03, t * 0.022) + b.rg * 0.2);
  c = pow(1.0 - saturate1(b.b * 1.6), 3.0) + pow(1.0 - saturate1(d.b * 1.8), 4.0) * 0.7;
  let w = sin(q.x * 3.1 + a.r * 9.0 + t * 0.9) * sin(q.y * 2.7 + a.g * 8.0 - t * 0.7);
  return c * (0.6 + 0.6 * a.r) + pow(abs(w), 6.0) * 0.25;
}

var<private> hMask: f32;
var<private> hRoomI: u32;
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let w = (*v).extra.y;
  if (w > 0.002) {
    let p = (*v).worldPos; let t = world.time.x;
    let ph = p.x * 0.7 + p.z * 0.9;
    let air = 0.6 + world.wind.z * 0.8;
    var d = vec3f(sin(t * 0.9 + ph) + 0.5 * sin(t * 2.1 + p.y * 1.3 + ph), 0.0, cos(t * 0.7 + ph * 1.3) + 0.4 * sin(t * 1.7 + p.y + p.x));
    d *= 0.025 * air;
    let g = hGust(p);
    let gl = length(g);
    if (gl > 0.001) { d += g / gl * min(gl * 0.05, 0.5) * (0.8 + 0.2 * sin(t * 9.0 + ph * 3.0)); }
    (*v).worldPos = p + d * w;
  }
}`;

const SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat;
  let mode = u32(m.params.z + 0.5);
  let layer = i32(m.params.x + 0.5);
  let sc = m.params.y;
  hRoomI = hRoom(si.group);
  hMask = 0.0;
  (*s).alpha = 1.0;
  (*s).interior = 1.0;
  let tint = si.color.rgb;
  var uv = si.uv * sc;
  if ((m.ids.y & MAT_TRIPLANAR) != 0u) {
    let n = abs(si.normal);
    if (n.y > n.x && n.y > n.z) { uv = si.worldPos.xz * sc; } else if (n.x > n.z) { uv = vec2f(si.worldPos.z * sign(si.normal.x), si.worldPos.y) * sc; } else { uv = vec2f(si.worldPos.x * sign(si.normal.z), si.worldPos.y) * sc; }
  }
  let lod = hLod(si.footprint * sc);
  let P = si.worldPos;

  if (mode == 3u) { // artwork
    let auv = vec2f(si.uv.x, 1.0 - si.uv.y);
    let al = max(log2(max(si.footprint * sc, 1e-6) * f32(textureDimensions(hArt).x)) - 0.5, 0.0);
    let a = textureSampleLevel(hArt, hSmp, auv, layer, al);
    var col = a.rgb * a.rgb * m.baseColor.rgb * tint; // stored gamma 2
    let kind = m.params.w; // 0 cloth, 1 paint, 2 paper, 3 rug
    var dl = ${L.cloth}; var ds = 6.0;
    if (kind > 2.5) { dl = ${L.knit}; ds = 5.0; } else if (kind > 1.5) { dl = ${L.paper}; ds = 3.0; } else if (kind > 0.5) { dl = ${L.plaster}; ds = 2.0; }
    let duv = si.uv / max(sc, 0.01) * ds;
    let dlod = hLod(si.footprint * ds);
    let A = textureSampleLevel(hTexA, hSmp, duv, dl, dlod); let B = textureSampleLevel(hTexB, hSmp, duv, dl, dlod);
    col *= mix(1.0, A.g * 2.0, select(0.8, 0.35, kind > 0.5 && kind < 2.5));
    (*s).albedo = col;
    (*s).normal = perturbNormal(si, -(B.xy * 2.0 - 1.0) * m.pbr.z);
    (*s).roughness = clamp(m.pbr.x + (B.z - 0.5), 0.05, 1.0);
    let metal = a.a * m.params2.x;
    (*s).metallic = metal;
    (*s).roughness = mix((*s).roughness, 0.38, metal);
    (*s).emissive = col * a.a * m.params2.y * mix(1.0, hR(hRoomI, 2u).w, m.params2.z) + col * m.params2.w;
    hMask = a.a;
    return;
  }
  if (mode == 4u) { // glow
    var k = m.emissive.a;
    let lvl = hR(hRoomI, 2u).w;
    k *= mix(1.0, lvl, m.params.w);
    if (m.params2.x > 0.0) { let ph = dot(floor(P * 0.7), vec3f(1.3, 2.1, 0.7)); k *= 1.0 + m.params2.x * (sin(world.time.x * 7.0 + ph) * 0.6 + sin(world.time.x * 13.0 + ph * 2.0) * 0.4); }
    let nv = saturate1(dot(si.normal, si.V));
    let rim = mix(1.0, 0.35 + 0.9 * nv * nv, m.params2.y);
    (*s).emissive = m.emissive.rgb * tint * k * rim;
    (*s).albedo = m.baseColor.rgb * tint;
    return;
  }
  if (mode == 10u) { (*s).albedo = m.baseColor.rgb * tint; return; }

  let A = textureSampleLevel(hTexA, hSmp, uv, layer, lod);
  let B = textureSampleLevel(hTexB, hSmp, uv, layer, lod);
  var col = mix(m.baseColor.rgb, m.color2.rgb, A.r) * mix(1.0, A.g * 2.0, m.params.w);
  var rough = m.pbr.x + (B.z - 0.5) * m.color2.a;
  var g = -(B.xy * 2.0 - 1.0) * m.pbr.z;
  var ao = A.b;
  hMask = A.a;

  // macro variation to break tiling
  let mac = m.params2.x;
  if (mac > 0.0) {
    let q = P.xz + vec2f(P.y * 0.7, P.y * 0.9);
    let n1 = tnoise(q * 0.021).r; let n2 = tnoise(q * 0.093 + 0.37).g;
    let mv = (n1 - 0.5) * 1.6 + (n2 - 0.5) * 0.9;
    col *= 1.0 + mv * mac;
    col *= mix(vec3f(1.0), vec3f(1.06, 1.0, 0.93), saturate1(mv + 0.5) * mac * 2.0);
    rough += (n2 - 0.5) * mac * 0.6;
    if (mode == 0u && abs(si.normal.y) < 0.5) { // vertical soot / damp streaks on walls
      let st = tnoise(vec2f((P.x + P.z) * 0.11, P.y * 0.012)).g;
      col *= 1.0 - smoothstep(0.5, 0.75, st) * mac * 0.7;
    }
  }
  col *= tint;
  let wear = si.extra.z * m.params2.y;
  let dirt = saturate1(si.extra.w + (1.0 - si.extra.x) * m.params2.z);

  switch mode {
    case 1u: { // metal
      let tarn = saturate1(A.a * m.params2.w + dirt * 0.8 - wear * 0.6);
      col = mix(m.baseColor.rgb * tint * mix(1.0, A.g * 2.0, 0.5), m.color2.rgb * tint, tarn);
      (*s).metallic = m.pbr.y * (1.0 - tarn * 0.45);
      rough = m.pbr.x + (B.z - 0.5) * m.color2.a * 0.6 + tarn * 0.25 - wear * 0.08;
    }
    case 2u: { // cloth
      col *= 1.0 + wear * 0.35;
      col *= 1.0 - dirt * 0.5;
      if (m.params2.w > 0.0) { (*s).metallic = A.a * m.params2.w; rough = mix(rough, 0.4, A.a * m.params2.w); }
    }
    case 5u: { // wax: user.x = proximity to flame
      let gl = si.user.x * si.user.x;
      let lvl = select(hR(hRoomI, 2u).w, 1.0, si.user.y > 0.5) * (1.0 - si.instParams.w);
      (*s).emissive = vec3f(1.0, 0.48, 0.16) * gl * gl * m.params2.w * lvl * tint;
    }
    case 6u: { // embers
      let t = world.time.x;
      let n = tnoise(P.xz * 1.3 + P.y + vec2f(t * 0.05, t * 0.03)).r;
      let n2 = tnoise(P.zy * 3.1 - vec2f(t * 0.11, 0.0)).g;
      let amt = select(0.6, si.extra.w, si.extra.w > 0.0);
      let n3 = tnoise(P.xz * 5.3 + vec2f(P.y * 4.0, t * 0.07)).r;
      let heat = saturate1(((n3 - 0.5) * 3.5 + A.a * 0.15) * (0.2 + n * 1.6) + (n2 - 0.5) * 1.2) * amt;
      let e = vec3f(1.0, 0.16, 0.02) * heat * heat * 1.6 + vec3f(1.0, 0.45, 0.1) * pow(heat, 5.0) * 1.2;
      (*s).emissive = e * m.params2.w * (0.35 + 0.65 * hR(hRoomI, 2u).w);
      col *= 0.5;
    }
    case 7u: { // leaf
      let vein = 1.0 - smoothstep(0.0, 0.06, abs(si.user.x));
      col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(A.r * 0.6 + si.user.y * 0.6)) * tint * (1.0 + vein * 0.25);
    }
    case 8u: { // gem
      let f = hash13(floor(si.normal * 6.0) + floor(P * 20.0));
      let tw = 0.5 + 0.5 * sin(world.time.x * (1.0 + f * 2.0) + f * 40.0);
      let nv = saturate1(dot(si.normal, si.V));
      (*s).emissive = col * m.params2.w * (0.25 + 0.75 * f * f * (0.5 + tw)) * (0.4 + nv) * (0.3 + 0.7 * hR(hRoomI, 2u).w);
      g += (hash22(floor(P.xy * 30.0)) - 0.5) * 0.6;
    }
    case 11u: {
      col *= 1.0 + wear * 0.2;
      if (m.params2.w > 0.0) { // feast food: mottled browning
        let q = (P.xz + vec2f(P.y * 0.8, P.y * 1.3)) * 2.3;
        let n1 = tnoise(q).r; let n2 = tnoise(q * 3.7 + 0.2).g;
        let b = saturate1((n1 - 0.5) * 2.5 + (n2 - 0.5) * 1.5 + 0.5);
        col *= mix(vec3f(1.0), mix(vec3f(0.62, 0.5, 0.42), vec3f(1.25, 1.18, 1.05), b), saturate1(m.params2.w - 1.0));
        rough += (n2 - 0.5) * 0.3;
      }
    }
    default: {
      col = col * (1.0 + wear * 0.45) + wear * 0.01;
      rough -= wear * 0.15;
      col *= mix(vec3f(1.0), vec3f(0.42, 0.38, 0.34), dirt * 0.85);
      rough += dirt * 0.1;
      if (m.params2.w > 0.0) { // dampness
        let wet = saturate1(m.params2.w * (0.4 + (1.0 - B.a) + (tnoise(P.xz * 0.15 + P.y * 0.1).r - 0.4) * 2.0));
        col *= 1.0 - wet * 0.35; rough = mix(rough, 0.18, wet);
      }
    }
  }
  (*s).albedo = max(col, vec3f(0.0));
  (*s).roughness = clamp(rough, 0.06, 1.0);
  (*s).normal = perturbNormal(si, g);
  (*s).ao = si.extra.x * ao;
  (*s).height = B.a; (*s).cavity = 1.0 - ao;
}`;

const SHADE = /* wgsl */`
fn hShade(si: SurfaceInput, s: Surface) -> vec3f {
  let room = hRoomI;
  let r0 = hR(room, 0u); let r2 = hR(room, 2u); let r3 = hR(room, 3u);
  let kind = u32(r0.w + 0.5);
  let gain = hG(6u);
  let P = si.worldPos; let N = s.normal; let V = si.V;
  let nv = max(dot(N, V), 1e-3);
  let rough = clamp(s.roughness, 0.05, 1.0);
  let diff = s.albedo * (1.0 - s.metallic);
  let f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic);
  var ao = s.ao;
  if (view.info.x == 0u && world.render.x > 0.0 && PASS_KIND < 2u) { ao *= mix(1.0, textureSampleLevel(aoTex, linearClamp, si.fragCoord * view.viewport.zw, 0.0).r, world.render.x); }

  var s2 = s;
  s2.emissive = vec3f(0.0);
  var direct = mix(1.0, ao, gain.z);
  // one call site for both branches keeps compile time down
  var hTocc = 1.0;
  if (kind == 1u) {
    let kl = hG(3u).xyz;
    hTocc = hTableOcc(P, normalize(vec3f(kl.x * 0.3, 1.0, kl.z * 0.3)));
    s2.albedo *= direct * hTocc;
  } else { s2.albedo *= direct; }
  var c = shadeSurface(si, s2);
  let R = reflect(-V, N);
  let specOcc = saturate1(ao * 1.3 - 0.15 + (1.0 - rough) * 0.2);
  let envW = hEnvBRDF(f0, rough, nv) * max(s.metallic, 1.0 - smoothstep(0.3, 0.7, rough));

  if (kind == 1u) {
    // ================= Great Hall =================
    // G20: x renderer ambient cut, y dusk start, z dusk end, w renderer specular cut
    // G25: rgb upper tint, w unused
    // G26: x window fill, y sky directionality, z metal env gain, w floor reflection gain
    let o = hG(0u); let e = hG(1u); let hg = hG(14u); let g9 = hG(9u); let g20 = hG(20u); let g25 = hG(25u); let g26 = hG(26u);
    let lp = P - o.xyz;
    let keyL = hG(3u).xyz;
    let tocc = hTocc;
    // upper masonry sinks into shadow
    let dk = smoothstep(g20.y, g20.z, lp.y);
    let dusk = mix(vec3f(1.0), g25.rgb * g9.w, dk);
    if (g20.x > 0.0) {
      // trade part of the renderer's uniform fill for our own shaped light
      let amb = s2.albedo * (1.0 - s.metallic) * ambientDiffuse(P, N, 1.0) * ao;
      c = max(c - amb * g20.x, c * 0.08);
    }
    if (g20.w > 0.0 && s.metallic > 0.5) {
      let sp = ambientSpecular(P, R, rough, 1.0) * hEnvBRDF(f0, rough, nv) * ao;
      c = max(c - sp * g20.w, c * 0.2);
    }
    if (hG(30u).w > 0.0) {
      // take back most of the renderer's unshadowed flash; ours below is shaped by the architecture
      let rd = normalize(vec3f(world.lightning.y, max(world.lightning.z, 0.3), world.lightning.w));
      let rf = s2.albedo * (1.0 - s.metallic) / PI * max(dot(N, rd), 0.0) * ao * hG(30u).w * vec3f(0.72, 0.8, 1.0);
      c = max(c - rf, c * 0.1);
      // whatever cool spill remains is pushed down so the shaped flash carries the frame
      let cool = saturate1((c.b - c.r) / max(c.b, 1e-4) * 3.0);
      c *= 1.0 - 0.75 * cool * saturate1(hG(30u).w * 3.0);
    }
    let g31 = hG(31u); // x aisle shadow, y golden grade, z rib paling, w pool warmth
    let over = hOverTables(P);
    let low = 1.0 - smoothstep(1.5, 4.0, lp.y);
    let aisle = mix(1.0, mix(0.35, 1.15, over), g31.x * low);
    c *= hg.x * aisle;

    let uvw = hHallUVW(P + si.normal * 0.9);
    let vol = textureSampleLevel(hVol, linearClamp, uvw, 0.0);
    let vd = textureSampleLevel(hVolD, linearClamp, uvw, 0.0);
    let cand = hG(5u);
    let dirl = vd.xyz * 2.0 - 1.0;
    let wrapd = mix(0.7, saturate1(dot(N, dirl) * 0.9 + 0.2) * 1.8, vd.w);
    let volC = vol.rgb * cand.rgb * cand.w;
    let irrC = volC * wrapd * g9.z * aisle;
    // sky from the enchanted ceiling
    let sky = hG(2u).rgb;
    let hN = saturate1(lp.y / e.y);
    let skyVis = vol.a;
    // light arrives from the opening overhead, pulled toward the axis of the nave
    let sd = normalize(vec3f(-lp.x / e.x * 0.9, 1.0, 0.0));
    let hemi = mix(0.55, 0.08 + 1.1 * saturate1(dot(N, sd) * 0.75 + 0.25), g26.y);
    var irrS = sky * hemi * mix(0.85, 1.25, hN) * skyVis;
    irrS += sky * vec3f(1.0, 0.85, 0.7) * 0.12 * saturate1(0.6 - N.y * 0.6) * skyVis;
    // fill from the tall west windows
    let wdist = saturate1((lp.x + e.x) / (2.0 * e.x));
    irrS += sky * g26.x * saturate1(dot(N, normalize(vec3f(-1.0, 0.5, 0.0))) * 0.8 + 0.2) * (1.0 - wdist * 0.7) * smoothstep(-30.0, -18.0, lp.z);
    let occ = ao * tocc;
    var ind = diff * (irrC + irrS) * occ;
    // directional key through the ceiling (sun / moon), softly shadowed by the wall tops
    let keyC = hG(4u).rgb;
    let nl = dot(N, keyL);
    let g29 = hG(29u); // x key sharpness, y key gain, z contrast, w unused
    if (nl > 0.0 && dot(keyC, vec3f(1)) > 1e-4) {
      let tw = select((e.x - lp.x) / max(keyL.x, 1e-3), (-e.x - lp.x) / min(keyL.x, -1e-3), keyL.x < 0.0);
      let tz = select((e.z - lp.z) / max(keyL.z, 1e-3), (-e.z - lp.z) / min(keyL.z, -1e-3), keyL.z < 0.0);
      let tt = min(tw, tz);
      let hy = lp.y + keyL.y * tt;
      // broken up by the piers and ribs
      let along = select(lp.z + keyL.z * tt, lp.x + keyL.x * tt, tz < tw);
      let pier = abs(fract((along + 40.5) / 9.0 + 0.5) - 0.5) * 9.0;
      var gaps = mix(mix(0.25, 0.1, g29.x), 1.0, smoothstep(mix(0.8, 1.0, g29.x), mix(3.2, 1.7, g29.x), pier));
      // at golden hour the light falls in tall window-shaped bars crossed by mullions
      if (g29.x > 0.01) {
        let mull = smoothstep(0.04, 0.16, abs(fract(along / 1.8 + 0.5) - 0.5));
        let tran = smoothstep(0.03, 0.1, abs(fract(hy / 6.0) - 0.5));
        gaps *= mix(1.0, mix(0.35, 1.0, mull * tran), g29.x);
      }
      let soft = mix(5.0, 1.2, g29.x);
      let vis = smoothstep(hG(4u).w - soft, hG(4u).w + soft, hy) * gaps * hTableOcc(P, keyL) * mix(0.25, 1.0, ao) * skyVis;
      ind += (diff / PI * nl + hSpec(N, V, keyL, f0, max(rough, 0.3)) * 0.6) * keyC * vis * g29.y;
    }
    // lightning: a hard raking light from the side of the strike, broken into bays by the piers
    let fl = hG(2u).w;
    if (fl > 0.001) {
      let side = select(-1.0, 1.0, world.lightning.y > 0.0);
      let fd = normalize(vec3f(side * 0.95, 0.8, clamp(world.lightning.w, -0.6, 0.6) * 0.6));
      let fc = vec3f(0.45, 0.64, 1.0) * fl * g9.y;
      let tw = (side * e.x - lp.x) / fd.x;
      let hy = lp.y + fd.y * tw;
      let along = lp.z + fd.z * tw;
      let pier = abs(fract((along + 40.5) / 9.0 + 0.5) - 0.5) * 9.0;
      // lancet-shaped shafts, split by mullions
      let mull = 0.55 + 0.45 * smoothstep(0.08, 0.3, abs(fract(along / 1.5) - 0.5));
      // each bay throws a pointed shaft; strength varies from bay to bay
      let bayI = floor((along + 40.5) / 9.0);
      let bayK = 0.55 + 0.75 * hash12(vec2f(bayI, 3.0));
      let vis = smoothstep(5.0, 7.0, hy) * smoothstep(2.1, 2.5, pier) * mull * bayK * hTableOcc(P, fd);
      let ndl = saturate1(dot(N, fd));
      let k = (ndl * vis * 2.4 + (0.01 + 0.03 * saturate1(N.y)) * mix(0.5, 2.5, hN)) * occ * mix(0.6, 1.0, skyVis);
      ind += diff * fc * k + hSpec(N, V, fd, f0, max(rough, 0.2)) * fc * 5.0 * occ * vis;
    }
    if (s.translucency > 0.0) { ind += diff * s.translucency * (irrC + irrS) * 0.4 * ao; }
    if (u32(si.mat.params.z + 0.5) == 11u && si.mat.params2.w > 0.0) {
      // feast food keeps its colour and a moist sheen under the candle canopy
      let fk = min(si.mat.params2.w, 1.0) * hG(27u).y;
      let fl2 = normalize(vec3f(0.35, 1.0, -0.45));
      let wrapf = 0.45 + 0.55 * saturate1(dot(N, fl2) * 0.7 + 0.3);
      let src = volC * g9.z * 9.0 * wrapf + irrS * 0.5;
      ind += diff * src * fk * mix(0.5, 1.0, ao);
      c *= 1.0 + 0.25 * fk;
      let gl = (1.0 - smoothstep(0.2, 0.6, rough)) * fk;
      if (gl > 0.0) {
        let lc2 = volC * g9.z * 60.0 + irrS * 3.0;
        ind += (hSpec(N, V, fl2, f0, max(rough, 0.22)) + hSpec(N, V, normalize(vec3f(-0.5, 0.8, 0.5)), f0, max(rough, 0.22)) * 0.6) * lc2 * gl * ao;
      }
    }
    if (s.sheen > 0.0) { ind += (diff + 0.04) * s.sheen * pow(1.0 - nv, 4.0) * (irrC + irrS) * 1.5 * ao; }
    if (s.metallic > 0.05 || rough < 0.7) {
      let eg = mix(g26.w, g26.z, s.metallic);
      if (eg > 0.01) { ind += hHallEnv(R, rough, P, volC * g9.z * 4.0) * envW * specOcc * hg.y * tocc * eg; }
      if (vd.w > 0.01) { ind += hSpec(N, V, normalize(dirl + vec3f(0, 0.3, 0)), f0, max(rough, 0.3)) * volC * g9.z * 6.0 * occ; }
    }
    c = (c + ind) * dusk;
    if (g31.y > 0.0) { c *= mix(vec3f(1.0), vec3f(1.22, 0.98, 0.62), g31.y); }
    if (g31.w > 0.0) {
      // richer amber in the pools, cooler and deeper between them
      let l0 = luminance(c);
      let hot = smoothstep(0.02, 0.2, l0);
      let tintN = mix(vec3f(0.86, 0.9, 1.08), vec3f(1.12, 0.97, 0.78), hot);
      c *= mix(vec3f(1.0), tintN, g31.w);
    }
    if (g29.z > 0.0) {
      // deepen the shadows between the pools of candlelight
      let l = max(luminance(c), 1e-5);
      c *= mix(1.0, clamp(pow(l / 0.06, 0.35), 0.55, 1.25), g29.z);
    }
  } else {
    // ================= rooms =================
    let r1 = hR(room, 1u); let r6 = hR(room, 6u); let r7 = hR(room, 7u);
    let lp = P - r0.xyz;
    let hemi = N.y * 0.5 + 0.5;
    var irr = mix(r3.rgb, r2.rgb, hemi);
    // gentle falloff toward ceiling corners and large-scale variation
    let rad = length(lp.xz / max(r1.xz, vec2f(1.0)));
    irr *= mix(1.1, 0.7, smoothstep(0.4, 1.3, rad)) * mix(1.0, r7.x, smoothstep(0.3, 1.0, lp.y / max(r1.y, 1.0)));
    // directional fill from the window side
    let wdir = normalize(vec3f(r6.x, 0.35, r6.y) + vec3f(1e-4, 0, 0));
    let fill = hR(room, 5u).rgb * r7.y;
    irr += fill * saturate1(dot(N, wdir) * 0.6 + 0.4);
    c += diff * irr * ao * gain.x;
    if (s.translucency > 0.0) { c += diff * s.translucency * irr * 0.4 * ao; }
    if (s.sheen > 0.0) { c += (diff + 0.03) * s.sheen * pow(1.0 - nv, 4.0) * (irr + hR(room, 4u).rgb * 0.05) * 1.5 * ao; }
    if (s.metallic > 0.05 || rough < 0.7) {
      c += hRoomEnv(R, rough, room, P) * envW * specOcc * gain.y;
    }
    // lake caustics
    if (r6.z > 0.001) {
      let depthIn = r6.w - (lp.x * r6.x + lp.z * r6.y); // distance from the window wall
      let along = lp.x * r6.y - lp.z * r6.x;
      let t = world.time.x;
      let per = r7.z; let ph = r7.w;
      let spread = 1.6 + depthIn * 0.45;
      let cellx = (along - ph) / per; let ci = round(cellx);
      let dx = abs(cellx - ci) * per;
      let inWin = (1.0 - smoothstep(spread * 0.5, spread * 1.3, dx));
      let fall = exp(-max(depthIn, 0.0) / 7.0) * smoothstep(-2.5, 0.3, depthIn);
      let face = saturate1(dot(N, normalize(vec3f(r6.x, -0.5, r6.y))) * 0.7 + 0.45);
      let q = vec2f(along, lp.y + depthIn * 0.8) * 0.9;
      let lim = select(1.0, 0.0, abs(ci) > hG(10u).x && per > 5.0);
      let k = hCaustic(q, t) * inWin * fall * face * lim;
      let cc = hG(11u).rgb * r6.z;
      c += (diff + f0 * 0.3) * cc * k * ao;
      c += diff * cc * 0.10 * fall * face * ao;
    }
  }
  return c + s.emissive;
}

fn hFinish(si: SurfaceInput, c0: vec3f) -> vec3f {
  var c = c0;
  if (hRoomI != 0u && u32(hR(hRoomI, 0u).w + 0.5) == 1u) {
    let hz = hG(7u);
    c = mix(c, hz.rgb, 1.0 - exp(-si.dist * hz.w));
  }
  return applyFog(c, si.worldPos);
}

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  return vec4f(hFinish(si, hShade(si, s)), 1.0);
}`;

export function surfaceShaderDef(bindings, name = 'halls_surface') {
  return { name, code: SURF, vertex: VERT, surface: SURFACE, shade: SHADE, bindings };
}
