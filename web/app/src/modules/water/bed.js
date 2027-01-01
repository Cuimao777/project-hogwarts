// Lakebed dressing: boulders, drowned timber, swaying weed and the merpeople ruins.
import { rng, v3, m4, noise2, fbm2, smoothstep, clamp, lerp } from '../../engine/math.js';
import { rock, stone, blob, fbm3, n3, sweep, circle, spline } from './geo.js';
import { buildVillage } from './village.js';
import { createVillageShaders } from './villageShader.js';
import { U_WGSL } from './util.js';

export const SENTINEL = 0.6875; // prepass roughness tag: "this is dressing, not terrain"
export const SENTINEL_LIT = 0.671875; // "already lit for the depths; leave it alone"

// Self-lit glow for growth on the crags outside the windows.
const DEEP_CODE = U_WGSL + /* wgsl */`
@group(3) @binding(0) var<uniform> wbU: LkU;
fn wbDown(d: f32) -> vec3f { let dd = max(d, 0.0); return exp(-wbU.downK.rgb * (dd / (1.0 + dd * 0.022))); }
`;
const GLOW_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f { return vec4f(s.emissive + s.albedo * wbU.light.rgb * wbDown(wbU.time.z - si.worldPos.y), 1.0); }`;

const NOISE = /* wgsl */`
fn wbTri(p: vec3f, n: vec3f, s: f32) -> vec4f {
  var w = abs(n); w = w * w * w; w /= (w.x + w.y + w.z + 1e-4);
  return tnoise(p.zy * s) * w.x + tnoise(p.xz * s) * w.y + tnoise(p.xy * s) * w.z;
}`;

const ROCK_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let P = si.worldPos; let N = si.normal; let m = si.mat;
  let lp = si.localPos * 1.0 + si.instOrigin * 0.37;
  let a = wbTri(lp, N, 0.21); let b = wbTri(lp, N, 0.93); let c = tnoise3(lp * 0.11);
  let strata = 0.5 + 0.5 * sin(lp.y * 5.0 + a.r * 9.0);
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((a.r - 0.5) * 2.2 + 0.5 + (strata - 0.5) * 0.3 * m.params.y));
  col *= (0.75 + 0.5 * b.g) * si.color.rgb;
  let crack = 1.0 - smoothstep(0.0, 0.12, a.b);
  col *= 1.0 - crack * 0.4;
  // algae and silt settle on upward faces
  let up = smoothstep(0.2, 0.9, N.y + (c.r - 0.5) * 0.9);
  let alg = mix(vec3f(0.045, 0.07, 0.025), vec3f(0.10, 0.10, 0.04), b.r);
  col = mix(col, alg, up * m.params.x * smoothstep(0.3, 0.6, c.g + m.params.x * 0.3));
  col = mix(col, vec3f(0.17, 0.15, 0.11), smoothstep(0.75, 1.0, N.y + (a.g - 0.5) * 0.4) * 0.5 * m.params.x);
  let f = detailFade(si, 0.15);
  let q = (tnoise3(lp * 0.7).rgb - 0.5) * 1.3 + (tnoise3(lp * 2.9).gbr - 0.5) * 0.9 * f;
  (*s).normal = normalize(N + q * m.pbr.z);
  (*s).albedo = col; (*s).roughness = m.params.z; (*s).specular = 0.3; (*s).cavity = crack;
  (*s).snowMask = 0.0; (*s).wetMask = select(0.0, 1.0, P.y > world.world.x - 0.2);
  // bioluminescent lichen
  if (m.params.w > 0.0) {
    let g = smoothstep(0.7, 0.85, tnoise3(P * 0.9).b) * smoothstep(0.5, 0.7, c.r);
    let pulse = 0.65 + 0.35 * sin(world.time.x * 0.7 + P.x * 0.3 + P.y * 0.5);
    (*s).emissive = m.emissive.rgb * g * pulse * m.params.w * si.extra.w;
  }
}`;

const GLOW_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let ph = dot(si.worldPos, vec3f(0.7, 1.3, 0.9));
  let pulse = 0.7 + 0.3 * sin(world.time.x * 0.9 + ph) ;
  let rim = pow(saturate1(dot(si.normal, si.V)), 1.5);
  (*s).emissive = si.mat.emissive.rgb * si.mat.emissive.a * si.color.rgb * pulse * (0.35 + rim);
  (*s).roughness = 0.4; (*s).snowMask = 0.0; (*s).wetMask = 0.0;
}`;

const WEED_V = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let t = world.time.x;
  let o = (*v).origin; let w = (*v).extra.y; let ph = (*v).user.x * 6.283 + o.x * 0.37 + o.z * 0.21;
  let H = (*v).user.y;
  // slow surge travelling through the bed, plus per-strand wander
  let surge = sin(t * 0.55 - o.x * 0.08 - o.z * 0.05) ;
  let k = w * w * H * 0.16;
  let lag = w * 2.2;
  var d = vec3f(sin(t * 0.55 - o.x * 0.08 - o.z * 0.05 - lag) * 0.8 + 0.35, 0.0, cos(t * 0.41 - o.z * 0.07 - lag) * 0.5);
  d += vec3f(sin(t * 1.1 + ph - lag * 1.5), 0.0, cos(t * 0.9 + ph * 1.3 - lag * 1.3)) * 0.35;
  d *= k * (0.7 + world.wind.z * 0.8);
  let fl = sin(t * 2.3 + ph * 3.0 + (*v).localPos.y * 2.0) * 0.03 * w * min(H, 3.0);
  var p = (*v).worldPos + d + (*v).worldNormal * fl;
  p.y -= dot(d.xz, d.xz) / max(H * 2.0, 0.5);
  // never pierce the surface
  p.y = min(p.y, world.world.x - 0.25 - 0.2 * fract(ph));
  (*v).worldPos = p;
}`;
const WEED_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let w = si.extra.y;
  let n = tnoise(vec2f(si.uv.x * 0.5, si.uv.y * 0.15) + si.user.x * 7.0);
  let ramp = select(0.35, 0.9, si.mat.params.y > 0.5);
  var c = mix(si.mat.baseColor.rgb, si.mat.color2.rgb, saturate1(w * ramp + (n.r - 0.5) * 0.8)) * si.color.rgb;
  let rib = 1.0 - smoothstep(0.0, 0.25, abs(si.uv.x));
  c *= (0.75 + 0.5 * n.g) * (1.0 + rib * 0.25);
  (*s).albedo = c; (*s).roughness = 0.55; (*s).translucency = 0.7; (*s).specular = 0.35;
  (*s).ao = mix(0.35, select(0.6, 0.9, si.mat.params.y > 0.5), smoothstep(0.0, 0.6, w));
  (*s).normal = normalize(mix(si.normal, vec3f(0, 1, 0), 0.35));
  (*s).snowMask = 0.0; (*s).wetMask = 0.0;
  if (si.mat.params.x > 0.0) { (*s).emissive = si.mat.emissive.rgb * si.mat.params.x * smoothstep(0.75, 1.0, w) * (0.6 + 0.4 * sin(world.time.x + si.user.x * 20.0)); }
}`;

/** A ribbon blade along a path. */
function blade(b, path, width, { w0 = 0, w1 = 1, twist = 0, face = 0, ruffle = 0, segs = 1 } = {}) {
  const n = path.length, base = b.vcount; let acc = 0;
  const cols = segs + 1;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    if (i) acc += v3.dist(path[i], path[i - 1]);
    const T = v3.norm(v3.sub(path[Math.min(n - 1, i + 1)], path[Math.max(0, i - 1)]));
    const a = face + twist * t;
    let S = [Math.cos(a), 0.2 * Math.sin(a * 2), Math.sin(a)];
    S = v3.norm(v3.mad(S, T, -v3.dot(S, T)));
    const N = v3.cross(S, T);
    const wd = width(t);
    b.extra(1, lerp(w0, w1, t), 0, 0);
    for (let j = 0; j < cols; j++) {
      const u = (j / segs) * 2 - 1;
      const r = ruffle * Math.sin(t * Math.min(14, n * 1.3) + u * 2) * Math.abs(u) * wd;
      const p = v3.mad(v3.mad(path[i], S, u * wd), N, r + (segs > 1 ? -Math.abs(u) * wd * 0.25 : 0));
      b.vertex(p[0], p[1], p[2], N[0], N[1], N[2], u, acc);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < segs; j++) { const a = base + i * cols + j; b.quadIdx(a, a + 1, a + cols + 1, a + cols); }
}

function strand(R, x, z, H, n, lean = 0.15, curl = 0.1) {
  const a = R() * 6.283, ph = R() * 6.283, pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, o = lean * H * t * t, c = curl * H * t;
    pts.push([x + Math.cos(a) * o + Math.sin(t * 5 + ph) * c, t * H - 0.15, z + Math.sin(a) * o + Math.cos(t * 4 + ph) * c]);
  }
  return pts;
}

// tall kelp-like tangle with side fronds
function kelp(ctx, R, H, lod) {
  const b = ctx.mesh(2000); b.material('water_kelp');
  const stems = lod ? 3 : 5;
  for (let s = 0; s < stems; s++) {
    const h = H * R.range(0.6, 1), x = R.range(-0.6, 0.6), z = R.range(-0.6, 0.6);
    b.user(R(), H);
    const tint = R.range(0.7, 1); b.color(tint, tint, tint * 0.9);
    const path = strand(R, x, z, h, lod ? 6 : 14, 0.12, 0.06);
    blade(b, path, (t) => (lod ? 0.1 : 0.04) * (1 - t * 0.6), { face: R() * 6, twist: 3, w1: h / H });
    const fr = lod ? 9 : 22;
    for (let i = 0; i < fr; i++) {
      const t = 0.1 + (0.88 * (i + R())) / fr, k = Math.min(path.length - 2, Math.floor(t * (path.length - 1)));
      const p0 = v3.lerp(path[k], path[k + 1], t * (path.length - 1) - k);
      const a = i * 2.4 + R(), L = R.range(1.6, 3.0) * (1 - t * 0.4) * (H / 14 + 0.35), droop = R.range(0.1, 0.45), sw = R.range(-0.5, 0.5), wv = R() * 6;
      const seg = lod ? 4 : 10, fp = [];
      for (let j = 0; j <= seg; j++) { const u = j / seg, aa = a + sw * u + Math.sin(u * 5 + wv) * 0.12; const o = L * (u * 0.62 - u * u * 0.3); fp.push([p0[0] + Math.cos(aa) * o, p0[1] + L * (u * 0.95 - u * u * droop), p0[2] + Math.sin(aa) * o]); }
      const wd = (lod ? 0.16 : 0.12) * (H / 14 + 0.5);
      blade(b, fp, (u) => wd * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + u * 0.94)), 0.7) + 0.005, { w0: (t * h) / H, w1: Math.min(1, (t * h) / H + 0.06), face: a + 1.57 + R.range(-0.6, 0.6), twist: R.range(-0.8, 0.8), ruffle: 0.12, segs: lod ? 1 : 2 });
    }
  }
  b.wind(0); b.color(1, 1, 1);
  return b;
}
// ribbon grass / eelgrass clump
function grass(ctx, R, H, count, lod, mat = 'water_weed', wid = 0.035) {
  const b = ctx.mesh(1000); b.material(mat);
  const n = lod ? Math.ceil(count / 3) : count;
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * 0.45 * Math.min(1.5, H * 0.5 + 0.4), h = H * R.range(0.5, 1.1);
    b.user(R(), H); const tint = R.range(0.65, 1); b.color(tint, tint, tint);
    blade(b, strand(R, Math.cos(a) * r, Math.sin(a) * r, h, lod ? 4 : 10, 0.3, 0.08), (t) => wid * (lod ? 2.2 : 1) * (1 - t * t * 0.85), { face: R() * 6, twist: R.range(-2, 2), w1: Math.min(1, h / H) });
  }
  b.wind(0); b.color(1, 1, 1);
  return b;
}
// broad pondweed
function pondweed(ctx, R, H, lod) {
  const b = ctx.mesh(1500); b.material('water_weed');
  for (let s = 0; s < (lod ? 4 : 8); s++) {
    const h = H * R.range(0.5, 1); b.user(R(), H);
    const path = strand(R, R.range(-0.4, 0.4), R.range(-0.4, 0.4), h, lod ? 4 : 8, 0.25, 0.08);
    blade(b, path, () => 0.015, { w1: h / H });
    const k = lod ? 5 : 14;
    for (let i = 0; i < k; i++) {
      const t = 0.2 + (0.8 * i) / k, q = Math.min(path.length - 1, Math.round(t * (path.length - 1))), p0 = path[q], a = i * 2.4 + s, L = R.range(0.18, 0.32) * (lod ? 1.5 : 1);
      const fp = [0, 0.33, 0.66, 1].slice(0, lod ? 3 : 4).map((u, j) => { if (lod) u = j / 2; return [p0[0] + Math.cos(a) * L * u, p0[1] + L * u * 0.6, p0[2] + Math.sin(a) * L * u]; });
      blade(b, fp, (u) => 0.06 * (lod ? 1.6 : 1) * Math.sin(Math.PI * (u * 0.9 + 0.05)), { w0: (t * h) / H, w1: (t * h) / H, face: a + 1.57 });
    }
  }
  b.wind(0); b.color(1, 1, 1);
  return b;
}

// cultivated weed: bulb-tipped stalks, broad fans, and coiled fronds
function crop(ctx, R, kind, lod) {
  const b = ctx.mesh(800); b.material(kind === 1 ? 'water_crop2' : 'water_crop');
  const H = [1.5, 1.0, 2.2][kind], n = [7, 6, 5][kind] >> (lod ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + R(), h = H * R.range(0.6, 1.1), r = R.range(0.05, 0.3), x = Math.cos(a) * r, z = Math.sin(a) * r;
    b.user(R(), H); const t = R.range(0.7, 1); b.color(t, t, t);
    const seg = lod ? 4 : 8, path = [];
    for (let k = 0; k <= seg; k++) {
      const u = k / seg;
      if (kind === 0) path.push([x + Math.cos(a) * u * 0.25, u * h - 0.1, z + Math.sin(a) * u * 0.25]);
      else if (kind === 1) { const o = u * h * 0.7; path.push([x + Math.cos(a) * o, Math.sin(u * 2.2) * h * 0.8 - 0.05, z + Math.sin(a) * o]); }
      else { const o = 0.15 + 0.5 * u * u + Math.sin(u * 7 + i) * 0.08; path.push([x + Math.cos(a + u) * o, u * h - 0.1, z + Math.sin(a + u) * o]); }
    }
    const wf = kind === 0 ? (u) => 0.025 + 0.09 * Math.exp(-(((u - 0.82) / 0.1) ** 2)) : kind === 1 ? (u) => 0.03 + 0.2 * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.03)) : (u) => 0.04 + 0.08 * Math.abs(Math.sin(u * 9)) * (1 - u * 0.6);
    blade(b, path, (u) => wf(u) * (lod ? 1.6 : 1), { face: a + 1.57, twist: kind === 2 ? 1.5 : 0.4, w1: 0.8, segs: lod || kind !== 1 ? 1 : 2 });
  }
  b.extra(1, 0, 0, 0); b.color(1, 1, 1);
  return b;
}

function log(ctx, R) {
  const b = ctx.mesh(800); b.material('water_deadwood');
  const L = 7, path = spline([[-L / 2, 0, 0], [-1, 0.15, 0.3], [1.5, 0.05, -0.1], [L / 2, 0.3, 0.2]], 10);
  sweep(b, path, circle(0.32, 9), { smooth: true, scale: (t) => 1 - t * 0.55 + 0.08 * Math.sin(t * 20) });
  for (let i = 0; i < 6; i++) {
    const p = path[2 + R.int(0, 7)], d = v3.norm([R.range(0.2, 1), R.range(0.1, 1), R.range(-1, 1)]), l = R.range(0.8, 2.2);
    sweep(b, spline([p, v3.mad(p, d, l * 0.5), v3.add(v3.mad(p, d, l), [0.3, 0.1, 0])], 4), circle(0.09, 5), { smooth: true, scale: (t) => 1 - t * 0.8 });
  }
  return b;
}

export async function createBed(ctx, W) {
  const { renderer, materials, scene, terrain, plan } = ctx;
  const ub = [{ type: 'uniform', resource: W.ubo }];
  const [rockSh, weedSh, glowSh] = await Promise.all([
    renderer.createShader({ name: 'water_rock', code: NOISE, surface: ROCK_S }),
    renderer.createShader({ name: 'water_weed', vertex: WEED_V, surface: WEED_S }),
    renderer.createShader({ name: 'water_glow', code: DEEP_CODE, bindings: ub, surface: GLOW_S, shade: GLOW_SHADE }),
    createVillageShaders(ctx, W, SENTINEL_LIT),
  ]);
  const M = (n, d) => materials.register(n, { roughness: SENTINEL, snow: 0, wet: 0, castShadow: false, ...d });
  M('water_rock', { shader: rockSh, color: [0.20, 0.19, 0.17], color2: [0.10, 0.10, 0.095], params: [0.8, 0.6, 0.8, 0], bump: 0.8 });
  M('water_deadwood', { shader: rockSh, color: [0.13, 0.10, 0.075], color2: [0.06, 0.05, 0.04], params: [0.7, 1, 0.9, 0], bump: 1.2 });
  M('water_bone', { shader: rockSh, color: [0.42, 0.40, 0.33], color2: [0.25, 0.24, 0.19], params: [0.5, 0, 0.7, 0], bump: 0.5 });
  M('water_kelp', { shader: weedSh, color: [0.05, 0.06, 0.025], color2: [0.2, 0.18, 0.06], doubleSided: true });
  M('water_weed', { shader: weedSh, color: [0.05, 0.08, 0.03], color2: [0.17, 0.24, 0.08], doubleSided: true });
  M('water_crop', { shader: weedSh, color: [0.06, 0.07, 0.05], color2: [0.19, 0.18, 0.11], doubleSided: true, params: [0, 1, 0, 0] });
  M('water_crop2', { shader: weedSh, color: [0.07, 0.05, 0.05], color2: [0.26, 0.15, 0.13], doubleSided: true, params: [0, 1, 0, 0] });
  M('water_glowweed', { shader: weedSh, color: [0.03, 0.07, 0.05], color2: [0.08, 0.2, 0.14], doubleSided: true, emissive: [0.3, 0.8, 0.9], params: [0.12, 0, 0, 0] });
  M('water_glow', { shader: glowSh, roughness: SENTINEL_LIT, color: [0.05, 0.1, 0.08], emissive: [0.55, 1.0, 0.85], emissiveIntensity: 0.5 });

  const R = rng('lakebed');
  const lods = (f, d0, d1) => [{ mesh: f(0), distance: d0 }, { mesh: f(1), distance: d1 }];
  const kinds = {
    rockA: { l: [0, 1, 2].map((i) => { const s = 100 + i; return lods((lod) => { const b = ctx.mesh(700); b.material('water_rock'); rock(b, rng(s), lod ? 1 : 3, { sy: [0.6, 0.85, 0.45][i], sz: [0.8, 0.9, 0.7][i] }); return b; }, 22, 90); }) },
  };
  const sets = [];
  const mkSet = (name, l, o = {}) => { const s = { name, l, o, list: [] }; sets.push(s); return s; };
  const rocks = kinds.rockA.l.map((l, i) => mkSet('rock' + i, l, { maxDistance: 90 }));
  const pebbles = mkSet('pebbles', [{ mesh: (() => { const b = ctx.mesh(2000); b.material('water_rock'); const r = rng(5); for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 1.6; rock(b, r, 1, { at: [Math.cos(a) * d, 0, Math.sin(a) * d], scale: r.range(0.06, 0.22), yaw: r() * 6 }); } return b; })(), distance: 35 }]);
  const kelpS = mkSet('kelp', lods((l) => kelp(ctx, rng(11), 12, l), 28, 75), { boundsPadding: 3 });
  const kelpS2 = mkSet('kelp2', lods((l) => kelp(ctx, rng(12), 7, l), 25, 70), { boundsPadding: 2 });
  const grassS = mkSet('grass', lods((l) => grass(ctx, rng(13), 1.6, 26, l), 16, 45), { boundsPadding: 1 });
  const tallGrass = mkSet('tallgrass', lods((l) => grass(ctx, rng(14), 4.5, 22, l, 'water_kelp', 0.06), 20, 60), { boundsPadding: 1.5 });
  const pondS = mkSet('pond', lods((l) => pondweed(ctx, rng(15), 2.2, l), 16, 45), { boundsPadding: 1 });
  const glowS = mkSet('glowweed', lods((l) => grass(ctx, rng(16), 1.8, 18, l, 'water_glowweed', 0.04), 18, 55), { boundsPadding: 1 });
  const [cropA, cropB, cropC] = [0, 1, 2].map((k) => mkSet('crop' + k, lods((l) => crop(ctx, rng(30 + k), k, l), 18, 55), { boundsPadding: 1 }));
  const logS = mkSet('logs', [{ mesh: log(ctx, rng(17)), distance: 70 }]);

  const ground = (x, z) => terrain.heightAt(x, z);
  const ok = (x, z, y) => !W.dryAt(x, y, z, 4) && W.harbour.sdf(x, z) > 12;
  const put = (s, x, z, sc, o = {}) => {
    const y = o.y ?? ground(x, z);
    if (y > W.level - (o.minDepth ?? 0.8) || !ok(x, z, y)) return false;
    const t = o.tint ?? R.range(0.75, 1.1);
    s.list.push({ position: [x, y - (o.sink ?? 0), z], rotation: o.rot ?? R() * 6.283, scale: sc, color: [t, t, t, 1] });
    return true;
  };
  const putRock = (x, z, sc) => put(R.pick(rocks), x, z, [sc * R.range(0.8, 1.3), sc * R.range(0.7, 1.2), sc * R.range(0.8, 1.3)], { sink: sc * 0.15, rot: [R.range(-0.2, 0.2), R() * 6.28, R.range(-0.2, 0.2)], minDepth: sc * 0.9 + 0.3 });
  const cluster = (x, z, n, r, f) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, d = Math.abs(R.gauss()) * r; f(x + Math.cos(a) * d, z + Math.sin(a) * d, d / r); } };

  const zones = plan.lake.zones || [];
  const F = W.field;

  // --- weed forests at the anchors ---
  const weedZones = [];
  for (const a of plan.findAnchors('weed')) weedZones.push({ x: a.pos[0], z: a.pos[2], r: a.radius || 120 });
  if (!weedZones.length) for (const z of zones) if (z.kind === 'weed') weedZones.push({ x: z.center[0], z: z.center[1], r: z.radius });
  for (const zn of weedZones) {
    const area = Math.PI * zn.r * zn.r, n = Math.min(5200, Math.floor(area / 14));
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()) * zn.r, x = zn.x + Math.cos(a) * d, z = zn.z + Math.sin(a) * d;
      const dens = smoothstep(1, 0.6, d / zn.r) * smoothstep(-0.25, 0.2, fbm2(x * 0.025, z * 0.025, 3, 5));
      if (R() > dens) continue;
      const r = R();
      if (r < 0.42) put(kelpS, x, z, R.range(0.8, 1.6));
      else if (r < 0.62) put(kelpS2, x, z, R.range(0.8, 1.4));
      else if (r < 0.93) put(tallGrass, x, z, R.range(0.8, 1.5));
      else if (r < 0.97) put(glowS, x, z, R.range(1, 1.8));
      else putRock(x, z, R.range(0.8, 3));
    }
  }

  // --- general scatter over the whole bed, denser along the margins ---
  const village = zones.find((z) => z.kind === 'village');
  const inVillage = (x, z) => village && Math.hypot(x - village.center[0], z - village.center[1]) < village.radius;
  let placed = 0;
  for (let i = 0; i < 26000 && placed < 9000; i++) {
    const x = R.range(F.x0, F.x0 + F.w), z = R.range(F.z0, F.z0 + F.h);
    const d = -F.bedAt(x, z); if (d < 1) continue;
    if (inVillage(x, z)) continue;
    // favour the castle side and the margins, where visitors swim
    const interest = Math.exp(-Math.hypot(x + 150, z - 150) / 700);
    if (d > 22 && R() > 0.12 + interest * 0.3) continue;
    if (d <= 22 && R() > 0.35 + interest) continue;
    const patch = fbm2(x * 0.012, z * 0.012, 3, 21);
    placed++;
    if (patch > 0.02 && d > 1.5 && d < 30) {
      const deep = d > 9;
      cluster(x, z, R.int(5, 12), 5, (px, pz) => {
        const r = R();
        if (deep) put(r < 0.3 ? kelpS2 : r < 0.4 ? kelpS : tallGrass, px, pz, r < 0.4 && r > 0.3 ? Math.min(1, (d - 2) / 13) : R.range(0.7, 1.3));
        else put(r < 0.6 ? grassS : r < 0.9 || d < 5 ? pondS : tallGrass, px, pz, R.range(0.6, 1.2) * (d < 3 ? 0.7 : 1));
      });
    } else if (patch < -0.12) {
      const big = R.range(0.8, d > 15 ? 4.5 : 2.2);
      putRock(x, z, big);
      cluster(x, z, R.int(2, 6), big * 2, (px, pz) => putRock(px, pz, big * R.range(0.15, 0.5)));
      if (d < 25) cluster(x, z, 3, 4, (px, pz) => put(pebbles, px, pz, R.range(0.8, 1.6)));
    } else {
      const r = R();
      if (r < 0.06 && d < 20) put(logS, x, z, R.range(0.6, 1.4), { sink: 0.05, minDepth: 2 });
      else if (r < 0.4) putRock(x, z, R.range(0.3, 1.4));
      else if (r < 0.7 && d < 14) cluster(x, z, 4, 3, (px, pz) => put(grassS, px, pz, R.range(0.5, 1)));
      else if (d < 20) put(pebbles, x, z, R.range(0.8, 1.5));
    }
  }

  // --- richer margins along the grounds' shore, where most swimmers enter ---
  for (let i = 0; i < 260; i++) {
    const x = R.range(-640, -230), z = R.range(70, 230), d = -F.bedAt(x, z);
    if (d < 1.6 || d > 24) continue;
    const patch = fbm2(x * 0.03, z * 0.03, 3, 77);
    if (patch > 0) cluster(x, z, R.int(6, 14), 3.5, (px, pz) => { const r = R(); put(d > 8 ? (r < 0.5 ? tallGrass : r < 0.8 ? kelpS2 : pondS) : r < 0.55 ? grassS : pondS, px, pz, R.range(0.6, 1.25) * (d < 3 ? 0.7 : 1), { minDepth: 1.2 }); });
    else if (patch < -0.1) { const s = R.range(0.5, 1.6); putRock(x, z, s); cluster(x, z, 4, 2.5, (px, pz) => putRock(px, pz, s * R.range(0.2, 0.5))); }
    else if (R() < 0.15) put(logS, x, z, R.range(0.6, 1.2), { sink: 0.05, minDepth: 2.5 });
  }

  // --- hand-placed scenery outside the submerged windows ---
  const wins = plan.windows.filter((w) => (w.tags || []).includes('underwater'));
  const hero = [];
  if (wins.length) {
    const b = ctx.mesh(20000); b.material('water_rock');
    const g = ctx.mesh(2000); g.material('water_glow');
    for (const w of wins) {
      const n = w.normal, s = [n[2], 0, -n[0]];
      const at = (o, l) => [w.pos[0] + n[0] * o + s[0] * l, w.pos[2] + n[2] * o + s[2] * l];
      const big = w.width > 3;
      // a crag rising into view
      for (let k = 0; k < 1; k++) {
        if (!big && R() < 0.4) continue;
        // the lane 6-17 m off the glass stays open for the squid's passage
        const [x, z] = at(R.range(20, 27), R.range(-4, 4)), y = ground(x, z);
        const top = w.pos[1] + R.range(-1, 5), hgt = top - y + 2, rad = R.range(2.6, 4.2);
        if (hgt < 2) continue;
        const seed = R.int(1, 999);
        b.color(1, 1, 1);
        blob(b, 4, (d) => {
          const t = d[1] * 0.5 + 0.5;
          let r = rad * (1.25 - t * 0.75) * (1 + fbm3(d[0] * 1.5, d[1] * 3, d[2] * 1.5, 4, seed) * 0.9);
          r *= 1 + 0.12 * Math.sin(t * 28 + seed);
          const yy = y - 2 + Math.pow(t, 0.8) * hgt;
          const hr = Math.sqrt(Math.max(0, 1 - d[1] * d[1])) ;
          const k2 = hr > 1e-4 ? Math.min(1.6, 0.55 / Math.max(hr, 0.3) + 0.45) : 0;
          return [x + d[0] * r * k2 + t * 1.2, yy, z + d[2] * r * k2];
        }, (p) => b.ao(0.5 + 0.5 * clamp((p[1] - y) / hgt, 0, 1)));
        b.ao(1);
        for (let i = 0; i < 3; i++) { const a = R() * 6.28; put(R() < 0.5 ? kelpS2 : tallGrass, x + Math.cos(a) * (rad + 1), z + Math.sin(a) * (rad + 1), R.range(1, 1.6)); }
        for (let i = 0; i < 6; i++) { const a = R() * 6.28, yy = top - R.range(0.5, 5); g.color(0.8, 1, 0.9); g.sphere(x + 1 + Math.cos(a) * rad * 0.75, yy, z + Math.sin(a) * rad * 0.75, R.range(0.04, 0.09), 6, 4); }
      }
      for (let k = 0; k < 4; k++) { const side = k % 2 ? 1 : -1; const [x, z] = at(R.range(6, 24), side * R.range(1.5, 4)); const y = ground(x, z); put(kelpS, x, z, clamp((w.pos[1] + R.range(-2, 5) - y) / 12, 0.6, 1.6)); }
      for (let k = 0; k < 4; k++) { const [x, z] = at(R.range(2, 10), R.range(-3, 3)); putRock(x, z, R.range(0.8, 2.5)); }
      // ledge under the sill
      const [lx, lz] = at(3.6, 0); const ly = ground(lx, lz);
      rock(b, R, 3, { at: [lx, w.sill - 4.2, lz], scale: [w.width * 0.9, 1.8, 2.2], sy: 1, sz: 1 });
      rock(b, R, 2, { at: [lx, (ly + w.sill) / 2 - 3, lz], scale: [w.width, Math.max(1, (w.sill - ly) / 2 - 1), 2.2], sy: 1, sz: 1 });
      for (let k = 0; k < 3; k++) { const [x, z] = at(R.range(3.2, 4.4), R.range(-1.5, 1.5)); put(k ? grassS : glowS, x, z, R.range(0.8, 1.4), { y: w.sill - 3.2 - R() * 0.5 }); }
    }
    hero.push(scene.add(b, { name: 'water.windowCrags', castShadow: false, layers: 'noReflect', maxDistance: 160 }));
    hero.push(scene.add(g, { name: 'water.windowGlow', castShadow: false, layers: 'noReflect', maxDistance: 120 }));
  }

  // --- village & lair ---
  const api = { put, putRock, cluster, ground, sets: { kelpS, kelpS2, grassS, tallGrass, pondS, glowS, pebbles, logS, cropA, cropB, cropC }, R };
  let V = null;
  if (village) { V = buildVillage(ctx, W, village, api); hero.push(...V.batches); W.village = { x: village.center[0], z: village.center[1], r: village.radius * 0.6, y: ground(village.center[0], village.center[1]) }; }
  const lair = zones.find((z) => z.kind === 'lair');
  if (lair) {
    const b = ctx.mesh(20000); b.material('water_rock');
    const [cx, cz] = lair.center;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * 6.283 + R() * 0.3; if (Math.sin(a) > 0.75) continue;
      const d = R.range(38, 55), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = R.range(6, 14);
      rock(b, R, 3, { at: [x, ground(x, z) - 1, z], scale: [s, s * R.range(1, 2), s], yaw: R() * 6, sy: 1, sz: 0.8 });
    }
    b.material('water_bone');
    // ribs of something enormous
    const bx = cx + 8, bz = cz - 6, by = ground(bx, bz);
    for (let i = 0; i < 9; i++) for (const sd of [-1, 1]) {
      const r = 5 * Math.sin((i / 10 + 0.15) * Math.PI) + 1.5, x = bx + i * 2.2 - 9;
      if (R() < 0.2) continue;
      const pts = []; for (let k = 0; k <= 8; k++) { const t = (k / 8) * (R() < 2 ? 2.3 : 2); pts.push([x + k * 0.12, by + Math.sin(t) * r * 1.2 - 0.3 + (k > 4 ? 0 : 0), bz + sd * (1 - Math.cos(t)) * r * 0.7]); }
      sweep(b, pts, circle(0.28, 6), { smooth: true, scale: (t) => 1 - t * 0.7 });
    }
    for (let i = 0; i < 14; i++) stone(b, [bx - 12 + i * 1.8, by + 0.1, bz], [0.6, 0.5, 0.6], { sub: 1, seed: i, yaw: R() });
    hero.push(scene.add(b, { name: 'water.lair', castShadow: false, layers: 'noReflect', maxDistance: 200 }));
  }

  const batches = [...hero];
  let total = 0;
  for (const s of sets) {
    if (!s.list.length) continue;
    total += s.list.length;
    batches.push(scene.addInstances(s.l, { name: 'water.' + s.name, instances: s.list, castShadow: false, layers: 'noReflect', ...s.o }));
  }
  let shown = true;
  const show = (v) => { if (v === shown) return; shown = v; for (const b of batches) b.visible = v; };
  W.hooks.push(() => {
    const y = ctx.camera.position[1] - W.level;
    show(y < 25);
    V?.update(y < 2);
  });
  return { total, batches, show, village: V };
}
