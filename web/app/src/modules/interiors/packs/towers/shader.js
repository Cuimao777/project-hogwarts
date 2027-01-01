// Procedural surface patterns for the towers pack, layered on the shared interior shader.
// Each entry falls back to its plain defineMat() look when the derived shader is unavailable.
import { MATS } from '../../lib.js';

// name -> [pattern id, scale, extra]
export const PATTERNS = {
  towers_chintz: [20, 4.0, 0],
  towers_kilim: [21, 1, 0],
  towers_kilim2: [21, 1, 1],
  towers_kilim3: [21, 1, 2],
  towers_kilim4: [21, 1, 3],
  towers_roundrug: [22, 1, 0],
  towers_stars: [23, 1, 0],
  towers_shade: [24, 1, 0],
  towers_shade2: [24, 1, 1],
  towers_paisley: [25, 4, 0],
  towers_orb: [26, 1, 0],
  towers_china: [27, 1, 0],
  towers_plume: [28, 1, 0],
};

const CODE = /* wgsl */`
fn twAA(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(-w, w, d); }
fn twLeaf(p: vec2f, l: f32, w: f32) -> f32 { let q = p / vec2f(l, w); return (length(vec2f(q.x, q.y * (1.0 + 0.6 * q.x * q.x))) - 1.0) * w; }

// cabbage-rose chintz. returns rgb; ground tinted by tint
fn twChintz(uv: vec2f, tint: vec3f, aa: f32) -> vec3f {
  var c = vec3f(0.62, 0.55, 0.45) * mix(vec3f(1.0), tint * 1.25, 0.75);
  let rose = mix(vec3f(0.5, 0.04, 0.07), tint * vec3f(0.9, 0.2, 0.3), 0.25);
  let leafc = vec3f(0.10, 0.17, 0.07);
  // trailing stems
  let sv = sin(uv.x * 3.1 + sin(uv.y * 2.3) * 1.5) * sin(uv.y * 2.7 + sin(uv.x * 1.9));
  c = mix(c, leafc * 1.3, twAA(abs(sv) - 0.035, aa * 3.0) * 0.7);
  for (var L = 0; L < 2; L++) {
    let fl = f32(L);
    let sc = 1.0 + fl * 0.9;
    var p = rot2(fl * 0.7) * uv * sc + fl * 3.7;
    p.x += 0.5 * (floor(p.y) % 2.0);
    let id = floor(p); let h = hash22(id + fl * 11.0);
    var q = fract(p) - 0.5 - (h - 0.5) * 0.16;
    q = rot2(h.x * 6.28) * q;
    let w = aa * sc;
    let R = 0.2 + 0.05 * h.y;
    // leaves
    for (var i = 0; i < 5; i++) {
      let a = f32(i) * 1.3 + h.y * 3.0;
      let lq = rot2(a) * q - vec2f(R * 1.1, 0.0);
      let d = twLeaf(lq, R * 0.62, R * 0.36);
      let vein = 0.8 + 0.4 * smoothstep(0.0, 0.02, abs(lq.y));
      c = mix(c, leafc * (0.7 + 0.6 * hash11(f32(i) + h.x * 9.0)) * vein, twAA(d, w));
    }
    // small buds
    let bq = q - vec2f(-0.3, 0.3);
    c = mix(c, mix(rose, vec3f(0.7, 0.5, 0.15), step(0.5, h.x) * fl), twAA(length(bq) - 0.05 - 0.015 * sin(atan2(bq.y, bq.x) * 5.0), w));
    // rose
    let r = length(q) / R; let a = atan2(q.y, q.x);
    let edge = 1.0 + 0.08 * sin(a * 6.0 + h.x * 5.0);
    let m = twAA((r - edge) * R, w);
    let ring = r * 4.0 + 0.35 * sin(a * 5.0 + floor(r * 4.0) * 1.3);
    let pet = fract(ring);
    var rc = mix(rose * 0.55, mix(rose, vec3f(0.85, 0.6, 0.55), 0.55), pet * (0.4 + 0.6 * r));
    rc = mix(rc, rose * 0.4, smoothstep(0.25, 0.0, r));
    if (L == 1) { rc = mix(rc, vec3f(0.6, 0.42, 0.2), 0.5 * step(0.5, h.y)); }
    c = mix(c, rc, m);
  }
  return c;
}

fn twPaisley(uv: vec2f) -> f32 {
  var p = uv; p.x += 0.5 * (floor(p.y) % 2.0);
  var q = fract(p) - 0.5;
  q = rot2(0.6) * q;
  q.x -= 0.9 * max(q.y + 0.1, 0.0) * max(q.y + 0.1, 0.0) * 2.0;
  let tail = max(abs(q.x) - 0.17 * (1.0 - smoothstep(-0.1, 0.4, q.y)), max(q.y - 0.4, -0.1 - q.y));
  let d = min(length(q - vec2f(0.0, -0.1)) - 0.17, tail);
  let inner = abs(fract(d * 22.0) - 0.5);
  var m = (1.0 - smoothstep(-0.01, 0.01, d)) * (0.45 + 0.55 * step(0.25, inner));
  let g = fract(p + 0.5) - 0.5;
  m = max(m, (1.0 - smoothstep(0.05, 0.07, length(g) + 0.02 * sin(atan2(g.y, g.x) * 6.0))) * 0.8);
  return m;
}

fn twPal(v: f32, i: i32) -> vec3f {
  // 0 field, 1 dark, 2 light, 3 accent, 4 second
  if (v < 0.5) { switch i { case 0: { return vec3f(0.20, 0.03, 0.025); } case 1: { return vec3f(0.03, 0.025, 0.05); } case 2: { return vec3f(0.42, 0.32, 0.2); } case 3: { return vec3f(0.36, 0.18, 0.05); } default: { return vec3f(0.06, 0.1, 0.1); } } }
  if (v < 1.5) { switch i { case 0: { return vec3f(0.05, 0.05, 0.09); } case 1: { return vec3f(0.16, 0.03, 0.03); } case 2: { return vec3f(0.4, 0.3, 0.2); } case 3: { return vec3f(0.3, 0.12, 0.05); } default: { return vec3f(0.25, 0.17, 0.07); } } }
  if (v > 2.5) { switch i { case 0: { return vec3f(0.16, 0.025, 0.025); } case 1: { return vec3f(0.035, 0.03, 0.05); } case 2: { return vec3f(0.34, 0.26, 0.17); } case 3: { return vec3f(0.28, 0.16, 0.06); } default: { return vec3f(0.07, 0.1, 0.08); } } }
  switch i { case 0: { return vec3f(0.26, 0.09, 0.04); } case 1: { return vec3f(0.06, 0.03, 0.025); } case 2: { return vec3f(0.45, 0.36, 0.24); } case 3: { return vec3f(0.08, 0.12, 0.12); } default: { return vec3f(0.14, 0.03, 0.04); } }
}
fn twKilim(uv: vec2f, v: f32, aa: f32) -> vec3f {
  let asp = vec2f(1.0, 1.45);
  let q = (uv - 0.5) * asp; let a = abs(q);
  let d = min(0.5 - a.x, 0.725 - a.y);
  var c = twPal(v, 0);
  // stepped lozenges
  let n = select(vec2f(3.0, 4.0), vec2f(5.0, 7.0), v > 1.5);
  var g = q * n.x * 2.2;
  if (v > 0.5 && v < 1.5) { g = q * 9.0; g.x += 0.5 * (floor(g.y) % 2.0); }
  let cell = fract(g + 0.5) - 0.5;
  let st = floor(abs(cell) * 12.0) / 12.0;
  let lz = st.x + st.y;
  let cid = hash12(floor(g + 0.5));
  c = mix(c, twPal(v, 1), step(lz, 0.46));
  c = mix(c, select(twPal(v, 3), twPal(v, 4), cid > 0.5), step(lz, 0.36));
  c = mix(c, twPal(v, 2), step(abs(lz - 0.27), 0.03));
  c = mix(c, twPal(v, 0), step(lz, 0.18));
  c = mix(c, twPal(v, 2), step(lz, 0.07));
  if (v < 0.5) {
    let m = (floor(a.x * 40.0) / 40.0) / 0.3 + (floor(a.y * 40.0) / 40.0) / 0.45;
    if (m < 1.0) { c = twPal(v, 1); let k = fract(m * 4.0); c = mix(c, twPal(v, 3), step(0.7, k)); c = mix(c, twPal(v, 0), step(m, 0.5)); c = mix(c, twPal(v, 2), step(m, 0.2)); }
    c = mix(c, twPal(v, 2), step(abs(m - 1.03), 0.04));
  }
  if (v > 2.5) {
    c = twPal(v, 0);
    var f = q * 16.0; f.x += 0.5 * (floor(f.y) % 2.0);
    let fc = fract(f) - 0.5; let fa = atan2(fc.y, fc.x);
    let fh = hash12(floor(f));
    c = mix(c, select(twPal(v, 1), twPal(v, 4), fh > 0.6), twAA(length(fc) - 0.26 - 0.08 * cos(fa * 6.0), aa * 16.0));
    c = mix(c, twPal(v, 3), twAA(length(fc) - 0.1, aa * 16.0));
    // corner spandrels
    let cq = (vec2f(0.37, 0.595) - a) / vec2f(0.2, 0.24);
    let cd = length(cq) + 0.04 * sin(atan2(cq.y, cq.x) * 14.0);
    c = mix(c, twPal(v, 2), twAA(cd - 1.06, aa * 5.0)); c = mix(c, twPal(v, 1), twAA(cd - 1.0, aa * 5.0));
    // lobed medallion
    let mq = q / vec2f(0.24, 0.36); let ma = atan2(mq.y, mq.x);
    let md = length(mq) * (1.0 + 0.25 * abs(sin(ma * 2.0))) + 0.05 * sin(ma * 16.0);
    let pend = length((a - vec2f(0.0, 0.42)) / vec2f(0.05, 0.07));
    c = mix(c, twPal(v, 1), twAA(pend - 1.0, aa * 15.0));
    c = mix(c, twPal(v, 2), twAA(md - 1.08, aa * 4.0));
    c = mix(c, twPal(v, 1), twAA(md - 1.0, aa * 4.0));
    c = mix(c, twPal(v, 3), twAA(abs(md - 0.78) - 0.04, aa * 4.0));
    c = mix(c, twPal(v, 0), twAA(md - 0.6 - 0.08 * cos(ma * 8.0), aa * 4.0));
    c = mix(c, twPal(v, 2), twAA(md - 0.3 - 0.06 * cos(ma * 8.0), aa * 4.0));
    c = mix(c, twPal(v, 4), twAA(md - 0.15, aa * 4.0));
  }
  if (d < 0.13) {
    let along = select(q.y, q.x, (0.725 - a.y) < (0.5 - a.x));
    c = twPal(v, 1);
    let b = vec2f(fract(along * 14.0) - 0.5, (d - 0.07) / 0.07 - 0.5);
    if (d < 0.025 || d > 0.115) { c = mix(twPal(v, 0), twPal(v, 2), step(0.5, fract(along * 60.0)) * 0.5); }
    else if (d < 0.035 || d > 0.105) { c = twPal(v, 3); }
    else { let z = abs(b.x) + abs(b.y); c = mix(c, twPal(v, 4), step(z, 0.45)); c = mix(c, twPal(v, 2), step(z, 0.18)); }
  }
  return c;
}
fn twRoundRug(uv: vec2f, aa: f32) -> vec3f {
  let q = uv; let r = length(q); let a = atan2(q.y, q.x);
  let navy = vec3f(0.03, 0.032, 0.055); let red = vec3f(0.13, 0.03, 0.025); let gold = vec3f(0.24, 0.16, 0.07); let ivory = vec3f(0.26, 0.22, 0.17);
  var c = navy;
  // radiating star
  let k = 16.0; let sa = abs(fract(a / 6.2831853 * k) - 0.5) * 2.0;
  let star = 0.18 + 0.3 * pow(sa, 3.0);
  let star2 = 0.15 + 0.18 * pow(1.0 - sa, 3.0);
  // field of small motifs
  let ring = floor(r * 20.0); let cnt = max(6.0, floor(ring * 5.0));
  let cell = vec2f(fract(a / 6.2831853 * cnt + ring * 0.5) - 0.5, fract(r * 20.0) - 0.5);
  let mot = length(cell) - 0.22 - 0.08 * cos(atan2(cell.y, cell.x) * 4.0);
  c = mix(c, red * 1.1, twAA(mot, aa * 20.0) * 0.6);
  c = mix(c, gold, twAA(length(cell) - 0.07, aa * 20.0) * 0.5);
  c = mix(c, red, twAA(r - star2 - 0.12, aa));
  c = mix(c, gold * 0.8, twAA(r - star, aa));
  c = mix(c, red, twAA(r - star + 0.025, aa));
  c = mix(c, navy, twAA(r - star2, aa));
  c = mix(c, ivory, twAA(r - 0.08 - 0.03 * sa, aa));
  // borders
  if (r > 0.78) {
    c = red;
    let b = vec2f(fract(a / 6.2831853 * 48.0) - 0.5, (r - 0.88) / 0.12);
    let z = abs(b.x) + abs(b.y);
    c = mix(c, navy, twAA(z - 0.5, aa * 8.0));
    c = mix(c, gold, twAA(z - 0.25, aa * 8.0));
    c = mix(c, ivory * 0.8, twAA(abs(r - 0.8) - 0.008, aa));
    c = mix(c, ivory * 0.8, twAA(abs(r - 0.96) - 0.008, aa));
    if (r > 0.975) { c = navy; }
  }
  c = mix(c, gold, twAA(abs(r - 0.62) - 0.006, aa));
  return c;
}
`;

const SURF = /* wgsl */`
    case 20u: { // chintz
      let sc = m.params2.w; let uv = si.uv * sc; let aa = max(si.footprint * sc, 0.004);
      let fade = detailFade(si, 0.06);
      let avg = mix(vec3f(0.62, 0.55, 0.45) * mix(vec3f(1.0), si.color.rgb * 1.25, 0.75), vec3f(0.4, 0.2, 0.16), 0.3);
      var c = avg; if (fade > 0.01) { c = mix(avg, twChintz(uv, si.color.rgb, aa), fade); }
      (*s).albedo = c * m.baseColor.rgb * (0.85 + 0.3 * hgt);
    }
    case 21u, 22u: { // woven rugs
      let aa = max(si.footprint * 0.4, 0.002);
      var c: vec3f;
      if (mode == 21u) { c = twKilim(si.uv, m.params2.w, aa); } else { c = twRoundRug(si.uv, aa * 0.5); }
      let n = tnoise(wp.xz * 0.35).r; let n2 = tnoise(wp.xz * 3.0).g;
      let wear = smoothstep(0.5, 0.8, tnoise(wp.xz * 0.12 + 0.3).r);
      c *= (0.75 + 0.5 * n) * (0.85 + 0.3 * n2);
      c = mix(c, vec3f(luminance(c)) * vec3f(1.15, 1.0, 0.85), 0.22); c = mix(c, vec3f(luminance(c)) * 1.2 + 0.01, wear * 0.4);
      (*s).albedo = c * si.color.rgb * m.baseColor.rgb;
    }
    case 23u: { // painted firmament
      let uv = si.uv;
      let neb = fbm2(uv * 0.35, 4); let neb2 = fbm2(uv * 0.9 + 7.0, 3);
      var base = mix(vec3f(0.012, 0.018, 0.045), vec3f(0.03, 0.045, 0.09), smoothstep(0.3, 0.75, neb));
      base += vec3f(0.03, 0.02, 0.015) * smoothstep(0.55, 0.8, neb2) * 0.6;
      var e = vec3f(0.0);
      for (var L = 0; L < 3; L++) {
        let fl = f32(L); let sc = 1.3 + fl * 1.9;
        let p = uv * sc + fl * 13.1; let id = floor(p); let h = hash22(id); let mg = hash12(id + 5.1);
        let dd = length(fract(p) - 0.2 - h * 0.6) / sc;
        let r0 = (0.008 + 0.014 * mg * mg * mg) / (1.0 + fl * 0.6); let rad = max(r0, si.footprint * 0.6);
        let on = step(0.72 + fl * 0.04 - (neb - 0.5) * 0.5, mg);
        let tw = 0.75 + 0.25 * sin(t * (0.8 + h.x * 2.0) + h.y * 40.0);
        let inten = (1.5 - fl * 0.45) * (0.3 + 1.2 * pow(h.y, 3.0)) * clamp(r0 / rad * 1.5, 0.25, 1.0);
        e += mix(vec3f(1.0, 0.85, 0.65), vec3f(0.7, 0.8, 1.0), h.x) * exp(-dd * dd / (rad * rad)) * on * tw * inten;
      }
      // faint gilt graticule
      let r = length(uv); let an = atan2(uv.y, uv.x);
      let gl = min(abs(fract(r / 1.5) - 0.5) * 1.5, abs(fract(an / 6.2831853 * 28.0) - 0.5) * r * 0.2244);
      let line = (1.0 - smoothstep(0.004, 0.012 + si.footprint, gl)) * 0.5;
      (*s).albedo = (base + vec3f(0.25, 0.17, 0.06) * line) * si.color.rgb;
      (*s).emissive = (e + base * 0.25) * em * si.color.rgb * iComp();
      (*s).roughness = 0.8;
    }
    case 24u: { // lamplit silk
      var k = max(iLevel(), m.params2.z);
      k *= 0.95 + 0.05 * sin(t * 6.0 + wp.x * 3.0 + wp.z * 2.0);
      let pat = twPaisley(si.uv * 14.0);
      let nv = saturate1(dot(si.normal, si.V));
      let weave = 0.85 + 0.3 * tnoise(si.uv * 2.0).r;
      var c = si.color.rgb;
      var tr = 1.0;
      if (m.params2.w > 0.5) { tr = mix(1.0, 0.55, pat); c = mix(c, c * vec3f(1.0, 0.7, 0.6), pat); }
      else { tr = 0.75 + 0.25 * sin(si.uv.x * 110.0); }
      (*s).emissive = c * c * 1.3 * em * k * tr * weave * (0.4 + 0.8 * nv) * iComp();
      (*s).albedo = c * 0.25 * mix(1.0, 0.6, pat * m.params2.w);
      (*s).roughness = 0.7; (*s).sheen = 0.6;
    }
    case 25u: { // paisley shawl
      let sc = m.params2.w; let fade = detailFade(si, 0.02);
      let pat = mix(0.3, twPaisley(si.uv * sc), fade);
      let c2 = mix(si.color.rgb, vec3f(0.75, 0.5, 0.2), 0.65);
      (*s).albedo = mix(si.color.rgb * 0.8, c2, pat * 0.8) * m.baseColor.rgb * (0.85 + 0.3 * hgt);
    }
    case 26u: { // misty crystal
      let N = si.normal; let nv = saturate1(dot(N, si.V));
      let fr = pow(1.0 - nv, 2.5);
      let q = (si.localPos - si.V * 0.05) * 9.0;
      let w1 = fbm3(q + vec3f(0.0, t * 0.25, t * 0.1), 3);
      let w2 = fbm3(q * 1.7 + w1 * 2.0 - vec3f(t * 0.15, 0.0, 0.0), 3);
      let mist = smoothstep(0.35, 0.75, w2) * (0.3 + 0.7 * nv);
      (*s).albedo = si.color.rgb * 0.06;
      (*s).emissive = si.color.rgb * em * (mist * 1.8 + 0.2 + fr * 0.6) * iComp();
      (*s).roughness = 0.06;
    }
    case 27u: { // sprigged china: tint colours the painted band and flowers
      let lp = si.localPos; let an = atan2(lp.z, lp.x);
      let rr = length(lp.xz);
      let yy = select(lp.y, rr, lp.y < 0.02);
      let band = smoothstep(0.004, 0.0, abs(fract(yy * 22.0) - 0.5) * 0.045 - 0.004);
      let cell = vec2f(fract(an / 6.2831853 * 8.0) - 0.5, fract(yy * 22.0 + 0.5) - 0.5);
      let fl = 1.0 - smoothstep(0.12, 0.2, length(cell) + 0.06 * sin(atan2(cell.y, cell.x) * 5.0));
      let paint = (vec3f(1.0) - si.color.rgb);
      let pc = saturate1(max(paint.r, max(paint.g, paint.b)) * 3.0);
      let ink = clamp(si.color.rgb * si.color.rgb * 0.9 - paint * 0.8, vec3f(0.03), vec3f(1.0));
      let fade = detailFade(si, 0.01);
      let white = vec3f(0.72, 0.7, 0.66);
      (*s).albedo = mix(white, mix(white, ink, 0.25 + 0.75 * max(band * 0.8, fl) * fade + 0.2 * (1.0 - fade)), pc);
    }
    case 28u: { // plumage: fine overlapping scallops
      var p = si.uv * vec2f(70.0, 55.0);
      p.x += 0.5 * (floor(p.y) % 2.0);
      let cell = fract(p) - vec2f(0.5, 0.15);
      let d = length(cell * vec2f(1.0, 0.75));
      let fade = detailFade(si, 0.012);
      let edge = smoothstep(0.2, 0.65, d);
      let n = tnoise(si.uv * 5.0).r; let n2 = tnoise(si.uv * vec2f(30.0, 8.0)).g;
      let k = mix(1.0, 0.82 + 0.3 * edge, fade) * (0.9 + 0.2 * n2);
      let c = si.color.rgb;
      (*s).albedo = c * m.baseColor.rgb * k * (0.85 + 0.3 * n);
      let hot = smoothstep(0.15, 0.45, c.g);
      (*s).emissive = c * em * (0.12 + 1.4 * hot) * (0.7 + 0.6 * n) * (0.85 + 0.15 * sin(t * 2.0 + wp.y * 6.0)) * iComp();
    }
    default: {}`;

export async function installShader(W, ctx) {
  const M = W.mats; if (!M?.shader?.hooks?.surface) return;
  const src = M.shader.hooks.surface;
  const at = src.lastIndexOf('default: {}');
  if (at < 0) return;
  const surface = src.slice(0, at) + SURF.trim() + src.slice(at + 'default: {}'.length);
  const sh = await ctx.renderer.createShader({ name: 'interiors_towers', code: M.code + CODE, bindings: M.bindings, vertex: M.shader.hooks.vertex, surface, shade: M.shader.hooks.shade });
  if (!sh || sh.failed) { console.warn('[towers] pattern shader unavailable'); return; }
  for (const [name, [id, sc, ex]] of Object.entries(PATTERNS)) {
    const d = MATS[name], cur = d && ctx.materials.get(d.full); if (!cur) continue;
    const p = cur.def.params, p2 = cur.def.params2;
    const extra = id === 20 || id === 25 ? sc : ex;
    const patch = { shader: sh, params: [p[0], p[1], id, p[3]], params2: [p2[0], p2[1], p2[2], extra] };
    if (OVR[name]) Object.assign(patch, OVR[name]);
    ctx.materials.update(d.full, patch);
  }
}
// adjustments applied only when the pattern shader is live
const OVR = {
  towers_chintz: { color: [0.55, 0.52, 0.5] },
  towers_kilim: { color: [0.65, 0.63, 0.63] }, towers_kilim2: { color: [0.8, 0.8, 0.8] }, towers_kilim3: { color: [0.7, 0.7, 0.7] }, towers_kilim4: { color: [0.65, 0.65, 0.65] }, towers_roundrug: { color: [1, 1, 1] },
  towers_paisley: { color: [0.7, 0.7, 0.7] },
};
