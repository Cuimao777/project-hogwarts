// Streamed ground cover around the camera: flowers, ferns, heather, bracken, reeds, bushes, logs, stones.
import { rng, n2, ihash2 } from '../gen/noise.js';
import { lin, sat, sstep } from '../util.js';
import { LAND_COMMON } from '../shared.wgsl.js';
import { CANOPY_LIGHT } from '../light.js';
import { LEAF } from './leafTex.js';
import { SHAPES, logGeo, rootGeo, mossGeo } from './coverGeo.js';
import { boulderGeo } from '../rocks.js';

// mode: 0 seasonal herb, 1 evergreen, 2 heather, 3 bracken, 4 reed/grass, 5 wood
// grow: [a,b,c,d] presence window; bloom: [a,b,c,d] flower window; rest: presence outside the window
const ALL = [-1, -0.5, 2, 3], NONE = [5, 6, 7, 8];
const HERB = [0.02, 0.14, 0.62, 0.74];
export const PLANTS = {
  fern: { shape: 'fern', layer: 'fern', geo: {}, mode: 0, col: ['#86a04a', '#52703a', '#8a6a3a'], grow: [0.04, 0.16, 0.64, 0.78], rest: 0.25, far: 60, cap: 3000 },
  bracken: { shape: 'bracken', layer: 'bracken', geo: {}, mode: 3, col: ['#7a8a48', '#56683a', '#8a5a34'], grow: [0.08, 0.24, 0.66, 0.85], rest: 0.45, far: 80, cap: 5000 },
  heather: { shape: 'mat', layer: 'heather', geo: { r: 1.2, h: 0.55, n: 26 }, mode: 2, col: ['#55503a', '#4f4a36', '#5a4434'], flower: '#7c5c80', grow: ALL, bloom: [0.33, 0.41, 0.48, 0.55], far: 55, cap: 7000, stiff: 0.3 },
  rush: { shape: 'cross', layer: 'rush', geo: { w: 0.9, h: 0.9, n: 3 }, mode: 4, col: ['#5e6c3c', '#4a5a34', '#6e6440'], grow: ALL, far: 80, cap: 1500 },
  tussock: { shape: 'cross', layer: 'grass', geo: { w: 0.8, h: 0.5, n: 4, lean: 0.35 }, mode: 4, col: ['#727c48', '#5c6640', '#7c6e50'], grow: ALL, far: 60, cap: 2500 },
  reed: { shape: 'patch', layer: 'reed', geo: { w: 2.0, h: 2.2, n: 8, radius: 1.2, lean: 0.12 }, mode: 4, col: ['#7a8450', '#62704a', '#a08c5c'], flower: '#7a6a58', grow: ALL, bloom: ALL, far: 400, cap: 6000 },
  daisy: { shape: 'cross', layer: 'flower', geo: { w: 0.6, h: 0.55 }, mode: 0, col: ['#6e8044', '#56683a', '#7a6a40'], flower: '#c8c6bc', eye: '#b89628', grow: [0.08, 0.2, 0.5, 0.6], bloom: [0.16, 0.24, 0.44, 0.54], far: 50, cap: 1500 },
  buttercup: { shape: 'cross', layer: 'flower', geo: { w: 0.7, h: 0.65, seed: 4 }, mode: 0, col: ['#6e8044', '#56683a', '#7a6a40'], flower: '#d8b424', eye: '#c09018', grow: [0.01, 0.09, 0.45, 0.55], bloom: [0.04, 0.1, 0.36, 0.46], far: 50, cap: 1500 },
  bluebell: { shape: 'patch', layer: 'bluebell', geo: { w: 0.6, h: 0.45, n: 6, radius: 0.9 }, mode: 0, col: ['#5e7a40', '#4e6a38', '#6a6a40'], flower: '#5e62a0', grow: [0.0, 0.07, 0.22, 0.3], bloom: [0.05, 0.1, 0.18, 0.24], far: 60, cap: 1500 },
  foxglove: { shape: 'cross', layer: 'foxglove', geo: { w: 1.0, h: 1.4, n: 2 }, mode: 0, col: ['#6a7c48', '#56683e', '#7a6a40'], flower: '#a0507e', grow: [0.08, 0.22, 0.5, 0.62], bloom: [0.2, 0.26, 0.38, 0.46], far: 70, cap: 600 },
  umbel: { shape: 'cross', layer: 'umbel', geo: { w: 1.0, h: 1.1 }, mode: 0, col: ['#6e8044', '#56683a', '#8a7a50'], flower: '#d8d6c8', grow: [0.06, 0.18, 0.6, 0.75], bloom: [0.15, 0.22, 0.4, 0.5], far: 60, cap: 1000 },
  thistle: { shape: 'cross', layer: 'thistle', geo: { w: 0.9, h: 1.1 }, mode: 0, col: ['#6a7a50', '#5a6a48', '#7a6c50'], flower: '#8a4e8e', grow: [0.1, 0.24, 0.66, 0.8], bloom: [0.28, 0.35, 0.48, 0.56], far: 60, cap: 800 },
  cotton: { shape: 'patch', layer: 'cotton', geo: { w: 0.7, h: 0.6, n: 5, radius: 0.8 }, mode: 0, col: ['#6a7444', '#5a6a3c', '#8a6a40'], flower: '#e0e0dc', grow: [0.05, 0.15, 0.6, 0.7], bloom: [0.14, 0.2, 0.36, 0.44], far: 70, cap: 1000 },
  clover: { shape: 'patch', layer: 'clover', geo: { w: 0.6, h: 0.35, n: 5, radius: 0.6 }, mode: 0, col: ['#6a8044', '#52683a', '#6e6a40'], flower: '#c8a0b0', grow: HERB, bloom: [0.18, 0.26, 0.46, 0.56], far: 40, cap: 1000 },
  gorse: { shape: 'bush', layer: 'gorse', geo: { r: 1.0, h: 1.2, n: 44 }, mode: 1, col: ['#56603e', '#4e5a40', '#525a40'], flower: '#d8a820', grow: ALL, bloom: [-0.05, 0.04, 0.2, 0.3], far: 160, cap: 800, stiff: 0.3, shadow: true },
  bramble: { shape: 'bush', layer: 'bramble', geo: { r: 1.1, h: 1.0, n: 18, flat: 0.5 }, mode: 0, col: ['#6e8044', '#4a5c36', '#7a4a34'], grow: [0.03, 0.15, 0.68, 0.82], rest: 0.5, far: 100, cap: 800, stiff: 0.5 },
  shrub: { shape: 'bush', layer: 'bush', geo: { r: 1.0, h: 1.4, n: 40, seed: 9 }, mode: 0, col: ['#6e7e48', '#4c5c38', '#8e743e'], grow: [0.03, 0.13, 0.64, 0.74], rest: 0, far: 140, cap: 800, stiff: 0.4, shadow: true },
  litter: { shape: 'flat', layer: 'litter', geo: { w: 1.6 }, mode: 6, col: ['#6a5036', '#6a5036', '#7e5e3a'], grow: ALL, far: 32, cap: 2000 },
  log: { wood: { L: 6, r: 0.32, bark: 0 }, mode: 5, far: 140, cap: 300, shadow: true },
  log2: { wood: { L: 9, r: 0.6, bark: 5 }, mode: 5, far: 180, cap: 200, shadow: true },
  stump: { wood: { L: 0.9, r: 0.4, stump: true, bark: 0 }, mode: 5, far: 100, cap: 300, shadow: true },
  sticks: { shape: 'flat', layer: 'sticks', geo: { w: 2.2 }, mode: 6, col: ['#54443a', '#54443a', '#6a5036'], grow: ALL, far: 32, cap: 800 },
  sorrel: { shape: 'patch', layer: 'sorrel', geo: { w: 0.8, h: 0.4, n: 6, radius: 0.9, lean: 0.4 }, mode: 0, col: ['#7e9a48', '#56743a', '#6e6a3a'], flower: '#e8e4e0', grow: [0.02, 0.12, 0.66, 0.8], bloom: [0.06, 0.11, 0.2, 0.26], rest: 0.4, far: 40, cap: 2000, stiff: 0.4 },
  weed: { shape: 'cross', layer: 'weed', geo: { w: 0.8, h: 0.6, n: 3, lean: 0.3 }, mode: 0, col: ['#7a9046', '#50683a', '#7a6a40'], grow: [0.03, 0.14, 0.64, 0.78], rest: 0.35, far: 45, cap: 1600 },
  nettle: { shape: 'cross', layer: 'nettle', geo: { w: 1.0, h: 1.0, n: 3 }, mode: 0, col: ['#74904a', '#4a6436', '#6e6438'], grow: [0.05, 0.18, 0.62, 0.74], far: 55, cap: 1200 },
  bigfern: { shape: 'fern', layer: 'fern', geo: { L: 1.7, w: 1.2, n: 11, seed: 5 }, mode: 0, col: ['#6e8a44', '#46623a', '#7a5a36'], grow: [0.04, 0.16, 0.66, 0.8], rest: 0.35, far: 75, cap: 1200 },
  roots: { roots: { n: 7, L: 5.5, r: 0.2, bark: 5 }, mode: 7, far: 70, cap: 500 },
  roots2: { roots: { n: 5, L: 3, r: 0.11, bark: 0 }, mode: 7, far: 60, cap: 500 },
  moss: { moss: true, mode: 8, far: 40, cap: 1200 },
  branch: { wood: { L: 2.6, r: 0.07, bark: 0 }, mode: 5, far: 50, cap: 600 },
  drift1: { shape: 'patch', layer: 'posy', geo: { w: 1.0, h: 0.6, n: 5, radius: 1.0 }, mode: 0, col: ['#7e9446', '#56683a', '#7a6a40'], flower: '#d8b428', eye: '#c89010', grow: [0.0, 0.08, 0.46, 0.56], bloom: [0.03, 0.09, 0.4, 0.5], far: 75, cap: 2000 },
  drift2: { shape: 'patch', layer: 'posy', geo: { w: 1.0, h: 0.7, n: 5, radius: 1.0, seed: 3 }, mode: 0, col: ['#7e9446', '#56683a', '#7a6a40'], flower: '#e4e2d8', eye: '#c8a020', grow: [0.01, 0.09, 0.5, 0.6], bloom: [0.04, 0.1, 0.44, 0.54], far: 75, cap: 2000 },
  drift3: { shape: 'patch', layer: 'posy2', geo: { w: 1.0, h: 0.75, n: 5, radius: 1.0 }, mode: 0, col: ['#7e9446', '#56683a', '#7a6a40'], flower: '#a4649a', grow: [0.12, 0.22, 0.52, 0.62], bloom: [0.2, 0.27, 0.46, 0.56], far: 75, cap: 1600 },
  drift4: { shape: 'patch', layer: 'posy2', geo: { w: 1.0, h: 0.6, n: 5, radius: 1.0, seed: 8 }, mode: 0, col: ['#7e9446', '#56683a', '#7a6a40'], flower: '#7478b8', grow: [0.01, 0.09, 0.44, 0.54], bloom: [0.04, 0.1, 0.38, 0.48], far: 75, cap: 1600 },
};
const IDS = Object.keys(PLANTS);

function packPlants() {
  const o = new Float32Array(IDS.length * 28);
  IDS.forEach((k, i) => {
    const P = PLANTS[k], c = P.col || ['#000000', '#000000', '#000000'];
    o.set([...lin(c[0]), P.mode, ...lin(c[1]), P.rest || 0, ...lin(c[2]), P.far, ...lin(P.flower || c[1]), P.stiff ?? 1, ...lin(P.eye || '#b08a20'), 0, ...(P.grow || ALL), ...(P.bloom || NONE)], i * 28);
  });
  return o;
}

const CODE = LAND_COMMON + '//#ADAPTER\n' + CANOPY_LIGHT + /* wgsl */`
struct Plant { spring: vec4f, summer: vec4f, autumn: vec4f, flower: vec4f, eye: vec4f, grow: vec4f, bloom: vec4f };
@group(3) @binding(5) var<storage, read> plants: array<Plant>;
@group(3) @binding(6) var leafTex: texture_2d_array<f32>;
@group(3) @binding(7) var barkA: texture_2d_array<f32>;
@group(3) @binding(8) var barkB: texture_2d_array<f32>;

fn coverLod(wp: vec3f, size: f32) -> f32 {
  var px = distance(wp, view.camPos.xyz) * 2.0 * view.camFwd.w * view.viewport.w;
  if (view.info.x == 3u) { px = 2.0 / (abs(view.proj[0][0]) * view.viewport.x); }
  return max(log2(px * 512.0 / size) - 0.4, 0.0);
}
// user = (layer + 16 + 128 * size*8, bloom)
struct CS { a: f32, t: vec4f, layer: i32, lod: f32 };
fn coverSample(uv: vec2f, user: vec2f, wp: vec3f) -> CS {
  var o: CS; let code = i32(round(user.x)); o.layer = code % 128 - 16;
  o.lod = coverLod(wp, f32(code / 128) / 8.0);
  o.a = 1.0; o.t = vec4f(0.0);
  if (o.layer == -8) {
    // frayed rim so cushions melt into the litter
    let e = lnoise(wp.xz * 2.3, 0.0);
    o.a = saturate1((uv.y + (e.r - 0.5) * 0.9 + (e.a - 0.5) * 0.6 - 0.12) * 6.0 + 0.5);
  }
  if (o.layer >= 0) {
    o.t = textureSampleLevel(leafTex, linearClamp, uv, o.layer, o.lod); o.a = o.t.a;
    // user.y < 0: flowers fall back to foliage; otherwise hidden out of bloom
    if (o.t.b > 0.7 && user.y >= 0.0 && user.y * 1.4 - o.t.g * 0.6 < 0.4) { o.a = 0.0; }
  }
  return o;
}`;

const VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; let P = plants[u32(ip.x)];
  let org = (*v).origin; let rnd = ip.y; let mode = i32(P.spring.w);
  let dist = distance(org, land.cam.xyz);
  let far = P.autumn.w * land.wind.y;
  var k = 1.0 - smoothstep(far * 0.75, far, dist + rnd * far * 0.1);
  let ph = landGrow(fract(world.season.x + (rnd - 0.5) * 0.05 + 1.0));
  let S = landSeason((rnd - 0.5) * 0.04);
  let g = landWin(ph, P.grow.x, P.grow.y, P.grow.z, P.grow.w);
  var bloom = landWin(ph, P.bloom.x, P.bloom.y, P.bloom.z, P.bloom.w);
  var sy = 1.0;
  let snow = world.weather2.y;
  if (mode == 0 || mode == 3) {
    let pres = max(g, P.summer.w);
    if (P.summer.w <= 0.0) { k *= smoothstep(0.0, 0.5, pres); sy = mix(0.4, 1.0, pres); }
    else { sy = mix(P.summer.w, 1.0, g); }
  }
  if (mode < 5 && mode != 1) { sy *= 1.0 - snow * select(0.45, 0.15, mode == 4 && P.autumn.w > 200.0); if (P.autumn.w < 200.0) { k *= 1.0 - smoothstep(0.3, 0.8, snow + (rnd - 0.5) * 0.4) * select(1.0, 0.0, mode == 2); } }
  if (mode == 6) { k *= mix(step(rnd, 0.85), 1.0, smoothstep(0.55, 0.65, ph)) * (1.0 - snow); }
  if (mode == 8) { sy = 1.0 - snow * 0.5; }
  if (mode == 7) { k *= 1.0 - smoothstep(0.3, 0.7, snow); }

  var rel = (*v).worldPos - org;
  rel = vec3f(rel.x * k, rel.y * k * sy, rel.z * k);
  let w = (*v).extra.y;
  if (w > 0.0 && dist < 150.0) {
    let W = landWind(org);
    let t = world.time.x; let phs = rnd * 6.28 + (*v).color.r * 3.0;
    let amp = P.flower.w * w * w * max(length(rel), 0.2);
    let osc = sin(t * 2.1 + phs) * 0.6 + sin(t * 3.9 + phs * 1.7) * 0.4;
    let wv = vec3f(W.x, 0.0, W.z);
    let d = wv * 0.045 * amp * (0.75 + 0.35 * osc) + vec3f(osc, 0.0, cos(t * 1.7 + phs)) * 0.02 * amp * land.tune.x;
    rel += d; rel.y -= dot(d.xz, d.xz) * 0.5;
  }
  (*v).worldPos = org + rel;
  if (mode == 6) { (*v).worldPos.y = landHeight((*v).worldPos.xz) + 0.05 + rnd * 0.03; }
  if (mode == 7 || mode == 8) { (*v).worldPos.y = landHeight((*v).worldPos.xz) + rel.y; }

  var col = mix(P.spring.rgb, P.summer.rgb, 1.0 - S.spring);
  col = mix(col, P.autumn.rgb, saturate1(S.autumn * 1.3 - (*v).color.r * 0.3));
  if (mode == 0 || mode == 3) { col = mix(P.autumn.rgb * vec3f(0.75, 0.7, 0.68), col, saturate1(g * 1.5 + S.autumn * 0.5) ); col = mix(col, P.autumn.rgb * 0.7, S.dormant * (1.0 - g)); }
  if (mode == 2) { col = landHeatherCol(LandSeason(S.green, S.lush, S.autumn, S.dormant, 0.0, S.spring, S.snow), rnd) * 1.15; bloom = -max(bloom * (0.5 + 0.6 * fract(rnd * 7.7)), 0.001); }
  if (mode == 3) { col = landBrackenCol(S, rnd); }
  if (mode == 4) { col = mix(col, mix(P.autumn.rgb, vec3f(0.16, 0.13, 0.09), 0.5), S.dormant * 0.8); if (P.autumn.w < 200.0) { col = mix(col, landGrassCol(S, rnd, 0.6), 0.5); } }
  if (mode == 6) { col = mix(P.spring.rgb, P.autumn.rgb, S.autumn); }
  col *= (0.82 + 0.36 * rnd) * (1.0 - ip.z * 0.2);
  col = mix(vec3f(luminance(col)), col, 0.88);
  let sc = length((*v).model[1].xyz);
  (*v).color = vec4f(col, (*v).extra.x);
  (*v).user = vec2f(round((*v).user.x) + 16.0 + 128.0 * clamp(round((*v).user.y * sc * 8.0), 1.0, 2000.0), bloom);
  (*v).localPos = vec3f(w, 0.0, 0.0);
  (*v).extra = vec4f(1, 0, 0, 0);
}`;

const ALPHA = `fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 { return coverSample(uv, user, worldPos).a; }`;
const SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let c = coverSample(si.uv, si.user, si.worldPos);
  (*s).alpha = c.a; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).interior = 1.0;
  if (c.a < 0.5) { return; }
  let P = plants[u32(si.instParams.x)];
  var N = si.normal; if (!si.frontFacing) { N = -N; }
  let snowG = world.weather2.y; let wet = world.weather2.x;
  var alb: vec3f; var trans = 0.35; var ao = si.color.a; let up = N.y;
  if (c.layer == -8) {
    let mq = si.worldPos.xz + si.worldPos.y * 0.7;
    let mn = lnoise(mq * 0.9, 0.0); let mf = lnoise(mq * 3.1, max(c.lod - 1.0, 0.0)); let mt = lnoise(mq * 0.45 + 0.3, max(c.lod - 3.0, 0.0));
    let tuft = saturate1(0.5 + (mt.r - 0.5) * 1.5 + (mt.g - 0.5));
    alb = landMossCol(landSeasonAvg()) * (0.35 + mn.r * 0.6 + mf.a * 0.4 + tuft * 0.35) * mix(vec3f(0.85, 1.0, 0.9), vec3f(1.15, 1.05, 0.8), fract(si.instParams.y + si.uv.x));
    alb = mix(alb * vec3f(0.8, 0.7, 0.6), alb, smoothstep(0.1, 0.6, si.uv.y));
    N = normalize(N + (mf.rga - 0.5) * 0.9 + (mn.rga - 0.5) * 0.8); trans = 0.1; ao *= 0.6 + 0.4 * tuft;
  } else if (c.layer < 0) {
    let bl = -1 - c.layer;
    let a = textureSampleLevel(barkA, linearRepeat, si.uv, bl, c.lod);
    alb = a.rgb * a.rgb * 0.9;
    let mn = lnoise(si.worldPos.xz * 0.4 + si.worldPos.y * 0.3, 0.0);
    let moss = smoothstep(0.35, 0.6, mn.r * 0.7 + N.y * 0.35 + si.instParams.z * 0.2 - select(0.0, 0.15, i32(P.spring.w) == 7));
    alb = mix(alb, landMossCol(landSeasonAvg()) * (0.5 + a.a), moss * 0.9);
    trans = 0.0; ao *= 0.5 + 0.5 * a.a;
    N = normalize(N + (mn.rga - 0.5) * 0.5);
  } else {
    let t = c.t; let sh = 0.4 + t.r * 1.1;
    alb = si.color.rgb * sh;
    if (t.b > 0.7) {
      let on = select(1.0, saturate1((-si.user.y) * 1.6 - t.g * 0.8), si.user.y < 0.0);
      let fc = select(P.flower.rgb, P.eye.rgb, t.b < 0.85) * (0.6 + t.r * 0.5);
      alb = mix(alb, fc, on);
    } else if (t.b > 0.3) { alb = vec3f(0.07, 0.055, 0.045) * (0.6 + t.r); trans = 0.1; }
    N = normalize(N + (vec3f(t.g, fract(t.g * 7.7), fract(t.g * 13.1)) - 0.5) * 0.6);
  }
  alb *= mix(1.0, 0.78, wet);
  if (snowG > 0.01) {
    let nz = lnoise(si.worldPos.xz * 0.5, 0.0).r;
    var sn = smoothstep(0.45, 0.8, N.y * 0.7 + (nz - 0.5) * 0.8 + (c.t.r - 0.4) * 0.5 + snowG - 0.75) * snowG * 0.6;
    if (c.layer < 0) { sn = smoothstep(0.25, 0.6, up + (nz - 0.5) * 0.5 + (snowG - 1.0) * 0.8) * saturate1(snowG * 1.5); ao = mix(ao, si.color.a, sn); N = normalize(mix(N, vec3f(0, 1, 0), sn * 0.4)); }
    alb = mix(alb, LAND_SNOW, sn); trans *= 1.0 - sn;
  }
  (*s).albedo = alb; (*s).normal = N; (*s).ao = ao; (*s).translucency = trans; (*s).roughness = 0.8;
}`;
const SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  return vec4f(applyFog(canopyLight(si.worldPos, s.normal, si.V, si.fragCoord, s.albedo, s.ao, s.translucency, 0.3 + world.weather2.x, 0.1, 1.0), si.worldPos), 1.0);
}`;

const CELL = 16, STRIDE = 8; // x y z yaw s sy rnd dark

export async function createCover(ctx, land, forest, rocks) {
  const { plan } = ctx;
  const buf = ctx.gpu.createBuffer({ label: 'land.plants', data: packPlants(), usage: GPUBufferUsage.STORAGE });
  const sh = await ctx.renderer.createShader({ name: 'land.cover', code: land.adapt(CODE), vertex: VERTEX, surface: SURFACE, alpha: ALPHA, shade: SHADE,
    bindings: [...land.bindings(), { type: 'storage', resource: buf }, { type: 'textureArray', resource: forest.leafView }, { type: 'textureArray', resource: forest.bark.A }, { type: 'textureArray', resource: forest.bark.B }] });
  if (sh.failed) throw new Error('cover shader failed');
  const mat = ctx.materials.register('terrain_cover', { color: [1, 1, 1], roughness: 0.8, shader: sh, renderClass: 'cutout', doubleSided: true, foliage: true, alphaCutoff: 0.5, snow: 0, wet: 0 });

  const kinds = {}, list = [];
  IDS.forEach((id, i) => {
    const P = PLANTS[id];
    const geo = (l) => (P.wood ? logGeo(mat, 31 + i, l, P.wood) : P.roots ? rootGeo(mat, 31 + i, l, P.roots) : P.moss ? mossGeo(mat, 31 + i, l) : SHAPES[P.shape](mat, LEAF[P.layer], { seed: 11 + i * 3, ...P.geo }, l));
    const lods = P.shape === 'flat' ? [{ mesh: geo(0), distance: P.far * 1.6 }] : [{ mesh: geo(0), distance: Math.min(P.shape === 'bush' && P.shadow ? 45 : 24, P.far * 0.4) }, { mesh: geo(1), distance: P.far * 1.6 }];
    const b = ctx.scene.addInstances(lods, { name: 'cover_' + id, capacity: P.cap, count: 0, dynamic: true, castShadow: !!P.shadow, shadowDistance: 60, layers: id === 'reed' ? 'default' : 'noReflect', boundsPadding: 0.5 });
    list.push((kinds[id] = { id, i, P, b, n: 0, far: P.far }));
  });
  // small stones reuse the rock material
  for (let s = 0; s < 3; s++) {
    const o = { sx: 1 + s * 0.2, sy: 0.6 + (s % 2) * 0.3, sz: 0.85, moss: 0.45, strata: s * 0.5 };
    const lods = [{ mesh: boulderGeo(900 + s, 2, rocks.rockMat, o), distance: 18 }, { mesh: boulderGeo(900 + s, 1, rocks.rockMat, { ...o, sharp: 0.0 }), distance: 130 }];
    const b = ctx.scene.addInstances(lods, { name: 'cover_stone' + s, capacity: 1500, count: 0, dynamic: true, castShadow: true, shadowDistance: 40, layers: 'noReflect' });
    list.push((kinds['stone' + s] = { id: 'stone' + s, i: -1, b, n: 0, far: 80, stone: true }));
  }

  const beds = ['lake_reed_beds_west', 'lake_reed_beds_east'].map((k) => plan.anchor(k)).filter(Boolean);
  const reediness = (x, z) => { let r = 0; for (const a of beds) r = Math.max(r, 1 - sstep(a.radius * 0.6, a.radius * 1.25, Math.hypot(x - a.pos[0], z - a.pos[2]))); return r; };
  const f = land.field;
  const nearCastle = (x, z) => x > -260 && x < 380 && z > -260 && z < 160;

  // ---- placement rules for one cell ----
  function populate(ci, cj) {
    const R = rng(ihash2(ci, cj, 4242)), out = new Map();
    const x0 = ci * CELL, z0 = cj * CELL, cx = x0 + CELL / 2, cz = z0 + CELL / 2;
    const hc = land.height(cx, cz);
    if (hc < -6) return out;
    const put = (id, x, y, z, s, sy = 1, dark = 0, yaw = R() * 6.283) => { let a = out.get(id); if (!a) out.set(id, (a = [])); a.push(x, y, z, yaw, s, sy, R(), dark); };
    const E = { can: f('canopy', cx, cz), con: f('conifer', cx, cz), heath: f('heather', cx, cz), brk: f('bracken', cx, cz), moist: f('moist', cx, cz), fb: f('forbid', cx, cz), lawn: f('lawn', cx, cz), rock: f('rock', cx, cz), scree: f('scree', cx, cz) };
    const slopeC = land.slope(cx, cz, 4);
    if (slopeC > 1.3 || E.rock > 0.7) return out;
    const castle = nearCastle(cx, cz), built = !!land.built, keepClear = land.keepClear || [];
    const wild = 1 - E.lawn, open = 1 - E.can;
    const drift = (k, sc = 40) => n2(cx / sc + k * 17.3, cz / sc - k * 9.1) * 0.5 + 0.5;
    const sdC = land.streamDist(cx, cz), pdC = land.pathDist(cx, cz);
    const edge = sat(1 - Math.abs(E.can - 0.35) * 3);
    const low = 1 - sstep(350, 650, hc);

    const scatter = (id, count, o = {}) => {
      count *= api.density;
      let n = Math.floor(count) + (R() < count % 1 ? 1 : 0);
      const clear = o.clear ?? 0.6;
      for (let i = 0; i < n; i++) {
        const x = x0 + R() * CELL, z = z0 + R() * CELL;
        if (o.mask && o.mask(x, z) < R()) continue;
        const y = land.height(x, z);
        if (y < (o.minY ?? 1.2)) continue;
        if (land.pathDist(x, z) < clear || land.excluded(x, z) > 0.1 || land.streamDist(x, z) < (o.wet ?? 0.8)) continue;
        if (built && land.built(x, z, o.big ? 3 : 0.7, y - 1, y + 3)) continue;
        if (o.big && keepClear.some((p) => { const r = p[2] || 5; return Math.abs(x - p[0]) < r && Math.hypot(x - p[0], z - p[1]) < r; })) continue;
        if (o.big) { if (forest.heroes.some((h) => Math.hypot(x - h.x, z - h.z) < h.clear)) continue; let hit = false; forest.query(x, z, 1.5, () => (hit = true)); if (hit) continue; }
        if (castle && (ctx.terrain.buildingDistance(x, z) < 3 || ctx.terrain._base.cragSDF(x, z) < 2)) continue;
        const s = R.range(o.s0 ?? 0.75, o.s1 ?? 1.3);
        put(id, x, y - (o.sink ?? 0.05) * s, z, s, s * R.range(0.85, 1.15), E.fb);
      }
    };
    const patchy = (k, sc, th) => (x, z) => sstep(th, th + 0.25, n2(x / sc + k * 31.7, z / sc + k * 7.1) * 0.5 + 0.5);

    // woodland floor
    if (E.can > 0.15) {
      const deep = sstep(0.3, 0.8, E.fb);
      scatter('fern', (50 + deep * 25) * E.can * (0.6 + E.moist) * (1 - E.con * 0.3) * low, { mask: patchy(1, 14, 0.2) });
      scatter('bigfern', (3 + deep * 18) * E.can * low, { mask: patchy(21, 18, 0.3), clear: 2.5, s0: 0.7, s1: 1.3 });
      scatter('sorrel', 34 * E.can * (1 - E.con * 0.4) * low, { mask: patchy(22, 11, 0.3), s0: 0.8, s1: 1.5 });
      scatter('weed', 26 * E.can * low, { mask: patchy(23, 9, 0.35) });
      scatter('nettle', 10 * E.can * (1 - E.con) * low, { mask: patchy(24, 16, 0.5), clear: 1.2 });
      scatter('bluebell', 40 * E.can * (1 - E.con) * (1 - E.fb * 0.6), { mask: patchy(2, 30, 0.4) });
      scatter('litter', 34 * E.can * (1 - E.con * 0.6), { s0: 0.8, s1: 1.5, clear: -1 });
      scatter('sticks', 7 * E.can, { s0: 0.8, s1: 1.4, clear: 0 });
      scatter('moss', (10 + deep * 14 + E.con * 10) * E.can, { mask: patchy(25, 10, 0.35), s0: 0.7, s1: 1.7, sink: 0.04 });
      scatter('branch', 2.5 * E.can, { clear: 2, s0: 0.7, s1: 1.5, sink: 0.02 });
      scatter('bramble', (4 + deep * 5) * E.can * (1 - E.con * 0.5), { mask: patchy(3, 20, 0.38), clear: 3, big: true });
      if (E.can > 0.5) {
        scatter(E.fb > 0.5 ? 'log2' : 'log', (0.45 + E.fb * 0.5) * E.can, { clear: 7, s0: 0.7, s1: 1.3, sink: 0.1, big: true });
        scatter('stump', 0.3 * E.can, { clear: 3, big: true, s0: 0.6, s1: 1.1 });
      }
      scatter('shrub', (0.9 + deep * 0.8) * E.can * (1 - E.con * 0.5), { clear: 3.5, big: true, s0: 0.6, s1: 1.0 });
      // roots spreading from the larger trunks
      const D = forest.data;
      forest.query(cx, cz, 12, (t) => {
        const k = t * 10, x = D[k], z = D[k + 2];
        if (x < x0 || x >= x0 + CELL || z < z0 || z >= z0 + CELL) return;
        const S = forest.specList[D[k + 5]], r = S.r * D[k + 3];
        if (r < 0.3 || S.shrub) return;
        const h = (ihash2(t, 7, 99) & 1023) / 1023;
        if (S.dark ? h < 0.9 : h < 0.55) put(S.dark ? 'roots' : 'roots2', x, land.height(x, z), z, S.dark ? Math.min(1.6, 0.5 + r * 0.7) : 0.6 + r, 1, E.fb, h * 40);
      });
    }
    // edges and verges
    const gloom = 1 - sstep(0.3, 0.7, E.fb);
    scatter('foxglove', (3 * edge * low + (pdC < 12 ? 0.8 * wild * low : 0)) * gloom, { mask: patchy(4, 25, 0.5) });
    scatter('bramble', 2.5 * edge * wild, { mask: patchy(3, 20, 0.45), clear: 3, big: true });
    scatter('shrub', 1.6 * edge * wild * low, { clear: 3.5, big: true });
    if (pdC < 14) { scatter('umbel', 5 * open * low * (0.4 + wild) * gloom, { mask: (x, z) => 1 - sstep(2, 9, land.pathDist(x, z)) }); scatter('daisy', 4 * open * gloom, { mask: patchy(5, 12, 0.4) }); }

    // open ground
    const grass = open * (1 - E.heath * 0.7) * low;
    scatter('bracken', 60 * sstep(0.2, 0.7, E.brk) * (1 - E.can * 0.5), { mask: (x, z) => 0.35 + patchy(6, 16, 0.3)(x, z), clear: 1 });
    scatter('heather', 120 * sstep(0.25, 0.8, E.heath), { mask: (x, z) => 0.5 + patchy(7, 12, 0.3)(x, z), s0: 0.8, s1: 1.4, sink: 0.08 });
    scatter('tussock', 8 * grass * sstep(0.5, 0.9, wild) + 3 * E.heath, { s0: 0.7, s1: 1.3 });
    const fl = grass * gloom * (0.3 + 0.9 * wild) * (1 - E.brk * 0.6) * (1 - sstep(0.2, 0.5, E.heath));
    const fam = Math.floor(sat(drift(8, 70)) * 3.999);
    scatter(['buttercup', 'daisy', 'clover', 'thistle'][fam], (fam === 3 ? 5 : 34) * fl, { mask: patchy(9, 18, 0.38) });
    scatter(['daisy', 'clover', 'buttercup', 'daisy'][fam], 14 * fl, { mask: patchy(19, 14, 0.48) });
    scatter('umbel', 5 * fl * sstep(0.4, 0.7, E.moist), { mask: patchy(10, 20, 0.45) });
    const fam2 = Math.floor(sat(drift(26, 55) * 1.3 - 0.15) * 3.999);
    scatter('drift' + (fam2 + 1), 40 * fl, { mask: patchy(27, 22, 0.36), s0: 0.8, s1: 1.3 });
    if (fam2 === 2) scatter('drift1', 24 * fl, { mask: patchy(29, 20, 0.4), s0: 0.8, s1: 1.2 });
    scatter('drift' + (((fam2 + 1) % 4) + 1), 18 * fl, { mask: patchy(28, 13, 0.5), s0: 0.7, s1: 1.1 });
    scatter('clover', 2.5 * E.lawn * open, { mask: patchy(11, 10, 0.55) });
    scatter('gorse', 2.2 * open * wild * low * sstep(0.45, 0.75, drift(12, 90)) * (1 - sstep(150, 300, hc)), { clear: 4, s0: 0.6, s1: 1.25, big: true });
    scatter('shrub', 0.12 * open * wild * low, { clear: 4, big: true });

    // wet ground
    const wetG = sstep(0.6, 0.85, E.moist) * (1 - sstep(0.1, 0.3, slopeC)) * wild * open;
    scatter('rush', 16 * wetG + (sdC < 14 ? 14 : 0), { mask: sdC < 14 ? (x, z) => 1 - sstep(3, 12, land.streamDist(x, z)) : patchy(13, 10, 0.4), minY: 0.4, wet: 0.2 });
    scatter('cotton', 14 * wetG * sstep(0.65, 0.8, E.moist), { mask: patchy(14, 15, 0.45) });
    if (sdC < 14) scatter('fern', 8, { mask: (x, z) => 1 - sstep(2, 8, land.streamDist(x, z)) });

    // stones
    const st = 0.6 * wild + 5 * E.scree + 3 * sstep(250, 600, hc) + (sdC < 12 ? 8 : 0) + (hc < 4 ? 6 : 0) + 1.0 * E.can + 2 * sstep(0.3, 0.7, slopeC);
    for (let s = 0; s < 3; s++) scatter('stone' + s, (st / 3) * (0.3 + drift(15, 30) * 1.4), { s0: 0.12, s1: 0.6, minY: -0.3, wet: -3, sink: 0.15, clear: 0.3 });
    return out;
  }

  // ---- reed beds are static so they read from across the lake ----
  {
    const R = rng(5150), K = kinds.reed, F = K.b.data; let n = 0;
    const add = (x, z, s) => {
      if (n >= K.P.cap) return;
      const y = land.height(x, z);
      if (y < -1.4 || y > 0.9 || land.pathDist(x, z) < 2 || land.excluded(x, z) > 0.1 || land.slope(x, z, 3) > 0.5) return;
      if (nearCastle(x, z)) return;
      const base = Math.max(y, -0.9), sy = s * (1 + Math.max(0, -base) * 0.35);
      write(F, K.b.dataOffset + n * 24, x, base - 0.1, z, R() * 6.283, s, sy, K.i, R(), 0); n++;
    };
    for (const a of beds) for (let i = 0; i < 9000; i++) {
      const an = R() * 6.283, d = Math.sqrt(R()) * a.radius * 1.25, x = a.pos[0] + Math.cos(an) * d, z = a.pos[2] + Math.sin(an) * d;
      if (reediness(x, z) * (0.6 + n2(x / 18, z / 18)) < R() * 0.8) continue;
      add(x, z, R.range(0.8, 1.3));
    }
    // scattered stands on other sheltered shores
    for (let i = 0; i < 60000; i++) {
      const x = R.range(-1700, 1700), z = R.range(-50, 1600), y = land.height(x, z);
      if (y < -1 || y > 1 || n2(x / 120 + 5, z / 120) < 0.25) continue;
      if (Math.hypot(x - plan.station.landing[0], z - plan.station.landing[2]) < 80) continue;
      for (let k = 0; k < 6; k++) add(x + R.gauss() * 5, z + R.gauss() * 5, R.range(0.7, 1.15));
    }
    K.b.setCount(n); K.b.markDirty(0, n); K.n = n; K.static = true;
  }

  function write(F, o, x, y, z, yaw, s, sy, i, r, dark) {
    const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s;
    F[o] = c; F[o + 1] = 0; F[o + 2] = n; F[o + 3] = x; F[o + 4] = 0; F[o + 5] = sy; F[o + 6] = 0; F[o + 7] = y; F[o + 8] = -n; F[o + 9] = 0; F[o + 10] = c; F[o + 11] = z;
    if (i >= 0 && PLANTS[IDS[i]].wood && !PLANTS[IDS[i]].wood.stump) {
      // lie along the slope
      const L = PLANTS[IDS[i]].wood.L * 0.4, ux = Math.cos(yaw), uz = -Math.sin(yaw);
      const ha = land.height(x + ux * L * s, z + uz * L * s), hb = land.height(x - ux * L * s, z - uz * L * s);
      const g = (ha - hb) / (2 * L * s), il = 1 / Math.hypot(1, g);
      F[o] = c * il; F[o + 4] = g * il * s; F[o + 8] = n * il;
      F[o + 1] = -ux * g * il * sy; F[o + 5] = il * sy; F[o + 9] = -uz * g * il * sy;
      F[o + 7] = Math.min(y, (ha + hb) / 2 - 0.1);
    }
    if (i >= 0) { F[o + 16] = i; F[o + 17] = r; F[o + 18] = dark; F[o + 19] = 0; }
    else { F[o + 12] = 0.3 + r * 0.8 + dark * 0.5; F[o + 13] = 0.6 + ((r * 7) % 1) * 0.4; F[o + 16] = r * 50; F[o + 17] = 0; F[o + 18] = r * 31; }
  }

  // ---- streaming ----
  const cells = new Map();
  let at = [1e9, 0, 1e9], queue = [], dirty = false, active = [];
  const RANGE = 180;
  const api = {
    density: 1, range: 1, kinds, get count() { return list.reduce((a, k) => a + k.n, 0); },
    setVisible(v) { for (const k of list) k.b.visible = v; },
    reset() { cells.clear(); at = [1e9, 0, 1e9]; },
    removeReeds(test) {
      const K = kinds.reed, F = K.b.data; let n = 0;
      for (let i = 0; i < K.n; i++) { const o = K.b.dataOffset + i * 24; if (test(F[o + 3], F[o + 7], F[o + 11])) { K.b.setVisible(i, false); n++; } }
      return n;
    },
    update(p, immediate) {
      const moved = Math.hypot(p[0] - at[0], p[2] - at[2]);
      if (moved > 8 || Math.abs(p[1] - at[1]) > 20) {
        if (moved > 100) immediate = true;
        at = [p[0], p[1], p[2]];
        active = []; queue = [];
        const R = RANGE * api.range;
        if (p[1] - Math.max(0, land.height(p[0], p[2])) < R) {
          const ci0 = Math.floor(p[0] / CELL), cj0 = Math.floor(p[2] / CELL), rc = Math.ceil(R / CELL);
          for (let j = -rc; j <= rc; j++) for (let i = -rc; i <= rc; i++) {
            const d = Math.hypot(i, j) * CELL; if (d > R) continue;
            const ci = ci0 + i, cj = cj0 + j, key = (ci + 4096) * 8192 + cj + 4096;
            const e = { ci, cj, key, d }; active.push(e); if (!cells.has(key)) queue.push(e);
          }
          active.sort((a, b) => a.d - b.d); queue.sort((a, b) => b.d - a.d);
        }
        if (cells.size > 1500) { const keep = new Set(active.map((e) => e.key)); for (const k of cells.keys()) if (!keep.has(k)) cells.delete(k); }
        dirty = true;
      }
      if (queue.length) {
        const t0 = performance.now();
        while (queue.length && (immediate || performance.now() - t0 < 1.5)) { const e = queue.pop(); cells.set(e.key, populate(e.ci, e.cj)); }
        if (!queue.length || immediate) dirty = true; else if ((api._t = (api._t || 0) + 1) % 6 === 0) dirty = true; else return;
      }
      if (!dirty) return;
      dirty = false;
      for (const k of list) if (!k.static) k.n = 0;
      const F = list[0].b.data;
      for (const e of active) {
        const c = cells.get(e.key); if (!c) continue;
        for (const [id, a] of c) {
          const k = kinds[id]; if (e.d > k.far * api.range + 16) continue;
          for (let q = 0; q < a.length && k.n < k.b.capacity; q += STRIDE) write(F, k.b.dataOffset + k.n++ * 24, a[q], a[q + 1], a[q + 2], a[q + 3], a[q + 4], a[q + 5], k.i, a[q + 6], a[q + 7]);
        }
      }
      for (const k of list) if (!k.static) { k.b.setCount(k.n); if (k.n) k.b.markDirty(0, k.n); }
    },
  };
  return api;
}
