// GPU-baked tileable PBR texture arrays for the grounds materials.
// texA: rgb = albedo multiplier * 0.5, a = height
// texB: rg = tangent normal xy, b = roughness offset * 0.5 + 0.5, a = secondary mask (blend to color2)

export const TEX = {
  rubble: 0, ashlar: 1, drystone: 2, brick: 3, slate: 4, shingle: 5, thatch: 6, planks: 7,
  timber: 8, harl: 9, bark: 10, cobble: 11, soil: 12, turf: 13, cloth: 14, metal: 15,
  dressed: 16, flags: 17, ballast: 18, marble: 19, skin: 20, paint: 21, straw: 22, weatherboard: 23,
};
// meters covered by one tile, and relief depth in meters
export const TEX_INFO = [
  [4.0, 0.07], [4.0, 0.03], [3.0, 0.12], [2.0, 0.016], [3.0, 0.03], [3.0, 0.04], [3.0, 0.06], [2.4, 0.014],
  [2.0, 0.012], [4.0, 0.03], [3.0, 0.08], [3.0, 0.05], [3.0, 0.05], [3.0, 0.03], [2.0, 0.02], [2.0, 0.006],
  [2.5, 0.02], [4.0, 0.03], [2.0, 0.06], [3.0, 0.004], [1.0, 0.01], [2.0, 0.006], [2.0, 0.05], [2.4, 0.03],
];
const SIZE = 1024;

const HASH = /* wgsl */`
fn hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hi(c: vec2i, s: u32) -> f32 { return f32(hu((bitcast<u32>(c.x) * 1597334677u) ^ hu(bitcast<u32>(c.y) * 3812015801u + s * 2654435761u)) & 0xffffffu) / 16777216.0; }
fn h2(c: vec2i, s: u32) -> vec2f { return vec2f(hi(c, s), hi(c, s + 101u)); }
fn wr(c: vec2i, p: vec2i) -> vec2i { return ((c % p) + p) % p; }
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
`;
// Basis noise, generated once: N0 = (fbm 4 cells/6 oct, fbm other, single octave 8 cells, ridged), N1 = (worley d 8 cells, id, voronoi edge, id)
const BASIS = HASH + /* wgsl */`
@group(0) @binding(0) var o0: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var o1: texture_storage_2d<rgba16float, write>;
fn gr(c: vec2i, p: i32, s: u32, d: vec2f) -> f32 { let a = hi(wr(c, vec2i(p)), s) * 6.2831853; return dot(vec2f(cos(a), sin(a)), d); }
fn pn(uv: vec2f, p: i32, s: u32) -> f32 {
  let x = uv * f32(p); let i = vec2i(floor(x)); let f = fract(x);
  let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(gr(i, p, s, f), gr(i + vec2i(1, 0), p, s, f - vec2f(1, 0)), u.x), mix(gr(i + vec2i(0, 1), p, s, f - vec2f(0, 1)), gr(i + vec2i(1, 1), p, s, f - vec2f(1, 1)), u.x), u.y) * 1.5;
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 1024.0;
  var f1 = 0.0; var f2 = 0.0; var rg = 0.0; var a = 0.5; var n = 0.0; var p = 4;
  for (var i = 0; i < 7; i++) {
    let v1 = pn(uv, p, u32(i) * 7u); let v2 = pn(uv, p, 100u + u32(i) * 7u);
    f1 += a * v1; f2 += a * v2; let r = 1.0 - abs(v1); if (i < 5) { rg += a * r * r; }
    n += a; a *= 0.5; p *= 2;
  }
  textureStore(o0, id.xy, vec4f(f1 / n, f2 / n, pn(uv, 8, 300u), rg / 0.97));
  let P = vec2i(8); let x = uv * 8.0; let i = vec2i(floor(x)); let f = fract(x);
  var md = 9.0; var mr = vec2f(0); var mg = vec2i(0);
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) { let g = vec2i(k, y); let r = vec2f(g) + 0.05 + h2(wr(i + g, P), 5u) * 0.9 - f; let d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } } }
  var me = 9.0;
  for (var y = -2; y <= 2; y++) { for (var k = -2; k <= 2; k++) { let g = mg + vec2i(k, y); let r = vec2f(g) + 0.05 + h2(wr(i + g, P), 5u) * 0.9 - f; let dr = r - mr; if (dot(dr, dr) > 1e-5) { me = min(me, dot(0.5 * (mr + r), normalize(dr))); } } }
  textureStore(o1, id.xy, vec4f(sqrt(md), hi(wr(i + mg, P), 9u), me, 0.0));
}`;

const GEN = HASH + /* wgsl */`
const N: f32 = ${SIZE}.0;
@group(0) @binding(0) var outA: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(1) var outR: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(2) var<uniform> cfg: vec4u;
@group(0) @binding(3) var n0: texture_2d<f32>;
@group(0) @binding(4) var n1: texture_2d<f32>;
@group(0) @binding(5) var nsm: sampler;
fn soff(s: u32) -> vec2f { return vec2f(f32(hu(s) & 1023u), f32(hu(s + 77u) & 1023u)) / 1024.0; }
fn rep(p: vec2i, base: f32) -> vec2f { return max(round(vec2f(p) / base), vec2f(1.0)); }
fn S0(uv: vec2f) -> vec4f { return textureSampleLevel(n0, nsm, uv, 0.0); }
fn pn(uv: vec2f, p: vec2i, s: u32) -> f32 { return S0(uv * rep(p, 8.0) + soff(s)).b; }
fn fbm(uv: vec2f, p: vec2i, oct: i32, s: u32) -> f32 {
  let r = rep(p, 4.0); let q = select(uv, uv.yx, (s & 1u) == 1u); let rr = select(r, r.yx, (s & 1u) == 1u);
  let v = S0(q * rr + soff(s));
  // fewer octaves of the analytic version had more contrast
  return select(v.r, v.g, (s & 2u) == 2u) * (1.0 + f32(max(6 - oct, 0)) * 0.12);
}
fn fb(uv: vec2f, p: i32, oct: i32, s: u32) -> f32 { return fbm(uv, vec2i(p), oct, s); }
fn ridge(uv: vec2f, p: vec2i, oct: i32, s: u32) -> f32 { return S0(uv * rep(p, 4.0) + soff(s)).a; }
struct Cell { d1: f32, edge: f32, id: f32, c: vec2i, rel: vec2f };
fn vor(uv: vec2f, p: vec2i, jit: f32, s: u32) -> Cell {
  let q = uv * rep(p, 8.0) + soff(s);
  let t = vec2i(floor(fract(q) * 1024.0));
  let v = textureLoad(n1, t, 0);
  var c: Cell; c.d1 = v.r; c.edge = v.b; c.c = vec2i(i32(v.g * 4096.0), i32(s)); c.id = fract(v.g * 7.31 + f32(s) * 0.137); c.rel = vec2f(v.r * 0.7, v.r * 0.4) * (fract(v.g * 13.0) - 0.5) * 2.0; return c;
}
fn wor(uv: vec2f, p: vec2i, s: u32) -> vec2f {
  let q = uv * rep(p, 8.0) + soff(s);
  let v = textureSampleLevel(n1, nsm, q, 0.0);
  return vec2f(v.r, fract(textureLoad(n1, vec2i(floor(fract(q) * 1024.0)), 0).g * 5.17 + f32(s) * 0.311));
}

// Irregular coursed blocks. Returns edge distance (in uv units), block id, local coords.
struct Blk { e: f32, id: f32, id2: f32, l: vec2f, sz: vec2f, c: vec2i };
fn blocks(uv: vec2f, rows: i32, cols: i32, irr: f32, split: f32, s: u32) -> Blk {
  // row boundaries jittered
  let y = fract(uv.y) * f32(rows);
  var r = i32(floor(y));
  let b0 = f32(r) + (hi(vec2i(r % rows, 0), s) - 0.5) * irr;
  let b1 = f32(r + 1) + (hi(vec2i((r + 1) % rows, 0), s) - 0.5) * irr;
  var y0 = b0; var y1 = b1;
  if (y < b0) { r -= 1; y1 = b0; y0 = f32(r) + (hi(vec2i((r + rows) % rows, 0), s) - 0.5) * irr; }
  else if (y > b1) { r += 1; y0 = b1; y1 = f32(r + 1) + (hi(vec2i((r + 1) % rows, 0), s) - 0.5) * irr; }
  let rr = (r + rows) % rows;
  let nc = max(1, cols + i32(floor((hi(vec2i(rr, 5), s) - 0.5) * irr * f32(cols) * 0.8 + 0.5)));
  let off = hi(vec2i(rr, 9), s) * f32(nc) * step(0.001, irr) + f32(rr % 2) * 0.5;
  let x = fract(uv.x) * f32(nc) + off;
  var k = i32(floor(x));
  let kk = ((k % nc) + nc) % nc;
  let a0 = f32(k) + (hi(vec2i(kk, rr), s + 3u) - 0.5) * irr;
  let a1 = f32(k + 1) + (hi(vec2i((kk + 1) % nc, rr), s + 3u) - 0.5) * irr;
  var x0 = a0; var x1 = a1;
  if (x < a0) { k -= 1; x1 = a0; x0 = f32(k) + (hi(vec2i(((k % nc) + nc) % nc, rr), s + 3u) - 0.5) * irr; }
  else if (x > a1) { k += 1; x0 = a1; x1 = f32(k + 1) + (hi(vec2i(((k + 1) % nc + nc) % nc, rr), s + 3u) - 0.5) * irr; }
  var c = vec2i(((k % nc) + nc) % nc, rr);
  var sub = 0;
  // snecks: split some blocks horizontally, then one half vertically
  if (split > 0.0 && hi(c, s + 21u) < split) {
    let ym = mix(y0, y1, 0.35 + 0.3 * hi(c, s + 22u));
    if (y < ym) { y1 = ym; sub = 1; } else { y0 = ym; sub = 2; }
    if (hi(c, s + 23u + u32(sub)) < 0.6) {
      let xm = mix(x0, x1, 0.3 + 0.4 * hi(c, s + 30u + u32(sub)));
      if (x < xm) { x1 = xm; sub += 4; } else { x0 = xm; sub += 8; }
    }
  }
  let sc = vec2f(1.0 / f32(nc), 1.0 / f32(rows));
  var o: Blk;
  o.sz = vec2f(x1 - x0, y1 - y0) * sc;
  let q = vec2f(x - x0, y - y0) * sc;
  o.l = q / o.sz;
  let ee = min(q, o.sz - q);
  o.e = min(ee.x, ee.y);
  o.c = c + vec2i(sub * 977, sub * 31);
  o.id = hi(o.c, s + 40u); o.id2 = hi(o.c, s + 41u);
  return o;
}
fn rbox(l: vec2f, sz: vec2f, rad: f32) -> f32 {
  let q = abs(l - 0.5) * sz - (sz * 0.5 - rad);
  return -(length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - rad);
}

struct O { c: vec3f, h: f32, r: f32, m: f32 };

fn tint(id: f32, id2: f32, amt: f32) -> vec3f {
  let v = 1.0 + (id - 0.5) * amt;
  let w = (id2 - 0.5) * amt * 0.5;
  return vec3f(v * (1.0 + w), v, v * (1.0 - w * 1.2));
}

fn stoneGrain(uv: vec2f, s: u32) -> f32 { return fb(uv, 16, 5, s) * 0.6 + fb(uv, 128, 2, s + 3u) * 0.4; }

fn gen(layer: u32, uv: vec2f) -> O {
  var o: O; o.c = vec3f(1); o.h = 0.5; o.r = 0.0; o.m = 0.0;
  switch (layer) {
    case 0u: { // snecked rubble
      let w = vec2f(fb(uv, 8, 3, 1u), fb(uv, 8, 3, 2u)) * 0.012 + vec2f(fb(uv, 48, 2, 3u), fb(uv, 48, 2, 4u)) * 0.003;
      let b = blocks(uv + w, 16, 8, 0.55, 0.45, 11u);
      let rad = min(b.sz.x, b.sz.y) * (0.2 + 0.25 * b.id2);
      let e = rbox(b.l, b.sz, rad) - 0.0022 + fb(uv, 64, 3, 5u) * 0.0025;
      let stone = smoothstep(0.0, 0.0018, e);
      let g = stoneGrain(uv + b.id * 3.0, 7u);
      let face = ridge(uv + b.id2, vec2i(12, 20), 4, 8u);
      let dome = sqrt(sat(e / (min(b.sz.x, b.sz.y) * 0.35)));
      let mg = fb(uv, 128, 2, 9u);
      o.h = mix(0.12 + mg * 0.08, 0.35 + dome * 0.4 + (b.id - 0.5) * 0.2 + g * 0.18 + face * 0.15, stone);
      var c = tint(b.id, b.id2, 0.55) * (1.0 + g * 0.45) * (0.9 + face * 0.25);
      c *= mix(0.72, 1.0, smoothstep(0.0, 0.008, e));
      o.c = mix(vec3f(1.0 + mg * 0.3), c, stone);
      o.m = 1.0 - stone;
      o.r = g * 0.2 + (1.0 - stone) * 0.1;
    }
    case 1u: { // ashlar
      let w = vec2f(fb(uv, 16, 2, 1u), fb(uv, 16, 2, 2u)) * 0.0015;
      let b = blocks(uv + w, 12, 6, 0.35, 0.0, 21u);
      let chip = sat(fb(uv, 40, 3, 3u) * 2.0 - 0.2);
      let e = b.e - 0.0012 - chip * 0.004;
      let stone = smoothstep(0.0, 0.0012, e);
      let g = stoneGrain(uv + b.id * 5.0, 7u);
      let tool = pn(uv + b.id, vec2i(160, 24), 4u) * 0.5 + pn(uv + b.id2, vec2i(40, 120), 5u) * 0.3;
      let pits = smoothstep(0.25, 0.05, wor(uv, vec2i(90), 6u).x) * sat(fb(uv, 10, 2, 8u) * 3.0);
      let bev = smoothstep(0.0, 0.006, e);
      o.h = mix(0.1, 0.5 + bev * 0.3 + (b.id2 - 0.5) * 0.12 + g * 0.12 + tool * 0.03 - pits * 0.12, stone);
      var c = tint(b.id, b.id2, 0.32) * (1.0 + g * 0.35) * (1.0 - pits * 0.25);
      c *= 1.0 + (1.0 - bev) * 0.12;
      o.c = mix(vec3f(0.9), c, stone); o.m = 1.0 - stone; o.r = g * 0.25;
    }
    case 2u: { // drystone walling: flat slabby stones, dark gaps
      let w = vec2f(fb(uv, 6, 3, 1u), fb(uv, 6, 3, 2u)) * 0.02 + vec2f(fb(uv, 40, 2, 3u), fb(uv, 40, 2, 4u)) * 0.005;
      let b = blocks(uv + w, 18, 7, 0.7, 0.5, 31u);
      let rad = min(b.sz.x, b.sz.y) * 0.42;
      let e = rbox(b.l, b.sz, rad) - 0.0025 + fb(uv, 50, 3, 5u) * 0.004;
      let stone = smoothstep(0.0, 0.003, e);
      let g = stoneGrain(uv + b.id * 3.0, 7u);
      let lam = pn(uv + b.id, vec2i(10, 120), 8u);
      let dome = sqrt(sat(e / (min(b.sz.x, b.sz.y) * 0.5)));
      o.h = mix(0.0, 0.3 + dome * 0.5 + (b.id - 0.5) * 0.3 + g * 0.15 + lam * 0.05, stone);
      var c = tint(b.id, b.id2, 0.6) * (1.0 + g * 0.5 + lam * 0.1);
      c *= mix(0.45, 1.0, smoothstep(0.0, 0.014, e));
      o.c = mix(vec3f(1.0), c, stone); o.m = 1.0 - stone; o.r = g * 0.2;
    }
    case 3u: { // brick
      let w = vec2f(fb(uv, 20, 2, 1u), fb(uv, 20, 2, 2u)) * 0.002;
      let b = blocks(uv + w, 26, 9, 0.06, 0.0, 41u);
      let chip = sat(fb(uv, 60, 3, 3u) * 2.5 - 0.4);
      let e = rbox(b.l, b.sz, 0.003) - 0.0028 - chip * 0.005;
      let stone = smoothstep(0.0, 0.0015, e);
      let g = stoneGrain(uv + b.id * 5.0, 7u);
      let mg = fb(uv, 200, 2, 9u);
      o.h = mix(0.25 + mg * 0.15, 0.7 + smoothstep(0.0, 0.004, e) * 0.15 + (b.id - 0.5) * 0.15 + g * 0.15, stone);
      var c = tint(b.id, b.id2, 0.6) * (1.0 + g * 0.4);
      if (b.id2 > 0.88) { c *= vec3f(0.6, 0.62, 0.7); }
      o.c = mix(vec3f(1.0 + mg * 0.3), c, stone); o.m = 1.0 - stone; o.r = g * 0.2;
    }
    case 4u, 5u: { // slate / shingle. v increases up-slope
      let sh = layer == 5u;
      let rows = select(16, 14, sh); let cols = select(10, 14, sh);
      let w = vec2f(fb(uv, 12, 2, 1u), fb(uv, 12, 2, 2u)) * select(0.003, 0.006, sh) + vec2f(fb(uv, 80, 2, 3u), fb(uv, 80, 2, 4u)) * 0.002;
      let b = blocks(uv + w, rows, cols, 0.5, 0.0, 51u + layer);
      let ex = min(b.l.x, 1.0 - b.l.x) * b.sz.x;
      let gap = 1.0 - smoothstep(0.0005, select(0.002, 0.0035, sh), ex);
      // chipped lower corners
      let corner = length(max(vec2f(0.008 - ex, 0.008 - b.l.y * b.sz.y), vec2f(0))) / 0.008;
      let chipped = step(0.5, b.id2) * smoothstep(0.9, 1.1, corner);
      var g = fb(uv + b.id * 7.0, 24, 4, 7u);
      if (sh) { g = fbm(uv + b.id * 7.0, vec2i(160, 10), 3, 7u) * 1.3; }
      else { g += ridge(uv + b.id, vec2i(10, 30), 3, 8u) * 0.4 - 0.2; }
      let tilt = (b.id2 - 0.5) * (b.l.x - 0.5) * 0.3;
      let lip = 1.0 - b.l.y;
      o.h = (0.15 + lip * 0.7 + tilt + g * 0.08 + (b.id - 0.5) * 0.1) * (1.0 - max(gap, chipped) * 0.8);
      let shade = mix(1.0, 0.55, smoothstep(0.72, 1.0, b.l.y));
      var c = tint(b.id, b.id2, select(0.45, 0.5, sh)) * (1.0 + g * 0.4) * shade;
      if (!sh && b.id2 > 0.93) { c *= vec3f(1.25, 1.05, 0.85); }
      c *= 1.0 + (1.0 - smoothstep(0.0, 0.06, b.l.y)) * 0.15;
      o.c = c * (1.0 - max(gap, chipped) * 0.6);
      o.m = sat(smoothstep(0.6, 1.0, b.l.y) * 0.6 + gap * 0.6 + (b.id - 0.7) * 1.5);
      o.r = (b.id - 0.5) * 0.35 + g * 0.2;
    }
    case 6u, 22u: { // thatch / loose straw
      let th = layer == 6u;
      var acc = 0.0; var col = 0.0;
      if (th) {
        let w = vec2f(fb(uv, 6, 3, 1u) * 0.02, 0.0);
        let s1 = pn(uv + w, vec2i(400, 12), 2u); let s2 = pn(uv + w * 1.5, vec2i(220, 8), 3u); let s3 = pn(uv + w, vec2i(90, 5), 4u);
        let course = fract(uv.y * 5.0 + fb(uv, 4, 3, 5u) * 0.9 + s3 * 0.25 + s2 * 0.08);
        let clump = fb(uv, 10, 4, 6u);
        acc = s1 * 0.35 + s2 * 0.35 + s3 * 0.3;
        o.h = 0.45 + acc * 0.4 + (1.0 - course) * 0.12 + clump * 0.35;
        o.c = vec3f(1.0 + acc * 0.9 + clump * 0.7) * mix(1.05, 0.78, smoothstep(0.5, 1.0, course));
        o.m = sat(clump * 2.0 + 0.3 + smoothstep(0.7, 1.0, course) * 0.3);
      } else {
        var best = 0.0; var id = 0.0;
        for (var i = 0; i < 5; i++) {
          let fi = f32(i);
          // sheared periodic strands
          let q = vec2f(uv.x + uv.y * (fi - 2.0), uv.y);
          let n = pn(q, vec2i(160, 10), 20u + u32(i));
          let seg = pn(q, vec2i(40, 16), 40u + u32(i));
          let v = smoothstep(0.25, 0.6, n) * smoothstep(-0.2, 0.2, seg) * (0.5 + 0.1 * fi);
          if (v > best) { best = v; id = fi; }
        }
        let clump = fb(uv, 8, 4, 6u);
        o.h = 0.2 + best * 0.7 + clump * 0.3;
        o.c = vec3f(0.55 + best * 0.8 + clump * 0.4) * vec3f(1.0, 0.95 + id * 0.02, 0.9 + id * 0.03);
        o.m = sat(0.5 - best);
      }
      o.r = 0.05;
    }
    case 7u, 23u: { // vertical planks / horizontal weatherboards
      let wb = layer == 23u;
      let q = select(uv, uv.yx, wb);
      let n = select(12, 12, wb);
      let x = q.x * f32(n); let id = i32(floor(x)); let f = fract(x);
      let off = hi(vec2i(id, 1), 61u);
      let yy = q.y + off; let seg = i32(floor(yy * 1.0)); let fy = fract(yy);
      let cid = vec2i(id, seg % 1);
      let r1 = hi(cid, 62u); let r2 = hi(cid, 63u);
      let gq = vec2f(q.x, q.y) + vec2f(r1, r2);
      let warp = fbm(gq, vec2i(12, 3), 3, 64u);
      let rings = sin((q.x * 60.0 + warp * 6.0 + r1 * 10.0) * 3.14159) * 0.5 + 0.5;
      let fib = fbm(gq, vec2i(256, 8), 3, 65u);
      let crack = smoothstep(0.42, 0.5, pn(gq, vec2i(90, 4), 66u)) * smoothstep(0.0, 0.3, fb(gq, 6, 2, 67u));
      let ex = min(f, 1.0 - f);
      let seam = 1.0 - smoothstep(0.01, 0.05, ex + fib * 0.02);
      let endj = (1.0 - smoothstep(0.0, 0.004, min(fy, 1.0 - fy))) * select(1.0, 0.0, wb);
      var h = 0.7 + (r1 - 0.5) * 0.15 + fib * 0.12 + rings * 0.05 - crack * 0.3 - (1.0 - smoothstep(0.0, 0.12, ex)) * 0.15;
      var shade = 1.0;
      if (wb) { h = 0.2 + (1.0 - f) * 0.65 + fib * 0.08 - crack * 0.2; shade = mix(1.0, 0.5, smoothstep(0.75, 1.0, f)); }
      let sm = max(select(seam, seam * 0.5, wb), endj);
      o.h = h * (1.0 - sm * 0.8);
      let nail = (1.0 - smoothstep(0.03, 0.05, length(vec2f((abs(f - 0.5) - 0.25) , (fract(yy * 2.0) - 0.5) * 6.0)))) ;
      o.c = tint(r1, r2, 0.45) * (0.85 + rings * 0.2 + fib * 0.5) * shade * (1.0 - sm * 0.65) * (1.0 - crack * 0.5) * (1.0 - nail * 0.6);
      o.m = sat(sm + crack * 0.6 + fib * 0.6 + (r2 - 0.6));
      o.r = fib * 0.3;
    }
    case 8u: { // hewn timber, grain along v
      let warp = fbm(uv, vec2i(6, 2), 4, 71u);
      let rings = sin((uv.x * 40.0 + warp * 5.0) * 3.14159) * 0.5 + 0.5;
      let fib = fbm(uv, vec2i(200, 6), 3, 72u);
      let adze = wor(uv, vec2i(8, 14), 73u).x;
      let crack = smoothstep(0.40, 0.48, pn(uv + warp * 0.01, vec2i(40, 3), 74u)) * smoothstep(-0.1, 0.25, fb(uv, 4, 3, 75u));
      let knot = wor(uv, vec2i(5, 3), 76u);
      let kn = (1.0 - smoothstep(0.05, 0.12, knot.x)) * step(0.6, knot.y);
      o.h = 0.6 + fib * 0.2 + rings * 0.08 + adze * 0.2 - crack * 0.5;
      o.c = vec3f(0.85 + rings * 0.2 + fib * 0.55 + warp * 0.3) * (1.0 - crack * 0.6) * (1.0 - kn * 0.5);
      o.m = sat(crack + fib * 0.8 + 0.1); o.r = fib * 0.3;
    }
    case 9u: { // harling with fallen patches revealing rubble
      let big = fb(uv, 4, 5, 81u);
      let fine = fb(uv, 160, 2, 82u);
      let mid = fb(uv, 24, 4, 83u);
      let patchm = smoothstep(0.30, 0.32, big + mid * 0.15);
      let b = blocks(uv + vec2f(mid) * 0.01, 16, 9, 0.6, 0.4, 84u);
      let e = rbox(b.l, b.sz, min(b.sz.x, b.sz.y) * 0.3) - 0.003;
      let st = smoothstep(0.0, 0.004, e);
      let cr = vor(uv + vec2f(mid, big) * 0.05, vec2i(7), 1.0, 85u);
      let crack = (1.0 - smoothstep(0.0, 0.012, cr.edge)) * smoothstep(0.1, 0.3, fb(uv, 5, 3, 86u));
      let hp = 0.75 + fine * 0.12 + mid * 0.15 + big * 0.1 - crack * 0.2;
      let hs = 0.3 + st * 0.25 + mid * 0.1;
      o.h = mix(hp, hs, patchm);
      o.c = mix(vec3f(1.0 + fine * 0.12 + mid * 0.15 + big * 0.2) * (1.0 - crack * 0.4), tint(b.id, b.id2, 0.5) * mix(1.3, 1.0, st), patchm);
      o.m = patchm; o.r = fine * 0.1;
    }
    case 10u: { // deeply fissured bark
      let w = vec2f(fbm(uv, vec2i(4, 3), 3, 91u) * 0.06, fbm(uv, vec2i(4, 3), 3, 92u) * 0.03);
      let c = vor(uv + w, vec2i(14, 4), 1.0, 93u);
      let c2 = vor(uv + w * 1.3, vec2i(30, 12), 1.0, 94u);
      let fib = fbm(uv + w, vec2i(80, 12), 4, 95u);
      let plate = smoothstep(0.0, 0.35, c.edge + fib * 0.15);
      let plate2 = smoothstep(0.0, 0.2, c2.edge + fib * 0.2);
      o.h = plate * (0.55 + c.id * 0.25) * (0.7 + 0.3 * plate2) + fib * 0.2;
      o.c = tint(c.id, c2.id, 0.3) * mix(0.35, 1.15, plate) * (0.8 + 0.25 * plate2) * (1.0 + fib * 0.5);
      o.m = sat((1.0 - plate) * 0.8 + (c2.id - 0.8)); o.r = 0.05;
    }
    case 11u: { // cobbles
      let w = vec2f(fb(uv, 10, 2, 1u), fb(uv, 10, 2, 2u)) * 0.01;
      let b = blocks(uv + w * 1.6, 18, 13, 0.7, 0.15, 101u);
      let e = rbox(b.l, b.sz, min(b.sz.x, b.sz.y) * 0.4) - 0.003 + fb(uv, 60, 2, 3u) * 0.003;
      let st = smoothstep(0.0, 0.004, e);
      let dome = sqrt(sat(e / (min(b.sz.x, b.sz.y) * 0.5)));
      let g = stoneGrain(uv + b.id, 7u);
      o.h = mix(0.15 + fb(uv, 100, 2, 4u) * 0.1, 0.3 + dome * 0.55 + (b.id - 0.5) * 0.2 + g * 0.1, st);
      o.c = mix(vec3f(1.0 + g * 0.5), tint(b.id, b.id2, 0.5) * (1.0 + g * 0.4) * mix(0.6, 1.0, dome), st);
      o.m = 1.0 - st; o.r = mix(0.2, -0.15 * dome, st) + g * 0.2;
    }
    case 12u: { // tilled soil
      let big = fb(uv, 6, 5, 111u);
      let c1 = wor(uv + big * 0.05, vec2i(22), 112u); let c2 = wor(uv, vec2i(60), 113u); let c3 = wor(uv, vec2i(140), 114u);
      let clod = sat(1.0 - c1.x * 1.3) * (0.5 + c1.y) ;
      let fine = fb(uv, 200, 2, 115u);
      let peb = (1.0 - smoothstep(0.15, 0.25, c2.x)) * step(0.93, c2.y);
      o.h = 0.4 + big * 0.4 + clod * 0.3 + sat(1.0 - c2.x) * 0.15 + sat(1.0 - c3.x) * 0.1 + fine * 0.1 + peb * 0.2;
      o.c = vec3f(0.7 + o.h * 0.6 + fine * 0.4 + (c1.y - 0.5) * 0.2);
      o.m = peb; o.r = 0.0;
    }
    case 13u: { // turf
      var best = 0.0; var id = 0.0;
      for (var i = 0; i < 4; i++) {
        let fi = f32(i);
        var q = uv;
        if (i == 1) { q = uv.yx; } if (i == 2) { q = vec2f(uv.x + uv.y, uv.y); } if (i == 3) { q = vec2f(uv.x - uv.y, uv.x); }
        let n = pn(q, vec2i(300, 60), 120u + u32(i));
        let v = smoothstep(0.1, 0.6, n);
        if (v > best) { best = v; id = fi; }
      }
      let clump = fb(uv, 12, 4, 125u); let cl2 = fb(uv, 40, 3, 126u);
      o.h = 0.3 + best * 0.4 + clump * 0.3 + cl2 * 0.2;
      o.c = vec3f(0.6 + best * 0.7 + clump * 0.5 + cl2 * 0.3) * vec3f(1.0 + id * 0.04, 1.0, 1.0 - id * 0.05);
      o.m = sat(clump * 2.5 - 0.1 + cl2);
    }
    case 14u: { // heavy canvas
      let weave = sin(uv.x * 6.2831853 * 256.0) * sin(uv.y * 6.2831853 * 256.0);
      let thr = pn(uv, vec2i(256, 16), 131u) * 0.5 + pn(uv, vec2i(16, 256), 132u) * 0.5;
      let folds = fbm(uv, vec2i(10, 2), 4, 133u);
      let stain = fb(uv, 5, 5, 134u);
      let seamx = abs(fract(uv.x * 2.0) - 0.5);
      let seam = 1.0 - smoothstep(0.0, 0.006, 0.5 - seamx);
      o.h = 0.5 + folds * 0.6 + weave * 0.04 + thr * 0.05 + seam * 0.1;
      o.c = vec3f(1.0 + thr * 0.15 + weave * 0.05 + folds * 0.25 + stain * 0.25) * (1.0 - seam * 0.2);
      o.m = sat(stain * 2.0 + 0.2);
    }
    case 15u: { // wrought iron / aged metal with rust
      let big = fb(uv, 5, 5, 141u); let fine = fb(uv, 100, 3, 142u);
      let ham = wor(uv, vec2i(30), 143u).x;
      let rust = smoothstep(0.2, 0.36, big + fine * 0.35);
      let scr = smoothstep(0.45, 0.55, pn(vec2f(uv.x + uv.y, uv.y), vec2i(200, 8), 144u));
      o.h = 0.5 + ham * 0.3 + fine * 0.15 * (0.5 + rust) - scr * 0.1;
      o.c = vec3f(1.0 + fine * 0.4 + big * 0.4 + scr * 0.3);
      o.m = rust; o.r = big * 0.4 + fine * 0.2;
    }
    case 16u: { // dressed / carved stone
      let g = stoneGrain(uv, 151u); let big = fb(uv, 4, 5, 152u);
      let pits = smoothstep(0.3, 0.0, wor(uv + g * 0.01, vec2i(50), 153u).x) * sat(fb(uv, 8, 3, 154u) * 3.0 + 0.2);
      let cr = vor(uv + vec2f(big, g) * 0.08, vec2i(4), 1.0, 155u);
      let crack = (1.0 - smoothstep(0.0, 0.008, cr.edge)) * smoothstep(0.05, 0.25, fb(uv, 3, 3, 156u));
      let chisel = pn(vec2f(uv.x + uv.y, uv.y), vec2i(120, 20), 157u);
      o.h = 0.6 + g * 0.3 + big * 0.3 - pits * 0.3 - crack * 0.4 + chisel * 0.05;
      o.c = vec3f(1.0 + g * 0.4 + big * 0.35) * (1.0 - pits * 0.3) * (1.0 - crack * 0.5);
      o.m = sat(big * 2.0 + pits * 0.5 + crack); o.r = g * 0.3;
    }
    case 17u: { // flagstones
      let w = vec2f(fb(uv, 10, 3, 1u), fb(uv, 10, 3, 2u)) * 0.008;
      let b = blocks(uv + w, 7, 5, 0.6, 0.4, 161u);
      let e = rbox(b.l, b.sz, 0.01) - 0.0025 + fb(uv, 50, 3, 3u) * 0.004;
      let st = smoothstep(0.0, 0.003, e);
      let g = stoneGrain(uv + b.id * 3.0, 7u);
      let face = ridge(uv + b.id2, vec2i(8), 4, 8u);
      o.h = mix(0.2, 0.55 + smoothstep(0.0, 0.012, e) * 0.2 + (b.id - 0.5) * 0.15 + g * 0.1 + face * 0.15, st);
      o.c = mix(vec3f(1.0 + g), tint(b.id, b.id2, 0.4) * (1.0 + g * 0.4) * (0.85 + face * 0.3), st);
      o.m = 1.0 - st; o.r = g * 0.3 - 0.1 * st;
    }
    case 18u: { // angular ballast
      let w = vec2f(fb(uv, 20, 2, 1u), fb(uv, 20, 2, 2u)) * 0.01;
      let c = vor(uv + w, vec2i(36), 1.0, 171u);
      let c2 = vor(uv + w, vec2i(70), 1.0, 172u);
      let g = fb(uv, 128, 2, 173u);
      let a = sat(c.edge * 3.5);
      let facet = dot(c.rel, h2(c.c, 174u) - 0.5);
      o.h = a * (0.5 + c.id * 0.5) + facet * 0.4 + sat(c2.edge * 3.0) * 0.15;
      o.c = tint(c.id, hi(c.c, 175u), 0.8) * mix(0.3, 1.1, sat(c.edge * 5.0)) * (1.0 + g * 0.4 + facet * 0.5);
      o.m = 1.0 - a;
    }
    case 19u: { // marble
      let w = fb(uv, 3, 6, 181u); let w2 = fb(uv, 6, 5, 182u);
      let v1 = abs(sin((uv.x * 2.0 + uv.y + w * 1.6) * 3.14159));
      let v2 = abs(sin((uv.x * 3.0 - uv.y * 2.0 + w2 * 2.5) * 3.14159));
      let vein = pow(1.0 - v1, 14.0) * 0.8 + pow(1.0 - v2, 30.0) * 0.5 + pow(1.0 - v1, 3.0) * 0.15;
      o.h = 0.5 + w2 * 0.2; o.c = vec3f(1.0 + w2 * 0.08); o.m = sat(vein); o.r = w2 * 0.2;
    }
    case 20u: { // organic skin: streaks along v, speckles
      let st = fbm(uv, vec2i(24, 3), 4, 191u); let big = fb(uv, 4, 4, 192u);
      let sp = wor(uv, vec2i(40), 193u); let spot = (1.0 - smoothstep(0.08, 0.2, sp.x)) * step(0.7, sp.y);
      let bump = fb(uv, 40, 3, 194u);
      o.h = 0.5 + st * 0.4 + bump * 0.3 + spot * 0.2;
      o.c = vec3f(1.0 + st * 0.5 + big * 0.4 + bump * 0.15);
      o.m = sat(spot * 0.8 + smoothstep(0.15, 0.4, big) * 0.7); o.r = bump * 0.4;
    }
    case 21u: { // painted surface: grime, brush, chipped paint
      let big = fb(uv, 4, 5, 201u); let fine = fb(uv, 60, 3, 202u);
      let streak = fbm(uv, vec2i(40, 3), 3, 203u);
      let chip = smoothstep(0.40, 0.42, fb(uv, 16, 5, 204u) + fine * 0.12 + streak * 0.1);
      o.h = 0.6 + fine * 0.08 + streak * 0.08 - chip * 0.3;
      o.c = vec3f(1.0 + big * 0.25 + streak * 0.2 + fine * 0.1);
      o.m = chip; o.r = big * 0.5 + streak * 0.4 + chip * 0.5;
    }
    default: {}
  }
  return o;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let layer = id.z + cfg.x;
  let uv = (vec2f(id.xy) + 0.5) / N;
  let o = gen(layer, uv);
  textureStore(outA, id.xy, layer, vec4f(clamp(o.c * 0.5, vec3f(0), vec3f(1)), sat(o.h)));
  textureStore(outR, id.xy, layer, vec4f(sat(o.r * 0.5 + 0.5), sat(o.m), 0, 1));
}`;

const NORM = /* wgsl */`
@group(0) @binding(0) var inA: texture_2d_array<f32>;
@group(0) @binding(1) var inR: texture_2d_array<f32>;
@group(0) @binding(2) var outB: texture_storage_2d_array<rgba8unorm, write>;
@group(0) @binding(3) var<storage, read> depth: array<f32>;
fn H(p: vec2i, l: i32) -> f32 { let n = ${SIZE}; return textureLoad(inA, (p + n) % n, l, 0).a; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy); let l = i32(id.z);
  let k = depth[l] * 0.5;
  let dx = (H(p + vec2i(1, 0), l) - H(p + vec2i(-1, 0), l)) + 0.5 * (H(p + vec2i(1, 1), l) - H(p + vec2i(-1, 1), l) + H(p + vec2i(1, -1), l) - H(p + vec2i(-1, -1), l));
  let dy = (H(p + vec2i(0, 1), l) - H(p + vec2i(0, -1), l)) + 0.5 * (H(p + vec2i(1, 1), l) - H(p + vec2i(1, -1), l) + H(p + vec2i(-1, 1), l) - H(p + vec2i(-1, -1), l));
  let n = normalize(vec3f(-dx * k * 0.5, -dy * k * 0.5, 1.0));
  let r = textureLoad(inR, p, l, 0);
  textureStore(outB, p, l, vec4f(n.xy * 0.5 + 0.5, r.r, r.g));
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let d = textureDimensions(dst);
  if (id.x >= d.x || id.y >= d.y) { return; }
  let p = vec2i(id.xy) * 2; let l = i32(id.z);
  let c = textureLoad(src, p, l, 0) + textureLoad(src, p + vec2i(1, 0), l, 0) + textureLoad(src, p + vec2i(0, 1), l, 0) + textureLoad(src, p + vec2i(1, 1), l, 0);
  textureStore(dst, id.xy, l, c * 0.25);
}`;

let mipPipe = null;
export async function genMips(gpu, tex, layers, mips, size) {
  mipPipe ||= await gpu.compute('grounds.mip', MIP);
  const enc = gpu.device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(mipPipe);
  for (let m = 1; m < mips; m++) {
    const s = tex.createView({ dimension: '2d-array', baseMipLevel: m - 1, mipLevelCount: 1 });
    const d = tex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
    pass.setBindGroup(0, gpu.bindGroup(mipPipe, [s, d]));
    const n = Math.max(1, size >> m);
    pass.dispatchWorkgroups(Math.ceil(n / 8), Math.ceil(n / 8), layers);
  }
  pass.end();
  gpu.device.queue.submit([enc.finish()]);
}

export async function bakeTextures(ctx) {
  const gpu = ctx.gpu, L = TEX_INFO.length, mips = Math.log2(SIZE) + 1;
  const U = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
  const mk = (label, m = mips) => gpu.createTexture({ label, size: [SIZE, SIZE, L], format: 'rgba8unorm', usage: U, mipLevelCount: m });
  const A = mk('grounds.texA'), B = mk('grounds.texB'), R = mk('grounds.texR', 1);
  const [gen, nrm, bas] = await Promise.all([gpu.compute('grounds.texgen', GEN), gpu.compute('grounds.texnorm', NORM), gpu.compute('grounds.texbasis', BASIS)]);
  if (!gen || !nrm || !bas) throw new Error('grounds texture bake failed');
  const nb = [0, 1].map(() => gpu.createTexture({ size: [1024, 1024], format: 'rgba16float', usage: U }));
  { const e = gpu.device.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(bas); p.setBindGroup(0, gpu.bindGroup(bas, nb.map((t) => t.createView()))); p.dispatchWorkgroups(128, 128); p.end(); gpu.device.queue.submit([e.finish()]); }
  const v0 = (t) => t.createView({ dimension: '2d-array', baseMipLevel: 0, mipLevelCount: 1 });
  const depth = gpu.createBuffer({ data: new Float32Array(TEX_INFO.map(([m, d]) => (d / m) * SIZE)), usage: GPUBufferUsage.STORAGE });
  const tmp = [depth, ...nb];
  for (let l = 0; l < L; l += 4) {
    const cfg = gpu.createBuffer({ data: new Uint32Array([l, 0, 0, 0]), usage: GPUBufferUsage.UNIFORM }); tmp.push(cfg);
    const enc = gpu.device.createCommandEncoder(); const pass = enc.beginComputePass();
    pass.setPipeline(gen); pass.setBindGroup(0, gpu.bindGroup(gen, [v0(A), v0(R), cfg, nb[0].createView(), nb[1].createView(), gpu.samplers.repeat3d]));
    pass.dispatchWorkgroups(SIZE / 8, SIZE / 8, Math.min(4, L - l)); pass.end();
    gpu.device.queue.submit([enc.finish()]);
  }
  const enc = gpu.device.createCommandEncoder(); const pass = enc.beginComputePass();
  pass.setPipeline(nrm); pass.setBindGroup(0, gpu.bindGroup(nrm, [v0(A), v0(R), v0(B), depth]));
  pass.dispatchWorkgroups(SIZE / 8, SIZE / 8, L); pass.end();
  gpu.device.queue.submit([enc.finish()]);
  await genMips(gpu, A, L, mips, SIZE); await genMips(gpu, B, L, mips, SIZE);
  gpu.device.queue.onSubmittedWorkDone().then(() => { R.destroy(); tmp.forEach((b) => b.destroy()); });
  return { A: A.createView({ dimension: '2d-array' }), B: B.createView({ dimension: '2d-array' }), size: SIZE };
}
