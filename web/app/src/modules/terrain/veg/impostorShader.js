import { LAND_COMMON } from '../shared.wgsl.js';
import { TREE_LIB, FOLIAGE_LIGHT } from './treeShader.js';

// One camera-facing quad per tree. instParams = (species, rnd, crowd, variant)
export const IMP_CODE = LAND_COMMON + TREE_LIB + FOLIAGE_LIGHT + /* wgsl */`
@group(3) @binding(7) var impA: texture_2d_array<f32>;
@group(3) @binding(8) var impB: texture_2d_array<f32>;
@group(3) @binding(10) var impD: texture_2d_array<f32>;
@group(3) @binding(11) var<storage, read> impInfo: array<vec4f>; // per variant: center.xyz, radius ; then (deciduous, 0,0,0)

struct ImpS { a: f32, t: vec4f, uv: vec2f, layer: i32, lod: f32, bare: f32 };
// user = (variant + 64*view + 1024*lodq, amount)
fn impSample(uv: vec2f, user: vec2f, cid: f32) -> ImpS {
  let code = u32(round(user.x));
  var o: ImpS; o.layer = i32(code % 64u); let k = (code / 64u) % 16u; o.lod = f32((code / 1024u) % 64u) / 8.0;
  let cell = vec2f(f32(k % 4u), f32(k / 4u));
  let inset = 0.5 / 128.0 * exp2(o.lod);
  o.uv = (cell + clamp(uv, vec2f(inset), vec2f(1.0 - inset))) / 4.0;
  o.t = textureSampleLevel(impA, linearClamp, o.uv, o.layer, o.lod);
  // restore coverage lost to averaging
  let gain = 1.0 + o.lod * 0.22;
  o.t.a = saturate1(o.t.a * gain);
  o.a = o.t.a; o.bare = 0.0;
  let amount = user.y;
  if (amount < 0.999) {
    let leaf = step(0.48, o.t.g);
    let keep = saturate1((amount * 1.25 - mix(o.t.b, 0.5, 0.25 + o.lod * 0.1)) * 5.0);
    let la = o.t.a * mix(1.0, keep, leaf) - (1.0 - amount) * 0.2 * leaf;
    let d = textureSampleLevel(impD, linearClamp, o.uv, o.layer, o.lod).a;
    let da = d * (0.95 + o.lod * 0.12);
    if (da > la || amount < 0.02) { o.a = da; o.bare = 1.0; } else { o.a = la; }
  }
  return o;
}
fn impFaded(user: vec2f, wp: vec3f) -> bool {
  if (user.x < 65000.0) { return false; }
  return lodDither(wp) >= 1.0 - f32(u32(round(user.x)) / 65536u) / 31.0;
}`;

export const IMP_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;
  let sp = species[u32(ip.x)];
  let vi = u32(ip.w);
  let info = impInfo[vi * 2u]; let info2 = impInfo[vi * 2u + 1u];
  let M = (*v).model;
  let c = (M * vec4f(info.xyz, 1.0)).xyz;
  let sx = length(M[0].xyz); let sy = length(M[1].xyz);
  let rad = info.w;
  var toV = view.camPos.xyz - c;
  let dist = length(toV);
  toV /= max(dist, 1e-3);
  if (view.info.x == 3u) { toV = -view.camFwd.xyz; }
  // tree-local view direction
  let ax = M[0].xyz / sx; let az = M[2].xyz / sx;
  let lx = dot(toV, ax); let lz = dot(toV, az);
  var k: u32; var right: vec3f; var up: vec3f; var ext = vec2f(rad * sx, rad * sy);
  if (toV.y > 0.8) {
    k = 8u; right = ax; up = -az; ext = vec2f(rad * sx);
  } else {
    let ang = atan2(lx, lz);
    let fk = round(ang / (TAU / 8.0));
    k = u32(i32(fk) + 16) % 8u;
    // orient the card to the viewer but keep it upright-ish
    let hz = normalize(vec3f(toV.x, 0.0, toV.z) + vec3f(1e-5, 0, 0));
    right = vec3f(hz.z, 0.0, -hz.x);
    let tilt = clamp(toV.y, -0.2, 0.8) * 0.6;
    up = normalize(vec3f(0, 1, 0) - hz * tilt);
  }
  let q = (*v).localPos.xy;
  // in the top-down shelter map crowns are shrunk so woods stay porous to sky light and snow
  if (view.info.x == 3u && view.camFwd.y < -0.9999) { ext *= 0.4; }
  var fade = 1.0;
  if (view.info.x == 0u) { fade = lodFade(sp, M); if (fade <= 0.0) { ext = vec2f(0.0); } }
  var wp = c + right * q.x * ext.x + up * q.y * ext.y;
  if (view.info.x == 3u) { wp -= toV * rad * 0.3; }
  // gentle sway
  let sway = sin(world.time.x * 1.3 + ip.y * 40.0) * 0.5 + 0.5;
  wp += vec3f(world.wind.x, 0.0, world.wind.y) * (q.y * 0.5 + 0.5) * world.wind.z * sway * 0.25 * land.tune.x * step(0.5, 1.0 - f32(k == 8u));
  (*v).worldPos = wp;
  (*v).worldNormal = toV;
  (*v).uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);

  var px = dist * 2.0 * view.camFwd.w * view.viewport.w;
  if (view.info.x == 3u) { px = 2.0 / (abs(view.proj[0][0]) * view.viewport.x); }
  let lod = clamp(log2(px * 128.0 / (2.0 * rad * sx)) - 0.25, 0.0, 4.0);
  let fo = foliage(sp, ip.y, 0.5);
  var fo2 = foliage(sp, ip.y, 0.15); let fo3 = foliage(sp, ip.y, 0.85);
  var amount = select(1.0, (fo.amount + fo2.amount + fo3.amount) / 3.0, info2.x > 0.5);
  var bloom = max(fo.bloom, 0.0);
  if (sp.lodc.w > 0.0 && world.season.x < 0.3 && mayTree(sp, ip.y, (*v).origin) > 0.5) { let mb = mayBloom(ip.y, 0.5); bloom = -mb; amount = max(amount, mb * 0.85); }
  (*v).user = vec2f(f32(vi + 64u * k + 1024u * u32(lod * 8.0) + 65536u * u32(round((1.0 - fade) * 31.0))), amount);
  (*v).color = vec4f(fo.turn, ip.y, fo.fresh, bloom);
  let yaw = atan2(ax.z, ax.x);
  (*v).localPos = vec3f(ip.x + ip.z * 0.98, yaw, (fo3.turn - fo2.turn));
  (*v).extra = vec4f(1.0, rad * sx, 0.0, 0.0);
}`;

export const IMP_ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 { if (impFaded(user, worldPos)) { return 0.0; } return impSample(uv, user, color.g).a; }`;

export const IMP_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  if (impFaded(si.user, si.worldPos)) { (*s).alpha = 0.0; return; }
  let I = impSample(si.uv, si.user, si.color.g);
  (*s).alpha = I.a; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0;
  if (I.a < 0.5) { return; }
  let sp = species[u32(floor(si.localPos.x))]; let crowd = fract(si.localPos.x) / 0.98;
  let nb = textureSampleLevel(impB, linearClamp, I.uv, I.layer, I.lod);
  var n = nb.xyz * 2.0 - 1.0;
  let cy = cos(si.localPos.y); let sy = sin(si.localPos.y);
  n = normalize(vec3f(n.x * cy - n.z * sy, n.y, n.x * sy + n.z * cy) + vec3f(0, 1e-3, 0));
  gLeaf = 1.0; gShOff = si.extra.y * 0.5;
  let leaf = I.t.g > 0.48 && I.bare < 0.5;
  var ao = select(I.t.g / 0.45, (I.t.g - 0.5) * 2.0, I.t.g > 0.48);
  if (I.bare > 0.5) { ao = 0.8; n = normalize(vec3f(n.x * 0.3, 1.0, n.z * 0.3)); }
  var alb: vec3f;
  if (leaf) {
    var fo: Fol; fo.fresh = si.color.b; fo.amount = si.user.y;
    fo.turn = saturate1(si.color.r + (I.t.b - 0.5) * si.localPos.z * 1.2);
    alb = foliageColor(sp, fo, si.color.g, I.t.b, fract(I.t.b * 5.3)) * I.t.r * 2.0;
    if (si.color.a > 0.0) { alb = mix(alb, sp.bloom.rgb * (0.4 + I.t.r * 1.2), si.color.a * 0.85); }
    else if (si.color.a < 0.0) { alb = mix(alb, mayCol(si.color.g) * (0.42 + I.t.r * 1.15), -si.color.a * 0.9); }
    gTrans = mix(0.7, 0.3, sp.misc.y) * (1.0 - sp.aut1.w * 0.5);
  } else { alb = vec3f(0.07, 0.06, 0.052); gTrans = 0.0; if (I.bare > 0.5) { alb = vec3f(0.11, 0.095, 0.09); } }
  alb *= mix(1.0, 0.75, world.weather2.x);
  let snowG = world.weather2.y;
  if (snowG > 0.01) {
    let sn = smoothstep(0.1, 0.6, n.y * 0.8 + (I.t.r - 0.5) * 1.5 + (fract(I.t.b * 9.1) - 0.5) * 0.5 + snowG - 0.7) * snowG * select(0.1, 0.8, leaf);
    alb = mix(alb, LAND_SNOW, sn); gTrans *= 1.0 - sn;
  }
  let hf = 1.0 - si.uv.y;
  // analytic self shadowing of the crown volume
  gSelf = mix(0.25, 1.0, smoothstep(-0.6, 0.5, dot(n, world.lightDir.xyz) + (I.t.r - 0.5) * 0.8)) * mix(1.0, mix(0.45, 1.0, smoothstep(0.35, 0.85, hf)), crowd);
  ao *= mix(1.0, 0.62 + 0.38 * smoothstep(0.3, 0.9, hf), crowd);
  (*s).albedo = alb; (*s).normal = n; (*s).ao = clamp(ao, 0.2, 1.0); (*s).roughness = 0.8; (*s).specular = 0.3;
}`;
