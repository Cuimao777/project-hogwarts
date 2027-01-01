// Baked timber texture and the shared surface shader for boats and their fittings.
import { NOISE_WGSL } from '../../engine/shaders/common.js';
import { TILE_NOISE } from './textures.js';
import { cbgl, cpipe, stex } from './util.js';
import { LAYOUT, THWARTS, SEAT_Y } from './boatModel.js';
import { HULL_WGSL } from './hull.js';

const GEN = NOISE_WGSL + TILE_NOISE + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d_array<rgba8unorm, write>;
const S = 1024.0;
fn afbm(uv: vec2f, per: vec2f, oct: i32, s: f32) -> f32 {
  var a = 0.5; var r = 0.0; var p = per; var n = 0.0;
  for (var i = 0; i < oct; i++) { r += a * tgn(uv * p, p, s + f32(i) * 7.0); n += a; a *= 0.5; p *= 2.0; }
  return r / n;
}
// returns (grain, fibre, checks, figure)
fn wood(uv: vec2f) -> vec4f {
  let warp = afbm(uv, vec2f(2.0, 4.0), 4, 11.0);
  let warp2 = afbm(uv, vec2f(4.0, 16.0), 3, 21.0);
  let fig = afbm(uv, vec2f(2.0, 8.0), 4, 31.0);
  // growth rings: long cathedral-ish bands
  let ph = uv.y * 36.0 + warp * 9.0 + warp2 * 1.6 + fig * 4.0;
  let f = fract(ph);
  let ringv = smoothstep(0.0, 0.75, f) * (1.0 - smoothstep(0.8, 1.0, f));
  let ph2 = fract(uv.y * 90.0 + warp * 20.0 + warp2 * 3.0);
  let fine = smoothstep(0.2, 0.9, ph2);
  let fib = afbm(uv + vec2f(0.0, warp * 0.02), vec2f(8.0, 256.0), 2, 41.0);
  let fib2 = afbm(uv, vec2f(24.0, 384.0), 1, 51.0);
  // seasoning checks
  let ck = afbm(uv + vec2f(0.0, warp2 * 0.01), vec2f(3.0, 48.0), 2, 61.0);
  let cmask = smoothstep(0.05, 0.3, afbm(uv, vec2f(4.0, 6.0), 2, 71.0));
  let check = (1.0 - smoothstep(0.0, 0.035, abs(ck))) * cmask;
  let g = saturate1(0.5 + (ringv - 0.5) * 0.55 + (fine - 0.5) * 0.2 + fib * 0.5 + fig * 0.5);
  return vec4f(g, saturate1(0.5 + fib * 0.9 + fib2 * 0.6), check, saturate1(0.5 + fig * 1.3));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / S;
  let w = wood(uv);
  var o = w;
  if (id.z == 1u) {
    let e = 1.5 / S;
    let a = wood(uv + vec2f(e, 0.0)); let c = wood(uv + vec2f(0.0, e));
    let h0 = w.x * 0.6 + w.y * 0.6 - w.z; let h1 = a.x * 0.6 + a.y * 0.6 - a.z; let h2 = c.x * 0.6 + c.y * 0.6 - c.z;
    let blot = tfbm(uv, 6.0, 6, 81.0) * 1.2 + 0.5 + afbm(uv, vec2f(4.0, 32.0), 3, 91.0) * 0.5;
    let rv = tfbm(uv, 12.0, 4, 97.0) * 1.2 + 0.5;
    o = vec4f(saturate1(0.5 + (h1 - h0) * 3.0), saturate1(0.5 + (h2 - h0) * 3.0), saturate1(blot), saturate1(rv));
  }
  textureStore(outT, id.xy, id.z, o);
}`;

const f3 = (v) => `vec3f(${v.map((x) => x.toFixed(3)).join(', ')})`;

// instParams: x lantern level (with flicker), y livery index, z seed, w harbour shelter
const COMMON = /* wgsl */`
fn wbLivery(i: f32) -> vec3f {
  let k = i32(i + 0.5) % 6;
  switch k {
    case 0: { return vec3f(0.030, 0.075, 0.060); }  // bottle green
    case 1: { return vec3f(0.150, 0.030, 0.022); }  // oxblood
    case 2: { return vec3f(0.030, 0.050, 0.105); }  // prussian blue
    case 3: { return vec3f(0.200, 0.120, 0.035); }  // ochre
    case 4: { return vec3f(0.035, 0.035, 0.038); }  // tar black
    default: { return vec3f(0.300, 0.270, 0.200); } // old cream
  }
}
const WB_LAMP = ${f3(LAYOUT.lamp)};
const WB_WARM = vec3f(1.0, 0.56, 0.22);
`;

export const LAMP_SIZE = 0.5071; // distinctive source size that marks our lanterns in the light list

const CODE = COMMON + HULL_WGSL + /* wgsl */`
@group(3) @binding(0) var wbTex: texture_2d_array<f32>;
@group(3) @binding(1) var wbSmp: sampler;

// ---- the boat's own lantern is shadowed by its hull ----
var<private> wbLampAt: vec3f;
var<private> wbLampVis: f32 = 1.0;
fn wbLightAtt(l: Light, p: vec3f) -> f32 {
  var a = lightAttenuation(l, p);
  if (wbLampVis < 0.999 && a > 0.0 && abs(l.color.w - ${LAMP_SIZE}) < 0.0005) {
    let d = l.posRadius.xyz - wbLampAt;
    if (dot(d, d) < 0.2) { a *= wbLampVis; }
  }
  return a;
}
fn wbBreadth(t: f32, h: f32) -> f32 {
  let v = smoothstep(0.55, 0.95, t); let aft = 1.0 - smoothstep(0.0, 0.3, t);
  let p = 2.6 - 1.3 * v - 0.5 * aft; let q = 0.62 + 0.5 * v + 0.25 * aft;
  return lkHullB(t) * pow(max(0.0, 1.0 - pow(max(1.0 - h, 1e-4), p)), q) * (0.94 + 0.06 * h + 0.05 * v * h * h);
}
// Clearance (m) of the segment from a hull point to the lantern past the planking.
fn wbHullClear(o: vec3f, inside: bool) -> f32 {
  let d = WB_LAMP - o;
  let len = length(d);
  // only the stretch below the stem head matters
  let uEnd = min(1.0, (0.9 - o.y) / max(d.y, 1e-3));
  var c = 1.0;
  for (var i = 1; i <= 14; i++) {
    let f = f32(i) / 14.0;
    let u = uEnd * (0.03 + 0.97 * f * f * 0.5 + 0.97 * f * 0.5);
    let q = o + d * u;
    var t = clamp(q.z / 4.6 + 0.5, 0.0, 1.0);
    let k0 = lkHullK(t); let s0 = lkHullS(t);
    let h0 = clamp((q.y - k0) / (s0 - k0), 0.0, 1.0);
    t = (q.z - (0.16 * smoothstep(0.75, 1.0, t) - 0.16 * (1.0 - smoothstep(0.0, 0.25, t))) * h0) / 4.6 + 0.5;
    let tc = clamp(t, 0.0, 1.0);
    let k = lkHullK(tc); let s = lkHullS(tc);
    let h = clamp((q.y - k) / (s - k), 0.0, 1.0);
    let side = abs(q.x) - wbBreadth(tc, h);              // > 0 outboard of the planking
    let ends = max(-t, t - 1.0) * 4.6;                    // > 0 beyond stem or transom
    let out2 = max(side, ends);
    var cl: f32;
    if (inside) { cl = max(q.y - s, -out2); }             // must stay inboard until above the sheer
    else { cl = max(max(out2 - 0.03, q.y - s - 0.03), k - q.y); } // must stay out of the hull and its gunwale
    c = min(c, cl / select(0.015 + u * len * 0.03, 0.04 + u * len * 0.06, inside));
  }
  return c;
}
fn wbLampShadow(o: vec3f, code: i32) -> f32 {
  let kind = code & 31; let outside = (code & 32) != 0; let strake = (code & 64) != 0;
  if (o.y > 0.86) { return 1.0; }
  if (kind == 11 || (kind == 1 && !strake) || (kind == 9 && outside)) { return 0.8; } // oars
  let t = clamp(o.z / 4.6 + 0.5, 0.0, 1.0);
  let s = lkHullS(t); let k = lkHullK(t);
  let sd = select(-1.0, 1.0, o.x >= 0.0);
  let bw = wbBreadth(t, clamp((o.y - k) / (s - k), 0.0, 1.0));
  let onRail = !outside && o.y > s - 0.02;
  if (onRail) { return 1.0; }
  if (outside) {
    let c = wbHullClear(o + vec3f(sd * 0.02, -0.01, 0.0), false);
    // the lantern's solid base shades what lies steeply below it
    let dl = normalize(o - WB_LAMP);
    let base = mix(1.0, 0.45, smoothstep(0.55, 0.85, -dl.y));
    // a little light bounced up off the water
    return mix(0.05, base, smoothstep(-0.5, 0.7, c));
  }
  var q = o + vec3f(0.0, 0.03, 0.0);
  q.x = sd * min(abs(o.x), max(bw - 0.06, 0.0));
  var v = smoothstep(-0.8, 0.8, wbHullClear(q, true));
  // thwarts throw soft shadows on what lies beneath them
  if (o.y < ${(SEAT_Y - 0.04).toFixed(3)} && v > 0.0) {
    let d = WB_LAMP - o;
    let hit = o + d * ((${(SEAT_Y - 0.02).toFixed(3)} - o.y) / d.y);
    var th = array<f32, 3>(${THWARTS.map((z) => z.toFixed(3)).join(', ')});
    var e = 1.0;
    for (var i = 0; i < 3; i++) { e = min(e, abs(hit.z - th[i]) - 0.12); }
    e = min(e, hit.z + 1.52);
    v *= smoothstep(-0.12, 0.12, e);
  }
  // warm bounce fills the inside of the hull
  return mix(0.38, 1.0, v);
}
`;

/** Copy of the active shadeSurface whose punctual lights pass through wbLightAtt. */
function maskedShade(chunk) {
  const plain = 'fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return defaultShade(si, s); }';
  const src = String(chunk || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  const m = /fn\s+shadeSurface\s*\(/.exec(src);
  if (!m) return plain;
  let i = src.indexOf('{', m.index), depth = 0, j = i;
  if (i < 0) return plain;
  for (; j < src.length; j++) { if (src[j] === '{') depth++; else if (src[j] === '}' && --depth === 0) break; }
  const body = src.slice(m.index, j + 1);
  if (!/\blightAttenuation\s*\(/.test(body)) return plain;
  return body.replace(/fn\s+shadeSurface/, 'fn wbShadeSurface').replace(/\blightAttenuation\s*\(/g, 'wbLightAtt(') + /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  gMeshCustom = false;
  if (si.instParams.x > 0.0 && si.dist < 160.0) {
    wbLampAt = si.worldPos + (si.color.xyz * 8.0 - vec3f(2.0, 2.0, 2.0));
    wbLampVis = wbLampShadow(si.localPos, i32(si.user.x + 0.5));
  }
  return vec4f(applyFog(wbShadeSurface(si, s), si.worldPos), 1.0);
}`;
}

const SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let code = i32(si.user.x + 0.5);
  let kind = code & 31; let outside = (code & 32) != 0; let strake = (code & 64) != 0;
  let seed = si.user.y + si.instParams.z * 0.37;
  let lamp = si.instParams.x;
  let tuv = si.uv * vec2f(0.42, 1.1) + vec2f(seed * 3.17, seed * 1.91);
  let lod = log2(max(si.footprint * 1024.0 * 0.8, 1.0));
  let W = textureSampleLevel(wbTex, wbSmp, tuv, 0, lod);
  let D = textureSampleLevel(wbTex, wbSmp, tuv, 1, lod);
  let M = textureSampleLevel(wbTex, wbSmp, si.uv * vec2f(0.23, 0.5) + seed * 5.3, 1, max(lod - 1.0, 0.0));
  let near = detailFade(si, 0.01);
  let wear = si.extra.z;
  var col = vec3f(0.1); var rough = 0.5; var metal = 0.0; var bump = 0.6; var ao = si.extra.x; var cav = 0.0;
  var emis = vec3f(0.0);
  let grain = W.x; let across = si.extra.y;

  // aged oak / larch
  let oakA = vec3f(0.200, 0.105, 0.045); let oakB = vec3f(0.085, 0.042, 0.020);
  var wood = mix(oakB, oakA, saturate1(grain * 1.1 + (W.w - 0.5) * 0.5));
  wood *= 0.85 + 0.3 * W.y;
  let silver = vec3f(0.16, 0.145, 0.125) * (0.7 + 0.6 * grain);
  let worn = smoothstep(0.55, 0.8, D.z * 0.6 + M.z * 0.5 + wear * 0.35);

  switch kind {
    case 0: { // varnished hull planking, tarred toward the keel
      col = wood * vec3f(0.85, 0.78, 0.72);
      col = mix(col, silver * 0.7, worn * 0.35);
      rough = mix(0.4, 0.62, worn) + (D.w - 0.5) * 0.2;
      let tar = 1.0 - smoothstep(0.03, 0.07, si.localPos.y + (M.z - 0.5) * 0.03);
      col = mix(col, vec3f(0.022, 0.018, 0.016) * (0.8 + 0.5 * grain), tar * 0.9);
      rough = mix(rough, 0.4, tar);
    }
    case 1: { // painted strake, chipped on the edges
      let paint = wbLivery(si.instParams.y) * (0.85 + 0.3 * grain) * (0.9 + 0.2 * M.w);
      let chip = smoothstep(0.62, 0.68, D.z * 0.55 + M.z * 0.45 + wear * 0.22 + (W.y - 0.5) * 0.2);
      col = mix(paint, wood * 1.1, chip);
      rough = mix(0.38, 0.7, chip) + (D.w - 0.5) * 0.15; bump = mix(0.3, 0.7, chip);
    }
    case 2: { // oiled interior
      col = mix(wood * 1.25, silver, worn * 0.3);
      rough = 0.68 + (D.w - 0.5) * 0.2;
    }
    case 3: { // dark hardwood trim, rubbed pale on edges
      col = mix(wood * vec3f(0.62, 0.55, 0.52), oakA * 1.3, worn * wear * 0.8);
      rough = mix(0.48, 0.6, worn) + (D.w - 0.5) * 0.15;
    }
    case 4: { // weathered floorboards
      col = mix(wood * 1.1, silver * 1.1, 0.45 + worn * 0.4);
      col *= 1.0 - W.z * 0.6; cav = W.z;
      rough = 0.75; bump = 1.0;
      col *= mix(0.7, 1.0, smoothstep(0.3, 0.6, M.w));
    }
    case 15: { // thwarts, polished by use
      col = mix(wood * 1.35, silver * 1.2, 0.2 + 0.3 * M.z);
      rough = mix(0.7, 0.55, smoothstep(0.4, 0.7, M.w));
    }
    case 11: { col = mix(vec3f(0.17, 0.10, 0.05), vec3f(0.27, 0.17, 0.085), grain); rough = 0.55; bump = 0.4; }
    case 5: { // wrought iron
      let rust = smoothstep(0.5, 0.75, M.z + (D.w - 0.5) * 0.5);
      col = mix(vec3f(0.07, 0.068, 0.066), vec3f(0.12, 0.05, 0.02), rust * 0.7);
      metal = mix(0.8, 0.1, rust); rough = mix(0.45, 0.85, rust); bump = 0.8;
    }
    case 6, 12: { // brass / gilt
      let tarn = smoothstep(0.35, 0.7, M.z + (D.w - 0.5) * 0.4);
      col = mix(vec3f(0.75, 0.52, 0.22), vec3f(0.22, 0.16, 0.07), tarn * 0.75);
      metal = 1.0; rough = mix(0.28, 0.55, tarn); bump = 0.2;
      if (kind == 12) { col = mix(col, wood * 0.8, smoothstep(0.6, 0.7, D.z)); }
    }
    case 7: { // hemp rope
      let tw = 0.5 + 0.5 * sin((si.uv.x * 28.0 + si.uv.y * 40.0) * 6.2831);
      col = vec3f(0.24, 0.18, 0.11) * (0.55 + 0.6 * mix(0.5, tw, near)) * (0.8 + 0.4 * W.y);
      rough = 0.9; bump = 0.5;
    }
    case 8: { // tartan blanket
      let q = si.localPos.xz * 9.0;
      let a = step(0.5, fract(q.x)) * 0.5 + step(0.5, fract(q.y)) * 0.5;
      let l = step(0.92, fract(q.x * 0.5 + 0.2)) + step(0.92, fract(q.y * 0.5 + 0.2));
      let base = wbLivery(si.instParams.y + 1.0) * 1.2 + vec3f(0.03, 0.02, 0.015);
      col = mix(base, base * 0.4, a) + vec3f(0.12, 0.09, 0.04) * min(l, 1.0) * 0.6;
      col *= 0.8 + 0.4 * W.y; rough = 0.95; (*s).sheen = 0.5;
    }
    case 9: { col = vec3f(0.10, 0.05, 0.025) * (0.7 + 0.6 * M.z); rough = 0.5 + (D.w - 0.5) * 0.3; }
    case 10: { // flame
      let core = pow(saturate1(dot(si.normal, si.V)), 1.5);
      col = vec3f(0.02); emis = mix(vec3f(1.0, 0.35, 0.08), vec3f(1.0, 0.72, 0.38), core) * lamp * 9.0; rough = 1.0;
    }
    case 13: { col = vec3f(0.6, 0.5, 0.35); emis = WB_WARM * lamp * 0.5; rough = 0.5; }
    default: {}
  }

  if (strake) {
    // grime in the lap and copper fastenings
    let seam = select(1.0 - smoothstep(0.0, 0.25, across), smoothstep(0.7, 1.0, across), outside);
    col *= 1.0 - seam * (0.25 + 0.3 * M.z); cav = max(cav, seam * 0.6);
    let rv = select(0.9, 0.1, outside);
    let q = vec2f((fract(si.localPos.z / 0.12) - 0.5) * 0.12, (across - rv) * 0.13);
    let d = length(q);
    let nail = (1.0 - smoothstep(0.004, 0.0065, d)) * detailFade(si, 0.012);
    col = mix(col, vec3f(0.45, 0.24, 0.13), nail); metal = max(metal, nail * 0.9); rough = mix(rough, 0.35, nail);
  }
  if (kind <= 4 || kind == 15) { col *= 1.0 - W.z * 0.35 * near; }

  col *= vec3f(si.color.a, si.color.a * 0.985, si.color.a * 0.97);
  var n = si.normal;
  if (bump > 0.0) { n = perturbNormal(si, (D.xy - 0.5) * bump * 0.9); }

  // wet band and weed at the waterline
  if (outside) {
    let hy = si.worldPos.y - world.world.x + select(0.0, 1.0, kind == 11 || (kind == 1 && !strake));
    let wet = 1.0 - smoothstep(0.04, 0.2 + world.wind.z * 0.15, hy + (M.z - 0.5) * 0.12);
    col *= mix(1.0, 0.6, wet * (1.0 - metal)); rough = mix(rough, 0.16, wet * 0.9);
    let weed = (1.0 - smoothstep(-0.06, 0.03, si.localPos.y + (D.z - 0.5) * 0.08)) * select(0.0, 1.0, kind <= 3);
    col = mix(col, vec3f(0.035, 0.045, 0.018), weed * 0.6);
  } else if (kind == 4) {
    let damp = smoothstep(0.6, 0.75, M.w) * 0.6;
    col *= 1.0 - damp * 0.4; rough = mix(rough, 0.4, damp);
  }
  // rain
  let rainW = world.weather2.x * (1.0 - si.instParams.w) * smoothstep(-0.3, 0.6, si.normal.y + 0.4);
  col *= mix(1.0, 0.7, rainW * (1.0 - metal)); rough = mix(rough, min(rough, 0.2), rainW * 0.8);

  // warm spill on the lantern's own ironwork and the crook above it
  if (lamp > 0.0) {
    let dl = si.localPos - WB_LAMP; let d2 = dot(dl, dl);
    if (d2 < 1.0) { emis += WB_WARM * lamp * (col + 0.03) * 0.35 / (1.0 + d2 * 60.0) * select(1.0, 0.0, kind == 10); }
  }

  (*s).albedo = col; (*s).roughness = clamp(rough, 0.08, 1.0); (*s).metallic = metal; (*s).normal = n;
  (*s).ao = ao; (*s).specular = select(0.5, 0.35, !outside); (*s).cavity = cav; (*s).emissive = emis; (*s).height = grain;
  (*s).wetMask = 0.0;
  (*s).snowMask = select(0.8, 0.0, kind == 10 || kind == 13 || (outside && si.localPos.y < 0.3)) * (1.0 - si.instParams.w);
  (*s).interior = si.instParams.w * 0.85;
}`;

const VERT = `fn customVertex(v: ptr<function, VertexData>) {}`;
// The vertex tint moves to alpha; rgb carries the offset to this boat's lantern.
const VERT_B = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let lampW = ((*v).model * vec4f(WB_LAMP, 1.0)).xyz - vec3f(0.0, 0.05, 0.0);
  (*v).color = vec4f((lampW - (*v).worldPos + vec3f(2.0)) / 8.0, (*v).color.r);
}`;

const GLASS_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).snowMask = 0.0; (*s).wetMask = 0.0; }`;
const GLASS_SH = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let lamp = si.instParams.x;
  let uv = si.uv;
  // distance from the view ray to the flame gives a soft core that stays centred from any side
  let soot = tnoise(uv * 0.7 + si.user.y).r;
  let edge = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  let rim = smoothstep(0.0, 0.18, edge);
  let q = (uv - vec2f(0.5, 0.5)) * vec2f(1.6, 2.2);
  let glow = exp(-dot(q, q) * 2.2);
  let fr = pow(1.0 - saturate1(abs(dot(si.normal, si.V))), 4.0);
  let far = smoothstep(15.0, 80.0, si.dist);
  var e = mix(vec3f(1.0, 0.42, 0.12), vec3f(1.0, 0.62, 0.28), glow) * lamp * (0.12 + 1.1 * glow + far * 2.5) * (0.7 + 0.6 * soot) * mix(0.5, 1.0, rim);
  e *= 1.0 - smoothstep(0.7, 1.0, uv.y) * 0.5;
  let env = ambientSpecular(si.worldPos, reflect(-si.V, si.normal), 0.1, si.instParams.w);
  var a = clamp(0.12 + fr * 0.6 + (1.0 - rim) * 0.2 + lamp * 0.15 + far * lamp * 0.4, 0.0, 0.95);
  var col = env * (0.04 + fr * 0.6) + vec3f(0.02, 0.015, 0.01) * a * ambientDiffuse(si.worldPos, si.normal, 0.0) + e;
  if (world.render.y > 0.5) { let fg = fogEval(view.camPos.xyz, si.worldPos); col = col * fg.a + fg.rgb * a; }
  return vec4f(col, a);
}`;

export async function createBoatShaders(ctx, mipper) {
  const { gpu, device, renderer, materials } = ctx;
  const S = 1024, mips = 11;
  const t = stex(gpu, 'boatWood', S, S, 'rgba8unorm', { layers: 2, mips });
  const L = cbgl(device, ['wa:rgba8unorm']);
  const smp = device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', maxAnisotropy: 4 });
  const shaders = Promise.all([
    renderer.createShader({ name: 'water_boat', code: CODE, bindings: [{ type: 'textureArray', resource: t.createView({ dimension: '2d-array' }) }, { type: 'sampler', resource: smp }], vertex: VERT_B, surface: SURF, shade: maskedShade(renderer.chunks.lighting) }),
    renderer.createShader({ name: 'water_boat_glass', code: COMMON, vertex: VERT, surface: GLASS_S, shade: GLASS_SH }),
  ]);
  shaders.catch(() => {});
  const p = await cpipe(gpu, 'boatBake', GEN, L);
  const enc = device.createCommandEncoder(); const pass = enc.beginComputePass();
  pass.setPipeline(p); pass.setBindGroup(0, gpu.bindGroup(L, [t.createView({ dimension: '2d-array', baseMipLevel: 0, mipLevelCount: 1 })]));
  pass.dispatchWorkgroups(S / 8, S / 8, 2);
  mipper.chain(t, 2, mips, S, 'rgba8unorm')(pass);
  pass.end(); device.queue.submit([enc.finish()]);
  const [sh, gl] = await shaders;
  if (sh.hooks?.shade) {
    // follow later replacements of the lighting chunk
    let seen = renderer.chunks.lighting, cur = sh.hooks.shade;
    Object.defineProperty(sh.hooks, 'shade', { enumerable: true, configurable: true, get() { if (renderer.chunks.lighting !== seen) { seen = renderer.chunks.lighting; cur = maskedShade(seen); } return cur; } });
  }
  materials.register('water_boat', { shader: sh, color: [0.15, 0.08, 0.04], roughness: 0.5, wet: 0, snow: 1, moss: 0 });
  materials.register('water_boat_glass', { shader: gl, color: [0.1, 0.08, 0.05], renderClass: 'transparent', opacity: 0.3, castShadow: false });
  return { sh, gl };
}
