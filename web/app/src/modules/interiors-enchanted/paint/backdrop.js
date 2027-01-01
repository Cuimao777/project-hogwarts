// Procedural backgrounds for the portraits, one per frame.
import { PAINT_COMMON } from './common.js';
import { rng, toLinear } from '../../../engine/math.js';

export const BG_KINDS = ['ground', 'curtain', 'landscape', 'library', 'window', 'sea', 'forest', 'night', 'study', 'hall', 'larder', 'ruins'];

export const BACKDROP_WGSL = PAINT_COMMON + /* wgsl */`
struct Bg { a: vec4f, c0: vec4f, c1: vec4f, c2: vec4f, c3: vec4f, m: vec4f };
// a: kind, seed, aspect, light side ; m: horizon, variant, glow x, glow y
@group(0) @binding(0) var<storage, read> bgs: array<Bg>;
@group(0) @binding(1) var<uniform> job: vec4f;
struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) id: u32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var cs = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(1, 1), vec2f(0, 0), vec2f(1, 1), vec2f(0, 1));
  let c = cs[vi]; let cols = u32(job.y); let rows = u32(job.z);
  let g = (vec2f(f32(ii % cols), f32(ii / cols)) + c) / vec2f(f32(cols), f32(rows));
  var o: VOut; o.pos = vec4f(g.x * 2.0 - 1.0, 1.0 - g.y * 2.0, 0, 1); o.uv = c; o.id = ii + u32(job.x); return o;
}
struct Out { @location(0) c: vec4f, @location(1) a: vec4f };
var<private> B: Bg; var<private> sd: f32; var<private> asp: f32; var<private> ls: f32;

fn R(i: f32) -> f32 { return h11(sd * 7.13 + i * 3.71); }
fn box(p: vec2f, c: vec2f, h: vec2f) -> f32 { let d = abs(p - c) - h; return length(max(d, vec2f(0))) + min(max(d.x, d.y), 0.0); }
fn fill(d: f32) -> f32 { return smoothstep(0.006, -0.006, d); }
fn archD(p: vec2f, w: f32, spring: f32, pointed: f32) -> f32 {
  let q = vec2f(abs(p.x), p.y - spring);
  let r = w * (1.0 + pointed);
  let a = length(q + vec2f(r - w, 0)) - r;
  return select(a, q.x - w, q.y < 0.0);
}

fn groundC(p: vec2f, a: vec3f, b: vec3f) -> vec3f {
  let g = g2(p, B.m.zw, vec2f(0.75, 0.85));
  return mix(a, b, sat(g * (0.7 + 0.6 * fbm(p * 2.2 + sd, 5)))) * (0.8 + 0.4 * fbm(p * 7.0 + sd * 2.0, 3));
}
fn ground(p: vec2f) -> vec3f {
  let g = g2(p, B.m.zw, vec2f(0.75, 0.85));
  let n = fbm(p * 2.2 + sd, 5);
  let n2 = fbm(p * 7.0 + sd * 2.0, 3);
  return mix(B.c0.rgb, B.c1.rgb, sat(g * (0.7 + 0.6 * n))) * (0.8 + 0.4 * n2);
}

fn sky(p: vec2f, hz: f32) -> vec3f {
  let t = sat((p.y - hz) / (1.0 - hz));
  var c = mix(B.c1.rgb, B.c0.rgb, pow(t, 0.7));
  let sun = g2(p, vec2f(B.m.z, hz + 0.25), vec2f(0.6, 0.35));
  c += B.c1.rgb * sun * 0.5;
  let q = vec2f(p.x * 1.3, p.y * 3.2) + sd;
  let w = fbm(q + fbm(q * 1.5, 3) * 0.8, 5);
  let cl = smoothstep(0.45, 0.72, w) * smoothstep(0.0, 0.25, t);
  let lit = smoothstep(0.4, 0.7, fbm(q + vec2f(ls * 0.08, 0.12) + fbm(q * 1.5, 3) * 0.8, 5));
  let cc = mix(B.c1.rgb * 1.25 + 0.03, mix(B.c0.rgb, B.c2.rgb, 0.5) * 0.7, sat(lit * 1.2 - 0.2 + (w - 0.6) * 2.0));
  return mix(c, cc, cl * 0.85);
}
fn ridge(x: f32, k: f32, s: f32) -> f32 { return fbm(vec2f(x * k + s, s * 1.7), 5); }

fn castle(p: vec2f, c: vec2f, s: f32) -> f32 {
  let q = (p - c) / s; var d = box(q, vec2f(0, 0.3), vec2f(1.0, 0.35));
  for (var i = 0; i < 6; i++) {
    let fi = f32(i); let x = (fi / 5.0 - 0.5) * 1.9 + (R(fi + 20.0) - 0.5) * 0.2; let h = 0.6 + R(fi + 30.0) * 1.1; let w = 0.1 + R(fi) * 0.08;
    d = min(d, box(q, vec2f(x, h * 0.5), vec2f(w, h * 0.5)));
    let t = q - vec2f(x, h); d = min(d, max(abs(t.x) - w * 1.2 * (1.0 - t.y / 0.5), -t.y));
  }
  return d * s;
}
fn tree(p: vec2f, c: vec2f, s: f32, k: f32) -> vec2f { // x mask, y shade
  let q = (p - c) / s;
  let trunk = box(q, vec2f(0.03 * sin(q.y * 5.0), 0.4), vec2f(0.05 - q.y * 0.02, 0.45));
  var m = 0.0; var sh = 0.0;
  let n = fbm(q * 5.0 + k, 4); let n2 = vn2(q * 22.0 + k);
  let crown = length((q - vec2f(0, 1.05)) / vec2f(0.62, 0.6)) + (n - 0.5) * 0.9;
  m = smoothstep(1.0, 0.9, crown + (n2 - 0.5) * 0.25);
  sh = sat(0.45 + (q.x * ls * 0.6 + (q.y - 1.0) * 0.7) + (n - 0.5) * 1.6 + (n2 - 0.5) * 0.5);
  let tm = fill(trunk * s * 0.5);
  return vec2f(max(m, tm), select(0.15, sh, m > tm));
}

fn landscape(p: vec2f, hz: f32) -> vec3f {
  var c = sky(p, hz);
  // far mountains
  let m1 = hz + 0.05 + 0.45 * pow(ridge(p.x, 1.1, sd), 2.0) * 1.6;
  let mc = mix(B.c0.rgb, B.c1.rgb, 0.55) * (0.85 + 0.3 * fbm(vec2f(p.x * 6.0 + p.y * 4.0 * ls, p.y * 5.0), 3));
  c = mix(c, mix(mc, B.c1.rgb, sat((m1 - p.y) * 2.5) * 0.6), fill(p.y - m1));
  let m2 = hz + 0.02 + 0.22 * ridge(p.x, 1.8, sd + 5.0);
  if (R(3.0) > 0.35) { let cx = (R(4.0) - 0.5) * asp * 1.3; let cm = fill(castle(p, vec2f(cx, hz + 0.02 + 0.22 * ridge(cx, 1.8, sd + 5.0) - 0.04), 0.11)); c = mix(c, mix(B.c2.rgb, B.c1.rgb, 0.5), cm); }
  c = mix(c, mix(B.c2.rgb, B.c1.rgb, 0.42) * (0.8 + 0.4 * fbm(p * 8.0, 3)), fill(p.y - m2));
  let m3 = hz - 0.12 + 0.2 * ridge(p.x, 1.3, sd + 9.0);
  // water or meadow
  let wat = R(5.0) > 0.5;
  var mid = mix(B.c2.rgb, B.c1.rgb, 0.2) * (0.7 + 0.6 * fbm(vec2f(p.x * 3.0, p.y * 14.0) + sd, 4));
  if (wat) { mid = mix(B.c1.rgb, B.c0.rgb, 0.4) * (0.75 + 0.3 * vn2(vec2f(p.x * 6.0, p.y * 80.0))); }
  c = mix(c, mid, fill(p.y - m3));
  // middle trees
  for (var i = 0; i < 5; i++) {
    let x = (R(f32(i) + 40.0) * 2.0 - 1.0) * asp; let y = hz - 0.14 + 0.2 * ridge(x, 1.3, sd + 9.0) - 0.03;
    let t = tree(p, vec2f(x, y), 0.12 + R(f32(i) + 50.0) * 0.1, f32(i) * 7.0);
    c = mix(c, mix(B.c2.rgb * 0.5, mix(B.c2.rgb, B.c1.rgb, 0.5), t.y) , t.x * 0.9);
  }
  let m4 = hz - 0.42 + 0.3 * ridge(p.x, 0.9, sd + 13.0);
  let fg = B.c2.rgb * (0.35 + 0.7 * fbm(vec2f(p.x * 4.0, p.y * 9.0) + sd, 5)) * (0.6 + 0.6 * sat((p.y - m4) * 3.0 + 1.0));
  c = mix(c, fg, fill(p.y - m4));
  // framing tree
  let side = select(-1.0, 1.0, R(6.0) > 0.5);
  let t = tree(p, vec2f(side * asp * 0.85, hz - 0.55), 0.75 + R(7.0) * 0.3, 3.3);
  c = mix(c, mix(B.c2.rgb * 0.18, B.c2.rgb * 1.1 + B.c1.rgb * 0.15, t.y * t.y), t.x);
  return c;
}

fn drapery(p: vec2f, col: vec3f, side: f32) -> vec4f {
  // swag hanging from the top corner on 'side'
  let x = (p.x * side + asp) / (2.0 * asp); // 0 at the hanging side
  let tie = 0.25 + R(8.0) * 0.2;
  let y = p.y;
  let width = mix(0.16, 0.42, smoothstep(-0.2, 1.0, y)) + 0.12 * smoothstep(-0.2, -1.0, y);
  let u = x / width;
  let fold = sin(u * 16.0 + fbm(vec2f(u * 3.0, y * 1.5) + sd, 3) * 5.0 + y * 2.0);
  let fold2 = sin(u * 37.0 + y * 3.0 + sd) * 0.3;
  var sh = 0.5 + 0.5 * (fold * 0.8 + fold2);
  sh = sh * sh * (0.5 + 0.7 * sat(y * 0.5 + 0.6));
  var a = smoothstep(1.0, 0.97, u + 0.03 * sin(y * 9.0));
  var c = col * (0.12 + 1.3 * sh);
  // valance across the top
  let sw = fract(x * 2.0 + 0.0); let drop = 0.80 - 0.16 * sin(sw * 3.14159) ;
  if (R(9.0) > 0.4) {
    let v = (y - drop);
    let f2 = 0.5 + 0.5 * sin(v * 45.0 + sin(sw * 3.14) * 2.0);
    let va = smoothstep(0.0, 0.01, v);
    c = mix(c, col * (0.2 + 0.9 * f2 * f2), va); a = max(a, va);
    c = mix(c, vec3f(0.45, 0.32, 0.12) * (0.5 + f2), smoothstep(0.02, 0.0, abs(v - 0.01)) * 0.8);
  }
  return vec4f(c, a);
}
fn column(p: vec2f, x: f32, w: f32, col: vec3f) -> vec4f {
  let u = (p.x - x) / w;
  var ww = 1.0;
  let capY = 0.62; let baseY = -0.55;
  if (p.y > capY && p.y < capY + 0.12) { ww = 1.35; } if (p.y < baseY) { ww = 1.4; } if (p.y < baseY && p.y > baseY - 0.08) { ww = 1.2; }
  let uu = u / ww;
  let a = smoothstep(1.0, 0.96, abs(uu));
  var l = sat(0.5 + uu * ls * 0.6); l = l * l;
  let fl = select(0.85 + 0.15 * sin(uu * 18.0), 1.0, ww > 1.0);
  let n = 0.8 + 0.4 * fbm(p * vec2f(8.0, 3.0) + sd, 4);
  return vec4f(col * (0.08 + 1.1 * l) * fl * n * (0.5 + 0.5 * smoothstep(-1.0, 0.5, p.y)), a);
}

fn books(p: vec2f) -> vec3f {
  let rh = 0.36; let row = floor(p.y / rh); let v = fract(p.y / rh);
  let x = p.x * 14.0 + row * 3.7 + vn2(vec2f(p.x * 3.0, row)) * 2.0;
  let id = floor(x); let u = fract(x);
  let r = h12(vec2f(id, row) + sd); let r2 = h12(vec2f(id, row) + sd + 9.0);
  let hgt = 0.62 + r * 0.3;
  var bc = mix(mix(B.c2.rgb, B.c3.rgb, r2), vec3f(0.2, 0.12, 0.06), h12(vec2f(id * 1.3, row)));
  bc *= 0.5 + 0.8 * r;
  let round = 0.55 + 0.45 * sin(u * 3.14159);
  var c = bc * round;
  let band = step(abs(fract(v * 5.0 + r) - 0.5), 0.06) * step(0.4, r2);
  c = mix(c, vec3f(0.5, 0.36, 0.14) * round, band * 0.7);
  c *= smoothstep(0.0, 0.08, u) * 0.6 + 0.4;
  if (v > hgt) { c = B.c0.rgb * 0.4; }
  if (v < 0.1) { c = vec3f(0.16, 0.09, 0.05) * (0.6 + v * 6.0); }
  c *= 0.5 + 0.5 * smoothstep(1.0, 0.7, v);
  let up = abs(fract(p.x / 1.1 + R(2.0)) - 0.5);
  if (up > 0.46) { c = vec3f(0.14, 0.08, 0.045) * (0.5 + (up - 0.46) * 20.0); }
  return c;
}
fn masonry(p: vec2f, col: vec3f) -> vec3f {
  let q = p * vec2f(3.0, 6.0); let row = floor(q.y); let x = q.x + row * 0.5 + h11(row) ;
  let f = vec2f(fract(x), fract(q.y)); let id = h12(vec2f(floor(x), row) + sd);
  let e = min(min(f.x, 1.0 - f.x) * 2.0, min(f.y, 1.0 - f.y));
  return col * (0.75 + 0.4 * id) * (0.55 + 0.45 * smoothstep(0.0, 0.08, e)) * (0.7 + 0.6 * fbm(p * 9.0 + sd, 4));
}
fn glowAt(p: vec2f) -> f32 { return 0.18 + 1.1 * g2(p, B.m.zw, vec2f(0.8, 0.9)); }

fn orb(p: vec2f, c: vec2f, r: f32, col: vec3f) -> vec4f {
  let q = (p - c) / r; let d = dot(q, q);
  if (d > 1.0) { return vec4f(0); }
  let n = vec3f(q, sqrt(1.0 - d)); let L = normalize(vec3f(ls * 0.7, 0.6, 0.5));
  let l = sat(dot(n, L)); let s = pow(sat(dot(reflect(-L, n), vec3f(0, 0, 1))), 30.0);
  return vec4f(col * (0.06 + 1.2 * l) + s * 0.25, smoothstep(1.0, 0.9, d));
}
fn bottle(p: vec2f, c: vec2f, s: f32, col: vec3f, k: f32) -> vec4f {
  let q = (p - c) / s;
  let body = length((q - vec2f(0, 0.45)) / vec2f(0.38 + 0.1 * k, 0.45 + 0.2 * k)) - 1.0;
  let neck = box(q, vec2f(0, 1.0), vec2f(0.09, 0.4));
  let d = min(body * 0.4, neck);
  let l = sat(0.5 + q.x * ls * 1.5);
  let hl = exp(-pow((q.x - ls * 0.18) * 14.0, 2.0)) * smoothstep(0.2, 0.5, q.y) * smoothstep(0.9, 0.6, q.y);
  return vec4f(col * (0.1 + 0.9 * l * l) + hl * 0.5, fill(d * s));
}
fn over(c: vec3f, l: vec4f) -> vec3f { return mix(c, l.rgb, l.a); }

fn scene(p: vec2f) -> vec3f {
  let kind = i32(B.a.x); let hz = B.m.x; let side = -ls;
  var c = ground(p);
  // a single call site for the landscape, which four kinds share: each inlined copy is costly to compile
  var land = vec3f(0.0);
  var lp = p; var lh = hz; var useLand = kind == 2 || kind < 0 || kind > 10;
  if (kind == 1 && B.m.y > 0.3) { lp = p * 1.3 + vec2f(0, 0.1); useLand = true; }
  if (kind == 4) { lp = (p - vec2f(side * asp * 0.5, 0.0)) * 1.8 + vec2f(0.3, -0.1); lh = hz * 0.5; useLand = true; }
  if (useLand) { land = landscape(lp, lh); }
  switch (kind) {
    case 0: { // plain ground, sometimes with a ledge or inscription cartouche
      if (B.m.y > 0.5) { let e = abs(length((p - vec2f(0, 0.1)) / vec2f(asp * 0.95, 1.05)) - 1.0); c *= 0.75 + 0.25 * smoothstep(0.0, 0.05, e); if (length((p - vec2f(0, 0.1)) / vec2f(asp * 0.95, 1.05)) > 1.0) { c = B.c0.rgb * 0.8 + 0.02 * fbm(p * 6.0, 3); } }
      if (B.m.y < 0.25) { c = mix(c, masonry(p, B.c1.rgb) * glowAt(p) * 0.6, 0.5); }
    }
    case 1: { // curtain, column, glimpse of landscape
      let dk = vec3f(0.012, 0.009, 0.006); let md = mix(vec3f(0.16, 0.12, 0.08), B.c1.rgb * 0.25, 0.4);
      c = groundC(p, dk, md) * 1.6;
      let open = step(0.0, p.x * side - 0.3 + 0.25 - R(1.0) * 0.1);
      if (B.m.y > 0.3) { var l = land; c = mix(c, l * 0.8, open); c = mix(c, md * 0.6 * (0.6 + 0.6 * fbm(p * 5.0, 3)), fill(p.y + 0.45) * open); c += vec3f(0.08, 0.07, 0.06) * fill(abs(p.y + 0.45) - 0.02) * open; }
      c = over(c, column(p, side * 0.3, 0.12, vec3f(0.36, 0.31, 0.25)) * vec4f(vec3f(glowAt(p) * 0.7 + 0.25), 1));
      c = over(c, drapery(p, B.c3.rgb, -ls));
    }
    case 2: { c = land; }
    case 3: { // library
      c = books(p) * glowAt(p) * 0.9;
      if (B.m.y > 0.5) { c = over(c, drapery(p, B.c3.rgb * 0.8, ls)); }
      else { let g = orb(p, vec2f(side * asp * 0.62, -0.45), 0.26, vec3f(0.42, 0.33, 0.2) * (0.6 + 0.6 * smoothstep(0.45, 0.55, fbm(p * 7.0 + sd, 4)))); c = over(c, g); c = mix(c, vec3f(0.5, 0.35, 0.12), fill(abs(length(p - vec2f(side * asp * 0.62, -0.45)) - 0.29) - 0.008)); }
    }
    case 4: { // wall with arched window
      let md = mix(vec3f(0.2, 0.16, 0.11), B.c2.rgb, 0.3);
      c = masonry(p, md) * glowAt(p) * 0.8;
      if (B.m.y > 0.5) { c = mix(c, groundC(p, md * 0.08, md) * 1.3, 0.75); }
      let wc = vec2f(side * asp * 0.5, 0.0); let q = p - wc;
      let d = max(archD(q, 0.26, 0.25, 0.8), -(q.y + 0.4));
      c = mix(c, md * 1.2 * glowAt(p) + 0.02, fill(d - 0.06));
      var v = land;
      let lead = abs(fract(rot(0.785) * q * 9.0) - 0.5);
      v *= 0.55 + 0.45 * smoothstep(0.0, 0.06, min(lead.x, lead.y));
      v *= smoothstep(0.012, 0.02, abs(q.x));
      c = mix(c, v * 1.1, fill(d));
    }
    case 5: { // sea
      c = sky(p, hz);
      if (p.y < hz) {
        let t = sat((hz - p.y) / (1.0 + hz));
        let w = fbm(vec2f(p.x * (3.0 / (t + 0.15)), p.y * (30.0 / (t + 0.2))) + sd, 4);
        c = mix(mix(B.c1.rgb, B.c0.rgb, 0.5) * 0.8, B.c2.rgb * 0.5, pow(t, 0.6)) * (0.6 + 0.8 * w);
        c += B.c1.rgb * smoothstep(0.62, 0.75, w) * 0.35 * (1.0 - t * 0.5);
        c += B.c1.rgb * g2(p, vec2f(B.m.z, hz - 0.2), vec2f(0.15, 0.4)) * w * 0.8;
      }
      // headland
      let hl = hz - 0.05 + 0.4 * smoothstep(0.0, 1.0, p.x * side / asp) * (0.5 + 1.0 * ridge(p.x, 2.5, sd));
      c = mix(c, mix(B.c2.rgb, B.c1.rgb, 0.35) * (0.5 + 0.5 * fbm(p * vec2f(10.0, 4.0), 4)), fill(max(p.y - hl, hz - 0.04 - p.y)));
      // ship
      let q = (p - vec2f(-side * asp * 0.5, hz - 0.06)) / 0.22;
      var s = max(abs(q.x) - 0.6 - q.y * 0.8, abs(q.y) - 0.12);
      for (var i = -1; i <= 1; i++) { let x = f32(i) * 0.33; let h = 1.0 - abs(f32(i)) * 0.25; s = min(s, box(q, vec2f(x, h * 0.5), vec2f(0.015, h * 0.5)));
        for (var j = 0; j < 2; j++) { let y = 0.38 + f32(j) * 0.33; let sq = q - vec2f(x, y * h + 0.05); s = min(s, box(sq, vec2f(0.02 * sin(sq.y * 9.0), 0), vec2f(0.14, 0.12))); } }
      c = mix(c, mix(B.c2.rgb * 0.3, B.c1.rgb * 0.9, step(0.2, q.y) * (0.5 + 0.4 * sin(q.x * 20.0))), fill(s * 0.22));
    }
    case 6: { // forest
      let g = g2(p, vec2f(B.m.z, 0.0), vec2f(0.5, 0.6));
      c = mix(B.c0.rgb, B.c1.rgb, g) ;
      for (var i = 0; i < 4; i++) {
        let fi = f32(i); let x = p.x * (5.0 - fi) + fi * 3.1 + sd;
        let id = floor(x); let u = fract(x) - 0.5 + (h11(id + fi) - 0.5) * 0.5 + sin(p.y * 2.0 + id) * 0.05;
        let tw = 0.06 + 0.1 * h11(id * 3.0 + fi);
        let depth = fi / 3.0;
        let tc = mix(mix(B.c1.rgb, B.c2.rgb, 0.5) * 0.7, B.c0.rgb * 0.6, depth) * (0.6 + 0.8 * sat(0.5 + u / tw * ls * 0.5)) * (0.7 + 0.6 * vn2(vec2f(x * 30.0, p.y * 8.0)));
        let clearings = smoothstep(0.15, 0.5, abs(p.x - B.m.z) + (1.0 - depth));
        if (h11(id * 7.7 + fi * 3.0) > 0.35 + (1.0 - depth) * 0.2) { c = mix(c, tc, smoothstep(tw, tw * 0.7, abs(u + (vn2(vec2f(id, p.y * 6.0)) - 0.5) * 0.04)) * clearings); }
        let fol = fbm(p * (2.5 + fi) + fi * 7.0 + sd, 5) + (vn2(p * 30.0 + fi) - 0.5) * 0.12;
        let fm = smoothstep(0.5, 0.56, fol + (p.y - 0.2) * 0.35 - g * 0.25 + depth * -0.05);
        c = mix(c, mix(B.c2.rgb, B.c1.rgb, 0.3 * (1.0 - depth)) * (1.0 - depth * 0.7) * (0.4 + 1.2 * sat((fol - 0.5) * 4.0) * (0.5 + g)), fm);
      }
      let fl = -0.45 + 0.1 * ridge(p.x, 2.0, sd);
      c = mix(c, B.c2.rgb * (0.25 + 0.6 * fbm(p * vec2f(4.0, 10.0), 4)) * (0.4 + g), smoothstep(0.02, -0.05, p.y - fl));
    }
    case 7: { // night
      let t = sat((p.y - hz) / 1.4);
      c = mix(B.c1.rgb, B.c0.rgb, pow(t, 0.6)) * (0.8 + 0.4 * fbm(p * 2.0 + sd, 4));
      let sc = p * 40.0; let si = floor(sc); let sr = h22(si + sd);
      let st = smoothstep(0.12, 0.0, length(fract(sc) - 0.5 - (sr - 0.5) * 0.6)) * step(0.8, h12(si + 3.0));
      c += vec3f(0.9, 0.85, 0.7) * st * (0.3 + sr.x);
      let mc = vec2f(side * asp * 0.5, 0.55);
      let md = length(p - mc);
      c += B.c1.rgb * 1.5 * exp(-md * 5.0) + vec3f(0.05, 0.05, 0.04) * exp(-md * 2.0);
      var moon = fill(md - 0.11);
      if (B.m.y > 0.5) { moon *= 1.0 - fill(length(p - mc - vec2f(0.05, 0.03)) - 0.1); }
      c = mix(c, vec3f(0.85, 0.8, 0.62) * (0.85 + 0.15 * fbm(p * 20.0, 3)), moon);
      let cl = smoothstep(0.55, 0.75, fbm(vec2f(p.x * 1.5, p.y * 5.0) + sd, 5));
      c = mix(c, B.c1.rgb * (0.6 + exp(-md * 3.0) * 2.0), cl * 0.6);
      let m1 = hz + 0.25 * ridge(p.x, 1.5, sd);
      c = mix(c, B.c0.rgb * 0.8 + B.c1.rgb * 0.15, fill(p.y - m1));
      let cx = -side * asp * 0.45; let cd = castle(p, vec2f(cx, hz + 0.02), 0.2);
      var cc = B.c0.rgb * 0.5;
      let wq = p * vec2f(40.0, 25.0); cc += vec3f(1.0, 0.6, 0.2) * step(0.86, h12(floor(wq) + sd)) * step(0.4, fract(wq.x)) * step(0.4, fract(wq.y));
      c = mix(c, cc, fill(cd));
      c = mix(c, B.c0.rgb * 0.4 * (0.6 + 0.8 * fbm(p * 6.0, 4)), fill(p.y - hz - 0.05 * ridge(p.x, 2.0, sd + 2.0)));
    }
    case 8: { // alchemist's study: shelves of vessels, hanging chart
      c = ground(p) * 0.9;
      let ch = box(p, vec2f(side * asp * 0.5, 0.35), vec2f(0.24, 0.32));
      var paper = vec3f(0.16, 0.12, 0.075) * (0.7 + 0.4 * fbm(p * 8.0, 3));
      let q = p - vec2f(side * asp * 0.5, 0.38);
      let ink = min(min(abs(length(q) - 0.16), abs(length(q) - 0.10)), min(abs(q.x), abs(q.y)) + step(0.18, length(q)));
      paper *= 1.0 - 0.8 * fill(ink - 0.008);
      paper *= 1.0 - 0.4 * step(0.6, fract(q.y * 40.0)) * step(q.y, -0.2) * step(abs(q.x), 0.18) * step(0.4, vn2(q * 60.0));
      c = mix(c, paper * glowAt(p), fill(ch));
      for (var s = 0; s < 2; s++) {
        let y = -0.55 + f32(s) * 0.62 - select(0.0, 0.0, s == 0);
        if (s == 1 && p.x * side > 0.0) { continue; }
        let yy = y + select(0.0, 0.5, s == 1);
        c = mix(c, vec3f(0.15, 0.08, 0.04) * (0.5 + glowAt(p)), fill(abs(p.y - yy) - 0.025));
        let cw = 0.2; let id = floor(p.x / cw); let r = h12(vec2f(id, f32(s)) + sd);
        if (r > 0.25) { let col = mix(mix(B.c2.rgb, B.c3.rgb, h12(vec2f(id, 7.0 + f32(s)))), vec3f(0.2, 0.15, 0.1), 0.5) * 1.3; c = over(c, bottle(p, vec2f((id + 0.5) * cw, yy + 0.02), 0.13 + r * 0.1, col, r) * vec4f(vec3f(0.4 + glowAt(p)), 1)); }
      }
    }
    case 9: { // vaulted hall receding
      let vp = vec2f(B.m.z * 0.5, -0.1);
      c = B.c1.rgb * 0.5 * g2(p, vp, vec2f(0.5, 0.6)) + B.c0.rgb * 0.5;
      for (var i = 5; i >= 0; i--) {
        let k = 1.0 / (1.0 + f32(i) * 0.55); let q = (p - vp) / k;
        let d = archD(q, 0.62, 0.25, 0.7);
        let d2 = archD(vec2f(abs(q.x) - 1.25, q.y), 0.42, 0.15, 0.7);
        let wall = -min(d, d2);
        let fog = f32(i) / 6.0;
        var wc = masonry(q * 0.8, mix(B.c1.rgb, vec3f(0.35, 0.3, 0.25), 0.5)) * (0.25 + 0.6 * sat(0.5 - q.x * ls * 0.5)) ;
        wc *= 0.6 + 0.8 * smoothstep(0.08, 0.0, abs(wall + 0.04)) ;
        wc = mix(wc, B.c1.rgb * 0.6, fog * 0.7);
        if (q.y > -0.75) { c = mix(c, wc, fill(wall * k)); }
      }
      let fy = vp.y - 0.75;
      let t = (vp.y - p.y);
      if (t > 0.12) { let z = 0.75 / t; let x = (p.x - vp.x) * z; if (z < 4.5 ) { let ch = abs(fract((floor(x * 3.0) + floor(z * 3.0)) * 0.5) * 2.0); c = mix(c, mix(B.c0.rgb, B.c1.rgb, 0.25 + 0.3 * ch) * (1.2 - z * 0.2), select(0.0, 1.0, abs(x) < 0.62 || p.y < fy)); } }
    }
    case 10: { // larder with fruit
      c = ground(p);
      let ty = -0.5;
      c = mix(c, vec3f(0.2, 0.12, 0.06) * (0.5 + 0.8 * fbm(vec2f(p.x * 2.0, p.y * 30.0), 3)) * glowAt(p) * 1.5, fill(p.y - ty));
      c = over(c, bottle(p, vec2f(side * asp * 0.62, ty + 0.02), 0.5, B.c3.rgb * 1.5 + 0.05, 0.8));
      c = over(c, bottle(p, vec2f(side * asp * 0.25, ty + 0.05), 0.36, vec3f(0.3, 0.3, 0.28), 0.2));
      for (var i = 0; i < 9; i++) {
        let fi = f32(i); let row = floor(fi / 4.0);
        let x = -side * asp * (0.15 + (fi - row * 4.0) * 0.2 + row * 0.1); let y = ty + 0.1 + row * 0.13;
        let k = h11(fi + sd); let col = select(select(vec3f(0.36, 0.07, 0.04), vec3f(0.45, 0.3, 0.07), k > 0.4), vec3f(0.2, 0.22, 0.06), k > 0.75);
        c = over(c, orb(p, vec2f(x, y), 0.085 + 0.02 * k, col * (0.8 + 0.3 * vn2(p * 30.0))));
      }
      // hanging game / garlic
      c = mix(c, vec3f(0.15, 0.08, 0.04) * glowAt(p) * 1.5, fill(abs(p.y - 0.45) - 0.02));
      for (var i = 0; i < 4; i++) { let fi = f32(i); let x = (fi - 1.5) * asp * 0.5; c = over(c, orb(p, vec2f(x, 0.6), 0.13, vec3f(0.3, 0.3, 0.3) * (0.6 + 0.4 * smoothstep(0.08, 0.1, length(p - vec2f(x, 0.6))))) * vec4f(0.6, 0.6, 0.6, 1)); }
    }
    default: { // ruins arch opening on landscape
      let l = land;
      let q = p - vec2f(B.m.z * 0.3, 0.0);
      let d = archD(q, asp * 0.72, 0.2, 0.6) + (fbm(p * 6.0 + sd, 3) - 0.5) * 0.03;
      var w = masonry(p, mix(B.c1.rgb, vec3f(0.3, 0.27, 0.22), 0.6)) * (0.15 + 0.5 * g2(p, vec2f(ls * asp, 0.3), vec2f(0.7, 1.0)));
      w = mix(w, B.c2.rgb * 0.5 * (0.5 + vn2(p * 25.0)), smoothstep(0.55, 0.65, fbm(p * 3.0 + sd, 5)) );
      c = mix(w, l, fill(d));
    }
  }
  return c;
}

@fragment fn fs(i: VOut) -> Out {
  B = bgs[i.id]; sd = B.a.y; asp = B.a.z; ls = B.a.w;
  let p = vec2f((i.uv.x * 2.0 - 1.0) * asp, 1.0 - i.uv.y * 2.0);
  var c = scene(p) * B.c0.w;
  let v = length(vec2f(p.x / asp, p.y) * vec2f(0.85, 0.8));
  c *= mix(1.0, 0.35, smoothstep(0.45, 1.25, v));
  c = c / (1.0 + c * 0.6);
  c = pow(max(c, vec3f(0)), vec3f(1.0 / 2.2));
  var o: Out; o.c = vec4f(c, 1); o.a = vec4f(0.15, 0, 0, 1); return o;
}
`;

const L = (h, k = 1) => toLinear(h).map((v) => v * k);
const PAL = {
  ground: [['#1c140e', '#6a5236'], ['#141410', '#56543e'], ['#1a1210', '#5e3e2c'], ['#10141a', '#46505a'], ['#16180f', '#5a5a38'], ['#1e1612', '#7a6448'], ['#121010', '#4a4038']],
  sky: [['#4a5a66', '#c8b48a', '#4a4a2a'], ['#56646a', '#d0b080', '#5a4a28'], ['#3e4c5e', '#b8a888', '#3a4430'], ['#6a6458', '#d8a868', '#5a4024'], ['#485058', '#a8a898', '#3c4034'], ['#5a6a78', '#d8c8a0', '#50583a'], ['#3a3a48', '#c88a58', '#3a2c22']],
  night: [['#0c1220', '#3a4658'], ['#101820', '#4a5a5a'], ['#14121e', '#4a4058']],
};
const DRAPE = ['#5a1c16', '#62291c', '#2c3628', '#54401e', '#2a3244', '#44202a', '#5e4a2c'];
const MISC = ['#5a2a1a', '#2a4a3a', '#3a3a5a', '#6a4a1a', '#4a1e1e', '#1e3a4a'];

export function makeBackdrop(slot, sitter, aspect) {
  const R = rng('bg:' + slot.id);
  const th = slot.theme, role = sitter.role;
  let pool = [0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 5, 6, 7, 8, 9, 11];
  if (th === 'kitchen') pool = [10];
  else if (th === 'heads') pool = [3, 3, 1, 0, 8, 9];
  else if (th === 'founders') pool = [1, 9, 11, 2, 0];
  else if (th === 'knights' || sitter.look.garb === 3) pool = [2, 11, 9, 5, 1];
  else if (th === 'grim') pool = [0, 7, 9, 6];
  else if (/Astronomer|Seer/.test(role)) pool = [7, 7, 8];
  else if (/Alchemist|Potion|Apothecary|Inventor/.test(role)) pool = [8, 8, 3];
  else if (/Herbolog|Magizool|Falconer|Beekeeper|Dragon/.test(role)) pool = [6, 2, 6];
  else if (/Librarian|Chronicler|Arithmancer|Poet|Runesmith/.test(role)) pool = [3, 3, 4];
  else if (/Cartographer|Explorer/.test(role)) pool = [5, 2];
  if (aspect > 1.2 && th === 'general') pool = [2, 5, 6, 11, 1, 9];
  const kind = R.pick(pool);
  const g = R.pick(PAL.ground), s = R.pick(PAL.sky), n = R.pick(PAL.night);
  let c0 = L(g[0]), c1 = L(g[1]), c2 = L(s[2]), c3 = L(R.pick(DRAPE), 1.3), gain = 1.0;
  if ([1, 2, 4, 5, 11].includes(kind)) { c0 = L(s[0]); c1 = L(s[1]); gain = kind === 2 || kind === 5 ? 0.62 : 0.7; }
  if (kind === 5) c2 = L('#2a3a38');
  if (kind === 6) { c0 = L('#141a10'); c1 = L(R.pick(['#a8a070', '#c0a060', '#80907a'])); c2 = L(R.pick(['#3e4a22', '#5a4a1e', '#2e4028'])); gain = 0.9; }
  if (kind === 7) { c0 = L(n[0]); c1 = L(n[1]); gain = 1.5; }
  if (kind === 3 || kind === 8) { c2 = L(R.pick(MISC), 1.5); c3 = L(R.pick(MISC), 1.5); gain = 1.2; }
  if (kind === 0 || kind === 9 || kind === 10) gain = 1.25;
  const ls = sitter.look.light;
  const j = (c) => c.map((v) => v * R.range(0.85, 1.15));
  let variant = R();
  return { kind: BG_KINDS[kind], data: [kind, R.range(1, 60), aspect, ls, ...j(c0), gain, ...j(c1), 0, ...j(c2), 0, ...j(c3), 0, R.range(-0.25, 0.1), variant, -ls * R.range(0.0, 0.35) + (kind >= 2 && kind !== 3 && kind !== 4 && kind < 8 ? R.range(-0.3, 0.3) : 0), R.range(0.1, 0.45)] };
}
