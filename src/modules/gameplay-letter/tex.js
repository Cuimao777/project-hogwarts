// GPU-baked tileable material textures and a 3D noise volume.

export const NOISE = /* wgsl */`
fn h1(p: f32) -> f32 { var x = fract(p * 0.1031); x *= x + 33.33; x *= x + x; return fract(x); }
fn h2(p: vec2f) -> f32 { var p3 = fract(vec3f(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
fn h22(p: vec2f) -> vec2f { var p3 = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }
fn h3(p: vec3f) -> f32 { var p3 = fract(p * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
fn h33(p: vec3f) -> vec3f { var p3 = fract(p * vec3f(0.1031, 0.1030, 0.0973)); p3 += dot(p3, p3.yxz + 33.33); return fract((p3.xxy + p3.yxx) * p3.zyx); }
fn uh(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn uf(x: u32) -> f32 { return f32(uh(x) & 0xffffffu) / 16777216.0; }
fn vn2(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2f(1, 0)), u.x), mix(h2(i + vec2f(0, 1)), h2(i + vec2f(1, 1)), u.x), u.y); }
fn vn3(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3f(1,0,0)), u.x), mix(h3(i + vec3f(0,1,0)), h3(i + vec3f(1,1,0)), u.x), u.y),
             mix(mix(h3(i + vec3f(0,0,1)), h3(i + vec3f(1,0,1)), u.x), mix(h3(i + vec3f(0,1,1)), h3(i + vec3f(1,1,1)), u.x), u.y), u.z); }
fn fb2(p0: vec2f, n: i32) -> f32 { var p = p0; var a = 0.5; var s = 0.0; var t = 0.0;
  for (var i = 0; i < n; i++) { s += a * vn2(p); t += a; a *= 0.5; p = mat2x2f(1.6, 1.2, -1.2, 1.6) * p + 17.1; } return s / t; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
`;

export const TEX = { noise: 0, wood: 1, planks: 2, plaster: 3, cloth: 4, knit: 5, concrete: 6, oldwood: 7, parchment: 8, leather: 9, rug: 10, cardboard: 11, metal: 12, paperedge: 13, brick: 14, rope: 15 };
const NTEX = 16;

const BAKE = NOISE + /* wgsl */`
@group(0) @binding(0) var<uniform> L: vec4f;
fn wr(i: vec2f, per: vec2f) -> vec2f { return i - per * floor(i / per); }
fn tn(p: vec2f, per: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(wr(i, per)), h2(wr(i + vec2f(1, 0), per)), u.x), mix(h2(wr(i + vec2f(0, 1), per)), h2(wr(i + vec2f(1, 1), per)), u.x), u.y); }
fn tf(uv: vec2f, per: vec2f, n: i32, seed: f32) -> f32 { var s = 0.0; var a = 0.5; var t = 0.0; var q = per;
  for (var i = 0; i < n; i++) { s += a * tn(uv * q + vec2f(seed * 13.0 + f32(i) * 7.0, seed * 5.0), q); t += a; a *= 0.5; q *= 2.0; } return s / t; }
fn tf1(uv: vec2f, per: f32, n: i32, seed: f32) -> f32 { return tf(uv, vec2f(per), n, seed); }
fn tv(uv: vec2f, per: f32, seed: f32) -> vec3f { let p = uv * per; let i = floor(p); let f = fract(p); var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec2f(f32(x), f32(y)); let c = wr(i + g, vec2f(per)) + seed;
    let r = g + h22(c) - f; let d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h2(c + 3.3); } else if (d < d2) { d2 = d; } } }
  return vec3f(sqrt(d1), sqrt(d2) - sqrt(d1), id); }

struct O { c: vec3f, h: f32, r: f32, cav: f32 };

fn woodGrain(uv: vec2f, seed: f32, rings: f32) -> vec3f {
  // returns grain value, pore, fine
  let w = tf(uv, vec2f(2.0, 3.0), 4, seed) - 0.5;
  let w2 = tf(uv, vec2f(4.0, 12.0), 3, seed + 3.0) - 0.5;
  let y = uv.y * rings + w * 5.0 + w2 * 0.8;
  let ring = fract(y);
  let g = smoothstep(0.0, 0.75, ring) * (1.0 - smoothstep(0.8, 1.0, ring));
  let fine = tf(uv, vec2f(6.0, 160.0), 2, seed + 1.0);
  let pore = smoothstep(0.62, 0.8, tf(uv, vec2f(24.0, 220.0), 1, seed + 7.0));
  return vec3f(g, pore, fine);
}

fn gen(uv: vec2f, k: i32) -> O {
  var o: O; o.c = vec3f(0.5); o.h = 0.5; o.r = 0.5; o.cav = 1.0;
  switch (k) {
    case 0: { // generic noise pack
      o.c = vec3f(tf1(uv, 4.0, 6, 1.0), tf1(uv, 8.0, 5, 2.0), tf1(uv, 32.0, 3, 3.0));
      o.h = tv(uv, 8.0, 1.0).x; o.r = tf1(uv, 16.0, 4, 5.0); o.cav = tn(uv * 256.0, vec2f(256.0));
    }
    case 1: { // furniture wood
      let g = woodGrain(uv, 1.0, 14.0);
      let broad = tf(uv, vec2f(2.0, 4.0), 3, 9.0);
      let v = 0.5 + (g.x - 0.5) * 0.22 + (g.z - 0.5) * 0.3 + (broad - 0.5) * 0.35 - g.y * 0.12;
      o.c = vec3f(v * 1.04, v, v * 0.95) ; o.h = 0.5 + g.x * 0.1 - g.y * 0.3 + (g.z - 0.5) * 0.2;
      o.r = 0.5 + (g.z - 0.5) * 0.3 + g.y * 0.2 + (tf1(uv, 3.0, 4, 4.0) - 0.5) * 0.5; o.cav = 1.0 - g.y * 0.2;
    }
    case 2: { // floor planks: 8 rows
      let rows = 8.0; let row = floor(uv.y * rows); let fy = fract(uv.y * rows);
      let off = h1(row + 3.0); let x = uv.x * 2.0 + off; let seg = floor(x); let fx = fract(x);
      let id = h2(vec2f(row, seg - 2.0 * floor(seg / 2.0)));
      let g = woodGrain(uv + vec2f(id * 3.1, id * 1.7), 2.0 + floor(id * 5.0), 40.0);
      let edge = min(min(fy, 1.0 - fy) * 1.0, min(fx, 1.0 - fx) * 4.0);
      let seam = smoothstep(0.0, 0.025, edge);
      let v = (0.42 + id * 0.16) + (g.x - 0.5) * 0.14 + (g.z - 0.5) * 0.2 - g.y * 0.08;
      let wear = tf1(uv, 3.0, 5, 8.0);
      let scr = smoothstep(0.7, 0.9, tf(uv, vec2f(8.0, 90.0), 2, 12.0));
      o.c = vec3f(v * 1.05, v, v * 0.94) * mix(0.35, 1.0, seam) + scr * 0.03;
      o.h = seam * (0.6 + id * 0.1 + g.x * 0.05 - g.y * 0.1);
      o.r = 0.45 + (wear - 0.5) * 0.8 + scr * 0.2 + (1.0 - seam) * 0.4 + (g.z - 0.5) * 0.2; o.cav = mix(0.4, 1.0, seam);
    }
    case 3: { // painted plaster
      let a = tf1(uv, 4.0, 6, 21.0); let b = tf1(uv, 48.0, 3, 22.0); let c = tf1(uv, 160.0, 2, 23.0);
      let st = smoothstep(0.55, 0.75, tf1(uv, 3.0, 5, 24.0));
      let v = 0.5 + (a - 0.5) * 0.10 + (b - 0.5) * 0.05 - st * 0.05;
      o.c = vec3f(v, v, v * (1.0 - st * 0.04)); o.h = a * 0.3 + b * 0.4 + c * 0.3; o.r = 0.5 + (a - 0.5) * 0.4 + (c - 0.5) * 0.2; o.cav = 0.9 + 0.1 * b;
    }
    case 4: { // woven cloth
      let n = 96.0; let p = uv * n; let i = floor(p); let f = fract(p);
      let chk = (i.x + i.y) - 2.0 * floor((i.x + i.y) / 2.0);
      let wx = sin(f.x * 3.14159); let wy = sin(f.y * 3.14159);
      let w = select(wx * (0.6 + 0.4 * wy), wy * (0.6 + 0.4 * wx), chk > 0.5);
      let slub = tf(uv, vec2f(96.0, 6.0), 1, 3.0) + tf(uv, vec2f(6.0, 96.0), 1, 4.0);
      let m = tf1(uv, 6.0, 4, 31.0);
      let v = 0.5 + (w - 0.6) * 0.12 + (slub - 1.0) * 0.12 + (m - 0.5) * 0.15;
      o.c = vec3f(v); o.h = w * 0.6 + m * 0.4; o.r = 0.5; o.cav = 0.8 + 0.2 * w;
    }
    case 5: { // knit
      let p = uv * vec2f(32.0, 40.0); let f = fract(p); let x = abs(f.x - 0.5) * 2.0;
      let y = fract(p.y + x * 0.7);
      let w = sin(x * 3.14159) * (0.5 + 0.5 * sin(y * 3.14159));
      let m = tf1(uv, 64.0, 2, 5.0); let b = tf1(uv, 4.0, 3, 6.0);
      let v = 0.36 + w * 0.25 + (m - 0.5) * 0.15 + (b - 0.5) * 0.1;
      o.c = vec3f(v); o.h = w * 0.8 + m * 0.2; o.cav = 0.55 + 0.45 * w;
    }
    case 6: { // concrete
      let a = tf1(uv, 4.0, 6, 41.0); let b = tf1(uv, 64.0, 3, 42.0); let v1 = tv(uv, 40.0, 3.0);
      let pit = (1.0 - smoothstep(0.05, 0.18, v1.x)) * step(0.7, v1.z);
      let v = 0.5 + (a - 0.5) * 0.4 + (b - 0.5) * 0.25 - pit * 0.2;
      o.c = vec3f(v); o.h = a * 0.4 + b * 0.5 - pit * 0.5 + 0.2; o.r = 0.5 + (a - 0.5) * 0.6; o.cav = 1.0 - pit * 0.5;
    }
    case 7: { // weathered boat timber
      let g = woodGrain(uv, 5.0, 10.0);
      let broad = tf(uv, vec2f(2.0, 6.0), 4, 51.0);
      let crack = smoothstep(0.80, 0.86, tf(uv, vec2f(3.0, 40.0), 2, 52.0)) * smoothstep(0.4, 0.6, broad);
      let grey = smoothstep(0.45, 0.7, tf(uv, vec2f(3.0, 5.0), 5, 53.0));
      let v = 0.48 + (g.x - 0.5) * 0.28 + (g.z - 0.5) * 0.4 + (broad - 0.5) * 0.4 - g.y * 0.1 - crack * 0.3;
      o.c = mix(vec3f(v * 1.12, v * 0.98, v * 0.86), vec3f(v * 1.05), grey * 0.6);
      o.h = 0.5 + g.x * 0.25 + (g.z - 0.5) * 0.4 - crack * 0.5 - g.y * 0.2;
      o.r = 0.5 + (broad - 0.5) * 0.7 + grey * 0.2 + (g.z - 0.5) * 0.3; o.cav = 1.0 - crack * 0.6 - g.y * 0.15;
    }
    case 8: { // parchment
      let a = tf1(uv, 3.0, 6, 61.0); let b = tf1(uv, 12.0, 5, 62.0);
      let fib = tf(uv, vec2f(20.0, 200.0), 2, 63.0) * 0.5 + tf(uv, vec2f(180.0, 24.0), 2, 64.0) * 0.5;
      let v1 = tv(uv + (vec2f(a, b) - 0.5) * 0.2, 6.0, 8.0);
      let vein = (1.0 - smoothstep(0.0, 0.06, v1.y)) * smoothstep(0.4, 0.6, b);
      let fox = tv(uv, 24.0, 9.0); let spot = (1.0 - smoothstep(0.0, 0.25, fox.x)) * step(0.86, fox.z);
      let fine = tn(uv * 512.0, vec2f(512.0));
      let v = 0.52 + (a - 0.5) * 0.22 + (b - 0.5) * 0.12 + (fib - 0.5) * 0.08 + (fine - 0.5) * 0.03 - vein * 0.03;
      o.c = vec3f(v, v * (0.97 + (a - 0.5) * 0.1), v * (0.93 + (a - 0.5) * 0.2)) * mix(vec3f(1.0), vec3f(0.85, 0.72, 0.6), spot * 0.6);
      o.h = a * 0.5 + b * 0.3 + fib * 0.2; o.r = 0.5 + (b - 0.5) * 0.5; o.cav = 1.0;
    }
    case 9: { // leather / vinyl
      let v1 = tv(uv, 48.0, 4.0); let cr = smoothstep(0.0, 0.25, v1.y); let a = tf1(uv, 5.0, 5, 71.0);
      let v = 0.5 + (cr - 0.7) * 0.15 + (a - 0.5) * 0.3;
      o.c = vec3f(v); o.h = cr * 0.5 + a * 0.5; o.r = 0.5 + (a - 0.5) * 0.6 + (1.0 - cr) * 0.2; o.cav = 0.7 + 0.3 * cr;
    }
    case 10: { // carpet pile
      let a = tn(uv * 300.0, vec2f(300.0)); let b = tf1(uv, 100.0, 2, 81.0); let c = tf1(uv, 4.0, 4, 82.0);
      let v = 0.5 + (a - 0.5) * 0.25 + (b - 0.5) * 0.3 + (c - 0.5) * 0.2;
      o.c = vec3f(v); o.h = a * 0.5 + b * 0.5; o.cav = 0.7 + 0.3 * b;
    }
    case 11: { // cardboard
      let a = tf1(uv, 6.0, 5, 91.0); let f = tf(uv, vec2f(40.0, 200.0), 2, 92.0); let corr = sin(uv.x * 6.2832 * 60.0) * 0.5 + 0.5;
      let v = 0.5 + (a - 0.5) * 0.2 + (f - 0.5) * 0.12;
      o.c = vec3f(v); o.h = corr * 0.15 + a * 0.5 + f * 0.3; o.r = 0.5 + (a - 0.5) * 0.3;
    }
    case 12: { // brushed / smudged
      let a = tf(uv, vec2f(4.0, 256.0), 2, 101.0); let s = tf1(uv, 5.0, 5, 102.0);
      o.c = vec3f(0.5 + (a - 0.5) * 0.08 + (s - 0.5) * 0.08); o.h = 0.5 + (a - 0.5) * 0.2; o.r = 0.5 + (s - 0.5) * 0.9 + (a - 0.5) * 0.3;
    }
    case 13: { // stacked paper edges (lines along u)
      let y = uv.y * 128.0; let i = floor(y); let r = h1(i + 0.5); let r2 = h1(floor(y / 9.0) + 7.0);
      let wob = tn(vec2f(uv.x * 8.0, i), vec2f(8.0, 128.0));
      let v = 0.5 + (r - 0.5) * 0.12 + (r2 - 0.5) * 0.06 + (wob - 0.5) * 0.08;
      o.c = vec3f(v, v, v * (0.97 + r2 * 0.05)); o.h = r * 0.6 + r2 * 0.4; o.cav = 0.75 + 0.25 * r;
    }
    case 14: { // exterior brick
      let rows = 12.0; let row = floor(uv.y * rows); let x = uv.x * 4.0 + row * 0.5; let c = floor(x);
      let f = vec2f(fract(x), fract(uv.y * rows)); let id = h2(vec2f(c - 4.0 * floor(c / 4.0), row));
      let e = min(min(f.x, 1.0 - f.x) * 3.0, min(f.y, 1.0 - f.y));
      let m = smoothstep(0.04, 0.1, e); let n = tf1(uv, 32.0, 4, 5.0);
      let v = mix(0.62, 0.38 + id * 0.2 + (n - 0.5) * 0.3, m);
      o.c = mix(vec3f(v), vec3f(v * 1.15, v * 0.95, v * 0.88), m); o.h = m * (0.7 + n * 0.3); o.cav = 0.6 + 0.4 * m; o.r = 0.5 + (n - 0.5) * 0.5;
    }
    default: { // rope / twisted
      let s = fract(uv.x * 8.0 + uv.y * 3.0); let w = sin(s * 3.14159); let f = tf(vec2f(uv.x + uv.y * 0.375, uv.y), vec2f(16.0, 96.0), 2, 3.0);
      o.c = vec3f(0.35 + w * 0.25 + (f - 0.5) * 0.2); o.h = w * 0.8 + f * 0.2; o.cav = 0.5 + 0.5 * w;
    }
  }
  return o;
}
struct Out { @location(0) a: vec4f, @location(1) b: vec4f };
@fragment fn fs(i: FullscreenOut) -> Out {
  let k = i32(L.x); let e = 1.0 / L.y;
  let o = gen(i.uv, k);
  var r: Out;
  r.a = vec4f(clamp(o.c, vec3f(0.0), vec3f(1.0)), clamp(o.h, 0.0, 1.0));
  if (k == 0) { r.b = vec4f(o.r, o.cav, tf1(i.uv, 2.0, 5, 77.0), tv(i.uv, 16.0, 5.0).z); return r; }
  let hx = gen(fract(i.uv + vec2f(e, 0.0)), k).h - o.h; let hy = gen(fract(i.uv + vec2f(0.0, e)), k).h - o.h;
  let s = L.z;
  r.b = vec4f(clamp(vec2f(-hx, -hy) * s, vec2f(-1.0), vec2f(1.0)) * 0.5 + 0.5, clamp(o.r, 0.0, 1.0), clamp(o.cav, 0.0, 1.0));
  return r;
}`;

const VOL = NOISE + /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_3d<rgba8unorm, write>;
fn w3(i: vec3f, per: f32) -> vec3f { return i - per * floor(i / per); }
fn n3(p: vec3f, per: f32) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let a = mix(mix(h3(w3(i, per)), h3(w3(i + vec3f(1,0,0), per)), u.x), mix(h3(w3(i + vec3f(0,1,0), per)), h3(w3(i + vec3f(1,1,0), per)), u.x), u.y);
  let b = mix(mix(h3(w3(i + vec3f(0,0,1), per)), h3(w3(i + vec3f(1,0,1), per)), u.x), mix(h3(w3(i + vec3f(0,1,1), per)), h3(w3(i + vec3f(1,1,1), per)), u.x), u.y);
  return mix(a, b, u.z); }
fn f3(p: vec3f, per: f32, n: i32, s: f32) -> f32 { var a = 0.5; var t = 0.0; var r = 0.0; var q = per;
  for (var i = 0; i < n; i++) { r += a * n3(p * q + s * 3.0 + f32(i), q); t += a; a *= 0.5; q *= 2.0; } return r / t; }
fn wo3(p: vec3f, per: f32) -> f32 { let q = p * per; let i = floor(q); let f = fract(q); var d = 9.0;
  for (var z = -1; z <= 1; z++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { let g = vec3f(f32(x), f32(y), f32(z)); let r = g + h33(w3(i + g, per)) - f; d = min(d, dot(r, r)); } } }
  return sqrt(d); }
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = (vec3f(id) + 0.5) / 64.0;
  let a = f3(p, 4.0, 4, 1.0); let b = f3(p, 4.0, 4, 7.0); let c = 1.0 - wo3(p, 6.0); let d = f3(p, 8.0, 3, 13.0);
  textureStore(outT, id, vec4f(clamp((a - 0.5) * 1.8 + 0.5, 0.0, 1.0), clamp((b - 0.5) * 1.8 + 0.5, 0.0, 1.0), clamp(c, 0.0, 1.0), clamp((d - 0.5) * 1.8 + 0.5, 0.0, 1.0)));
}`;

export async function bakeTextures(kit) {
  const S = 1024, mips = 11;
  const A = kit.tex('matA', S, S, { layers: NTEX, mips }), B = kit.tex('matB', S, S, { layers: NTEX, mips });
  const L = kit.layout(['u'], GPUShaderStage.FRAGMENT);
  const vol = kit.tex('vol', 64, 64, { layers: 64, dim: '3d', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
  const [pipe, cp] = await Promise.all([kit.fs('bake', BAKE, kit.pl(L), { targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }] }), kit.gpu.compute('letter.vol', VOL, { source: 'gameplay-letter' }), kit.initMips()]);
  const strength = [0, 3, 6, 2.5, 2.5, 4, 5, 5, 6, 3, 3, 3, 1.5, 3, 8, 6];
  const enc = kit.device.createCommandEncoder();
  const tmp = [];
  for (let k = 0; k < NTEX; k++) {
    const u = kit.device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }); tmp.push(u);
    kit.device.queue.writeBuffer(u, 0, new Float32Array([k, S, strength[k], 0]));
    const v = (t) => t.createView({ dimension: '2d', baseMipLevel: 0, mipLevelCount: 1, baseArrayLayer: k, arrayLayerCount: 1 });
    const p = enc.beginRenderPass({ colorAttachments: [A, B].map((t) => ({ view: v(t), loadOp: 'clear', storeOp: 'store' })) });
    p.setPipeline(pipe); p.setBindGroup(0, kit.bg(L, [u])); p.draw(3); p.end();
  }
  kit.genMips(A, enc); kit.genMips(B, enc);
  if (cp) { const p = enc.beginComputePass(); p.setPipeline(cp); p.setBindGroup(0, kit.gpu.bindGroup(cp, [vol.createView()])); p.dispatchWorkgroups(16, 16, 16); p.end(); }
  kit.device.queue.submit([enc.finish()]);
  await kit.device.queue.onSubmittedWorkDone();
  tmp.forEach((u) => u.destroy());
  return { A: A.createView({ dimension: '2d-array' }), B: B.createView({ dimension: '2d-array' }), vol: vol.createView() };
}
