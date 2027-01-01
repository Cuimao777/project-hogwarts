// Data-driven relief sculptor. The CPU emits a list of soft primitives per sitter; the GPU
// evaluates them front-to-back as a height field, lights that field, and hands it to the brush pass.
import { PAINT_COMMON } from './common.js';
import { HEAD_WGSL } from './headmodel.js';

export const PRIM_VEC4 = 6;
// op codes
export const OP = { ADD: 0, SUB: 1, BUMP: 2, PAINT: 3, CUT: 4 };
export const SH = { ELL: 0, CAP: 1, BOX: 2, HEAD: 3 };
// texture classes
export const TX = { SKIN: 0, HAIR: 1, CLOTH: 2, METAL: 3, LINEN: 4, FUR: 5, EYE: 6, GOLD: 7, BROCADE: 8, GLOW: 9, PLAIN: 10, RUFF: 11, MAIL: 12, CURL: 13, LIPS: 14 };

export const SCULPT_WGSL = PAINT_COMMON + /* wgsl */`
struct Prim { a: vec4f, b: vec4f, c: vec4f, col: vec4f, m: vec4f, e: vec4f };
// a: xyz centre (or start), w = shape + op*8
// b: radii (ell/box) or end xyz + r1 (cap) ; for cap r0 in e.x
// c: rotation quaternion-ish: we store 2D rot (c.x), tilt (c.y), blend k (c.z), depth scale / amount (c.w)
// col: rgb, w = paint strength
// m: x tex class, y spec, z sss, w detail
// e: x r0 (cap) / corner, y tex scale or param, z group mask, w seed
@group(0) @binding(0) var<storage, read> prims: array<Prim>;
struct Job { range: vec4u, win: vec4f, cell: vec4f, grid: vec4f };
@group(0) @binding(1) var<storage, read> ranges: array<vec4u>;
@group(0) @binding(2) var<uniform> job: Job;

struct VOut { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) id: u32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  var cs = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(1, 1), vec2f(0, 0), vec2f(1, 1), vec2f(0, 1));
  let c = cs[vi];
  let cols = u32(job.grid.y); let rows = u32(job.grid.z);
  let cell = vec2f(f32(ii % cols), f32(ii / cols));
  let g = (cell + c) / vec2f(f32(cols), f32(rows));
  var o: VOut; o.pos = vec4f(g.x * 2.0 - 1.0, 1.0 - g.y * 2.0, 0, 1); o.uv = c; o.id = ii + u32(job.grid.x);
  return o;
}
struct G { @location(0) alb: vec4f, @location(1) geo: vec4f, @location(2) mat: vec4f };
` + HEAD_WGSL + /* wgsl */`

// returns (front z, back z, signed 2D distance (neg inside), param along)
fn evalShape(P: Prim, p: vec2f, shape: u32) -> vec4f {
  if (shape == 1u) {
    let a = P.a.xy; let b = P.b.xy; let ba = b - a;
    let t = sat(dot(p - a, ba) / max(dot(ba, ba), 1e-6));
    let c = a + ba * t; let r = mix(P.e.x, P.b.w, t);
    let d = length(p - c);
    let zc = mix(P.a.z, P.b.z, t);
    let q = d / max(r, 1e-4);
    let hz = r * P.c.w * sqrt(max(1.0 - q * q, 0.0)) - max(q - 1.0, 0.0) * r;
    return vec4f(zc + hz, zc - hz, d - r, t);
  }
  let l = rot(-P.c.x) * (p - P.a.xy);
  let r = P.b.xy;
  var q: f32; var dist: f32;
  if (shape == 2u) {
    let k = max(P.e.x, 2.0);
    let u = abs(l) / r;
    q = pow(pow(u.x, k) + pow(u.y, k), 1.0 / k);
    dist = (q - 1.0) * min(r.x, r.y);
  } else {
    q = length(l / r); dist = (q - 1.0) * min(r.x, r.y);
  }
  var prof = sqrt(max(1.0 - q * q, 0.0));
  if (shape == 2u) { prof = sqrt(max(1.0 - pow(q, 4.0), 0.0)); }
  let hz = P.b.z * prof - max(q - 1.0, 0.0) * P.b.z;
  let zc = P.a.z + l.y * P.c.y + l.x * P.b.w;
  return vec4f(zc + hz, zc - hz, dist, q);
}

fn smaxw(a: f32, b: f32, k: f32) -> vec2f { // value, weight of b
  let h = sat(0.5 + 0.5 * (b - a) / max(k, 1e-4));
  return vec2f(mix(a, b, h) + k * h * (1.0 - h), h);
}

fn texMod(cls: u32, p: vec2f, P: Prim, t: f32, shape: u32) -> vec3f { // x albedo mul, y height offset, z accent
  let sd = P.e.w;
  var along = vec2f(0, 1); var across = p.x; var al = p.y;
  if (shape == 1u) { along = normalize(P.b.xy - P.a.xy + vec2f(1e-5, 0)); let n = vec2f(-along.y, along.x); across = dot(p - P.a.xy, n); al = dot(p - P.a.xy, along); }
  else { let l = rot(-P.c.x) * (p - P.a.xy); across = l.x; al = l.y; if (P.e.y < 0.0) { across = atan2(l.x, l.y + 1.5) * 1.2; al = length(l - vec2f(0, -1.5)); } }
  let sc = abs(P.e.y);
  switch (cls) {
    case 0u: { let n = fbm(p * 5.0 + sd, 2); return vec3f(0.95 + 0.1 * n, 0.0, 0.0); }
    case 1u: {
      let w = across + (vn2(vec2f(al * 1.5, across * 2.0) + sd) - 0.5) * 0.12;
      let s1 = vn2(vec2f(w * 38.0, al * 2.0) + sd); let s2 = vn2(vec2f(w * 11.0, al * 1.2) + sd * 2.0);
      return vec3f(0.62 + 0.5 * s1 + 0.35 * (s2 - 0.5), (s2 - 0.5) * 0.05 + (s1 - 0.5) * 0.012, 0.0);
    }
    case 13u: {
      let n = vn2(p * 9.0 + sd); let n2 = vn2(p * 22.0 + sd + n * 2.0);
      return vec3f(0.6 + 0.6 * n * (0.6 + 0.6 * n2), (n - 0.5) * 0.12, 0.0);
    }
    case 2u, 8u: {
      let w = p.x * 2.2 + fbm(p * 0.9 + sd, 3) * 2.5;
      let fold = sin(w * 2.4 + p.y * 0.6) * 0.5 + sin(w * 5.1 - p.y) * 0.2;
      let n = fbm(p * 6.0 + sd, 2);
      var acc = 0.0;
      if (cls == 8u) {
        let k = i32(sc);
        let uv = p * 1.5;
        if (k == 1) { let c = fract(uv + vec2f(0.5 * floor(uv.y), 0.0)) - 0.5; let a = atan2(c.y, c.x); let r = length(c * vec2f(1.3, 1.0));
          acc = smoothstep(0.04, 0.0, abs(r - 0.3 - 0.06 * cos(a * 4.0)) - 0.03) + smoothstep(0.16, 0.1, r - 0.05 * cos(a * 6.0)); }
        else if (k == 2) { acc = smoothstep(0.6, 0.8, sin(p.x * 16.0)) * 0.7; }
        else if (k == 3) { let c = p * 2.0; let i = floor(c); let f = fract(c) - 0.5 - (h22(i) - 0.5) * 0.5; let a = atan2(f.y, f.x); acc = smoothstep(0.03, 0.0, length(f) - 0.09 - 0.06 * cos(a * 5.0)); }
        else if (k == 4) { let c = abs(fract(rot(0.785) * p * 2.2) - 0.5); acc = smoothstep(0.05, 0.0, min(c.x, c.y)) * 0.6; }
        else { let c = fract(p * 3.5 + vec2f(0.5 * floor(p.y * 3.5), 0.0)) - 0.5; acc = smoothstep(0.14, 0.08, length(c)); }
      }
      let fa = select(sc, 1.0, cls == 8u);
      return vec3f(0.86 + 0.28 * n, fold * 0.07 * fa, sat(acc));
    }
    case 3u: { let n = fbm(p * 3.0 + sd, 3); return vec3f(0.85 + 0.3 * n, (n - 0.5) * 0.03, 0.0); }
    case 4u: { let n = vn2(p * 30.0); let f = sin(p.x * 9.0 + vn2(p * 2.0) * 4.0); return vec3f(0.93 + 0.1 * n, f * 0.03 * sc, 0.0); }
    case 5u: { let n = vn2(vec2f(p.x * 26.0, p.y * 9.0) + sd + vn2(p * 4.0) * 3.0); let n2 = vn2(p * 6.0 + sd); return vec3f(0.55 + 0.7 * n * (0.7 + 0.5 * n2), (n2 - 0.5) * 0.1 + (n - 0.5) * 0.04, step(0.5, sc) * step(0.72, vn2(p * vec2f(5.0, 3.0) + 3.0))); }
    case 7u: { let n = vn2(p * 25.0 + sd); return vec3f(0.75 + 0.5 * n, (n - 0.5) * 0.02, 0.0); }
    case 11u: { let l = p - P.a.xy; let a = atan2(l.y * 2.2, l.x); let f = sin(a * 46.0); return vec3f(0.8 + 0.2 * f, f * 0.06, 0.0); }
    case 12u: { let c = fract(p * vec2f(14.0, 16.0) + vec2f(0.5 * floor(p.y * 16.0), 0.0)) - 0.5; let r = smoothstep(0.12, 0.0, abs(length(c) - 0.32)); return vec3f(0.5 + 0.7 * r, r * 0.02, 0.0); }
    case 9u: { let n = fbm(p * 4.0 + sd, 3); return vec3f(0.5 + n, 0.0, 0.0); }
    default: { return vec3f(1.0, 0.0, 0.0); }
  }
}

@fragment fn fs(i: VOut) -> G {
  let rg = ranges[i.id];
  let w = job.win;
  let p = vec2f(w.x + (i.uv.x * 2.0 - 1.0) * w.z, w.y + (1.0 - i.uv.y * 2.0) * w.w);
  let px = job.cell.x;
  var h = -50.0; var cov = 0.0;
  var alb = vec3f(0); var mat = vec4f(0); var grp = 0.0; var nrm = vec2f(0); var hasN = 0.0;
  for (var k = rg.x; k < rg.x + rg.y; k++) {
    let A = prims[k].a; let B = prims[k].b;
    let code = u32(A.w); let shape = code & 7u; let op = code >> 3u;
    if (shape == 3u) {
      let P = prims[k]; let Q = prims[k + 1u]; let R2 = prims[k + 2u];
      k += 2u;
      hp.yaw = P.b.x; hp.w = P.b.z; hp.jaw = P.b.w;
      hp.fat = P.c.x; hp.fem = P.c.y; hp.age = P.c.z; hp.noseL = P.c.w;
      hp.noseW = P.e.x; hp.chin = P.e.y; hp.brow = P.e.z; hp.cheek = P.e.w;
      hp.hair = i32(P.m.x); hp.beard = i32(P.m.y); hp.hat = i32(P.m.z); hp.seed = P.m.w; hp.recede = P.b.y; hp.tilt = P.col.w;
      let r = traceHead(p - A.xy, px);
      if (r.cov <= 0.0) { continue; }
      let z = r.z + A.z;
      if (h < -40.0 || z > h) {
        var col = P.col.rgb; var mt = vec4f(0.0, 0.08, 1.0, 1.0); var g = 1.0;
        let lp = r.lp; let m = i32(r.m);
        let az = atan2(lp.x, lp.z + 0.1);
        if (m == 0) { let fc = facePaint(lp, P.col.rgb, Q); col = fc.rgb; if (fc.a > 0.5) { mt = vec4f(6.0, 0.0, 0.2, 1.0); } }
        else if (m == 1) {
          var st = vn3(vec3f(az * 45.0, lp.y * 2.5 - abs(lp.x) * 2.0, 1.0) + hp.seed) * 0.6 + locks(lp, 7.0) * 0.4;
          if (hp.hair == 6) { st = vn3(lp * 16.0) * 0.5 + vn3(lp * 6.5 + hp.seed) * 0.5; }
          if (hp.hair == 7 || hp.hair == 8 || hp.hair == 10) { st = vn3(vec3f(lp.x * 2.0, (lp.y - abs(lp.x) * 0.7) * 50.0, lp.z * 30.0)); if (lp.y < -0.4) { st = vn3(lp * vec3f(40.0, 6.0, 40.0)); } }
          col = Q.m.rgb * (0.55 + 0.9 * st); mt = vec4f(1.0, 0.14, 0.2, 0.55); g = 2.0;
        } else if (m == 2) {
          let st = vn3(vec3f(lp.x * 45.0 + lp.y * 3.0 * sign(lp.x), lp.y * 3.0, lp.z * 20.0)) * 0.65 + vn3(lp * vec3f(8.0, 2.0, 8.0)) * 0.35;
          col = mix(Q.m.rgb, vec3f(0.42, 0.40, 0.37), Q.m.w) * (0.55 + 0.9 * st); mt = vec4f(1.0, 0.08, 0.2, 0.6); g = 2.0;
        } else if (m == 3) {
          col = R2.a.rgb * (0.8 + 0.4 * fbm(lp.xy * 4.0 + lp.z * 2.0 + hp.seed, 3)); mt = vec4f(2.0, 0.06, 0.0, 0.4); g = 4.0;
          if (R2.a.w > 0.5) { let c = lp.xy * 3.0 + lp.z; let i2 = floor(c); let ff = fract(c) - 0.5 - (h22(i2) - 0.5) * 0.5; let a2 = atan2(ff.y, ff.x);
            col = mix(col, vec3f(0.6, 0.45, 0.2), 0.7 * smoothstep(0.03, 0.0, length(ff) - 0.08 - 0.06 * cos(a2 * 5.0))); }
          if ((hp.hat == 6 || hp.hat == 7) && lp.z < 0.3 && abs(lp.x) < 0.75) { col *= 0.35; }
        }
        else if (m == 4) { col = R2.b.rgb * (0.8 + 0.4 * vn3(lp * 20.0)); mt = vec4f(2.0, 0.2, 0.0, 0.5); g = 4.0; }
        else if (m == 5) { col = vec3f(0.75, 0.52, 0.2) * (0.8 + 0.4 * vn3(lp * 25.0)); mt = vec4f(7.0, 0.8, 0.0, 0.8); g = 5.0; }
        else if (m == 6) { col = vec3f(0.16, 0.10, 0.06) * (0.5 + vn3(lp * vec3f(30.0, 12.0, 30.0))); mt = vec4f(5.0, 0.03, 0.0, 0.4); g = 5.0; }
        else if (m == 7) { col = R2.c.rgb * (0.75 + 0.4 * vn3(lp * vec3f(10.0, 30.0, 10.0))); mt = vec4f(4.0, 0.05, 0.3, 0.4); g = 5.0; }
        else { col = Q.e.rgb; mt = vec4f(10.0, 1.0, 0.5, 1.0); g = 5.0; }
        let cw = select(r.cov, 1.0, h < -40.0);
        alb = mix(alb, col, cw); h = z; grp = g; mat = mt; nrm = r.n.xy; hasN = 1.0;
      }
      cov = max(cov, r.cov);
      continue;
    }
    // quick reject
    let bb = prims[k].c.z;
    if (shape == 1u) {
      let r = max(B.w, prims[k].e.x) + bb + 0.05;
      if (any(p < min(A.xy, B.xy) - r) || any(p > max(A.xy, B.xy) + r)) { continue; }
    } else {
      let r = max(B.x, B.y) * select(1.0, 1.42, shape == 2u) + bb + 0.05;
      if (any(abs(p - A.xy) > vec2f(r))) { continue; }
    }
    let P = prims[k];
    let s = evalShape(P, p, shape);
    let kk = P.c.z;
    if (op == 0u) {
      let c = sat(0.5 - s.z / (px * 1.5));
      if (s.z > max(kk, px * 2.0)) { continue; }
      let cls = u32(P.m.x);
      var tm = vec3f(1, 0, 0);
      if (s.z < px * 2.0) { tm = texMod(cls, p, P, s.w, shape); }
      let z = s.x + tm.y;
      var col = P.col.rgb * tm.x;
      if (tm.z > 0.0) { col = mix(col, select(vec3f(0.55, 0.40, 0.18) * (0.6 + 0.6 * tm.x), vec3f(0.03), cls == 5u), tm.z * P.col.w); }
      if (h < -40.0) {
        if (c <= 0.0) { continue; }
        h = z; alb = col; mat = P.m; grp = P.e.z; cov = c;
      } else {
        let r = smaxw(h, z, max(kk, 0.002));
        let same = grp == P.e.z;
        if (!same && s.z > 0.0) { continue; }
        h = r.x;
        var cw = select(smoothstep(0.4, 0.6, r.y) * c, smoothstep(0.25, 0.75, r.y), same);
        if (cov < 0.5 && c > cov) { cw = max(cw, step(0.5, r.y)); }
        alb = mix(alb, col, cw);
        if (cw > 0.5) { mat = P.m; grp = P.e.z; hasN = 0.0; }
        cov = max(cov, c);
      }
    } else if (h > -40.0) {
      let gm = P.e.z;
      if (gm >= 0.0 && gm != grp) { continue; }
      if (op == 1u) { // carve: push surface back to the rear of the shape
        if (s.z < kk) { let r = smaxw(-h, -s.y, max(kk, 0.002)); if (s.x > h - kk) { h = -r.x; alb = mix(alb, alb * P.col.rgb, r.y * P.col.w); } }
      } else if (op == 2u) { // soft displacement + tint. P.b.z (ell) or P.c.w holds amount via A.z
        var f = 0.0;
        if (shape == 1u) { let a = A.xy; let ba = B.xy - a; let t = sat(dot(p - a, ba) / max(dot(ba, ba), 1e-6)); let r = mix(P.e.x, B.w, t); let d = length(p - a - ba * t) / r; f = exp(-d * d * 2.5) * (1.0 - P.c.y * abs(t * 2.0 - 1.0)); }
        else { f = exp(-s.w * s.w * 2.5); }
        h += A.z * f;
        alb = mix(alb, alb * P.col.rgb, sat(f * P.col.w));
      } else if (op == 3u) { // paint
        let soft = max(kk, px);
        var f = sat(0.5 - s.z / soft) * P.col.w;
        if (P.e.y != 0.0 && u32(P.m.x) != 10u) { let tm = texMod(u32(P.m.x), p, P, s.w, shape); alb = mix(alb, P.col.rgb * tm.x, f); }
        else { alb = mix(alb, P.col.rgb, f); }
        if (f > 0.5 && P.m.x >= 0.0 && A.z > 0.5) { mat = P.m; }
      } else if (op == 4u) { // cut away coverage
        let f = sat(0.5 - s.z / max(kk, px * 1.5));
        cov *= 1.0 - f;
        if (cov < 0.01) { h = -50.0; cov = 0.0; }
      }
    }
  }
  var o: G;
  o.alb = vec4f(alb, cov);
  o.geo = vec4f(max(h, -20.0), select(9.0, nrm.x, hasN > 0.5), nrm.y, grp);
  o.mat = mat;
  return o;
}
`;

export const LIGHT_WGSL = PAINT_COMMON + /* wgsl */`
@group(0) @binding(0) var gAlb: texture_2d<f32>;
@group(0) @binding(1) var gGeo: texture_2d<f32>;
@group(0) @binding(2) var gMat: texture_2d<f32>;
struct Job { range: vec4u, win: vec4f, cell: vec4f, grid: vec4f };
@group(0) @binding(3) var<uniform> job: Job;
struct Lit { key: vec4f, dir: vec4f, amb: vec4f, misc: vec4f };
@group(0) @binding(4) var<storage, read> lits: array<Lit>;
struct Out { @location(0) c: vec4f, @location(1) a: vec4f };

var<private> lo: vec2i; var<private> hi: vec2i;
fn H(q: vec2i) -> f32 { return textureLoad(gGeo, clamp(q, lo, hi), 0).x; }
fn Hf(q: vec2f) -> f32 {
  let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(H(i), H(i + vec2i(1, 0)), f.x), mix(H(i + vec2i(0, 1)), H(i + vec2i(1, 1)), f.x), f.y);
}

@fragment fn fs(i: FullscreenOut) -> Out {
  var o: Out; o.c = vec4f(0); o.a = vec4f(0);
  let q = vec2i(i.pos.xy);
  let cs = vec2i(job.cell.yz);
  let cid = q / cs;
  lo = cid * cs; hi = lo + cs - 1;
  let id = u32(cid.y * i32(job.grid.y) + cid.x);
  if (id >= u32(job.grid.w)) { return o; }
  let A = textureLoad(gAlb, q, 0);
  if (A.a < 0.004) { return o; }
  let Lt = lits[id + u32(job.grid.x)];
  let M = textureLoad(gMat, q, 0);
  let px = job.cell.x;
  let h = H(q);
  let uv = (vec2f(q - lo) + 0.5) / vec2f(cs);
  let p = vec2f(job.win.x + (uv.x * 2.0 - 1.0) * job.win.z, job.win.y + (1.0 - uv.y * 2.0) * job.win.w);

  // normal, robust at depth discontinuities
  let st = max(1, i32(round(0.012 / px)));
  let fs_ = f32(st) * px;
  var hl = H(q - vec2i(st, 0)); var hr = H(q + vec2i(st, 0)); var hu = H(q - vec2i(0, st)); var hd = H(q + vec2i(0, st));
  let lim = 0.25;
  let dl = h - hl; let dr = hr - h; let du = hu - h; let dd = h - hd;
  var gx = (dl + dr) * 0.5; if (abs(dl) > lim || abs(dr) > lim) { gx = select(dr, dl, abs(dl) < abs(dr)); if (abs(gx) > lim) { gx = 0.0; } }
  var gy = (du + dd) * 0.5; if (abs(du) > lim || abs(dd) > lim) { gy = select(dd, du, abs(du) < abs(dd)); if (abs(gy) > lim) { gy = 0.0; } }
  // if one side is background, tilt outward
  if (hl < -19.0) { gx += fs_ * 1.5; } if (hr < -19.0) { gx -= fs_ * 1.5; } if (hu < -19.0) { gy -= fs_ * 1.5; } if (hd < -19.0) { gy += fs_ * 1.5; }
  var n = normalize(vec3f(-gx / fs_, -gy / fs_, 1.0));
  let G0 = textureLoad(gGeo, q, 0);
  if (G0.y < 5.0) { n = vec3f(G0.yz, sqrt(max(1.0 - dot(G0.yz, G0.yz), 0.0))); }

  let L = normalize(Lt.dir.xyz);
  // height-field shadow
  let l2 = L.xy; let ll = max(length(l2), 1e-3);
  let sdir = vec2f(l2.x, -l2.y) / ll; let rise = L.z / ll;
  var sh = 1.0;
  let fq = vec2f(q);
  var t = 0.03;
  for (var k = 0; k < 24; k++) {
    let sq = fq + sdir * (t / px);
    let hs = Hf(sq);
    let ray = h + 0.02 + t * rise;
    let dz = hs - ray;
    if (hs - h < 2.5) { sh = min(sh, sat(0.5 - dz / (0.03 + t * 0.35))); }
    t += 0.02 + t * 0.16;
    if (t > 2.5) { break; }
  }
  // ambient occlusion from horizon
  var occ = 0.0;
  for (var k = 0; k < 8; k++) {
    let a = f32(k) * 0.785398 + 0.3;
    let dv = vec2f(cos(a), sin(a));
    var m = 0.0;
    for (var j = 1; j <= 3; j++) {
      let r = 0.06 * f32(j * j);
      let hs = H(q + vec2i(dv * max(r / px, 1.0)));
      m = max(m, sat((min(hs - h, 1.5)) / (r * 1.5)));
    }
    occ += m;
  }
  let ao = sat(1.0 - occ / 8.0 * 1.1);

  let cls = u32(M.x);
  let alb = A.rgb; let spec = M.y; let sss = M.z;
  let metal = select(0.0, 1.0, cls == 3u || cls == 7u || cls == 12u);
  let V = vec3f(0, 0, 1);
  let ndl = dot(n, L);
  let fp = (p - vec2f(Lt.misc.x, Lt.misc.y)) / vec2f(2.8, 3.6);
  let fall = mix(Lt.misc.z, 1.0, exp(-dot(fp, fp) * 1.2));
  let wrap = 0.1 + 0.2 * sss;
  var dif = sat((ndl + wrap) / (1.0 + wrap));
  dif = dif * dif * (3.0 - 2.0 * dif);
  dif = pow(dif, 1.25);
  let shs = mix(1.0, sh, 0.8);
  let key = Lt.key.rgb;
  var col = alb * (1.0 - 0.8 * metal) * key * dif * shs * fall;
  let term = sat(1.0 - abs(ndl - 0.15) * 2.5);
  col += alb * vec3f(0.6, 0.22, 0.10) * sss * (term * 0.45 + (1.0 - shs) * dif * 0.4) * key * 0.3 * fall;
  let amb = Lt.amb.rgb;
  let fill = sat(dot(n, normalize(vec3f(-L.x, -0.3, 0.4))) * 0.5 + 0.5);
  col += alb * (1.0 - 0.6 * metal) * amb * (0.3 + 0.9 * fill) * ao * (0.5 + 0.5 * fall);
  let Hh = normalize(L + V);
  let gl = mix(10.0, 60.0, sat(spec));
  let sp = pow(sat(dot(n, Hh)), gl) * spec * shs * fall;
  col += key * mix(vec3f(1), alb * 1.5, metal) * sp * (0.6 + metal * 2.0);
  if (metal > 0.0) {
    let R = reflect(-V, n);
    let env = smoothstep(0.0, 0.7, R.y) * 0.6 + pow(sat(dot(R, normalize(L + vec3f(0, 0, 0.3)))), 8.0) * 2.0 + smoothstep(0.75, 0.95, sin(R.x * 4.0 + R.y * 2.0)) * 0.35;
    col += alb * (env * key * 0.3 * (0.3 + 0.7 * shs) + amb) * ao * fall;
  }
  if (cls == 2u || cls == 8u) { col += alb * key * pow(1.0 - n.z, 2.0) * 0.25 * dif * fall; } // velvet sheen
  if (cls == 9u) { col = alb * 1.6 * (0.4 + n.z * n.z); }
  col *= mix(0.55, 1.0, ao);
  // tone
  col = col / (1.0 + col * 0.6);
  col = pow(max(col, vec3f(0)), vec3f(1.0 / 2.2));
  let e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
  var a = A.a * smoothstep(0.0, 0.03, e);
  if (Lt.misc.w > 0.5) { a *= smoothstep(Lt.misc.w * -1.0 - 0.0, -Lt.misc.w + 0.9, p.y + (vn2(p * vec2f(9.0, 2.0)) - 0.5) * 0.4); }
  if (job.cell.w > 0.5) { a = A.a * smoothstep(0.0, 0.03, min(min(uv.x, 1.0 - uv.x), uv.y)); }
  o.c = vec4f(col * a, a);
  o.a = vec4f(M.w, 0, 0, 1);
  return o;
}
`;
