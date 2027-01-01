// GPU-generated tileable material textures for terrain and rock.
import { genMips, mipCount } from './util.js';

export const MAT = { rock: 0, rock2: 1, grass: 2, heather: 3, bracken: 4, soil: 5, scree: 6, shingle: 7, path: 8, litter: 9, snow: 10, macro: 11, crag: 12, hero: 13 };
const COUNT = 14;

export const TNOISE = /* wgsl */`
fn th(p: vec2i, s: u32) -> u32 { var h = (u32(p.x) * 0x8da6b343u) ^ (u32(p.y) * 0xd8163841u) ^ (s * 0xcb1ab31fu); h ^= h >> 15u; h *= 0x2c1b3c6du; h ^= h >> 12u; h *= 0x297a2d39u; h ^= h >> 15u; return h; }
fn tf(p: vec2i, s: u32) -> f32 { return f32(th(p, s) & 0xffffffu) / 16777216.0; }
fn tf2(p: vec2i, s: u32) -> vec2f { let h = th(p, s); return vec2f(f32(h & 0xffffu), f32(h >> 16u)) / 65535.0; }
fn wr(p: vec2i, per: vec2i) -> vec2i { return ((p % per) + per) % per; }
fn gr(p: vec2i, per: vec2i, s: u32) -> vec2f { let a = tf(wr(p, per), s) * 6.2831853; return vec2f(cos(a), sin(a)); }
// periodic gradient noise, p in cells
fn pn(p: vec2f, per: vec2i, s: u32) -> f32 {
  let i = vec2i(floor(p)); let f = fract(p); let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(gr(i, per, s), f); let b = dot(gr(i + vec2i(1, 0), per, s), f - vec2f(1, 0));
  let c = dot(gr(i + vec2i(0, 1), per, s), f - vec2f(0, 1)); let d = dot(gr(i + vec2i(1, 1), per, s), f - vec2f(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.4;
}
fn fb(uv: vec2f, per: i32, oct: i32, s: u32) -> f32 { return fba(uv, vec2i(per), oct, s); }
fn fba(uv: vec2f, per0: vec2i, oct: i32, s: u32) -> f32 {
  var per = per0; var a = 0.5; var t = 0.0; var n = 0.0;
  for (var i = 0; i < oct; i++) { t += a * pn(uv * vec2f(per), per, s + u32(i) * 7u); n += a; a *= 0.5; per *= 2; }
  return t / n;
}
fn rg(uv: vec2f, per0: vec2i, oct: i32, s: u32) -> f32 {
  var per = per0; var a = 0.5; var t = 0.0; var n = 0.0;
  for (var i = 0; i < oct; i++) { let r = 1.0 - abs(pn(uv * vec2f(per), per, s + u32(i) * 7u)); t += a * r * r; n += a; a *= 0.5; per *= 2; }
  return t / n;
}
struct Vor { d1: f32, d2: f32, id: f32, id2: f32, c: vec2f };
fn vor(uv: vec2f, per: vec2i, s: u32, jit: f32) -> Vor {
  let p = uv * vec2f(per); let i = vec2i(floor(p)); let f = fract(p);
  var o: Vor; o.d1 = 9.0; o.d2 = 9.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2i(x, y); let w = wr(i + g, per); let r = vec2f(g) + 0.5 + (tf2(w, s) - 0.5) * jit - f; let d = length(r);
    if (d < o.d1) { o.d2 = o.d1; o.d1 = d; o.id = tf(w, s + 91u); o.id2 = tf(w, s + 37u); o.c = r; } else if (d < o.d2) { o.d2 = d; }
  } }
  return o;
}
// exact-ish voronoi edge distance
fn vorEdge(uv: vec2f, per: vec2i, s: u32) -> vec4f {
  let p = uv * vec2f(per); let i = vec2i(floor(p)); let f = fract(p);
  var mr = vec2f(0.0); var mg = vec2i(0); var md = 9.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2i(x, y); let r = vec2f(g) + 0.5 + (tf2(wr(i + g, per), s) - 0.5) * 0.9 - f; let d = dot(r, r);
    if (d < md) { md = d; mr = r; mg = g; } } }
  md = 9.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let g = mg + vec2i(x, y); let r = vec2f(g) + 0.5 + (tf2(wr(i + g, per), s) - 0.5) * 0.9 - f;
    let dr = r - mr; if (dot(dr, dr) > 1e-5) { md = min(md, dot(0.5 * (mr + r), normalize(dr))); } } }
  let w = wr(i + mg, per);
  return vec4f(md, tf(w, s + 5u), mr);
}
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
`;

// Output A: rgb = albedo modulation (0.5 = neutral) or absolute-ish for rocks, a = height
// Output B: rg = normal xy, b = roughness, a = cavity/ao
const EVAL = ['mRock(uv, 10u, 0.0)', 'mRock(uv, 500u, 1.0)', 'mGrass(uv)', 'mHeather(uv)', 'mBracken(uv)', 'mSoil(uv)', 'mStones(uv, 7, 1000u, 0.15)', 'mStones(uv, 12, 2000u, 0.85)', 'mPath(uv)', 'mLitter(uv)', 'mSnow(uv)', 'mMacro(uv)', 'mCrag(uv)', 'mHero(uv)'];
const LIB = /* wgsl */`
struct M { c: vec3f, h: f32, r: f32 };

// scattered elongated strokes (blades, needles, leaves)
fn strokes(uv: vec2f, per: i32, s: u32, len: f32, wid: f32, layers: i32, align: f32) -> vec3f {
  var best = vec3f(0.0);
  for (var l = 0; l < layers; l++) {
    let p = uv * f32(per) + f32(l) * 0.37; let i = vec2i(floor(p)); let f = fract(p);
    for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
      let g = vec2i(x, y); let w = wr(i + g, vec2i(per)); let sd = s + u32(l) * 131u;
      let o = tf2(w, sd); let r2 = tf2(w, sd + 1u);
      let a = mix(r2.x * 6.2831, 1.2 + (r2.x - 0.5) * 1.6, align);
      let d = vec2f(cos(a), sin(a)); let q = f - (vec2f(g) + o);
      let t = dot(q, d) / len; let n = dot(q, vec2f(-d.y, d.x)) + 0.15 * sin(t * 3.0 + r2.y * 6.0) * len * 0.3;
      if (abs(t) < 1.0) {
        let ww = wid * (1.0 - t * t * 0.8);
        let e = abs(n) / ww;
        if (e < 1.0) { let h = (0.35 + 0.65 * r2.y) * (1.0 - e * e * 0.6) * (0.6 + 0.4 * (t * 0.5 + 0.5)); if (h > best.x) { best = vec3f(h, tf(w, sd + 2u), t * 0.5 + 0.5); } }
      }
    } }
  }
  return best;
}

// Layered fracture: rows of irregular slabs. Returns (height, tone, edge, id).
fn slabs(uv: vec2f, per: vec2i, s: u32) -> vec4f {
  let y = uv.y * f32(per.y); let row = i32(floor(y)); let fy = fract(y); let rw = ((row % per.y) + per.y) % per.y;
  let rr = tf2(vec2i(rw, 7), s);
  let cols = max(1, i32(f32(per.x) * (0.6 + rr.x * 0.9)));
  let x = uv.x * f32(cols) + rr.y * 10.0 + (fy - 0.5) * (rr.x - 0.5) * 0.5;
  // jitter column borders
  let xw = x + 0.25 * sin(x * 6.2831853 / f32(cols) * 2.0 + rr.y * 6.0);
  let col = i32(floor(xw)); let fx = fract(xw); let cw = ((col % cols) + cols) % cols;
  let id = tf2(vec2i(cw, rw), s + 3u); let id3 = tf(vec2i(cw, rw), s + 4u);
  let ex = min(fx, 1.0 - fx) * f32(per.y) / f32(cols); let ey = min(fy, 1.0 - fy);
  let e = min(ex, ey);
  let h = (id.x - 0.5) * 0.8 + (fx - 0.5) * (id.y - 0.5) * 1.2 + (fy - 0.5) * (id3 - 0.5) * 1.4;
  return vec4f(h, id3, e, rr.x);
}
// Stratified fracture: irregular courses cut by slanted joints. Each block is a tilted plane with an arris.
// Returns (height, tone, edge distance, id).
fn facets(uv: vec2f, per: vec2i, s: u32, slant: f32) -> vec4f {
  let y = uv.y * f32(per.y);
  let yw = y + 0.3 * sin(uv.y * 6.2831853 * 2.0 + f32(s % 7u));
  let row = i32(floor(yw)); let fy = fract(yw); let rw = ((row % per.y) + per.y) % per.y;
  let rr = tf2(vec2i(rw, 7), s);
  let cols = max(1, i32(f32(per.x) * (0.6 + rr.x * 0.9)));
  let x = uv.x * f32(cols) + rr.y * 10.0 + (fy - 0.5) * (rr.x - 0.5) * slant;
  let xw = x + 0.3 * sin(x * 6.2831853 / f32(cols) * 2.0 + rr.y * 6.0) + 0.15 * sin(x * 6.2831853 / f32(cols) * 3.0 + rr.x * 6.0);
  let col = i32(floor(xw)); let fx = fract(xw); let cw = ((col % cols) + cols) % cols;
  let id = tf2(vec2i(cw, rw), s + 3u); let id2 = tf2(vec2i(cw, rw), s + 4u);
  let ex = min(fx, 1.0 - fx) * f32(per.y) / f32(cols); let ey = min(fy, 1.0 - fy);
  let o = vec2f(fx, fy) - 0.5;
  let ang = id2.y * 6.2831; let ridge = abs(dot(o, vec2f(cos(ang), sin(ang))) + (id.y - 0.5) * 0.4);
  let h = (id.x - 0.5) * 0.7 + o.x * (id.y - 0.5) * 1.5 + o.y * (id2.x - 0.5) * 1.5 - ridge * 0.6 * step(0.4, fract(id.x * 7.0));
  return vec4f(h, id2.x, min(ex, ey), id2.y);
}
fn mRock(uv: vec2f, s: u32, slab: f32) -> M {
  // hard gneiss: planar fracture facets at three scales, sparse crisp joints, foliation and grain
  let w = vec2f(fb(uv, 3, 3, s), fb(uv, 3, 3, s + 50u));
  let w2 = vec2f(fb(uv, 12, 3, s + 5u), fb(uv, 12, 3, s + 6u));
  let q = uv + w * 0.05 + w2 * 0.01;
  let band = fba(q + vec2f(0.0, w.x * 0.1), vec2i(2, 12), 4, s + 3u);
  let fineb = fba(q, vec2i(3, 48), 2, s + 4u);
  let a = facets(q, vec2i(3, i32(mix(6.0, 9.0, slab))), s + 11u, 0.9);
  let b = facets(q + 0.37, vec2i(7, i32(mix(14.0, 20.0, slab))), s + 12u, 1.2);
  let c3 = facets(q + 0.11, vec2i(17, 36), s + 13u, 1.4);
  let maskA = 0.5 + 0.5 * smoothstep(-0.25, 0.15, fb(uv, 3, 3, s + 20u));
  let maskB = 0.4 + 0.6 * smoothstep(-0.2, 0.25, fb(uv, 5, 3, s + 21u));
  let brk = smoothstep(0.0, 0.25, fb(uv, 10, 3, s + 22u));
  let cw = 0.015 + 0.035 * sat(fb(uv, 6, 2, s + 23u) + 0.4);
  let c1 = (1.0 - smoothstep(0.0, cw, a.z)) * brk * maskA;
  let c2 = (1.0 - smoothstep(0.0, 0.06, b.z)) * maskB * brk;
  let grain = fb(uv, 96, 2, s + 30u);
  let rough = rg(q, vec2i(6, 10), 6, s + 40u);
  let lump = fb(q, 6, 5, s + 41u);
  var h = 0.5 + a.x * 0.4 * maskA + b.x * 0.2 * maskB + c3.x * 0.07 + (rough - 0.55) * 0.25 + lump * 0.15 + fineb * 0.04 + grain * 0.04 - c1 * 0.2 - c2 * 0.08;
  let tone = 0.5 + band * 0.28 + fineb * 0.1 + (a.y - 0.5) * 0.16 * maskA + (b.y - 0.5) * 0.1 * maskB + (c3.y - 0.5) * 0.05 + grain * 0.14 + lump * 0.2 + (rough - 0.55) * 0.22;
  let vein = (1.0 - smoothstep(0.0, 0.015, abs(fba(q + w * 0.15, vec2i(2, 5), 4, s + 60u)))) * smoothstep(0.08, 0.25, fb(uv, 4, 2, s + 61u));
  var c = vec3f(tone) * mix(vec3f(0.97, 0.99, 1.03), vec3f(1.07, 1.0, 0.91), sat(fb(uv, 4, 3, s + 70u) * 2.0 + 0.5 + (a.w - 0.5) * 0.3));
  c = mix(c, vec3f(0.8, 0.79, 0.77), vein * 0.5);
  c *= 1.0 - c1 * 0.3 - c2 * 0.18;
  return M(c, h, 0.78 + grain * 0.15 - vein * 0.3 + c1 * 0.1);
}
// Bedded fracture. Courses of uneven thickness are split by joints, some of which run through
// several courses. Each piece is a tilted plane. Returns (height, tone, joint dist, bed dist).
fn strata(uv: vec2f, per: vec2i, s: u32, thru: f32) -> vec4f {
  let y = uv.y * f32(per.y);
  let yw = y + 0.35 * sin(uv.y * 6.2831853 * 3.0 + f32(s % 11u)) + 0.2 * sin(uv.y * 6.2831853 * 5.0 + 1.3);
  let row = i32(floor(yw)); let fy = fract(yw); let rw = ((row % per.y) + per.y) % per.y;
  let grp = rw / 3;
  let rr = tf2(vec2i(rw, 7), s); let gg = tf2(vec2i(grp, 9), s + 1u);
  let shared_ = step(rr.x, thru);
  let key = select(rr, gg, shared_ > 0.5);
  let cols = max(1, i32(f32(per.x) * (0.6 + key.x * 0.8)));
  let x = uv.x * f32(cols) + key.y * 10.0 + (fy - 0.5) * (key.x - 0.5) * 0.7;
  let xw = x + 0.3 * sin(x * 6.2831853 / f32(cols) * 2.0 + key.y * 6.0) + 0.12 * sin(x * 6.2831853 / f32(cols) * 5.0 + key.x * 6.0);
  let col = i32(floor(xw)); let fx = fract(xw); let cw = ((col % cols) + cols) % cols;
  let idr = select(rw, 100 + grp, shared_ > 0.5);
  let id = tf2(vec2i(cw, idr), s + 3u); let id2 = tf2(vec2i(cw, rw), s + 4u);
  let ex = min(fx, 1.0 - fx) * f32(per.y) / f32(cols); let ey = min(fy, 1.0 - fy);
  // each course leans back a little, so its foot stands proud
  let h = (id.x - 0.5) * 0.8 + (id2.x - 0.5) * 0.25 + (fx - 0.5) * (id.y - 0.5) * 1.6 + (fy - 0.5) * (id2.y - 0.35) * 1.1;
  let bev = 1.0 - smoothstep(0.0, 0.12, min(ex, ey));
  return vec4f(h - bev * 0.25, id.y, ex, ey);
}
fn mHero(uv: vec2f) -> M {
  // Close-range bedded rock. Relief carries the look; albedo stays quiet apart from grain and partings.
  let s = 1300u;
  let w = vec2f(fb(uv, 4, 3, s), fb(uv, 4, 3, s + 50u));
  let w2 = vec2f(fb(uv, 20, 3, s + 5u), fb(uv, 20, 3, s + 6u));
  let q = uv + w * 0.045 + w2 * 0.012;
  let a = strata(q, vec2i(5, 6), s + 11u, 0.55);
  let b = facets(q + 0.37, vec2i(9, 13), s + 12u, 1.3);
  let c = facets(q + 0.11, vec2i(26, 36), s + 13u, 1.5);
  let mA = 0.4 + 0.6 * smoothstep(-0.25, 0.2, fb(uv, 3, 3, s + 20u));
  let mB = 0.3 + 0.7 * smoothstep(-0.2, 0.25, fb(uv, 4, 3, s + 21u));
  let mC = 0.35 + 0.65 * smoothstep(-0.2, 0.3, fb(uv, 7, 3, s + 22u));
  let lam = fba(q, vec2i(4, 64), 2, s + 4u);
  let lamM = smoothstep(0.05, 0.35, fba(uv, vec2i(3, 6), 2, s + 7u));
  let sharp = rg(q, vec2i(7, 9), 6, s + 40u);
  let rough = fba(q, vec2i(20, 26), 5, s + 41u);
  let grain = fb(uv, 128, 2, s + 30u);
  let spk = tf(vec2i(uv * 512.0), s + 31u) - 0.5;
  let brk = smoothstep(0.0, 0.25, fb(uv, 6, 3, s + 23u));
  let brk2 = smoothstep(0.0, 0.25, fba(uv, vec2i(5, 8), 2, s + 24u));
  let k1 = (1.0 - smoothstep(0.0, 0.025, a.z)) * brk;
  let k2 = (1.0 - smoothstep(0.0, 0.025, a.w)) * brk2 * mA;
  let k3 = (1.0 - smoothstep(0.0, 0.05, b.z)) * mB * brk;
  let h = 0.5 + a.x * 0.32 * mA + b.x * 0.2 * mB + c.x * 0.08 * mC + (sharp - 0.6) * 0.32 + rough * 0.12 + lam * 0.05 * lamM + grain * 0.04 - k1 * 0.12 - k2 * 0.1 - k3 * 0.05;
  let tone = 0.48 + (a.y - 0.5) * 0.1 * mA + (b.y - 0.5) * 0.08 * mB + (c.y - 0.5) * 0.05 * mC
    + lam * 0.06 * lamM + grain * 0.1 + spk * 0.04 + (sharp - 0.6) * 0.18 + rough * 0.06 + (h - 0.5) * 0.25;
  let hue = sat(0.5 + (a.y - 0.5) * 0.5 + lam);
  var col = vec3f(tone) * mix(vec3f(0.985, 1.0, 1.02), vec3f(1.03, 1.0, 0.965), hue);
  col *= 1.0 - k1 * 0.25 - k2 * 0.2 - k3 * 0.12;
  return M(col, h, 0.8 + grain * 0.12 + (b.y - 0.5) * 0.1);
}
fn mGrass(uv: vec2f) -> M {
  let clump = fb(uv, 6, 4, 101u);
  let a = strokes(uv, 48, 102u, 1.2, 0.14, 3, 0.0);
  let b = strokes(uv + 0.5, 29, 103u, 1.3, 0.1, 2, 0.0);
  let st = select(a, b, b.x > a.x);
  let h = 0.25 + clump * 0.3 + st.x * 0.6;
  let tone = 0.31 + st.x * 0.32 + clump * 0.16 + (st.y - 0.5) * 0.12;
  let dry = smoothstep(0.7, 1.0, st.y) * 0.6 + sat(fb(uv, 5, 3, 104u) * 2.0) * 0.3;
  return M(vec3f(tone) * mix(vec3f(0.95, 1.03, 0.95), vec3f(1.2, 1.02, 0.75), dry), h, 0.85);
}
fn mHeather(uv: vec2f) -> M {
  let w = vec2f(fb(uv, 8, 3, 201u), fb(uv, 8, 3, 202u)) * 0.04;
  let v = vor(uv + w, vec2i(9), 203u, 1.0);
  let v2 = vor(uv + w, vec2i(48), 204u, 1.0);
  let twig = strokes(uv, 48, 205u, 1.0, 0.2, 2, 0.0);
  let mound = sat(1.0 - v.d1 * 1.5) ;
  let h = mound * 0.6 * (0.6 + 0.4 * v.id) + (1.0 - v2.d1) * 0.2 + twig.x * 0.25 + fb(uv, 32, 3, 206u) * 0.1;
  let tone = 0.25 + h * 0.55 + (v2.id - 0.5) * 0.2;
  // g channel carries where flowers sit
  let fl = step(0.45, v2.id2) * sat(1.0 - v2.d1 * 2.2) * smoothstep(0.2, 0.6, mound + v.id * 0.3);
  return M(vec3f(tone, fl, v.id), h, 0.9);
}
fn mBracken(uv: vec2f) -> M {
  // fronds: long strokes with side leaflets
  var best = 0.0; var id = 0.0;
  let per = 11; let p = uv * f32(per); let i = vec2i(floor(p)); let f = fract(p);
  for (var l = 0; l < 3; l++) { for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2i(x, y); let w = wr(i + g, vec2i(per)); let sd = 301u + u32(l) * 17u;
    let o = tf2(w, sd); let r = tf2(w, sd + 3u); let a = r.x * 6.2831; let d = vec2f(cos(a), sin(a));
    let q = f - (vec2f(g) + o); let t = dot(q, d) / 1.1 + 0.5; let n = abs(dot(q, vec2f(-d.y, d.x)));
    if (t > 0.0 && t < 1.0) {
      let wd = 0.42 * sin(3.14159 * pow(t, 0.7));
      let pin = 0.5 + 0.5 * sin((t * 1.1 - n * 0.6) * 70.0);
      if (n < wd * (0.55 + 0.45 * pin)) { let h = 0.3 + r.y * 0.5 + (1.0 - n / max(wd, 1e-3)) * 0.15 + pin * 0.08; if (h > best) { best = h; id = tf(w, sd + 9u); } }
    }
  } } }
  let under = fb(uv, 16, 4, 310u);
  let tone = select(0.3 + under * 0.1, 0.36 + best * 0.24 + (id - 0.5) * 0.12, best > 0.0) + under * 0.08;
  return M(vec3f(tone) * mix(vec3f(1.0), vec3f(1.08, 0.97, 0.9), id), max(best * 0.8, 0.2 + under * 0.1), 0.8);
}
fn mSoil(uv: vec2f) -> M {
  let w = vec2f(fb(uv, 4, 3, 401u), fb(uv, 4, 3, 402u)) * 0.1;
  let n = fb(uv + w, 6, 6, 403u);
  let v = vor(uv + w * 0.3, vec2i(20), 404u, 1.0);
  let clod = sat(1.0 - v.d1 * 1.6) * step(0.5, v.id);
  let fib = strokes(uv, 36, 405u, 1.2, 0.08, 1, 0.0);
  let h = 0.5 + n * 0.6 + clod * 0.2 + fib.x * 0.1;
  let tone = 0.5 + n * 0.35 + clod * 0.1 + fib.x * 0.25;
  return M(vec3f(tone), h, 0.75 + n * 0.3);
}
fn mStones(uv: vec2f, per: i32, s: u32, round_: f32) -> M {
  var h = 0.1 + fb(uv, 32, 3, s) * 0.1; var tone = 0.25; var hue = 0.5;
  for (var l = 0; l < 3; l++) {
    let pr = per * (1 + l) ; let sd = s + u32(l) * 31u;
    let w = vec2f(fb(uv, 8, 2, sd + 1u), fb(uv, 8, 2, sd + 2u)) * (0.3 / f32(pr)) * (1.0 - round_ * 0.7);
    let e = vorEdge(uv + w, vec2i(pr), sd);
    let v = vor(uv + w, vec2i(pr), sd, 0.9);
    let keep = step(f32(l) * 0.25, fract(e.y * 7.31));
    let dome = mix(sat(e.x * 4.0) * 0.7 + dot(e.zw, (tf2(vec2i(i32(e.y * 991.0), 1), sd) - 0.5)) * 0.8, sqrt(sat(1.0 - v.d1 * v.d1 * 3.2)), round_);
    let hh = (dome * (0.55 + 0.45 * e.y)) * (1.0 - f32(l) * 0.28) * keep + 0.05;
    if (hh > h && dome > 0.02) { h = hh; tone = 0.35 + fract(e.y * 13.7) * 0.35; hue = fract(e.y * 3.3); }
  }
  let g = fb(uv, 64, 3, s + 9u);
  h += g * 0.05;
  let c = vec3f(tone + g * 0.12) * mix(vec3f(0.95, 0.98, 1.03), vec3f(1.08, 1.0, 0.9), hue);
  return M(c, h, 0.7 + g * 0.2);
}
fn mPath(uv: vec2f) -> M {
  let n = fb(uv, 5, 6, 601u);
  let v = vor(uv, vec2i(40), 602u, 1.0);
  let v2 = vor(uv, vec2i(14), 603u, 1.0);
  let peb = sqrt(sat(1.0 - v.d1 * v.d1 * 9.0)) * step(0.55, v.id);
  let peb2 = sqrt(sat(1.0 - v2.d1 * v2.d1 * 10.0)) * step(0.8, v2.id);
  let g = fb(uv, 96, 2, 604u);
  let h = 0.4 + n * 0.35 + peb * 0.25 + peb2 * 0.4 + g * 0.08;
  var tone = 0.48 + n * 0.25 + g * 0.12;
  tone = mix(tone, 0.4 + v.id2 * 0.35, sat(peb * 3.0)); tone = mix(tone, 0.45 + v2.id2 * 0.3, sat(peb2 * 3.0));
  return M(vec3f(tone) * mix(vec3f(1.04, 1.0, 0.95), vec3f(0.97, 0.99, 1.02), sat((peb + peb2) * 3.0)), h, 0.85);
}
fn mLitter(uv: vec2f) -> M {
  let a = strokes(uv, 14, 701u, 0.75, 0.42, 3, 0.0);
  let b = strokes(uv, 30, 702u, 1.3, 0.07, 2, 0.0);
  let n = fb(uv, 8, 5, 703u);
  let h = 0.2 + n * 0.2 + a.x * 0.5 + b.x * 0.3;
  let tone = 0.3 + a.x * 0.35 + n * 0.15 + b.x * 0.2;
  return M(vec3f(tone, a.y, select(0.0, 1.0, a.x > 0.0)), h, 0.8);
}
fn mSnow(uv: vec2f) -> M {
  let w = vec2f(fb(uv, 3, 3, 801u), fb(uv, 3, 3, 802u)) * 0.15;
  let d = rg(uv + w, vec2i(3, 6), 5, 803u);
  let n = fb(uv, 8, 5, 804u);
  let sp = tf(vec2i(uv * 1024.0), 805u);
  return M(vec3f(0.5 + n * 0.05), 0.5 + (d - 0.5) * 0.5 + n * 0.3, select(0.6, 0.15, sp > 0.995));
}
fn mCrag(uv: vec2f) -> M {
  // mountainside seen from afar: broken crag bands split by gullies. r tone, g ledge (turf), b gully
  let w = vec2f(fb(uv, 3, 4, 1101u), fb(uv, 3, 4, 1102u));
  let q = uv + w * 0.08 + vec2f(fb(uv, 12, 2, 1109u), fb(uv, 12, 2, 1110u)) * 0.012;
  let a = facets(q, vec2i(6, 10), 1103u, 1.0);
  let b = facets(q + 0.21, vec2i(13, 22), 1104u, 1.2);
  let band = smoothstep(-0.15, 0.2, fba(q, vec2i(4, 6), 4, 1105u));
  // gullies run down the face (along v)
  let gq = uv + vec2f(w.x * 0.05, 0.0);
  let g1 = rg(gq, vec2i(12, 2), 4, 1106u);
  let gully = smoothstep(0.6, 0.9, g1);
  let lump = fb(q, 8, 5, 1107u);
  let rough = rg(q, vec2i(10, 8), 5, 1108u);
  let crack = 1.0 - smoothstep(0.0, 0.06, a.z);
  let k = 0.4 + 0.6 * band;
  let h = 0.45 + a.x * 0.45 * k + b.x * 0.2 + lump * 0.25 + (rough - 0.6) * 0.45 - gully * 0.3 - crack * 0.12 * k;
  let tone = 0.45 + (a.y - 0.5) * 0.22 * k + (b.y - 0.5) * 0.14 + lump * 0.25 + (rough - 0.6) * 0.3 - gully * 0.15 - crack * 0.1 * k;
  let ledge = sat((1.0 - band) * 0.7 + gully * 0.5 + lump * 0.8 + (b.y - 0.5) * 0.4 - 0.1);
  return M(vec3f(tone, ledge, gully), h, 0.85);
}
fn mMacro(uv: vec2f) -> M {
  // large-scale breakup for distant slopes: r = streaks/runnels, g = clumps, b = outcrops
  let w = vec2f(fb(uv, 4, 4, 901u), fb(uv, 4, 4, 902u)) * 0.06;
  let r1 = rg(uv + w, vec2i(8), 6, 903u);
  let v = vor(uv + w, vec2i(24), 904u, 1.0);
  let clump = sat(1.0 - v.d1 * 1.3) * 0.3 * v.id + fb(uv + w, 16, 5, 905u) * 0.9 + 0.3;
  let outc = sat(fb(uv + w, 6, 6, 906u) * 1.6 + 0.5);
  return M(vec3f(sat((r1 - 0.5) * 2.2 + 0.5), sat(clump), outc), r1 * 0.6 + clump * 0.4, 0.8);
}

`;
// one pipeline per material, carrying only the code it needs: these compile in parallel far faster than one large kernel
const PARTS = LIB.split(/(?=\nfn )/);
const GEN = (l) => {
  const fn = EVAL[l].slice(0, EVAL[l].indexOf('('));
  const need = { mRock: ['facets'], mCrag: ['facets'], mHero: ['strata', 'facets'], mGrass: ['strokes'], mHeather: ['strokes'], mSoil: ['strokes'], mLitter: ['strokes'] }[fn] || [];
  const body = PARTS.filter((p, i) => i === 0 || [fn, ...need].some((n) => p.startsWith('\nfn ' + n + '('))).join('');
  return TNOISE + body + /* wgsl */`
@group(0) @binding(0) var<uniform> U: vec4u;
@group(0) @binding(1) var oA: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(2) var<storage, read_write> HB: array<vec2f>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let N = U.x; if (id.x >= N || id.y >= N) { return; }
  let uv = (vec2f(id.xy) + 0.5) / f32(N); let m = ${EVAL[l]};
  let h = sat(m.h);
  textureStore(oA, id.xy, vec4f(clamp(m.c, vec3f(0.0), vec3f(1.0)), h));
  HB[id.y * N + id.x] = vec2f(h, sat(m.r));
}`;
};

const NORM = /* wgsl */`
@group(0) @binding(0) var<uniform> U: vec4f;
@group(0) @binding(1) var<storage, read> HB: array<vec2f>;
@group(0) @binding(2) var oB: texture_storage_2d<rgba8unorm, write>;
fn H(p: vec2i, n: i32) -> f32 { let q = (p + n) % n; return HB[q.y * n + q.x].x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = i32(U.x); let p = vec2i(id.xy); if (p.x >= n || p.y >= n) { return; }
  let h = H(p, n);
  let dx = (H(p + vec2i(1, 0), n) - H(p - vec2i(1, 0), n)) + 0.5 * (H(p + vec2i(2, 0), n) - H(p - vec2i(2, 0), n)) * 0.5;
  let dy = (H(p + vec2i(0, 1), n) - H(p - vec2i(0, 1), n)) + 0.5 * (H(p + vec2i(0, 2), n) - H(p - vec2i(0, 2), n)) * 0.5;
  let nn = normalize(vec3f(-dx * U.y, -dy * U.y, 1.0));
  var occ = 0.0;
  for (var k = 0; k < 8; k++) { let a = f32(k) * 0.785398; let d = vec2f(cos(a), sin(a));
    var m = 0.0; for (var s = 1; s <= 4; s++) { let r = f32(s * s * 3); m = max(m, (H(p + vec2i(d * r), n) - h) / (f32(s) * 0.6)); } occ += m; }
  let ao = clamp(1.0 - occ / 8.0 * 2.5, 0.0, 1.0);
  textureStore(oB, p, vec4f(nn.xy * 0.5 + 0.5, HB[p.y * n + p.x].y, ao));
}`;

const NOISE = TNOISE + /* wgsl */`
@group(0) @binding(0) var o: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = (vec2f(id.xy) + 0.5) / 512.0;
  let r = sat(fb(uv, 4, 7, 1u) * 1.25 + 0.5); let g = sat(fb(uv, 4, 7, 77u) * 1.25 + 0.5);
  let v = vor(uv, vec2i(16), 5u, 1.0);
  let a = sat(fb(uv, 32, 3, 9u) * 1.3 + 0.5);
  textureStore(o, id.xy, vec4f(r, g, sat(v.d1 * 1.1), a));
}`;

/** With `background`, the textures are returned at once and filled when their kernels have compiled. */
export async function generateTextures(gpu, N = 1024, background) {
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC;
  const mk = (label, n, l) => gpu.createTexture({ label, size: [n, n, l], format: 'rgba8unorm', mipLevelCount: mipCount(n), usage });
  const A = mk('land.matA', N, COUNT), B = mk('land.matB', N, COUNT), noise = mk('land.noise', 512, 1);
  const fill = (async () => {
  const [pn, pz, ...pg] = await Promise.all([gpu.compute('land.texnorm', NORM), gpu.compute('land.noisegen', NOISE), ...EVAL.map((_, l) => gpu.compute('land.texgen' + l, GEN(l)))]);
  if (pg.some((p) => !p) || !pn || !pz) throw new Error('terrain texture generation failed to compile');
  const hb = gpu.createBuffer({ label: 'land.hb', size: N * N * 8, usage: GPUBufferUsage.STORAGE });
  const strength = [15, 13, 7, 8, 6, 8, 12, 10, 8, 9, 5, 12, 20, 18];
  const tmp = [];
  const enc = gpu.device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(pz); pass.setBindGroup(0, gpu.bindGroup(pz, [noise.createView({ dimension: '2d', mipLevelCount: 1 })])); pass.dispatchWorkgroups(64, 64);
  for (let l = 0; l < COUNT; l++) {
    const u1 = gpu.createBuffer({ data: new Uint32Array([N, l, 0, 0]), usage: GPUBufferUsage.UNIFORM });
    const u2 = gpu.createBuffer({ data: new Float32Array([N, (strength[l] * N) / 1024, 0, 0]), usage: GPUBufferUsage.UNIFORM });
    tmp.push(u1, u2);
    const va = A.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, mipLevelCount: 1 });
    const vb = B.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, mipLevelCount: 1 });
    pass.setPipeline(pg[l]); pass.setBindGroup(0, gpu.bindGroup(pg[l], [u1, va, hb])); pass.dispatchWorkgroups(N / 8, N / 8);
    pass.setPipeline(pn); pass.setBindGroup(0, gpu.bindGroup(pn, [u2, hb, vb])); pass.dispatchWorkgroups(N / 8, N / 8);
  }
  pass.end();
  gpu.device.queue.submit([enc.finish()]);
  await Promise.all([genMips(gpu, A), genMips(gpu, B), genMips(gpu, noise)]);
  hb.destroy(); tmp.forEach((b) => b.destroy());
  })();
  if (background) background(fill); else await fill;
  return { A, B, noise, viewA: A.createView({ dimension: '2d-array' }), viewB: B.createView({ dimension: '2d-array' }), count: COUNT };
}
