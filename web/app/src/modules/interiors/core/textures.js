// GPU-baked procedural texture arrays for interior surfaces.
// texA: rgb = colour (or modulation), a = roughness.  texB: rg = normal xy, b = height, a = cavity AO.
import { NOISE_WGSL } from '../../../engine/shaders/common.js';

import { TEX_COUNT } from './texdefs.js';
export * from './texdefs.js';

const BAKE = NOISE_WGSL + /* wgsl */`
const PI = 3.14159265; const TAU = 6.2831853;
@group(0) @binding(0) var<uniform> U: vec4f; // layer, res

fn wr(i: vec2f, p: vec2f) -> vec2f { return i - p * floor(i / p); }
fn hh(i: vec2f, s: f32) -> f32 { let q = vec2u(vec2i(i) + vec2i(4096)); return uhashf(q.x * 1973u + q.y * 9277u + u32(s * 131.0) * 26699u); }
fn h2(i: vec2f, s: f32) -> vec2f { return vec2f(hh(i, s), hh(i + vec2f(71, 113), s + 3.0)); }
// tileable value noise, p in cells, per = period in cells
fn vn(p: vec2f, per: vec2f, s: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(wr(i, per), s), hh(wr(i + vec2f(1, 0), per), s), u.x), mix(hh(wr(i + vec2f(0, 1), per), s), hh(wr(i + vec2f(1, 1), per), s), u.x), u.y);
}
fn gr(i: vec2f, per: vec2f, s: f32, d: vec2f) -> f32 { let a = hh(wr(i, per), s) * TAU; return dot(vec2f(cos(a), sin(a)), d); }
fn gn(p: vec2f, per: vec2f, s: f32) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(gr(i, per, s, f), gr(i + vec2f(1, 0), per, s, f - vec2f(1, 0)), u.x), mix(gr(i + vec2f(0, 1), per, s, f - vec2f(0, 1)), gr(i + vec2f(1, 1), per, s, f - vec2f(1, 1)), u.x), u.y) * 1.4;
}
// fbm over uv 0..1, base period f, returns ~0..1
fn fb(uv: vec2f, f: vec2f, oct: i32, s: f32) -> f32 {
  var a = 0.5; var t = 0.0; var n = 0.0; var fr = f;
  for (var i = 0; i < oct; i++) { t += a * gn(uv * fr, fr, s + f32(i) * 7.0); n += a; a *= 0.5; fr *= 2.0; }
  return saturate(t / n * 0.9 + 0.5);
}
fn fb1(uv: vec2f, f: f32, oct: i32, s: f32) -> f32 { return fb(uv, vec2f(f), oct, s); }
fn rg(uv: vec2f, f: f32, oct: i32, s: f32) -> f32 {
  var a = 0.5; var t = 0.0; var n = 0.0; var fr = vec2f(f);
  for (var i = 0; i < oct; i++) { let v = 1.0 - abs(gn(uv * fr, fr, s + f32(i) * 5.0)); t += a * v * v; n += a; a *= 0.5; fr *= 2.0; }
  return t / n;
}
// tileable voronoi: x=d1, y=edge, z=id
fn vo(p: vec2f, per: vec2f, s: f32, jit: f32) -> vec4f {
  let i = floor(p); let f = fract(p);
  var d1 = 9.0; var d2 = 9.0; var id = vec2f(0); var r1 = vec2f(0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y)); let c = wr(i + g, per); let o = 0.5 + (h2(c, s) - 0.5) * jit; let r = g + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = c; r1 = r; } else if (d < d2) { d2 = d; }
  } }
  var e = 9.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let g = vec2f(f32(x), f32(y)); let c = wr(i + g, per); let o = 0.5 + (h2(c, s) - 0.5) * jit; let r = g + o - f; let dd = r - r1;
    if (dot(dd, dd) > 1e-5) { e = min(e, dot(0.5 * (r1 + r), normalize(dd))); }
  } }
  return vec4f(sqrt(d1), e, hh(id, s + 11.0), hh(id, s + 17.0));
}

struct T { c: vec3f, r: f32, h: f32, ao: f32 };
fn mk(c: vec3f, r: f32, h: f32, ao: f32) -> T { return T(c, r, h, ao); }

// Coursed masonry with irregular course heights and block lengths. Returns (edgeDist in uv, id, local.xy) ; out size via globals
var<private> gLoc: vec2f; var<private> gDim: vec2f; var<private> gId: f32; var<private> gId2: f32;
fn courses(uv: vec2f, rows: i32, cols: f32, irr: f32, s: f32) -> f32 {
  // irregular row boundaries
  var tot = 0.0; var hs: array<f32, 32>;
  for (var i = 0; i < rows; i++) { hs[i] = 1.0 + (hh(vec2f(f32(i), 3.0), s) - 0.5) * irr; tot += hs[i]; }
  let y = fract(uv.y) * tot; var acc = 0.0; var row = 0; var rh = 1.0; var ly = 0.0;
  for (var i = 0; i < rows; i++) { if (y >= acc) { row = i; rh = hs[i]; ly = y - acc; } acc += hs[i]; }
  let fr = f32(row);
  let n = max(1, i32(round(cols * (1.0 + (hh(vec2f(fr, 9.0), s) - 0.5) * irr * 0.8))));
  var w: array<f32, 32>; var wt = 0.0;
  for (var i = 0; i < n; i++) { w[i] = 1.0 + (hh(vec2f(f32(i), fr), s + 1.0) - 0.5) * irr * 1.6; wt += w[i]; }
  let x = fract(uv.x + hh(vec2f(fr, 5.0), s) + fr * 0.5 / cols) * wt;
  acc = 0.0; var col = 0; var cw = 1.0; var lx = 0.0;
  for (var i = 0; i < n; i++) { if (x >= acc) { col = i; cw = w[i]; lx = x - acc; } acc += w[i]; }
  gDim = vec2f(cw / wt, rh / tot); gLoc = vec2f(lx / wt, ly / tot);
  gId = hh(vec2f(f32(col), fr), s + 21.0); gId2 = hh(vec2f(f32(col), fr), s + 37.0);
  let e = min(gLoc, gDim - gLoc);
  return min(e.x, e.y);
}

fn stoneFace(uv: vec2f, id: f32) -> f32 {
  let o = uv + vec2f(id * 3.7, id * 1.3);
  return fb1(o, 16.0, 5, 3.0) * 0.6 + fb1(o, 64.0, 3, 4.0) * 0.4;
}

fn tAshlar(uv: vec2f, rows: i32, cols: f32, irr: f32, joint: f32, rough: f32, s: f32) -> T {
  let warp = (vec2f(fb1(uv, 8.0, 3, s + 50.0), fb1(uv, 8.0, 3, s + 60.0)) - 0.5) * 0.006 * (0.5 + irr);
  let e0 = courses(uv + warp, rows, cols, irr, s);
  let chipN = fb1(uv, 24.0, 4, s + 5.0);
  let e = e0 - (chipN - 0.45) * joint * 2.2 * (0.6 + irr);
  let bev = smoothstep(0.0, joint * (3.0 + 4.0 * gId2), e);
  let mortar = 1.0 - smoothstep(joint * 0.3, joint * 1.1, e);
  let face = stoneFace(uv, gId);
  let pits = smoothstep(0.62, 0.8, fb1(uv + gId, 48.0, 3, 8.0));
  let tool = 0.5 + 0.5 * sin((gLoc.x + gLoc.y * (gId2 - 0.5) * 2.0) * 900.0 + face * 20.0);
  let lc = gLoc / gDim - 0.5;
  let dome = 1.0 - dot(lc, lc) * 1.5;
  var h = bev * (0.55 + 0.25 * gId2 + dome * 0.2 * rough) + (face - 0.5) * 0.35 * rough - pits * 0.08 + tool * 0.015;
  h = mix(h, 0.1 + face * 0.15, mortar);
  // crack on some blocks
  let cr = rg(uv + gId * 5.0, 6.0, 4, 12.0);
  let crack = smoothstep(0.86, 0.93, cr) * step(0.72, fract(gId * 7.3)) * bev;
  h -= crack * 0.25;
  let stain = fb1(uv, 3.0, 4, s + 90.0);
  var val = (0.9 + 0.36 * (gId - 0.5) * 1.2) * (0.75 + 0.5 * face) * (0.85 + 0.3 * stain);
  val *= 1.0 - pits * 0.15 - crack * 0.5;
  val += (1.0 - bev) * (1.0 - mortar) * 0.12; // worn arrises
  var c = vec3f(val) * mix(vec3f(1.04, 1.0, 0.95), vec3f(0.95, 1.0, 1.05), fract(gId2 * 3.1));
  if (fract(gId * 13.1) > 0.93) { c *= vec3f(1.12, 1.04, 0.92); }
  c = mix(c, vec3f(0.62, 0.6, 0.56) * (0.8 + 0.4 * face), mortar);
  let ao = mix(1.0, 0.45, mortar) * mix(0.8, 1.0, bev) - crack * 0.3;
  return mk(c * 0.5, clamp(0.82 + (face - 0.5) * 0.3 + mortar * 0.1 - (gId - 0.5) * 0.1, 0.0, 1.0), h, ao);
}

fn tRubble(uv: vec2f) -> T {
  let warp = (vec2f(fb1(uv, 6.0, 3, 1.0), fb1(uv, 6.0, 3, 2.0)) - 0.5) * 0.03;
  let e0 = courses(uv + warp, 11, 6.0, 0.75, 4.0);
  let lc = (gLoc / gDim - 0.5) * 2.0;
  // rounded corners
  let q = abs(gLoc - gDim * 0.5) - (gDim * 0.5 - 0.018);
  let sd = -(length(max(q, vec2f(0))) + min(max(q.x, q.y), 0.0) - 0.018);
  let n = fb1(uv, 20.0, 4, 6.0);
  let e = sd - 0.004 - (n - 0.5) * 0.02;
  let bev = smoothstep(0.0, 0.03, e);
  let mortar = 1.0 - smoothstep(-0.001, 0.004, e);
  let face = stoneFace(uv, gId);
  let dome = sqrt(max(0.0, 1.0 - dot(lc * 0.9, lc * 0.9)));
  var h = bev * (0.4 + 0.35 * dome + 0.2 * gId2) + (face - 0.5) * 0.5 * bev + (rg(uv + gId, 12.0, 3, 3.0) - 0.5) * 0.2 * bev;
  h = mix(h, 0.08 + n * 0.15, mortar);
  let val = (0.7 + 0.55 * gId) * (0.7 + 0.6 * face);
  var c = vec3f(val) * mix(vec3f(1.08, 1.0, 0.9), vec3f(0.92, 0.98, 1.06), gId2);
  c = mix(c, vec3f(0.7, 0.67, 0.6) * (0.7 + 0.5 * n), mortar);
  return mk(c * 0.5, 0.88 + (face - 0.5) * 0.2, h, mix(1.0, 0.4, mortar) * mix(0.7, 1.0, bev));
}

// recursive-ish slab split for flagstones
fn slabs(uv: vec2f, n: f32, s: f32) -> f32 {
  let p = uv * n; var cell = floor(p); var f = fract(p); var dim = vec2f(1.0); var id = wr(cell, vec2f(n));
  var lo = vec2f(0); var hi = vec2f(1);
  for (var k = 0; k < 3; k++) {
    let r = h2(id, s + f32(k));
    let d = hi - lo;
    if (k > 0 && r.x < 0.25 + 0.2 * f32(k)) { break; }
    let cut = 0.35 + 0.3 * r.y;
    if (d.x > d.y || (d.x == d.y && hh(id, s + 9.0 + f32(k)) > 0.5)) {
      let m = lo.x + d.x * cut; if (f.x < m) { hi.x = m; id = id * 2.0 + vec2f(1, 0); } else { lo.x = m; id = id * 2.0 + vec2f(3, 1); }
    } else {
      let m = lo.y + d.y * cut; if (f.y < m) { hi.y = m; id = id * 2.0 + vec2f(0, 1); } else { lo.y = m; id = id * 2.0 + vec2f(1, 5); }
    }
    id = wr(id, vec2f(997.0));
  }
  gDim = (hi - lo) / n; gLoc = (f - lo) / n; gId = hh(id, s + 31.0); gId2 = hh(id, s + 41.0);
  let e = min(gLoc, gDim - gLoc); return min(e.x, e.y);
}
fn tFlags(uv: vec2f) -> T {
  let warp = (vec2f(fb1(uv, 10.0, 3, 21.0), fb1(uv, 10.0, 3, 22.0)) - 0.5) * 0.006;
  let e1 = courses(uv + warp, 7, 5.0, 0.7, 5.0);
  var e0 = e1;
  if (gId2 > 0.55 && gDim.y > 0.1) { // split some slabs lengthwise
    let cut = gDim.y * (0.4 + 0.2 * fract(gId * 9.0));
    if (gLoc.y < cut) { gDim.y = cut; gId = fract(gId * 7.77 + 0.3); } else { gLoc.y -= cut; gDim.y -= cut; gId2 = fract(gId2 * 5.3); }
    let ee = min(gLoc, gDim - gLoc); e0 = min(ee.x, ee.y);
  }
  let n = fb1(uv, 32.0, 3, 23.0);
  let e = e0 - (n - 0.4) * 0.006;
  let bev = smoothstep(0.0, 0.006 + 0.008 * gId2, e);
  let gap = 1.0 - smoothstep(0.0008, 0.003, e);
  let face = stoneFace(uv, gId);
  let lc = gLoc / gDim - 0.5;
  let tilt = dot(lc, h2(vec2f(gId * 100.0, 1.0), 3.0) - 0.5) * 0.15;
  let crack = smoothstep(0.88, 0.94, rg(uv + gId * 3.0, 5.0, 4, 31.0)) * step(0.6, gId2) * bev;
  let wear = fb1(uv, 4.0, 4, 77.0);
  var h = bev * (0.6 + 0.15 * gId + tilt) + (face - 0.5) * 0.25 - crack * 0.3;
  h = mix(h, 0.15, gap);
  let val = (0.75 + 0.45 * gId) * (0.78 + 0.44 * face) * (0.85 + 0.3 * wear) * (1.0 - crack * 0.5);
  var c = vec3f(val) * mix(vec3f(1.05, 1.0, 0.94), vec3f(0.95, 1.0, 1.05), fract(gId2 * 5.0));
  c = mix(c, vec3f(0.45, 0.43, 0.4), gap);
  let polish = smoothstep(0.4, 0.7, wear) * bev;
  return mk(c * 0.5, clamp(0.75 - polish * 0.35 + (face - 0.5) * 0.3 + (gId2 - 0.5) * 0.15 + gap * 0.3, 0.1, 1.0), h, mix(1.0, 0.35, gap) * mix(0.8, 1.0, bev));
}
fn tTrim(uv: vec2f) -> T {
  let a = fb1(uv, 4.0, 6, 41.0); let b = fb1(uv, 32.0, 4, 42.0);
  let pits = smoothstep(0.68, 0.85, fb1(uv, 40.0, 3, 43.0));
  let chisel = fb(uv, vec2f(96.0, 12.0), 2, 44.0);
  let vein = smoothstep(0.8, 0.95, rg(uv, 3.0, 4, 45.0));
  let h = 0.5 + (a - 0.5) * 0.4 + (b - 0.5) * 0.3 + (chisel - 0.5) * 0.12 - pits * 0.3 - vein * 0.1;
  let v = 0.8 + 0.4 * a + (b - 0.5) * 0.25 - pits * 0.2 - vein * 0.12;
  return mk(vec3f(v) * mix(vec3f(1.03, 1.0, 0.96), vec3f(0.97, 1.0, 1.03), b) * 0.5, 0.78 + (b - 0.5) * 0.3 + pits * 0.1, h, 1.0 - pits * 0.3);
}
fn tPlaster(uv: vec2f) -> T {
  let a = fb1(uv, 3.0, 6, 51.0); let b = fb1(uv, 24.0, 4, 52.0);
  let trowel = fb(uv + a * 0.2, vec2f(6.0, 10.0), 4, 53.0);
  let crack = smoothstep(0.9, 0.95, rg(uv + (a - 0.5) * 0.1, 3.0, 5, 54.0)) * smoothstep(0.45, 0.6, fb1(uv, 2.0, 2, 55.0));
  let stain = smoothstep(0.5, 0.8, fb1(uv, 4.0, 5, 56.0));
  let patchy = smoothstep(0.70, 0.74, fb1(uv, 5.0, 5, 57.0)) * 0.6;
  var v = 0.9 + 0.2 * a + (b - 0.5) * 0.1 - stain * 0.12 - crack * 0.3 - patchy * 0.1;
  let c = vec3f(v) * mix(vec3f(1.0), vec3f(1.04, 0.97, 0.86), stain);
  return mk(c * 0.5, 0.9 + (b - 0.5) * 0.15, 0.6 + (trowel - 0.5) * 0.35 + (b - 0.5) * 0.15 - crack * 0.4 - patchy * 0.15, 1.0 - crack * 0.5 - patchy * 0.1);
}
// wood grain running along v. returns (tone, height, pore)
fn grain(uv: vec2f, s: f32, k: f32) -> vec3f {
  let w = fb(uv, vec2f(3.0, 2.0), 4, s);
  let w2 = fb(uv, vec2f(12.0, 2.0), 3, s + 1.0);
  let x = uv.x * k + w * 3.0 + w2 * 1.2;
  let ring = fract(x); let late = smoothstep(0.55, 0.9, ring) * (1.0 - smoothstep(0.9, 1.0, ring));
  let fib = fb(uv, vec2f(160.0, 6.0), 3, s + 2.0);
  let pore = smoothstep(0.62, 0.8, vn(uv * vec2f(400.0, 40.0), vec2f(400.0, 40.0), s + 3.0));
  let ray = smoothstep(0.7, 0.85, vn(uv * vec2f(30.0, 200.0), vec2f(30.0, 200.0), s + 4.0)) * 0.5;
  let tone = 0.55 + 0.4 * (w - 0.5) - late * 0.18 + (fib - 0.5) * 0.35 - pore * 0.12 + ray * 0.06;
  return vec3f(tone, 0.5 + late * 0.15 + (fib - 0.5) * 0.3 - pore * 0.3, pore);
}
fn woodCol(t: f32) -> vec3f { return mix(vec3f(0.62, 0.52, 0.46), vec3f(1.3, 1.22, 1.12), saturate(t)); }
fn tWood(uv: vec2f) -> T {
  let g = grain(uv, 61.0, 14.0);
  let wear = fb1(uv, 3.0, 3, 66.0);
  return mk(woodCol(g.x) * (0.85 + 0.3 * wear) * 0.5, clamp(0.55 + (g.x - 0.5) * -0.3 + g.z * 0.2 + (wear - 0.5) * 0.3, 0.1, 1.0), g.y, 1.0 - g.z * 0.2);
}
fn tPlanks(uv: vec2f) -> T {
  let n = 12.0; let px = uv.x * n; let id = floor(px); let fx = fract(px);
  let off = hh(vec2f(id, 1.0), 71.0); let py = fract(uv.y + off) * 2.0; let sg = floor(py); let fy = fract(py);
  let r = hh(vec2f(id, sg), 72.0);
  let g = grain(vec2f(uv.x + r * 3.1, uv.y + r), 73.0, 40.0);
  let ex = min(fx, 1.0 - fx) / n; let ey = min(fy, 1.0 - fy) / 2.0;
  let e = min(ex, ey);
  let gap = 1.0 - smoothstep(0.0006, 0.0022, e); let bev = smoothstep(0.0, 0.006, e);
  let knot = vo(uv * vec2f(12.0, 6.0), vec2f(12.0, 6.0), 74.0, 0.6);
  let kn = smoothstep(0.12, 0.03, knot.x) * step(0.8, knot.z);
  let nail = smoothstep(0.004, 0.002, length(vec2f((abs(fx - 0.5) - 0.3) / n, ey - 0.012)));
  let wear = fb1(uv, 3.0, 4, 75.0);
  var c = woodCol(g.x) * (0.7 + 0.55 * r) * (0.85 + 0.3 * wear);
  c = mix(c, c * 0.4, kn); c = mix(c, vec3f(0.15), max(gap, nail * 0.8));
  let cup = (fx - 0.5) * (fx - 0.5) * 0.4;
  return mk(c * 0.5, clamp(0.62 - smoothstep(0.4, 0.7, wear) * 0.25 + g.z * 0.15 + (r - 0.5) * 0.15 + gap * 0.3, 0.1, 1.0), bev * (0.5 + g.y * 0.3 + cup + r * 0.1), mix(1.0, 0.3, gap));
}
fn tParquet(uv: vec2f) -> T {
  // herringbone
  let N = 24.0; let p = uv * N; let L = 4.0;
  // classic herringbone lattice
  let q = vec2f(p.x + p.y, p.y - p.x) ;
  let cell = floor(p); let f = fract(p);
  let k = (cell.x + cell.y); let m = k - 8.0 * floor(k / 8.0);
  var loc: vec2f; var id: vec2f; var horiz = m < 4.0;
  if (horiz) { loc = vec2f(m + f.x, f.y); id = vec2f(cell.x - m, cell.y); } else { loc = vec2f(m - 4.0 + f.y, f.x); id = vec2f(cell.x, cell.y - (m - 4.0)) + 100.0; }
  id = wr(id, vec2f(N)) + select(vec2f(0), vec2f(50), horiz);
  let r = hh(id, 81.0);
  let g = grain(vec2f(loc.y / N * 1.0 + r, loc.x / N * 0.5 + r * 2.0), 82.0, 60.0);
  let e = min(min(loc.x, L - loc.x), min(loc.y, 1.0 - loc.y));
  let gap = 1.0 - smoothstep(0.0, 0.05, e);
  let c = woodCol(g.x) * (0.72 + 0.5 * r) * (1.0 - gap * 0.6);
  return mk(c * 0.5, 0.4 + (r - 0.5) * 0.15 + g.z * 0.1 + gap * 0.3, smoothstep(0.0, 0.08, e) * 0.6 + g.y * 0.2, 1.0 - gap * 0.5);
}
fn sdBox(p: vec2f, b: vec2f) -> f32 { let d = abs(p) - b; return length(max(d, vec2f(0))) + min(max(d.x, d.y), 0.0); }
fn tPanel(uv: vec2f) -> T {
  // fielded oak panelling: 4 x 3 panels per tile
  let g = vec2f(4.0, 3.0); let p = uv * g; let id = floor(p); let f = fract(p) - 0.5;
  let asp = vec2f(0.6, 0.8); let q = f * asp;
  let d = sdBox(q, asp * 0.5 - 0.055);
  let frame = step(0.0, d);
  let stile = step(asp.x * 0.5 - 0.055, abs(q.x));
  let r = hh(id, 91.0);
  var guv = select(uv + r, uv.yx, frame > 0.5 && stile < 0.5);
  let gw = grain(guv, 92.0, 50.0);
  // moulding profile
  let t = -d;
  var h = 0.8;
  if (t > 0.0) { h = 0.8 - 0.5 * smoothstep(0.0, 0.03, t) + 0.08 * sin(saturate(t / 0.03) * PI) ; h += 0.35 * smoothstep(0.05, 0.11, t); }
  let groove = (1.0 - smoothstep(0.0, 0.06, abs(t - 0.04))) * step(0.0, t);
  let joint = 1.0 - smoothstep(0.0, 0.004, abs(abs(q.x) - (asp.x * 0.5 - 0.055)));
  let c = woodCol(gw.x) * (0.85 + 0.25 * r) * (1.0 - groove * 0.35) * (1.0 - joint * 0.3 * frame);
  return mk(c * 0.5, 0.5 + gw.z * 0.15 + groove * 0.2 - smoothstep(0.75, 0.9, h) * 0.1, h + gw.y * 0.06, 1.0 - groove * 0.5);
}
fn tMetal(uv: vec2f) -> T {
  let v = vo(uv * 24.0, vec2f(24.0), 101.0, 0.9);
  let a = fb1(uv, 4.0, 5, 102.0); let b = fb1(uv, 32.0, 3, 103.0);
  let scr = smoothstep(0.75, 0.9, fb(uv, vec2f(8.0, 200.0), 2, 104.0));
  let tarn = smoothstep(0.45, 0.75, a);
  let c = mix(vec3f(1.1), vec3f(0.6, 0.55, 0.5), tarn) * (0.9 + 0.2 * b);
  return mk(c * 0.5, clamp(0.35 + tarn * 0.35 + (b - 0.5) * 0.2 - scr * 0.1, 0.05, 1.0), 0.5 + v.x * 0.25 + (b - 0.5) * 0.2, 1.0 - tarn * 0.15);
}
fn tCloth(uv: vec2f) -> T {
  let n = 128.0; let p = uv * n; let i = floor(p); let f = fract(p);
  let chk = (i.x + i.y) - 2.0 * floor((i.x + i.y) / 2.0);
  let th = select(sin(f.x * PI), sin(f.y * PI), chk > 0.5);
  let slub = fb(uv, vec2f(64.0, 4.0), 2, 111.0) * 0.5 + fb(uv, vec2f(4.0, 64.0), 2, 112.0) * 0.5;
  let a = fb1(uv, 3.0, 4, 113.0);
  let v = 0.85 + 0.15 * th + (slub - 0.5) * 0.5 + (a - 0.5) * 0.25;
  return mk(vec3f(v) * 0.5, 0.9, th * 0.5 + slub * 0.5, 0.85 + 0.15 * th);
}
fn tLeather(uv: vec2f) -> T {
  let v = vo(uv * 48.0, vec2f(48.0), 121.0, 1.0);
  let cell = smoothstep(0.0, 0.25, v.y);
  let crease = smoothstep(0.75, 0.95, rg(uv, 4.0, 4, 122.0));
  let a = fb1(uv, 3.0, 4, 123.0);
  let wear = smoothstep(0.5, 0.75, a);
  let c = vec3f(0.8 + 0.2 * cell + wear * 0.45 - crease * 0.3) * mix(vec3f(1.0), vec3f(1.1, 1.05, 1.0), wear);
  return mk(c * 0.5, clamp(0.5 - wear * 0.15 + (1.0 - cell) * 0.2 + crease * 0.1, 0.1, 1.0), cell * 0.3 + a * 0.5 - crease * 0.4, 0.8 + 0.2 * cell - crease * 0.2);
}
fn tMarble(uv: vec2f) -> T {
  let w = vec2f(fb1(uv, 3.0, 5, 131.0), fb1(uv, 3.0, 5, 132.0));
  let t = fb1(uv + w * 0.6, 4.0, 6, 133.0);
  let v1 = pow(1.0 - abs(sin((uv.x + uv.y) * TAU * 2.0 + t * 14.0)), 10.0);
  let v2 = pow(1.0 - abs(sin((uv.x * 2.0 - uv.y) * TAU * 3.0 + t * 20.0)), 24.0) * 0.6;
  let cloud = fb1(uv + w, 6.0, 5, 134.0);
  // stored as vein amount in r (used as mix), cloud in g
  return mk(vec3f(saturate(v1 + v2), cloud, 0.5), 0.18 + v1 * 0.1 + (cloud - 0.5) * 0.1, 0.5 + (cloud - 0.5) * 0.05, 1.0);
}
fn tBrick(uv: vec2f) -> T {
  let e = courses(uv, 26, 8.0, 0.12, 141.0);
  let n = fb1(uv, 48.0, 3, 142.0); let face = stoneFace(uv, gId);
  let ee = e - (n - 0.5) * 0.004;
  let mortar = 1.0 - smoothstep(0.0015, 0.0035, ee); let bev = smoothstep(0.001, 0.007, ee);
  var c = vec3f(0.65 + 0.6 * gId) * (0.75 + 0.5 * face) * mix(vec3f(1.1, 0.95, 0.9), vec3f(0.8, 0.85, 0.95), gId2 * gId2);
  c = mix(c, vec3f(1.1, 1.6, 1.9) * (0.8 + 0.2 * n), mortar);
  return mk(c * 0.5, 0.88, bev * 0.7 + (face - 0.5) * 0.3, mix(1.0, 0.55, mortar));
}
fn bookPal(r: f32) -> vec3f {
  let k = i32(r * 10.0);
  switch k {
    case 0: { return vec3f(0.20, 0.035, 0.025); } case 1: { return vec3f(0.12, 0.06, 0.025); } case 2: { return vec3f(0.04, 0.08, 0.045); }
    case 3: { return vec3f(0.035, 0.05, 0.10); } case 4: { return vec3f(0.25, 0.15, 0.07); } case 5: { return vec3f(0.07, 0.045, 0.03); }
    case 6: { return vec3f(0.28, 0.07, 0.03); } case 7: { return vec3f(0.32, 0.26, 0.17); } case 8: { return vec3f(0.10, 0.10, 0.05); }
    default: { return vec3f(0.16, 0.09, 0.04); }
  }
}
// one shelf row of spines filling the full height; tile = 1.6 m wide, v spans one shelf (use v 0..0.25 per 0.4m)
fn tBooks(uv: vec2f) -> T {
  let rows = 4.0; let ry = floor(uv.y * rows); let fy = fract(uv.y * rows);
  // walk books
  var x = 0.0; let n = 34; var tot = 0.0;
  for (var i = 0; i < n; i++) { tot += 0.6 + hh(vec2f(f32(i), ry), 151.0) * 1.0; }
  let X = uv.x * tot; var acc = 0.0; var bi = 0.0; var bw = 1.0; var bx = 0.0;
  for (var i = 0; i < n; i++) { let w = 0.6 + hh(vec2f(f32(i), ry), 151.0); if (X >= acc) { bi = f32(i); bw = w; bx = X - acc; } acc += w; }
  let id = vec2f(bi, ry); let r = hh(id, 152.0); let r2 = hh(id, 153.0); let r3 = hh(id, 154.0);
  let ht = 0.62 + 0.33 * r2 * (0.6 + 0.4 * hh(vec2f(floor(bi / 5.0), ry), 155.0)) + 0.05 * (bw - 1.0);
  let u = bx / bw; let v = fy / min(ht, 0.97);
  let nz = fb1(uv, 32.0, 3, 156.0);
  if (v > 1.0 || r3 > 0.985) { return mk(vec3f(0.012, 0.008, 0.005), 0.9, 0.0, 0.15); }
  var c = bookPal(r) * (0.7 + 0.6 * r3) * (0.8 + 0.4 * nz);
  let bulge = sin(u * PI);
  var h = 0.5 + 0.3 * sqrt(bulge) + (r - 0.5) * 0.2;
  var rough = 0.55;
  let bands = 4.0 + floor(r3 * 3.0); let bv = fract(v * bands);
  let band = smoothstep(0.08, 0.0, abs(bv - 0.5) - 0.0) ;
  let raised = (1.0 - smoothstep(0.03, 0.07, abs(bv - 0.02))) * step(0.3, r);
  h += raised * 0.15;
  let gilt = vec3f(0.55, 0.38, 0.12);
  let gl = (1.0 - smoothstep(0.01, 0.025, abs(bv - 0.12))) * step(0.45, fract(r * 7.0));
  let seg = floor(v * bands);
  let label = step(abs(seg - (bands - 2.0)), 0.1) * step(0.2, bv) * step(bv, 0.85) * step(0.15, u) * step(u, 0.85);
  let txt = label * step(0.5, vn(vec2f(u * 8.0, bv * 14.0) + r * 50.0, vec2f(999.0), 157.0)) * step(0.35, bv) * step(bv, 0.7);
  if (r2 > 0.5) { c = mix(c, c * 0.35 + vec3f(0.02, 0.0, 0.0), label); }
  let g = max(gl, txt * 0.8) * step(0.1, u) * step(u, 0.9);
  c = mix(c, gilt, g * 0.85); rough = mix(rough, 0.3, g);
  c *= 1.0 + smoothstep(0.9, 1.0, v) * 0.3;
  let edge = smoothstep(0.0, 0.12, min(u, 1.0 - u));
  return mk(c * (0.5 + 0.5 * edge), rough + (nz - 0.5) * 0.2, h * edge, (0.35 + 0.65 * edge) * (0.6 + 0.4 * smoothstep(1.0, 0.7, fy)));
}
fn tRug(uv: vec2f) -> T {
  // full rug in 0..1 (designed for ~2:3, drawn in unit space)
  let p = uv; let asp = vec2f(1.0, 1.5); let q = (p - 0.5) * asp; let a = abs(q);
  let d = min(0.5 - a.x, 0.75 - a.y);
  let red = vec3f(0.26, 0.035, 0.025); let navy = vec3f(0.025, 0.035, 0.08); let ivory = vec3f(0.5, 0.42, 0.3); let gold = vec3f(0.42, 0.25, 0.07); let teal = vec3f(0.05, 0.13, 0.13);
  var c = red;
  let nz = fb1(uv, 16.0, 3, 161.0);
  // field lattice
  let g = (a * 14.0); let cell = fract(vec2f(g.x + g.y, g.x - g.y) * 0.5) - 0.5;
  let mot = length(cell); let ang = atan2(cell.y, cell.x);
  let flower = mot - (0.22 + 0.08 * cos(ang * 8.0));
  c = mix(c, navy, smoothstep(0.02, 0.0, flower) * 0.8);
  c = mix(c, gold, smoothstep(0.08, 0.05, mot));
  c = mix(c, ivory, (1.0 - smoothstep(0.0, 0.03, abs(max(abs(cell.x), abs(cell.y)) - 0.48))) * 0.35);
  // medallion
  let m = a / vec2f(0.26, 0.4); let md = (m.x + m.y) * 0.75 + length(m) * 0.35 + 0.06 * sin(atan2(m.y, m.x) * 12.0);
  c = mix(c, ivory, smoothstep(1.08, 1.05, md)); c = mix(c, navy, smoothstep(1.0, 0.97, md));
  c = mix(c, red, smoothstep(0.62, 0.6, md)); c = mix(c, gold, smoothstep(0.4, 0.38, md + 0.1 * sin(atan2(m.y, m.x) * 16.0)));
  c = mix(c, teal, smoothstep(0.2, 0.18, md));
  // corner spandrels
  let cq = (vec2f(0.36, 0.61) - a) / vec2f(0.2, 0.25); let cd = length(max(cq, vec2f(0))) ;
  c = mix(c, navy, smoothstep(1.0, 0.95, cd) * step(0.0, min(cq.x, cq.y)));
  // borders
  if (d < 0.14) {
    let along = select(q.y, q.x, (0.75 - a.y) < (0.5 - a.x));
    c = navy;
    if (d < 0.02 || d > 0.125) { c = red * 0.8; }
    else if (d < 0.035 || d > 0.11) { c = mix(ivory, gold, step(0.5, fract(along * 40.0))); }
    else {
      let b = vec2f(fract(along * 9.0) - 0.5, (d - 0.0725) / 0.075);
      let r = length(b * vec2f(1.0, 1.2));
      c = mix(c, red, smoothstep(0.36, 0.32, r + 0.06 * sin(atan2(b.y, b.x) * 6.0)));
      c = mix(c, ivory, smoothstep(0.14, 0.1, r));
      c = mix(c, teal, smoothstep(0.03, 0.0, abs(b.y - 0.3 * sin(along * 9.0 * TAU))) * step(0.36, r));
    }
  }
  let abrash = fb(uv, vec2f(1.0, 24.0), 2, 162.0);
  let wear = smoothstep(0.45, 0.8, fb1(uv, 3.0, 4, 163.0));
  let knot = vn(uv * 400.0, vec2f(400.0), 164.0);
  c *= (0.8 + 0.4 * abrash) * (0.8 + 0.4 * knot);
  c = mix(c, vec3f(dot(c, vec3f(0.4, 0.4, 0.2))) * vec3f(1.15, 1.0, 0.85), 0.3); c = mix(c, vec3f(dot(c, vec3f(0.33))) * 1.3 + 0.02, wear * 0.45);
  return mk(c, 0.95, 0.5 + (knot - 0.5) * 0.4 - wear * 0.2, 1.0);
}
fn tTapestry(uv: vec2f) -> T {
  // millefleurs hanging with a stylised tree, hills and heraldic border
  let p = uv; let q = p - 0.5; let d = min(0.5 - abs(q.x), 0.5 - abs(q.y));
  let nz = fb1(uv, 8.0, 4, 171.0);
  var c = mix(vec3f(0.03, 0.06, 0.07), vec3f(0.08, 0.12, 0.10), p.y);
  let hill = 0.38 + 0.08 * sin(p.x * 7.0) + 0.05 * sin(p.x * 13.0 + 1.0);
  if (p.y < hill) { c = mix(vec3f(0.07, 0.10, 0.04), vec3f(0.13, 0.15, 0.06), nz); }
  let hill2 = 0.5 + 0.06 * sin(p.x * 5.0 + 2.0);
  if (p.y >= hill && p.y < hill2) { c = vec3f(0.10, 0.14, 0.16) * (0.8 + 0.4 * nz); }
  // flowers
  let v = vo(uv * 26.0, vec2f(26.0), 172.0, 0.8);
  let fl = smoothstep(0.22, 0.15, v.x);
  let fc = select(select(vec3f(0.5, 0.45, 0.35), vec3f(0.4, 0.06, 0.05), v.z > 0.4), vec3f(0.45, 0.32, 0.1), v.z > 0.75);
  if (p.y < hill) { c = mix(c, fc, fl * step(0.3, v.w)); c = mix(c, vec3f(0.16, 0.2, 0.08), smoothstep(0.4, 0.3, v.x) * (1.0 - fl) * 0.5); }
  // tree
  let tx = abs(q.x + 0.01 * sin(p.y * 20.0));
  if (tx < 0.018 + 0.03 * max(0.0, 0.35 - p.y) && p.y > 0.22 && p.y < 0.6) { c = vec3f(0.16, 0.10, 0.05) * (0.7 + 0.6 * nz); }
  let cr = length((q - vec2f(0.0, 0.14)) / vec2f(0.24, 0.2)) + (nz - 0.5) * 0.5;
  if (cr < 1.0) { let lv = vo(uv * 40.0, vec2f(40.0), 173.0, 1.0); c = mix(vec3f(0.05, 0.10, 0.05), vec3f(0.16, 0.2, 0.08), lv.z * smoothstep(0.0, 0.3, lv.y)); c = mix(c, vec3f(0.5, 0.3, 0.08), smoothstep(0.2, 0.12, lv.x) * step(0.85, lv.w)); }
  // stars
  if (p.y > hill2 && cr >= 1.0) { c = mix(c, vec3f(0.5, 0.4, 0.2), smoothstep(0.08, 0.04, v.x) * step(0.8, v.w)); }
  // two flanking beasts abstracted as heraldic roundels
  let rq = vec2f(abs(q.x) - 0.27, q.y + 0.12); let rr = length(rq);
  if (rr < 0.07) { c = select(vec3f(0.35, 0.05, 0.04), vec3f(0.5, 0.36, 0.12), (abs(rq.x) + abs(rq.y)) < 0.05 || rr > 0.06); }
  if (d < 0.07) {
    let along = select(q.y, q.x, abs(q.y) > abs(q.x));
    let b = vec2f(fract(along * 12.0) - 0.5, (d - 0.035) / 0.07);
    c = vec3f(0.22, 0.04, 0.03);
    c = mix(c, vec3f(0.45, 0.33, 0.12), smoothstep(0.05, 0.02, abs(b.y - 0.22 * sin(along * 12.0 * TAU))));
    c = mix(c, vec3f(0.12, 0.18, 0.1), smoothstep(0.16, 0.12, length(b - vec2f(0.0, 0.0))));
    if (d < 0.008 || d > 0.062) { c = vec3f(0.4, 0.3, 0.14); }
  }
  let weave = 0.5 + 0.5 * sin(uv.y * 1800.0) ; let wv = vn(uv * vec2f(300.0, 500.0), vec2f(300.0, 500.0), 174.0);
  let fade = fb1(uv, 2.0, 3, 175.0);
  c = mix(c, vec3f(dot(c, vec3f(0.4, 0.4, 0.2))) * vec3f(1.1, 1.0, 0.85), 0.25 + 0.3 * fade) * (0.75 + 0.3 * weave + 0.3 * wv);
  return mk(c, 0.95, weave * 0.5 + wv * 0.5, 1.0);
}
fn tPaper(uv: vec2f) -> T {
  // a written page: uv 0..1 across one page when used with fit; tiles acceptably
  let a = fb1(uv, 4.0, 5, 181.0); let f = fb1(uv, 64.0, 2, 182.0);
  var c = vec3f(0.62, 0.52, 0.36) * (0.85 + 0.25 * a) * (0.95 + 0.1 * f);
  let e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  c *= mix(vec3f(0.7, 0.6, 0.5), vec3f(1.0), smoothstep(0.0, 0.12, e + (a - 0.5) * 0.1));
  let line = floor(uv.y * 28.0); let ly = fract(uv.y * 28.0);
  let inM = step(0.12, uv.x) * step(uv.x, 0.88 - 0.3 * step(0.85, hh(vec2f(line, 0.0), 183.0))) * step(0.1, uv.y) * step(uv.y, 0.9);
  let word = step(0.25, vn(vec2f(uv.x * 30.0, line * 3.0), vec2f(999.0), 184.0));
  let st = sin(uv.x * 900.0 + vn(uv * 200.0, vec2f(999.0), 185.0) * 6.0) * 0.5 + 0.5;
  let ink = inM * word * smoothstep(0.3, 0.4, ly) * smoothstep(0.75, 0.6, ly) * smoothstep(0.4, 0.8, st * vn(uv * vec2f(300.0, 150.0), vec2f(999.0), 186.0) * 1.6);
  c = mix(c, vec3f(0.06, 0.04, 0.03), ink * 0.85);
  return mk(c, 0.85, 0.5 + (f - 0.5) * 0.3 + (a - 0.5) * 0.3, 1.0);
}
fn seg2(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = saturate(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h); }
fn tBoard(uv: vec2f) -> T {
  // blackboard, designed for 2:1
  let p = uv * vec2f(2.0, 1.0);
  let smudge = fb(uv, vec2f(6.0, 4.0), 5, 191.0);
  let wipe = 0.5 + 0.5 * sin(p.x * 9.0 + smudge * 8.0 + p.y * 3.0);
  var c = vec3f(0.022, 0.028, 0.026) + vec3f(0.03) * smudge * smudge * (0.5 + wipe);
  var ch = 0.0;
  // lines of chalk script on the left
  let line = floor(p.y * 11.0); let ly = fract(p.y * 11.0);
  let len = 0.5 + 0.5 * hh(vec2f(line, 2.0), 192.0);
  if (p.x > 0.1 && p.x < 0.1 + len && line > 0.5 && line < 10.0) {
    let word = step(0.3, vn(vec2f(p.x * 14.0, line * 5.0), vec2f(999.0), 193.0));
    let s = vn(vec2f(p.x * 160.0, ly * 5.0 + line * 9.0), vec2f(9999.0), 194.0);
    ch = word * smoothstep(0.25, 0.35, ly) * smoothstep(0.7, 0.55, ly) * smoothstep(0.45, 0.6, s) * (1.0 - smoothstep(0.6, 0.75, s) * 0.7);
  }
  // diagram on the right
  let q = p - vec2f(1.55, 0.52); let r = length(q);
  var d = min(abs(r - 0.3), abs(r - 0.2));
  for (var i = 0; i < 5; i++) { let a0 = f32(i) * TAU / 5.0 + 1.57; let a1 = a0 + 2.0 * TAU / 5.0; d = min(d, seg2(q, vec2f(cos(a0), sin(a0)) * 0.3, vec2f(cos(a1), sin(a1)) * 0.3)); }
  d = min(d, seg2(p, vec2f(1.15, 0.15), vec2f(1.9, 0.15))); d = min(d, seg2(p, vec2f(1.9, 0.15), vec2f(1.84, 0.18))); d = min(d, seg2(p, vec2f(1.9, 0.15), vec2f(1.84, 0.12)));
  ch = max(ch, 1.0 - smoothstep(0.003, 0.007, d + (smudge - 0.5) * 0.006));
  let grit = vn(uv * vec2f(800.0, 400.0), vec2f(800.0, 400.0), 195.0);
  c = mix(c, vec3f(0.6, 0.6, 0.56), ch * (0.45 + 0.5 * grit));
  return mk(c, 0.8 - smudge * 0.1, 0.5 + ch * 0.2, 1.0);
}
fn tStraw(uv: vec2f) -> T {
  var h = 0.0; var c = vec3f(0.25, 0.2, 0.12);
  for (var k = 0; k < 7; k++) {
    let fk = f32(k);
    // integer-shear directions keep tiling
    var dirs = array<vec2f, 7>(vec2f(1, 0), vec2f(0, 1), vec2f(1, 1), vec2f(1, -1), vec2f(2, 1), vec2f(1, 2), vec2f(2, -1));
    let d = dirs[k]; let nrm = vec2f(-d.y, d.x);
    let s = dot(uv, nrm) * 90.0; let t = dot(uv, d) * 6.0;
    let per = 90.0; let id = floor(s); let idw = id - per * floor(id / per);
    let off = hh(vec2f(idw, fk), 201.0);
    let tt = t + off * 6.0; let sid = floor(tt) - 6.0 * floor(floor(tt) / 6.0);
    let r = hh(vec2f(idw, sid), 202.0 + fk);
    let wob = (vn(vec2f(tt * 2.0, idw), vec2f(12.0, 90.0), 203.0) - 0.5) * 0.5;
    let x = abs(fract(s) - 0.5 + wob * 0.5);
    let m = (1.0 - smoothstep(0.18, 0.32, x)) * step(0.45, r) * smoothstep(0.0, 0.05, fract(tt)) * smoothstep(1.0, 0.9, fract(tt));
    let col = mix(vec3f(0.75, 0.68, 0.55), vec3f(1.35, 1.25, 1.0), fract(r * 17.0)) * (0.6 + 0.4 * fk / 6.0 + 0.2);
    c = mix(c, col * (1.0 - x), m); h = max(h, m * (0.3 + fk * 0.1 + (0.3 - x)));
  }
  return mk(c * 0.5, 0.7, h, 0.4 + 0.6 * saturate(h * 1.3));
}
fn tRock(uv: vec2f) -> T {
  let w = vec2f(fb1(uv, 3.0, 4, 211.0), fb1(uv, 3.0, 4, 212.0)) - 0.5;
  let a = fb1(uv + w * 0.3, 4.0, 7, 213.0); let r = rg(uv + w * 0.2, 4.0, 5, 214.0);
  let v = vo((uv + w * 0.15) * vec2f(5.0, 8.0), vec2f(5.0, 8.0), 215.0, 1.0);
  let strata = 0.5 + 0.5 * sin((uv.y * 10.0 + w.x * 3.0) * TAU);
  let cr = 1.0 - smoothstep(0.0, 0.06, v.y);
  let h = a * 0.6 + r * 0.4 + v.z * 0.2 - cr * 0.25 + strata * 0.08;
  let val = 0.55 + 0.7 * a + (v.z - 0.5) * 0.25 - cr * 0.35 + (strata - 0.5) * 0.15;
  return mk(vec3f(val) * mix(vec3f(1.05, 1.0, 0.95), vec3f(0.95, 1.0, 1.05), v.w) * 0.5, 0.8 + (a - 0.5) * 0.4, h, saturate(0.5 + h * 0.7 - cr * 0.4));
}
fn tTiles(uv: vec2f) -> T {
  // encaustic tiles 8x8
  let p = uv * 8.0; let id = floor(p); let f = fract(p) - 0.5; let r = hh(id, 221.0);
  let e = 0.5 - max(abs(f.x), abs(f.y));
  let gap = 1.0 - smoothstep(0.01, 0.025, e);
  let big = fract(uv * 4.0) - 0.5; let a = abs(big);
  let rr = length(big); let ang = atan2(big.y, big.x);
  let pet = rr - (0.3 + 0.1 * cos(ang * 4.0));
  let cq = length(vec2f(0.5) - a);
  var pat = smoothstep(0.01, 0.0, abs(pet) - 0.025) + smoothstep(0.01, 0.0, abs(rr - 0.12) - 0.03) + smoothstep(0.16, 0.15, cq) + smoothstep(0.01, 0.0, abs(a.x + a.y - 0.62) - 0.015);
  let n = fb1(uv, 16.0, 4, 222.0); let wear = smoothstep(0.4, 0.75, fb1(uv, 3.0, 4, 223.0));
  var c = mix(vec3f(0.20, 0.065, 0.035), vec3f(0.42, 0.30, 0.16), saturate(pat) * (1.0 - wear * 0.6));
  c *= (0.75 + 0.5 * r) * (0.8 + 0.4 * n);
  c = mix(c, vec3f(0.05, 0.045, 0.04), gap);
  return mk(c, clamp(0.45 + wear * 0.2 + (n - 0.5) * 0.3 + gap * 0.4, 0.0, 1.0), smoothstep(0.0, 0.05, e) * 0.7 + n * 0.2, 1.0 - gap * 0.6);
}
fn tDamask(uv: vec2f) -> T {
  let p = uv * vec2f(2.0, 2.0); var q = p; q.x += 0.5 * (floor(p.y) % 2.0);
  let f = fract(vec2f(p.x, p.y)) - 0.5; let a = vec2f(abs(f.x), f.y);
  // ogee lattice
  let og = abs(a.x - (0.25 + 0.2 * cos(f.y * TAU)));
  let r = length((f - vec2f(0.0, 0.0)) * vec2f(1.3, 1.0)); let ang = atan2(f.y, a.x);
  let motif = r - (0.2 + 0.07 * sin(ang * 5.0) + 0.04 * sin(ang * 11.0));
  let inner = abs(r - 0.1 - 0.03 * sin(ang * 7.0));
  let g2 = fract(p + 0.5) - 0.5; let r2 = abs(g2.x) * 1.5 + abs(g2.y);
  var m = smoothstep(0.01, -0.01, motif) - smoothstep(0.02, 0.0, inner) * 0.8;
  m = max(m, smoothstep(0.025, 0.01, og) * 0.0 + smoothstep(0.12, 0.1, r2 + 0.03 * sin(atan2(g2.y, g2.x) * 8.0)));
  m = max(m, smoothstep(0.015, 0.005, abs(length(g2 * vec2f(1.0, 0.8)) - 0.42)) * 0.7);
  m = saturate(m);
  let w = 0.5 + 0.5 * sin(uv.x * 2400.0) * sin(uv.y * 2400.0);
  let n = fb1(uv, 4.0, 3, 231.0);
  return mk(vec3f(mix(0.7, 1.35, m) * (0.9 + 0.2 * n) * (0.95 + 0.1 * w)) * 0.5, mix(0.85, 0.5, m), m * 0.6 + w * 0.2, 1.0);
}
fn tCarving(uv: vec2f) -> T {
  // blind gothic tracery / quatrefoil diaper, 2x2 per tile
  let p = uv * 2.0; let f = fract(p) - 0.5; let a = abs(f);
  let e = 0.5 - max(a.x, a.y);
  let frame = smoothstep(0.06, 0.03, e);
  let dia = abs(a.x + a.y - 0.5);
  // quatrefoil
  let l1 = length(a - vec2f(0.13, 0.0)); let l2 = length(a - vec2f(0.0, 0.13));
  let qf = min(min(l1, l2) - 0.12, length(f) - 0.14);
  let ringd = abs(length(f) - 0.36);
  var h = 0.25;
  h = max(h, frame * 0.9);
  h = max(h, (1.0 - smoothstep(0.0, 0.035, ringd)) * 0.75);
  h = max(h, smoothstep(0.0, 0.03, qf) * step(length(f), 0.36) * 0.6);
  h = max(h, (1.0 - smoothstep(0.02, 0.07, length(f))) * 0.85);
  let cnr = length(vec2f(0.5) - a); h = max(h, (1.0 - smoothstep(0.08, 0.14, cnr)) * 0.7 * step(0.38, length(f)));
  let n = stoneFace(uv, 0.3);
  h = h + (n - 0.5) * 0.12;
  return mk(vec3f(0.7 + 0.4 * h) * (0.85 + 0.3 * n) * 0.5, 0.8, h, 0.35 + 0.65 * smoothstep(0.2, 0.7, h));
}
fn tWicker(uv: vec2f) -> T {
  let p = uv * vec2f(16.0, 32.0); let i = floor(p); let f = fract(p);
  let over = sin((p.x + i.y) * PI);
  let strand = sin(f.y * PI);
  let stake = (1.0 - smoothstep(0.1, 0.2, abs(f.x - 0.5))) * step(over, 0.0);
  let r = hh(vec2f(i.y, floor((p.x + i.y * 3.0) / 4.0) % 4.0), 241.0);
  let h = max(strand * (0.6 + 0.4 * over), stake * 0.6);
  return mk(vec3f(0.6 + 0.5 * r + 0.2 * strand) * (0.5 + 0.5 * h) * 0.5, 0.7, h, 0.4 + 0.6 * h);
}
fn tLeaves(uv: vec2f) -> T {
  var c = vec3f(0.2, 0.25, 0.15); var h = 0.1;
  for (var k = 0; k < 3; k++) {
    let n = 7.0 + f32(k) * 3.0; let p = uv * n + f32(k) * 0.37; let i = floor(p);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let cell = i + vec2f(f32(x), f32(y)); let id = wr(cell, vec2f(n));
      let o = h2(id, 251.0 + f32(k)); let ang = hh(id, 255.0 + f32(k)) * TAU;
      var d = p - cell - o; d = rot2(ang) * d;
      let lf = length(d / vec2f(0.75, 0.36 + 0.1 * o.x)) ;
      let shape = abs(d.y) - 0.38 * (1.0 - (d.x / 0.8) * (d.x / 0.8));
      if (shape < 0.0 && abs(d.x) < 0.8) {
        let vein = 1.0 - smoothstep(0.0, 0.03, abs(d.y));
        let t = hh(id, 259.0);
        c = mix(vec3f(0.7, 0.85, 0.6), vec3f(1.3, 1.25, 0.8), t) * (0.6 + 0.25 * f32(k)) * (1.0 - vein * 0.3) * (0.8 + 0.3 * smoothstep(0.0, -0.2, shape));
        h = 0.3 + 0.25 * f32(k) + abs(d.y) * 0.5;
      }
    } }
  }
  return mk(c * 0.5, 0.55, h, 0.3 + 0.7 * h);
}
fn tChart(uv: vec2f) -> T {
  // celestial / terrestrial chart
  let a = fb1(uv, 4.0, 5, 261.0);
  var c = vec3f(0.55, 0.45, 0.3) * (0.8 + 0.35 * a);
  let q = uv - 0.5; let r = length(q); let ang = atan2(q.y, q.x);
  let land = fb1(uv, 3.0, 6, 262.0);
  let ink = vec3f(0.12, 0.08, 0.05);
  if (r < 0.44) {
    let isL = step(0.52, land);
    c = mix(c * vec3f(0.8, 0.9, 0.9), c * vec3f(1.0, 0.92, 0.75), isL);
    c = mix(c, ink, (1.0 - smoothstep(0.0, 0.006, abs(land - 0.52))) * 0.8);
    c = mix(c, ink, (1.0 - smoothstep(0.0, 0.004, abs(fract(land * 30.0) - 0.5) * 0.03)) * 0.15 * isL);
    let grat = min(abs(fract(ang / TAU * 24.0) - 0.5) * r * 0.26, abs(fract(r * 12.0) - 0.5) / 12.0);
    c = mix(c, ink, (1.0 - smoothstep(0.0005, 0.002, grat)) * 0.4);
  }
  let ringm = (1.0 - smoothstep(0.001, 0.003, abs(r - 0.44))) + (1.0 - smoothstep(0.001, 0.003, abs(r - 0.47)));
  let tick = step(0.44, r) * step(r, 0.47) * step(0.5, fract(ang / TAU * 72.0));
  c = mix(c, ink, saturate(ringm + tick * 0.5) * 0.8);
  let cq = abs(q) - 0.4; c = mix(c, vec3f(0.35, 0.08, 0.05), (1.0 - smoothstep(0.03, 0.035, length(cq) + 0.012 * sin(atan2(cq.y, cq.x) * 8.0))) * 0.8);
  return mk(c, 0.7, 0.5 + (a - 0.5) * 0.2, 1.0);
}
fn tEarth(uv: vec2f) -> T {
  let a = fb1(uv, 4.0, 6, 271.0); let v = vo(uv * 20.0, vec2f(20.0), 272.0, 1.0); let v2 = vo(uv * 60.0, vec2f(60.0), 273.0, 1.0);
  let peb = smoothstep(0.35, 0.2, v.x) * step(0.7, v.z); let grit = smoothstep(0.4, 0.1, v2.x);
  let h = a * 0.6 + peb * 0.4 + grit * 0.1;
  let val = 0.65 + 0.6 * a + peb * (v.w * 0.6) + (v2.z - 0.5) * 0.2;
  return mk(vec3f(val) * 0.5, 0.92 - peb * 0.2, h, 0.6 + 0.4 * saturate(h * 1.5));
}
fn glyph(p: vec2f, id: vec2f) -> f32 {
  // angular rune from a 3x4 lattice
  var d = seg2(p, vec2f(0.0, -0.4), vec2f(0.0, 0.4));
  if (hh(id, 281.0) > 0.7) { d = 9.0; }
  for (var i = 0; i < 3; i++) {
    let r = h2(id, 282.0 + f32(i) * 3.0); let r2 = h2(id, 292.0 + f32(i) * 3.0);
    let a = vec2f(round(r.x * 2.0 - 1.0) * 0.25, round(r.y * 3.0) / 3.0 * 0.8 - 0.4);
    let b = vec2f(round(r2.x * 2.0 - 1.0) * 0.25, round(r2.y * 3.0) / 3.0 * 0.8 - 0.4);
    if (length(a - b) > 0.1) { d = min(d, seg2(p, a, b)); }
  }
  return d;
}
fn tRunes(uv: vec2f) -> T {
  let g = vec2f(8.0, 5.0); let p = uv * g; let id = floor(p); let f = (fract(p) - 0.5) * vec2f(1.0, 1.6) * 0.75;
  let d = glyph(f * vec2f(1.3, 1.0), id);
  let cut = 1.0 - smoothstep(0.02, 0.06, d);
  let rl = 1.0 - smoothstep(0.0, 0.03, min(fract(p.y), 1.0 - fract(p.y)));
  let n = stoneFace(uv, 0.6); let a = fb1(uv, 4.0, 4, 285.0);
  let k = max(cut, rl * 0.7);
  return mk(vec3f((0.8 + 0.4 * a) * (0.85 + 0.3 * n) * (1.0 - k * 0.45)) * 0.5, 0.8, 0.7 + (n - 0.5) * 0.2 - k * 0.6, 1.0 - k * 0.6);
}
fn tGlass(uv: vec2f) -> T {
  // stained glass: geometric grisaille with jewel medallions
  let p = uv * vec2f(2.0, 2.0); let f = fract(p) - 0.5; let id = floor(p);
  let r = length(f);
  let dq = vec2f(uv.x + uv.y, uv.x - uv.y) * 8.0; let di = floor(dq); let df = fract(dq);
  var lead = 1.0 - smoothstep(0.02, 0.05, min(min(df.x, 1.0 - df.x), min(df.y, 1.0 - df.y)));
  let hr = hh(wr(di, vec2f(8.0)), 301.0);
  var c = mix(vec3f(0.55, 0.6, 0.5), vec3f(0.75, 0.65, 0.4), hr) * 0.8;
  if (hr > 0.9) { c = vec3f(0.7, 0.4, 0.1); }
  if (r < 0.36) {
    let ang = atan2(f.y, f.x); let k = floor(ang / TAU * 8.0 + 8.0); let fa = fract(ang / TAU * 8.0 + 8.0);
    let ringi = floor(r / 0.12);
    let odd = (k % 2.0) > 0.5;
    let base = select(vec3f(0.05, 0.12, 0.6), vec3f(0.65, 0.05, 0.04), ((id.x + id.y) % 2.0) > 0.5);
    c = select(base, vec3f(0.8, 0.5, 0.08), odd && ringi == 1.0);
    if (ringi == 0.0) { c = vec3f(0.8, 0.55, 0.15); }
    if (ringi == 2.0 && odd) { c = vec3f(0.08, 0.4, 0.15); }
    lead = max(1.0 - smoothstep(0.004, 0.012, abs(fract(r / 0.12 + 0.5) - 0.5) * 0.12), (1.0 - smoothstep(0.0, 0.012, min(fa, 1.0 - fa) * r * 0.785)) * step(0.5, ringi));
  }
  lead = max(lead, 1.0 - smoothstep(0.008, 0.018, abs(r - 0.36)));
  let n = fb1(uv, 12.0, 4, 302.0);
  c *= 0.55 + 0.9 * n;
  return mk(c * (1.0 - lead), mix(0.15, 0.7, lead), 0.5 + lead * 0.5 + (n - 0.5) * 0.2, 1.0);
}
fn tBark(uv: vec2f) -> T {
  let w = fb1(uv, 4.0, 3, 311.0);
  let v = vo(vec2f(uv.x * 14.0 + w * 1.5, uv.y * 4.0), vec2f(14.0, 4.0), 312.0, 1.0);
  let n = fb(uv, vec2f(32.0, 8.0), 4, 313.0);
  let h = smoothstep(0.0, 0.3, v.y) * 0.7 + n * 0.3;
  return mk(vec3f(0.4 + 0.8 * h) * (0.8 + 0.4 * v.z) * 0.5, 0.9, h, 0.3 + 0.7 * h);
}
fn tCoffer(uv: vec2f) -> T {
  let p = uv * 3.0; let f = fract(p) - 0.5; let a = abs(f); let e = 0.5 - max(a.x, a.y);
  let r = hh(floor(p), 321.0);
  let horiz = a.y > a.x;
  let g = grain(select(uv, uv.yx, horiz && e < 0.12) + r, 322.0, 50.0);
  var h = 1.0 - smoothstep(0.08, 0.16, e) * 0.7 + smoothstep(0.2, 0.24, e) * 0.2;
  let rr = length(f); let ang = atan2(f.y, f.x);
  let ros = 1.0 - smoothstep(0.1, 0.14, rr + 0.03 * sin(ang * 8.0));
  h = max(h, ros * (0.6 + 0.3 * (1.0 - rr * 6.0)));
  var c = woodCol(g.x) * (0.6 + 0.5 * h);
  c = mix(c, vec3f(2.0, 1.9, 1.2), ros * 0.0);
  return mk(c * 0.5, 0.55, h + g.y * 0.05, 0.4 + 0.6 * smoothstep(0.3, 0.9, h));
}
fn tChecker(uv: vec2f) -> T {
  let p = uv * 4.0; let id = floor(p); let f = fract(p);
  let chk = (id.x + id.y) % 2.0;
  let e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y));
  let r = hh(id, 331.0);
  let m = tMarble(fract(uv * 1.0 + r));
  let gap = 1.0 - smoothstep(0.003, 0.008, e);
  let wear = fb1(uv, 3.0, 4, 332.0);
  // r = vein, g = checker, b = variation  (decoded in shader)
  return mk(vec3f(m.c.r, chk, r * 0.5 + m.c.g * 0.5), clamp(0.22 + wear * 0.25 + gap * 0.5, 0.0, 1.0), smoothstep(0.0, 0.02, e) * 0.8 + r * 0.1, 1.0 - gap * 0.7);
}
fn tJars(uv: vec2f) -> T {
  let rows = 4.0; let cols = 9.0; let ry = floor(uv.y * rows);
  let px = uv.x * cols + hh(vec2f(ry, 0.0), 341.0) * 3.0; let id = vec2f(floor(px) % cols, ry);
  let f = vec2f(fract(px) - 0.5, fract(uv.y * rows));
  let r = hh(id, 342.0); let r2 = hh(id, 343.0); let r3 = hh(id, 344.0);
  let w = 0.25 + 0.17 * r; let ht = 0.5 + 0.42 * r2;
  let y = f.y / ht;
  let neck = select(1.0, mix(1.0, 0.55, smoothstep(0.7, 0.85, y)), r3 > 0.4);
  let x = f.x / (w * neck);
  if (abs(x) > 1.0 || y > 1.0) { return mk(vec3f(0.01, 0.008, 0.006), 0.9, 0.0, 0.15); }
  let sh = sqrt(max(0.0, 1.0 - x * x));
  var liq = mix(vec3f(0.25, 0.22, 0.06), vec3f(0.12, 0.2, 0.08), r3); if (r > 0.7) { liq = vec3f(0.3, 0.12, 0.04); } if (r2 > 0.85) { liq = vec3f(0.2, 0.2, 0.18); }
  let blob = fb1(uv * vec2f(1.0, 1.0) + r, 24.0, 3, 345.0);
  var c = liq * (0.4 + 0.8 * sh) * (0.6 + 0.8 * smoothstep(0.4, 0.6, blob));
  if (y > 0.72) { c = vec3f(0.05, 0.06, 0.05) * (0.5 + sh); }
  if (y > 0.9) { c = vec3f(0.2, 0.14, 0.08) * sh; }
  if (abs(y - 0.4) < 0.1 && abs(x) < 0.6 && r3 < 0.6) { c = vec3f(0.4, 0.34, 0.24) * (0.5 + 0.5 * sh); }
  c += vec3f(0.25) * smoothstep(0.12, 0.0, abs(x + 0.5)) * step(y, 0.88);
  return mk(c, 0.15, sh * 0.8 + 0.2, 0.5 + 0.5 * sh);
}
fn tQuilt(uv: vec2f) -> T {
  let p = (vec2f(uv.x + uv.y, uv.x - uv.y)) * 6.0; let f = fract(p) - 0.5;
  let puff = (1.0 - 4.0 * f.x * f.x) * (1.0 - 4.0 * f.y * f.y);
  let n = fb1(uv, 8.0, 3, 351.0);
  let h = sqrt(max(puff, 0.0));
  return mk(vec3f(0.75 + 0.35 * h) * (0.9 + 0.2 * n) * 0.5, 0.85, h, 0.6 + 0.4 * h);
}

`;
const CASES = {"0":"tAshlar(uv, 10, 5.0, 0.35, 0.0022, 0.8, 1.0)","1":"tRubble(uv)","2":"tFlags(uv)","3":"tTrim(uv)","4":"tPlaster(uv)","5":"tWood(uv)","6":"tPlanks(uv)","7":"tParquet(uv)","8":"tPanel(uv)","9":"tMetal(uv)","10":"tCloth(uv)","11":"tLeather(uv)","12":"tMarble(uv)","13":"tBrick(uv)","14":"tBooks(uv)","15":"tRug(uv)","16":"tTapestry(uv)","17":"tPaper(uv)","18":"tBoard(uv)","19":"tStraw(uv)","20":"tRock(uv)","21":"tTiles(uv)","22":"tDamask(uv)","23":"tCarving(uv)","24":"tWicker(uv)","25":"tLeaves(uv)","26":"tChart(uv)","27":"tEarth(uv)","28":"tRunes(uv)","29":"tGlass(uv)","30":"tBark(uv)","31":"tCoffer(uv)","32":"tAshlar(uv, 9, 4.0, 0.6, 0.0025, 1.3, 7.0)","33":"tChecker(uv)","34":"tJars(uv)","35":"tQuilt(uv)"};
const bakeSrc = (ls) => BAKE + `fn evalT(l: i32, uv: vec2f) -> T { switch l { ${ls.map((l) => `case ${l}: { return ${CASES[l]}; }`).join(" ")} default: { return mk(vec3f(0.5), 0.5, 0.5, 1.0); } } }\n` + BAKE_TAIL;
const BAKE_TAIL = `struct FO { @location(0) a: vec4f, @location(1) h: vec4f };
@fragment fn fsBake(i: FullscreenOut) -> FO {
  let l = i32(U.x); let uv = vec2f(i.uv.x, 1.0 - i.uv.y);
  let t = evalT(l, uv);
  var o: FO;
  // store sqrt-encoded colour for precision in the darks
  o.a = vec4f(sqrt(clamp(t.c, vec3f(0), vec3f(1))), clamp(t.r, 0.0, 1.0));
  o.h = vec4f(t.h, t.ao, 0.0, 1.0);
  return o;
}
`;

const NORMAL = /* wgsl */`
@group(0) @binding(0) var<uniform> U: vec4f;
@group(0) @binding(1) var src: texture_2d<f32>;
fn H(p: vec2i, n: i32) -> f32 { return textureLoad(src, (p + n) % n, 0).r; }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let n = i32(U.y); let p = vec2i(i.pos.xy);
  let dx = (H(p + vec2i(1, 0), n) - H(p - vec2i(1, 0), n)) * 0.5 * U.y * U.z;
  let dy = (H(p - vec2i(0, 1), n) - H(p + vec2i(0, 1), n)) * 0.5 * U.y * U.z; // texture row 0 = v 1
  let s = textureLoad(src, p, 0);
  let g = clamp(vec2f(dx, dy), vec2f(-3.0), vec2f(3.0));
  return vec4f(g / 6.0 + 0.5, saturate(s.r), saturate(s.g));
}`;
const BUMP = { 0: 0.012, 1: 0.03, 2: 0.004, 3: 0.004, 4: 0.004, 5: 0.0015, 6: 0.004, 7: 0.002, 8: 0.02, 9: 0.002, 10: 0.002, 11: 0.004, 12: 0.001, 13: 0.012, 14: 0.02, 19: 0.01, 20: 0.05, 21: 0.004, 23: 0.04, 24: 0.02, 25: 0.01, 27: 0.015, 28: 0.012, 30: 0.03, 31: 0.05, 32: 0.014, 33: 0.002, 34: 0.03, 35: 0.02 };

const DOWN = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }`;

export async function bakeTextures(ctx, res = 1024, background) {
  const gpu = ctx.gpu, dev = ctx.device;
  const mips = Math.log2(res) + 1;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
  const mkT = (label) => gpu.createTexture({ label, size: [res, res, TEX_COUNT], format: 'rgba8unorm', mipLevelCount: mips, usage });
  const A = mkT('interiors.texA'), B = mkT('interiors.texB');
  const tmp = gpu.createTexture({ label: 'interiors.tmpH', size: [res, res], format: 'rgba16float', usage });
  const G = 3, groups = []; for (let l = 0; l < TEX_COUNT; l += G) groups.push(Array.from({ length: Math.min(G, TEX_COUNT - l) }, (_, i) => l + i));
  const out = { A, B, viewA: A.createView({ dimension: '2d-array' }), viewB: B.createView({ dimension: '2d-array' }), res, mips, ok: true };
  const fill = (async () => {
  const [bakes, pNorm, pDown] = await Promise.all([
    Promise.all(groups.map((g, i) => gpu.fullscreen('interiors.bake' + i, bakeSrc(g), { entryPoint: 'fsBake', targets: [{ format: 'rgba8unorm' }, { format: 'rgba16float' }] }))),
    gpu.fullscreen('interiors.norm', NORMAL, { format: 'rgba8unorm' }),
    gpu.fullscreen('interiors.down', DOWN, { format: 'rgba8unorm' }),
  ]);
  const view = (t, l, m) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const pBake = bakes.every(Boolean);
  if (pBake && pNorm && pDown) {
    const tv = tmp.createView();
    const ubufs = [];
    for (let l = 0; l < TEX_COUNT; l++) {
      const ub = dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(ub, 0, new Float32Array([l, res, BUMP[l] ?? 0.002, 0])); ubufs.push(ub);
      const enc = dev.createCommandEncoder();
      const run = (pipe, bg, targets) => { const p = enc.beginRenderPass({ colorAttachments: targets.map((v) => ({ view: v, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] })) }); p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end(); };
      const pb = bakes[Math.floor(l / G)]; run(pb, gpu.bindGroup(pb, [ub]), [view(A, l, 0), tv]);
      run(pNorm, gpu.bindGroup(pNorm, [ub, tv]), [view(B, l, 0)]);
      for (const t of [A, B]) for (let m = 1; m < mips; m++) run(pDown, gpu.bindGroup(pDown, [view(t, l, m - 1), gpu.samplers.linear]), [view(t, l, m)]);
      dev.queue.submit([enc.finish()]);
      if (l % 6 === 5) await dev.queue.onSubmittedWorkDone();
    }
    await dev.queue.onSubmittedWorkDone();
    ubufs.forEach((b) => b.destroy());
  }
  tmp.destroy();
  out.ok = !!pBake;
  })();
  if (background) background(fill); else await fill;
  return out;
}
