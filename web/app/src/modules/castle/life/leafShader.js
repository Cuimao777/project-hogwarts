// WGSL for ivy foliage, hanging curtains and stems.
import { LIFE_WGSL, f } from './util.js';
import { ATLAS, LAYER, MAT_SIZE, SPRAY, TWIG, STRIP_W, STRIP_H, RELIEF } from './leafAtlas.js';

export const TILE = 2.0;
export const LODS = [12, 30, 80, 1600];
export const CLUMPS = 4;            // clumps per tile side
export const E_MAT = 0, E_LEAF = 1, E_CARD = 2, E_STEM = 3, E_SLEAF = 4, E_SCARD = 5, E_SSTEM = 6, E_TWIG = 7;
const S_MAT = 0, S_CARD = 2, S_STEM = 3, S_STRIP = 4, S_TWIG = 5;
export const CHUNK = 8;             // points per stem chunk
export const TWIGS = 4;             // twig sprays per instance
export const SEG = 2.0;             // metres per curtain segment
export const SUBS = 3;              // strands per bunch
export const BUNCH = 2 + SUBS;      // vec4 per bunch
const REL = 7.3;                    // metres per relief tile

export const IVY_CODE = LIFE_WGSL + /* wgsl */`
@group(3) @binding(0) var castleIvyA: texture_2d_array<f32>;
@group(3) @binding(1) var castleIvyB: texture_2d_array<f32>;
@group(3) @binding(2) var castleIvyMask: texture_2d<f32>;
@group(3) @binding(3) var<storage, read> castleIvyD: array<vec4f>;
@group(3) @binding(4) var castleIvySmp: sampler;
@group(3) @binding(5) var castleIvyR: texture_2d_array<f32>;

// site record: [0] mask origin.xy, scale.zw  [1] w, h, radius, flags  [2] seed, clearance over masonry relief
struct CastleIvySite { m: vec4f, size: vec2f, radius: f32, creep: bool, hang: bool, wrap: bool, seed: f32, lift: f32 };
fn castleIvy_site(i: u32) -> CastleIvySite {
  var S: CastleIvySite;
  S.m = castleIvyD[i * 4u]; let b = castleIvyD[i * 4u + 1u]; let c = castleIvyD[i * 4u + 2u];
  S.size = b.xy; S.radius = b.z; let fl = u32(b.w + 0.5);
  S.creep = (fl & 1u) != 0u; S.hang = (fl & 2u) != 0u; S.wrap = (fl & 4u) != 0u;
  S.seed = c.x; S.lift = c.y;
  return S;
}
// r coverage, g thickness, b clearance to openings (m), a variation
fn castleIvy_mask(S: CastleIvySite, p: vec2f) -> vec4f {
  var q = p;
  if (S.wrap) { q.x = q.x - S.size.x * floor(q.x / S.size.x); }
  let c = clamp(q, vec2f(0.0), S.size);
  var m = textureSampleLevel(castleIvyMask, linearClamp, S.m.xy + c * S.m.zw, 0.0);
  let o = max(max(-q.x, q.x - S.size.x), max(-q.y - select(0.4, 0.0, S.hang), q.y - S.size.y));
  m.r *= 1.0 - smoothstep(0.0, 0.12, o);
  if (o > 0.0) { m.g *= 1.0 - smoothstep(0.0, 0.6, o); }
  return m;
}
// relief: layer 0 = height, rank, noise, fine ; layer 1 = normal.xy, openness, broad
fn castleIvy_rel(S: CastleIvySite, p: vec2f, l: i32, lod: f32) -> vec4f {
  return textureSampleLevel(castleIvyR, castleIvySmp, vec2f(p.x, -p.y) / ${f(REL)} + vec2f(S.seed * 5.31, S.seed * 2.17), l, lod);
}
// x creeper leaf amount, y autumn colour, z spring freshness, w winter
fn castleIvy_season() -> vec4f {
  let p = world.season.x;
  let amt = max(smoothstep(0.02, 0.16, p) * (1.0 - smoothstep(0.67, 0.80, p)), 0.06);
  let aut = smoothstep(0.50, 0.60, p) * (1.0 - smoothstep(0.95, 1.0, p));
  let spr = smoothstep(0.02, 0.1, p) * (1.0 - smoothstep(0.16, 0.3, p));
  return vec4f(amt, aut, spr, world.seasonW.w);
}
// fraction of creeper leaves still held at wall position p
fn castleIvy_keep(S: CastleIvySite, p: vec2f, amt: f32) -> f32 {
  if (!S.creep || amt > 0.99) { return 1.0; }
  let n = castleIvy_rel(S, p * 1.7 + 3.1, 0, 0.0);
  let thin = saturate1((amt - 0.15) * 1.5 - (n.b - 0.5) * 0.9 * (1.0 - amt));
  // a handful of stubborn pockets cling on through winter
  let pocket = smoothstep(0.91, 0.97, n.g) * 0.36;
  return max(thin, pocket);
}
fn castleIvy_hash(n: u32) -> vec4f {
  let a = uhash(n); let b = uhash(a ^ 0x9e3779b9u);
  return vec4f(f32(a & 0xffffu), f32(a >> 16u), f32(b & 0xffffu), f32(b >> 16u)) / 65535.0;
}
fn castleIvy_place(o: vec3f, X: vec3f, Z: vec3f, l: vec3f, radius: f32) -> vec3f {
  if (radius > 0.0) { let a = l.x / radius; let r = radius + l.z; return o + X * (sin(a) * r) + Z * (cos(a) * r - radius) + vec3f(0.0, l.y, 0.0); }
  return o + X * l.x + Z * l.z + vec3f(0.0, l.y, 0.0);
}
fn castleIvy_bend(X: vec3f, Z: vec3f, l: vec3f, x: f32, radius: f32) -> vec3f {
  var bx = X; var bz = Z;
  if (radius > 0.0) { let a = x / radius; let c = cos(a); let s = sin(a); bx = X * c - Z * s; bz = Z * c + X * s; }
  return bx * l.x + bz * l.z + vec3f(0.0, l.y, 0.0);
}
fn castleIvy_gust(p: vec3f) -> f32 {
  let t = world.time.x;
  return 0.55 + 0.45 * sin(t * 0.8 - dot(p.xz, world.wind.xy) * 0.35 + p.y * 0.2) * (0.7 + 0.3 * sin(t * 1.9 + p.x * 0.7));
}
// sway of a hanging strand, in the curtain's local frame (z outward, kept mostly positive)
fn castleIvy_hangSway(p: vec3f, drop: f32, w: vec2f, X: vec3f, Z: vec3f, ph: f32) -> vec3f {
  let t = world.time.x; let ws = min(length(w), 8.0);
  let a = max(drop, 0.0); let k = a * a / (a + 3.0) * 0.04;
  let q = dot(p.xz, vec2f(0.7, 0.7)) + ph;
  let g = 0.6 + 0.4 * sin(t * 0.6 + q * 0.3);
  let amp = 0.45 + ws * 0.3;
  let sx = dot(w, X.xz) * 0.3 * g + (sin(t * 1.05 + q) + 0.25 * sin(t * 2.3 + q * 3.1)) * amp;
  let sz = max(dot(w, Z.xz), 0.0) * 0.3 * g + (0.6 + 0.6 * cos(t * 0.85 + q * 1.3)) * amp * 0.6;
  return vec3f(sx, 0.0, sz) * k;
}
fn castleIvy_code(ty: u32, layer: u32, site: u32) -> f32 { return f32(ty + layer * 8u + site * 64u); }
fn castleIvy_px(worldPos: vec3f) -> f32 {
  let d = distance(worldPos, view.camPos.xyz);
  return select(d * 2.0 * view.camFwd.w * view.viewport.w, 0.012 + d * 0.0015, view.info.x == 3u);
}
fn castleIvy_lod(px: f32, tpm: f32) -> f32 { return max(0.0, log2(max(px * tpm, 1e-3))); }
// 0 = real self-shadowing up close, 1 = baked shading further out
fn castleIvy_baked(d: f32) -> f32 { return smoothstep(9.0, 22.0, d); }

struct CastleIvyFrag { a: vec4f, b: vec4f, alpha: f32, stem: f32, m: vec4f, lod: f32, rel: vec4f, relN: vec4f, tuv: vec2f };

// One coverage function shared by prepass, shadows and shading.
// color = (texels per metre, rnd, vary, param)   user = (code, keep | cut)
fn castleIvy_eval(uv: vec2f, color: vec4f, worldPos: vec3f, user: vec2f, full: bool) -> CastleIvyFrag {
  var F: CastleIvyFrag;
  let code = u32(user.x + 0.5); let ty = code & 7u; let layer = i32((code >> 3u) & 7u);
  F.alpha = 1.0; F.stem = 0.0; F.m = vec4f(1.0, 0.5, 1.0, 0.5); F.lod = 0.0; F.rel = vec4f(0.5); F.relN = vec4f(0.5, 0.5, 0.7, 0.5); F.tuv = uv;
  F.a = vec4f(0.5, 0.0, 0.5, 1.0); F.b = vec4f(0.5, 0.5, 1.0, 0.5);
  if (ty == ${S_STEM}u) { F.stem = 1.0; return F; }
  let px = castleIvy_px(worldPos);
  let lod = castleIvy_lod(px, color.x); F.lod = lod;

  if (ty == ${S_MAT}u) {
    let S = castleIvy_site(code >> 6u);
    F.alpha = 0.0;
    if (S.wrap && uv.x > S.size.x) { return F; }
    let m = castleIvy_mask(S, uv); F.m = m;
    let cov = m.r * smoothstep(0.03, 0.25, m.b) - user.y;
    if (cov < 0.02) { return F; }
    // up close the surviving winter leaves are real geometry only
    let keep = castleIvy_keep(S, uv, castleIvy_season().x) - select(0.0, 0.45, user.y > 0.2);
    if (keep < 0.02) { return F; }
    if (view.info.x == 3u) {
      // shadow maps only need the broad shape
      let rl0 = castleIvy_rel(S, uv, 0, 1.0);
      let thr0 = cov * 1.7;
      F.alpha = step(saturate1((rl0.g * 0.65 + rl0.a * 0.35 - 0.5) * 1.5 + 0.5) * 0.95, thr0) * step(rl0.a, keep * 1.001);
      return F;
    }
    let ml = min(lod, 8.0);
    let rl = castleIvy_lod(px, ${f(RELIEF / REL)});
    let thr = cov * 1.7;
    let farK = smoothstep(2.5, 5.0, ml);
    if (!full && thr >= 1.0 && keep > 0.999 && farK > 0.7) { F.alpha = 1.0; return F; }
    F.rel = castleIvy_rel(S, uv, 0, rl);
    // break up repetition by swapping between two offsets along a ragged boundary
    let sw = castleIvy_rel(S, uv * 0.61 + 11.0, 0, 2.0).b + (F.rel.a - 0.5) * 0.12;
    let tuv = vec2f(uv.x, -uv.y) / ${f(MAT_SIZE)} + vec2f(S.seed * 7.13, S.seed * 3.71) + select(vec2f(0.0), vec2f(0.43, 0.71), sw > 0.5);
    F.tuv = tuv;
    let A = textureSampleLevel(castleIvyA, castleIvySmp, tuv, layer, ml);
    F.a = A;
    let solid = max(step(0.5, A.a * (1.0 + ml * 0.2)), step(0.7, farK));
    if (solid < 0.5) { return F; }
    if (thr < 1.0 || keep < 0.999 || full) { F.b = textureSampleLevel(castleIvyB, castleIvySmp, tuv, layer, ml); }
    if (thr < 1.0) {
      let pr = saturate1(F.rel.g * 0.65 + F.rel.a * 0.35);
      let pr2 = saturate1((pr - 0.5) * 1.5 + 0.5);
      let rank = mix(mix(F.b.a, pr2, 0.55), pr2, farK);
      if (rank * 0.95 > thr) { return F; }
    }
    if (keep < 0.999) {
      let lr = mix(mix(fract(F.a.b * 7.31), F.b.a, 0.6), F.rel.a, farK);
      if (lr > keep) { return F; }
    }
    F.alpha = 1.0;
    if (full) { F.relN = castleIvy_rel(S, uv, 1, rl); }
    return F;
  }

  if (ty == ${S_TWIG}u) {
    let ml = min(lod, 5.0);
    F.a = textureSampleLevel(castleIvyA, linearClamp, uv, layer, ml);
    F.alpha = step(mix(0.4, 0.16, smoothstep(0.5, 4.0, ml)), F.a.a);
    F.stem = 1.0;
    return F;
  }

  let strip = ty == ${S_STRIP}u;
  let ml = min(lod, select(4.5, 5.0, strip));
  var A: vec4f;
  if (strip) { A = textureSampleLevel(castleIvyA, castleIvySmp, uv, layer, ml); } else { A = textureSampleLevel(castleIvyA, linearClamp, uv, layer, ml); }
  F.a = A;
  F.alpha = step(0.5, A.a * (1.0 + ml * select(0.16, 0.1, strip)));
  if (F.alpha > 0.5 && (full || user.y < 0.999)) {
    if (strip) { F.b = textureSampleLevel(castleIvyB, castleIvySmp, uv, layer, ml); } else { F.b = textureSampleLevel(castleIvyB, linearClamp, uv, layer, ml); }
    let farK = smoothstep(2.5, 4.5, ml);
    if (strip) { F.stem = (1.0 - step(0.06, A.b)) * (1.0 - farK); }
    if (user.y < 0.999 && F.stem < 0.5) {
      let cellr = textureSampleLevel(castleIvyR, castleIvySmp, uv * 3.0 + color.y, 0, 0.0).a;
      if (mix(F.b.a, cellr, farK) > user.y) { F.alpha = 0.0; }
    }
  }
  return F;
}

fn castleIvy_colour(creep: bool, rnd: f32, vary: f32, young: f32, val: f32, vein: f32, sea: vec4f) -> vec3f {
  var c: vec3f;
  let r2 = fract(rnd * 7.13 + 0.31);
  let k = saturate1(0.5 + (rnd - 0.5) * 0.7 + (vary - 0.5) * 1.1);
  if (!creep) {
    // evergreen ivy: deep green, fresher new growth, the odd yellowing leaf, slight winter bronzing
    c = mix(vec3f(0.022, 0.046, 0.012), vec3f(0.050, 0.082, 0.018), k);
    c = mix(c, vec3f(0.085, 0.130, 0.026), saturate1(young * (0.3 + 0.5 * r2) * (0.7 + 0.5 * sea.z)));
    c *= mix(vec3f(1.0), vec3f(1.15, 1.2, 0.9), sea.z);
    c = mix(c, vec3f(0.13, 0.11, 0.03), step(0.99, r2) * 0.7);
    c = mix(c, vec3f(0.050, 0.034, 0.026), sea.w * smoothstep(0.6, 1.0, vary * 0.6 + r2 * 0.5) * 0.5);
    c *= (1.0 - sea.w * 0.12) * (0.6 + 0.8 * val);
    c = mix(c, c * 1.4 + vec3f(0.022, 0.030, 0.012), vein * 0.5);
  } else {
    let g = mix(mix(vec3f(0.030, 0.062, 0.014), vec3f(0.062, 0.100, 0.022), k), vec3f(0.10, 0.14, 0.03), saturate1(young * 0.4 + sea.z * 0.4));
    // crimson and scarlet with burgundy depths and pockets of orange
    var red = mix(vec3f(0.13, 0.016, 0.016), vec3f(0.27, 0.035, 0.018), smoothstep(0.05, 0.6, k));
    red = mix(red, vec3f(0.32, 0.09, 0.02), smoothstep(0.75, 1.05, k));
    let turn = saturate1((sea.y * 1.6 - (1.0 - vary) * 0.5 - r2 * 0.3 + 0.15) * 2.5) * step(0.001, sea.y);
    c = mix(g, red, turn);
    c = mix(c, vec3f(0.11, 0.040, 0.022) * (0.6 + rnd * 0.8), smoothstep(0.3, 0.9, sea.w));
    c *= 0.6 + 0.8 * val;
    c = mix(c, c * 1.3 + vec3f(0.015, 0.012, 0.004), vein * 0.4);
  }
  return c;
}

fn castleIvy_avg(creep: bool, vary: f32, young: f32, sea: vec4f) -> vec3f {
  return (castleIvy_colour(creep, 0.25, vary, young, 0.5, 0.08, sea) + castleIvy_colour(creep, 0.75, vary, young, 0.5, 0.08, sea)) * 0.5;
}
// broad tendency for snow to settle at a point on the wall
fn castleIvy_snowField(S: CastleIvySite, wp: vec2f, rel: vec4f, relN: vec4f, rim: f32) -> f32 {
  let patchN = castleIvy_rel(S, wp * vec2f(1.3, 2.0) + 5.0, 0, 1.0).b;
  let fine = castleIvy_rel(S, wp * vec2f(0.7, 1.1) + 2.0, 0, 1.0).a;
  return (patchN - 0.6) * 0.75 + (fine - 0.5) * 0.6 + (rel.r - 0.45) * 0.7 + (relN.y - 0.5) * 0.9 + rim * 0.4;
}
fn castleIvy_snowFree(P: vec3f) -> f32 {
  let sn = textureSampleLevel(castleIvyR, castleIvySmp, vec2f(P.x + P.z, P.y) * 0.3, 0, 1.0);
  return (sn.b - 0.7) * 0.8 + (sn.a - 0.5) * 0.5;
}

// ---- shared clump layout so every LOD agrees on the silhouette ----
struct CastleClump { c: vec2f, r: f32, vis: f32, depth: f32, m: vec4f, keep: f32 };
fn castleIvy_clump(S: CastleIvySite, ctr: vec2f, ci: u32, tseed: u32, amt: f32) -> CastleClump {
  var C: CastleClump;
  let h = castleIvy_hash(ci * 7919u + tseed * 104729u + 13u);
  let n = ${CLUMPS}u; let cell = ${f(TILE / CLUMPS)};
  let g = vec2f(f32(ci % n), f32(ci / n));
  C.c = (g + 0.5 + (h.xy - 0.5) * 0.9) * cell - ${f(TILE / 2)};
  C.m = castleIvy_mask(S, ctr + C.c);
  C.vis = saturate1((C.m.r * 1.25 - h.z * 0.75 - 0.05) * 5.0) * step(0.1, C.m.b) * smoothstep(0.04, 0.12, C.m.g);
  if (S.wrap && ctr.x + C.c.x > S.size.x) { C.vis = 0.0; }
  C.depth = fract(h.w * 3.7 + h.x);
  C.r = cell * (0.66 + 0.3 * h.w) * mix(0.55, 1.0, smoothstep(0.1, 0.8, C.m.r));
  C.r = min(C.r, C.m.b * 0.9 + 0.08);
  C.keep = castleIvy_keep(S, ctr + C.c, amt);
  return C;
}
`;

export const IVY_ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  // single leaves: user = (-1, mip level)
  if (user.x < 0.0) { return step(0.5, textureSampleLevel(castleIvyA, linearClamp, uv, 0, user.y).a * (1.0 + user.y * 0.16)); }
  return castleIvy_eval(uv, color, worldPos, user, false).alpha;
}`;

export const IVY_VERT = /* wgsl */`
// Emit one folded leaf. c = stalk position in the local frame, ly0 toward the tip, face = preferred facing.
fn castleIvy_leaf(v: ptr<function, VertexData>, o: vec3f, X: vec3f, Z: vec3f, radius: f32, c: vec3f, ly0: vec3f, face: vec3f, roll: f32, size: f32, q: vec2f, flut: f32, sway: vec3f, minZ: f32, zK: f32, cell: f32, hang: bool, alb: vec3f, rnd: f32, ao: f32, snowF: f32) {
  var lx = normalize(cross(ly0, face));
  var ln = cross(lx, ly0);
  lx = lx * cos(roll) + ln * sin(roll); ln = cross(lx, ly0);
  let ly = normalize(ly0 + ln * flut);
  ln = normalize(cross(lx, ly));
  let lq = vec2f(q.x, q.y + 0.6);
  let fold = 0.12 - abs(q.x) * 0.2 - max(q.y, 0.0) * 0.18;
  var l = c + (lx * lq.x + ly * lq.y + ln * fold) * size;
  l.z = max(l.z, minZ) * zK + (1.0 - zK) * 0.01;
  let P = castleIvy_place(o, X, Z, l, radius) + sway;
  (*v).worldPos = P;
  let cc = vec2f(cell - 4.0 * floor(cell / 4.0), floor(cell / 4.0));
  (*v).uv = (cc + 0.5 + vec2f(q.x, -q.y) * 0.472) / 4.0;
  (*v).user = vec2f(-1.0, min(castleIvy_lod(castleIvy_px(P), ${f(ATLAS * 0.118)} / size), 5.5));
  if (view.info.x == 3u) { return; }
  let sn = normalize(ln + lx * q.x * 0.3 + ly * q.y * 0.15 + face * 0.45 + vec3f(0.0, 0.12, 0.0));
  let N = normalize(castleIvy_bend(X, Z, sn, c.x, radius));
  (*v).worldNormal = N;
  (*v).worldTangent = castleIvy_bend(X, Z, lx, c.x, radius);
  // everything constant across the leaf is settled here to keep the fragment path short
  let creep = cell > 7.5; let wet = world.weather2.x; let a = saturate1(ao);
  (*v).color = vec4f(alb * (1.0 - wet * 0.2) * mix(0.62, 1.0, a), mix(select(0.58, 0.66, creep) + (fract(rnd * 9.1) - 0.5) * 0.12, 0.38, wet * 0.8));
  (*v).extra = vec4f(a, select(select(0.2, 0.3, creep), 0.3, hang), 0.0, 0.0);
  let snow = world.weather2.y;
  var up = -9.0; var expo = 0.0;
  if (snow > 0.01) {
    // q.y = -1 at the stalk, which is usually on top
    up = snowF + (-q.y * 0.5 - 0.12) * 1.1 - 0.05 + (fract(rnd * 5.3) - 0.5) * 0.6 + (ao - 0.75) * 0.8 + N.y * 0.4 + (snow - 0.8) * 0.7 - select(0.0, 0.15, creep);
    expo = smoothstep(0.1, 0.5, snow) * mix(0.4, 1.0, skyExposure(o + Z * 1.0, Z));
  }
  (*v).localPos = vec3f(up, expo, 0.0);
}
// centre of one strand of a hanging bunch at a given drop
fn castleIvy_strand(B: vec4f, sub: vec4f, drop: f32) -> vec3f {
  let ph = sub.w * 6.283; let bp = B.w * 6.283;
  let g = min(drop, 1.5);
  let gather = 1.0 - 0.5 * smoothstep(1.0, 6.0, drop);
  let x = B.x + sub.x * gather + (sin(drop * 0.9 + bp) * 0.12 + sin(drop * 2.1 + ph) * 0.05 + sin(drop * 4.7 + ph * 2.0) * 0.015) * g;
  return vec3f(x, 0.0, sub.z + sin(drop * 1.3 + ph) * 0.03 * g);
}
fn castleIvy_tuft(drop: f32, s: f32) -> f32 { return 0.5 + 0.3 * sin(drop * 3.1 + s * 40.0) + 0.2 * sin(drop * 7.3 + s * 17.0); }

// vertex: pos, normal = aux params; uv = corner; user = (index, type + 8*lod)
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;
  let lp = (*v).localPos; let q = (*v).uv; let aux = (*v).localNormal;
  let idx = u32((*v).user.x + 0.5); let tc = u32((*v).user.y + 0.5);
  let ty = tc & 7u; let lodI = tc >> 3u;
  let o = (*v).origin;
  let t = world.time.x;
  let shadowV = view.info.x == 3u;
  let dist = distance(o, view.camPos.xyz);
  (*v).worldPos = o;
  (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0);
  (*v).color = vec4f(0.0);
  (*v).user = vec2f(castleIvy_code(${S_STEM}u, 0u, 0u), 0.0);
  (*v).localPos = vec3f(0.0);

  // ------------------------------------------------------------ woody stems and twig sprays
  if (ty == ${E_STEM}u || ty == ${E_TWIG}u) {
    let isTwig = ip.y < 0.0;
    if (isTwig != (ty == ${E_TWIG}u)) { return; }
    let base = u32(ip.x + 0.5); let site = u32(ip.z + 0.5);
    let fade = 1.0 - smoothstep(ip.w * 0.7, ip.w, dist);
    if (fade <= 0.0) { return; }
    if (isTwig) {
      // twig: [pos, angle] [normal.xz, size, seed]
      let amt = castleIvy_season().x;
      if (amt > 0.75 || f32(idx) >= -ip.y) { return; }
      let P = castleIvyD[base + idx * 2u]; let Q = castleIvyD[base + idx * 2u + 1u];
      let Z = vec3f(Q.x, 0.0, Q.y); let X = vec3f(Z.z, 0.0, -Z.x);
      let a = P.w - PI * 0.5;
      let up = X * -sin(a) + vec3f(0.0, cos(a), 0.0); let rt = X * cos(a) + vec3f(0.0, sin(a), 0.0);
      let sz = ${f(TWIG)} * Q.z * mix(0.5, 1.0, fade);
      (*v).worldPos = P.xyz + (rt * q.x * 0.5 + up * (q.y * 0.5 + 0.5 - 0.02)) * sz;
      (*v).worldNormal = normalize(Z + vec3f(0.0, 0.3, 0.0));
      (*v).worldTangent = rt;
      let cell = floor(Q.w * 3.999);
      let cc = vec2f(cell - 2.0 * floor(cell / 2.0), floor(cell / 2.0));
      let fx = select(q.x, -q.x, fract(Q.w * 9.7) > 0.5);
      (*v).uv = (cc + 0.5 + vec2f(fx, -q.y) * 0.5) / 2.0;
      (*v).user = vec2f(castleIvy_code(${S_TWIG}u, ${LAYER.twigs}u, site), 1.0);
      (*v).color = vec4f(${f(ATLAS / 2)} / sz, Q.w, 0.5, 0.0);
      (*v).extra = vec4f(0.85, 0.0, 0.0, 0.0);
      return;
    }
    let n = u32(ip.y + 0.5);
    let i = min(idx, n - 1u);
    let P = castleIvyD[base + i * 2u]; let Nn = castleIvyD[base + i * 2u + 1u];
    let Pa = castleIvyD[base + max(i, 1u) * 2u - 2u].xyz; let Pb = castleIvyD[base + min(i + 1u, n - 1u) * 2u].xyz;
    let T = normalize(Pb - Pa + vec3f(0.0, 1e-5, 0.0));
    let B = normalize(cross(T, Nn.xyz)); let N = cross(B, T);
    var r = P.w * fade;
    r = max(r, min(castleLife_px(dist) * 0.45, r * 2.0));
    (*v).worldPos = P.xyz + (B * q.x + N * q.y * 0.8) * r;
    (*v).worldNormal = normalize(B * q.x + N * (q.y + 0.15));
    (*v).worldTangent = T;
    (*v).uv = q;
    (*v).user = vec2f(castleIvy_code(${S_STEM}u, 0u, site), 1.0);
    (*v).color = vec4f(100.0, fract(f32(base) * 0.618), 0.5, 0.0);
    (*v).extra = vec4f(0.6 + 0.4 * saturate1(q.y), Nn.w, 0.0, 0.0);
    return;
  }

  let site = u32(ip.x + 0.5);
  let S = castleIvy_site(site);
  let X = (*v).model[0].xyz; let Z = (*v).model[2].xyz;
  let sp = select(0u, 1u, S.creep);
  let sea = castleIvy_season();
  let amt = select(1.0, sea.x, S.creep);
  let gainW = castleLife_vmat((*v).instIndex).params.x;
  let leafSize = select(0.085, 0.13, S.creep);

  // ------------------------------------------------------------ hanging curtains
  if (ty >= ${E_SLEAF}u) {
    // ip: site, bunch record, drop at segment start, seed
    // bunch: [x, len, depth, seed] [top, bush, vary, wall u] then per strand [dx, len, depth, seed]
    let bi = u32(ip.y + 0.5);
    let B = castleIvyD[bi]; let B2 = castleIvyD[bi + 1u];
    let d0 = ip.z;
    let w = castleLife_wind(o);
    let ws = min(length(w), 8.0);
    let ph = B.w * 6.283;
    var vary = B2.z;
    let keepC = select(1.0, max(saturate1((amt - 0.15) * 1.4), select(0.0, 0.3, fract(B.w * 7.7) > 0.75)), amt < 0.99);

    if (ty == ${E_SCARD}u) {
      let len = B.y;
      let tipStart = len - min(len, ${f(STRIP_H * 0.7)});
      var a0 = max(d0, B2.x); var a1 = min(d0 + ${f(SEG)}, len); var tip = false;
      if (lp.z < 0.5) { a1 = min(a1, tipStart); } else { a0 = max(a0, tipStart); tip = true; }
      if (a1 <= a0 + 0.01) { return; }
      if (keepC < 0.05 && shadowV) { return; }
      let drop = mix(a0, a1, lp.y);
      let c0 = castleIvy_strand(B, vec4f(0.0, len, B.z, B.w), drop);
      let yaw = (fract(B.w * 7.13) - 0.5) * 0.7 + aux.y;
      let ax = vec3f(cos(yaw), 0.0, sin(yaw));
      let sc = aux.x * (0.75 + 0.35 * B2.y) * mix(1.15, 0.85, drop / len);
      let c = vec3f(c0.x, -(drop - d0), c0.z + abs(aux.y) * 0.1) + ax * q.x * ${f(STRIP_W / 2)} * sc + castleIvy_hangSway(o, drop, w, X, Z, ph * 0.3) * gainW;
      (*v).worldPos = castleIvy_place(o, X, Z, c, S.radius);
      (*v).worldNormal = normalize(castleIvy_bend(X, Z, normalize(vec3f(-ax.z, 0.25, ax.x) + ax * q.x * 0.45), c0.x, S.radius));
      (*v).worldTangent = castleIvy_bend(X, Z, ax, c0.x, S.radius);
      let colI = floor(fract(B.w * 13.7 + aux.y * 0.37) * 2.0) + select(0.0, 2.0, tip);
      var vv = drop / ${f(STRIP_H)} + B.w;
      if (tip) { vv = min(1.0 - (len - drop) / ${f(STRIP_H)}, 0.995); }
      let flip = select(q.x, -q.x, fract(B.w * 5.9) > 0.5);
      (*v).uv = vec2f((colI + 0.5 + flip * 0.49) / 4.0, vv);
      (*v).user = vec2f(castleIvy_code(${S_STRIP}u, ${LAYER.strands}u + sp, site), keepC);
      vary = saturate1(vary + 0.2 * sin(drop * 1.3 + ph * 3.0));
      (*v).color = vec4f(${f(ATLAS / STRIP_H)}, B.w, vary, 0.0);
      (*v).extra = vec4f(mix(0.6, 0.95, smoothstep(0.0, 3.0, drop)) * (0.8 + 0.2 * fract(B.w * 3.7)) * select(1.0, 0.8, aux.y != 0.0), smoothstep(0.6, 1.0, drop / len) * 0.4, 0.0, 0.0);
      return;
    }

    let sub = castleIvyD[bi + 2u + u32(lp.x + 0.5)];
    let len = sub.y;
    if (len <= d0 + 0.05) { return; }
    if (ty == ${E_SSTEM}u) {
      let drop = mix(max(d0, B2.x), min(d0 + ${f(SEG)}, len), lp.y);
      let c0 = castleIvy_strand(B, sub, drop);
      let r = mix(0.009, 0.004, drop / len);
      let c = vec3f(c0.x + q.x * r, -(drop - d0), c0.z + q.x * r * 0.6) + castleIvy_hangSway(o, drop, w, X, Z, ph * 0.3) * gainW;
      (*v).worldPos = castleIvy_place(o, X, Z, c, S.radius);
      (*v).worldNormal = normalize(castleIvy_bend(X, Z, vec3f(q.x * 0.7, 0.2, 1.0), c0.x, S.radius));
      (*v).worldTangent = vec3f(0.0, 1.0, 0.0);
      (*v).user = vec2f(castleIvy_code(${S_STEM}u, 0u, site), 1.0);
      (*v).color = vec4f(100.0, sub.w, 0.5, 0.0);
      (*v).extra = vec4f(0.8, 0.3, 0.0, 0.0);
      return;
    }
    let hs = castleIvy_hash(idx * 3571u + u32(sub.w * 65535.0) * 7u + u32(d0 * 10.0) * 131u);
    let drop = d0 + (lp.y + hs.x * 0.9) / lp.z * ${f(SEG)};
    if (drop > len || drop < B2.x) { return; }
    if (shadowV && (idx % 3u) == 2u) { return; }
    let tt = drop / len;
    let tuft = castleIvy_tuft(drop, sub.w);
    let top = 1.0 - smoothstep(0.3, 2.5, drop);
    let dens = mix(1.0, 0.6, smoothstep(0.45, 1.0, tt)) * (0.6 + 0.8 * tuft) * B2.y * select(1.0, 0.6, S.creep);
    if (hs.y > dens + top * 0.3) { return; }
    if (fract(hs.z * 3.1) > keepC * 1.001) { return; }
    let side = select(-1.0, 1.0, (idx & 1u) == 0u);
    let c0 = castleIvy_strand(B, sub, drop);
    let spread = (0.04 + 0.15 * tuft * B2.y) * mix(1.0, 0.5, tt) + 0.12 * top;
    let ang = hs.w * TAU;
    let off = vec2f(cos(ang), sin(ang)) * spread * sqrt(fract(hs.z * 5.3));
    var c = vec3f(c0.x + off.x, -(drop - d0), max(c0.z + off.y * 0.8, 0.03));
    c += castleIvy_hangSway(o, drop, w, X, Z, ph * 0.3) * gainW;
    let yaw = (fract(hs.w * 3.3) - 0.5) * 1.8 + off.x * 3.0 + select(0.0, PI, fract(hs.x * 7.7) > 0.75);
    let face = vec3f(sin(yaw), 0.0, cos(yaw));
    let across = vec3f(face.z, 0.0, -face.x);
    let ly = normalize(vec3f(0.0, -1.0, 0.0) + across * side * (0.3 + 0.9 * hs.z) + face * (0.15 + 0.55 * fract(hs.y * 5.1)));
    let size = leafSize * (0.75 + 0.5 * fract(hs.w * 3.9)) * mix(1.05, 0.6, smoothstep(0.55, 1.0, tt)) * aux.x;
    let fl = sin(t * (4.0 + hs.x * 4.0) + hs.y * 40.0) * (0.05 + 0.04 * ws) * castleIvy_gust(o) * gainW;
    let cell = floor(fract(hs.z * 11.3) * 7.0) + f32(sp) * 8.0;
    let rnd = fract(hs.w * 5.17 + hs.y);
    let inner = saturate1(0.5 + off.y / max(spread, 0.02) * 0.5);
    var alb = vec3f(0.0); var snowF = 0.0;
    if (!shadowV) {
      alb = castleIvy_colour(S.creep, rnd, saturate1(vary + 0.2 * sin(drop * 1.3 + ph * 3.0)), smoothstep(0.6, 1.0, tt) * 0.4, 0.5 * (0.8 + 0.4 * fract(rnd * 3.71)), 0.0, sea);
      if (world.weather2.y > 0.01) { snowF = castleIvy_snowFree(castleIvy_place(o, X, Z, c, S.radius)); }
    }
    castleIvy_leaf(v, o, X, Z, S.radius, c, ly, face, (hs.x - 0.5) * 1.0, size * select(1.0, 1.2, shadowV), q, fl, vec3f(0.0), -10.0, 1.0, cell, true, alb, rnd, mix(0.6, 1.0, inner) * mix(0.8, 1.0, 1.0 - top), snowF);
    return;
  }

  // ------------------------------------------------------------ wall tiles
  let ctr = ip.yz;
  let tseed = u32(ip.w * 65536.0);
  // further out, casters sink behind the visible foliage and shading is baked instead
  let zK = select(1.0, 1.0 - 0.9 * castleIvy_baked(dist), shadowV);
  let lift = select(S.lift, 0.06 + S.lift * 0.5, S.hang);

  if (ty == ${E_MAT}u) {
    let suv = ctr + lp.xy;
    let m = castleIvy_mask(S, suv);
    let rel = castleIvy_rel(S, suv, 0, 3.0).r;
    let z = (0.025 + lift + aux.z * (0.04 + m.g * (0.1 + 0.16 * rel))) * zK;
    (*v).worldPos = castleIvy_place(o, X, Z, vec3f(lp.xy, z), S.radius);
    let e = 0.6;
    let gx = castleIvy_mask(S, suv + vec2f(e, 0.0)).g - castleIvy_mask(S, suv - vec2f(e, 0.0)).g;
    let gy = castleIvy_mask(S, suv + vec2f(0.0, e)).g - castleIvy_mask(S, suv - vec2f(0.0, e)).g;
    (*v).worldNormal = normalize(castleIvy_bend(X, Z, normalize(vec3f(-gx * 0.8, -gy * 0.8 + 0.15, 1.0)), lp.x, S.radius));
    (*v).worldTangent = castleIvy_bend(X, Z, vec3f(1.0, 0.0, 0.0), lp.x, S.radius);
    (*v).uv = suv;
    (*v).user = vec2f(castleIvy_code(${S_MAT}u, ${LAYER.ivyMat}u + sp, site), aux.x);
    var avg = vec3f(0.0);
    if (!shadowV) { avg = castleIvy_avg(S.creep, select(m.a, 0.5, m.r < 0.01), 1.0 - smoothstep(0.1, 0.55, m.g), sea); }
    (*v).color = vec4f(${f(ATLAS / MAT_SIZE)}, avg);
    (*v).extra = vec4f(aux.y, 0.0, 0.0, 0.0);
    return;
  }

  // shadow maps get a thinned, enlarged set of leaves
  if (shadowV && ty == ${E_LEAF}u && ((idx >> lodI) & 1u) == 0u) { return; }
  let C = castleIvy_clump(S, ctr, u32(lp.x + 0.5), tseed, amt);
  if (C.vis < 0.05 || C.keep < 0.03) { return; }
  let young = 1.0 - smoothstep(0.1, 0.55, C.m.g);
  let thick = 0.04 + 0.24 * C.m.g;
  var w = vec2f(0.0); var ws = 0.0; var gust = 0.0;
  if (!shadowV) { w = castleLife_wind(o); ws = min(length(w), 8.0); gust = castleIvy_gust(o); }

  if (ty == ${E_LEAF}u) {
    let h = castleIvy_hash(idx * 9781u + tseed * 31u + 17u);
    let h2 = castleIvy_hash(idx * 6271u + tseed * 131u + 1013u);
    let li = lp.y; // 0 inner .. 1 outer
    if (S.creep && fract(h.w * 3.3 + li) > 0.6) { return; }
    if (C.keep < 0.999 && h2.x > C.keep) { return; }
    let ang0 = h.x * TAU; let rn = sqrt(h.y);
    let off = vec2f(cos(ang0), sin(ang0)) * rn * C.r;
    let lm = castleIvy_mask(S, ctr + C.c + off);
    let edgeK = saturate1(lm.r * 2.2 + 0.35 - rn * 0.45);
    if (h.z > edgeK * C.vis + 0.05 || lm.b < 0.06) { return; }
    let dome = 1.0 - rn * rn * 0.6;
    let depth = saturate1(li * 0.8 + h.w * 0.2);
    let bare = 1.0 - C.keep;
    let c = vec3f(C.c + off, 0.03 + lift + thick * dome * (0.2 + 0.8 * depth) * (0.7 + 0.5 * C.depth) * (1.0 - bare * 0.7));
    var size = leafSize * (0.72 + 0.56 * h2.y) * mix(1.05, 0.75, young) * mix(0.6, 1.0, C.vis) * aux.x;
    if (S.creep) { size *= (1.0 - sea.z * 0.25) * (1.0 - 0.25 * sea.w); }
    // tips hang down and splay outward from the clump centre
    let outw = off / max(C.r, 0.01);
    let dir2 = normalize(vec2f(outw.x * 0.7 + (h2.z - 0.5) * 1.5, -1.0 + outw.y * 0.5 + (h.w - 0.5) * 0.5));
    let tilt = (0.15 + 0.5 * h2.w) * (0.5 + 0.7 * C.m.g);
    let ly = normalize(vec3f(dir2 * cos(tilt), sin(tilt)));
    let ph = h.x * 40.0 + h2.z * 17.0;
    let fl = (sin(t * (4.5 + h.y * 4.0) + ph) + 0.5 * sin(t * 10.3 + ph * 2.0)) * (0.025 + 0.03 * ws) * gust * (0.3 + depth) * gainW * select(1.0, 1.6, S.creep);
    var cell = floor(fract(h.w * 7.31 + h2.x * 3.3) * 8.0);
    if (!S.creep && cell > 6.5 && C.m.g < 0.6) { cell = 1.0; }
    let sway = vec3f(w.x, 0.0, w.y) * 0.004 * gust * depth * C.m.g * gainW;
    let rnd = fract(h2.w * 5.17 + h.y);
    var ao = mix(mix(mix(0.4, 0.6, f32(lodI)), 1.0, depth), 0.95, max(young * 0.7, bare));
    var alb = vec3f(0.0); var snowF = 0.0;
    if (shadowV) { size *= 1.3; } else {
      let wp = ctr + C.c + off;
      let baked = castleIvy_baked(dist);
      let relN = castleIvy_rel(S, wp, 1, 1.0);
      alb = castleIvy_colour(S.creep, rnd, C.m.a, young, 0.5 * (0.8 + 0.4 * fract(rnd * 3.71)), 0.0, sea);
      // stands in for the self-shadowing that real leaves give up close
      alb *= mix(1.0, mix(0.55, 1.05, saturate1(ao)) * mix(0.52, 1.18, relN.b) * 0.92, baked);
      ao *= mix(1.0, mix(0.65, 1.05, relN.b), 0.4 + 0.6 * baked);
      if (world.weather2.y > 0.01) {
        let rim = saturate1((C.m.r - castleIvy_mask(S, ctr + C.c + vec2f(0.0, 0.7)).r) * 1.5);
        snowF = castleIvy_snowField(S, wp, castleIvy_rel(S, wp, 0, 1.0), relN, rim);
      }
    }
    castleIvy_leaf(v, o, X, Z, S.radius, c - ly * size * 0.5, ly, vec3f(0.0, 0.0, 1.0), (fract(h2.y * 13.7) - 0.5) * 0.9, size, q, fl, sway, 0.012 + S.lift, zK, cell + f32(sp) * 8.0, S.hang, alb, rnd, ao, snowF);
    return;
  }

  // loose spray standing off the mat
  let hc = castleIvy_hash(idx * 4421u + tseed * 17u + 5u);
  let size = ${f(SPRAY / 2)} * aux.x * mix(0.6, 1.0, C.vis) * (0.85 + 0.3 * hc.x) * min(1.0, C.m.b + 0.3);
  let c = vec3f(C.c, 0.05 + lift + thick * (0.6 + 0.5 * C.depth));
  let rot = (hc.w - 0.5) * 1.0;
  let cn = normalize(vec3f((hc.y - 0.5) * 0.7, 0.2 + (hc.z - 0.5) * 0.5, 1.0));
  let cx = normalize(cross(vec3f(sin(rot), cos(rot), 0.0), cn));
  let cy = cross(cn, cx);
  var l = c + (cx * q.x + cy * q.y) * size;
  l.z = max(l.z, 0.02) * zK;
  let sway = (vec3f(w.x, 0.0, w.y) * 0.005 + Z * sin(t * 2.0 + hc.x * 30.0) * 0.004 * (1.0 + ws)) * gust * (0.6 - 0.4 * q.y) * gainW;
  (*v).worldPos = castleIvy_place(o, X, Z, l, S.radius) + sway;
  (*v).worldNormal = normalize(castleIvy_bend(X, Z, normalize(mix(cn, vec3f(0.0, 0.15, 1.0), 0.5) + (cx * q.x + cy * q.y) * 0.2), c.x, S.radius));
  let fx = select(1.0, -1.0, hc.z > 0.5);
  (*v).worldTangent = castleIvy_bend(X, Z, cx * fx, c.x, S.radius);
  let vr = floor(fract(hc.x * 7.7) * 15.999);
  let cc = vec2f(vr - 4.0 * floor(vr / 4.0), floor(vr / 4.0));
  (*v).uv = (cc + 0.5 + vec2f(q.x * fx, -q.y) * 0.495) / 4.0;
  (*v).user = vec2f(castleIvy_code(${S_CARD}u, ${LAYER.ivyCl}u + sp, site), C.keep);
  (*v).color = vec4f(${f(ATLAS / 8)} / size, hc.w, C.m.a, 0.0);
  let rim = saturate1((C.m.r - castleIvy_mask(S, ctr + C.c + vec2f(0.0, 0.7)).r) * 1.5);
  (*v).localPos = vec3f(ctr + l.xy, rim);
  (*v).extra = vec4f(0.85 + 0.15 * C.depth, young, 0.0, 0.0);
}`;

export const IVY_SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  if (si.user.x < 0.0) {
    let ml = si.user.y;
    let A = textureSampleLevel(castleIvyA, linearClamp, si.uv, 0, ml);
    if (A.a * (1.0 + ml * 0.16) < 0.5) { (*s).alpha = 0.0; return; }
    let tn = textureSampleLevel(castleIvyB, linearClamp, si.uv, 0, ml).xy * 2.0 - 1.0;
    let N = si.normal; let T = si.tangent.xyz;
    let Bt = cross(N, T) * select(1.0, -1.0, !si.frontFacing);
    var alb = si.color.rgb * (0.6 + 0.8 * A.r);
    alb = mix(alb, alb * 1.35 + select(vec3f(0.020, 0.027, 0.011), vec3f(0.014, 0.011, 0.004), si.uv.y > 0.5), A.g * 0.45);
    if (!si.frontFacing) { alb = alb * vec3f(1.1, 1.12, 1.0) + vec3f(0.004, 0.005, 0.002); }
    var n = normalize(N + (T * tn.x + Bt * tn.y) * 0.5);
    var ao = si.extra.x; var rough = si.color.w; var tr = si.extra.y;
    if (si.localPos.y > 0.0) {
      let cover = smoothstep(0.3, 0.42, si.localPos.x) * si.localPos.y;
      alb = mix(alb, vec3f(0.74, 0.77, 0.82), cover);
      n = normalize(mix(n, normalize(n + vec3f(0.0, 0.7, 0.0)), cover));
      ao = mix(ao, 1.0, cover * 0.5); rough = mix(rough, 0.7, cover); tr *= 1.0 - cover;
    }
    (*s).alpha = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).metallic = 0.0;
    (*s).albedo = alb; (*s).normal = n; (*s).ao = ao; (*s).roughness = rough; (*s).translucency = tr;
    (*s).specular = mix(0.3, 0.45, world.weather2.x);
    return;
  }
  let F = castleIvy_eval(si.uv, si.color, si.worldPos, si.user, true);
  (*s).alpha = F.alpha;
  if (F.alpha < 0.5) { return; }
  let code = u32(si.user.x + 0.5); let ty = code & 7u;
  let S = castleIvy_site(code >> 6u);
  let sea = castleIvy_season();
  let N = si.normal; let T = si.tangent.xyz; let P = si.worldPos;
  (*s).snowMask = 0.0; (*s).wetMask = 0.0; (*s).metallic = 0.0;
  let wet = world.weather2.x;

  if (F.stem > 0.5) {
    let n = tnoise(vec2f(P.x + P.z, P.y) * vec2f(3.0, 1.0));
    let n2 = tnoise(vec2f(P.x - P.z, P.y) * 0.4);
    var bark = select(vec3f(0.090, 0.074, 0.058), vec3f(0.075, 0.058, 0.047), S.creep) * (0.65 + 0.7 * n.r) * (0.85 + 0.3 * n.a);
    if (ty == ${S_STEM}u) {
      bark = mix(bark, vec3f(0.05, 0.065, 0.02), smoothstep(0.55, 0.7, n2.g) * 0.5 * select(1.0, 0.3, S.creep));
      let hide = select(si.extra.y, si.extra.y * sea.x, S.creep);
      (*s).ao = si.extra.x * mix(1.0, 0.5, hide);
      (*s).normal = normalize(N + (vec3f(n.r, n.g, n.a) - 0.5) * 0.7);
      bark *= mix(1.0, 0.7, hide);
    } else { bark *= 0.6 + 0.8 * F.a.r; (*s).ao = si.extra.x; }
    (*s).albedo = bark * (1.0 - wet * 0.35);
    (*s).roughness = mix(0.9, 0.55, wet); (*s).specular = 0.3; (*s).translucency = 0.0;
    return;
  }

  let isMat = ty == ${S_MAT}u;
  let onWall = isMat || ty == ${S_CARD}u;
  var rnd = si.color.y; var ao = si.extra.x;
  var alb: vec3f;
  var farK = 0.0;
  var tn = F.b.xy * 2.0 - 1.0;
  var shade = 1.0; var snowF = 0.0; var leafTop = 0.0;
  let snow = world.weather2.y;
  let Bt = cross(N, T) * select(1.0, -1.0, !si.frontFacing);
  var n: vec3f;
  {
    farK = smoothstep(2.5, 5.5, F.lod);
    let tr = saturate1((F.a.b - 0.1) / 0.9);
    var rel = F.rel; var relN = F.relN; var rim = si.localPos.z;
    var vary = si.color.z; var young = si.extra.y;
    var mid = 0.25 + 0.5 * fract(si.color.y * 3.1);
    let wp = select(si.localPos.xy, si.uv, isMat);
    if (isMat) {
      vary = saturate1(F.m.a + (rel.b - 0.5) * 0.35); young = 1.0 - smoothstep(0.1, 0.55, F.m.g);
      mid = relN.a * 0.6 + rel.r * 0.4;
    } else if (onWall) {
      let rl = castleIvy_lod(si.footprint, ${f(RELIEF / REL)});
      rel = castleIvy_rel(S, wp, 0, rl); relN = castleIvy_rel(S, wp, 1, rl);
    }
    rnd = fract(tr + select(si.color.y, 0.5, isMat) * 0.37);
    var avg = si.color.yzw;
    if (farK > 0.0) {
      if (!isMat) { avg = castleIvy_avg(S.creep, vary, young, sea); }
      avg *= 0.78 + 0.44 * mid;
    }
    if (farK < 0.99) { alb = mix(castleIvy_colour(S.creep, rnd, vary, young, F.a.r, F.a.g, sea), avg, farK * 0.85); }
    else { alb = avg * (0.85 + 0.3 * saturate1(F.a.r)); }
    // per-leaf occlusion baked into the atlas; restore contrast lost to minification
    let lo = saturate1(0.62 + (F.b.b - 0.62) * (1.0 + farK * 1.5));
    tn *= 1.0 + farK * 1.2;
    shade = mix(0.45, 1.15, lo);
    ao *= mix(0.6, 1.05, lo);
    n = normalize(N + (T * tn.x + Bt * tn.y) * 0.75);
    if (onWall) {
      let baked = castleIvy_baked(si.dist);
      let rn = relN.xy * 2.0 - 1.0;
      let rk = select(0.45, 0.9, isMat) * (0.4 + 0.6 * baked);
      let up = vec3f(0.0, 1.0, 0.0);
      let right = normalize(cross(up, N) + vec3f(1e-5, 0.0, 0.0));
      n = normalize(n + (right * rn.x + up * rn.y) * rk);
      let open = relN.b;
      alb *= mix(mix(1.0, shade, 0.5), shade * mix(0.52, 1.18, open) * 0.92, baked);
      ao *= mix(1.0, mix(0.65, 1.05, open), 0.4 + 0.6 * baked);
    } else { alb *= shade * mix(0.95, 0.8, farK); }
    if (snow > 0.01) {
      leafTop = ((F.b.b - 0.65) * 1.1 + tn.y * 0.3 + (F.a.b - 0.55) * 0.4) * (1.0 - farK * 0.7);
      if (onWall) {
        if (isMat) { rim = saturate1((F.m.r - castleIvy_mask(S, si.uv + vec2f(0.0, 0.6)).r) * 1.5); }
        snowF = castleIvy_snowField(S, wp, rel, relN, rim);
      } else { snowF = castleIvy_snowFree(P); }
    }
  }
  if (!si.frontFacing) { alb = alb * vec3f(1.1, 1.12, 1.0) + vec3f(0.004, 0.005, 0.002); }

  // snow lodges in patches, mostly along the upper rim of the mass and on top of mounds
  var cover = 0.0;
  if (snow > 0.01) {
    let up = snowF + leafTop + (snow - 0.8) * 0.7 - select(0.0, 0.15, S.creep);
    let soft = mix(0.06, 0.4, farK);
    cover = smoothstep(0.36 - soft, 0.36 + soft, up) * smoothstep(0.1, 0.5, snow) * mix(1.0, 0.7, farK);
    if (cover > 0.0) { cover *= mix(0.4, 1.0, skyExposure(P + N * 1.0, N)); }
  }
  alb *= (1.0 - wet * 0.2) * mix(0.62, 1.0, saturate1(ao));
  (*s).albedo = mix(alb, vec3f(0.74, 0.77, 0.82), cover);
  (*s).normal = normalize(mix(n, normalize(n + vec3f(0.0, 0.7, 0.0)), cover));
  (*s).ao = mix(saturate1(ao), 1.0, cover * 0.5);
  let rough = select(0.58, 0.66, S.creep) + (fract(rnd * 9.1) - 0.5) * 0.12 * (1.0 - farK) + farK * 0.15;
  (*s).roughness = mix(mix(rough, 0.38, wet * 0.8), 0.7, cover);
  (*s).specular = mix(0.3, 0.45, wet);
  (*s).translucency = select(select(0.2, 0.3, S.creep), 0.3, S.hang) * (1.0 - cover) * (1.0 - farK * 0.5);
}`;
