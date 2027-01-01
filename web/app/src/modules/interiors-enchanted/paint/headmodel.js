// Analytic head used by the sculptor: smooth signed-distance skull, hair, beard and headwear,
// with features painted in head space.
export const HEAD_WGSL = /* wgsl */`
struct HP { yaw: f32, w: f32, jaw: f32, fat: f32, fem: f32, age: f32, noseL: f32, noseW: f32, chin: f32, brow: f32, cheek: f32,
  hair: i32, beard: i32, hat: i32, seed: f32, recede: f32, tilt: f32 };
var<private> hp: HP;

fn headLocal(p: vec3f) -> vec3f {
  let c = cos(hp.yaw); let s = sin(hp.yaw);
  return vec3f(p.x * c - p.z * s, p.y, p.x * s + p.z * c);
}

fn skullD(p: vec3f) -> f32 {
  let w = hp.w; let f = max(hp.fat, 0.0); let g = max(-hp.fat, 0.0);
  let q = vec3f(abs(p.x), p.y, p.z);
  var d = sdE(p - vec3f(0, 0.30, -0.12), vec3f(0.73 * w, 0.84, 0.93));
  d = smin(d, sdE(p - vec3f(0, -0.22, 0.20), vec3f(0.62 * w, 0.80, 0.70)), 0.3);
  let jw = (0.50 - hp.fem * 0.06) * hp.jaw * w + f * 0.07;
  d = smin(d, sdE(p - vec3f(0, -0.60, 0.22), vec3f(jw + 0.05, 0.50, 0.62)), 0.3);
  d = smin(d, sdCap(q, vec3f(jw - 0.08, -0.55, 0.0), vec3f(0.13, -1.0 * hp.chin, 0.55), 0.14, 0.13), 0.25);
  d = smin(d, sdE(p - vec3f(0, -1.0 * hp.chin, 0.62), vec3f(0.19 - hp.fem * 0.05 + f * 0.04, 0.16, 0.18)), 0.2);
  if (f > 0.2) { d = smin(d, sdE(p - vec3f(0, -1.05, 0.3), vec3f(0.40, 0.18, 0.4)), 0.1 + f * 0.2); }
  d = smin(d, sdE(q - vec3f(0.40 * w, -0.20, 0.52), vec3f(0.18, 0.13, 0.22)), 0.2);
  d = smin(d, sdE(q - vec3f(0.31 * w, -0.42, 0.50), vec3f(0.18, 0.2, 0.22) * (0.8 + hp.cheek * 0.25 + f * 0.3)), 0.25);
  d = smax(d, -(length(q - vec3f(1.25 * w, 0.15, 0.55)) - 0.55), 0.2);
  d += (g + hp.age * 0.4) * 0.05 * g2(q.xy, vec2f(0.45, -0.58), vec2f(0.15, 0.18));
  d = smin(d, sdCap(q, vec3f(0.10, 0.19, 0.83), vec3f(0.44, 0.21, 0.66), 0.075 - hp.fem * 0.03, 0.06), 0.14);
  d = smax(d, -sdE(q - vec3f(0.31, 0.02, 0.93), vec3f(0.19, 0.125, 0.18)), 0.12);
  d = smin(d, length(q - vec3f(0.31, 0.0, 0.655)) - 0.135, 0.05);
  d = smin(d, sdE(p - vec3f(0, -0.66, 0.60), vec3f(0.28, 0.25, 0.26)), 0.2);
  let ty = -0.40 * hp.noseL; let tz = 1.04 + (hp.noseL - 1.0) * 0.3;
  var n = sdCap(p, vec3f(0, 0.10, 0.80), vec3f(0, ty, tz), 0.05, 0.075 * hp.noseW);
  n = smin(n, length(p - vec3f(0, ty - 0.01, tz)) - 0.092 * hp.noseW, 0.06);
  n = smin(n, sdE(q - vec3f(0.105 * hp.noseW, ty - 0.045, tz - 0.13), vec3f(0.07, 0.062, 0.09)), 0.05);
  n = smin(n, sdCap(p, vec3f(0, -0.1, 0.80), vec3f(0, ty, 0.84), 0.08, 0.13), 0.08);
  d = smin(d, n, 0.08);
  let lt = 1.0 + hp.fem * 0.3;
  d = smin(d, sdE(p - vec3f(0, -0.655, 0.845), vec3f(0.19, 0.045 * lt, 0.07)), 0.05);
  d = smin(d, sdE(p - vec3f(0, -0.735, 0.83), vec3f(0.15, 0.05 * lt, 0.07)), 0.05);
  d = smax(d, -sdE(p - vec3f(0, -0.86, 0.88), vec3f(0.16, 0.05, 0.08)), 0.08);
  d = smin(d, sdE(q - vec3f(0.71 * w, -0.13, -0.08), vec3f(0.08, 0.25, 0.15)), 0.05);
  return d;
}

fn locks(p: vec3f, k: f32) -> f32 {
  let a = atan2(p.x, p.z + 0.1);
  return vn3(vec3f(a * k, p.y * 1.3 - abs(p.x) * 0.8, 0.5) + hp.seed);
}

fn hairline(p: vec3f) -> f32 {
  let a = abs(atan2(p.x, p.z));
  var l = mix(0.60, 0.30, smoothstep(0.3, 1.2, a));
  l = mix(l, -0.05, smoothstep(1.0, 1.35, a));
  l = mix(l, -0.6, smoothstep(1.6, 2.2, a));
  l += hp.recede * 0.22 * g2(vec2f(a, 0), vec2f(0.55, 0), vec2f(0.3, 1));
  return l;
}

fn hairD(p: vec3f) -> f32 {
  let s = hp.hair; let w = hp.w;
  if (s == 0 || hp.hat == 6 || hp.hat == 7) { return 1e3; }
  let q = vec3f(abs(p.x), p.y, p.z);
  var vol = 0.07;
  if (s == 3 || s == 4 || s == 5) { vol = 0.13; } if (s == 6) { vol = 0.15; } if (s == 9) { vol = 0.26; } if (s == 7 || s == 10) { vol = 0.1; }
  var d = sdE(p - vec3f(0, 0.30, -0.12), vec3f(0.73 * w, 0.84, 0.93) + vol);
  var line = hairline(p);
  if (s == 3) { line = min(line, mix(0.36, -0.7, smoothstep(0.75, 1.05, abs(atan2(p.x, p.z))))); }
  if (s == 1) { line -= 0.08 * vn2(vec2f(p.x * 8.0, hp.seed)); }
  let n = locks(p, 7.0);
  if (s == 2) {
    d = smax(d, p.y - 0.42 - 0.1 * n, 0.12);
    d = smax(d, p.z - 0.28, 0.12);
    d = smax(d, line - 0.1 - p.y, 0.1);
    return d + (n - 0.5) * 0.08 - 0.03;
  }
  d = smax(d, line - p.y, 0.10);
  if (s == 3 || s == 4 || s == 5 || s == 9 || s == 6) {
    var len = 0.62; var flare = 0.12; let open = 0.60;
    if (s == 4) { len = 1.75; flare = 0.35; } if (s == 5) { len = 2.8; flare = 0.75; } if (s == 9) { len = 1.6; flare = 0.45; } if (s == 6) { len = 0.75; flare = 0.15; }
    let t = sat((0.3 - p.y) / (len + 0.3));
    let rx = (0.73 * w + vol) + flare * t * t * 1.3 + 0.05;
    let rz = 0.93 + vol * 0.5 - 0.25 * t;
    let zc = -0.14 + select(0.0, 0.55 * smoothstep(0.35, 1.0, t), s == 5 || s == 4);
    var col = (length(vec2f(p.x / rx, (p.z - zc) / rz)) - 1.0) * min(rx, rz);
    let rag = (locks(p, 5.0) - 0.5) * select(0.5, 0.12, s == 3);
    col = smax(col, -(p.y + len + rag), 0.12);
    col = max(col, p.y - 0.35);
    let ow = open * w + select(0.0, 0.25 * smoothstep(-0.8, -1.6, p.y), s != 3) - 0.1 * smoothstep(0.0, 0.6, p.y);
    let cut = max(q.x - ow, -(p.z - zc + 0.25));
    col = smax(col, -max(cut, p.y - line), 0.12);
    d = smin(d, col, 0.18);
  }
  if (s == 7) {
    d = smin(d, sdE(p - vec3f(0, 1.12, -0.55), vec3f(0.40, 0.36, 0.38)), 0.12);
    d = smin(d, sdE(q - vec3f(0.55, 0.62, 0.05), vec3f(0.32, 0.36, 0.55)), 0.2);
  }
  if (s == 10) {
    d = smin(d, sdE(q - vec3f(0.62 * w, 0.12, 0.0), vec3f(0.24, 0.36, 0.5)), 0.18);
    d = smin(d, sdE(p - vec3f(0, 0.0, -1.0), vec3f(0.35, 0.35, 0.3)), 0.1);
  }
  if (s == 8) {
    let b = sdCap(q, vec3f(0.62, -0.2, -0.1), vec3f(1.05, -2.7, 0.95), 0.16, 0.10);
    d = smin(d, b + 0.03 * sin(p.y * 20.0 + (q.x - 0.8) * 12.0), 0.1);
  }
  if (s == 10 || s == 8 || s == 5) { d += 0.04 * exp(-p.x * p.x / 0.003) * step(0.5, p.y); }
  var disp = (n - 0.5) * 0.07 + (locks(p + 3.0, 16.0) - 0.5) * 0.025;
  if (s == 4 || s == 5) { disp += sin(p.y * 6.0 + atan2(p.x, p.z) * 5.0 + hp.seed) * 0.025; }
  if (s == 6) { disp = (vn3(p * 8.0 + hp.seed) - 0.5) * 0.11 + (vn3(p * 17.0) - 0.5) * 0.04; }
  if (s == 9) { disp = (vn3(p * 3.0 + hp.seed) - 0.5) * 0.3 + (n - 0.5) * 0.12; }
  if (s == 7 || s == 8 || s == 10) { disp = (vn3(vec3f(p.x * 1.5, p.y * 9.0 - abs(p.x) * 6.0, p.z * 9.0) + hp.seed) - 0.5) * 0.05; }
  d += disp;
  if (hp.hat != 0 && hp.hat != 5) { d = max(d, p.y - 0.95); }
  return d;
}

fn beardD(p: vec3f) -> f32 {
  let s = hp.beard;
  if (s == 0) { return 1e3; }
  let q = vec3f(abs(p.x), p.y, p.z);
  let st = vn3(vec3f(p.x * 14.0, p.y * 2.0, p.z * 10.0) + hp.seed) - 0.5;
  let st2 = vn3(vec3f(p.x * 5.0, p.y * 1.5, p.z * 5.0) + hp.seed) - 0.5;
  var mEnd = vec3f(0.27, -0.74, 0.76);
  if (s == 5 || s == 1) { mEnd = vec3f(0.36, -0.62 + 0.1 * (h11(hp.seed) - 0.3), 0.74); }
  if (s == 3 || s == 4 || s == 6) { mEnd = vec3f(0.30, -0.92, 0.80); }
  var d = sdCap(q, vec3f(0.04, -0.585, 0.90), mEnd, 0.06, 0.03);
  d = smin(d, sdCap(q, vec3f(0.04, -0.585, 0.90), vec3f(0.17, -0.62, 0.86), 0.065, 0.06), 0.04);
  if (s == 1) { return d + st * 0.03; }
  if (s == 5) { return min(d, sdCap(p, vec3f(0, -0.98, 0.74), vec3f(0, -1.55, 0.86), 0.17, 0.025)) + st * 0.04; }
  let w = hp.w; let f = max(hp.fat, 0.0);
  var b = sdE(p - vec3f(0, -0.62, 0.20), vec3f(0.60 * w * hp.jaw + f * 0.08 + 0.04, 0.62, 0.70));
  let top = mix(-0.80, -0.15, smoothstep(0.22, 0.62, q.x));
  b = smax(b, p.y - top, 0.08);
  b = smax(b, -(p.z + 0.05), 0.1);
  b = smax(b, -sdE(p - vec3f(0, -0.74, 0.9), vec3f(0.17, 0.07, 0.3)), 0.06);
  if (s >= 3) {
    var L = 2.0; var R0 = 0.46; var R1 = 0.10;
    if (s == 4) { L = 3.0; R0 = 0.48; R1 = 0.07; } if (s == 6) { L = 1.75; R0 = 0.58; R1 = 0.36; }
    let pp = vec3f(p.x, p.y, (p.z - 0.6) * 1.5 + 0.6);
    var c: f32;
    if (s == 4 && fract(hp.seed * 0.37) > 0.5) { c = sdCap(vec3f(q.x, pp.y, pp.z), vec3f(0.16, -1.0, 0.62), vec3f(0.28, -L, 1.25), 0.34, 0.06); }
    else { c = sdCap(pp, vec3f(0, -1.0, 0.62), vec3f(0, -L + R1 * 0.5, 1.2), R0, R1); }
    b = smin(b, c * 0.75, 0.2);
  }
  return smin(d, b, 0.06) + st * 0.05 + st2 * 0.08;
}

// (d, mat): 3 hat cloth, 4 trim, 5 gold, 6 fur, 7 linen/feather, 8 gem
fn hU(a: vec2f, d: f32, m: f32) -> vec2f { return select(a, vec2f(d, m), d < a.x); }
fn hatD(p0: vec3f) -> vec2f {
  let s = hp.hat; let w = hp.w;
  var r = vec2f(1e3, 3.0);
  if (s == 0) { return r; }
  if (s == 6 || s == 7) {
    let q = p0; let hood = s == 6;
    let t = sat(-q.y / 2.4);
    let th = select(0.14, 0.24, hood);
    var c = sdE(q - vec3f(0, 0.22, -0.16), vec3f(0.73 * w, 0.86, 0.95) + th);
    let rx = 0.73 * w + th + t * t * select(0.9, 1.3, hood);
    var col = (length(vec2f(q.x / rx, (q.z + 0.2 - t * 0.3) / (1.0 - t * 0.2))) - 1.0) * 0.8;
    col = max(max(col, q.y - 0.3), -(q.y + 2.3 + 0.3 * cos(q.x * 2.0)));
    c = smin(c, col, 0.25);
    let open = sdE(q - vec3f(0, -0.35 - select(0.3, 0.0, hood), 0.75), vec3f(0.66 * w, select(1.35, 1.02, hood), 0.85));
    let a = atan2(q.x, q.z);
    var shell = smax(c, -open, 0.1);
    if (hood) { shell = smax(shell, -sdE(q - vec3f(0, -1.9, 1.0), vec3f(0.55, 0.9, 0.7)), 0.2); }
    shell += (sin(a * 11.0 + q.y * 1.5 + hp.seed) * 0.035 + sin(a * 23.0) * 0.012) * (0.3 + t * 1.5);
    r = vec2f(shell, 3.0);
    if (!hood) { r = hU(r, max(abs(q.y - 0.66 + q.z * 0.1) - 0.06, c - 0.03), 5.0); r = hU(r, length(q - vec3f(0, 0.60, 0.93)) - 0.07, 8.0); }
    return r;
  }
  var p = p0 - vec3f(0, 0.60, -0.10);
  p = vec3f(rot(hp.tilt) * p.xy, p.z);
  p = vec3f(p.x, rot(0.10) * p.yz);
  let rad = length(p.xz * vec2f(1.0 / w, 0.86));
  let ang = atan2(p.z, p.x);
  let wob = vn3(p * 2.5 + hp.seed) - 0.5;
  switch (s) {
    case 1, 2: {
      let H = select(1.8, 2.2, s == 2);
      let t = sat(p.y / H);
      let bs = sign(hp.tilt + 1e-3);
      let b = vec3f(p.x - t * t * t * 0.9 * bs - t * t * 0.2 * bs, p.y, p.z + t * t * 0.4);
      let rr = length(b.xz * vec2f(1.0 / w, 0.88));
      let cr = 0.84 * pow(1.0 - t, 1.15) + 0.03;
      var cone = max((rr - cr) * 0.8, max(-p.y, p.y - H));
      cone += (sin(p.y * 7.0 + ang * 2.0 + wob * 4.0) * 0.025 + wob * 0.06) * (1.0 - t);
      let bw = select(1.3, 1.8, s == 2);
      let by = p.y - 0.03 - (0.10 * sin(ang * 2.0 + hp.seed) + 0.05 * sin(ang * 3.0)) * sat(rad - 0.8) + (rad - 0.8) * 0.10;
      let brim = max(abs(by) - 0.03, rad - bw);
      r = vec2f(smin(cone, brim, 0.08), 3.0);
      r = hU(r, max(abs(p.y - 0.17) - 0.09, rr - cr - 0.035), 4.0);
      if (fract(hp.seed * 0.71) > 0.4) { r = hU(r, sdBox(p - vec3f(0, 0.17, cr / 0.88 + 0.03), vec3f(0.13, 0.12, 0.04), 0.02), 5.0); }
    }
    case 3: {
      var c = sdE(p - vec3f(0.18, 0.36, 0.0), vec3f(1.12, 0.40, 1.08)) + wob * 0.12 + sin(ang * 9.0) * 0.015;
      c = smax(c, -(p.y - 0.02), 0.1);
      r = vec2f(c, 3.0);
      r = hU(r, max(abs(p.y - 0.08) - 0.1, rad - 0.88), 4.0);
      r = hU(r, length(p - vec3f(0.45, 0.2, 0.98)) - 0.09, 5.0);
    }
    case 4: {
      let tor = length(vec2f(rad - 0.80, (p.y - 0.22) * 0.85)) - 0.30 + sin(ang * 12.0 + (p.y - rad) * 9.0) * 0.02;
      r = vec2f(smin(tor, sdE(p - vec3f(0, 0.55, 0), vec3f(0.82, 0.55, 0.9)) + wob * 0.1, 0.1), 3.0);
      r = hU(r, sdCap(p, vec3f(0.95, 0.2, -0.1), vec3f(1.2, -2.4, 0.5), 0.17, 0.13) + sin(p.y * 8.0) * 0.01, 3.0);
      r = hU(r, length(p - vec3f(0, 0.28, 1.27)) - 0.13, 5.0);
      r = hU(r, length(p - vec3f(0, 0.28, 1.36)) - 0.08, 8.0);
    }
    case 5: {
      let band = max(abs(rad - 0.83) - 0.035, abs(p.y - 0.08) - 0.08);
      let k = abs(fract(ang / 6.2832 * 10.0) - 0.5) * 2.0;
      let pts = max(max(abs(rad - 0.83 - p.y * 0.1) - 0.025, (k * 0.5 - (0.5 - p.y)) * 0.4), -p.y);
      r = vec2f(min(band, pts), 5.0);
      r = hU(r, length(p - vec3f(0, 0.08, 1.0)) - 0.075, 8.0);
    }
    case 8: {
      let c = max(rad - (0.84 + p.y * 0.10), max(-p.y, p.y - 1.05 + 0.12 * cos(ang * 4.0)));
      r = vec2f(max(smin(c, sdE(p - vec3f(0, 1.0, 0), vec3f(0.9, 0.18, 1.0)), 0.1) + wob * 0.05, -p.y), 3.0);
      r = hU(r, max(abs(p.y - 0.16) - 0.18, rad - 0.97) + (vn3(p * 14.0) - 0.5) * 0.05, 6.0);
    }
    case 9: {
      let lift = 0.45 * smoothstep(0.6, 1.7, p.x);
      let brim = max(abs(p.y - 0.06 - lift + 0.05 * sin(ang * 3.0)) - 0.035, rad - 1.65) * 0.8;
      let crown = max(rad - (0.84 - p.y * 0.12), max(-p.y, p.y - 1.0 + 0.1 * exp(-p.x * p.x * 8.0)));
      r = vec2f(smin(brim, crown, 0.06), 3.0);
      r = hU(r, max(abs(p.y - 0.2) - 0.08, rad - 0.86), 4.0);
      var pl = sdCap(p, vec3f(-0.75, 0.3, 0.4), vec3f(-1.2, 1.15, -0.1), 0.08, 0.24);
      pl = smin(pl, sdCap(p, vec3f(-1.2, 1.15, -0.1), vec3f(-1.75, 0.75, -0.7), 0.24, 0.06), 0.2);
      r = hU(r, pl + (vn3(p * vec3f(8.0, 16.0, 8.0)) - 0.5) * 0.14, 7.0);
    }
    case 10: {
      let c = sdE(p0 - vec3f(0, 0.30, -0.12), vec3f(0.73 * w, 0.84, 0.93) + 0.07);
      r = vec2f(max(c, -(p.y - 0.02)), 3.0);
      r = hU(r, max(c - 0.02, abs(p.y - 0.07) - 0.05), 5.0);
    }
    default: {
      let c = max(sdCap(p, vec3f(0, 0.1, -0.1), vec3f(0, 1.9, -1.1), 0.80, 0.22), -p.y);
      r = vec2f(c, 3.0);
      r = hU(r, max(abs(p.y - 0.1) - 0.1, c - 0.03), 5.0);
      let v = sdCap(p * vec3f(0.8, 1, 1.6), vec3f(0, 1.9, -1.9), vec3f(0.3, -2.2, -1.3), 0.2, 0.9) * 0.6;
      r = hU(r, v + sin(p.x * 12.0) * 0.03, 7.0);
    }
  }
  return r;
}

fn headMap(pw: vec3f) -> vec2f {
  let p = headLocal(pw);
  let bs = length(p - vec3f(0, -0.05, 0.05)) - 1.45;
  var r = vec2f(bs, 0.0);
  if (bs < 0.3) { r.x = skullD(p); }
  r = hU(r, hairD(p), 1.0);
  if (p.y < 0.3) { r = hU(r, beardD(p), 2.0); }
  let h = hatD(p);
  if (h.x < r.x) { r = h; }
  return r;
}

struct HR { z: f32, cov: f32, lp: vec3f, n: vec3f, m: f32 };
fn segD(p: vec2f, a: vec2f, b: vec2f) -> vec2f { let pa = p - a; let ba = b - a; let t = sat(dot(pa, ba) / dot(ba, ba)); return vec2f(length(pa - ba * t), t); }
fn tapE(i: i32) -> vec3f {
  switch (i) { case 1: { return vec3f(1, -1, -1); } case 2: { return vec3f(-1, -1, 1); } case 3: { return vec3f(-1, 1, -1); } default: { return vec3f(1, 1, 1); } }
}
fn traceHead(p: vec2f, px: f32) -> HR {
  var r: HR; r.cov = 0.0; r.z = -10.0; r.m = 0.0;
  if (abs(p.x) > 2.7 || p.y > 3.6 || p.y < -3.4) { return r; }
  var t = 2.4; var hit = false; var minD = 1e3; var minT = 0.0; var minM = 0.0;
  var phase = 0; var pos = vec3f(p, t); var nn = vec3f(0); var q = pos;
  for (var i = 0; i < 130; i++) {
    let dm = headMap(q); let d = dm.x;
    if (phase == 0) {
      if (d < minD) { minD = d; minT = t; minM = dm.y; }
      if (d < 0.004) { hit = true; r.m = dm.y; } else { t -= clamp(d * 0.75, 0.006, 0.4); }
      if (hit || t < -2.4 || i == 120) {
        if (!hit) { if (minD > px * 1.5) { break; } t = minT; r.m = minM; }
        pos = vec3f(p, t); phase = 1; q = pos + tapE(1) * 0.012;
      } else { q = vec3f(p, t); }
    } else {
      nn += tapE(phase) * d; phase++;
      if (phase > 4) { break; }
      q = pos + tapE(phase) * 0.012;
    }
  }
  if (phase == 0) { return r; }
  r.cov = select(sat(1.0 - minD / (px * 1.5)) * 0.6, 1.0, hit);
  r.z = t; r.lp = headLocal(pos); r.n = normalize(nn + vec3f(0, 0, 1e-6));
  return r;
}

fn facePaint(lp: vec3f, skin: vec3f, Q: Prim) -> vec4f {
  let q = vec2f(abs(lp.x), lp.y);
  let front = smoothstep(0.25, 0.55, lp.z);
  var c = skin * (0.95 + 0.1 * fbm(lp.xy * 4.0 + lp.z + hp.seed, 2));
  var eye = 0.0;
  let blush = g2(q, vec2f(0.37, -0.36), vec2f(0.16, 0.13));
  let ty = -0.40 * hp.noseL;
  c *= mix(vec3f(1), vec3f(1.06, 0.84, 0.80), sat(blush + g2(lp.xy, vec2f(0, ty), vec2f(0.1, 0.09)) * 0.6) * (0.4 + Q.c.z * 0.6) * front);
  c *= mix(vec3f(1), vec3f(0.68, 0.58, 0.56), g2(q, vec2f(0.30, 0.04), vec2f(0.2, 0.13)) * front);
  c *= mix(vec3f(1), vec3f(0.62, 0.52, 0.50), g2(q, vec2f(0.17, 0.03), vec2f(0.06, 0.09)) * front);
  c *= mix(vec3f(1), vec3f(0.86, 0.80, 0.84), g2(q, vec2f(0.31, -0.13), vec2f(0.13, 0.05)) * (0.4 + hp.age * 0.6) * front);
  c *= mix(vec3f(1), vec3f(1.03, 1.0, 0.93), smoothstep(0.2, 0.5, lp.y));
  c *= mix(vec3f(1), vec3f(0.86, 0.87, 0.92), sat(smoothstep(-0.45, -0.8, lp.y) * (1.0 - hp.fem) * 0.8 + smoothstep(-0.6, -1.0, lp.y) * 0.3));
  c *= 1.0 - 0.7 * smoothstep(0.3, 0.8, g2(q, vec2f(0.062 * hp.noseW, ty - 0.085), vec2f(0.035, 0.02))) * front;
  let nl = segD(q, vec2f(0.17, ty - 0.02), vec2f(0.29, -0.78));
  let nls = (0.15 + hp.age * 0.6 + max(hp.fat, 0.0) * 0.2) * sin(nl.y * 3.14159);
  c *= 1.0 - 0.35 * nls * exp(-nl.x * nl.x / 0.0012) * front;
  let mw = 0.2 * Q.c.x; let mx = lp.x / mw;
  let my = -0.695 + Q.b.w * 0.035 * mx * mx;
  let inM = sat(1.0 - mx * mx);
  let lt = 1.0 + hp.fem * 0.35;
  let up = 0.05 * lt * pow(inM, 0.6) * (1.0 - 0.25 * exp(-mx * mx * 60.0)); let dn = 0.062 * lt * pow(inM, 0.8);
  let dy = lp.y - my;
  let lipM = smoothstep(-0.015, 0.015, min(up - dy, dy + dn)) * step(abs(mx), 1.0) * front;
  c = mix(c, skin * Q.col.rgb * select(1.08, 0.82, dy > 0.0), lipM * 0.8);
  c *= 1.0 - 0.75 * exp(-dy * dy / 0.00015) * smoothstep(1.15, 0.8, abs(mx)) * front;
  c *= 1.0 - 0.3 * g2(q, vec2f(mw + 0.01, my), vec2f(0.03, 0.04)) * front;
  c *= 1.0 - 0.25 * g2(lp.xy, vec2f(0, -0.85), vec2f(0.13, 0.04)) * front;
  let e = q - vec2f(0.31, 0.0);
  let ew = 0.125; let ex = e.x / ew;
  let sh = sat(1.0 - ex * ex);
  let upper = 0.056 * Q.c.y * pow(sh, 0.7) + 0.008 * ex; let lower = -0.040 * pow(sh, 0.8) + 0.008 * ex;
  let em = smoothstep(-0.006, 0.008, min(upper - e.y, e.y - lower)) * step(abs(ex), 1.0) * front;
  let crease = upper + 0.045;
  c *= 1.0 - 0.4 * exp(-(e.y - crease) * (e.y - crease) / 0.0004) * smoothstep(1.2, 0.6, abs(ex)) * front;
  c *= 1.0 - 0.2 * exp(-(e.y - lower + 0.015) * (e.y - lower + 0.015) / 0.0003) * sh * front;
  if (em > 0.0) {
    var ec = mix(vec3f(0.42, 0.37, 0.32), skin, 0.35);
    ec *= 0.5 + 0.5 * smoothstep(0.0, 0.04, upper - e.y);
    ec *= 0.6 + 0.4 * sh;
    if (Q.c.w > 0.5) {
      let ic = vec2f(e.x + sign(lp.x) * hp.yaw * 0.07, e.y - 0.008);
      let ir = length(ic);
      ec = mix(ec, Q.b.rgb * (0.5 + 0.8 * smoothstep(0.02, -0.04, ic.y)), smoothstep(0.058, 0.048, ir));
      ec = mix(ec, vec3f(0.01), smoothstep(0.026, 0.018, ir));
    }
    c = mix(c, ec, em); eye = em;
  }
  let lash = exp(-(e.y - upper) * (e.y - upper) / 0.0002) * smoothstep(1.25, 0.9, abs(ex - 0.05));
  c = mix(c, skin * vec3f(0.16, 0.11, 0.10), lash * 0.85 * front);
  let bx = (q.x - 0.10) / 0.44;
  let by = 0.175 + hp.brow * 0.035 + hp.fem * 0.035 + 0.06 * sin(sat(bx) * 2.6) + Q.a.w * 0.05 * (0.5 - bx);
  let bt = mix(0.042, 0.014, sat(bx)) * (1.0 - hp.fem * 0.35);
  let bm = smoothstep(bt, bt * 0.3, abs(q.y - by) + (vn2(vec2f(q.x * 60.0, q.y * 90.0)) - 0.5) * 0.02) * smoothstep(-0.05, 0.12, bx) * smoothstep(1.05, 0.85, bx);
  c = mix(c, Q.a.rgb, bm * 0.85 * smoothstep(0.2, 0.45, lp.z));
  if (hp.age > 0.35) {
    let a = (hp.age - 0.35) * 1.5;
    let fl = sin(lp.y * 60.0 + vn2(lp.xy * 5.0) * 4.0);
    c *= 1.0 - 0.12 * a * smoothstep(0.6, 1.0, fl) * g2(lp.xy, vec2f(0, 0.45), vec2f(0.35, 0.12)) * front;
    let cf = sin(atan2(e.y, e.x - 0.12) * 22.0);
    c *= 1.0 - 0.15 * a * smoothstep(0.5, 1.0, cf) * g2(e, vec2f(0.19, -0.01), vec2f(0.06, 0.08));
    let ml = segD(q, vec2f(mw + 0.03, -0.72), vec2f(mw + 0.05, -0.95));
    c *= 1.0 - 0.2 * a * exp(-ml.x * ml.x / 0.0006) * front;
  }
  if (hp.hair > 2 || hp.hair == 1) { c *= 1.0 - 0.35 * smoothstep(0.12, 0.0, hairline(lp) - lp.y); }
  if (hp.beard >= 2 && hp.beard != 5) { let top = mix(-0.80, -0.15, smoothstep(0.22, 0.62, q.x)); c = mix(c, c * 0.6 + Q.m.rgb * 0.3, smoothstep(0.12, -0.02, lp.y - top) * 0.7); }
  c *= mix(vec3f(1), vec3f(0.95, 0.8, 0.78), smoothstep(0.66, 0.74, q.x));
  c *= 1.0 - 0.4 * g2(vec2f(lp.z, lp.y), vec2f(-0.06, -0.13), vec2f(0.06, 0.13)) * step(0.68 * hp.w, q.x);
  return vec4f(c, eye);
}
`;
