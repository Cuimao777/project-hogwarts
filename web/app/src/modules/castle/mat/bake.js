// GPU baking of tileable surface textures from the CPU block layouts.
import { LAYOUT_NAMES, getLayout, rasterIds } from './layout.js';

export const TEX = 1024;
export const IDN = 512;

const NOISE = /* wgsl */`
fn hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hf(x: u32) -> f32 { return f32(hu(x) & 0xffffffu) / 16777216.0; }
fn h2(c: vec2i, s: u32) -> f32 { return hf((u32(c.x) * 73856093u) ^ (u32(c.y) * 19349663u) ^ (s * 83492791u)); }
fn wr(c: vec2i, p: vec2i) -> vec2i { return ((c % p) + p) % p; }
fn gr(c: vec2i, p: vec2i, s: u32) -> vec2f { let a = h2(wr(c, p), s) * 6.2831853; return vec2f(cos(a), sin(a)); }
// periodic gradient noise, p in cells, per = period in cells. returns ~[-1,1]
fn gn(x: vec2f, per: vec2i, s: u32) -> f32 {
  let i = vec2i(floor(x)); let f = fract(x); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(gr(i, per, s), f); let b = dot(gr(i + vec2i(1, 0), per, s), f - vec2f(1, 0));
  let c = dot(gr(i + vec2i(0, 1), per, s), f - vec2f(0, 1)); let d = dot(gr(i + vec2i(1, 1), per, s), f - vec2f(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.4;
}
fn fbm(uv: vec2f, per: vec2i, oct: i32, s: u32) -> f32 {
  var a = 0.5; var t = 0.0; var n = 0.0; var p = per;
  for (var i = 0; i < oct; i++) { t += a * gn(uv * vec2f(p), p, s + u32(i) * 7u); n += a; a *= 0.5; p *= 2; }
  return t / n;
}
// periodic worley: x=F1, y=F2-F1, z=cell rand
fn wor(x: vec2f, per: vec2i, s: u32) -> vec3f {
  let i = vec2i(floor(x)); let f = fract(x); var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let c = i + vec2i(k, y); let w = wr(c, per);
    let o = vec2f(h2(w, s), h2(w, s + 1u)); let r = vec2f(f32(k), f32(y)) + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = h2(w, s + 2u); } else if (d < d2) { d2 = d; }
  } }
  return vec3f(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}
`;

const BAKE = NOISE + /* wgsl */`
struct P { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: size, kind, joint, bevel   b: rough, chip, bulge, depth   c: wobble, round, layer, seed   d: flags(floor,heavy,scale,copper)
@group(0) @binding(0) var<uniform> U: P;
@group(0) @binding(1) var<storage, read> blocks: array<vec4f>; // 2 per block: rect, (seed,0,0,0)
@group(0) @binding(2) var<storage, read> ids: array<u32>;
@group(0) @binding(3) var<storage, read_write> hbuf: array<vec4f>; // height(m), mortar, grain, wear
@group(0) @binding(4) var<storage, read_write> hbuf2: array<vec4f>; // rand, ao, 0, 0
const N: i32 = ${TEX};

fn idAt(p: vec2f) -> u32 {
  let q = vec2i(floor(fract(p / U.a.x) * f32(N)));
  return ids[(q.y % N) * N + (q.x % N)];
}
struct Blk { lo: vec2f, sz: vec2f, seed: f32, id: u32 };
fn blk(p: vec2f) -> Blk {
  var b: Blk; b.id = idAt(p);
  let r = blocks[b.id * 2u]; let S = U.a.x;
  var q = p - r.xy; q = q - S * floor((q + (S - (r.zw - r.xy)) * 0.5) / S);
  b.lo = q; b.sz = r.zw - r.xy; b.seed = blocks[b.id * 2u + 1u].x; return b;
}
fn br(b: Blk, k: u32) -> f32 { return hf(b.id * 16u + k + u32(U.c.w) * 977u); }

@compute @workgroup_size(8, 8) fn gen(@builtin(global_invocation_id) g: vec3u) {
  let S = U.a.x; let kind = i32(U.a.y);
  let uv = (vec2f(g.xy) + 0.5) / f32(N);
  let p = uv * S;
  let sd = u32(U.c.w);
  var h = 0.0; var mortar = 0.0; var grain = 0.5; var wear = 0.0; var rnd = 0.5; var ao = 1.0;
  let cells = i32(S * 2.0); let fsc = clamp(0.03 / max(U.a.w, 0.01), 0.35, 1.5);

  if (kind == 0) { // masonry
    let joint = U.a.z; let bevel = U.a.w; let rough = U.b.x; let chip = U.b.y; let bulge = U.b.z; let depth = U.b.w; let wob = U.c.x; let rnd0 = U.c.y;
    let w = vec2f(fbm(uv, vec2i(cells * 2), 3, sd + 1u), fbm(uv, vec2i(cells * 2), 3, sd + 2u)) * wob * 2.0;
    let b = blk(p + w);
    let e2 = min(b.lo, b.sz - b.lo);
    var e = min(e2.x, e2.y);
    let cr = max(rnd0 * (0.5 + br(b, 1u)), bevel * 0.8);
    if (e2.x < cr && e2.y < cr) { e = cr - length(vec2f(cr) - e2); }
    // angular breaks: each corner of a rough stone is struck off at its own angle, and edges lean
    let facet = U.d.w;
    if (facet > 0.0) {
      let cx = select(0u, 1u, b.lo.x > b.sz.x * 0.5); let cy = select(0u, 2u, b.lo.y > b.sz.y * 0.5);
      let k = cx + cy;
      let fa = hf(b.id * 31u + k * 5u + 7u); let fb = hf(b.id * 31u + k * 5u + 8u);
      let lim = min(b.sz.x, b.sz.y) * 0.28;
      let cut = min(facet * (0.15 + 1.4 * fa * fa), lim);
      let ang = 0.35 + fb * 0.9;
      let dir = vec2f(cos(ang), sin(ang));
      e = min(e, (dot(e2, dir) - cut) );
      // one leaning side per stone
      let lean = (hf(b.id * 31u + 29u) - 0.5) * min(facet * 0.9, lim * 0.5);
      let side = select(b.sz.y - b.lo.y, b.lo.y, lean > 0.0);
      e = min(e, side - abs(lean) * (b.lo.x / b.sz.x));
    }
    // chipped arrises
    let cc = max(4, i32(f32(cells * 4) * fsc)); let cn = fbm(uv, vec2i(cc), 2, sd + 3u);
    let cn2 = gn(uv * f32(cells * 3), vec2i(cells * 3), sd + 4u);
    let corner = 1.0 - smoothstep(0.0, bevel * 4.0 + 0.03, length(e2));
    let chipAmt = chip * (0.4 + br(b, 2u));
    // sparse, broader spalls rather than a beaded edge
    let spall = smoothstep(0.12, 0.4, fbm(uv, vec2i(max(3, cc / 2)), 2, sd + 6u) + cn * 0.35);
    // crisp, angular nicks along the arris
    let nick = abs(fract(dot(b.lo, vec2f(9.0, 7.0)) * fsc + br(b, 2u) * 7.0 + cn * 2.0) - 0.5) * 2.0;
    let nickM = smoothstep(0.2, 0.45, gn(uv * f32(cells * 5), vec2i(cells * 5), sd + 8u));
    e -= spall * bevel * 0.6 * chipAmt + nick * nickM * bevel * 0.7 * chipAmt + corner * max(cn2 + 0.1, 0.0) * bevel * 1.2 * chipAmt;
    let jw = joint * (0.7 + 0.6 * (gn(uv * f32(cells * 4), vec2i(cells * 4), sd + 5u) * 0.5 + 0.5));
    let px = S / f32(N);
    let inside = smoothstep(jw * 0.5 - px * 0.3, jw * 0.5 + max(px * 1.0, joint * 0.25), e);
    let prof = clamp((e - jw * 0.5) / bevel, 0.0, 1.0);
    let bev = mix(1.0 - (1.0 - prof) * (1.0 - prof), prof, 0.85);
    // face
    let c = b.lo / b.sz * 2.0 - 1.0;
    let off = vec2f(br(b, 3u), br(b, 4u)) * 37.0;
    let q = b.lo + off;
    let big = vec2i(4096);
    let qs = q * clamp(fsc * 1.2, 0.5, 1.2); let f1 = gn(qs * 4.0, big, 11u) * 0.6 + gn(qs * 11.0, big, 12u) * 0.3 + gn(qs * 29.0, big, 13u) * 0.14 + gn(q * 80.0, big, 14u) * 0.06;
    let strata = gn(vec2f(q.x * 3.0, q.y * 28.0) + f1, big, 15u);
    let tilt = (vec2f(br(b, 5u), br(b, 6u)) - 0.5) * 2.0;
    let dome = (1.0 - c.x * c.x) * (1.0 - c.y * c.y);
    let soft = br(b, 7u);
    var face = depth * (0.7 + 0.6 * br(b, 8u)) + dot(tilt, b.lo - b.sz * 0.5) * (0.012 + rough * 0.03) + dome * bulge * 1.2;
    face += f1 * (0.002 + rough * 0.0035) * (0.5 + soft) / fsc;
    // split faces: a few planar facets meeting in crisp ridges
    if (rough > 0.4) {
      let fa = br(b, 13u) * 6.283; let fd = vec2f(cos(fa), sin(fa));
      let fb2 = fa + 1.3 + br(b, 14u) * 1.5; let fd2 = vec2f(cos(fb2), sin(fb2));
      let rel = b.lo - b.sz * (0.3 + 0.4 * vec2f(br(b, 15u), br(b, 3u)));
      let jag = gn(q * 14.0, big, 41u) * 0.012;
      let s1 = dot(rel, fd) + jag; let s2 = dot(rel, fd2) - jag;
      let amp = (rough - 0.3) * 0.16;
      face -= min(max(s1, 0.0) * amp + max(s2, 0.0) * amp * 0.7, depth * 0.4);
      // stepped cleavage
      let cl = (gn(vec2f(q.x * 4.0, q.y * 7.0) * fsc, big, 42u) + gn(q * 30.0, big, 43u) * 0.06) * 3.0;
      face += (floor(cl) + smoothstep(0.85, 1.0, fract(cl))) * 0.0022 * rough;
    }
    face += strata * 0.0015 * (0.3 + rough) * step(0.5, br(b, 9u));
    // pitting on softer stones
    let pit = wor(q * 30.0 + f1 * 2.0, big, 21u);
    let pitm = step(0.85, soft) * smoothstep(0.3, 0.05, pit.x) * step(0.7, pit.z) * smoothstep(0.0, 0.3, f1);
    face -= pitm * 0.004 * (0.5 + rough);
    // tooling marks on dressed ashlar
    if (rough < 0.4) { face += sin((q.x + q.y * 0.7) * 260.0 + f1 * 6.0) * 0.0004; }
    // occasional cracked block
    var crack = 0.0;
    if (br(b, 10u) > 0.975) {
      let ang = br(b, 11u) * 3.14; let dir = vec2f(cos(ang), sin(ang));
      let d = abs(dot(b.lo - b.sz * 0.5, dir) + gn(q * 9.0, big, 31u) * 0.04 + gn(q * 30.0, big, 32u) * 0.01);
      crack = (1.0 - smoothstep(0.001, 0.006, d)) * smoothstep(-0.3, 0.2, gn(q * 3.0, big, 33u));
    }
    let mg = gn(uv * f32(N / 4), vec2i(N / 4), sd + 9u);
    let mh = mg * 0.002;
    h = mix(mh + depth * 0.1, max(face, depth * 0.55) * mix(0.6, 1.0, bev), inside) - crack * depth * 0.3 * inside;
    mortar = max(1.0 - inside, crack * 0.55);
    // mineral mottling, bedding and a weathered rim on each stone
    let mott = gn(q * 2.3, big, 16u) * 0.6 + gn(q * 5.1 + f1, big, 17u) * 0.4;
    let bed = gn(vec2f(q.x * 1.2, q.y * 9.0) + mott * 1.5, big, 18u) * (0.3 + br(b, 9u));
    let rim = (1.0 - smoothstep(0.0, 0.03 + 0.04 * soft, e)) * (br(b, 12u) - 0.45);
    grain = clamp(0.5 + f1 * 0.5 + mott * 0.4 + bed * 0.16 + strata * 0.08 - pitm * 0.3 + rim * 0.5, 0.0, 1.0);
    grain = mix(0.5 + mg * 0.35 + gn(uv * f32(N / 16), vec2i(N / 16), sd + 10u) * 0.2, grain, inside);
    wear = (1.0 - bev) * inside;
    rnd = b.seed;
    ao = mix(0.8, 1.0, smoothstep(0.0, bevel * 0.8 + jw, e)) * (1.0 - crack * 0.25) * (1.0 - pitm * 0.2);
  } else if (kind == 1) { // slates
    let joint = U.a.z; let depth = U.b.w; let heavy = U.d.y; let scale = U.d.z;
    var b = blk(p);
    var fx = b.lo.x / b.sz.x; var fy = b.lo.y / b.sz.y;
    let big = vec2i(4096);
    // irregular lower edge: shift lookup
    let edgeN = gn(vec2f(p.x * 18.0, f32(b.id % 97u)), big, 5u);
    var lift = (br(b, 1u) * 0.13 + (br(b, 9u) - 0.5) * (fx - 0.5) * 0.14 + max(edgeN + 0.3, 0.0) * (0.1 + heavy * 0.12)) * b.sz.y;
    if (scale > 0.5) { let cx = fx * 2.0 - 1.0; lift = (1.0 - sqrt(max(0.0, 1.0 - cx * cx))) * b.sz.x * 0.5; }
    else {
      // broken corner
      let cdist = select(b.lo.x, b.sz.x - b.lo.x, br(b, 2u) > 0.5);
      if (br(b, 3u) > 0.7) { lift += max(0.0, 0.06 - cdist) * (0.6 + heavy); }
    }
    var under = 0.0;
    if (b.lo.y < lift) { b = blk(p - vec2f(0.0, b.lo.y + 0.004)); fx = b.lo.x / b.sz.x; fy = 1.0 + (b.lo.y) / b.sz.y * 0.0; under = 1.0; }
    let q = b.lo + vec2f(br(b, 4u), br(b, 5u)) * 50.0;
    let ex = min(b.lo.x, b.sz.x - b.lo.x);
    let gap = (1.0 - smoothstep(joint * 0.4, joint * 1.2 + heavy * 0.01, ex + edgeN * 0.002)) * (1.0 - under);
    let f1 = gn(q * vec2f(6.0, 9.0), big, 11u) * 0.5 + gn(q * 25.0, big, 12u) * 0.3 + gn(q * 70.0, big, 13u) * 0.2;
    let cleft = gn(vec2f(q.x * 4.0 + q.y * 2.0, q.y * 14.0), big, 14u);
    // riven terraces: stepped layers of the split
    let ca = (br(b, 10u) - 0.5) * 1.6; let cq = vec2f(q.x * cos(ca) - q.y * sin(ca), q.x * sin(ca) + q.y * cos(ca));
    let tv = (gn(cq * vec2f(3.0, 7.0), big, 15u) + gn(cq * 22.0, big, 16u) * 0.15) * 4.0;
    let terr = floor(tv) + smoothstep(0.75, 1.0, fract(tv));
    let flake = smoothstep(0.7, 0.85, fract(tv)) * (1.0 - smoothstep(0.9, 1.0, fract(tv)));
    let stain = gn(q * vec2f(5.0, 2.0), big, 17u);
    let tilt = (br(b, 6u) - 0.5) * (0.5 + heavy);
    let yy = select(b.lo.y / b.sz.y, 1.0, under > 0.5);
    h = depth * (1.15 - yy) * (0.8 + 0.4 * br(b, 7u)) + (fx - 0.5) * tilt * depth + f1 * depth * (0.16 + heavy * 0.25) + cleft * depth * 0.1 + terr * depth * (0.1 + heavy * 0.05) * (0.5 + br(b, 11u));
    let lipd = select(b.lo.y - lift, 1.0, under > 0.5);
    h *= mix(0.75, 1.0, smoothstep(0.0, 0.006 + heavy * 0.015, lipd));
    h -= gap * depth * 0.5;
    if (under > 0.5) { h = -depth * 0.1; }
    mortar = max(gap, under * 0.7);
    grain = clamp(0.5 + f1 * 0.5 + cleft * 0.25 + terr * 0.09 + flake * 0.3 + stain * 0.35, 0.0, 1.0);
    wear = (1.0 - smoothstep(0.0, 0.02 + heavy * 0.03, lipd)) + gap * 0.3;
    rnd = b.seed;
    ao = mix(1.0, 0.45, smoothstep(0.55, 1.05, yy)) * (1.0 - gap * 0.5) * (1.0 - under * 0.5);
    fy = yy;
  } else if (kind == 2) { // lead / copper sheet
    let b = blk(p); let depth = U.b.w; let cu = U.d.w;
    let ex = min(b.lo.x, b.sz.x - b.lo.x);
    let rw = mix(0.035, 0.018, cu);
    let roll = sqrt(max(0.0, 1.0 - (ex / rw) * (ex / rw)));
    let big = vec2i(4096);
    let q = b.lo + br(b, 1u) * 20.0;
    let wav = gn(q * 2.5, big, 3u) * 0.6 + gn(q * 7.0, big, 4u) * 0.3 + gn(q * 20.0, big, 5u) * 0.1;
    let lap = smoothstep(0.0, 0.03, b.lo.y);
    h = roll * depth + wav * 0.006 + (1.0 - b.lo.y / b.sz.y) * 0.008 * lap;
    let streak = gn(vec2f(p.x * 14.0, p.y * 0.8), vec2i(i32(S * 14.0), 4096), 8u) * 0.5 + gn(vec2f(p.x * 40.0, p.y * 2.0), vec2i(i32(S * 40.0), i32(S * 2.0)), 9u) * 0.3;
    let blot = fbm(uv, vec2i(6), 5, sd);
    grain = clamp(0.5 + streak * 0.5 + blot * 0.7, 0.0, 1.0);
    mortar = (1.0 - lap) * 0.8;
    wear = roll;
    rnd = b.seed;
    ao = mix(0.6, 1.0, smoothstep(rw * 0.8, rw * 2.2, ex)) * mix(0.6, 1.0, smoothstep(0.0, 0.08, b.sz.y - b.lo.y));
    ao = max(ao, roll);
  } else { // planks
    let b = blk(p); let depth = U.b.w; let big = vec2i(4096);
    let q = b.lo + vec2f(br(b, 1u), br(b, 2u)) * 30.0;
    let ex = min(b.lo.x, b.sz.x - b.lo.x); let ey = min(b.lo.y, b.sz.y - b.lo.y);
    let e = min(ex, ey);
    let warp = gn(q * vec2f(6.0, 0.8), big, 3u);
    let rings = sin((q.x * 90.0 + warp * 9.0 + gn(q * vec2f(20.0, 1.5), big, 4u) * 3.0));
    let fib = gn(q * vec2f(160.0, 6.0), big, 5u);
    let split = smoothstep(0.75, 0.9, gn(q * vec2f(40.0, 1.2), big, 6u) + 0.3 * warp);
    let inside = smoothstep(0.002, 0.008, e);
    h = (depth * (0.7 + 0.5 * br(b, 3u)) + rings * 0.0008 + fib * 0.0008 + warp * 0.002 - split * 0.004) * inside;
    mortar = max(1.0 - inside, split * 0.7);
    grain = clamp(0.5 + rings * 0.18 + fib * 0.25 + warp * 0.3, 0.0, 1.0);
    wear = 1.0 - smoothstep(0.0, 0.03, e);
    rnd = b.seed; ao = mix(0.4, 1.0, smoothstep(0.0, 0.02, e));
  }
  let i = i32(g.y) * N + i32(g.x);
  hbuf[i] = vec4f(h, mortar, grain, clamp(wear, 0.0, 1.0));
  hbuf2[i] = vec4f(rnd, ao, 0.0, 0.0);
}
`;

const RESOLVE = /* wgsl */`
struct P { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
@group(0) @binding(0) var<uniform> U: P;
@group(0) @binding(1) var<storage, read> hbuf: array<vec4f>;
@group(0) @binding(2) var<storage, read> hbuf2: array<vec4f>;
@group(0) @binding(3) var outA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(4) var outB: texture_storage_2d<rgba8unorm, write>;
const N: i32 = ${TEX};
fn H(x: i32, y: i32) -> f32 { return hbuf[((y + N) % N) * N + ((x + N) % N)].x; }
@compute @workgroup_size(8, 8) fn res(@builtin(global_invocation_id) g: vec3u) {
  let x = i32(g.x); let y = i32(g.y); let i = y * N + x;
  let px = U.a.x / f32(N);
  let dx = (H(x + 1, y) - H(x - 1, y)) / (2.0 * px); let dy = (H(x, y + 1) - H(x, y - 1)) / (2.0 * px);
  let nk = select(1.0, mix(1.0, 0.75, U.b.x), U.a.y < 0.5);
  let n = normalize(vec3f(-dx * nk, -dy * nk, 1.0));
  let v = hbuf[i]; let w = hbuf2[i];
  // local cavity from a ring of taps
  var occ = 0.0; let R = max(2, i32(U.b.w * 1.5 / px));
  for (var k = 0; k < 8; k++) { let a = f32(k) * 0.785398; let o = vec2i(vec2f(cos(a), sin(a)) * f32(R)); occ += clamp((H(x + o.x, y + o.y) - v.x) / (U.b.w + 0.002), 0.0, 1.0); }
  let ao = clamp(w.y * (1.0 - occ / 8.0 * select(0.9, 0.6, U.a.y < 0.5)), 0.0, 1.0);
  let hn = clamp(v.x / (U.b.w * 2.5 + U.b.z * 2.0), 0.0, 1.0);
  textureStore(outA, vec2i(x, y), vec4f(n.xy * 0.5 + 0.5, hn, ao));
  textureStore(outB, vec2i(x, y), vec4f(w.x, v.y, v.z, v.w));
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn mip(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(dst); if (g.x >= d.x || g.y >= d.y) { return; }
  let p = vec2i(g.xy) * 2;
  let c = textureLoad(src, p, 0) + textureLoad(src, p + vec2i(1, 0), 0) + textureLoad(src, p + vec2i(0, 1), 0) + textureLoad(src, p + vec2i(1, 1), 0);
  textureStore(dst, vec2i(g.xy), c * 0.25);
}`;

// Generic tileable detail / weathering textures.
// layer 0: r fbm, g fbm2, b worley cells, a fine grain
// layer 1: rg detail normal, b height, a lichen/spots
// layer 2: r vertical streaks, g cracks, b blotches, a fine streaks
const DETAIL = NOISE + /* wgsl */`
@group(0) @binding(0) var o0: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(1) var o1: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var o2: texture_storage_2d<rgba8unorm, write>;
fn dh(uv: vec2f) -> f32 {
  let w = wor(uv * 24.0, vec2i(24), 77u);
  return fbm(uv, vec2i(8), 6, 51u) * 1.2 + (1.0 - abs(gn(uv * 16.0, vec2i(16), 52u))) * 0.25 - smoothstep(0.3, 0.0, w.x) * step(0.6, w.z) * 0.25;
}
@compute @workgroup_size(8, 8) fn det(@builtin(global_invocation_id) g: vec3u) {
  let N = 1024.0; let uv = (vec2f(g.xy) + 0.5) / N; let c = vec2i(g.xy);
  let a = fbm(uv, vec2i(4), 7, 1u); let b = fbm(uv + a * 0.05, vec2i(6), 6, 2u);
  let w = wor(uv * 10.0, vec2i(10), 3u);
  let f = gn(uv * 128.0, vec2i(128), 4u) * 0.6 + gn(uv * 256.0, vec2i(256), 5u) * 0.4;
  textureStore(o0, c, vec4f(saturate(a * 1.3 + 0.5), saturate(b * 1.3 + 0.5), saturate(w.x), saturate(f * 0.8 + 0.5)));
  let e = 1.0 / N; let h = dh(uv);
  let n = vec2f(dh(uv + vec2f(e, 0)) - h, dh(uv + vec2f(0, e)) - h) * 18.0;
  let lw = wor(uv * 14.0 + b * 0.6, vec2i(14), 9u);
  let lw2 = fbm(uv, vec2i(32), 4, 10u); let lich = smoothstep(0.40, 0.22, lw.x + lw2 * 0.45 + f * 0.1) * step(0.6, lw.z) * saturate(0.6 + lw2 * 2.0);
  textureStore(o1, c, vec4f(saturate(n * 0.5 + 0.5), saturate(h * 0.8 + 0.5), lich * (0.4 + 0.6 * fract(lw.z * 7.0))));
  let s1 = fbm(uv, vec2i(24, 2), 5, 21u); let s2 = fbm(uv, vec2i(90, 5), 3, 22u);
  let cw = wor(uv * 5.0 + vec2f(a, b) * 0.9 + f * 0.02, vec2i(5), 23u);
  let crack = (1.0 - smoothstep(0.0, 0.018, cw.y)) * smoothstep(-0.05, 0.15, fbm(uv, vec2i(3), 3, 24u));
  let bl = fbm(uv + vec2f(b, a) * 0.12, vec2i(5), 6, 25u);
  textureStore(o2, c, vec4f(saturate(s1 * 1.4 + 0.5), crack, saturate(bl * 1.4 + 0.5), saturate(s2 * 1.4 + 0.5)));
}`;

/** With `early`, returns the textures at once and fills them when the kernels have compiled (`ready`). */
export async function bakeTextures(gpu, early = false) {
  const dev = gpu.device, L = LAYOUT_NAMES.length, mips = Math.log2(TEX) + 1;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_DST;
  const mk = (label, n, layers, m) => gpu.createTexture({ label, size: [n, n, layers], format: 'rgba8unorm', mipLevelCount: m, usage });
  const A = mk('castle.surfA', TEX, L, mips), B = mk('castle.surfB', TEX, L, mips), D = mk('castle.detail', 1024, 3, 11);
  const ID = gpu.createTexture({ label: 'castle.ids', size: [IDN, IDN, L], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const pipes = Promise.all([
    gpu.compute('castle.bake', BAKE, { entryPoint: 'gen' }), gpu.compute('castle.resolve', RESOLVE, { entryPoint: 'res' }),
    gpu.compute('castle.mip', MIP, { entryPoint: 'mip' }), gpu.compute('castle.detail', DETAIL, { entryPoint: 'det' })]);
  const arr = (t) => t.createView({ dimension: '2d-array' });
  const table = []; const offsets = [];
  for (const name of LAYOUT_NAMES) {
    const Ly = getLayout(name);
    offsets.push(table.length / 4);
    for (let i = 0; i < Ly.count; i++) { const o = i * 5; table.push(Ly.blocks[o], Ly.blocks[o + 1], Ly.blocks[o + 2], Ly.blocks[o + 3]); }
  }
  const out = { A: arr(A), B: arr(B), D: arr(D), ID: arr(ID), table: new Float32Array(table), offsets };
  out.ready = pipes.then(([pGen, pRes, pMip, pDet]) => {
  if (!(pGen && pRes && pMip)) { out.table = new Float32Array(0); offsets.length = 0; }
  const view = (t, l, m = 0) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const genMips = (pass, t, l, n, m) => { pass.setPipeline(pMip); for (let k = 1; k < m; k++) { pass.setBindGroup(0, gpu.bindGroup(pMip, [view(t, l, k - 1), view(t, l, k)])); const s = Math.max(1, n >> k); pass.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8)); } };
  const tmp = [];
  const hb = gpu.createBuffer({ size: TEX * TEX * 16, usage: GPUBufferUsage.STORAGE }), hb2 = gpu.createBuffer({ size: TEX * TEX * 16, usage: GPUBufferUsage.STORAGE });
  tmp.push(hb, hb2);
  const enc = dev.createCommandEncoder(); const pass = enc.beginComputePass();
  if (pGen && pRes && pMip) LAYOUT_NAMES.forEach((name, li) => {
    const Ly = getLayout(name);
    const kind = { coursed: 0, snecked: 0, slate: 1, sheet: 2, planks: 3 }[Ly.kind];
    const u = new Float32Array([Ly.size, kind, Ly.joint || 0, Ly.bevel || 0, Ly.rough || 0, Ly.chip || 0, Ly.bulge || 0, Ly.depth, Ly.wobble || 0, Ly.round || 0, li, li + 1, Ly.floor || 0, Ly.heavy || 0, Ly.scale || 0, Ly.copper || Ly.facet || 0]);
    const bd = new Float32Array(Ly.count * 8);
    for (let i = 0; i < Ly.count; i++) { const o = i * 5; bd.set([Ly.blocks[o], Ly.blocks[o + 1], Ly.blocks[o + 2], Ly.blocks[o + 3], Ly.blocks[o + 4], 0, 0, 0], i * 8); }
    const ub = gpu.createBuffer({ data: u, usage: GPUBufferUsage.UNIFORM }), bb = gpu.createBuffer({ data: bd, usage: GPUBufferUsage.STORAGE });
    const ib = gpu.createBuffer({ data: Uint32Array.from(rasterIds(Ly, TEX)), usage: GPUBufferUsage.STORAGE });
    tmp.push(ub, bb, ib);
    pass.setPipeline(pGen); pass.setBindGroup(0, gpu.bindGroup(pGen, [ub, bb, ib, hb, hb2])); pass.dispatchWorkgroups(TEX / 8, TEX / 8);
    pass.setPipeline(pRes); pass.setBindGroup(0, gpu.bindGroup(pRes, [ub, hb, hb2, view(A, li), view(B, li)])); pass.dispatchWorkgroups(TEX / 8, TEX / 8);
    genMips(pass, A, li, TEX, mips); genMips(pass, B, li, TEX, mips);
    // id map: rg = id, b = seed
    const ids = rasterIds(Ly, IDN), px = new Uint8Array(IDN * IDN * 4);
    for (let i = 0; i < ids.length; i++) { px[i * 4] = ids[i] & 255; px[i * 4 + 1] = ids[i] >> 8; px[i * 4 + 2] = Ly.blocks[ids[i] * 5 + 4] * 255; px[i * 4 + 3] = 255; }
    dev.queue.writeTexture({ texture: ID, origin: [0, 0, li] }, px, { bytesPerRow: IDN * 4 }, [IDN, IDN, 1]);
  });
  if (pDet && pMip) { pass.setPipeline(pDet); pass.setBindGroup(0, gpu.bindGroup(pDet, [view(D, 0), view(D, 1), view(D, 2)])); pass.dispatchWorkgroups(128, 128); for (let l = 0; l < 3; l++) genMips(pass, D, l, 1024, 11); }
  pass.end();
  dev.queue.submit([enc.finish()]);
  dev.queue.onSubmittedWorkDone().then(() => tmp.forEach((b) => b.destroy()));
  });
  if (!early) await out.ready;
  return out;
}
