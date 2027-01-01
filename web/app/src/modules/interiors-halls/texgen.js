// GPU-baked tileable PBR texture library.
// Array A: r = colour mix (base->color2), g = value (0.5 => 1x), b = cavity occlusion, a = mask (material specific)
// Array B: rg = tangent normal xy, b = roughness offset (0.5 => 0), a = height

export const LAYERS = ['ashlar', 'rubble', 'flag', 'trim', 'wood', 'planks', 'cloth', 'velvet', 'leather', 'metal', 'marble', 'plaster',
  'damask', 'carved', 'checker', 'wicker', 'paper', 'organic', 'quilt', 'tartan', 'brick', 'rock', 'panel', 'bark', 'hammered', 'knit', 'herring', 'linen', 'tiles', 'stars', 'stripe', 'fur'];
export const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));

const COMMON = /* wgsl */`
const TAU = 6.2831853;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hf(x: u32) -> f32 { return f32(hu(x) & 0xffffffu) / 16777216.0; }
fn h2(c: vec2i, s: u32) -> f32 { return hf((u32(c.x + 4096) * 73856093u) ^ (hu(u32(c.y + 4096) * 19349663u)) ^ (s * 83492791u)); }
fn h22(c: vec2i, s: u32) -> vec2f { return vec2f(h2(c, s), h2(c, s + 101u)); }
fn wr(c: vec2i, p: vec2i) -> vec2i { return ((c % p) + p) % p; }
fn gr(c: vec2i, p: vec2i, s: u32) -> vec2f { let a = h2(wr(c, p), s) * TAU; return vec2f(cos(a), sin(a)); }
// periodic gradient noise, ~[-1,1]
fn gn(x: vec2f, p: vec2i, s: u32) -> f32 {
  let i = vec2i(floor(x)); let f = fract(x); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(gr(i, p, s), f); let b = dot(gr(i + vec2i(1, 0), p, s), f - vec2f(1, 0));
  let c = dot(gr(i + vec2i(0, 1), p, s), f - vec2f(0, 1)); let d = dot(gr(i + vec2i(1, 1), p, s), f - vec2f(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.4;
}
fn fbm(uv: vec2f, p0: vec2i, oct: i32, s: u32) -> f32 {
  var p = p0; var a = 0.5; var t = 0.0; var n = 0.0;
  for (var i = 0; i < oct; i++) { t += a * gn(uv * vec2f(p), p, s + u32(i) * 7u); n += a; a *= 0.5; p *= 2; }
  return t / n * 1.6;
}
fn F(uv: vec2f, p: i32, oct: i32, s: u32) -> f32 { return fbm(uv, vec2i(p), oct, s); }
// periodic voronoi: x = d1, y = edge, z = id
fn vor(uv: vec2f, p: vec2i, s: u32, jit: f32) -> vec3f {
  let x = uv * vec2f(p); let i = vec2i(floor(x)); let f = fract(x);
  var d1 = 9.0; var d2 = 9.0; var id = 0.0; var r1 = vec2f(0); var g1 = vec2i(0);
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2i(k, y); let c = wr(i + g, p); let r = vec2f(g) + 0.5 + (h22(c, s) - 0.5) * jit - f; let d = dot(r, r);
    if (d < d1) { d1 = d; r1 = r; g1 = g; id = h2(c, s + 55u); }
  } }
  for (var y = -2; y <= 2; y++) { for (var k = -2; k <= 2; k++) {
    let g = g1 + vec2i(k, y); let c = wr(i + g, p); let r = vec2f(g) + 0.5 + (h22(c, s) - 0.5) * jit - f;
    let dr = r - r1; if (dot(dr, dr) > 1e-5) { d2 = min(d2, dot(0.5 * (r + r1), normalize(dr))); }
  } }
  return vec3f(sqrt(d1), d2, id);
}
fn vor1(uv: vec2f, p: vec2i, s: u32) -> vec2f {
  let x = uv * vec2f(p); let i = vec2i(floor(x)); let f = fract(x); var d1 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2i(k, y); let c = wr(i + g, p); let r = vec2f(g) + h22(c, s) - f; let d = dot(r, r);
    if (d < d1) { d1 = d; id = h2(c, s + 9u); } } }
  return vec2f(sqrt(d1), id);
}
struct O { mixc: f32, val: f32, ao: f32, mask: f32, rough: f32, h: f32 };
fn out0() -> O { return O(0.5, 1.0, 1.0, 0.0, 0.0, 0.5); }

// coursed masonry layout. returns (edge distance in uv units, id, local.xy)
fn bnd(i: i32, n: i32, jit: f32, key: i32, s: u32) -> f32 { let w = ((i % n) + n) % n; return f32(i) + (h2(vec2i(w, key), s) - 0.5) * jit * 0.7; }
fn courses(uv: vec2f, rows: i32, cols: i32, jit: f32, s: u32) -> vec4f {
  let y = fract(uv.y) * f32(rows); var r = i32(floor(y));
  var y0 = bnd(r, rows, jit, 900, s); var y1 = bnd(r + 1, rows, jit, 900, s);
  if (y < y0) { r -= 1; y1 = y0; y0 = bnd(r, rows, jit, 900, s); } else if (y > y1) { r += 1; y0 = y1; y1 = bnd(r + 1, rows, jit, 900, s); }
  let row = ((r % rows) + rows) % rows;
  let nc = max(1, cols + i32(floor((h2(vec2i(row, 1), s) - 0.5) * jit * 3.0 + 0.5)));
  let x = fract(uv.x + h2(vec2i(row, 2), s)) * f32(nc); var c = i32(floor(x));
  let jx = 0.45 + jit * 0.6;
  var x0 = bnd(c, nc, jx, row, s); var x1 = bnd(c + 1, nc, jx, row, s);
  if (x < x0) { c -= 1; x1 = x0; x0 = bnd(c, nc, jx, row, s); } else if (x > x1) { c += 1; x0 = x1; x1 = bnd(c + 1, nc, jx, row, s); }
  let col = ((c % nc) + nc) % nc;
  let W = (x1 - x0) / f32(nc); let H = (y1 - y0) / f32(rows);
  let lx = (x - x0) / f32(nc); let ly = (y - y0) / f32(rows);
  let e = min(min(lx, W - lx), min(ly, H - ly));
  return vec4f(e, h2(vec2i(row, col), s + 3u), lx / W, ly / H);
}
fn weave(uv: vec2f, n: f32) -> f32 {
  let p = uv * n; let c = floor(p); let f = fract(p);
  let chk = (i32(c.x) + i32(c.y)) & 1;
  let a = sin(f.x * 3.14159); let b = sin(f.y * 3.14159);
  return select(b * (0.6 + 0.4 * a), a * (0.6 + 0.4 * b), chk == 0);
}
fn woodGrain(uv: vec2f, s: u32, off: vec2f) -> vec3f {
  // grain runs along v
  let q = uv + off;
  let warp = fbm(q, vec2i(3, 2), 4, s) * 0.08 + fbm(q, vec2i(8, 3), 3, s + 1u) * 0.015;
  let x = q.x + warp;
  let rings = fract(x * 22.0 + fbm(q, vec2i(6, 2), 3, s + 2u) * 1.5);
  let ring = smoothstep(0.0, 0.7, rings) * smoothstep(1.0, 0.75, rings);
  let fib = fbm(q, vec2i(160, 6), 3, s + 3u);
  let pore = smoothstep(0.35, 0.6, gn(q * vec2f(300, 40), vec2i(300, 40), s + 4u));
  return vec3f(ring, fib, pore);
}
`;

const GEN_HEAD = /* wgsl */`
@group(0) @binding(0) var oA: texture_storage_2d<rgba16float, write>;
@group(0) @binding(1) var oB: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> U: vec4f;

fn stoneDetail(uv: vec2f, s: u32) -> vec3f {
  let a = F(uv, 8, 6, s); let b = F(uv, 48, 3, s + 20u);
  let pit = vor1(uv, vec2i(90), s + 30u);
  let p = (1.0 - smoothstep(0.0, 0.3, pit.x + b * 0.3)) * step(0.86, pit.y) * smoothstep(-0.1, 0.4, a) * 0.6;
  return vec3f(a, b, p);
}

`;
const GEN_TAIL = /* wgsl */`@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let uv = (vec2f(g.xy) + 0.5) / U.x;
  let o = gen(uv, i32(U.y));
  textureStore(oA, g.xy, vec4f(sat(o.mixc), clamp(o.val * 0.5, 0.0, 1.0), sat(o.ao), sat(o.mask)));
  textureStore(oB, g.xy, vec4f(o.h, clamp(o.rough + 0.5, 0.0, 1.0), 0.0, 1.0));
}`;
const CASES = [
`    case 0: { // ashlar  (tile ~ 4.8 m): 12 courses
      let w = vec2f(F(uv, 16, 3, 5u), F(uv, 16, 3, 6u)) * 0.0015;
      let c = courses(uv + w, 12, 6, 0.35, 11u);
      let d = stoneDetail(uv + c.y * 3.7, 40u);
      let chip = F(uv, 40, 3, 77u);
      let e = c.x + chip * 0.0016;
      let joint = smoothstep(0.0006, 0.0022, e);
      let bev = smoothstep(0.0, 0.009, e);
      let macroN = F(uv, 3, 4, 90u);
      o.h = 0.25 + joint * (0.3 + 0.25 * bev + (c.y - 0.5) * 0.12 + d.x * 0.12 + d.y * 0.05 - d.z * 0.12);
      o.mixc = sat(0.5 + (fract(c.y * 7.31) - 0.5) * 0.9 + macroN * 0.5 + d.x * 0.3);
      o.val = (0.9 + (c.y - 0.5) * 0.22) * (1.0 + d.x * 0.16 + d.y * 0.08 - d.z * 0.2) * (1.0 + macroN * 0.12);
      o.val *= mix(0.72, 1.0, joint) * (1.0 + (1.0 - bev) * joint * 0.08);
      o.ao = mix(0.6, 1.0, smoothstep(0.0, 0.005, e));
      o.rough = d.y * 0.1 + (1.0 - joint) * 0.1;
      o.mask = c.y;
    }`,
`    case 1: { // coursed rubble
      let w = vec2f(F(uv, 6, 4, 5u), F(uv, 6, 4, 6u)) * 0.012;
      var c = courses(uv + w, 9, 5, 1.0, 21u);
      // split some blocks into two thinner stones
      var e0 = c.x; var id = c.y;
      if (fract(c.y * 13.7) > 0.62) { let sp = 0.35 + fract(c.y * 5.1) * 0.3; let dd = abs(c.w - sp) / 9.0; e0 = min(e0, dd); id = fract(c.y * 3.3 + step(sp, c.w) * 0.37); }
      let d = stoneDetail(uv + id * 5.1, 41u);
      let q = abs(vec2f(c.z, c.w) - 0.5) * 2.0;
      let corner = length(max(q - 0.75, vec2f(0))) * 0.04;
      let e = e0 - corner + F(uv, 24, 4, 78u) * 0.006;
      let joint = smoothstep(0.0005, 0.004, e);
      let bev = smoothstep(0.0, 0.03, e);
      let lump = F(uv + id, 12, 4, 43u);
      o.h = 0.2 + joint * (0.25 + 0.3 * sqrt(bev) + (id - 0.5) * 0.12 + lump * 0.2 + d.y * 0.06 - d.z * 0.1);
      o.mixc = sat(id * 0.8 + 0.1 + d.x * 0.4);
      o.val = (0.9 + (fract(id * 5.3) - 0.5) * 0.3) * (1.0 + lump * 0.22 + d.y * 0.1);
      o.val = mix(0.78 + d.y * 0.1, o.val, joint);
      o.ao = mix(0.6, 1.0, smoothstep(0.0, 0.012, e));
      o.rough = d.x * 0.1;
      o.mask = 1.0 - joint;
    }`,
`    case 2: { // flagstones
      let w = vec2f(F(uv, 12, 3, 5u), F(uv, 12, 3, 6u)) * 0.003;
      let c = courses(uv + w, 7, 5, 0.8, 31u);
      let d = stoneDetail(uv + c.y * 2.3, 42u);
      let e = c.x + F(uv, 36, 3, 79u) * 0.003;
      let joint = smoothstep(0.0004, 0.0018, e);
      let bev = smoothstep(0.0, 0.012, e);
      let cr = vor(uv + w * 6.0, vec2i(9), 5u, 1.0);
      let crack = (1.0 - smoothstep(0.0, 0.012, cr.y)) * step(0.88, c.y) * smoothstep(0.1, 0.4, F(uv, 6, 2, 8u));
      let wear = F(uv, 4, 4, 99u);
      o.h = 0.3 + joint * (0.25 + 0.2 * sqrt(bev) + (c.y - 0.5) * 0.06 + d.x * 0.1 + d.y * 0.03 - d.z * 0.05 - crack * 0.15 + (c.z - 0.5) * (fract(c.y * 9.0) - 0.5) * 0.12);
      o.mixc = sat(0.5 + (fract(c.y * 3.7) - 0.5) + d.x * 0.4);
      o.val = (0.92 + (c.y - 0.5) * 0.26) * (1.0 + d.x * 0.18 + d.y * 0.07) * mix(0.7, 1.0, joint) * (1.0 - crack * 0.2);
      o.ao = mix(0.7, 1.0, smoothstep(0.0, 0.005, e));
      o.rough = wear * 0.18 + (fract(c.y * 11.0) - 0.5) * 0.12 + (1.0 - bev) * 0.25 + d.y * 0.06;
      o.mask = sat(wear + 0.5);
    }`,
`    case 3: { // dressed stone / trim
      let d = stoneDetail(uv, 43u);
      let tool = gn(vec2f(uv.x + uv.y, uv.y) * vec2f(90, 12), vec2i(90, 12), 3u) * 0.5;
      let big = F(uv, 3, 4, 12u);
      o.h = 0.5 + d.x * 0.2 + d.y * 0.08 + tool * 0.04 - d.z * 0.2;
      o.mixc = sat(0.5 + big * 0.8 + d.x * 0.4);
      o.val = 1.0 + d.x * 0.14 + d.y * 0.08 - d.z * 0.25 + big * 0.08;
      o.ao = 1.0 - d.z * 0.4 - sat(-d.x) * 0.2;
      o.rough = d.x * 0.1 + big * 0.08;
    }`,
`    case 4: { // solid wood
      let g = woodGrain(uv, 50u, vec2f(0));
      let big = fbm(uv, vec2i(4, 2), 4, 51u);
      o.mixc = sat(g.x * 0.55 + g.y * 0.5 + 0.2 + big * 0.4);
      o.val = 1.0 + g.y * 0.18 - g.z * 0.25 + big * 0.1;
      o.h = 0.5 + g.x * 0.1 + g.y * 0.2 - g.z * 0.3;
      o.rough = g.y * 0.08 + g.z * 0.15 + big * 0.08;
      o.ao = 1.0 - g.z * 0.2;
    }`,
`    case 5: { // planks along v
      let n = 8.0; let px = uv.x * n; let col = i32(floor(px)); let fx = fract(px);
      let off = h2(vec2i(col, 0), 3u); let py = fract(uv.y + off) * 2.0; let seg = i32(floor(py)); let fy = fract(py);
      let r = h2(vec2i(col, seg), 4u);
      let g = woodGrain(uv, 60u, vec2f(r * 3.1, r * 1.7));
      let e = min(min(fx, 1.0 - fx) / n, min(fy, 1.0 - fy) / 2.0);
      let seam = smoothstep(0.0005, 0.0025, e); let bev = smoothstep(0.0, 0.007, e);
      let big = F(uv, 3, 4, 61u);
      o.mixc = sat(g.x * 0.5 + g.y * 0.5 + 0.2 + (r - 0.5) * 0.5);
      o.val = (0.9 + (r - 0.5) * 0.3) * (1.0 + g.y * 0.18 - g.z * 0.2 + big * 0.12) * mix(0.5, 1.0, seam);
      o.h = 0.3 + seam * (0.2 + 0.25 * bev + g.x * 0.06 + g.y * 0.12 - g.z * 0.15 + (r - 0.5) * 0.1);
      o.ao = mix(0.4, 1.0, bev);
      o.rough = g.y * 0.06 + big * 0.1 + (1.0 - bev) * 0.15;
    }`,
`    case 6: { // woven cloth
      let w = weave(uv, 128.0);
      let slub = fbm(uv, vec2i(128, 8), 2, 1u) + fbm(uv, vec2i(8, 128), 2, 2u);
      let big = F(uv, 4, 4, 3u);
      o.h = w * 0.6 + slub * 0.2 + big * 0.2;
      o.mixc = sat(0.5 + big * 0.8 + slub * 0.3);
      o.val = 0.86 + w * 0.22 + slub * 0.12 + big * 0.08;
      o.ao = 0.8 + 0.2 * w; o.rough = big * 0.05;
    }`,
`    case 7: { // velvet / crushed pile
      let w = vec2f(F(uv, 4, 3, 1u), F(uv, 4, 3, 2u)) * 0.1;
      let a = F(uv + w, 6, 5, 3u); let f = F(uv, 128, 2, 4u);
      o.h = 0.5 + a * 0.3 + f * 0.2;
      o.mixc = sat(0.5 + a * 1.1);
      o.val = 1.0 + a * 0.25 + f * 0.1;
      o.rough = a * 0.15;
    }`,
`    case 8: { // worn leather
      let w = vec2f(F(uv, 8, 3, 1u), F(uv, 8, 3, 2u)) * 0.02;
      let c = vor(uv + w, vec2i(70), 3u, 1.0);
      let cell = smoothstep(0.0, 0.25, c.y);
      let cr = abs(F(uv + w * 3.0, 5, 4, 4u));
      let crease = smoothstep(0.0, 0.06, cr);
      let big = F(uv, 3, 5, 5u);
      o.h = 0.4 + cell * 0.2 + crease * 0.3 + big * 0.15;
      o.mixc = sat(0.5 + big * 1.2);
      o.val = (0.85 + cell * 0.15) * (0.75 + 0.25 * crease) * (1.0 + big * 0.3);
      o.ao = 0.7 + 0.3 * crease;
      o.rough = -big * 0.2 + (1.0 - cell) * 0.12 + (1.0 - crease) * 0.1;
      o.mask = sat(big * 1.5 + 0.3);
    }`,
`    case 9: { // tarnished metal
      let big = F(uv, 4, 6, 1u); let fine = F(uv, 64, 3, 2u);
      let scr = smoothstep(0.55, 0.7, gn(vec2f(uv.x + uv.y * 0.0, uv.y) * vec2f(8, 256), vec2i(8, 256), 3u)) * 0.6
              + smoothstep(0.6, 0.75, gn(vec2f(uv.x + uv.y, uv.y - uv.x) * vec2f(6, 200), vec2i(6, 200), 4u)) * 0.5;
      let tarn = smoothstep(-0.05, 0.45, big + fine * 0.3);
      let pit = vor1(uv, vec2i(60), 5u); let p = (1.0 - smoothstep(0.0, 0.2, pit.x)) * step(0.8, pit.y);
      o.mixc = tarn; o.mask = tarn;
      o.val = 1.0 - tarn * 0.3 + fine * 0.06 - p * 0.3;
      o.h = 0.5 + big * 0.15 + fine * 0.08 - scr * 0.1 - p * 0.3;
      o.rough = tarn * 0.25 + fine * 0.06 + scr * 0.12 - 0.05;
    }`,
`    case 10: { // marble
      let w = vec2f(F(uv, 3, 5, 1u), F(uv, 3, 5, 2u));
      let t = uv.x * 2.0 + uv.y * 1.0 + w.x * 0.9 + F(uv, 12, 4, 3u) * 0.08;
      let v1 = pow(1.0 - abs(sin(t * 3.14159)), 18.0);
      let t2 = uv.x * 1.0 - uv.y * 3.0 + w.y * 1.2 + F(uv, 16, 4, 4u) * 0.1;
      let v2 = pow(1.0 - abs(sin(t2 * 3.14159)), 40.0) * smoothstep(-0.2, 0.3, F(uv, 4, 3, 5u));
      let cloud = F(uv + w * 0.2, 5, 6, 6u);
      o.mixc = sat(v1 * 0.8 + v2 * 0.6 + cloud * 0.35 + 0.1);
      o.val = 1.0 + cloud * 0.08;
      o.h = 0.5 + cloud * 0.05 - v1 * 0.05;
      o.rough = cloud * 0.06 + v1 * 0.05;
    }`,
`    case 11: { // lime plaster
      let a = F(uv, 4, 6, 1u); let b = F(uv, 24, 4, 2u);
      let cr = vor(uv + vec2f(a, b) * 0.05, vec2i(5), 3u, 1.0);
      let crack = (1.0 - smoothstep(0.0, 0.006, cr.y)) * smoothstep(0.3, 0.5, F(uv, 3, 2, 4u));
      o.h = 0.5 + a * 0.3 + b * 0.15 - crack * 0.4;
      o.mixc = sat(0.5 + a * 1.2);
      o.val = 1.0 + a * 0.1 + b * 0.05 - crack * 0.35;
      o.ao = 1.0 - crack * 0.5; o.rough = b * 0.08;
    }`,
`    case 12: { // damask
      let n = vec2f(4.0, 3.0);
      var p = uv * n; let row = floor(p.x);
      p.y += 0.5 * f32(i32(row) & 1);
      var q = fract(p) - 0.5; q.x = abs(q.x);
      // ogee lattice
      let lat = abs(q.x - (0.25 + 0.2 * cos(q.y * TAU)));
      let line = 1.0 - smoothstep(0.012, 0.03, lat);
      // central palmette
      let c = q - vec2f(0.0, 0.02); let r = length(c * vec2f(1.3, 1.0)); let a = atan2(c.x, c.y);
      let pet = 0.2 + 0.07 * cos(a * 7.0) + 0.05 * cos(a * 3.0);
      var mot = (1.0 - smoothstep(pet - 0.01, pet + 0.01, r)) * smoothstep(0.03, 0.05, r);
      mot *= 1.0 - (1.0 - smoothstep(0.0, 0.08, abs(sin(a * 7.0 + 1.57)))) * step(0.08, r) * 0.9;
      mot = max(mot, 1.0 - smoothstep(0.008, 0.016, abs(r - pet - 0.04)));
      let c2 = vec2f(0.5 - q.x, 0.5 - abs(q.y)); let r2 = length(c2);
      mot = max(mot, (1.0 - smoothstep(0.1, 0.11, r2 + 0.03 * cos(atan2(c2.y, c2.x) * 8.0))));
      let pat = max(mot, line);
      let w = weave(uv, 256.0); let big = F(uv, 4, 4, 3u);
      o.mixc = pat; o.mask = pat;
      o.h = 0.3 + pat * 0.4 + w * 0.2;
      o.val = 0.9 + w * 0.15 + big * 0.12;
      o.rough = -pat * 0.2;
    }`,
`    case 13: { // carved diaper / foliage relief band
      let n = 4.0; let p = uv * n; let q = fract(p) - 0.5;
      let dia = abs(q.x) + abs(q.y);
      let frame = 1.0 - smoothstep(0.02, 0.07, abs(dia - 0.5));
      let r = length(q); let a = atan2(q.y, q.x);
      let rose = sat(1.0 - r / (0.26 + 0.07 * cos(a * 4.0)));
      let q2 = abs(q) - 0.5; let r2 = length(q2); let a2 = atan2(q2.y, q2.x);
      let rose2 = sat(1.0 - r2 / (0.2 + 0.06 * cos(a2 * 8.0)));
      let vein = 0.85 + 0.15 * cos(a * 16.0);
      let d = stoneDetail(uv, 44u);
      o.h = sat(max(frame * 0.7, max(sqrt(rose) * vein, sqrt(rose2) * 0.8)) * 0.85 + d.x * 0.1 + 0.05);
      o.ao = 0.35 + 0.65 * smoothstep(0.0, 0.6, o.h);
      o.val = (0.7 + 0.4 * o.h) * (1.0 + d.x * 0.15);
      o.mixc = sat(0.5 + d.x); o.rough = d.y * 0.1;
    }`,
`    case 14: { // chequered marble tiles
      let n = 4.0; let p = uv * n; let c = floor(p); let f = fract(p);
      let chk = f32((i32(c.x) + i32(c.y)) & 1);
      let r = h2(vec2i(c), 3u);
      let e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)) / n;
      let j = smoothstep(0.0005, 0.002, e);
      let w = F(uv + r, 4, 5, 1u);
      let v = pow(1.0 - abs(sin((uv.x * 3.0 + uv.y * 2.0 + w + r * 5.0) * 3.14159)), 14.0);
      let wear = F(uv, 3, 4, 9u);
      o.mixc = chk; o.mask = v;
      o.val = (1.0 + (r - 0.5) * 0.15 + w * 0.12 + mix(-0.25, 0.6, chk) * v) * mix(0.5, 1.0, j);
      o.h = 0.3 + 0.6 * smoothstep(0.0, 0.004, e) + w * 0.03;
      o.ao = mix(0.5, 1.0, j);
      o.rough = wear * 0.15 + (r - 0.5) * 0.08 + (1.0 - j) * 0.4;
    }`,
`    case 15: { // wicker / rush matting
      let n = 32.0; let p = uv * n; let c = floor(p); let f = fract(p);
      let chk = (i32(c.x / 2.0) + i32(c.y)) & 1;
      let s1 = sin(f.y * 3.14159) * (0.7 + 0.3 * sin(fract(p.x * 0.5) * 3.14159));
      let s2 = sin(f.x * 3.14159) * 0.6;
      let h = select(s2, s1, chk == 0);
      let fib = fbm(uv, vec2i(8, 256), 2, 1u); let r = h2(vec2i(c), 2u);
      o.h = h * 0.8 + fib * 0.1; o.val = 0.55 + 0.5 * h + fib * 0.15 + (r - 0.5) * 0.15;
      o.mixc = r; o.ao = 0.5 + 0.5 * h;
    }`,
`    case 16: { // paper / parchment
      let a = F(uv, 4, 6, 1u); let b = F(uv, 64, 3, 2u);
      let fib = fbm(uv, vec2i(200, 30), 2, 3u);
      let st = smoothstep(0.3, 0.6, F(uv, 6, 4, 4u));
      o.h = 0.5 + a * 0.3 + b * 0.1 + fib * 0.08;
      o.mixc = sat(0.4 + a * 0.9 + st * 0.5);
      o.val = 1.0 + b * 0.05 + fib * 0.04 - st * 0.1;
      o.rough = b * 0.08;
    }`,
`    case 17: { // organic (food, wax, fruit, bread)
      let a = F(uv, 6, 5, 1u); let b = F(uv, 32, 3, 2u);
      let c = vor1(uv, vec2i(24), 3u);
      o.h = 0.5 + a * 0.3 + b * 0.2 + (0.5 - c.x) * 0.15;
      o.mixc = sat(0.5 + a * 1.3 + b * 0.3);
      o.val = 1.0 + b * 0.15 + a * 0.1;
      o.rough = a * 0.12 + b * 0.08; o.ao = 0.85 + 0.15 * sat(a + 0.5);
    }`,
`    case 18: { // patchwork quilt
      let n = 6.0; let p = uv * n; let c = vec2i(floor(p)); let f = fract(p);
      let r = h2(c, 1u); let r2 = h2(c, 2u);
      let tri = step(f.x, select(f.y, 1.0 - f.y, r2 > 0.5));
      var k = select(r, fract(r * 7.7), tri > 0.5 && r2 > 0.3);
      let kind = i32(r2 * 4.0);
      var pat = 0.0;
      if (kind == 0) { pat = step(0.5, fract(f.x * 6.0)); } else if (kind == 1) { pat = step(0.5, fract((f.x + f.y) * 5.0)); }
      else if (kind == 2) { pat = 1.0 - smoothstep(0.2, 0.25, length(fract(f * 6.0) - 0.5)); } else { pat = f32((i32(f.x * 8.0) + i32(f.y * 8.0)) & 1); }
      let e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
      let puff = sqrt(sat(e * 5.0));
      let stitch = (1.0 - smoothstep(0.0, 0.012, abs(e - 0.07))) * step(0.5, fract((f.x + f.y) * 30.0));
      let w = weave(uv, 256.0);
      o.mixc = k; o.mask = pat;
      o.val = (0.8 + 0.25 * puff) * (1.0 - pat * 0.18) * (0.92 + w * 0.12) * (1.0 - stitch * 0.3);
      o.h = puff * 0.8 + w * 0.1; o.ao = 0.6 + 0.4 * puff;
    }`,
`    case 19: { // tartan
      let n = 4.0; let f = fract(uv * n);
      let bx = step(0.55, f.x) * 0.6 + (1.0 - smoothstep(0.02, 0.03, abs(f.x - 0.25))) * 0.8 + (1.0 - smoothstep(0.01, 0.015, abs(f.x - 0.78)));
      let by = step(0.55, f.y) * 0.6 + (1.0 - smoothstep(0.02, 0.03, abs(f.y - 0.25))) * 0.8 + (1.0 - smoothstep(0.01, 0.015, abs(f.y - 0.78)));
      let tw = fract((uv.x + uv.y) * 128.0); let twill = step(0.5, tw);
      let v = mix(bx, by, 0.25 + 0.5 * twill);
      let big = F(uv, 4, 3, 3u);
      o.mixc = sat(v); o.mask = sat((bx + by) - 1.0);
      o.val = 0.88 + 0.15 * sin(tw * 3.14159) + big * 0.1 - sat(v - 0.6) * 0.5;
      o.h = 0.4 + sin(tw * 3.14159) * 0.3 + big * 0.2;
    }`,
`    case 20: { // firebrick / small brick
      let c = courses(uv, 24, 8, 0.1, 71u);
      let d = stoneDetail(uv + c.y, 45u);
      let e = c.x + d.y * 0.001; let j = smoothstep(0.001, 0.003, e);
      o.h = j * (0.7 + d.x * 0.15 + d.y * 0.1);
      o.mixc = c.y; o.val = (0.9 + (c.y - 0.5) * 0.4 + d.x * 0.2) * mix(0.6, 1.0, j);
      o.ao = mix(0.5, 1.0, j);
    }`,
`    case 21: { // rough rock / earth
      let a = F(uv, 4, 7, 1u); let b = F(uv, 16, 4, 2u);
      let c = vor(uv + a * 0.05, vec2i(7), 3u, 1.0);
      let rid = 1.0 - abs(F(uv, 6, 5, 4u));
      let cr = smoothstep(0.0, 0.08, c.y);
      o.h = sat(0.45 + a * 0.4 + b * 0.15 + rid * 0.2 - (1.0 - cr) * 0.2);
      o.mixc = sat(0.5 + a + c.z * 0.3 - 0.15);
      o.val = 0.75 + o.h * 0.5 + b * 0.1;
      o.ao = 0.5 + 0.5 * smoothstep(0.2, 0.7, o.h); o.rough = b * 0.1;
    }`,
`    case 22: { // wood panelling (raised & fielded), 2 x 2 per tile... 4 wide 2 tall
      let n = vec2f(4.0, 2.0); let p = uv * n; let c = vec2i(floor(p)); let f = fract(p);
      let m = vec2f(min(f.x, 1.0 - f.x) / n.x, min(f.y, 1.0 - f.y) / n.y); let e = min(m.x, m.y);
      let r = h2(c, 5u);
      var h = 0.8;
      if (e > 0.025) { h = 0.3 + 0.4 * smoothstep(0.035, 0.06, e) - 0.1 * (1.0 - smoothstep(0.0, 0.006, abs(e - 0.03))); }
      let vert = m.x < 0.025 || e > 0.025;
      let g = woodGrain(select(uv.yx, uv, vert), 80u, vec2f(r * select(0.0, 2.0, e > 0.025)));
      o.h = h + g.y * 0.03; o.mixc = sat(g.x * 0.5 + g.y * 0.5 + 0.25);
      o.val = (0.95 + g.y * 0.15 + (r - 0.5) * 0.12) * (0.7 + 0.3 * smoothstep(0.2, 0.7, h));
      o.ao = 0.5 + 0.5 * smoothstep(0.2, 0.6, h); o.rough = g.y * 0.08;
    }`,
`    case 23: { // bark / charred log
      let a = fbm(uv, vec2i(12, 3), 5, 1u);
      let c = vor(uv + a * 0.03, vec2i(14, 5), 2u, 1.0);
      let cr = smoothstep(0.0, 0.15, c.y);
      o.h = sat(cr * 0.7 + a * 0.3); o.mask = 1.0 - cr;
      o.mixc = sat(c.z * 0.6 + a); o.val = 0.5 + 0.6 * o.h; o.ao = 0.4 + 0.6 * cr;
    }`,
`    case 24: { // hammered metal
      let c = vor1(uv, vec2i(28), 1u); let c2 = vor1(uv, vec2i(50), 2u);
      let big = F(uv, 4, 5, 3u);
      o.h = 0.3 + c.x * c.x * 0.8 + c2.x * 0.2;
      let tarn = smoothstep(0.0, 0.5, big);
      o.mixc = tarn; o.mask = tarn; o.val = 1.0 - tarn * 0.25 + (c.y - 0.5) * 0.08;
      o.rough = tarn * 0.2 + (c.y - 0.5) * 0.08;
    }`,
`    case 25: { // chunky knit
      let n = vec2f(24.0, 32.0); let p = uv * n; let f = fract(p) - vec2f(0.5, 0.0);
      let x = abs(f.x) * 2.0; let y = fract(f.y + x * 0.8);
      let st = sin(y * 3.14159) * sin(sat(x) * 3.14159);
      let fz = F(uv, 128, 2, 1u); let big = F(uv, 3, 3, 2u);
      o.h = st * 0.8 + fz * 0.15; o.val = 0.6 + 0.5 * st + fz * 0.1; o.ao = 0.5 + 0.5 * st; o.mixc = sat(0.5 + big);
    }`,
`    case 26: { // herringbone parquet
      let n = 16.0; let p = uv * n;
      // classic herringbone via skewed lattice
      let q = vec2f(p.x + p.y, p.y - p.x) ;
      let L = 4.0;
      let cell = floor(q);
      let k = (cell.x + cell.y) - 8.0 * floor((cell.x + cell.y) / 8.0);
      var id = vec2f(0); var f = vec2f(0); var horiz = true;
      if (k < 4.0) { id = vec2f(cell.x - k, cell.y); f = vec2f((k + fract(q.x)) / L, fract(q.y)); }
      else { let kk = k - 4.0; id = vec2f(cell.x, cell.y - kk) + 0.5; f = vec2f((kk + fract(q.y)) / L, fract(q.x)); horiz = false; }
      let r = h2(vec2i(floor(fract(id / 32.0 + 0.001) * 64.0)), 3u);
      let e = min(min(f.x, 1.0 - f.x) * L, min(f.y, 1.0 - f.y));
      let j = smoothstep(0.0, 0.05, e);
      let g = fbm(vec2f(f.y * 0.05 + r, f.x * 0.3 + r), vec2i(64, 4), 3, 4u);
      o.mixc = sat(r * 0.7 + g * 0.5 + 0.15); o.val = (0.85 + r * 0.3 + g * 0.2) * mix(0.5, 1.0, j);
      o.h = 0.3 + j * 0.6 + g * 0.05; o.ao = mix(0.6, 1.0, j); o.rough = (r - 0.5) * 0.1 + F(uv, 3, 3, 8u) * 0.12;
    }`,
`    case 27: { // soft linen with wrinkles
      let w = weave(uv, 192.0);
      let a = F(uv, 3, 5, 1u); let wr1 = 1.0 - abs(fbm(uv + a * 0.1, vec2i(5, 3), 4, 2u));
      o.h = 0.3 + wr1 * wr1 * 0.5 + w * 0.08 + a * 0.2;
      o.mixc = sat(0.5 + a); o.val = 0.9 + 0.1 * wr1 + w * 0.06; o.ao = 0.8 + 0.2 * wr1;
    }`,
`    case 28: { // encaustic / glazed tiles
      let n = 8.0; let p = uv * n; let c = vec2i(floor(p)); let f = fract(p) - 0.5;
      let e = 0.5 - max(abs(f.x), abs(f.y)); let j = smoothstep(0.01, 0.04, e);
      let q = abs(f); let r = length(f);
      let mot = max(1.0 - smoothstep(0.2, 0.22, length(q - 0.5)), (1.0 - smoothstep(0.16, 0.18, (q.x + q.y) * 0.8)) * step(0.06, r));
      let rr = h2(c, 1u); let a = F(uv, 8, 4, 2u);
      o.mixc = mot; o.mask = mot; o.val = (0.9 + rr * 0.2 + a * 0.15) * mix(0.5, 1.0, j);
      o.h = j * 0.8 + a * 0.08; o.ao = mix(0.5, 1.0, j); o.rough = (1.0 - j) * 0.5 + a * 0.15 + rr * 0.1;
    }`,
`    case 29: { // star-strewn carpet / cloth
      let w = weave(uv, 256.0); let big = F(uv, 4, 4, 3u);
      var st = 0.0;
      for (var l = 0; l < 2; l++) {
        let n = select(23, 9, l == 0); let p = uv * f32(n); let c = wr(vec2i(floor(p)), vec2i(n));
        let ctr = 0.25 + 0.5 * h22(c, 7u + u32(l)); let q = fract(p) - ctr; let r = length(q); let a = atan2(q.y, q.x) + h2(c, 3u) * 6.0;
        let sz = select(0.12, 0.2, l == 0) * (0.6 + 0.6 * h2(c, 4u));
        let k = select(4.0, 8.0, l == 0);
        let rad = sz * (0.35 + 0.65 * pow(abs(cos(a * k * 0.5)), 6.0));
        st = max(st, (1.0 - smoothstep(rad * 0.85, rad, r)) * step(select(0.5, 0.25, l == 0), h2(c, 5u)));
      }
      o.mixc = st; o.mask = st; o.val = 0.88 + w * 0.2 + big * 0.15; o.h = 0.3 + w * 0.3 + st * 0.3;
    }`,
`    case 30: { // ticking stripes
      let f = fract(uv.x * 8.0); let s = step(0.5, f) * step(f, 0.8) + step(0.88, f) * step(f, 0.94);
      let w = weave(uv, 192.0); let big = F(uv, 4, 4, 3u);
      o.mixc = s; o.mask = s; o.val = 0.88 + w * 0.2 + big * 0.1; o.h = 0.4 + w * 0.3 + big * 0.2;
    }`,
`    case 31: { // fur / sheepskin / moss
      let a = F(uv, 6, 4, 1u);
      let s = fbm(uv + a * 0.05, vec2i(96, 24), 3, 2u);
      let c = vor1(uv + a * 0.04, vec2i(20), 3u);
      o.h = sat(0.5 + s * 0.5 + (0.5 - c.x) * 0.5 + a * 0.2);
      o.mixc = sat(0.5 + a + s * 0.5); o.val = 0.6 + 0.6 * o.h; o.ao = 0.5 + 0.5 * o.h;
    }
`
];
const genSrc = (ids) => COMMON + GEN_HEAD + `fn gen(uv: vec2f, id: i32) -> O {
  var o = out0();
  switch id {
` + ids.map((i) => CASES[i]).join('\n') + `\n    default: {}\n  }\n  return o;\n}\n` + GEN_TAIL;


const NORM = /* wgsl */`
@group(0) @binding(0) var iA: texture_2d<f32>;
@group(0) @binding(1) var iB: texture_2d<f32>;
@group(0) @binding(2) var oA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var oB: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(4) var<uniform> U: vec4f;
fn H(p: vec2i) -> f32 { let n = i32(U.x); return textureLoad(iB, (p + n) % n, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  let dx = (H(p + vec2i(1, 0)) - H(p - vec2i(1, 0))) * U.y;
  let dy = (H(p + vec2i(0, 1)) - H(p - vec2i(0, 1))) * U.y;
  let n = normalize(vec3f(-dx, -dy, 1.0));
  let b = textureLoad(iB, p, 0);
  textureStore(oA, p, textureLoad(iA, p, 0));
  textureStore(oB, p, vec4f(n.xy * 0.5 + 0.5, b.y, clamp(b.x, 0.0, 1.0)));
}`;

export const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(dst); if (g.x >= d.x || g.y >= d.y) { return; }
  let p = vec2i(g.xy) * 2; let l = i32(g.z);
  let c = textureLoad(src, p, l, 0) + textureLoad(src, p + vec2i(1, 0), l, 0) + textureLoad(src, p + vec2i(0, 1), l, 0) + textureLoad(src, p + vec2i(1, 1), l, 0);
  textureStore(dst, vec2i(g.xy), l, c * 0.25);
}`;

// normal strength per layer
const STR = { ashlar: 7, rubble: 8, flag: 4, trim: 3, wood: 1.5, planks: 4, cloth: 1.5, velvet: 2, leather: 3, metal: 2, marble: 1, plaster: 3, damask: 2, carved: 10, checker: 3, wicker: 4, paper: 1.5, organic: 4, quilt: 6, tartan: 1.5, brick: 5, rock: 10, panel: 8, bark: 8, hammered: 3, knit: 5, herring: 2, linen: 5, tiles: 3, stars: 1.5, stripe: 1.5, fur: 5 };

export async function genMips(gpu, pipe, tex, size, layers, mips) {
  const enc = gpu.device.createCommandEncoder();
  for (let m = 1; m < mips; m++) {
    const pass = enc.beginComputePass();
    pass.setPipeline(pipe);
    pass.setBindGroup(0, gpu.bindGroup(pipe, [tex.createView({ dimension: '2d-array', baseMipLevel: m - 1, mipLevelCount: 1 }), tex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 })]));
    const s = Math.max(1, size >> m); pass.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8), layers); pass.end();
  }
  gpu.device.queue.submit([enc.finish()]);
}

export const compileMip = (gpu) => gpu.compute('halls.mip', MIP);
let warmed = null;
/** Compile and bake ahead of init; the next takeWarm() collects the result. */
export function warmTextures(gpu, size) { if (warmed) return; const mipP = compileMip(gpu), pipes = compileTextures(gpu, mipP); warmed = { size, mipP, pipes, texP: bakeTextures(gpu, size, pipes) }; warmed.texP.catch(() => {}); }
export function takeWarm(gpu, size) {
  const w = warmed; warmed = null;
  if (w && w.size === size) return w;
  const mipP = w?.mipP || compileMip(gpu), pipes = w?.pipes || compileTextures(gpu, mipP);
  return { mipP, pipes, texP: bakeTextures(gpu, size, pipes) };
}

const PER = 2;
/** Compile the generator pipelines. They can be reused to bake again at another size. */
export function compileTextures(gpu, mipP = compileMip(gpu)) {
  const n = LAYERS.length, groups = []; for (let i = 0; i < n; i += PER) groups.push(Array.from({ length: Math.min(PER, n - i) }, (_, j) => i + j));
  return Promise.all([gpu.compute('halls.texnorm', NORM), mipP, ...groups.map((g, i) => gpu.compute('halls.texgen' + i, genSrc(g)))]);
}

// Smaller arrays are filtered down from the full-size bake, so fine weaves do not alias.
const DOWN = /* wgsl */`
@group(0) @binding(0) var iA: texture_2d<f32>;
@group(0) @binding(1) var iB: texture_2d<f32>;
@group(0) @binding(2) var oA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var oB: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(4) var<uniform> U: vec4f;
fn H(p: vec2i) -> f32 { let n = i32(U.x); return textureLoad(iB, (p + n) % n, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let k = i32(U.z); var sa = vec4f(0); var sb = vec4f(0);
  for (var j = 0; j < k; j++) { for (var i = 0; i < k; i++) {
    let p = vec2i(g.xy) * k + vec2i(i, j);
    let dx = (H(p + vec2i(1, 0)) - H(p - vec2i(1, 0))) * U.y;
    let dy = (H(p + vec2i(0, 1)) - H(p - vec2i(0, 1))) * U.y;
    let n = normalize(vec3f(-dx, -dy, 1.0));
    let b = textureLoad(iB, p, 0);
    sa += clamp(textureLoad(iA, p, 0), vec4f(0), vec4f(1));
    sb += vec4f(n.xy * 0.5 + 0.5, b.y, clamp(b.x, 0.0, 1.0));
  } }
  let w = 1.0 / f32(k * k);
  textureStore(oA, vec2i(g.xy), sa * w); textureStore(oB, vec2i(g.xy), sb * w);
}`;
let downP = null;

export async function bakeTextures(gpu, out = 1024, pipes = compileTextures(gpu)) {
  const size = Math.max(1024, out), n = LAYERS.length, mips = Math.log2(out) + 1;
  const T = GPUTextureUsage;
  const mk = (label) => gpu.createTexture({ label, size: [out, out, n], format: 'rgba8unorm', mipLevelCount: mips, usage: T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_SRC });
  const A = mk('halls.texA'), B = mk('halls.texB');
  if (out < size) downP ||= gpu.compute('halls.texdown', DOWN);
  const tmp = () => gpu.device.createTexture({ size: [size, size], format: 'rgba16float', usage: T.TEXTURE_BINDING | T.STORAGE_BINDING });
  const tA = tmp(), tB = tmp();
  let [pn, pm, ...pgs] = await pipes;
  if (out < size) pn = (await downP) || null;
  if (pn && pm) {
    const ub = gpu.device.createBuffer({ size: 256 * n * 2, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const data = new Float32Array(64 * n * 2);
    LAYERS.forEach((name, i) => { data.set([size, i, 0, 0], i * 128); data.set([size, (STR[name] || 3) * size / 1024, size / out, 0], i * 128 + 64); });
    gpu.device.queue.writeBuffer(ub, 0, data);
    const enc = gpu.device.createCommandEncoder();
    const pass = enc.beginComputePass();
    const va = tA.createView(), vb = tB.createView();
    for (let i = 0; i < n; i++) {
      const pg = pgs[Math.floor(i / PER)]; if (!pg) continue;
      pass.setPipeline(pg);
      pass.setBindGroup(0, gpu.bindGroup(pg, [va, vb, { buffer: ub, offset: i * 512, size: 16 }]));
      pass.dispatchWorkgroups(size / 8, size / 8);
      pass.setPipeline(pn);
      const la = A.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 }), lb = B.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 });
      pass.setBindGroup(0, gpu.bindGroup(pn, [va, vb, la, lb, { buffer: ub, offset: i * 512 + 256, size: 16 }]));
      pass.dispatchWorkgroups(out / 8, out / 8);
    }
    pass.end();
    gpu.device.queue.submit([enc.finish()]);
    await genMips(gpu, pm, A, out, n, mips); await genMips(gpu, pm, B, out, n, mips);
    gpu.device.queue.onSubmittedWorkDone().then(() => { tA.destroy(); tB.destroy(); ub.destroy(); });
  } else { tA.destroy(); tB.destroy(); }
  return { A: A.createView({ dimension: '2d-array' }), B: B.createView({ dimension: '2d-array' }), size: out, mipPipe: pm, layers: n, textures: [A, B] };
}
