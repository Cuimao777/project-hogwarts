// Sky chunk: LUT atmosphere, baked Milky Way, procedural stars, sun, phased moon, meteors, cirrus, clouds, rainbow.
import { GEN } from './cloudnoise.js';

// Milky Way baked in galactic coordinates: u = longitude, v = latitude (-50..50 deg).
const K_GALAXY = /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d<rgba16float, write>;
fn gh(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn gn(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gh(i), gh(i + vec3f(1, 0, 0)), u.x), mix(gh(i + vec3f(0, 1, 0)), gh(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(gh(i + vec3f(0, 0, 1)), gh(i + vec3f(1, 0, 1)), u.x), mix(gh(i + vec3f(0, 1, 1)), gh(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
fn gf(p0: vec3f, o: i32) -> f32 { var p = p0; var a = 0.5; var s = 0.0; var n = 0.0; for (var i = 0; i < o; i++) { s += a * gn(p); n += a; a *= 0.52; p = p * 2.07 + vec3f(3.1, 7.7, 1.3); } return s / n; }
fn gr(p0: vec3f, o: i32) -> f32 { var p = p0; var a = 0.5; var s = 0.0; var n = 0.0; for (var i = 0; i < o; i++) { let r = 1.0 - abs(gn(p) * 2.0 - 1.0); s += a * r * r; n += a; a *= 0.5; p = p * 2.13 + vec3f(5.1, 1.7, 9.3); } return s / n; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = vec2f(2048.0, 768.0);
  let uv = (vec2f(id.xy) + 0.5) / dim;
  let lon = (uv.x - 0.5) * 6.2831853; let lat = (0.5 - uv.y) * 1.745;
  let d = vec3f(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
  let core = exp(-lon * lon * 1.1);
  let core2 = exp(-(lon - 1.3) * (lon - 1.3) * 3.0) * 0.5 + exp(-(lon + 1.5) * (lon + 1.5) * 4.0) * 0.4;
  let warp = vec3f(gf(d * 3.0, 4), gf(d * 3.0 + 11.0, 4), gf(d * 3.0 + 23.0, 4)) - 0.5;
  let q = d + warp * 0.16;
  let width = 0.09 + 0.13 * core + 0.04 * core2;
  let l2 = lat + warp.x * 0.12;
  let band = exp(-l2 * l2 / (width * width));
  let halo = exp(-l2 * l2 / (width * width * 7.0));
  let bulge = exp(-(lon * lon * 5.0 + lat * lat * 22.0));
  let clouds = gf(q * vec3f(7.0, 11.0, 7.0), 7);
  let fine = gf(q * 40.0, 4);
  let grain = gh(vec3f(vec2f(id.xy), 3.0));
  var I = (band * (0.5 + 0.8 * core + core2 * 0.7) + halo * 0.14 + bulge * 0.9);
  let cl = smoothstep(0.28, 0.75, clouds);
  I *= 0.3 + 1.3 * cl * cl + 0.5 * cl;
  I *= 0.7 + 0.6 * fine;
  I *= 0.8 + 0.4 * grain * grain * 2.0;
  // dust lanes: the great rift along the plane plus filaments
  let riftC = 0.012 + warp.y * 0.08 + 0.02 * sin(lon * 3.0);
  let rift = exp(-pow(abs(lat - riftC) / (0.025 + 0.03 * core), 2.0)) * smoothstep(-1.6, -0.6, lon) * (1.0 - smoothstep(1.4, 2.2, lon));
  let fil = gr(q * vec3f(9.0, 16.0, 9.0) + 4.0, 6);
  let fil2 = gf(q * vec3f(18.0, 30.0, 18.0) + 9.0, 5);
  var dust = rift * (0.5 + fil2) + smoothstep(0.35, 0.7, fil) * band * 0.9 + smoothstep(0.55, 0.7, fil2) * halo * 0.5;
  dust = clamp(dust, 0.0, 1.5);
  let ext = exp(-dust * vec3f(1.5, 1.8, 2.2));
  var col = mix(vec3f(0.55, 0.68, 1.0), vec3f(1.0, 0.84, 0.68), saturate(core * 0.9 + bulge * 0.4) * (0.4 + 0.6 * band));
  col = mix(col, vec3f(0.75, 0.8, 1.0), saturate(halo - band) * 0.6);
  // faint emission nebulae
  let neb = smoothstep(0.62, 0.8, gf(q * 14.0 + 31.0, 5)) * band;
  var c = col * I * ext + vec3f(0.9, 0.25, 0.3) * neb * 0.25 * ext;
  let edge = 1.0 - smoothstep(0.6, 0.86, abs(lat));
  textureStore(outT, id.xy, vec4f(c * edge, saturate(I * 0.8) * edge * (1.0 - saturate(dust) * 0.7)));
}`;

// Cirrus tile stored under the galaxy in the same atlas (rows 1024..2047, 2048 x 1024, tileable).
// r fibrous streaks, g soft veil, b cirrocumulus ripples, a coverage mask
const K_CIRRUS = GEN + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d<rgba16float, write>;
fn fib(p: vec2f, per: vec2i, oct: i32, seed: u32) -> f32 {
  var s = 0.0; var a = 0.5; var n = 0.0; var f = per;
  for (var i = 0; i < oct; i++) { let v = 1.0 - abs(perlin2(p, f, seed + u32(i))) * 2.2; s += a * v * v * sign(v); n += a; a *= 0.55; f = vec2i(f.x * 2, f.y * 2); }
  return s / n;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / vec2f(2048.0, 1024.0);
  // long sweeping bends along the flow (x axis)
  let w1 = vec2f(fbm2p(uv, vec2i(2, 2), 3, 700u), fbm2p(uv, vec2i(3, 2), 3, 710u));
  let w2 = vec2f(fbm2p(uv, vec2i(8, 6), 3, 720u), fbm2p(uv, vec2i(8, 6), 3, 730u));
  let q = uv + vec2f(w1.x * 0.06, w1.y * 0.12) + w2 * vec2f(0.012, 0.02);
  let mask = saturate(0.5 + fbm2p(uv + w1 * 0.1, vec2i(3, 3), 4, 740u) * 2.0);
  let body = saturate(0.5 + fbm2p(q, vec2i(5, 10), 5, 750u) * 2.0);
  let f1 = fib(q, vec2i(8, 32), 4, 760u);
  let f2 = saturate(0.5 + fbm2p(q + w2 * 0.03, vec2i(14, 64), 4, 770u) * 2.2);
  let f3 = saturate(0.5 + fbm2p(q + w2 * 0.04, vec2i(32, 128), 3, 780u) * 2.2);
  let streak = saturate((f1 * 0.3 + f2 * 0.5 + f3 * 0.3 - 0.3) * 1.6) * smoothstep(0.35, 0.8, body);
  let veil = smoothstep(0.35, 0.9, body) * (0.6 + 0.4 * f2);
  // mackerel sky
  let cq = uv + w1 * 0.05 + w2 * 0.03;
  let cells = domes2(cq, vec2i(128, 80), 790u);
  let rip = saturate(0.5 + fbm2p(cq, vec2i(48, 16), 3, 795u) * 2.5);
  let cm = smoothstep(0.6, 0.85, saturate(0.5 + fbm2p(uv, vec2i(4, 3), 3, 800u) * 2.2));
  let cc = saturate((cells - 0.5) * 2.0) * rip * cm;
  textureStore(outT, vec2u(id.x, id.y + 1024u), vec4f(streak, veil, cc, mask));
}`;

export async function createGalaxy(kit) {
  const [k, kc] = await Promise.all([kit.kernel('galaxy', K_GALAXY, ['w:rgba16float'], { globals: false }), kit.kernel('cirrus', K_CIRRUS, ['w:rgba16float'], { globals: false })]);
  if (!k) return null;
  const t = kit.tex('galaxy', 2048, 2048);
  const enc = kit.device.createCommandEncoder(); const pass = enc.beginComputePass();
  k.run(pass, k.bind(t.view), 256, 96);
  if (kc) kc.run(pass, kc.bind(t.view), 256, 128);
  pass.end();
  kit.device.queue.submit([enc.finish()]);
  kit.r.setGlobalResource('gTex1', t.view);
  return t;
}

// Shared sampling of cloud buffers (library).
export const CLOUDLIB_WGSL = /* wgsl */`
// premultiplied rgb + transmittance
fn rxCloudPano(d: vec3f) -> vec4f {
  if (textureDimensions(rxTexB).x <= 1u) { return vec4f(0, 0, 0, 1); }
  let uv = rxDirToPano(d);
  return textureSampleLevel(rxTexB, linearRepeat, vec2f(uv.x, clamp(uv.y, 0.002, 0.998)), 0.0);
}
fn rxCloudShadow(p: vec3f) -> f32 {
  let k = rxP(RX_CLOUD3).x;
  if (k <= 0.001 || textureDimensions(rxTexC).x <= 1u) { return 1.0; }
  let M = rxP(RX_CSM); let Ld = world.lightDir.xyz;
  let L = normalize(vec3f(Ld.x, max(Ld.y, 0.12), Ld.z));
  let xz = p.xz + L.xz * ((M.w - p.y) / L.y);
  let uv = (xz - M.xy) * M.z + 0.5;
  let e = max(abs(uv.x - 0.5), abs(uv.y - 0.5));
  let T = textureSampleLevel(rxTexC, linearClamp, uv, 0.0).r;
  let C0 = rxP(RX_CLOUD0);
  let above = smoothstep(C0.x, C0.x + C0.y, p.y);
  return mix(1.0, mix(T, 1.0 - rxP(RX_CLOUD0).z * 0.6, smoothstep(0.4, 0.5, e)), k * (1.0 - above));
}
`;

export const SKY_WGSL = /* wgsl */`
const SKY_RAYLEIGH = vec3f(0.0464, 0.1085, 0.265);
const CLOUD_H: f32 = 1500.0;
fn skyPhaseR(c: f32) -> f32 { return 0.0596831 * (1.0 + c * c); }
fn skyPhaseM(c: f32, g: f32) -> f32 { return rxHG(c, g); }
fn skyOvercast() -> f32 { return world.fogParams2.w; }
fn skyAirmass(y: f32) -> f32 { return 1.0 / (max(y, 0.0) + 0.025 + 0.06 * exp(-max(y, 0.0) * 12.0)); }
fn skyScatter(d: vec3f, L: vec3f, E: f32) -> vec3f { return atSkyLUT(d) * (E / 16.0); }
fn skyClear(d: vec3f) -> vec3f { return atSkyLUT(d); }
fn cloudDensity(p: vec2f, oct: i32) -> f32 { return 1.0 - rxCloudShadow(vec3f(p.x, 0.0, p.y)); }
fn skyClouds(d: vec3f, ro: vec3f, oct: i32) -> vec4f { let c = rxCloudPano(d); return vec4f(c.rgb, 1.0 - c.a); }

fn rxCirrusTex(uv: vec2f) -> vec4f {
  let v = clamp(fract(uv.y), 0.0005, 0.9995);
  return textureSampleLevel(gTex1, linearRepeat, vec2f(uv.x, 0.5 + v * 0.5), 0.0);
}
fn rxCirrus(d: vec3f) -> vec4f {
  let amt = rxP(RX_CLOUD2).y;
  if (amt <= 0.01 || d.y <= 0.005) { return vec4f(0.0); }
  let C = rxP(RX_CIRRUS);
  // curved shell so the layer converges toward the horizon
  let R = 900000.0; let hgt = C.w;
  let b = R * d.y; let t = -b + sqrt(b * b + 2.0 * R * hgt + hgt * hgt);
  let w = view.camPos.xz + d.xz * t + rxP(RX_CLOUD1).xy * 1.6;
  let p = rot2(1.25) * w / vec2f(70000.0, 35000.0);
  let s = rxCirrusTex(p + vec2f(0.13, 0.41));
  let s2 = rxCirrusTex(rot2(0.35) * p * vec2f(1.7, 2.3) + 0.37);
  let far = smoothstep(25000.0, 90000.0, t);
  let cover = smoothstep(0.8 - amt * 0.6, 1.1 - amt * 0.5, s.a);
  let fib = mix(s.r * 0.75 + s2.r * 0.4, s.g * 0.6, far);
  var c = (fib * 0.8 + s.g * 0.4) * cover;
  c += s2.b * 0.35 * (1.0 - far) * smoothstep(0.3, 0.7, amt) * (1.0 - cover * 0.6);
  c = saturate1(c * min(amt * 1.8, 1.2)) * smoothstep(0.01, 0.12, d.y);
  let mu = dot(d, rxP(RX_CLOUD_DIR).xyz);
  let col = C.rgb * (0.5 + min(rxHG(mu, 0.65), 1.2) * 1.6) + rxP(RX_CLOUD_AMB).rgb * 0.5;
  let al = c * 0.42;
  return vec4f(col * al, al);
}

fn rxRainbow(d: vec3f) -> vec3f {
  let k = rxP(RX_WET).w;
  if (k <= 0.01) { return vec3f(0.0); }
  let ang = degrees(acos(clamp(dot(d, -world.sunDir.xyz), -1.0, 1.0)));
  let x = (ang - 40.4) / 2.2; let x2 = (53.5 - ang) / 3.4;
  var c = vec3f(0.0);
  for (var i = 0; i < 2; i++) {
    let u = select(x, x2, i == 1);
    if (u > -0.5 && u < 1.5) {
      let s = vec3f(exp(-(u - 0.85) * (u - 0.85) * 14.0), exp(-(u - 0.5) * (u - 0.5) * 14.0), exp(-(u - 0.15) * (u - 0.15) * 14.0));
      c += s * select(1.0, 0.3, i == 1);
    }
  }
  let inner = smoothstep(41.0, 30.0, ang) * 0.08 * smoothstep(10.0, 38.0, ang);
  return (c + inner) * k * world.lightColor.rgb * 0.035;
}

fn skyRadiance(d: vec3f) -> vec3f {
  var c = atSkyLUT(d);
  let ci = rxCirrus(d); c = c * (1.0 - ci.a) + ci.rgb;
  let cl = rxCloudPano(d);
  c = c * cl.a + cl.rgb;
  c = rxSkyFog(c, d);
  if (d.y < 0.0 && rxP(RX_CLOUD2).x < 0.5) { c = mix(c, world.groundColor.rgb + world.skyHorizon.rgb * 0.08, smoothstep(0.0, 0.2, -d.y)); }
  return c;
}

// world -> galactic frame
fn rxCelestial(d: vec3f) -> vec3f {
  let N = rxP(RX_NIGHT); let N2 = rxP(RX_NIGHT2);
  let pole = normalize(vec3f(0.0, 0.84, -0.54));
  let ca = cos(N.z); let sa = sin(N.z);
  return d * ca + cross(pole, d) * sa + pole * dot(pole, d) * (1.0 - ca) + N2.x * 0.0;
}
fn rxGalactic(r: vec3f) -> vec3f {
  // galactic pole and centre chosen so the bright core rides over the castle at night
  // band arcs from the northern horizon (behind the castle) over the zenith
  let gp = normalize(vec3f(0.93, 0.12, 0.34));
  let gc0 = vec3f(-0.2, 0.62, -0.75);
  let gc = normalize(gc0 - gp * dot(gc0, gp));
  let gt = cross(gp, gc);
  return vec3f(dot(r, gc), dot(r, gp), dot(r, gt));
}
fn rxGalaxy(g: vec3f) -> vec4f {
  let lat = asin(clamp(g.y, -1.0, 1.0));
  if (abs(lat) > 0.87) { return vec4f(0.0); }
  let lon = atan2(g.z, g.x);
  return textureSampleLevel(gTex1, linearRepeat, vec2f(lon / TAU + 0.5, clamp(0.5 - lat / 1.745, 0.001, 0.999) * 0.375), 0.0);
}
fn rxStarColor(t: f32) -> vec3f {
  // blackbody-ish ramp: cool red -> white -> blue
  let a = mix(vec3f(1.0, 0.62, 0.38), vec3f(1.0, 0.86, 0.7), smoothstep(0.0, 0.35, t));
  let b = mix(a, vec3f(0.95, 0.97, 1.0), smoothstep(0.3, 0.6, t));
  return mix(b, vec3f(0.68, 0.8, 1.0), smoothstep(0.65, 1.0, t));
}
// Offset between two directions measured in pixels, so points stay round across a wide frame.
fn rxPixOff(d: vec3f, s: vec3f, px: f32) -> vec2f {
  let z0 = dot(d, view.camFwd.xyz); let z1 = dot(s, view.camFwd.xyz);
  if (z0 > 0.2 && z1 > 0.2) {
    let a = vec2f(dot(d, view.camRight.xyz), dot(d, view.camUp.xyz)) / z0;
    let b = vec2f(dot(s, view.camRight.xyz), dot(s, view.camUp.xyz)) / z1;
    return (a - b) / px;
  }
  let t1 = normalize(cross(d, select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(d.y) > 0.9))); let t2 = cross(d, t1);
  return vec2f(dot(s - d, t1), dot(s - d, t2)) / px;
}
fn rxCelestialInv(r: vec3f) -> vec3f {
  let N = rxP(RX_NIGHT);
  let pole = normalize(vec3f(0.0, 0.84, -0.54));
  let ca = cos(-N.z); let sa = sin(-N.z);
  return r * ca + cross(pole, r) * sa + pole * dot(pole, r) * (1.0 - ca);
}
// One layer of stars on a cube-sphere grid. Flux follows a power law: many faint, very few bright.
fn rxStars(d: vec3f, r: vec3f, cells: f32, prob: f32, fmin: f32, fmax: f32, px: f32, seed: f32, tw: f32) -> vec3f {
  let a = abs(r);
  var uv: vec2f; var face: f32; var ax = 0;
  if (a.x >= a.y && a.x >= a.z) { uv = r.yz / a.x; face = select(0.0, 1.0, r.x < 0.0); }
  else if (a.y >= a.z) { uv = r.xz / a.y; face = select(2.0, 3.0, r.y < 0.0); ax = 1; }
  else { uv = r.xy / a.z; face = select(4.0, 5.0, r.z < 0.0); ax = 2; }
  let g = (uv * 0.5 + 0.5) * cells; let cell = floor(g);
  let h = hash33(vec3f(cell, face * 17.0 + seed));
  // even out density toward the face corners
  let k = 1.0 + dot(uv, uv);
  if (h.x > prob / (k * sqrt(k)) * 1.6) { return vec3f(0.0); }
  let h2 = hash33(vec3f(cell + 71.3, face * 5.0 + seed + 9.0));
  let cellPx = (2.0 / cells) / k / px;
  let sig = 0.62;
  let margin = min(0.45, max(0.12, 3.0 / cellPx));
  let su = (cell + margin + (1.0 - 2.0 * margin) * h2.xy) / cells * 2.0 - 1.0;
  var sd: vec3f;
  if (ax == 0) { sd = vec3f(sign(r.x), su); } else if (ax == 1) { sd = vec3f(su.x, sign(r.y), su.y); } else { sd = vec3f(su, sign(r.z)); }
  let o = rxPixOff(d, rxCelestialInv(normalize(sd)), px);
  let d2 = dot(o, o);
  if (d2 > 400.0) { return vec3f(0.0); }
  // N(>F) ~ F^-1.25
  let flux = min(fmin * pow(max(1.0 - h.y, 1e-4), -0.8), fmax);
  let twinkle = 1.0 + tw * sin(world.time.x * (3.0 + h2.z * 7.0) + h.z * 90.0) * sin(world.time.x * 1.7 + h.y * 50.0);
  let bright = saturate1(log2(flux / fmin) / 6.0);
  let sg = sig * (1.0 + 0.35 * bright);
  var s = exp(-d2 / (2.0 * sg * sg)) * flux;
  if (fmax > 4.0 && flux > 1.2) {
    let lim = cellPx * margin;
    s += exp(-sqrt(d2) / 2.2) * flux * 0.025 * (1.0 - smoothstep(lim * 0.5, lim, sqrt(d2)));
  }
  // faint stars lose their colour to the eye
  let col = mix(vec3f(0.92, 0.95, 1.0), rxStarColor(h.z), 0.35 + 0.65 * bright);
  return col * s * twinkle;
}
fn rxStarField(d: vec3f, px: f32, full: bool) -> vec3f {
  let N = rxP(RX_NIGHT);
  let r = rxCelestial(d);
  let gal = rxGalaxy(rxGalactic(r));
  var c = gal.rgb * N.y;
  let tw = rxP(RX_NIGHT2).y * (1.0 - saturate1(d.y) * 0.7);
  // keep total star energy roughly independent of resolution
  let e = clamp(0.0011 / px, 0.6, 1.6);
  var s = rxStars(d, r, 36.0, 0.14, 0.16, 8.0, px, 1.0, tw);
  s += rxStars(d, r, 110.0, 0.09 + gal.a * 0.22, 0.045, 1.0, px, 2.0, tw * 0.6);
  if (full) { s += rxStars(d, r, 260.0, 0.035 + gal.a * 0.5, 0.02, 0.25, px, 3.0, 0.0); }
  return c + s * N.x * e;
}
fn starField(d: vec3f) -> vec3f { return rxStarField(d, 0.001, true); }

fn rxMeteors(d: vec3f, px: f32) -> vec3f {
  let n = u32(rxP(RX_METEOR_N).x);
  var c = vec3f(0.0);
  for (var i = 0u; i < n; i++) {
    let A = rxP(RX_METEOR_BASE + i * 2u); let B = rxP(RX_METEOR_BASE + i * 2u + 1u);
    // A.xyz head dir, A.w brightness; B.xyz tail dir, B.w hue
    let head = A.xyz; let tail = B.xyz;
    if (dot(d, head) < 0.8) { continue; }
    let seg = tail - head; let L2 = max(dot(seg, seg), 1e-8);
    let t = clamp(dot(d - head, seg) / L2, 0.0, 1.0);
    let q = normalize(head + seg * t);
    let dist = length(d - q);
    if (dist > 0.03) { continue; }
    // needle-thin trail that narrows and dissolves toward the tail
    let w0 = max(0.00075, px * 0.6);
    let wdt = w0 * mix(1.0, 0.45, sqrt(t));
    let core = exp(-dist * dist / (wdt * wdt)) * mix(1.0, 0.6, t);
    let glow = exp(-dist / (w0 * 3.5)) * 0.025 * (1.0 - t);
    let fall = exp(-t * 3.2) * (1.0 - t) * smoothstep(0.0, 0.04, t + 0.015);
    let hd = length(d - head);
    let bead = exp(-hd * hd / (w0 * w0 * 1.6)) * 0.8;
    let col = mix(vec3f(1.0, 0.97, 0.9), mix(vec3f(0.65, 1.0, 0.85), vec3f(1.0, 0.78, 0.55), B.w), saturate1(t * 2.5));
    c += col * ((core + glow) * fall + bead) * A.w;
  }
  return c;
}

fn rxMoon(d: vec3f, bg: vec3f) -> vec3f {
  let M = rxP(RX_MOON); let M2 = rxP(RX_MOON2);
  let md = M.xyz; let c = dot(d, md);
  if (c < 0.7) { return bg; }
  var col = bg;
  let halo = rxP(RX_NIGHT).w;
  let ang = acos(clamp(c, -1.0, 1.0));
  let hc = vec3f(0.62, 0.74, 1.0);
  col += hc * halo * (exp(-ang * 40.0) * 0.25 + exp(-ang * 9.0) * 0.05 + exp(-ang * 3.0) * 0.012);
  // 22 degree ice halo
  let ring = exp(-((ang - 0.384) * (ang - 0.384)) / 0.0006) * rxP(RX_MOON2).w;
  col += mix(vec3f(1.0, 0.8, 0.7), vec3f(0.7, 0.8, 1.0), smoothstep(0.37, 0.41, ang)) * ring * halo * 0.012;
  if (ang < M.w * 1.1) {
    let tx = normalize(cross(vec3f(0, 1, 0), md) + vec3f(1e-5, 0, 0)); let ty = cross(md, tx);
    let q = vec2f(dot(d, tx), dot(d, ty)) / M.w; let r2 = dot(q, q);
    if (r2 < 1.0) {
      let nrm = vec3f(q, sqrt(1.0 - r2));
      let ph = M2.x;
      let ld = normalize(vec3f(sin(ph), 0.15 * sin(ph), -cos(ph)));
      let ndl = dot(nrm, ld);
      let sp = vec3f(q * 1.3, nrm.z);
      let m1 = tnoise3(sp * 0.35 + 0.2).r; let m2 = tnoise3(sp * 0.9 + 0.6);
      let maria = smoothstep(0.42, 0.6, m1 + (m2.g - 0.5) * 0.3);
      let crat = smoothstep(0.75, 0.95, m2.b) * 0.15 + (tnoise3(sp * 2.5).a - 0.5) * 0.2;
      let alb = mix(1.0, 0.58, maria) + crat;
      // Lommel-Seeliger-ish flat lunar shading
      let lit = saturate1(ndl * 1.6 + 0.05) * (0.75 + 0.25 * saturate1(ndl * 4.0));
      let edge = smoothstep(1.0, 0.94, r2);
      let surf = vec3f(1.0, 0.97, 0.92) * alb * lit * M2.y + vec3f(0.5, 0.6, 0.8) * alb * M2.z;
      col = mix(col, bg + surf, edge);
    }
  }
  return col;
}

fn skyBackground(d: vec3f, fragCoord: vec2f) -> vec3f {
  var c = atSkyLUT(d);
  let mainV = view.info.x == 0u;
  let px = 2.0 * view.camFwd.w * view.viewport.w;
  let N = rxP(RX_NIGHT);
  let ext = smoothstep(-0.02, 0.3, d.y);
  let M = rxP(RX_MOON);
  if (N.x > 0.001 && d.y > -0.02) {
    let moonMask = step(dot(d, M.xyz), cos(M.w));
    c += (rxStarField(d, px, mainV) + rxMeteors(d, px)) * ext * moonMask;
  }
  // sun disk with limb darkening
  let SD = rxP(RX_SUN_DISK);
  let sd = dot(d, world.sunDir.xyz);
  if (sd > 0.99 && SD.x > 0.0) {
    let ang = length(cross(d, world.sunDir.xyz)) / SD.w;
    let disk = 1.0 - smoothstep(1.0 - px / SD.w, 1.0 + px / SD.w, ang);
    let limb = 0.45 + 0.55 * sqrt(saturate1(1.0 - ang * ang));
    c += SD.rgb * disk * limb * smoothstep(-0.01, 0.005, d.y) * select(0.1, 1.0, mainV);
    c += SD.rgb * 0.004 * exp(-ang * 0.6);
  }
  c = rxMoon(d, c);
  let ci = rxCirrus(d); c = c * (1.0 - ci.a) + ci.rgb;
  var cl: vec4f;
  if (textureDimensions(rxViewA).x > 1u) {
    // custom callers may bend the direction; fall back to the panorama if it disagrees with the pixel ray
    let uv = fragCoord * view.viewport.zw;
    if (dot(viewRay(uv), d) > 0.9995) { cl = textureSampleLevel(rxViewA, linearClamp, uv, 0.0); } else { cl = rxCloudPano(d); }
  } else { cl = rxCloudPano(d); }
  c = c * cl.a + cl.rgb;
  c += rxRainbow(d) * smoothstep(-0.02, 0.1, d.y);
  if (d.y < 0.0 && rxP(RX_CLOUD2).x < 0.5 && mainV) { c = mix(c, world.fogColor.rgb * 0.7, smoothstep(0.0, 0.25, -d.y)); }
  return rxSkyFogView(c, d, fragCoord) * rxP(RX_MISC).y;
}
`;
