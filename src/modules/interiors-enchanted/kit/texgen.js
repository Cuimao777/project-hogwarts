// GPU-baked tileable material textures. Output per layer: albedo.rgb + height, and normal.xy + roughness + metal/aux.
import { mipPipeline, genMips, mipCount } from '../gpuutil.js';

export const TEX = { stone: 0, flags: 1, wood: 2, planks: 3, panel: 4, metal: 5, gilt: 6, cloth: 7, leather: 8, books: 9, rug: 10, plaster: 11, marble: 12, carving: 13, mail: 14, damask: 15, pages: 16, rubble: 17, parquet: 18, clutter: 19, script: 20, engraving: 21, straw: 22, chart: 23 };
export const TEX_SIZE = 1024;

const GEN = /* wgsl */`
const TAU = 6.2831853;
@group(0) @binding(0) var<uniform> U: vec4f;
fn sat(x: f32) -> f32 { return clamp(x, 0.0, 1.0); }
fn hh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hh2(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn wr(i: vec2f, per: vec2f) -> vec2f { return i - per * floor(i / per); }
fn pn(x: vec2f, per: vec2f) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(wr(i, per)), hh(wr(i + vec2f(1, 0), per)), u.x), mix(hh(wr(i + vec2f(0, 1), per)), hh(wr(i + vec2f(1, 1), per)), u.x), u.y);
}
fn fb(uv: vec2f, per: vec2f, o: i32) -> f32 {
  var s = 0.0; var a = 0.5; var n = 0.0; var p = per;
  for (var i = 0; i < o; i++) { s += a * pn(uv * p + f32(i) * 17.0, p); n += a; a *= 0.5; p *= 2.0; }
  return s / n;
}
fn f1(uv: vec2f, per: f32, o: i32) -> f32 { return fb(uv, vec2f(per), o); }
fn vor(x: vec2f, per: vec2f) -> vec3f {
  let i = floor(x); let f = fract(x); var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2f(f32(k), f32(y)); let c = wr(i + g, per); let o = hh2(c) * 0.8 + 0.1; let r = g + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hh(c + 7.1); } else if (d < d2) { d2 = d; }
  } }
  return vec3f(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}
struct T { c: vec3f, h: f32, r: f32, m: f32 };
fn srgb(c: vec3f) -> vec3f { return c; }

fn blocks(uv: vec2f, rows: f32, cols: f32, joint: f32, seed: f32) -> vec4f { // x edge dist, y id, zw local
  let y = uv.y * rows; let row = floor(y); let fy = fract(y);
  let rw = wr(vec2f(row, 0), vec2f(rows, 1)).x;
  let off = hh(vec2f(rw, seed)) ;
  // irregular widths: warp x periodically
  var x = uv.x * cols + off * cols;
  x += 0.28 * sin(TAU * (uv.x * 2.0 + off)) + 0.12 * sin(TAU * (uv.x * 3.0 + off * 3.0));
  let cx = floor(x); let fx = fract(x);
  let id = hh(wr(vec2f(cx, row), vec2f(cols, rows)) + seed);
  let e = min(min(fx, 1.0 - fx) * rows / cols, min(fy, 1.0 - fy));
  return vec4f(e, id, fx, fy);
}

fn woodGrain(uv: vec2f, seed: f32) -> vec2f { // grain along v
  let w = fb(uv + seed, vec2f(4, 2), 4);
  let rings = sin((uv.x * 40.0 + w * 3.0 + seed) * TAU) * 0.5 + 0.5;
  let fine = fb(uv + seed * 3.0, vec2f(128, 8), 3);
  let pores = smoothstep(0.62, 0.8, pn(uv * vec2f(256, 32) + seed, vec2f(256, 32)));
  return vec2f(sat(0.2 + rings * 0.25 + fine * 0.5), pores * 0.6);
}

fn gen(k: i32, uv: vec2f) -> T {
  var t: T; t.c = vec3f(0.5); t.h = 0.5; t.r = 0.7; t.m = 0.0;
  switch (k) {
    case 0: { // ashlar
      let b = blocks(uv, 8.0, 4.0, 0.03, 1.0);
      let n = f1(uv, 16.0, 5); let big = f1(uv, 4.0, 4); let chip = f1(uv + 3.3, 32.0, 3);
      let e = b.x + (chip - 0.5) * 0.06;
      let face = smoothstep(0.015, 0.07, e);
      let pits = smoothstep(0.7, 0.85, f1(uv, 64.0, 2));
      t.h = face * (0.55 + 0.25 * n + 0.15 * b.y + 0.1 * smoothstep(0.05, 0.3, e)) - pits * 0.015;
      let v = 0.62 + 0.2 * (b.y - 0.5) + 0.4 * (n - 0.5) + 0.35 * (big - 0.5);
      t.c = vec3f(v) * mix(vec3f(1.0, 0.96, 0.90), vec3f(0.95, 0.97, 1.0), fract(b.y * 7.0)) * mix(0.55, 1.0, face);
      t.r = 0.78 + 0.15 * n;
    }
    case 1: { // flagstones
      // irregular coursed slabs
      let rows = 6.0; var yy = uv.y * rows; yy += 0.25 * sin(TAU * uv.y * 2.0);
      let row = floor(yy); let fy = fract(yy); let rw = wr(vec2f(row, 0), vec2f(rows, 1)).x;
      let cols = 3.0 + floor(hh(vec2f(rw, 9.0)) * 3.0); let off = hh(vec2f(rw, 4.0));
      var xx = uv.x * cols + off * cols; xx += 0.3 * sin(TAU * (uv.x + off)) + 0.15 * sin(TAU * (uv.x * 2.0 + off * 5.0));
      let fx = fract(xx); let id = hh(wr(vec2f(floor(xx), row), vec2f(cols, rows)) + 5.0);
      let n = f1(uv, 12.0, 5); let chip = f1(uv, 32.0, 3); let big = f1(uv + 1.7, 3.0, 4); let fine = f1(uv, 96.0, 2);
      let e = min(min(fx, 1.0 - fx) * rows / cols, min(fy, 1.0 - fy)) + (chip - 0.5) * 0.03;
      let face = smoothstep(0.004, 0.022, e);
      let cr = vor(uv * 7.0 + n * 0.8, vec2f(7)); let crack = (1.0 - smoothstep(0.0, 0.012, cr.y)) * step(0.75, id) * smoothstep(0.45, 0.6, big);
      t.h = face * (0.6 + 0.15 * n + 0.08 * smoothstep(0.0, 0.2, e) + 0.04 * fine) - crack * 0.1;
      let v = 0.6 + 0.16 * (id - 0.5) + 0.35 * (n - 0.5) + 0.3 * (big - 0.5) + 0.1 * (fine - 0.5);
      t.c = vec3f(v) * mix(vec3f(1.0, 0.97, 0.93), vec3f(0.96, 0.98, 1.02), fract(id * 9.0)) * mix(0.5, 1.0, face) * (1.0 - crack * 0.35);
      t.r = mix(0.9, 0.45 + 0.35 * big + 0.15 * n + 0.1 * (id - 0.5), face);
    }
    case 2: { // plain wood
      let g = woodGrain(uv, 0.0); let big = f1(uv, 3.0, 3);
      t.c = vec3f(0.55 + 0.4 * g.x + 0.2 * (big - 0.5)) * (1.0 - g.y * 0.3);
      t.h = 0.5 + g.x * 0.2 - g.y * 0.2; t.r = 0.45 + 0.25 * g.x + g.y * 0.2;
    }
    case 3: { // planks along v
      let n = 8.0; let x = uv.x * n; let id = floor(x); let fx = fract(x);
      let o = hh(vec2f(id, 3.0)); let y = uv.y * 2.0 + o; let seg = wr(vec2f(floor(y), 0), vec2f(2, 1)).x; let fy = fract(y);
      let r = hh(vec2f(id, seg + 11.0));
      let g = woodGrain(vec2f(uv.x + r, uv.y + r * 0.37), 0.0);
      let e = min(min(fx, 1.0 - fx), min(fy, 1.0 - fy) * 4.0);
      let face = smoothstep(0.0, 0.04, e);
      let wear = f1(uv, 4.0, 4);
      t.c = vec3f((0.5 + 0.35 * g.x) * (0.85 + 0.28 * r) + 0.2 * (wear - 0.5)) * mix(0.4, 1.0, face) * (1.0 - g.y * 0.25);
      t.h = face * (0.6 + 0.15 * g.x + 0.1 * r); t.r = 0.4 + 0.3 * wear + 0.15 * g.x;
    }
    case 4: { // raised panelling 2x2
      let c = fract(uv * vec2f(2, 2)); let id = hh(floor(uv * 2.0));
      let d = min(min(c.x, 1.0 - c.x), min(c.y, 1.0 - c.y));
      var h = 0.7;
      h = mix(h, 0.3, smoothstep(0.10, 0.13, d)); h = mix(h, 0.75, smoothstep(0.16, 0.26, d));
      h += 0.08 * sin(sat((d - 0.08) / 0.06) * 3.14159);
      let vert = min(c.x, 1.0 - c.x) < min(c.y, 1.0 - c.y) || d > 0.12;
      let g = woodGrain(select(uv.yx, uv, vert) + id, 0.0);
      t.h = h + g.x * 0.04; t.c = vec3f(0.5 + 0.35 * g.x) * mix(0.55, 1.05, smoothstep(0.3, 0.75, h)); t.r = 0.38 + 0.2 * g.x;
    }
    case 5: { // hammered, scratched metal. m = tarnish mask
      let v = vor(uv * 24.0, vec2f(24)); let n = f1(uv, 6.0, 5); let fine = f1(uv, 64.0, 3);
      let sc = smoothstep(0.93, 1.0, pn(vec2f(uv.x * 8.0 + uv.y * 8.0, uv.y * 256.0), vec2f(8, 256))) ;
      let sc2 = smoothstep(0.95, 1.0, pn(vec2f((uv.x - uv.y) * 6.0, (uv.x + uv.y) * 192.0), vec2f(6, 192)));
      let tarn = smoothstep(0.36, 0.78, n * 0.8 + f1(uv + 2.1, 3.0, 3) * 0.3 + (fine - 0.5) * 0.12) * 0.8;
      t.h = 0.5 + (v.x - 0.4) * 0.12 + (fine - 0.5) * 0.06 - (sc + sc2) * 0.06;
      t.c = vec3f(0.9 + 0.1 * fine) * (1.0 - tarn * 0.2);
      t.r = 0.22 + 0.3 * tarn + 0.12 * fine + (sc + sc2) * 0.15; t.m = tarn;
    }
    case 6: { // gilding: worn leaf with craquelure, red bole showing
      let n = f1(uv, 8.0, 5); let fine = f1(uv, 48.0, 3); let cr = vor(uv * 20.0 + n, vec2f(20));
      let crack = 1.0 - smoothstep(0.0, 0.05, cr.y);
      let leaf = hh(floor(uv * 8.0));
      t.h = 0.6 + (n - 0.5) * 0.3 + (fine - 0.5) * 0.15 - crack * 0.1;
      t.c = vec3f(0.8 + 0.2 * fine + 0.1 * (leaf - 0.5)) * (1.0 - crack * 0.3);
      t.r = 0.32 + 0.15 * n + crack * 0.1; t.m = smoothstep(0.55, 0.75, f1(uv + 5.0, 6.0, 4));
    }
    case 7: { // woven cloth
      let w = uv * 256.0; let weave = sin(w.x * TAU) * sin(w.y * TAU);
      let n = f1(uv, 6.0, 4); let th = pn(uv * vec2f(256, 16), vec2f(256, 16));
      t.h = 0.5 + weave * 0.15 + (n - 0.5) * 0.4; t.c = vec3f(0.72 + weave * 0.08 + (n - 0.5) * 0.3 + (th - 0.5) * 0.12); t.r = 0.9;
    }
    case 8: { // leather
      let v = vor(uv * 64.0, vec2f(64)); let n = f1(uv, 5.0, 5); let cr = vor(uv * 8.0 + n * 1.5, vec2f(8));
      let crease = (1.0 - smoothstep(0.0, 0.04, cr.y)) * 0.4;
      t.h = 0.5 + smoothstep(0.0, 0.3, v.y) * 0.08 - crease * 0.25 + (n - 0.5) * 0.3;
      t.c = vec3f(0.65 + 0.4 * (n - 0.5) + 0.05 * v.z) * (1.0 - crease * 0.3); t.r = 0.4 + 0.3 * n + crease * 0.2;
    }
    case 9: { // rows of book spines: 4 shelves per tile. direct colour
      let rows = 4.0; let y = uv.y * rows; let row = floor(y); let fy = 1.0 - fract(y);
      var x = uv.x * 40.0; x += 0.35 * sin(TAU * (uv.x * 7.0 + row * 0.3)) ;
      let id = floor(x); let fx = fract(x); let r = hh(wr(vec2f(id, row), vec2f(40, 4))); let r2 = hh(wr(vec2f(id, row), vec2f(40, 4)) + 31.0);
      let top = 0.68 + 0.27 * r2;
      var col = mix(vec3f(0.36, 0.10, 0.07), vec3f(0.30, 0.19, 0.10), fract(r * 5.0));
      if (r > 0.55) { col = vec3f(0.13, 0.20, 0.14); } if (r > 0.7) { col = vec3f(0.12, 0.14, 0.22); } if (r > 0.82) { col = vec3f(0.42, 0.32, 0.18); } if (r > 0.93) { col = vec3f(0.16, 0.12, 0.10); }
      let round = sin(fx * 3.14159);
      let band = step(abs(fract(fy / top * 5.0) - 0.5), 0.05);
      let label = step(abs(fy / top - 0.7), 0.07) * step(0.2, fx) * step(fx, 0.8) * step(0.4, r);
      let n = f1(uv, 32.0, 3);
      t.c = col * (0.55 + 0.6 * round) * (0.7 + 0.6 * n) * (0.7 + 0.6 * fract(r2 * 13.0));
      let gold = max(band * step(0.3, fract(r * 3.0)), label * step(0.5, fract(fy * 60.0)) * 0.8);
      t.c = mix(t.c, vec3f(0.75, 0.58, 0.28), gold * 0.75);
      t.h = 0.3 + 0.5 * sqrt(round) + band * 0.1; t.r = 0.55; t.m = gold * 0.6;
      if (fy > top) { t.c = vec3f(0.03, 0.02, 0.015); t.h = 0.0; t.m = 0.0; t.r = 1.0; }
      t.c *= 0.55 + 0.45 * smoothstep(1.0, 0.6, fy);
    }
    case 10: { // rug, fitted 0..1, direct colour
      let p = uv - 0.5; let q = abs(p);
      let e = 0.5 - max(q.x, q.y);
      let red = vec3f(0.36, 0.12, 0.09); let navy = vec3f(0.13, 0.14, 0.19); let cream = vec3f(0.52, 0.45, 0.35); let ochre = vec3f(0.48, 0.35, 0.19);
      var c = red;
      let n = f1(uv, 16.0, 3);
      if (e < 0.13) {
        let along = select(uv.y, uv.x, q.y > q.x);
        let b = (e - 0.02) / 0.1; let cell = vec2f(fract(along * 12.0) - 0.5, b - 0.5);
        c = navy;
        let m = abs(cell.x) + abs(cell.y);
        if (m < 0.32) { c = ochre; } if (m < 0.16) { c = red; }
        if (abs(b) < 0.06 || abs(b - 1.0) < 0.06) { c = cream; }
        if (e < 0.015) { c = red * 0.7; }
      } else {
        let d = length(p * vec2f(1.0, 1.0)); let a = atan2(p.y, p.x);
        let med = (q.x + q.y) * 0.9 + 0.02 * cos(a * 16.0);
        var gg = uv * 22.0; gg.x += 0.5 * floor(gg.y); let g = fract(gg) - 0.5; let gm = (abs(g.x) + abs(g.y)) * 1.1 + 0.04 * sin(atan2(g.y, g.x) * 6.0);
        if (gm < 0.22) { c = mix(red, navy, 0.7); } if (gm < 0.08) { c = ochre; }
        let corner = length(q - 0.37);
        if (corner < 0.16 + 0.015 * cos(atan2(q.y - 0.37, q.x - 0.37) * 12.0)) { c = navy; if (corner < 0.1) { c = mix(navy, cream, 0.5); } }
        if (med < 0.24) { c = cream; } if (med < 0.225) { c = navy; } if (med < 0.15 + 0.03 * cos(a * 8.0)) { c = red; } if (med < 0.08) { c = ochre; } if (d < 0.03) { c = cream; }
      }
      let w = sin(uv.x * 1800.0) * sin(uv.y * 1800.0);
      let abrash = 0.85 + 0.3 * pn(vec2f(uv.y * 20.0, 1.0), vec2f(64));
      let worn = smoothstep(0.45, 0.7, f1(uv, 4.0, 4));
      t.c = mix(c * abrash * (0.85 + 0.3 * n), vec3f(0.4, 0.33, 0.26), worn * 0.35) * (0.95 + 0.05 * w);
      t.h = 0.5 + w * 0.2 + n * 0.2; t.r = 0.95;
    }
    case 11: { // plaster / dressed stone
      let n = f1(uv, 4.0, 6); let f = f1(uv, 48.0, 3); let cr = vor(uv * 5.0 + n * 2.0, vec2f(5));
      let crack = (1.0 - smoothstep(0.0, 0.015, cr.y)) * smoothstep(0.5, 0.6, f1(uv + 2.0, 3.0, 2));
      t.c = vec3f(0.7 + 0.35 * (n - 0.5) + 0.12 * (f - 0.5)) * (1.0 - crack * 0.4); t.h = 0.5 + (n - 0.5) * 0.5 + (f - 0.5) * 0.2 - crack * 0.3; t.r = 0.8 + 0.1 * f;
    }
    case 12: { // marble
      let n = f1(uv, 3.0, 6); let v = abs(sin((uv.x * 2.0 + uv.y + n * 4.0) * TAU)); let v2 = abs(sin((uv.y * 3.0 - uv.x + f1(uv + 4.0, 4.0, 5) * 5.0) * TAU));
      let vein = (1.0 - smoothstep(0.0, 0.08, v)) * 0.7 + (1.0 - smoothstep(0.0, 0.03, v2)) * 0.4;
      t.c = vec3f(0.85 - vein * 0.45 + (n - 0.5) * 0.2); t.h = 0.5; t.r = 0.18 + vein * 0.1; t.m = vein;
    }
    case 13: { // carved running ornament: overlapping laurel leaves between bead rows. 4 repeats per tile
      let c = vec2f(fract(uv.x * 4.0), (uv.y - 0.5) * 2.0);
      let s = abs(c.y);
      var h = 0.0;
      // laurel garland: pairs of pointed leaves
      for (var i = -1; i <= 1; i++) {
        let lx = fract(uv.x * 8.0) - f32(i);
        let q = vec2f(lx - 0.55, s - 0.36 - (lx - 0.5) * 0.28);
        let e = length(q / vec2f(0.62, 0.27));
        let lf = sqrt(sat(1.0 - e * e)) * (0.75 + 0.25 * (0.5 - q.x));
        let vein = 1.0 - 0.35 * exp(-q.y * q.y * 900.0);
        h = max(h, lf * vein);
      }
      // berry and binding
      let bq = vec2f((fract(uv.x * 8.0 + 0.5) - 0.5) * 1.0, c.y);
      h = max(h, sqrt(sat(1.0 - dot(bq / vec2f(0.16, 0.16), bq / vec2f(0.16, 0.16)))));
      let bind = (1.0 - smoothstep(0.04, 0.07, abs(c.x - 0.5))) * (1.0 - smoothstep(0.6, 0.75, s));
      h = max(h * (1.0 - bind), bind * (0.8 + 0.2 * sin(c.x * 150.0 + c.y * 6.0)));
      if (s > 0.74) {
        let b = vec2f(fract(uv.x * 32.0) - 0.5, (s - 0.87) * 4.0);
        h = sqrt(sat(1.0 - dot(b, b) * 4.4)) * 0.8;
      }
      let n = f1(uv, 16.0, 3);
      t.h = sat(h * 0.85 + n * 0.12); t.c = vec3f(mix(0.5, 1.0, smoothstep(0.0, 0.7, h))); t.r = mix(0.55, 0.3, h); t.m = (1.0 - h) * 0.6;
    }
    case 14: { // chain mail
      let g = uv * vec2f(32, 40); let row = floor(g.y);
      var h = 0.0;
      for (var j = -1; j <= 1; j++) { let rr = row + f32(j); let o = (rr - 2.0 * floor(rr / 2.0)) * 0.5; let q = vec2f(fract(g.x + o) - 0.5, (g.y - rr - 0.5) * 0.8);
        let d = abs(length(q) - 0.42); h = max(h, sqrt(sat(1.0 - d * d / 0.02)) * (0.7 + 0.3 * q.y)); }
      t.h = h; t.c = vec3f(0.15 + 0.85 * h); t.r = 0.4; t.m = h;
    }
    case 15: { // damask
      var c = uv * vec2f(4, 4); c.x += 0.5 * floor(c.y); let q = fract(c) - 0.5; let p = vec2f(abs(q.x), q.y);
      let r = length(p * vec2f(1.3, 1.0)); let a = atan2(p.x, p.y);
      let ogee = abs(p.x - 0.36 * sin((q.y + 0.5) * 3.14159)) ;
      var m = smoothstep(0.03, 0.01, ogee);
      m = max(m, smoothstep(0.02, 0.0, r - 0.16 - 0.07 * cos(a * 5.0)) * (0.6 + 0.4 * step(0.5, fract(r * 18.0))));
      m = max(m, smoothstep(0.015, 0.0, abs(p.x) - 0.01) * step(abs(q.y), 0.4));
      let lf = length((p - vec2f(0.16, 0.22)) * vec2f(1.0, 1.8)); m = max(m, smoothstep(0.09, 0.07, lf));
      let w = sin(uv.x * 2400.0) * 0.5 + 0.5;
      t.c = vec3f(0.62 + 0.2 * m + 0.04 * w); t.h = 0.4 + m * 0.3 + w * 0.05; t.r = mix(0.85, 0.45, m); t.m = m;
    }
    case 16: { // page edges
      let l = pn(vec2f(uv.x * 4.0, uv.y * 512.0), vec2f(4, 512)); let n = f1(uv, 6.0, 4);
      t.c = vec3f(0.75 + 0.2 * l - 0.25 * smoothstep(0.5, 0.8, n)); t.h = l; t.r = 0.85;
    }
    case 17: { // rubble / rough rock
      let w = f1(uv, 6.0, 4); let v = vor(uv * vec2f(6, 9) + w * 0.6, vec2f(6, 9)); let n = f1(uv, 24.0, 4);
      let face = smoothstep(0.02, 0.2, v.y);
      t.h = face * (0.5 + 0.3 * v.z + 0.3 * n); t.c = vec3f(0.55 + 0.3 * (v.z - 0.5) + 0.4 * (n - 0.5)) * mix(0.35, 1.0, face); t.r = 0.85;
    }
    case 18: { // herringbone-ish basket parquet
      let g = uv * 8.0; let id = floor(g); let f = fract(g); let o = fract((id.x + id.y) * 0.5) > 0.25;
      let q = select(f, f.yx, o); let s = floor(q.x * 4.0); let fx = fract(q.x * 4.0);
      let r = hh(id * 7.0 + s);
      let gr = woodGrain(select(uv, uv.yx, o) * 1.0 + r, 0.0);
      let e = min(min(fx, 1.0 - fx) * 0.25, min(q.y, 1.0 - q.y));
      let face = smoothstep(0.0, 0.012, e);
      t.c = vec3f((0.55 + 0.3 * gr.x) * (0.88 + 0.2 * r)) * mix(0.7, 1.0, face); t.h = face * 0.6 + gr.x * 0.08; t.r = 0.4 + 0.3 * f1(uv, 4.0, 3);
    }
    case 19: { // clutter: jumble of boxes, books, cloth for distant junk masses. direct colour
      var c = vec3f(0.10, 0.075, 0.055); var h = 0.1;
      for (var l = 0; l < 4; l++) {
        let sc = 5.0 + f32(l) * 3.0; let g = uv * sc + f32(l) * 0.37; let id = wr(floor(g), vec2f(sc)); let f = fract(g) - 0.5;
        let r = hh2(id + f32(l) * 13.0); let r3 = hh(id + 5.0 + f32(l));
        let a = (r.x - 0.5) * 0.5; let q = vec2f(f.x * cos(a) - f.y * sin(a), f.x * sin(a) + f.y * cos(a));
        let ext = vec2f(0.28 + 0.14 * r.y, 0.2 + 0.2 * r3);
        let d = max(abs(q.x) - ext.x, abs(q.y) - ext.y);
        if (d < 0.0 && (l == 0 || r3 > 0.35)) {
          var col = mix(vec3f(0.30, 0.21, 0.13), vec3f(0.18, 0.13, 0.09), r.x);
          if (r.y > 0.8) { col = vec3f(0.28, 0.12, 0.09); } if (r.y > 0.93) { col = vec3f(0.40, 0.36, 0.29); } if (r.y < 0.08) { col = vec3f(0.18, 0.2, 0.2); }
          let edge = smoothstep(0.0, -0.06, d);
          let inner = smoothstep(0.08, 0.1, -d) * step(0.5, r.x);
          c = col * (0.45 + 0.55 * edge) * (1.0 - inner * 0.25); h = 0.2 + 0.15 * f32(l) + edge * 0.2 - inner * 0.1;
        }
      }
      t.c = c * (0.7 + 0.5 * f1(uv, 8.0, 3)); t.h = h; t.r = 0.8;
    }
    case 20: { // manuscript page, fitted. direct
      let n = f1(uv, 5.0, 5); let e = min(min(uv.x, 1.0 - uv.x), min(uv.y, 1.0 - uv.y));
      var c = vec3f(0.78, 0.68, 0.50) * (0.85 + 0.25 * n) * mix(0.6, 1.0, smoothstep(0.0, 0.12, e));
      let colx = fract(uv.x * 2.0); let line = floor(uv.y * 36.0); let ly = fract(uv.y * 36.0);
      let inT = step(0.14, colx) * step(colx, 0.88) * step(0.1, uv.y) * step(uv.y, 0.9);
      let word = step(0.25, pn(vec2f(uv.x * 40.0, line), vec2f(64)));
      let glyph = step(0.45, hh(floor(vec2f(uv.x * 400.0, uv.y * 180.0)))) * step(0.3, ly) * step(ly, 0.75);
      var ink = inT * word * glyph;
      let il = vec2f(uv.x - 0.17, uv.y - 0.2);
      if (abs(il.x) < 0.09 && abs(il.y) < 0.09) { ink = 0.0; c = mix(vec3f(0.55, 0.12, 0.1), vec3f(0.8, 0.62, 0.25), step(abs(length(il) - 0.05), 0.015) + step(0.08, max(abs(il.x), abs(il.y)))); }
      t.c = mix(c, vec3f(0.15, 0.1, 0.07), ink * 0.8); t.h = 0.5 + n * 0.1; t.r = 0.8;
    }
    case 21: { // engraved brass graduations: ticks along u
      let x = uv.x * 120.0; let i = floor(x); let f = abs(fract(x) - 0.5);
      let major = fract(i / 10.0) < 0.05; let mid = fract(i / 5.0) < 0.1;
      let len = select(select(0.25, 0.4, mid), 0.6, major);
      var g = step(f, 0.12) * step(uv.y, len);
      g = max(g, step(abs(uv.y - 0.04), 0.012)); g = max(g, step(abs(uv.y - 0.66), 0.01)); g = max(g, step(abs(uv.y - 0.95), 0.012));
      let cell = vec2f(fract(uv.x * 24.0) - 0.5, (uv.y - 0.8) * 6.0);
      let sym = hh(vec2f(floor(uv.x * 24.0), 1.0));
      let gl = select(abs(length(cell * vec2f(1, 0.6)) - 0.18), abs(abs(cell.x) + abs(cell.y) * 0.5 - 0.2), sym > 0.5);
      g = max(g, step(gl, 0.04) * step(abs(cell.y), 0.6));
      let n = f1(uv, 8.0, 4);
      t.c = vec3f(0.9 + 0.1 * n) * (1.0 - g * 0.7); t.h = 0.6 - g * 0.4; t.r = 0.25 + 0.2 * n + g * 0.3; t.m = smoothstep(0.5, 0.7, n);
    }
    case 22: { // burlap / straw
      let w = uv * 96.0; let a = sin(w.x * TAU + pn(uv * 16.0, vec2f(16)) * 3.0); let b = sin(w.y * TAU + pn(uv * 16.0 + 3.0, vec2f(16)) * 3.0);
      let chk = step(0.5, fract((floor(w.x) + floor(w.y)) * 0.5) * 2.0 + 0.1);
      let h = mix(abs(a), abs(b), chk); let n = f1(uv, 6.0, 4);
      t.h = h; t.c = vec3f(0.5 + 0.35 * h + 0.3 * (n - 0.5)); t.r = 0.95;
    }
    default: { // celestial chart / inlaid floor, fitted radial. m = gold inlay
      let p = uv - 0.5; let r = length(p) * 2.0; let a = atan2(p.y, p.x) / TAU + 0.5;
      var g = 0.0;
      for (var i = 1; i < 6; i++) { g = max(g, 1.0 - smoothstep(0.002, 0.005, abs(r - f32(i) * 0.16))); }
      g = max(g, (1.0 - smoothstep(0.0, 0.004, abs(fract(a * 12.0 + 0.5) - 0.5) * r * 0.52)) * step(0.16, r) * step(r, 0.96));
      g = max(g, step(abs(fract(a * 120.0) - 0.5), 0.1) * step(0.80, r) * step(r, 0.84));
      let st = 0.16 * (0.4 + 0.6 * pow(abs(cos(a * TAU * 4.0)), 8.0)); g = max(g, step(r, st));
      let sc = uv * 60.0; let sr = hh2(floor(sc)); g = max(g, (1.0 - smoothstep(0.05, 0.12, length(fract(sc) - 0.5 - (sr - 0.5) * 0.6))) * step(0.7, hh(floor(sc) + 2.0)) * step(r, 0.8));
      let n = f1(uv, 6.0, 5);
      t.c = mix(vec3f(0.10, 0.12, 0.18) * (0.7 + 0.6 * n), vec3f(0.85, 0.65, 0.32), g); t.h = 0.5 + g * 0.1; t.r = mix(0.3, 0.3, g); t.m = g;
    }
  }
  return t;
}
struct O { @location(0) a: vec4f, @location(1) b: vec4f };
@fragment fn fs(i: FullscreenOut) -> O {
  let t = gen(i32(U.x), i.uv);
  var o: O; o.a = vec4f(clamp(t.c, vec3f(0), vec3f(1)), sat(t.h)); o.b = vec4f(0, 0, sat(t.r), sat(t.m)); return o;
}
`;

const NORM = /* wgsl */`
@group(0) @binding(0) var A: texture_2d<f32>;
@group(0) @binding(1) var Bm: texture_2d<f32>;
@group(0) @binding(2) var<uniform> U: vec4f;
fn H(p: vec2i, n: i32) -> f32 { return textureLoad(A, (p + n) % n, 0).a; }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let n = i32(textureDimensions(A).x); let p = vec2i(i.pos.xy);
  let dx = (H(p + vec2i(1, 0), n) - H(p - vec2i(1, 0), n)) + 0.5 * (H(p + vec2i(2, 0), n) - H(p - vec2i(2, 0), n));
  let dy = (H(p + vec2i(0, 1), n) - H(p - vec2i(0, 1), n)) + 0.5 * (H(p + vec2i(0, 2), n) - H(p - vec2i(0, 2), n));
  let g = clamp(vec2f(dx, dy) * U.x, vec2f(-1), vec2f(1));
  let b = textureLoad(Bm, p, 0);
  return vec4f(g * 0.5 + 0.5, b.b, b.a);
}
`;
const STRENGTH = { stone: 4, flags: 3, wood: 1.5, planks: 3, panel: 6, metal: 1.2, gilt: 2, cloth: 1.5, leather: 2.5, books: 4, rug: 1, plaster: 2.5, marble: 0, carving: 6, mail: 4, damask: 1.5, pages: 1, rubble: 6, parquet: 0.8, clutter: 4, script: 0.5, engraving: 2, straw: 2, chart: 1 };

export async function bakeTextures(gpu, background) {
  const names = Object.keys(TEX), N = names.length, S = TEX_SIZE, mips = mipCount(S, S);
  const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
  const pipes = Promise.all([
    gpu.fullscreen('ench_texgen', GEN, { targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }] }),
    gpu.fullscreen('ench_texnorm', NORM, { format: 'rgba8unorm' }),
    mipPipeline(gpu, 'rgba8unorm'),
  ]);
  if (!background) await pipes;
  const albedo = gpu.createTexture({ label: 'ench.albedo', size: [S, S, N], format: 'rgba8unorm', mipLevelCount: mips, usage });
  const normal = gpu.createTexture({ label: 'ench.normal', size: [S, S, N], format: 'rgba8unorm', mipLevelCount: mips, usage });
  const fill = (async () => {
  const [pg, pnm, pm] = await pipes;
  if (!pg || !pnm) throw new Error('texture generator failed');
  const tmp = gpu.createTexture({ size: [S, S], format: 'rgba8unorm', usage });
  const tv = tmp.createView();
  const enc = gpu.device.createCommandEncoder(); const bufs = [];
  const ub = (a) => { const b = gpu.createBuffer({ data: new Float32Array(a), usage: GPUBufferUsage.UNIFORM }); bufs.push(b); return b; };
  names.forEach((nm, i) => {
    const av = albedo.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 });
    const nv = normal.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 });
    let p = enc.beginRenderPass({ colorAttachments: [av, tv].map((view) => ({ view, loadOp: 'clear', storeOp: 'store' })) });
    p.setPipeline(pg); p.setBindGroup(0, gpu.bindGroup(pg, [ub([TEX[nm], 0, 0, 0])])); p.draw(3); p.end();
    p = enc.beginRenderPass({ colorAttachments: [{ view: nv, loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(pnm); p.setBindGroup(0, gpu.bindGroup(pnm, [av, tv, ub([STRENGTH[nm] ?? 2, 0, 0, 0])])); p.draw(3); p.end();
  });
  genMips(gpu, pm, albedo, 0, N, enc); genMips(gpu, pm, normal, 0, N, enc);
  gpu.device.queue.submit([enc.finish()]);
  tmp.destroy(); bufs.forEach((b) => b.destroy());
  })();
  if (background) background(fill); else await fill;
  return { albedo, normal, albedoView: albedo.createView({ dimension: '2d-array' }), normalView: normal.createView({ dimension: '2d-array' }) };
}
