// Repaints a rendered source image with procedural oil brush strokes.
import { PAINT_COMMON } from './common.js';

export const BRUSH_WGSL = PAINT_COMMON + /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var aux: texture_2d<f32>;
@group(0) @binding(2) var smp: sampler;
struct B { grid: vec4f, prm: vec4f }; // grid: cols, rows, cell w, cell h ; prm: scale, seed, strength, opaque
@group(0) @binding(3) var<uniform> b: B;

var<private> org: vec2f;
var<private> dim: vec2f;
fn S(p: vec2f) -> vec4f { return textureSampleLevel(src, smp, (org + clamp(p, vec2f(0.5), b.grid.zw - 0.5)) / dim, 0.0); }
fn A(p: vec2f) -> vec4f { return textureSampleLevel(aux, smp, (org + clamp(p, vec2f(0.5), b.grid.zw - 0.5)) / dim, 0.0); }
fn L(p: vec2f) -> f32 { let c = S(p); return lum(c.rgb) + c.a * 0.3; }

fn flow(p: vec2f, r: f32, sd: f32) -> vec3f {
  let gx = L(p + vec2f(r, 0)) - L(p - vec2f(r, 0)) + 0.5 * (L(p + vec2f(r, r)) - L(p - vec2f(r, -r)));
  let gy = L(p + vec2f(0, r)) - L(p - vec2f(0, r)) + 0.5 * (L(p + vec2f(-r, r)) - L(p + vec2f(r, -r)));
  let g = length(vec2f(gx, gy));
  let a0 = (vn2(p / (60.0 * b.prm.x) + sd) - 0.5) * 5.0 + 0.8;
  let base = vec2f(cos(a0), sin(a0));
  var t = vec2f(-gy, gx) / max(g, 1e-4);
  if (dot(t, base) < 0.0) { t = -t; }
  return vec3f(normalize(mix(base, t, sat(g * 12.0)) + 1e-4), g);
}

// one layer of strokes. returns premultiplied colour and coverage in .a of second
struct St { c: vec4f, w: f32, h: f32 };
fn layer(p: vec2f, size: f32, sd: f32, thresh: f32) -> St {
  let cell = floor(p / size);
  var best = -1.0; var o: St; o.c = vec4f(0); o.w = 0.0; o.h = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let id = cell + vec2f(f32(i), f32(j));
    let r = h22(id + sd);
    let prio = h12(id * 1.7 + sd + 3.1);
    if (prio < best) { continue; }
    let c = (id + r) * size;
    let d = p - c;
    if (dot(d, d) > size * size * 1.6) { continue; }
    let col = S(c);
    if (col.a < 0.02) { continue; }
    let fl = flow(c, size * 0.5, sd);
    if (thresh > 0.0 && fl.z < thresh * (0.5 + r.x)) { continue; }
    let t = fl.xy; let n = vec2f(-t.y, t.x);
    let len = size * (0.75 + 0.5 * r.y) * mix(1.0, 0.7, sat(fl.z * 4.0));
    let wid = size * (0.42 + 0.2 * r.x);
    let u = dot(d, t) / len; let v = dot(d, n) / wid;
    let bristle = vn2(vec2f(v * 5.0 + prio * 50.0, u * 0.8));
    let e = pow(abs(u), 3.0) * (0.7 + 0.6 * bristle) + v * v * v * v;
    if (e > 1.0) { continue; }
    // don't drag colour across strong edges
    best = prio;
    let jit = (h22(id + 9.0 + sd) - 0.5);
    var cc = col.rgb * (1.0 + jit.x * 0.14 + (bristle - 0.5) * 0.16);
    cc += vec3f(jit.y, 0.0, -jit.y) * 0.025 * col.a;
    o.c = vec4f(cc, col.a);
    o.w = smoothstep(1.0, 0.6, e);
    o.h = bristle * 0.6 + (1.0 - e) * 0.4 + smoothstep(0.3, 1.0, u) * 0.3;
  } }
  return o;
}

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  dim = vec2f(textureDimensions(src));
  let px = i.pos.xy;
  let cellId = floor(px / b.grid.zw);
  org = cellId * b.grid.zw;
  let p = px - org;
  let sd = b.prm.y + cellId.x * 7.3 + cellId.y * 13.1;
  let k = max(b.prm.x, 0.45);
  let base = S(p);
  let det = A(p).x;
  // soften the synthetic source slightly along the flow
  let fl = flow(p, 2.0 * k, sd);
  var sm = base; var wsum = 1.0;
  for (var j = 1; j <= 3; j++) { let o = fl.xy * f32(j) * 1.5 * k * (1.0 - det * 0.6); sm += S(p + o) + S(p - o); wsum += 2.0; }
  sm /= wsum;
  var c = mix(base, sm, 0.7);
  let l0 = layer(p, 11.0 * k, sd, 0.0);
  let l1 = layer(p, 6.0 * k, sd + 17.0, 0.0);
  let l2 = layer(p, 3.0 * k, sd + 31.0, 0.02);
  let str = b.prm.z;
  var h = 0.5;
  let tol = mix(0.30, 0.10, det);
  let w0 = l0.w * (1.0 - smoothstep(tol * 0.4, tol * 1.4, length(l0.c - base))) * str * (1.0 - det * 0.7);
  c = mix(c, l0.c, w0); h = mix(h, l0.h, w0);
  let w1 = l1.w * (1.0 - smoothstep(tol * 0.5, tol * 1.6, length(l1.c - base))) * str * (1.0 - det * 0.4);
  c = mix(c, l1.c, w1); h = mix(h, l1.h, w1);
  let w2 = l2.w * (1.0 - smoothstep(tol, tol * 3.0, length(l2.c - base))) * str * 0.75;
  c = mix(c, l2.c, w2); h = mix(h, l2.h, w2);
  let imp = (h - 0.5) * 0.16 * smoothstep(0.1, 0.7, lum(c.rgb));
  var rgb = c.rgb * (1.0 + imp);
  let a = select(c.a, 1.0, b.prm.w > 0.5);
  let g = lum(rgb);
  rgb = mix(vec3f(g), rgb, 0.9);
  return vec4f(clamp(rgb, vec3f(0), vec3f(a)), a);
}
`;
