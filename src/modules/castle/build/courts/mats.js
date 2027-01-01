// Courtyard-specific surfaces: foliage, straw, cloth, loose ground and running water.
// Registered at runtime; without a GPU context stock castle materials stand in.
import { matId } from '../../core/geo.js';

const FALLBACK = {
  leaf: 'cloth_plain', spray: 'cloth_plain', bloom: 'cloth_plain', paint: 'cloth_plain', straw: 'cloth_plain',
  jet: 'ice', foam: 'ice', mist: 'ice', sand: 'soil', gravel: 'soil', earth: 'soil', lawn: 'turf',
  slab: 'carved', basin: 'carved', sett: 'setts', flag: 'flags', pane: 'leadwork', hedge: 'cloth_plain',
};

const HELP = /* wgsl */`
fn ctProj(p: vec3f, n: vec3f) -> vec2f {
  let a = abs(n);
  if (a.y > a.x && a.y > a.z) { return p.xz; }
  if (a.x > a.z) { return p.zy; }
  return p.xy;
}
// x: distance to centre, y: edge, z: hash, w: second hash. Returns offset in ctOff.
var<private> ctOff: vec2f;
fn ctCell(p: vec2f) -> vec4f {
  let i = floor(p); let f = fract(p);
  var d1 = 8.0; var d2 = 8.0; var id = vec2f(0.0); var o1 = vec2f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let h = hash22(i + g); let r = g + 0.15 + h * 0.7 - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = i + g; o1 = r; } else if (d < d2) { d2 = d; }
  } }
  ctOff = o1;
  return vec4f(sqrt(d1), sqrt(d2) - sqrt(d1), hash12(id + 7.7), hash12(id + 3.1));
}
// Falling droplets in lanes: q.x across in lanes, q.y along in cells. keep = share of filled cells.
fn ctDrops(q: vec2f, sd: f32, keep: f32) -> f32 {
  let lane = floor(q.x);
  let lh = hash12(vec2f(lane, sd));
  let y = q.y * (0.8 + lh * 0.4) + lh * 17.0;
  let cell = vec2f(lane + sd * 31.0, floor(y));
  let h = hash22(cell); let h3 = hash12(cell + 5.3);
  let f = vec2f(fract(q.x) - 0.5 - (h.x - 0.5) * 0.4, fract(y) - 0.5 - (h.y - 0.5) * 0.3);
  let len = 0.14 + 0.2 * h.x;
  let d = length(vec2f(f.x / 0.3, f.y / len));
  return (1.0 - smoothstep(0.3, 1.0, d)) * step(h3, keep) * (0.6 + 0.4 * h.y);
}
fn ctPert(n: vec3f, g: vec2f) -> vec3f {
  let a = abs(n);
  var t = vec3f(1.0, 0.0, 0.0); var b = vec3f(0.0, 1.0, 0.0);
  if (a.y > a.x && a.y > a.z) { b = vec3f(0.0, 0.0, 1.0); } else if (a.x > a.z) { t = vec3f(0.0, 0.0, 1.0); }
  let q = t * g.x + b * g.y;
  return normalize(n + q - n * dot(q, n));
}
`;

const BODY = /* wgsl */`
  let m = si.mat;
  let kind = u32(m.params.x + 0.5);
  let P = si.worldPos;
  let tint = si.color.rgb * 1.25;
  let base = m.baseColor.rgb * tint;
  let t = world.time.x;
  switch (kind) {
    case 0u: { // massed foliage
      let sc = m.params.y;
      let q = ctProj(P + si.instOrigin * 0.37, si.normal) * sc;
      let fade = detailFade(si, 0.5 / sc);
      let big = tnoise3(P * 0.21);
      var col = base * (0.72 + 0.56 * big.r);
      var n = si.normal; var ao = 0.85;
      // coarser clumps keep distant foliage from reading as smooth plastic
      let mid = tnoise(q / sc * 0.9 + 0.37);
      let mf = detailFade(si, 0.25);
      col *= mix(1.0, 0.7 + 0.6 * mid.r, mf);
      n = ctPert(n, (mid.gb - 0.5) * 0.9 * mf);
      ao = mix(0.85, 0.65 + 0.35 * mid.r, mf);
      if (fade > 0.0) {
        let c = ctCell(q * vec2f(1.0, 1.35) + (big.gb - 0.5) * 3.0);
        let o = ctOff;
        let c2 = ctCell(q * 0.43 + 11.0);
        let o2 = ctOff;
        let lf = smoothstep(0.0, 0.35, c.y);
        let cl = smoothstep(0.0, 0.5, c2.y);
        let v = mix(0.45, 1.25, lf) * (0.7 + 0.6 * c.z) * mix(0.7, 1.1, cl);
        col *= mix(0.85, v, fade);
        col = mix(col, col * vec3f(1.25, 1.1, 0.7), step(0.8, c.w) * fade);
        n = ctPert(n, (-o * 1.1 * lf - o2 * 0.6) * fade);
        ao = mix(ao, mix(0.45, 1.0, lf * mix(0.6, 1.0, cl)), fade);
      } else { col *= 0.85; }
      (*s).albedo = col; (*s).normal = n; (*s).ao *= ao; (*s).roughness = 0.72; (*s).height = ao;
    }
    case 1u: { // cut-out leaf spray on a card; uv 0..1, user.x = seed
      let uv = si.uv; let seed = si.user.x;
      let d = length(uv - 0.5) * 2.0;
      let n0 = m.params.y;
      let g = uv * n0 + seed * 17.0;
      let i = floor(g); let f = fract(g);
      var best = 0.0; var id = 0.0; var along = 0.0; var side = 0.0;
      for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
        let cc = vec2f(f32(x), f32(y)); let h = hash22(i + cc);
        let ctr = cc + 0.2 + h * 0.6;
        let r = f - ctr;
        let a = h.x * 6.283 + h.y * 3.0; let ca = cos(a); let sa = sin(a);
        let l = vec2f(r.x * ca + r.y * sa, -r.x * sa + r.y * ca);
        let len = 0.75 + h.y * 0.45;
        let u = l.x / len;
        let w = m.params.z * max(1.0 - u * u, 0.0);
        let e = 1.0 - abs(l.y) / max(w, 1e-3);
        let rad = length((i + ctr - seed * 17.0) / n0 - 0.5) * 2.0;
        if (e > 0.0 && rad < 0.85 && h.x + 0.01 > id) { best = e; id = h.x + 0.01; along = u; side = l.y; }
      } }
      let far = saturate1(si.footprint * n0 * 2.5 - 0.6);
      (*s).alpha = mix(select(0.0, 1.0, best > 0.0), select(0.0, 1.0, d < 0.72), step(0.5, far));
      var col = base * (0.65 + 0.7 * fract(id * 7.3)) * (0.85 + 0.3 * along);
      col *= 1.0 - 0.15 * (1.0 - smoothstep(0.0, 0.04, abs(side)));
      (*s).albedo = mix(col, base * 0.95, far);
      // keep the canopy normal on both faces
      var n = select(-si.normal, si.normal, si.frontFacing);
      n = normalize(n + (hash33(vec3f(id * 91.0, seed, 1.0)) - 0.5) * 0.7 * (1.0 - far));
      (*s).normal = n; (*s).roughness = 0.7; (*s).height = id;
    }
    case 2u: { // single leaf or petal; uv.x across -1..1, uv.y along
      let rib = 1.0 - smoothstep(0.0, 0.12, abs(si.uv.x));
      let nz = tnoise(P.xz * 0.7 + P.y).r;
      (*s).albedo = base * (0.75 + 0.4 * saturate1(si.uv.y)) * (0.85 + 0.3 * nz) * (1.0 + rib * 0.2);
      (*s).normal = select(normalize(mix(-si.normal, si.normal, 0.35)), si.normal, si.frontFacing);
      (*s).roughness = 0.65;
    }
    case 3u: { // matte painted or woven surface
      let q = ctProj(P, si.normal);
      let a = tnoise(q * 0.9); let b = tnoise(q * 5.0);
      let fade = detailFade(si, 0.01);
      let weave = (sin(q.x * 700.0) * sin(q.y * 700.0)) * detailFade(si, 0.006);
      (*s).albedo = base * (0.82 + 0.36 * a.r) * mix(1.0, 0.9 + 0.2 * b.g, fade) * (1.0 + weave * 0.08);
      (*s).normal = ctPert(si.normal, (b.rg - 0.5) * 0.5 * fade);
      (*s).roughness = m.pbr.x;
    }
    case 4u: { // straw
      let q = ctProj(P, si.normal);
      let a = tnoise(q * 0.5);
      let fade = detailFade(si, 0.02);
      let w = (a.rg - 0.5) * 0.6;
      let s1 = tnoise(vec2f(q.x * 9.0 + q.y * 2.0, q.y * 0.6) + w).r;
      let s2 = tnoise(vec2f(q.x * 7.0 - q.y * 3.0, q.y * 0.5 + 0.3) + w).g;
      let s3 = vnoise2(vec2f(q.x * 160.0 + q.y * 40.0, q.y * 9.0));
      let v = mix(0.5, s1 * 0.4 + s2 * 0.3 + s3 * 0.3, fade);
      (*s).albedo = mix(m.color2.rgb * tint, base, saturate1(v * 1.8 - 0.4)) * (0.8 + 0.4 * a.r);
      (*s).normal = ctPert(si.normal, vec2f((s1 - s2) * 1.5, (s3 - 0.5) * 0.6) * fade);
      (*s).ao *= mix(1.0, 0.6 + 0.6 * v, fade);
    }
    case 5u: { // falling water; uv.x across -1..1, uv.y metres along, user.x = progress 0..1, user.y = seed (+2 for a veil, uv.x in metres)
      let pr = si.user.x; let veil = si.user.y > 1.5; let sd = floor(fract(si.user.y) * 97.0);
      let flow = si.uv.y - t * 2.6;
      let fade = 1.0 - smoothstep(0.02, 0.06, si.dist * 2.0 * view.camFwd.w * view.viewport.w);
      var al = 0.0; var white = 0.5; var jit = 0.0;
      if (veil) {
        let x = si.uv.x;
        // uneven runs of spill along the rim
        let run = smoothstep(0.45, 0.75, vnoise2(vec2f(x * 1.6 + sd, 3.0)) * 0.75 + vnoise2(vec2f(x * 5.0 + sd, 9.0)) * 0.3);
        let lane = hash12(vec2f(floor(x * 22.0), sd + 4.0));
        let reach = 0.25 + 0.75 * lane * (0.4 + 0.6 * run);
        let thread = smoothstep(0.5, 0.9, vnoise2(vec2f(x * 22.0 + sd, flow * 1.5))) * (1.0 - smoothstep(reach * 0.5, reach, pr));
        let dr = ctDrops(vec2f(x * 16.0, flow * 4.0), sd, 0.5) * (1.0 - smoothstep(reach, reach + 0.3, pr));
        al = mix(run * 0.12 * (1.0 - pr), run * (thread * 0.45 + dr * 0.6), fade);
        white = 0.4 + dr * 0.5; jit = lane - 0.5;
      } else {
        let brk = smoothstep(0.0, 0.35, pr);
        let wob = (vnoise2(vec2f(flow * 2.5, sd)) - 0.5) * 0.5 * brk;
        let x = si.uv.x + wob;
        let env = 1.0 - smoothstep(0.1, 1.0, abs(x));
        let core = 1.0 - smoothstep(0.0, 0.7, abs(x));
        let thread = smoothstep(0.45, 0.85, vnoise2(vec2f(x * 4.0 + sd, flow * 2.2)));
        let pulse = 0.3 + 0.9 * vnoise2(vec2f(sd + 2.0, flow * 6.0));
        let d1 = ctDrops(vec2f(x * 2.2, flow * 3.5), sd, 0.8);
        let d2 = ctDrops(vec2f(x * 3.2 + 0.5, flow * 5.0), sd + 11.0, 0.55);
        let drops = max(d1, d2 * 0.8);
        let body = core * (0.45 + 0.4 * thread) * pulse;
        let torn = env * (drops * 1.3 + thread * core * 0.45 * pulse + 0.1 * pulse);
        al = mix(body, mix(env * 0.35, torn, fade), brk);
        white = saturate1(0.3 + brk * 0.3 + drops * 0.5 + thread * 0.2); jit = thread - 0.5;
      }
      al *= smoothstep(0.0, 0.06, pr + 0.02);
      (*s).normal = normalize(si.V + vec3f(jit * 0.4, 0.5, -jit * 0.4));
      (*s).albedo = mix(vec3f(0.25, 0.3, 0.32), vec3f(0.62, 0.67, 0.69), white);
      (*s).alpha = clamp(al * 0.85 * m.baseColor.a, 0.0, 0.75);
      (*s).roughness = 0.7; (*s).specular = 0.1; (*s).translucency = 0.3;
    }
    case 6u: { // splash foam and ripples; uv centred, radius 1
      let r = length(si.uv); let sd = si.user.y * 7.0;
      let ang = atan2(si.uv.y, si.uv.x);
      let a = tnoise(si.uv * 0.8 + vec2f(sd, t * 0.15)).r;
      let b = tnoise(vec2f(ang * 0.6 + sd, r * 0.8 - t * 0.5)).g;
      let core = (1.0 - smoothstep(0.05, 0.45 + a * 0.3, r)) * smoothstep(0.3, 0.7, a * 0.6 + b * 0.6);
      let ring = pow(saturate1(sin(r * 26.0 - t * 7.0 + a * 3.0) * 0.5 + 0.5), 6.0) * (1.0 - smoothstep(0.3, 1.0, r)) * smoothstep(0.15, 0.35, r);
      (*s).normal = normalize(si.V + vec3f(0.0, 0.8, 0.0));
      (*s).albedo = vec3f(0.6, 0.65, 0.67);
      (*s).alpha = saturate1(core * 0.65 + ring * 0.22 * (0.4 + b)) * (1.0 - smoothstep(0.8, 1.0, r)) * m.baseColor.a;
      (*s).roughness = 0.8; (*s).specular = 0.1; (*s).translucency = 0.4;
    }
    case 9u: { // rising spray where a stream lands; uv.x -1..1, uv.y 0..1 up
      let sd = si.user.y * 11.0;
      let q = vec2f(si.uv.x, si.uv.y);
      let a = vnoise2(vec2f(q.x * 3.0 + sd, q.y * 3.0 - t * 2.5));
      let b = ctDrops(vec2f(q.x * 6.0, q.y * 3.0 - t * 5.0), floor(sd), 0.6);
      let env = (1.0 - smoothstep(0.1, 1.0, length(vec2f(q.x, q.y * 1.1)))) * smoothstep(0.0, 0.1, q.y);
      (*s).normal = normalize(si.V + vec3f(0.0, 0.6, 0.0));
      (*s).albedo = vec3f(0.55, 0.6, 0.62);
      (*s).alpha = saturate1(env * (smoothstep(0.3, 0.8, a) * 0.5 + b * 0.8)) * 0.5 * m.baseColor.a;
      (*s).roughness = 0.8; (*s).specular = 0.1; (*s).translucency = 0.3;
    }
    case 7u: { // loose ground: sand, gravel, earth
      let q = P.xz;
      let a = tnoise(q * 0.045); let b = tnoise(q * 0.23 + 0.3); let c = tnoise(q * 1.7);
      let fade = detailFade(si, 0.03);
      var col = mix(m.color2.rgb, m.baseColor.rgb, saturate1((a.r - 0.5) * 2.0 + 0.5 + (b.g - 0.5) * 1.2)) * tint;
      col *= mix(1.0, 0.8 + 0.4 * c.r, fade);
      var g = (b.rg - 0.5) * 0.25 + (c.rg - 0.5) * 0.6 * fade;
      var h = c.r;
      if (m.params.y > 0.0) {
        let f2 = detailFade(si, 0.6 / m.params.y);
        if (f2 > 0.0) {
          let v = ctCell(q * m.params.y);
          let e = smoothstep(0.02, 0.3, v.y);
          col *= mix(0.9, mix(0.55, 0.8 + 0.5 * v.z, e), f2);
          g += -ctOff * 1.2 * f2 * e; h = mix(h, e, f2);
        } else { col *= 0.9; }
      }
      // trodden and damp patches
      col *= 1.0 - smoothstep(0.55, 0.75, b.r) * 0.18 * m.params.z;
      (*s).albedo = col; (*s).normal = normalize(si.normal + vec3f(g.x, 0.0, g.y)); (*s).height = h; (*s).cavity = 1.0 - h;
    }
    case 8u: { // mown lawn
      let q = P.xz;
      let a = tnoise(q * 0.05); let b = tnoise(q * 0.4); let c = tnoise(q * 2.3);
      let fade = detailFade(si, 0.025);
      var col = mix(m.color2.rgb, m.baseColor.rgb, saturate1((a.r - 0.5) * 1.8 + 0.55 + (b.g - 0.5) * 0.9));
      col = mix(col, col * vec3f(1.3, 1.1, 0.75), smoothstep(0.55, 0.8, b.r) * 0.5);
      let bl = vnoise2(q * vec2f(90.0, 70.0)) * 0.5 + vnoise2(rot2(1.1) * q * 60.0) * 0.5;
      col *= mix(1.0, 0.6 + 0.8 * bl, fade) * (0.85 + 0.3 * c.r);
      col = mix(col, col * vec3f(1.35, 1.0, 0.6), world.seasonW.z * 0.6);
      col = mix(col, vec3f(luminance(col)) * vec3f(1.1, 1.0, 0.8), world.seasonW.w * 0.5);
      (*s).albedo = col * tint;
      (*s).normal = normalize(si.normal + vec3f(c.r - 0.5, 0.0, c.g - 0.5) * 0.7 * fade);
      (*s).height = c.r;
    }
    default: {}
  }
`;

let MAP = {};
/** Resolve a courtyard material to an id. */
export const M = (n) => MAP[n] ?? matId(FALLBACK[n] || n);
export const hasCustom = () => MAP.spray !== undefined;

export function setupMaterials(C) {
  MAP = {};
  const lib = C.ctx?.materials;
  if (!lib?.get || !lib.register || !lib.registerFunction) return;
  try {
    const src = (n) => lib.get(matId(n))?.def;
    if (!src('flags')?.shader) return;
    lib.registerFunction('castle_court', BODY, HELP)?.catch?.(() => {});
    const fn = 'castle_court';
    const R = (n, d) => { MAP[n] = lib.register('castle_court_' + n, { fn, ...d }); };
    const grey = { color: [0.5, 0.5, 0.5], color2: [0.4, 0.4, 0.4] };
    R('leaf', { ...grey, params: [0, 16, 0, 0], roughness: 0.72, specular: 0.3, translucency: 0.35, foliage: true, season: 0.25, snow: 0.8 });
    R('hedge', { ...grey, params: [0, 20, 0, 0], roughness: 0.75, specular: 0.3, translucency: 0.25, foliage: true, season: 0.08, snow: 0.9 });
    R('spray', { ...grey, params: [1, 5, 0.36, 0], renderClass: 'cutout', doubleSided: true, alphaCutoff: 0.5, roughness: 0.7, specular: 0.3, translucency: 0.5, foliage: true, season: 0.2, snow: 0.6 });
    R('bloom', { ...grey, params: [2, 0, 0, 0], doubleSided: true, roughness: 0.65, specular: 0.3, translucency: 0.5, foliage: true, season: 0, snow: 0.4 });
    R('paint', { ...grey, params: [3, 0, 0, 0], roughness: 0.88, specular: 0.3 });
    R('straw', { color: [0.62, 0.6, 0.55], color2: [0.3, 0.27, 0.22], params: [4, 0, 0, 0], roughness: 0.9, specular: 0.3 });
    R('jet', { color: [0.6, 0.65, 0.68], opacity: 0.95, params: [5, 0, 0, 0], renderClass: 'transparent', doubleSided: true, roughness: 0.6, snow: 0, wet: 0, castShadow: false });
    R('mist', { color: [0.7, 0.74, 0.75], opacity: 0.9, params: [9, 0, 0, 0], renderClass: 'transparent', doubleSided: true, roughness: 0.8, snow: 0, wet: 0, castShadow: false });
    R('foam', { color: [0.7, 0.74, 0.75], opacity: 0.9, params: [6, 0, 0, 0], renderClass: 'transparent', roughness: 0.5, snow: 0, wet: 0, castShadow: false });
    R('sand', { color: [0.25, 0.205, 0.145], color2: [0.17, 0.14, 0.1], params: [7, 0, 1, 0], roughness: 0.95, specular: 0.3 });
    R('gravel', { color: [0.2, 0.185, 0.16], color2: [0.13, 0.12, 0.105], params: [7, 28, 0.6, 0], roughness: 0.92, specular: 0.3 });
    R('earth', { color: [0.085, 0.064, 0.045], color2: [0.05, 0.038, 0.028], params: [7, 18, 0.8, 0], roughness: 0.95, specular: 0.3 });
    R('lawn', { color: [0.075, 0.115, 0.03], color2: [0.042, 0.07, 0.02], params: [8, 0, 0, 0], roughness: 0.93, specular: 0.3, foliage: true });
    // variants of castle stone for individually laid pavers
    const V = (n, b, d) => { const s = src(b); if (s) MAP[n] = lib.register('castle_court_' + n, { ...s, ...d(s) }); };
    V('slab', 'carved', () => ({ color: [0.2, 0.194, 0.182], color2: [0.15, 0.147, 0.14], roughness: 0.74, bump: 0.8, params: [0, 0, 0.12, 0.8], params2: [0.15, 0.12, 0.3, 0.1] }));
    V('basin', 'carved', () => ({ color: [0.225, 0.222, 0.215], color2: [0.175, 0.175, 0.172], roughness: 0.62, params: [0, 0, 0.1, 0.6], params2: [0.05, 0.12, 0.5, 0] }));
    V('flag', 'flags', (s) => ({ params2: [0.15, 0.14, 0.5, 0.2] }));
    V('sett', 'setts', (s) => ({ params2: [0.1, 0.16, 0.5, 0.15] }));
    MAP.pane = lib.register('castle_court_pane', { color: [0.03, 0.04, 0.04], color2: [0.06, 0.07, 0.065], pattern: 'noise', roughness: 0.12, specular: 0.6, bump: 0.2, scale: 0.5 });
  } catch (e) { console.warn('[castle] court materials unavailable', e); }
}
