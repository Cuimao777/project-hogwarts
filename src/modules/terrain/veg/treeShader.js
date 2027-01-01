import { LAND_COMMON } from '../shared.wgsl.js';
import { lin, C, f } from '../util.js';
import { CANOPY_LIGHT } from '../light.js';
import { LEAF, BARE } from './leafTex.js';

export const SPECIES_STRIDE = 36;
/** LOD classes: bounds [x,y,z,r] and switch distances. Shared with the shader for cross-fading. */
export const LOD_CLASSES = [
  { name: 'shrub', test: (S) => S.shrub, b: [0, 2, 0, 3], d: [25, 60, 110], far: 450, shadow: 70 },
  { name: 'small', test: (S) => S.H < 14, b: [0, 6, 0, 7], d: [40, 100, 220], far: 5000, shadow: 300 },
  { name: 'mid', test: (S) => S.H < 25, b: [0, 10, 0, 12], d: [50, 130, 300], far: 7000, shadow: 450 },
  { name: 'big', test: () => true, b: [0, 14, 0, 17], d: [65, 160, 380], far: 8000, shadow: 500 },
];
export const FADE = 0.12; // fraction of the handover distance spent cross-fading
export function packSpecies(list) {
  const o = new Float32Array(list.length * SPECIES_STRIDE);
  list.forEach((s, i) => {
    const hasF = s.fruit && !s.blossomOnly ? 1 : 0;
    o.set([...lin(s.col[0]), s.stiff ?? 1, ...lin(s.col[1]), s.H, ...lin(s.col[2]), s.dark || 0, ...lin(s.col[3]), s.moss ?? (s.dark ? 0.8 : 0.35),
      ...s.pheno, ...lin(s.fruit || '#000000'), hasF, ...lin(s.fruit2 || '#000000'), s.fruit2 ? 1 : 0, s.bark, s.kind === 'broad' ? 0 : 1, s.card, s.blossomOnly ? 1 : 0], i * SPECIES_STRIDE);
    const K = LOD_CLASSES.find((c) => c.test(s));
    o.set([K.b[1], K.b[3], s.hero ? 0 : K.d[2], s.mayBloom ?? 0], i * SPECIES_STRIDE + 32);
  });
  return o;
}

export const TREE_LIB = /* wgsl */`
struct Species { spring: vec4f, summer: vec4f, aut1: vec4f, aut2: vec4f, pheno: vec4f, fruit: vec4f, bloom: vec4f, misc: vec4f, lodc: vec4f };
// spring.w = stiffness, summer.w = height, aut1.w = dark, aut2.w = moss, fruit.w = has fruit, bloom.w = blossom mode, misc.x = bark type, misc.y = conifer, misc.w = blossom only
@group(3) @binding(5) var<storage, read> species: array<Species>;
@group(3) @binding(6) var leafTex: texture_2d_array<f32>;

struct Fol { amount: f32, turn: f32, fresh: f32, fruit: f32, bloom: f32 };
// Groves of may and blackthorn: some broadleaf trees in blossom drifts flower white and blush in spring.
fn mayTree(sp: Species, rnd: f32, org: vec3f) -> f32 {
  if (sp.lodc.w <= 0.0) { return 0.0; }
  // whole groves flower together, with the odd stray between them
  let g = landGrove(org.xz);
  return step(fract(rnd * 17.31), min(sp.lodc.w * 4.0, 0.92) * g + sp.lodc.w * 0.12);
}
// rnd: per tree, cid: per cluster
fn foliage(sp: Species, rnd: f32, cid: f32) -> Fol {
  var o: Fol;
  let p = landGrow(fract(world.season.x + (rnd - 0.5) * 0.06 + (cid - 0.5) * 0.04 + 1.0));
  o.fresh = 1.0 - smoothstep(sp.pheno.x + 0.1, sp.pheno.x + 0.24, p);
  if (sp.pheno.w > 0.5) {
    o.amount = 1.0; o.turn = 0.0; o.fresh = landWin(p, 0.04, 0.1, 0.17, 0.27) * 0.8; o.fruit = 0.0; o.bloom = 0.0;
    return o;
  }
  let grow = smoothstep(sp.pheno.x - 0.03, sp.pheno.x + 0.06, p);
  let fall = 1.0 - smoothstep(sp.pheno.z - 0.04, sp.pheno.z + 0.06, p);
  o.amount = grow * fall;
  // clusters turn at their own pace
  let tp = p + (fract(cid * 3.7) - 0.5) * 0.1;
  o.turn = smoothstep(sp.pheno.y - 0.06, sp.pheno.y + 0.11, tp);
  o.bloom = sp.bloom.w * landWin(p, 0.03, 0.075, 0.16, 0.21);
  o.fruit = sp.fruit.w * landWin(p, 0.36, 0.42, 0.62, 0.7);
  // blossom opens slightly ahead of the leaves
  o.amount = max(o.amount, o.bloom * 0.8);
  return o;
}
fn mayBloom(rnd: f32, cid: f32) -> f32 {
  let p = landGrow(fract(world.season.x + (rnd - 0.5) * 0.04 + (cid - 0.5) * 0.03 + 1.0));
  return landWin(p, 0.04, 0.085, 0.16, 0.21);
}
fn mayCol(rnd: f32) -> vec3f {
  let k = fract(rnd * 5.77);
  return mix(mix(${C('#f0e6dc')}, ${C('#ecc2cc')}, smoothstep(0.35, 0.65, k)), ${C('#e4a6b8')}, smoothstep(0.8, 0.95, k));
}
fn foliageColor(sp: Species, fo: Fol, rnd: f32, cid: f32, lid: f32) -> vec3f {
  var c = mix(sp.summer.rgb, sp.spring.rgb, fo.fresh);
  // young growth runs from lime to bronze
  c *= mix(vec3f(1.0), mix(vec3f(0.92, 1.06, 0.95), vec3f(1.12, 1.0, 0.8), fract(rnd * 2.9 + cid * 0.4)), fo.fresh);
  c = mix(vec3f(luminance(c)), c, mix(0.86, 1.0, fo.fresh));
  c *= mix(vec3f(0.88, 0.97, 1.06), vec3f(1.12, 1.05, 0.9), fract(rnd * 7.13)) * (0.85 + 0.3 * fract(rnd * 13.7)) * (0.92 + 0.16 * fract(cid * 9.1));
  if (fo.turn <= 0.0) { return c; }
  let hue = saturate1(fract(rnd * 3.71) * 0.45 + cid * 0.7 + (lid - 0.5) * 0.5 - 0.08);
  var a = mix(sp.aut1.rgb, sp.aut2.rgb, hue) * (0.75 + 0.5 * fract(cid * 5.17 + rnd));
  // within one crown: gold, russet and umber boughs side by side
  let k = fract(cid * 7.31 + rnd * 3.3);
  let lum = luminance(a);
  a = mix(a, ${C('#b08a3a')} * (lum / 0.27) * (0.8 + 0.4 * lid), smoothstep(0.68, 0.9, k) * 0.6);
  a = mix(a, ${C('#84503a')} * (lum / 0.11) * 0.85 * (0.8 + 0.4 * lid), (1.0 - smoothstep(0.12, 0.36, k)) * 0.45);
  a = mix(a, ${C('#6a5238')} * (0.8 + 0.5 * lid), smoothstep(0.8, 1.0, fract(lid * 3.3 + cid)) * 0.35);
  a = mix(vec3f(luminance(a)), a, 0.66 + 0.16 * fract(rnd * 11.3));
  // pass through yellow-green on the way; sheltered leaves lag behind
  let t = saturate1(fo.turn * 1.6 - lid * 0.45 - fract(cid * 4.3) * 0.5 + 0.15 * fo.turn);
  let midc = mix(c, sp.aut1.rgb * vec3f(0.95, 1.1, 0.75), 0.5);
  return mix(mix(c, midc, saturate1(t * 2.0)), a, saturate1(t * 2.0 - 1.0));
}
// Cross-fade between mesh trees and impostors. Returns 0 (mesh) .. 1 (impostor).
fn lodFade(sp: Species, M: mat4x4f) -> f32 {
  if (sp.lodc.z <= 0.0) { return 0.0; }
  let sx = length(M[0].xyz); let sy = length(M[1].xyz);
  let c = M[3].xyz + vec3f(0.0, sp.lodc.x * sy, 0.0);
  let d = max(distance(c, view.camPos.xyz) - sp.lodc.y * max(sx, sy) * 0.5, 0.0) * land.lod.x * view.camFwd.w / 0.520567;
  let e = sp.lodc.z * land.lod.y;
  return saturate1((d - e * ${f(1 - FADE)}) / (e * ${f(FADE * 0.95)}));
}
fn lodDither(wp: vec3f) -> f32 {
  let c = view.viewProj * vec4f(wp, 1.0);
  let p = floor((c.xy / c.w * vec2f(0.5, -0.5) + 0.5) * view.viewport.xy);
  return ign(p + 5.588238 * f32(view.info.w % 64u));
}
`;

// Shared lighting for foliage. Surfaces set interior = 1 only to skip the engine's weather pass, which they replace.
export const FOLIAGE_LIGHT = '//#ADAPTER\n' + CANOPY_LIGHT + /* wgsl */`
@group(3) @binding(9) var treeShadowTex: texture_2d<f32>;
fn treeFarShadow(p: vec3f, dist: f32) -> f32 {
  if (land.tune2.y < 0.5) { return 1.0; }
  let cnt = i32(world.shadowParams.y);
  var far = 0.0; if (cnt > 0) { far = world.shadowSplits[cnt - 1]; }
  let w = smoothstep(far * 0.7, far * 1.05, dist);
  if (w <= 0.0) { return 1.0; }
  let uv = (p.xz - land.fld0.xy) * land.fld0.z;
  let inside = all(uv > vec2f(0.0)) && all(uv < vec2f(1.0));
  let s = textureSampleLevel(treeShadowTex, linearClamp, select((p.xz - land.fld1.xy) * land.fld1.z, uv, inside), 0.0);
  return mix(1.0, select(s.g, s.r, inside), w * world.lightDir.w);
}
var<private> gLeaf: f32 = 0.0;
var<private> gTrans: f32 = 0.0;
var<private> gShOff: f32 = 0.4;
var<private> gSelf: f32 = 1.0;
fn foliageShade(si: SurfaceInput, s: Surface) -> vec4f {
  let fs = treeFarShadow(si.worldPos, si.dist);
  var c: vec3f;
  if (gLeaf < 0.5) {
    var sb = s; sb.interior = 0.0; c = shadeSurface(si, sb);
    if (fs < 0.999) { c = mix(min(c, s.albedo * ambientDiffuse(si.worldPos, s.normal, 0.0) * s.ao), c, fs); }
  } else { c = canopyLight(si.worldPos, s.normal, si.V, si.fragCoord, s.albedo, s.ao, gTrans, s.specular, gShOff, gSelf * fs); }
  return vec4f(applyFog(c, si.worldPos), 1.0);
}
`;

const bareCases = Object.entries(BARE).map(([a, b]) => `case ${LEAF[a]}: { return ${LEAF[b]}; }`).join(' ');

export const TREE_CODE = LAND_COMMON + TREE_LIB + FOLIAGE_LIGHT + /* wgsl */`
@group(3) @binding(7) var barkA: texture_2d_array<f32>;
@group(3) @binding(8) var barkB: texture_2d_array<f32>;

fn leafLod(worldPos: vec3f, cardSize: f32) -> f32 {
  let d = distance(worldPos, view.camPos.xyz);
  var px = d * 2.0 * view.camFwd.w * view.viewport.w;
  if (view.info.x == 3u) {
    // shadow maps take a coarser mip: far cheaper when video memory is oversubscribed, and indistinguishable in the penumbra
    px = 2.0 / (abs(view.proj[0][0]) * view.viewport.x);
    return max(log2(px * 512.0 / cardSize) - 0.4, 0.0) + 1.5;
  }
  return max(log2(px * 512.0 / cardSize) - 0.4, 0.0);
}
// Coverage of a foliage texel given seasonal state.
fn leafCover(lod: f32, amount: f32, extra: f32, t: vec4f) -> f32 {
  var a = t.a;
  if (t.b > 0.7) {
    if (extra < 0.0) { return a; }           // out of season: drawn as leaf
    return select(0.0, a, extra + (t.g - 0.5) * 0.6 > 0.5 && extra > 0.02);
  }
  if (t.b > 0.3 || amount > 0.999) { return a; }
  // leaves drop individually; ids survive in the mips so distant crowns thin in patches
  let thr = t.g * 0.85;
  let keep = saturate1((amount * 1.1 - thr) * 7.0);
  return a * keep - (1.0 - amount) * 0.12 * saturate1(lod / 4.0);
}
fn bareLayer(layer: i32) -> i32 { switch layer { ${bareCases} default: { return -1; } } }
// Varyings after the vertex stage:
//  user = (packed layer+size+fruit, amount)  color = (turn, cid, fresh, edge fade)  extra = 0
//  localPos = (ao, species + rnd * 0.98, heightFrac)
fn packLayer(layer: f32, size: f32) -> f32 { return layer + 16.0 + 128.0 * clamp(round(size * 4.0), 1.0, 250.0); }
fn unpackLayer(u: f32) -> i32 { return i32(round(u)) % 128 - 16; }
fn unpackSize(u: f32) -> f32 { return f32((i32(round(u)) / 128) % 256) * 0.25; }
`;
