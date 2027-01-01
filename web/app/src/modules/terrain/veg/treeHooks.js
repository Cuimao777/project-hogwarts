import { LEAF } from './leafTex.js';
import { C } from '../util.js';

export const TREE_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;
  let sp = species[u32(ip.x)];
  let ex = (*v).extra; let vc = (*v).color;
  let layer = round((*v).user.x);
  let org = (*v).origin;
  let rnd = ip.y;
  let scaleY = length((*v).model[1].xyz);
  var wp = (*v).worldPos;
  let dist = distance(org, land.cam.xyz);
  let csize = abs((*v).user.y);
  var fn_ = vec3f(0, 1, 0);
  var fo: Fol; var twigK = 1.0;
  var fade = 0.0;
  if (view.info.x == 0u) { fade = round(lodFade(sp, (*v).model) * 31.0) * 64.0; }
  if (layer >= 0.0) {
    fo = foliage(sp, rnd, vc.r);
    if (sp.lodc.w > 0.0 && world.season.x < 0.3 && mayTree(sp, rnd, org) > 0.5) { fo.bloom = mayBloom(rnd, vc.r); fo.amount = max(fo.amount, fo.bloom * 0.85); }
    let toC = (*v).worldTangent * csize;
    let ctr = wp + toC;
    var e = vc.ba * 2.0 - 1.0;
    var on = vec3f(e.x, 1.0 - abs(e.x) - abs(e.y), e.y);
    if (on.y < 0.0) { let q = (1.0 - abs(on.zx)) * select(vec2f(-1.0), vec2f(1.0), on.xz >= vec2f(0.0)); on = vec3f(q.x, on.y, q.y); }
    let M = (*v).model;
    fn_ = normalize(mat3x3f(M[0].xyz, M[1].xyz, M[2].xyz) * on);
    var k = 1.0;
    if (view.info.x == 3u) {
      // shadow maps: half the cards of the finest LOD, enlarged to hold coverage
      if ((*v).user.y < 0.0) { k = select(0.0, 1.38, fract(dot(on, vec3f(12.9898, 78.233, 37.719)) + vc.r * 3.7) > 0.5); }
      // openings through closed canopy, aligned with the sun so every layer agrees and shafts reach the floor
      if (ip.z > 0.2 && k > 0.0) {
        let L = world.lightDir.xyz;
        let q = ctr.xz - L.xz / max(L.y, 0.3) * (ctr.y - org.y);
        let gap = lnoise(q / 46.0, 1.0).r * 0.7 + lnoise(q / 17.0 + 0.3, 1.0).g * 0.3;
        k *= 1.0 - smoothstep(0.52, 0.6, gap - sp.aut1.w * 0.03) * smoothstep(0.2, 0.6, ip.z);
      }
    } else if (view.info.x == 0u) {
      // cards the camera is about to pass through fold away
      let cd = distance(ctr, view.camPos.xyz) / max(csize * scaleY, 0.3);
      k = smoothstep(0.45, 1.1, cd);
    }
    // Bare crowns keep only part of their sprays: fine twigs shade poorly and occlude nothing.
    if (fo.amount < 0.75 && bareLayer(i32(layer)) >= 0) {
      let h = fract(dot(on, vec3f(31.17, 17.31, 53.71)) + vc.r * 5.3);
      let near0 = (*v).user.y < 0.0;
      var keep = select(0.7, 0.55, near0) - 0.2 * smoothstep(60.0, 260.0, dist);
      if (view.info.x == 3u) { keep = select(0.4, 0.6, near0); }
      twigK = saturate1((keep - h) * 8.0 + 0.5);
      if (fo.amount <= 0.01) { if (twigK <= 0.0) { k = 0.0; } }
    }
    if (k != 1.0) { wp = ctr - toC * k; }
  }

  // hierarchical wind: trunk bend, branch sway, leaf flutter
  if (dist < 600.0) {
    let fade = 1.0 - smoothstep(350.0, 600.0, dist);
    let t = world.time.x;
    let W = landWind(org + vec3f(0, 6, 0));
    let wv = vec3f(W.x, 0.0, W.z); let wl = length(wv); let ws = min(wl, 14.0);
    let wn = wv / max(wl, 1e-3);
    let H = sp.summer.w * scaleY;
    let flex = 1.0 / sp.spring.w;
    let ph = rnd * 6.283;
    let freq = 2.4 / sqrt(max(H, 2.0) * 0.3);
    let bend = ex.y * ex.y;
    let osc = 0.65 + 0.35 * sin(t * freq + ph) + 0.12 * sin(t * freq * 2.3 + ph * 1.7);
    var off = wn * ws * (bend * osc * 0.0045 * H * flex);
    off.y -= dot(off.xz, off.xz) / max(H, 1.0) * 0.5;
    let bp = ex.w * 6.283 + ph;
    let bw = ex.z * ex.z;
    let bosc = sin(t * (1.9 + ex.w * 1.3) + bp) * 0.65 + sin(t * 3.7 + bp * 2.1) * 0.35;
    let bamp = (0.015 + ws * 0.03) * bw * flex * clamp(H * 0.1, 0.4, 2.2) * land.tune.x;
    off += vec3f(sin(bp) * 0.6, 0.8, cos(bp) * 0.6) * bosc * bamp + wn * ws * bw * 0.035 * flex * (0.6 + 0.4 * bosc);
    if (layer >= 0.0 && dist < 120.0) {
      let fp = dot((*v).localPos, vec3f(1.7, 2.3, 1.3)) + ph;
      let fl = sin(t * 8.0 + fp) * sin(t * 5.3 + fp * 0.7);
      off += fn_ * fl * vc.g * (0.008 + ws * 0.012) * (1.0 - smoothstep(60.0, 120.0, dist)) * land.tune.x;
    }
    wp += off * fade;
  }
  (*v).worldPos = wp;

  let crowd = ip.z;
  let ao = ex.x * mix(1.0, 0.88 + 0.12 * smoothstep(0.2, 1.0, ex.y), crowd);
  let size = max(csize, 0.25) * scaleY;
  if (layer >= 0.0) {
    var amount = fo.amount; var extra = fo.fruit;
    if (fo.bloom > fo.fruit) { extra = 2.0 + fo.bloom; }
    else if (sp.misc.w > 0.5) { extra = -1.0; }
    let li = i32(layer);
    if (li == ${LEAF.HANGING} || li == ${LEAF.TWIG} || li == ${LEAF.IVY}) { amount = 1.0; extra = 0.0; }
    // cards seen edge-on thin out
    var edge = 0.0;
    if (view.info.x != 3u && li != ${LEAF.HANGING}) {
      let facing = abs(dot(fn_, normalize(view.camPos.xyz - wp)));
      edge = 1.0 - smoothstep(0.08, 0.3, facing);
    }
    // extra: code 0 = leaf substitute, 1..64 fruit, 65..128 bloom
    var ec = 1.0 + round(saturate1(extra) * 63.0);
    if (extra > 1.5) { ec = 65.0 + round(saturate1(extra - 2.0) * 63.0); } else if (extra < 0.0) { ec = 0.0; }
    (*v).color = vec4f(fo.turn, vc.r, fo.fresh, edge);
    (*v).user = vec2f(packLayer(layer, size) + 32768.0 * ec, amount + 2.0 * round((1.0 - twigK) * 15.0) + fade);
  } else {
    (*v).color = vec4f(0.0);
    (*v).user = vec2f(packLayer(layer, (1.5 + max(sp.misc.z - 2.6, 0.0) * 0.6) * scaleY), 1.0 + fade);
  }
  (*v).localPos = vec3f(ao, ip.x + rnd * 0.98, ex.y);
  (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0);
}`;

export const TREE_COMMON2 = /* wgsl */`
struct LeafS { a: f32, t: vec4f, twig: f32, lod: f32, extra: f32 };
fn sampleLeaf(uv: vec2f, user: vec2f, color: vec4f, wp: vec3f) -> LeafS {
  let layer = unpackLayer(user.x);
  let lod = leafLod(wp, unpackSize(user.x));
  let uy = user.y - floor((user.y + 0.5) / 64.0) * 64.0; let tq = floor((uy + 0.5) / 2.0); let amount = saturate1(uy - tq * 2.0); let edge = color.a;
  let ec = f32(u32(round(user.x)) / 32768u);
  var extra = (ec - 1.0) / 63.0; var code = extra;
  if (ec < 0.5) { extra = -1.0; code = -1.0; } else if (ec > 64.5) { extra = (ec - 65.0) / 63.0; code = 2.0 + extra; }
  var o: LeafS; o.a = 0.0; o.twig = 0.0; o.t = vec4f(0.0); o.lod = lod; o.extra = code;
  if (amount > 0.01) {
    o.t = textureSampleLevel(leafTex, linearClamp, uv, layer, lod);
    o.a = leafCover(lod, amount, extra, o.t);
    if ((o.t.b > 0.3 && o.t.b < 0.7) || layer == ${LEAF.TWIG}) { o.twig = 1.0; o.a -= tq / 15.0 * (1.0 - smoothstep(0.1, 0.6, amount)); }
  }
  if (amount < 0.75 && o.a < 0.5 && tq < 15.0) {
    let bl = bareLayer(layer);
    if (bl >= 0) {
      let tw = textureSampleLevel(leafTex, linearClamp, uv, bl, lod + smoothstep(1.5, 4.0, lod) * 0.7);
      // distant bare crowns read as a haze of twigs
      let ta = tw.a * (1.12 + lod * 0.1) - smoothstep(0.45, 0.75, amount) * 0.6 - tq / 15.0 * 0.6;
      if (ta > o.a) { o.a = ta; o.t = tw; o.twig = 1.0; }
    }
  }
  o.a -= edge * 0.5;
  return o;
}`;

export const TREE_ALPHA = /* wgsl */`
fn fadedOut(user: vec2f, wp: vec3f) -> bool {
  if (user.y < 32.0) { return false; }
  return lodDither(wp) < floor((user.y + 0.5) / 64.0) / 31.0;
}
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  if (fadedOut(user, worldPos)) { return 0.0; }
  if (unpackLayer(user.x) < 0) { return 1.0; }
  var a = sampleLeaf(uv, user, color, worldPos).a;
  if (view.info.x == 3u) {
    // gaps in the canopy let shafts of light reach the floor
    let gap = lnoise(worldPos.xz / 23.0 + worldPos.y * 0.013, 2.0).r;
    a -= 0.15 + smoothstep(0.47, 0.64, gap) * 0.6;
  }
  return a;
}`;

export const TREE_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let layer = unpackLayer(si.user.x);
  let spi = u32(floor(si.localPos.y)); let rnd = fract(si.localPos.y) / 0.98;
  let sp = species[spi];
  let ao = si.localPos.x; let hf = si.localPos.z;
  var N = si.normal; if (!si.frontFacing) { N = -N; }
  let snowG = world.weather2.y; let wet = world.weather2.x;
  (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0;
  if (fadedOut(si.user, si.worldPos)) { (*s).alpha = 0.0; return; }
  if (layer < 0) {
    let bl = -1 - layer;
    let lod = leafLod(si.worldPos, unpackSize(si.user.x));
    let a = textureSampleLevel(barkA, linearRepeat, si.uv, bl, lod);
    let b = textureSampleLevel(barkB, linearRepeat, si.uv, bl, lod);
    var alb = a.rgb * a.rgb;
    if (bl == 1) { // Scots pine: orange plates high on the trunk
      let up = smoothstep(0.3, 0.6, hf + (a.a - 0.5) * 0.2);
      alb = mix(alb * vec3f(0.62, 0.56, 0.53), alb * vec3f(1.15, 0.74, 0.52), up);
    }
    if (bl == 2) { alb = mix(alb * 0.85, vec3f(0.06, 0.055, 0.05) * (0.5 + a.a), saturate1((1.0 - smoothstep(0.02, 0.14, hf + (a.a - 0.5) * 0.15)) * 0.85 + smoothstep(0.55, 0.9, hf) * 0.6)); }
    alb *= 1.0 + sp.aut1.w * 0.15;
    let T = normalize(cross(vec3f(0, 1, 0.001), N) + vec3f(1e-4, 0, 0)); let B = cross(N, T);
    let tn = b.xy * 2.0 - 1.0;
    var n = normalize(N + (T * tn.x - B * tn.y) * 0.9);
    // moss on the lower and northern side
    let mn = lnoise(vec2f(si.worldPos.x + si.worldPos.z * 0.7, si.worldPos.y * 0.6 + si.worldPos.z * 0.4) * 0.3, 1.0).r;
    let mn2 = lnoise(vec2f(si.uv.x, si.uv.y) * 0.6 + rnd, 1.0).g;
    let moss = smoothstep(0.45, 0.8, mn * 0.5 + (mn2 - 0.5) * 0.4 + sp.aut2.w * 0.4 + (1.0 - smoothstep(0.0, 0.3, hf)) * 0.3 + saturate1(N.y) * 0.3 - N.z * 0.12 - 0.1 + (a.a - 0.5) * 0.1);
    alb = mix(alb, ${C('#4c5234')} * (0.75 + a.a * 0.5), moss * 0.7);
    alb *= mix(1.0, 0.65, wet);
    var rough = mix(0.88, 0.5, wet);
    let snow = snowG * smoothstep(0.35, 0.75, n.y + (mn - 0.5) * 0.4);
    alb = mix(alb, LAND_SNOW, snow);
    (*s).albedo = alb; (*s).normal = n; (*s).roughness = rough; (*s).ao = ao * mix(1.0, b.a, 0.6); (*s).specular = 0.3;
    (*s).alpha = 1.0;
    return;
  }
  let L = sampleLeaf(si.uv, si.user, si.color, si.worldPos);
  (*s).alpha = L.a;
  if (L.a < 0.5) { return; }
  gLeaf = 1.0;
  let t = L.t;
  var alb: vec3f; var trans = 0.5;
  let shade = 0.4 + t.r * 1.1;
  if (L.twig > 0.5) {
    alb = select(vec3f(0.07, 0.06, 0.053), vec3f(0.085, 0.062, 0.06), layer == ${LEAF.BIRCH}) * (0.6 + t.r);
    trans = 0.1;
  } else if (layer == ${LEAF.HANGING}) {
    alb = ${C('#6d7560')} * (0.5 + t.r); trans = 0.3;
  } else if (sp.lodc.w > 0.0 && L.extra > 1.5 && (L.extra - 2.0) * 1.1 - fract(t.g * 3.1 + si.color.g) * 0.8 > 0.25) {
    alb = mayCol(rnd) * (0.5 + t.r * 0.7); trans = 0.6;
  } else if (t.b > 0.7 && L.extra >= 0.0) {
    alb = select(sp.fruit.rgb, sp.bloom.rgb, L.extra > 1.5) * (0.55 + t.r * 0.6); trans = 0.5;
  } else {
    var fo: Fol; fo.turn = si.color.r; fo.fresh = si.color.b; fo.amount = 1.0;
    alb = foliageColor(sp, fo, rnd, si.color.g, t.g) * shade;
    if (layer == ${LEAF.IVY}) { alb = ${C('#34422c')} * shade; }
    trans = mix(0.85, 0.45, sp.misc.y) * (1.0 - sp.aut1.w * 0.2) * (1.0 + fo.fresh * 0.3);
  }
  // per-leaf normal jitter breaks up the smooth crown normal
  let near = 1.0 - smoothstep(2.0, 5.0, L.lod);
  let j = (vec3f(t.g, fract(t.g * 7.7), fract(t.g * 13.1)) - 0.5) * 0.7 * near;
  N = normalize(N + j);
  // tufts inside a spray shade one another
  gSelf = mix(1.0, clamp(0.45 + t.r * 1.0, 0.55, 1.2), 0.6 * (1.0 - L.twig));
  if (si.dist < 150.0 && view.info.x == 0u && L.twig < 0.5) { gShSpread = unpackSize(si.user.x) * 0.8; }
  alb *= mix(1.0, 0.78, wet);
  var snow = 0.0;
  if (snowG > 0.01) {
    let nz = lnoise(si.worldPos.xz * 0.23 + si.worldPos.y * 0.1, 0.0).r;
    snow = smoothstep(0.25, 0.7, N.y * 0.8 + (t.r - 0.5) * 0.8 + (nz - 0.5) * 0.8 + (snowG - 0.7)) * snowG;
    if (L.twig > 0.5) { snow = snow * 0.3 * smoothstep(0.3, 0.8, N.y); }
    alb = mix(alb, LAND_SNOW, snow); trans *= 1.0 - snow;
  }
  gTrans = trans;
  (*s).albedo = alb; (*s).normal = N; (*s).roughness = 0.7; (*s).specular = mix(0.6, 1.8, wet) * (1.0 - L.twig); gShOff = 0.3 + unpackSize(si.user.x) * (0.1 + 0.3 * t.g) + si.dist * 0.004;
  (*s).ao = ao * mix(0.8, 1.05, saturate1(t.r * 1.3));
}`;

export const TREE_SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return foliageShade(si, s); }`;
