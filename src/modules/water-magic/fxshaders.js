// WGSL for the magic effects renderer. All per-frame data lives in one storage buffer of vec4f.

export const LAYOUT = {
  strand: { n: 24000, s: 3 },
  sprite: { n: 12000, s: 4 },
  swarm: { n: 384, s: 10 },
  volume: { n: 160, s: 6 },
  distort: { n: 48, s: 4 },
  shell: { n: 256, s: 5 },
};
{ let o = 0; for (const k in LAYOUT) { LAYOUT[k].o = o; o += LAYOUT[k].n * LAYOUT[k].s; } LAYOUT.total = o; }

export const COMMON = /* wgsl */`
struct MgU { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: gain (exposure compensation), time, occlusion for emissive, daylight
// b: swarmCount, strandCount, interior, pixel scale
@group(1) @binding(0) var<uniform> mgU: MgU;
@group(1) @binding(1) var<storage, read> mgD: array<vec4f>;
@group(1) @binding(2) var mgDepth: texture_depth_2d;
@group(1) @binding(3) var mgScene: texture_2d<f32>;

const MG_STRAND = ${LAYOUT.strand.o}u;
const MG_SPRITE = ${LAYOUT.sprite.o}u;
const MG_SWARM = ${LAYOUT.swarm.o}u;
const MG_VOL = ${LAYOUT.volume.o}u;
const MG_DIST = ${LAYOUT.distort.o}u;
const MG_SHELL = ${LAYOUT.shell.o}u;

fn mgCorner(vi: u32) -> vec2f {
  var c = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  return c[vi % 6u];
}
fn mgT() -> f32 { return mgU.a.y; }
fn mgSq(x: f32) -> f32 { return x * x; }
fn mgSceneZ(fc: vec2f) -> f32 { return linearDepth(textureLoad(mgDepth, vec2i(fc), 0)); }
fn mgViewZ(p: vec3f) -> f32 { return dot(p - view.camPos.xyz, view.camFwd.xyz); }
fn mgPix(dist: f32) -> f32 { return dist * 2.0 * view.camFwd.w * view.viewport.w; }

// Push clip depth toward the camera so soft particles are not hard-clipped before their fade.
fn mgClip(p: vec3f, bias: f32) -> vec4f {
  var c = view.viewProj * vec4f(p, 1.0);
  if (c.w > 1e-4) { let z = max(c.w - bias, view.camPos.w * 1.01); c.z = min(view.camPos.w / z, 1.0) * c.w; }
  return c;
}
fn mgFog(p: vec3f) -> vec4f {
  if (mgU.c.z > 0.0 && view.info.x == 0u) {
    // under water: attenuate along the submerged part of the sight line
    let o = view.camPos.xyz; let d = distance(o, p);
    let sub = select(1.0, saturate1((mgU.c.w - o.y) / max(p.y - o.y, 1e-3)), p.y > mgU.c.w);
    let tr = exp(-mgU.c.z * d * sub);
    let amb = (world.skyHorizon.rgb * 0.5 + world.lightColor.rgb * max(world.lightDir.y, 0.0) * 0.3) * exp(-max(mgU.c.w - o.y, 0.0) * 0.05);
    return vec4f((amb + vec3f(0.006)) * vec3f(0.04, 0.066, 0.058) * (1.0 - tr), tr);
  }
  if (world.render.y > 0.5 || mgU.c.x > 0.5) { return fogEval(view.camPos.xyz, p); }
  return vec4f(0, 0, 0, 1);
}
fn mgClipPlane(p: vec3f) -> bool { return (view.info.z & 1u) != 0u && dot(view.clipPlane.xyz, p) + view.clipPlane.w < 0.0; }

// Filmic emissive shaping: hot cores desaturate toward white.
// Works in exposed units. Warm hues are enriched and softly limited, because the filmic curve bleaches them above ~2.
fn mgHot(c0: vec3f) -> vec3f {
  let l0 = max(c0.r, max(c0.g, c0.b));
  if (l0 <= 1e-6) { return c0; }
  var n = c0 / l0;
  let warm = saturate1((n.r - n.b) * 2.2 - 0.15);
  let gold = smoothstep(0.3, 0.65, n.g);
  // authored gold (1, .66, .28) -> about (1, .45, .07); pale gold keeps a little more air
  let rich = vec3f(n.r, pow(n.g, mix(1.25, 1.9, gold)), pow(n.b, mix(1.4, 2.1, gold)));
  n = mix(pow(n, vec3f(1.1)), rich, warm);
  let ex = l0 * mgU.c.y;
  let lim = mix(14.0, 3.0, warm);
  let knee = mix(4.0, 0.9, warm);
  var l = ex;
  if (ex > knee) { let o = ex - knee; let r = lim - knee; l = knee + r * (1.0 - exp(-o / r)); }
  let w = saturate1((ex - 6.0) / 24.0) * 0.3 * warm;
  return mix(n, vec3f(1.0, 0.9, 0.75), w) * (l / mgU.c.y);
}
fn mgEmit(c: vec3f, cover: f32) -> vec4f {
  let e = mgHot(max(c, vec3f(0)));
  let occ = saturate1(cover * mgU.a.z);
  return vec4f(min(e * mgU.a.x, vec3f(4000.0)), occ);
}

fn mgLight(p: vec3f, n: vec3f, wrap: f32) -> vec3f {
  let inside = world.camInterior.w;
  var l = ambientDiffuse(p, n, inside);
  let ndl = saturate1((dot(n, world.lightDir.xyz) + wrap) / (1.0 + wrap));
  if (dot(world.lightColor.rgb, vec3f(1)) > 1e-4) { l += world.lightColor.rgb * ndl * sunShadow(p, n, vec2f(0)) / PI; }
  let c = view.viewProj * vec4f(p, 1.0);
  let ndc = c.xy / max(c.w, 1e-4);
  let fc = clamp(vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5), vec2f(0), vec2f(0.999)) * view.viewport.xy;
  let ci = clusterIndex(fc, dot(p - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 24u);
  for (var k = 0u; k < cnt; k++) {
    let L = clusterLight(ci, k);
    let att = lightAttenuation(L, p);
    if (att > 0.0) { let d = normalize(L.posRadius.xyz - p); l += L.color.rgb * att * saturate1((dot(n, d) + wrap) / (1.0 + wrap)) / PI; }
  }
  l += vec3f(0.6, 0.65, 0.8) * world.lightning.x * 0.3 * (1.0 - inside);
  // Rooms carry much of their light baked into their own materials; stand in for that bounce.
  l += mgU.d.rgb * (0.8 + 0.3 * n.y + 0.2 * wrap) * inside;
  return l;
}
fn mgBasisT(n: vec3f) -> vec3f { return normalize(cross(select(vec3f(0, 1, 0), vec3f(1, 0, 0), abs(n.y) > 0.95), n)); }
fn mgRot(v: vec3f, k: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
`;

// ------------------------------------------------------------------ strands
export const STRAND = /* wgsl */`
struct StO {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,          // x across -1..1, y arc length
  @location(1) col: vec4f,         // rgb, cover
  @location(2) @interpolate(flat) info: vec4f, // style, seed, soft, extra
  @location(3) wp: vec3f,
  @location(4) fog: vec4f,
  @location(5) nrm: vec3f,
};

fn stP(i: u32) -> vec4f { return mgD[MG_STRAND + i * 3u]; }
fn stC(i: u32) -> vec4f { return mgD[MG_STRAND + i * 3u + 1u]; }
fn stI(i: u32) -> vec4f { return mgD[MG_STRAND + i * 3u + 2u]; }
// info: x arc, y style + 16*flags (1 has prev, 2 has next), z seed, w extra

fn stTan(i: u32, fl: u32) -> vec3f {
  let p = stP(i).xyz;
  var a = p; var b = p;
  if ((fl & 1u) != 0u) { a = stP(i - 1u).xyz; }
  if ((fl & 2u) != 0u) { b = stP(i + 1u).xyz; }
  let d = b - a; let l = length(d);
  return select(vec3f(0, 1, 0), d / l, l > 1e-7);
}

@vertex fn vsStrand(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> StO {
  var o: StO;
  let i0 = stI(ii);
  let f0 = u32(i0.y) / 16u;
  if ((f0 & 2u) == 0u) { o.clip = vec4f(2, 2, 2, 1); return o; }
  let c = mgCorner(vi);
  let i = ii + select(0u, 1u, c.y > 0.0);
  let P = stP(i); let C = stC(i); let I = stI(i);
  let fl = u32(I.y) / 16u; let style = u32(i0.y) % 16u;
  let T = stTan(i, fl);
  let toC = view.camPos.xyz - P.xyz; let dist = length(toC); let V = toC / max(dist, 1e-5);
  var side = cross(T, V); let sl = length(side);
  side = select(view.camRight.xyz, side / sl, sl > 1e-4);
  // keep sub-pixel filaments stable: widen and dim
  let minW = mgPix(dist) * 1.1;
  let w = max(P.w, minW);
  let k = P.w / w;
  let wp = P.xyz + side * c.x * w;
  let soft = clamp(P.w * 1.5, 0.02, 0.6);
  o.clip = mgClip(wp, soft);
  o.uv = vec2f(c.x, I.x);
  o.wp = wp; o.nrm = V;
  o.info = vec4f(f32(style), i0.z, soft, I.w);
  let near = smoothstep(0.08, 0.35 + P.w, dist);
  o.fog = mgFog(P.xyz);
  if (style == 3u || style == 6u) {
    // lit media (wind, smoke)
    var L = mgLight(P.xyz, normalize(V + vec3f(0, 0.6, 0)), 0.8);
    L = L / (1.0 + max(L.r, max(L.g, L.b)) * max(world.world.y, 0.05) / 2.5);
    o.col = vec4f(C.rgb * L, saturate1(C.a) * k * near);
  } else {
    o.col = vec4f(C.rgb * C.a * mix(k, 1.0, 0.25) * near, near * k);
  }
  return o;
}

// True 3D tube for volumetric strokes.
@vertex fn vsTube(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> StO {
  var o: StO;
  let i0 = stI(ii);
  let f0 = u32(i0.y) / 16u;
  if ((f0 & 2u) == 0u || (f0 & 4u) == 0u) { o.clip = vec4f(2, 2, 2, 1); return o; }
  let c = mgCorner(vi);
  let seg = f32(vi / 6u) + (c.x * 0.5 + 0.5);
  let i = ii + select(0u, 1u, c.y > 0.0);
  let P = stP(i); let C = stC(i); let I = stI(i);
  let T = stTan(i, u32(I.y) / 16u);
  // reference axis stored per stroke in extra? use a stable world reference blended
  let refA = normalize(vec3f(0.31, 0.83, 0.46));
  var N = cross(T, refA); if (dot(N, N) < 1e-4) { N = cross(T, vec3f(1, 0, 0)); }
  N = normalize(N); let B = cross(T, N);
  let a = seg / 8.0 * TAU;
  let n = N * cos(a) + B * sin(a);
  let dist = distance(view.camPos.xyz, P.xyz);
  let r = max(P.w * 0.32, mgPix(dist) * 0.8);
  let wp = P.xyz + n * r;
  o.clip = view.viewProj * vec4f(wp, 1.0);
  o.uv = vec2f(seg / 8.0, I.x); o.wp = wp; o.nrm = n;
  o.col = vec4f(C.rgb * C.a, 1.0);
  o.info = vec4f(9.0, i0.z, 0.0, I.w);
  o.fog = mgFog(P.xyz);
  return o;
}

@fragment fn fsStrand(i: StO) -> @location(0) vec4f {
  if (mgClipPlane(i.wp)) { discard; }
  let style = u32(i.info.x + 0.5);
  let t = mgT(); let seed = i.info.y;
  if (style == 9u) {
    let V = normalize(view.camPos.xyz - i.wp);
    let nv = abs(dot(normalize(i.nrm), V));
    let flow = tnoise(vec2f(i.uv.y * 0.9 - t * 0.35 + seed, i.uv.x + seed * 0.37)).r;
    let core = pow(nv, 2.2);
    let e = i.col.rgb * (core * (0.35 + 0.8 * flow) + 0.08 * nv);
    return mgEmit(e * i.fog.a, core * 0.8);
  }
  let x = abs(i.uv.x);
  let sz = mgSceneZ(i.clip.xy);
  let soft = saturate1((sz - mgViewZ(i.wp)) / i.info.z);
  let edge = 1.0 - smoothstep(0.75, 1.0, x);
  var e = 0.0;
  switch (style) {
    case 0u: { // filament
      let fl = 0.78 + 0.44 * tnoise(vec2f(i.uv.y * 0.7 - t * 0.4, seed * 0.61)).r;
      e = (exp(-x * x * 18.0) * 1.0 + exp(-x * x * 4.0) * 0.16) * fl;
    }
    case 1u: { // wisp: fibrous flowing light
      let q = vec2f(i.uv.y * 0.35 - t * 0.22 + seed * 3.1, i.uv.x * 0.12 + seed);
      let n = tnoise(q).r; let n2 = tnoise(vec2f(i.uv.y * 0.12 - t * 0.1, i.uv.x * 0.5 + seed * 1.7)).g;
      let fib = 0.5 + 0.5 * sin(i.uv.x * 14.0 + n * 9.0 + seed * 20.0);
      let n3 = tnoise(vec2f(i.uv.y * 0.06 - t * 0.05, seed * 0.37)).r;
      e = exp(-x * x * 3.0) * smoothstep(0.42, 0.95, n * 0.75 + n2 * 0.5) * (0.35 + 0.9 * fib * fib) * smoothstep(0.3, 0.65, n3) * 1.1;
    }
    case 2u: { // fire ribbon
      let q = vec2f(i.uv.y * 0.8 - t * 1.6 + seed, i.uv.x * 0.18 + seed * 2.3);
      let n = tnoise(q).r; let n2 = tnoise(q * vec2f(2.3, 1.7) + 0.3).g;
      let body = (1.0 - x) * 1.25 - (1.0 - n) * 0.9 - (n2 - 0.5) * 0.6;
      let f = smoothstep(0.05, 0.7, body);
      let heat = f * f;
      let col = i.col.rgb * mix(vec3f(0.9, 0.35, 0.15), vec3f(1.1, 1.2, 1.4), heat);
      return mgEmit(col * f * (0.3 + heat * 1.0) * soft * edge * i.fog.a, f * soft * 0.6);
    }
    case 3u: { // wind streak (lit)
      let n = tnoise(vec2f(i.uv.y * 0.12 - t * 0.5 + seed, seed * 0.71 + i.uv.x * 0.04)).r;
      let n2 = tnoise(vec2f(i.uv.y * 0.05 - t * 0.3 + seed * 2.0, i.uv.x * 0.35 + seed)).g;
      let a = saturate1(exp(-x * x * 3.5) * smoothstep(0.25, 0.75, n) * (0.4 + 1.2 * n2)) * i.col.a * soft * edge;
      return vec4f((i.col.rgb * i.fog.a + i.fog.rgb) * a, a);
    }
    case 4u: { // rune halo + travelling pulse
      let n = tnoise(vec2f(i.uv.y * 0.6 - t * 0.3 + seed, seed + i.uv.x * 0.1)).g;
      let pl = pow(0.5 + 0.5 * sin(i.uv.y * 5.0 - t * 3.0 + seed * 6.0), 6.0);
      e = exp(-x * x * 34.0) * (0.4 + pl * 0.8) + exp(-x * x * 5.0) * (0.08 + 0.10 * n);
    }
    case 5u: { // electric
      e = exp(-x * x * 60.0) * 1.6 + exp(-x * 5.0) * 0.22;
    }
    case 6u: { // smoke ribbon (lit)
      let q = vec2f(i.uv.y * 0.3 - t * 0.15 + seed, i.uv.x * 0.2 + seed * 1.3);
      let n = tnoise(q).r; let n2 = tnoise(q * 2.1).g;
      let a = saturate1(exp(-x * x * 3.0) * smoothstep(0.3, 0.75, n * 0.7 + n2 * 0.45)) * i.col.a * soft * edge;
      return vec4f((i.col.rgb * i.fog.a + i.fog.rgb) * a, a);
    }
    case 7u: { // dashed / beaded energy
      let d = smoothstep(0.35, 0.5, fract(i.uv.y * 6.0 - t * 1.5 + seed)) * (1.0 - smoothstep(0.85, 1.0, fract(i.uv.y * 6.0 - t * 1.5 + seed)));
      e = (exp(-x * x * 20.0) + exp(-x * x * 4.0) * 0.12) * (0.25 + d);
    }
    default: { // broad soft glow
      e = exp(-x * x * 4.5) * 0.5;
    }
  }
  e *= soft * edge;
  return mgEmit(i.col.rgb * e * i.fog.a, e * i.col.a);
}
`;

// ------------------------------------------------------------------ sprites & swarms
export const SPRITE = /* wgsl */`
struct SpO {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,
  @location(1) col: vec4f,
  @location(2) @interpolate(flat) info: vec4f, // kind, seed, life01, soft
  @location(3) wp: vec3f,
  @location(4) fog: vec4f,
  @location(5) @interpolate(flat) ex: vec4f,
};

fn spLit(kind: u32) -> bool { return kind == 3u || kind == 4u || kind == 8u || kind == 9u || kind == 10u; }

// Build a sprite vertex. axis meaning depends on kind.
fn spBuild(vi: u32, p: vec3f, size0: f32, col: vec4f, axis: vec3f, kind: u32, seed: f32, life: f32, ex: f32) -> SpO {
  var o: SpO;
  let c = mgCorner(vi);
  let toC = view.camPos.xyz - p; let dist = length(toC); let V = toC / max(dist, 1e-5);
  var size = size0; var k = 1.0;
  let minS = mgPix(dist) * select(1.6, 1.0, spLit(kind));
  if (size < minS && kind != 5u) { k = (size * size) / (minS * minS); k = mix(k, 1.0, 0.15); size = minS; }
  var right = view.camRight.xyz; var up = view.camUp.xyz;
  var ext = vec2f(size);
  var n = V; var center = p;
  var soft = clamp(size * 0.8, 0.03, 1.0);
  if (kind == 2u || kind == 9u) {
    let L = length(axis);
    if (L > 1e-5) {
      up = axis / L; let r = cross(up, V); let rl = length(r);
      if (rl > 1e-4) { right = r / rl; }
      ext.y = size + L * 0.5; center = p - axis * 0.5;
    }
  } else if (kind == 4u || kind == 8u || kind == 11u || kind == 5u) {
    n = normalize(axis + vec3f(0, 1e-5, 0));
    var t = mgBasisT(n); var b = cross(n, t);
    if (kind != 5u) { let a = seed * TAU * 3.0; let t2 = t * cos(a) + b * sin(a); b = cross(n, t2); t = t2; }
    right = t; up = b;
    if (kind == 4u) { ext = vec2f(size * 0.6, size); }
    if (kind == 8u) { ext = vec2f(size * 0.75, size); }
    if (dot(n, V) < 0.0) { n = -n; }
    soft = select(0.02, 0.05, kind == 5u);
  } else if (kind == 6u) {
    let L = max(length(axis), 1e-4); up = axis / L;
    let r = cross(up, V); let rl = length(r); if (rl > 1e-4) { right = r / rl; }
    ext = vec2f(size, L * 0.5); center = p + axis * 0.5;
    soft = 0.02;
  } else if (kind == 3u || kind == 1u || kind == 10u) {
    let a = select(seed * TAU + life * (seed - 0.5) * 2.0, (seed - 0.5) * 0.5, kind == 1u);
    let r2 = right * cos(a) + up * sin(a); up = up * cos(a) - right * sin(a); right = r2;
  }
  var wp = center + right * c.x * ext.x + up * c.y * ext.y;
  if (kind == 5u) { wp += n * 0.01; }
  o.clip = mgClip(wp, select(soft, 0.0, kind == 4u || kind == 8u));
  if (kind == 5u) { o.clip = mgClip(wp, 0.08); }
  o.uv = c; o.wp = wp;
  o.info = vec4f(f32(kind), seed, life, soft);
  o.ex = vec4f(ex, size, 0, 0);
  let near = smoothstep(0.06, 0.25 + min(size, 1.0) * 0.8, dist);
  o.fog = mgFog(p);
  if (spLit(kind)) {
    var ln = n; var wrap = 0.25;
    if (kind == 3u || kind == 9u || kind == 10u) { ln = normalize(V * 0.6 + vec3f(0, 0.8, 0)); wrap = 1.0; }
    var L = mgLight(p, ln, wrap);
    if (kind == 4u || kind == 8u) { L += world.lightColor.rgb * saturate1(-dot(n, world.lightDir.xyz)) * 0.12 * sunShadow(p, -n, vec2f(0)) * (1.0 - world.camInterior.w); }
    // keep lit media from blowing out right next to a point light
    let cap = 2.5 / max(world.world.y, 0.05);
    L = L / (1.0 + max(L.r, max(L.g, L.b)) / cap);
    o.col = vec4f(col.rgb * L, saturate1(col.a) * k * near);
  } else {
    o.col = vec4f(col.rgb * col.a * k * near, k * near);
  }
  return o;
}

@vertex fn vsSprite(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SpO {
  let b = MG_SPRITE + ii * 4u;
  let A = mgD[b]; let C = mgD[b + 1u]; let X = mgD[b + 2u]; let E = mgD[b + 3u];
  return spBuild(vi, A.xyz, A.w, C, X.xyz, u32(X.w + 0.5), E.x, E.y, E.z);
}

// ---------------- swarms ----------------
fn swH(s: u32, k: u32) -> f32 { return uhashf(s * 747796405u + k * 2891336453u + 12345u); }
fn swDir(a: f32, b: f32) -> vec3f { let z = a * 2.0 - 1.0; let t = b * TAU; let r = sqrt(max(0.0, 1.0 - z * z)); return vec3f(r * cos(t), z, r * sin(t)); }
fn swCurl(p: vec3f, t: f32) -> vec3f {
  return vec3f(sin(p.y * 1.3 + t + p.z * 0.7) + 0.5 * sin(p.z * 2.9 - t * 1.3), sin(p.z * 1.1 + t * 0.8 + p.x * 0.9) * 0.7 + 0.4 * sin(p.x * 3.1 + t), sin(p.x * 1.2 - t * 0.9 + p.y * 0.8) + 0.5 * sin(p.y * 2.7 + t * 1.1));
}

struct SwS { p: vec3f, life: f32, a: f32, s: f32 };

// w0 origin, age | w1 axis, duration | w2 col0, intensity | w3 col1, size | w4 params | w5 target, seed
// w6 mode, count, start, kind | w7 gravity, drag, speed, floorY | w8 aux | w9 fade, stretch, stagger, particleLife
fn swEval(b: u32, id: u32, age: f32) -> SwS {
  let w0 = mgD[b]; let w1 = mgD[b + 1u]; let P = mgD[b + 4u]; let w5 = mgD[b + 5u]; let w6 = mgD[b + 6u]; let w7 = mgD[b + 7u]; let X = mgD[b + 8u]; let w9 = mgD[b + 9u];
  let mode = u32(w6.x + 0.5);
  let s = id + u32(w5.w) * 7919u;
  let h0 = swH(s, 0u); let h1 = swH(s, 1u); let h2 = swH(s, 2u); let h3 = swH(s, 3u); let h4 = swH(s, 4u); let h5 = swH(s, 5u);
  var o: SwS; o.p = w0.xyz; o.life = 0.0; o.a = 1.0; o.s = 0.5 + h5;
  let pl = max(w9.w, 0.05);
  let ax = w1.xyz;
  switch (mode) {
    case 0u: { // burst. P: x spawn radius, y cone (0 sphere .. 1 tight), z speed jitter, w turbulence
      let life = pl * (0.55 + 0.9 * h3);
      let t = age - h4 * w9.z;
      o.life = t / life;
      if (t < 0.0 || t > life) { o.a = 0.0; return o; }
      var d = swDir(h0, h1);
      let spawn = d * P.x * pow(h2, 0.5);
      if (dot(ax, ax) > 1e-6) { d = normalize(mix(d, ax, P.y) + ax * 0.001); }
      let sp = w7.z * mix(1.0, 0.15 + 1.5 * h2 * h2 + 0.2, P.z);
      let k = max(w7.y, 0.01); let e = (1.0 - exp(-k * t)) / k;
      var q = w0.xyz + spawn + (d * sp + X.xyz) * e;
      q.y -= w7.x / k * (t - e);
      if (P.w > 0.0) { q += swCurl(q * 1.5 + h0 * 10.0, t * 1.5) * P.w * t * 0.5; }
      if (q.y < w7.w) { let pen = w7.w - q.y; q.y = w7.w + 0.01 + abs(sin(pen * 2.0)) * 0.25 * exp(-pen * 1.5) * min(1.0, pen); }
      o.p = q;
      o.a = smoothstep(0.0, 0.04, o.life) * (1.0 - smoothstep(0.45, 1.0, o.life));
    }
    case 1u: { // lumina swarm. P: x radius, y streams, z spin, w spread
      let streams = max(P.y, 1.0);
      let st = floor(h0 * streams);
      let ss = u32(st) + u32(w5.w) * 31u + 977u;
      let g0 = swH(ss, 11u); let g1 = swH(ss, 12u); let g2 = swH(ss, 13u); let g3 = swH(ss, 14u);
      let life = pl * (0.6 + 0.8 * h3);
      let cyc = age / life + h4; let gen = floor(cyc); o.life = fract(cyc);
      let gs = s + u32(gen) * 104729u;
      let j0 = swH(gs, 6u); let j1 = swH(gs, 7u); let j2 = swH(gs, 8u);
      let grow = 1.0 - exp(-age * 1.6);
      let nrm = normalize(vec3f((g0 - 0.5) * 1.6, 1.0, (g1 - 0.5) * 1.6));
      let T = mgBasisT(nrm); let B = cross(nrm, T);
      let dir = select(-1.0, 1.0, g2 > 0.3);
      let rad = P.x * (0.35 + 0.75 * g3) * grow;
      // particles cluster into comets along each stream
      let clump = floor(h1 * 3.0) / 3.0;
      let along = clump + g1 - dir * (j0 * j0 * 0.32) + (h2 - 0.5) * 0.03;
      let ang = (along + dir * age * P.z * (0.5 + 0.6 * g2) / (0.6 + g3)) * TAU + g0 * 6.0;
      let wob = 1.0 + 0.18 * sin(ang * 3.0 + g1 * 9.0 + age * 0.7);
      var q = (T * cos(ang) + B * sin(ang) * (0.7 + 0.3 * g1)) * rad * wob + nrm * (sin(ang * 2.0 + g3 * 7.0) * 0.22 * rad + (g2 - 0.5) * P.x * 0.5);
      
      let jit = swDir(j1, j2) * P.w * (0.15 + j1 * j1 * 1.2) * (0.25 + j0 * 1.6 + o.life * 0.5);
      q += jit + swCurl(q * 1.2, age * 0.6) * 0.06 * P.x;
      if (swH(s, 9u) > 0.86) { // free drifters
        q = swDir(j1, j2) * P.x * (0.4 + 1.1 * j0) * grow * vec3f(1, 0.7, 1) + swCurl(vec3f(j0, j1, j2) * 9.0, age * 0.5) * 0.3 + vec3f(0, o.life * 0.6, 0);
      }
      o.p = w0.xyz + q;
      o.p.y = max(o.p.y, w7.w + 0.05);
      o.a = smoothstep(0.0, 0.15, o.life) * (1.0 - smoothstep(0.6, 1.0, o.life)) * (0.55 + 0.45 * sin(age * (2.0 + h2 * 5.0) + h1 * 40.0));
    }
    case 2u: { // vortex. P: x base radius, y top radius, z height, w spin
      let life = pl * (0.6 + 0.8 * h3);
      let cyc = age / life + h4; let gen = floor(cyc); let u = fract(cyc); o.life = u;
      let gs = s + u32(gen) * 7919u;
      let j0 = swH(gs, 6u); let j1 = swH(gs, 7u);
      let hgt = pow(u, 0.85) * P.z * (0.55 + 0.6 * j1);
      let arm = floor(h0 * 5.0) / 5.0 * TAU;
      let ang = arm + (j0 - 0.5) * 1.6 + (u * pl) * P.w * (1.3 - 0.5 * u) + age * 0.8;
      var rad = mix(P.x, P.y, pow(u, 1.3)) * (0.55 + 0.9 * h2 * h2 + 0.2 * h1);
      rad *= 1.0 + 0.15 * sin(ang * 2.0 + h1 * 6.0);
      let sway = vec3f(sin(hgt * 0.7 + age * 1.3), 0, cos(hgt * 0.6 + age * 1.1)) * 0.12 * hgt;
      o.p = w0.xyz + vec3f(cos(ang) * rad, hgt + 0.05, sin(ang) * rad) + sway + ax * hgt + swCurl(vec3f(h0, h1, h2) * 7.0, age * 2.0) * 0.15;
      o.a = smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.7, 1.0, u));
    }
    case 3u: { // gather. P: x radius, y swirl
      let life = pl * (0.7 + 0.5 * h3);
      let t = (age - h4 * w9.z) / life; o.life = t;
      if (t < 0.0 || t > 1.0) { o.a = 0.0; return o; }
      var d = swDir(h0, h1);
      let k = select(vec3f(0, 1, 0), normalize(ax), dot(ax, ax) > 1e-6);
      let e = t * t * (1.5 - 0.5 * t);
      d = mgRot(d, k, (1.0 - e) * P.y * (0.6 + 0.8 * h2));
      o.p = w0.xyz + d * P.x * (0.5 + 0.7 * h2) * (1.0 - e);
      o.a = smoothstep(0.0, 0.3, t) * (1.0 - smoothstep(0.9, 1.0, t));
    }
    case 4u: { // flow along quadratic bezier origin -> X.xyz -> target. P: x spread, y swirl turns, z end spread
      let life = pl * (0.7 + 0.6 * h3);
      let cyc = age / life + h4; let u = fract(cyc); o.life = u;
      let gs = s + u32(floor(cyc)) * 7919u;
      let j0 = swH(gs, 6u); let j1 = swH(gs, 7u);
      let A = w0.xyz; let Cc = X.xyz; let Bp = w5.xyz;
      let m = 1.0 - u;
      let q = A * m * m + Cc * 2.0 * m * u + Bp * u * u;
      let T = normalize((Cc - A) * m + (Bp - Cc) * u + vec3f(1e-5));
      let N = mgBasisT(T); let Bn = cross(T, N);
      let strand = floor(h0 * 3.0) / 3.0;
      let ang = (strand + u * P.y) * TAU + (j0 - 0.5) * 1.2 + age;
      let r = mix(P.x, P.z, u) * (0.4 + 0.8 * j1) * (0.35 + 0.65 * sin(u * PI));
      o.p = q + (N * cos(ang) + Bn * sin(ang)) * r;
      o.a = smoothstep(0.0, 0.1, u) * (1.0 - smoothstep(0.85, 1.0, u));
      if (age < h4 * life * w9.z) { o.a = 0.0; }
    }
    case 5u: { // drift in ellipsoid ax. P: x wander, y rise
      let life = pl * (0.6 + 0.8 * h3);
      let cyc = age / life + h4; let u = fract(cyc); o.life = u;
      let gs = s + u32(floor(cyc)) * 7919u;
      let d = swDir(swH(gs, 6u), swH(gs, 7u)) * pow(swH(gs, 8u), 0.45);
      var q = w0.xyz + d * ax + swCurl(d * 5.0 + h0 * 9.0, age * 0.4) * P.x;
      q.y += (u - 0.5) * P.y;
      q += X.xyz * (u * life);
      q.y = max(q.y, w7.w + 0.03);
      o.p = q;
      o.a = smoothstep(0.0, 0.25, u) * (1.0 - smoothstep(0.6, 1.0, u)) * (0.6 + 0.4 * sin(age * (1.5 + h2 * 4.0) + h1 * 50.0));
    }
    case 6u: { // embers rising. P: x radius, y rise speed, z turbulence
      let life = pl * (0.5 + 1.0 * h3);
      let cyc = age / life + h4; let u = fract(cyc); o.life = u;
      let gs = s + u32(floor(cyc)) * 7919u;
      let a0 = swH(gs, 6u) * TAU; let r0 = sqrt(swH(gs, 7u)) * P.x;
      let t = u * life;
      var q = w0.xyz + vec3f(cos(a0) * r0, 0.0, sin(a0) * r0);
      q += vec3f(0, P.y * (0.6 + 0.8 * h2) * t, 0) + ax * t;
      q += swCurl(q * 2.0 + h1 * 20.0, t * 2.0) * P.z * t;
      o.p = q;
      o.a = smoothstep(0.0, 0.08, u) * (1.0 - u * u) * (0.6 + 0.4 * sin(t * 13.0 + h0 * 30.0));
      if (age < h4 * life * w9.z) { o.a = 0.0; }
    }
    case 7u: { // expanding ring around ax. P: x radius, y thickness, z spin
      let life = pl * (0.7 + 0.6 * h3);
      let t = (age - h4 * w9.z) / life; o.life = t;
      if (t < 0.0 || t > 1.0) { o.a = 0.0; return o; }
      let k = normalize(ax + vec3f(0, 1e-5, 0)); let T = mgBasisT(k); let B = cross(k, T);
      let e = 1.0 - pow(1.0 - t, 3.0);
      let ang = h0 * TAU + e * P.z;
      let r = P.x * e * (0.85 + 0.2 * h1) + (h2 - 0.5) * P.y;
      o.p = w0.xyz + (T * cos(ang) + B * sin(ang)) * r + k * ((swH(s, 8u) - 0.3) * P.y * (0.5 + e * 2.0));
      o.a = smoothstep(0.0, 0.05, t) * (1.0 - t) * (1.0 - t * 0.5);
    }
    case 8u: { // orbit. P: x radius, y spin, z thickness, w tilt/rings
      let life = pl * (0.6 + 0.8 * h3);
      let cyc = age / life + h4; let u = fract(cyc); o.life = u;
      var k = normalize(ax + vec3f(0, 1e-5, 0));
      let ring = floor(h0 * max(P.w, 1.0));
      if (P.w > 1.0) { k = normalize(mgRot(k, mgBasisT(k), (ring / P.w) * 2.4 + 0.3) ); k = mgRot(k, normalize(ax + vec3f(0, 1e-5, 0)), ring * 2.4 + age * 0.3); }
      let T = mgBasisT(k); let B = cross(k, T);
      let ang = h1 * TAU + age * P.y * (0.7 + 0.6 * h2) * select(1.0, -1.0, (u32(ring) & 1u) == 1u);
      let gs = s + u32(floor(cyc)) * 7919u;
      let r = P.x * (1.0 + (swH(gs, 6u) - 0.5) * P.z) ;
      o.p = w0.xyz + (T * cos(ang) + B * sin(ang)) * r + k * ((swH(gs, 7u) - 0.5) * P.z * P.x + X.x * u);
      o.a = smoothstep(0.0, 0.2, u) * (1.0 - smoothstep(0.6, 1.0, u));
    }
    default: { // 9: rain shed from a canopy rim. P: x radius, y fall
      let life = pl * (0.7 + 0.6 * h3);
      let cyc = age / life + h4; let u = fract(cyc); o.life = u;
      let gs = s + u32(floor(cyc)) * 7919u;
      let ang = swH(gs, 6u) * TAU; let t = u * life;
      let r = P.x * (0.97 + 0.05 * h1) + t * 0.5;
      o.p = w0.xyz + vec3f(cos(ang) * r, -4.9 * t * t, sin(ang) * r);
      o.a = (1.0 - u) * step(-P.y, -4.9 * t * t);
    }
  }
  return o;
}

@vertex fn vsSwarm(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> SpO {
  var lo = 0u; var hi = u32(mgU.b.x) - 1u;
  while (lo < hi) { let mid = (lo + hi + 1u) / 2u; if (u32(mgD[MG_SWARM + mid * 10u + 6u].z) <= ii) { lo = mid; } else { hi = mid - 1u; } }
  let b = MG_SWARM + lo * 10u;
  let w0 = mgD[b]; let w2 = mgD[b + 2u]; let w3 = mgD[b + 3u]; let w6 = mgD[b + 6u]; let w9 = mgD[b + 9u]; let w5 = mgD[b + 5u]; let X = mgD[b + 8u];
  let id = ii - u32(w6.z);
  let S = swEval(b, id, w0.w);
  var o: SpO;
  if (S.a * w9.x <= 0.002) { o.clip = vec4f(2, 2, 2, 1); return o; }
  var kind = u32(w6.w + 0.5);
  let seed = swH(id + u32(w5.w) * 7919u, 21u);
  let seed2 = swH(id + u32(w5.w) * 7919u, 22u);
  var axis = vec3f(0, 1, 0);
  var size = w3.w * S.s;
  if (kind == 12u) { kind = select(0u, 1u, seed2 > 0.92); if (kind == 1u) { size *= 2.6; } } // motes with occasional glints
  if (kind == 2u || kind == 9u) {
    let dt = 0.03;
    let S0 = swEval(b, id, w0.w - dt);
    if (S0.a > 0.0 && S0.life <= S.life) { axis = (S.p - S0.p) / dt * w9.y; } else { axis = vec3f(0); }
    let L = length(axis); if (L > 3.0) { axis *= 3.0 / L; }
  } else if (kind == 4u || kind == 8u || kind == 11u) {
    let t = w0.w * (2.0 + seed * 5.0) + seed2 * 30.0;
    axis = normalize(vec3f(sin(t), cos(t * 0.7 + seed * 9.0), sin(t * 1.3 + 1.0)));
  } else if (kind == 3u) { size *= 0.5 + S.life * 1.2; }
  else if (kind == 6u) { axis = vec3f(0, size * 3.0, 0); }
  var col = mix(w2.rgb, w3.rgb, saturate1(S.life));
  if (X.w > 0.5 && kind != 3u) { col = mix(w2.rgb, w3.rgb, seed2); } // per-particle palette mix
  if (spLit(kind)) { col *= 0.75 + 0.5 * seed; }
  var nearK = 1.0;
  if (!spLit(kind)) {
    size *= mix(1.0, 0.55, saturate1(S.life)); if (seed2 > 0.98 && kind != 1u) { size *= 1.8; }
    // motes drifting past the lens stay pin-points
    if (kind <= 1u) { let lim = distance(S.p, view.camPos.xyz) * select(0.028, 0.07, kind == 1u); if (size > lim) { nearK = mix(1.0, lim / size, 0.6); size = lim; } }
  }
  return spBuild(vi, S.p, size, vec4f(col, w2.w * S.a * w9.x * nearK), axis, kind, seed, S.life, 0.0);
}

@fragment fn fsSprite(i: SpO) -> @location(0) vec4f {
  if (mgClipPlane(i.wp)) { discard; }
  let kind = u32(i.info.x + 0.5);
  let uv = i.uv; let r = length(uv); let seed = i.info.y; let life = i.info.z;
  let sz = mgSceneZ(i.clip.xy);
  let dz = sz - mgViewZ(i.wp);
  let soft = saturate1(dz / i.info.w);
  let t = mgT();
  var e = 0.0;
  switch (kind) {
    case 0u: { // mote
      if (r > 1.0) { discard; }
      e = exp(-r * r * 16.0) * 1.5 + exp(-r * r * 4.5) * 0.12;
      e *= 1.0 - smoothstep(0.7, 1.0, r);
    }
    case 1u: { // glint
      if (r > 1.0) { discard; }
      let a = abs(uv);
      let star = exp(-a.x * 60.0) * exp(-a.y * 4.0) + exp(-a.y * 60.0) * exp(-a.x * 4.0);
      let d = abs(vec2f(uv.x + uv.y, uv.x - uv.y)) * 0.7071;
      let star2 = (exp(-d.x * 70.0) * exp(-d.y * 9.0) + exp(-d.y * 70.0) * exp(-d.x * 9.0)) * 0.35;
      e = (exp(-r * r * 90.0) * 2.0 + (star + star2) * 0.8 + exp(-r * r * 10.0) * 0.08) * (1.0 - smoothstep(0.7, 1.0, r));
    }
    case 2u: { // streak, head at +y
      let along = uv.y * 0.5 + 0.5;
      e = exp(-uv.x * uv.x * 9.0) * along * along * (1.0 - smoothstep(0.85, 1.0, along)) * 1.5;
    }
    case 3u: { // smoke
      if (r > 1.0) { discard; }
      let q = uv * 0.22 + vec2f(seed * 7.3, seed * 3.1) + vec2f(0, -life * 0.08);
      let n = tnoise(q).r; let n2 = tnoise(q * 2.7 + 0.5).g;
      let d = (1.0 - r * r) ;
      var a = saturate1((d * 1.1 - (1.0 - n) * 0.9 - (n2 - 0.5) * 0.5 - life * 0.25) * 1.6) * d;
      a = a * i.col.a * soft;
      let shade = 0.75 + 0.5 * n + 0.2 * uv.y;
      return vec4f((i.col.rgb * shade * i.fog.a + i.fog.rgb) * a, a);
    }
    case 4u: { // leaf
      let y = uv.y; let wdt = (1.0 - y * y) * (0.85 + 0.15 * sin(y * 3.0)) ;
      let xx = abs(uv.x + 0.12 * sin(y * 2.0 + seed * 9.0));
      let serr = 0.06 * sin(y * 40.0);
      if (xx > wdt * 0.95 + serr * wdt || dz < -0.02) { discard; }
      let vein = smoothstep(0.08, 0.0, xx) * 0.3 + smoothstep(0.9, 1.0, sin((y - xx * 0.6) * 22.0)) * 0.12;
      let a = saturate1(i.col.a * 1.5);
      if (a < ign(i.clip.xy)) { discard; }
      let c = i.col.rgb * (0.8 + 0.3 * (1.0 - xx) - vein + 0.25 * step(0.0, uv.x) * 0.5);
      return vec4f(c * i.fog.a + i.fog.rgb, 1.0);
    }
    case 5u: { // ring
      let w = max(i.ex.x, 0.012);
      let d = abs(r - 0.9);
      e = exp(-d * d / (w * w)) + exp(-d / (w * 5.0)) * 0.12;
      e *= 1.0 - smoothstep(0.95, 1.0, r);
    }
    case 6u: { // flame
      let y = uv.y * 0.5 + 0.5;
      let n = tnoise(vec2f(uv.x * 0.15 + seed * 5.0, y * 0.3 - t * 0.9 + seed)).r;
      let sway = (sin(t * 7.0 + seed * 20.0 + y * 3.0) * 0.08 + (n - 0.5) * 0.5) * y * y * (0.4 + i.ex.x);
      let x = uv.x - sway;
      let prof = sin(PI * pow(saturate1(y), 0.55)) * 0.62;
      let d = abs(x) / max(prof, 1e-3);
      let body = saturate1(1.0 - d) * smoothstep(0.0, 0.12, y);
      let f = smoothstep(0.0, 0.6, body - (n - 0.4) * y * i.ex.x);
      let core = smoothstep(0.35, 0.9, body) * (1.0 - smoothstep(0.2, 0.7, y));
      let col = mix(i.col.rgb * vec3f(1.0, 0.55, 0.3), i.col.rgb * vec3f(1.2, 1.5, 2.2), core);
      let base = vec3f(0.1, 0.15, 0.4) * (1.0 - smoothstep(0.0, 0.2, y)) * f * 0.3 * length(i.col.rgb) * 0.2;
      return mgEmit((col * f * (0.5 + core) + base) * soft * i.fog.a, f * 0.5);
    }
    case 7u: { // glow
      if (r > 1.0) { discard; }
      e = (exp(-r * r * 5.0) * 0.6 + exp(-r * 6.0) * 0.6) * (1.0 - smoothstep(0.6, 1.0, r));
    }
    case 8u: { // paper scrap
      let n = tnoise(uv * 0.3 + seed * 9.0).r;
      if (abs(uv.x) > 0.8 + (n - 0.5) * 0.6 || abs(uv.y) > 0.85 + (n - 0.5) * 0.5 || dz < -0.02) { discard; }
      if (saturate1(i.col.a * 1.5) < ign(i.clip.xy)) { discard; }
      let lines = step(0.6, fract(uv.y * 5.0)) * step(abs(uv.x), 0.55) * step(0.4, tnoise(uv * 0.8 + seed).a) * 0.35;
      let c = i.col.rgb * (1.0 - lines) * (0.85 + 0.2 * uv.x);
      return vec4f(c * i.fog.a + i.fog.rgb, 1.0);
    }
    case 9u: { // droplet
      let along = uv.y * 0.5 + 0.5;
      let a = saturate1(exp(-uv.x * uv.x * 6.0) * max(sin(saturate1(along) * PI), 0.0) * i.col.a * soft);
      let lit = min(i.col.rgb, vec3f(1.5 / max(world.world.y, 0.05)));
      return vec4f((lit * 1.3 * i.fog.a + i.fog.rgb) * a, a * 0.6);
    }
    case 10u: { // flake / dust mote (lit)
      if (r > 1.0) { discard; }
      let a = (1.0 - smoothstep(0.2, 1.0, r)) * i.col.a * soft;
      return vec4f((i.col.rgb * i.fog.a + i.fog.rgb) * a, a);
    }
    case 11u: { // shard of light
      let d = abs(uv.x) * 2.2 + abs(uv.y);
      let inside = 1.0 - smoothstep(0.85, 1.0, d);
      let rim = smoothstep(0.5, 0.95, d) * inside;
      let facet = 0.5 + 0.5 * step(0.0, uv.x + uv.y * 0.3);
      e = inside * (0.18 * facet + rim * 0.9);
    }
    default: { e = exp(-r * r * 8.0); }
  }
  e *= soft;
  return mgEmit(i.col.rgb * e * i.fog.a, saturate1(e) * i.col.a);
}
`;

// ------------------------------------------------------------------ volumes & decals
export const VOLUME = /* wgsl */`
struct VoO {
  @builtin(position) clip: vec4f,
  @location(0) @interpolate(flat) id: u32,
  @location(1) @interpolate(flat) lit: vec4f,
};
// v0 center, radius | v1 color, intensity | v2 axis/end, kind | v3 params | v4 params2 | v5 extra

@vertex fn vsVol(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VoO {
  var o: VoO;
  let b = MG_VOL + ii * 6u;
  let v0 = mgD[b]; let v2 = mgD[b + 3u - 1u]; let v3 = mgD[b + 3u]; let v5 = mgD[b + 5u];
  let kind = u32(v2.w + 0.5);
  var c = v0.xyz; var R = v0.w;
  if (kind == 1u) { c = (v0.xyz + v2.xyz) * 0.5; R = distance(v0.xyz, v2.xyz) * 0.5 + v0.w; }
  let k = mgCorner(vi);
  o.id = ii;
  o.lit = vec4f(0, 0, 0, mgFog(c).a);
  if (kind == 2u && v5.x > 0.0) { o.lit = vec4f(mgLight(c, vec3f(0, 1, 0), 1.0), o.lit.a); }
  let toC = c - view.camPos.xyz; let d = length(toC);
  let z = dot(toC, view.camFwd.xyz);
  if (d < R * 1.6 || z < R * 1.2) {
    if (z < -R) { o.clip = vec4f(2, 2, 2, 1); return o; }
    o.clip = vec4f(k, 0.5, 1.0); return o;
  }
  // conservative billboard
  let f = toC / d; let rt = normalize(cross(f, view.camUp.xyz) + vec3f(1e-6, 0, 0)); let up = cross(rt, f);
  let s = R * d / sqrt(max(d * d - R * R, 1e-4)) * 1.02;
  o.clip = view.viewProj * vec4f(c + (rt * k.x + up * k.y) * s, 1.0);
  return o;
}

// Integral of 1/(h^2 + x^2) over [t0,t1] for a point whose closest approach is at tc with distance h.
fn mgInscatter(h: f32, tc: f32, t0: f32, t1: f32) -> f32 {
  return (atan((t1 - tc) / h) - atan((t0 - tc) / h)) / h;
}

fn mgSigil(p: vec2f, t: f32, reveal: f32) -> f32 {
  let r = length(p); let a = atan2(p.y, p.x);
  var e = 0.0;
  let lw = 0.008;
  let ring = smoothstep(lw * 1.5, 0.0, abs(r - 0.95)) + smoothstep(lw * 1.5, 0.0, abs(r - 0.80)) * 0.8 + smoothstep(lw * 1.5, 0.0, abs(r - 0.42)) * 0.8;
  // ticks between rings
  let seg = 48.0; let ta = fract(a / TAU * seg + t * 0.05);
  let tick = smoothstep(0.08, 0.0, abs(ta - 0.5)) * step(0.83, r) * step(r, 0.83 + 0.04 + 0.05 * step(0.5, fract(floor(a / TAU * seg + t * 0.05) / 4.0)));
  // interlaced heptagram-like petals
  let q = rot2(-t * 0.15) * p;
  var pet = 0.0;
  for (var k = 0; k < 7; k++) {
    let an = f32(k) / 7.0 * TAU; let cc = vec2f(cos(an), sin(an)) * 0.40;
    pet = max(pet, smoothstep(lw * 1.6, 0.0, abs(length(q - cc) - 0.40)));
  }
  let ang01 = fract(a / TAU + 0.5);
  let m = smoothstep(reveal, reveal - 0.08, ang01 * 0.9);
  e = (ring + tick * 0.7) * m + pet * 0.6 * smoothstep(reveal * 1.2 - 0.2, reveal * 1.2 - 0.5, r) * step(r, 0.8);
  return e;
}

@fragment fn fsVol(i: VoO) -> @location(0) vec4f {
  let b = MG_VOL + i.id * 6u;
  let v0 = mgD[b]; let v1 = mgD[b + 1u]; let v2 = mgD[b + 2u]; let P = mgD[b + 3u]; let P2 = mgD[b + 4u]; let v5 = mgD[b + 5u];
  let kind = u32(v2.w + 0.5);
  let uv = i.clip.xy * view.viewport.zw;
  let raw = textureLoad(mgDepth, vec2i(i.clip.xy), 0);
  let ro = view.camPos.xyz;
  let far = worldFromDepth(uv, max(raw, 1e-7));
  let rd = normalize(far - ro);
  let tS = select(distance(far, ro), 1e6, raw <= 0.0);
  let t = mgT();
  let C = v0.xyz; let R = v0.w;
  var e = vec3f(0.0);

  if (kind == 0u) { // point glow. P.x core size
    let tc = dot(C - ro, rd); let h2 = max(dot(C - ro, C - ro) - tc * tc, 0.0);
    if (h2 > R * R) { discard; }
    let half_ = sqrt(R * R - h2);
    let t0 = max(tc - half_, 0.0); let t1 = min(tc + half_, tS);
    if (t1 <= t0) { discard; }
    let core = max(P.x, 0.01);
    let h = sqrt(h2 + core * core);
    let win = pow(saturate1(1.0 - h2 / (R * R)), 2.0);
    // subtract the value at the boundary so it fades to zero
    let I = mgInscatter(h, tc, t0, t1) - (t1 - t0) / (R * R + core * core);
    e = v1.rgb * v1.w * max(I, 0.0) * core * 0.32 * win;
  } else if (kind == 1u) { // beam glow from C to v2.xyz
    let ba = v2.xyz - C; let L = length(ba); let bd = ba / max(L, 1e-5);
    // closest points between ray and segment
    let w0 = ro - C; let bb = dot(rd, bd); let dd = dot(rd, w0); let ee = dot(bd, w0);
    let den = max(1.0 - bb * bb, 1e-4);
    var s = clamp((ee - bb * dd) / den, 0.0, L);
    var tr = clamp(dot(C + bd * s - ro, rd), 0.0, tS);
    s = clamp(dot(ro + rd * tr - C, bd), 0.0, L);
    let Q = C + bd * s;
    let tc = dot(Q - ro, rd); let h2 = dot(Q - ro, Q - ro) - tc * tc;
    if (h2 > R * R) { discard; }
    let core = max(P.x, 0.01); let h = sqrt(max(h2, 0.0) + core * core);
    let half_ = sqrt(R * R - max(h2, 0.0));
    let t0 = max(tc - half_, 0.0); let t1 = min(tc + half_, tS);
    if (t1 <= t0) { discard; }
    let win = pow(saturate1(1.0 - h2 / (R * R)), 2.0);
    let along = s / max(L, 1e-4);
    let taper = mix(1.0, P.y, along);
    e = v1.rgb * v1.w * max(mgInscatter(h, tc, t0, t1) - (t1 - t0) / (R * R + core * core), 0.0) * core * 0.32 * win * taper;
  } else if (kind == 2u || kind == 7u) { // raymarched mist (2) or fire (7). v2.xyz = ellipsoid scale
    let sc = max(v2.xyz, vec3f(0.01)) * R;
    let o = (ro - C) / sc; let d = rd / sc;
    let a = dot(d, d); let bb = dot(o, d); let cc = dot(o, o) - 1.0; let disc = bb * bb - a * cc;
    if (disc <= 0.0) { discard; }
    let sq = sqrt(disc); let t0 = max((-bb - sq) / a, 0.0); let t1 = min((-bb + sq) / a, tS);
    if (t1 <= t0) { discard; }
    let N = 14; let dt = (t1 - t0) / f32(N);
    let j = ign(i.clip.xy + fract(t * 7.0) * 60.0 * step(0.5, 1.0 - world.clock.w));
    var acc = vec3f(0.0); var tr = 1.0;
    let seed = P.w;
    for (var k = 0; k < N; k++) {
      let tt = t0 + (f32(k) + j) * dt;
      let wp = ro + rd * tt; let q = (wp - C) / sc;
      let rr = length(q);
      if (kind == 2u) {
        // P: x density, y noise scale, z swirl speed, w seed ; P2: xyz flow, w erosion
        var sp = wp - C;
        let an = t * P.z + q.y * 1.5;
        let cs = cos(an); let sn = sin(an);
        sp = vec3f(cs * sp.x - sn * sp.z, sp.y, sn * sp.x + cs * sp.z);
        let nq = sp * P.y + P2.xyz * t + seed;
        let n = tnoise3(nq).r; let n2 = tnoise3(nq * 2.6 + 0.37).g;
        let shell = select(mix(1.0 - rr * rr, exp(-mgSq((rr - 0.7) * 4.0)), v5.y), 1.0, v5.w > 0.0);
        var hollow = mix(1.0, smoothstep(0.1, 0.6, length(q.xz)), v5.z);
        if (v5.w > 0.0) { // funnel
          let hy = q.y * 0.5 + 0.5; let fr = mix(0.25, 0.95, pow(hy, 1.1)); let rr2 = length(q.xz) / fr;
          let az = atan2(sp.z, sp.x); let arm = 0.5 + 0.5 * sin(az * 3.0 - hy * 9.0 + n * 3.0);
          hollow = exp(-mgSq((rr2 - 0.72) * 3.2)) * smoothstep(0.0, 0.1, hy) * (1.0 - smoothstep(0.35, 0.95, hy)) * (0.25 + 1.1 * arm * arm) * (1.3 - hy * 0.6);
        }
        let den = saturate1((n * 0.75 + n2 * 0.45 - 0.45 - P2.w) * 2.5 + shell * 0.6 - 0.3) * saturate1(shell * 1.5) * hollow * P.x;
        let al = 1.0 - exp(-den * dt);
        acc += tr * al * (v1.rgb * v1.w * (0.4 + 1.2 * n2) );
        if (v5.x > 0.0) { acc += tr * al * i.lit.rgb * v1.rgb * v5.x / max(mgU.a.x, 1e-4) * (0.6 + 0.6 * (q.y * 0.5 + 0.5)); }
        tr *= 1.0 - al * select(0.35, 1.0, v5.x > 0.0);
      } else {
        // fire: P.x density, P.y noise scale, P.z rise speed
        let y = q.y * 0.5 + 0.5;
        let nq = (wp - C) * P.y + vec3f(seed, -t * P.z, seed * 0.7);
        let n = tnoise3(nq).r; let n2 = tnoise3(nq * 2.3 + vec3f(0.1, -t * P.z * 0.7, 0.3)).g;
        let shape = 1.0 - length(vec3f(q.x, q.y * 0.95, q.z) * vec3f(0.85 + y * 1.1, 1.0, 0.85 + y * 1.1));
        let f = saturate1((shape * 1.9 - (1.0 - n) * (0.7 + y * 0.9) - (n2 - 0.5) * 1.1 - P2.w) * 2.0) * (1.0 - smoothstep(0.8, 1.0, rr));
        let heat = f * f * (1.0 - y * 0.6);
        let col = mix(vec3f(0.8, 0.10, 0.015), vec3f(1.0, 0.40, 0.07), saturate1(heat * 1.6)) + vec3f(0.5, 0.4, 0.2) * pow(heat, 3.0);
        acc += tr * col * v1.rgb * f * (0.3 + heat * 2.0) * dt * P.x * v1.w;
        tr *= exp(-f * dt * P.x * 0.25);
      }
      if (tr < 0.03) { break; }
    }
    let fogT = i.lit.a;
    if (kind == 2u && v5.x > 0.0) { return vec4f(acc * mgU.a.x * fogT, (1.0 - tr) * fogT); }
    return vec4f(mgHot(acc) * mgU.a.x * fogT, (1.0 - tr) * mgU.a.z * select(1.0, 0.3, kind == 2u));
  } else {
    // decals projected on scene depth. v2.xyz normal. P: x progress, y param, z thickness(depth range), w seed
    if (raw <= 0.0) { discard; }
    let rel = far - C; let n = normalize(v2.xyz);
    let hgt = dot(rel, n);
    let range = max(P.z, 0.05);
    if (abs(hgt) > range) { discard; }
    let T = mgBasisT(n); let B = cross(n, T);
    let p = vec2f(dot(rel, T), dot(rel, B)) / R;
    let r = length(p);
    if (r > 1.0) { discard; }
    let fadeH = 1.0 - smoothstep(range * 0.5, range, abs(hgt));
    var m = 0.0;
    if (kind == 3u) { // shock ring
      let w = 0.02 + P.y * 0.1;
      let rr = P.x * 0.92;
      let nz = tnoise(p * 0.8 + P.w).r;
      let d = r - rr + (nz - 0.5) * 0.06;
      m = exp(-d * d / (w * w)) + select(0.0, exp(d * 6.0) * 0.25 * (0.5 + nz), d < 0.0);
    } else if (kind == 4u) { // sigil
      m = mgSigil(p, t + P.w * 10.0, P.x) ;
      m += exp(-r * r * 3.0) * 0.06 * P.x;
      m *= 0.7 + 0.6 * tnoise(p * 0.7 + t * 0.05).r;
    } else if (kind == 5u) { // glowing fissures / embers
      let vo = voronoi2(p * 5.0 + P.w * 13.0);
      let nz = tnoise(p * 0.9 + P.w).r;
      let crack = smoothstep(0.07, 0.0, vo.y) * smoothstep(1.0, 0.2, r + (nz - 0.5) * 0.6);
      let spk = smoothstep(0.72, 0.9, tnoise(p * 2.5 + P.w).a) * (1.0 - r);
      let cool = P.x;
      m = (crack * 1.2 + spk * 0.8 + exp(-r * r * 6.0) * 0.3) * saturate1((1.0 - cool) * 1.6 - r * 0.8 - nz * 0.4);
      let char_ = (1.0 - smoothstep(0.3, 0.9, r + (nz - 0.5) * 0.5)) * P.y * fadeH;
      let col = mix(v1.rgb, v1.rgb * vec3f(1.0, 0.4, 0.2), saturate1(cool + r * 0.5));
      let em = mgEmit(col * v1.w * m * fadeH * i.lit.a, 0.0);
      return vec4f(em.rgb, char_ * 0.6);
    } else { // soft caustic shimmer
      let q = (p + (tnoise(p * 0.35 + P.w + t * 0.02).rg - 0.5) * 0.8) * 3.0;
      var c = 0.0; var z = q + P.w;
      for (var k = 0; k < 3; k++) {
        let fk = f32(k);
        z += vec2f(sin(z.y * 1.7 + t * 0.7 + fk), cos(z.x * 1.9 - t * 0.6 + fk * 2.0)) * 0.6;
        c += pow(0.5 + 0.5 * sin(z.x * 2.3 + z.y * 1.3), 6.0) * 0.33;
      }
      let rip = pow(0.5 + 0.5 * sin(r * 22.0 - t * 2.5 + c * 3.0), 3.0);
      let fall = exp(-r * r * 3.5) * (1.0 - smoothstep(0.6, 1.0, r));
      m = (c * 0.35 + rip * 0.06 + 0.10) * fall;
    }
    e = v1.rgb * v1.w * m * fadeH * (1.0 - smoothstep(0.93, 1.0, r));
  }
  return mgEmit(e * i.lit.a, 0.0);
}
`;

// ------------------------------------------------------------------ distortion
export const DISTORT = /* wgsl */`
struct DiO { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) id: u32, @location(2) wp: vec3f };
// d0 center, radius | d1 kind, strength, progress, seed | d2 axis/scale | d3 extra
@vertex fn vsDist(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> DiO {
  var o: DiO; let b = MG_DIST + ii * 4u; let d0 = mgD[b]; let d2 = mgD[b + 2u];
  let c = mgCorner(vi);
  let sy = select(1.0, d2.w, d2.w > 0.0);
  let wp = d0.xyz + view.camRight.xyz * c.x * d0.w + view.camUp.xyz * c.y * d0.w * sy;
  o.clip = view.viewProj * vec4f(wp, 1.0); o.uv = c; o.id = ii; o.wp = wp; return o;
}
@fragment fn fsDist(i: DiO) -> @location(0) vec4f {
  let b = MG_DIST + i.id * 4u; let d0 = mgD[b]; let d1 = mgD[b + 1u];
  let r = length(i.uv); if (r > 1.0) { discard; }
  let kind = u32(d1.x + 0.5); let t = mgT();
  let suv = i.clip.xy * view.viewport.zw;
  let z = mgViewZ(i.wp);
  let sz = mgSceneZ(i.clip.xy);
  let vis = saturate1((sz - z + d0.w * 0.5) / max(d0.w * 0.5, 0.05));
  let scale = d1.y * vis * clamp(d0.w / max(z, 0.3), 0.0, 1.5);
  var off = vec2f(0.0); var mask = 1.0 - smoothstep(0.5, 1.0, r);
  if (kind == 0u) { // heat haze
    let q = vec2f(i.uv.x * 0.35 + d1.w, i.uv.y * 0.3 - t * 0.45);
    let n = tnoise(q).rg - 0.5; let n2 = tnoise(q * 2.3 + vec2f(0.3, -t * 0.3)).rg - 0.5;
    off = (n + n2 * 0.5) * 0.05;
  } else if (kind == 1u) { // shockwave
    let d = r - d1.z * 0.85; let w = exp(-d * d * 120.0);
    off = normalize(i.uv + 1e-5) * vec2f(1, -1) * w * 0.06 * sign(d + 0.03);
    mask = 1.0 - smoothstep(0.9, 1.0, r);
  } else if (kind == 2u) { // lens / swirl
    let k = (1.0 - r) * (1.0 - r);
    let q = rot2(d1.z * k) * i.uv;
    off = (q * (1.0 - 0.5 * k) - i.uv) * vec2f(0.25, -0.25);
  } else { // rising shimmer column
    let q = vec2f(i.uv.x * 0.5 + d1.w, i.uv.y * 0.25 - t * 0.2);
    off = (tnoise(q).rg - 0.5) * 0.03;
  }
  off *= scale * mask * vec2f(1.0 / view.camRight.w, 1.0);
  var s2 = clamp(suv + off, vec2f(0.001), vec2f(0.999));
  if (mgSceneZ(s2 * view.viewport.xy) < z - d0.w) { s2 = suv; }
  let col = textureSampleLevel(mgScene, linearClamp, s2, 0.0).rgb;
  let a = saturate1(mask * vis * 4.0) * step(1e-6, scale);
  return vec4f(col * a, a);
}
`;

// ------------------------------------------------------------------ shells (shield canopy, bubbles, domes)
export const SHELL = /* wgsl */`
struct ShO { @builtin(position) clip: vec4f, @location(0) wp: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) id: u32, @location(4) fog: vec4f, @location(5) @interpolate(flat) lit: vec3f };
// h0 center, radius | h1 color, intensity | h2 open(0..1), kind, seed, rain | h3 yscale, arc(max polar angle), age, ribs | h4 tilt xyz / hit dir, hit strength
const SH_U = 40u; const SH_V = 14u;
@vertex fn vsShell(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> ShO {
  var o: ShO; let b = MG_SHELL + ii * 5u;
  let h0 = mgD[b]; let h2 = mgD[b + 2u]; let h3 = mgD[b + 3u]; let h4 = mgD[b + 4u];
  let q = vi / 6u; let c = mgCorner(vi) * 0.5 + 0.5;
  let u = (f32(q % SH_U) + c.x) / f32(SH_U); let v = (f32(q / SH_U) + c.y) / f32(SH_V);
  let kind = u32(h2.y + 0.5);
  let az = u * TAU;
  var pol = v * h3.y;
  let ribs = h3.w;
  var lp: vec3f; var n: vec3f;
  if (kind == 0u) {
    // umbrella canopy: panels sag between ribs, scalloped hem
    let ph = fract(u * ribs); let sag = sin(ph * PI);
    pol = v * h3.y * (1.0 - 0.07 * sag * v);
    let open = h2.x;
    pol *= mix(0.25, 1.0, open);
    n = vec3f(sin(pol) * cos(az), cos(pol), sin(pol) * sin(az));
    let rr = 1.0 - 0.035 * sag * v;
    lp = n * rr;
    lp.y = (lp.y - cos(h3.y)) ;
  } else {
    n = vec3f(sin(pol) * cos(az), cos(pol), sin(pol) * sin(az)); lp = n;
  }
  var p = lp * vec3f(1.0, h3.x, 1.0) * h0.w;
  var nn = normalize(n / vec3f(1.0, h3.x, 1.0));
  if (kind == 0u) { p.x += h4.x * p.y; p.z += h4.z * p.y; }
  let wp = h0.xyz + p;
  o.clip = view.viewProj * vec4f(wp, 1.0);
  o.wp = wp; o.n = nn; o.lp = vec3f(u, v, 0); o.id = ii;
  if (kind != 0u) { o.lp = n; }
  o.fog = mgFog(wp);
  o.lit = ambientDiffuse(h0.xyz, vec3f(0, 1, 0), world.camInterior.w) + mgU.d.rgb * world.camInterior.w + world.lightColor.rgb * 0.08 * (1.0 - world.camInterior.w);
  return o;
}
@fragment fn fsShell(i: ShO) -> @location(0) vec4f {
  if (mgClipPlane(i.wp)) { discard; }
  let b = MG_SHELL + i.id * 5u;
  let h0 = mgD[b]; let h1 = mgD[b + 1u]; let h2 = mgD[b + 2u]; let h3 = mgD[b + 3u]; let h4 = mgD[b + 4u];
  let kind = u32(h2.y + 0.5); let t = mgT(); let seed = h2.z;
  let V = normalize(view.camPos.xyz - i.wp);
  let N = normalize(i.n);
  let nv = abs(dot(N, V)); let fr = pow(1.0 - nv, 3.0);
  let soft = saturate1((mgSceneZ(i.clip.xy) - mgViewZ(i.wp)) / 0.25);
  var e = 0.0; var film = 0.0;
  if (kind == 0u) {
    let u = i.lp.x; let v = i.lp.y; let ribs = h3.w;
    let ph = fract(u * ribs); let dr = min(ph, 1.0 - ph);
    let rib = exp(-dr * dr * 2500.0 / (0.3 + v)) * (0.35 + 0.65 * v);
    let hem = exp(-mgSq((1.0 - v) * 40.0));
    let hem2 = exp(-mgSq((0.93 - v) * 70.0)) * 0.3;
    // flowing water-light down the panels
    let fl = tnoise(vec2f(u * 6.0 + seed, v * 0.35 - t * 0.25)).r;
    let fl2 = tnoise(vec2f(u * 14.0 + seed, v * 0.2 - t * 0.4)).g;
    let streak = smoothstep(0.55, 0.85, fl2) * 0.25 * v;
    // raindrop ripples
    var rip = 0.0;
    if (h2.w > 0.01) {
      let g = vec2f(u * 18.0, v * 5.0); let cell = floor(g); let f = fract(g) - 0.5;
      let hh = hash12(cell + seed);
      let cyc = t * (0.8 + hh) + hh * 10.0; let ph2 = fract(cyc);
      let on = step(hash12(cell + floor(cyc) * 1.7), h2.w);
      let jit = (hash22(cell + floor(cyc)) - 0.5) * 0.4;
      let d = length(f - jit);
      rip = exp(-mgSq((d - ph2 * 0.32) * 28.0)) * (1.0 - ph2) * on;
    }
    let apex = exp(-v * 9.0) * 0.8;
    let reveal = smoothstep(h2.x * 1.15, h2.x * 1.15 - 0.15, v);
    e = (rib * 0.55 + hem * 0.9 + hem2 + streak + rip * 0.9 + apex + fr * 0.35 + (fl - 0.3) * 0.08) * reveal;
    film = (0.05 + fr * 0.25 + 0.04 * fl) * reveal;
    let irid = mix(h1.rgb, h1.rgb * vec3f(1.15, 1.0, 0.85), 0.5 + 0.5 * sin(v * 6.0 + fl * 5.0 + nv * 4.0));
    let em = mgHot(irid * max(e, 0.0) * h1.w) * mgU.a.x;
    let a = saturate1(film * min(h1.w * 1.5, 1.0)) * soft;
    let refl = i.lit * mix(vec3f(1.0), h1.rgb, 0.5);
    return vec4f((em * soft + refl * a) * i.fog.a + i.fog.rgb * a, a);
  }
  // bubble / ward
  let L = normalize(i.lp);
  let n = tnoise3(L * 0.35 + vec3f(seed, t * 0.05, 0)).r;
  let n2 = tnoise3(L * 0.9 - vec3f(0, t * 0.08, seed)).g;
  let lat = asin(clamp(L.y, -1.0, 1.0)); let lon = atan2(L.z, L.x);
  // fine meridian lattice
  let g1 = abs(fract(lon / TAU * 16.0 + lat * 0.8) - 0.5); let g2 = abs(fract(lon / TAU * 16.0 - lat * 0.8) - 0.5);
  let lat1 = exp(-mgSq((0.5 - g1) * 40.0)) + exp(-mgSq((0.5 - g2) * 40.0));
  var hit = 0.0;
  if (h4.w > 0.0) { let d = acos(clamp(dot(L, normalize(h4.xyz)), -1.0, 1.0)); let w = (1.0 - h4.w) * 2.5; hit = (exp(-mgSq((d - w) * 6.0)) + exp(-d * 5.0)) * h4.w; }
  let front = h2.x * 1.3 - 0.15; let rv = (L.y * 0.5 + 0.5); let m = smoothstep(front + 0.1, front - 0.1, (1.0 - rv) * 0.8 + n * 0.3);
  let edge = exp(-mgSq(((1.0 - rv) * 0.8 + n * 0.3 - front) * 14.0)) * step(h2.x, 0.99);
  e = (fr * 0.6 + lat1 * (0.02 + fr * 0.25 + hit * 0.8) + smoothstep(0.6, 0.85, n2) * 0.06 + hit * 0.9) * m + edge * 1.5;
  film = (0.02 + fr * 0.12) * m;
  let em = mgHot(h1.rgb * e * h1.w) * mgU.a.x;
  let a = film * soft * min(h1.w, 1.0);
  return vec4f((em * soft + i.lit * h1.rgb * a) * i.fog.a, a);
}
`;
