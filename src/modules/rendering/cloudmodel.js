// Cloud density models and marchers: cumulus, overcast/storm deck with rain curtains, cloud sea.
import { LAYOUT_KM, STREET } from './cloudlayout.js';

export const MODEL = /* wgsl */`
@group(1) @binding(0) var nBase: texture_3d<f32>;
@group(1) @binding(1) var nDetail: texture_3d<f32>;
@group(1) @binding(2) var nWeather: texture_2d<f32>;
@group(1) @binding(3) var<uniform> CU: CloudU;
@group(1) @binding(4) var nDeck: texture_2d<f32>;
struct CloudU {
  a: vec4f,   // w, h, steps, frame
  b: vec4f,   // blend, rowOffset, rowStride, interleave
  c: vec4f,   // pano origin xyz, w
  d: vec4f,   // wind delta xyz, w reset
  prevVP: mat4x4f,
};

fn cSky() -> vec4f { return vec4f(rxP(RX_CLOUD9).xyz, rxP(RX_CLOUD0).w); }
const C_EARTH: f32 = 1600000.0;
const C_MAP: f32 = ${LAYOUT_KM * 1000}.0;
const C_WIND: vec2f = vec2f(${STREET[0]}, ${STREET[1]});
fn cHeight(p: vec3f, o: vec3f) -> f32 { let d = p.xz - o.xz; return p.y + dot(d, d) / (2.0 * C_EARTH); }
fn cSmin(a: f32, b: f32, k: f32) -> f32 { let h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }

fn cShellR(ro: vec3f, rd: vec3f, base: f32, thick: f32) -> vec2f {
  let rb = C_EARTH + base; let rt = rb + thick; let r0 = C_EARTH + ro.y;
  let b = r0 * rd.y;
  // numerically stable: c = (r0-R)(r0+R)
  let cb = (ro.y - base) * (r0 + rb); let ct = (ro.y - base - thick) * (r0 + rt);
  let db = b * b - cb; let dt = b * b - ct;
  if (dt < 0.0) { return vec2f(-1.0); }
  let st = sqrt(dt); let t0 = -b - st; let t1 = -b + st;
  if (t1 < 0.0) { return vec2f(-1.0); }
  var b0 = -1.0; var b1 = -1.0;
  if (db > 0.0) { let sb = sqrt(db); b0 = -b - sb; b1 = -b + sb; }
  if (cb < 0.0) { return vec2f(b1, t1); }
  if (ct < 0.0) { return vec2f(0.0, select(t1, b0, b0 > 0.0)); }
  return vec2f(max(t0, 0.0), select(t1, b0, b0 > 0.0));
}

struct CloudHit { L: vec3f, T: f32, depth: f32 };
fn cNone() -> CloudHit { var h: CloudHit; h.L = vec3f(0.0); h.T = 1.0; h.depth = 50000.0; return h; }
fn cMix(a: CloudHit, b: CloudHit, k: f32) -> CloudHit {
  var h: CloudHit; h.L = mix(a.L, b.L, k); h.T = mix(a.T, b.T, k); h.depth = min(a.depth, b.depth); return h;
}
fn cPhase(c: f32, k: f32) -> f32 { return mix(rxHG(c, 0.8 * k), rxHG(c, -0.3 * k), 0.45); }
fn cFlash(p: vec3f, att: f32) -> vec3f {
  let fl = rxP(RX_FLASH);
  if (fl.w <= 0.0) { return vec3f(0.0); }
  let fl2 = rxP(RX_FLASH2);
  let dv = p - fl.xyz; let q = dot(dv, dv) / (fl2.w * fl2.w);
  return fl2.rgb * fl.w * exp(-q * 1.5) / (1.0 + q * 8.0) * att;
}
// Aerial perspective on clouds: fade toward the sky behind, then dissolve at the far limit.
fn cFinish(h0: CloudHit, rd: vec3f, dsum: f32, wsum: f32, fadeD: f32, e0: f32, e1: f32) -> CloudHit {
  var hit = h0;
  if (wsum > 1e-4) {
    hit.depth = dsum / wsum;
    if (hit.T < 0.02) { hit.L /= (1.0 - hit.T); hit.T = 0.0; }
    let fade = 1.0 - exp(-hit.depth / fadeD);
    let edge = smoothstep(e0, e1, hit.depth);
    let a = 1.0 - hit.T;
    let sky = atSkyLUT(normalize(vec3f(rd.x, max(rd.y, 0.02), rd.z)));
    hit.L = mix(hit.L, sky * a, fade * 0.92);
    hit.L *= 1.0 - edge; hit.T = mix(hit.T, 1.0, edge);
  }
  return hit;
}

// ------------------------------------------------------------------ cumulus
// x = inside distance (field units ~ km), y = top height (m), z = tower coreness (linear in radius), w = dome
fn cuCol(xz: vec2f, lod: f32) -> vec4f {
  let C0 = cSky(); let C1 = rxP(RX_CLOUD1); let C5 = rxP(RX_CLOUD5); let C6 = rxP(RX_CLOUD6);
  let m = textureSampleLevel(nWeather, linearRepeat, (xz + C1.xy) / C_MAP, lod);
  let f = m.r - C5.x;
  let grow = sqrt(saturate1(f / 0.8));
  let hgt = m.g * mix(0.4, 0.62, C1.z);
  let top = min(hgt, 0.6) * C0.y * mix(0.35, 1.0, grow);
  return vec4f(f, top, m.b * min(C6.x * 1.25, 1.0) * smoothstep(-0.1, 0.4, f), m.a);
}
fn cuCeil(col: vec4f) -> f32 { return select(col.y, max(col.y, cSky().y * 0.85), col.z > 0.12); }
fn cuQ(p: vec3f, y: f32) -> vec3f {
  let C1 = rxP(RX_CLOUD1);
  let evo = rxP(RX_CLOUD3).w;
  let s = p.xz + C1.xy;
  return vec3f(s.x, y - evo, s.y) * rxP(RX_CLOUD4).x;
}
const CU_PAD: f32 = 0.4;
// Returns density; y = metres above base.
fn cuDen(p: vec3f, y: f32, col: vec4f, detail: f32, lod: f32) -> f32 {
  if (col.x < -CU_PAD || y <= 0.0 || y > cuCeil(col) + 380.0) { return 0.0; }
  let C0 = cSky(); let C1 = rxP(RX_CLOUD1); let C2 = rxP(RX_CLOUD2); let C6 = rxP(RX_CLOUD6);
  // signed inside distance in metres: sides from the layout, roof from the column height
  var hn = saturate1(y / col.y);
  let side = col.x * 1000.0 - hn * hn * 450.0;
  let roof = (col.y - y) * 0.8;
  var sd = cSmin(side, roof, 350.0);
  var tall = col.y;
  if (col.z > 0.12) {
    // towers are built as tapering columns so their flanks keep a true distance
    let th = C0.y * 0.85;
    let u = y / th;
    let r = col.z * 1.25 - 0.15 - u * u * u * 0.8 - u * 0.2;
    let sdT = r * 1400.0;
    let k = 300.0; let hh = max(k - abs(sd - sdT), 0.0) / k;
    sd = max(sd, sdT) + hh * hh * k * 0.25;
    let tw = smoothstep(0.12, 0.5, col.z);
    tall = mix(col.y, th * 0.8, tw);
    hn = saturate1(y / tall);
  }
  if (sd < -700.0) { return 0.0; }
  let q = cuQ(p, y);
  let n = textureSampleLevel(nBase, linearRepeat, q, lod);
  let n2 = textureSampleLevel(nBase, linearRepeat, q * 2.37 + vec3f(0.31, 0.17, 0.73), lod + 1.0);
  let bil = n.g * 0.62 + n2.b * 0.38;
  let shape = mix(n.r * 0.7 + n2.r * 0.3, bil, 0.4 + 0.5 * C1.z);
  // carve billows; calmer right at the condensation level so bases stay flat
  let amp = mix(600.0, 950.0, saturate1(tall / 2600.0)) * mix(0.3, 1.0, smoothstep(0.0, 350.0, y));
  sd += ((shape - 0.52) * 0.8 + (n.a - 0.5) * 0.3) * amp;
  let bottom = smoothstep(0.0, mix(200.0, 110.0, C1.z), y + (n2.a - 0.5) * 90.0 + (n.g - 0.5) * 50.0);
  var d = saturate1(sd / 260.0);
  let wk = C6.y * (1.0 - smoothstep(0.25, 0.85, hn));
  var wisp = 0.0;
  if (detail > 0.0 && sd > -300.0) {
    let evo = rxP(RX_CLOUD3).w * 0.0015;
    let dl = max(lod - 0.3, 0.0);
    let dn = textureSampleLevel(nDetail, linearRepeat, q * 5.3 + vec3f(0.0, -evo, 0.0) + (n2.a - 0.5) * 0.3, dl);
    let dn2 = textureSampleLevel(nDetail, linearRepeat, q * 14.1 + (dn.a - 0.5) * 0.3, dl + 1.0);
    let up = smoothstep(0.08, 0.45, hn);
    let fb = dn.r * 0.65 + dn2.r * 0.35;
    let fw = dn.g * 0.6 + dn2.g * 0.4;
    let e = (1.0 - mix(fw, fb, up)) * C2.w * detail + C2.w * 0.5 * (1.0 - detail);
    d = saturate1((d - e) * mix(1.6, 2.6, up));
    if (wk > 0.0) {
      // wispy fringe trailing off the edges, strongest low on the cloud
      let fr = saturate1(1.0 + (sd - 80.0) / 320.0);
      wisp = fr * fr * smoothstep(0.45, 0.85, fw * 0.75 + n2.a * 0.35) * 0.07 * wk * detail;
    }
  } else {
    // detail < 0: conservative bound used to find the entry point
    d = saturate1((d - C2.w * select(0.5, 0.1, detail < 0.0)) * 2.3);
    if (wk > 0.0 && sd > -240.0) { let fr = saturate1(1.0 + (sd - 80.0) / 320.0); wisp = fr * fr * smoothstep(0.45, 0.8, n2.a) * 0.04 * wk; }
  }
  return max(d, wisp) * bottom * C0.w;
}
// column lookup with wind shear: tops lean downwind
fn cuShear(xz: vec2f, y: f32) -> vec2f { return xz - C_WIND * (y * 0.2); }

fn cuMarch(ro: vec3f, rd: vec3f, tLimit: f32, steps: i32, jit: f32, hi: bool) -> CloudHit {
  var hit = cNone();
  let C0 = cSky(); let C3 = rxP(RX_CLOUD3); let C4 = rxP(RX_CLOUD4); let C6 = rxP(RX_CLOUD6);
  if (C0.z <= 0.005) { return hit; }
  var seg = cShellR(ro, rd, C0.x, C0.y);
  if (seg.x < 0.0 || seg.x > 70000.0) { return hit; }
  seg.y = min(min(seg.y, seg.x + C4.w), min(tLimit, 75000.0));
  if (seg.y <= seg.x) { return hit; }
  let L = rxP(RX_CLOUD_DIR).xyz;
  let sunC = rxP(RX_CLOUD_SUN).rgb; let amb = rxP(RX_CLOUD_AMB); let gnd = rxP(RX_CLOUD_GND).rgb;
  let mu = dot(rd, L);
  let ph0 = min(cPhase(mu, 1.0), 0.9) + min(rxHG(mu, 0.9), 4.0) * 0.12 * C3.z;
  let ph1 = cPhase(mu, 0.5); let ph2 = mix(0.0796, rxHG(mu, 0.25), 0.5);
  let sigma = C4.z;
  let qk = 96.0 / f32(steps) * select(1.8, 1.0, hi);
  let gk = 0.012 * qk;
  let smin = select(30.0, 10.0, hi);
  let smax = 450.0 * qk;
  var t = seg.x + clamp(seg.x * gk, smin, smax) * jit;
  var dsum = 0.0; var wsum = 0.0;
  let nl = select(4, 7, hi);
  let maxIt = steps * 2 + 40;
  var fine = 0; var backed = false;
  let back = saturate1(0.5 - mu * 0.5);
  let dark = rxP(RX_CLOUD2).z;
  for (var i = 0; i < maxIt; i++) {
    if (t > seg.y || hit.T < 0.02) { break; }
    var ds = clamp(t * gk, smin, smax);
    if (i > maxIt - 60) { ds *= 1.0 + f32(i - (maxIt - 60)) * 0.04; }
    let p = ro + rd * t;
    let y = cHeight(p, ro) - C0.x;
    let wl = clamp(log2(max(t / 6000.0, 1.0)), 0.0, 3.0);
    let col = cuCol(cuShear(p.xz, y), wl);
    if (col.x < -CU_PAD || y > cuCeil(col) + 380.0) {
      var st = ds * select(3.0, 1.0, fine > 0);
      if (fine == 0 && col.x < -0.7) { st = max(st, min((-col.x - 0.3) * 400.0, 1000.0)); }
      t += st; fine = max(fine - 1, 0); if (fine == 0) { backed = false; } continue;
    }
    let lod = clamp(log2(max(t * C4.x * 128.0 * 0.002, 1.0)), 0.0, 4.0);
    var d = 1.0;
    if (fine == 0) { d = cuDen(p, y, col, -1.0, lod); }
    if (d <= 0.0) { t += ds * select(2.0, 1.0, fine > 0); fine = max(fine - 1, 0); if (fine == 0) { backed = false; } continue; }
    if (fine == 0 && !backed && t - ds * 1.5 > seg.x) { t -= ds * 1.5; fine = 6; backed = true; continue; }
    let det = select(0.6, 1.0 - smoothstep(16000.0, 36000.0, t), hi);
    d = cuDen(p, y, col, det, lod);
    if (d <= 0.002) { fine = max(fine - 1, 0); if (fine == 0) { backed = false; } t += ds * 0.8; continue; }
    fine = 6;
    if (d > 0.05) { ds = min(ds, max(0.7 / (d * sigma), ds * 0.25)); }
    if (d > 0.002) {
      var od = 0.0; var ls = max(14.0, t * 0.0035); var lt = ls * (fract(jit + f32(i) * 0.618) - 0.3);
      var lc = col;
      for (var j = 0; j < nl; j++) {
        let lp = p + L * (lt + ls * 0.5);
        let ly = cHeight(lp, ro) - C0.x;
        if (ly >= C0.y + 400.0 || ly <= 0.0) { break; }
        if (j >= 2) { lc = cuCol(cuShear(lp.xz, ly), wl + f32(j) * 0.4); }
        let o = cuDen(lp, ly, lc, select(0.0, det, j < 2), lod + f32(j) * 0.5) * ls;
        od += o;
        lt += ls; ls *= select(2.6, 2.05, hi);
      }
      od *= sigma;
      let ext = d * sigma;
      let ctop = mix(col.y, C0.y * 0.7, smoothstep(0.12, 0.6, col.z));
      let hn = saturate1(y / ctop);
      let ms = exp(-od) * ph0 + 0.8 * exp(-od * 0.3) * ph1 + 0.35 * exp(-od * 0.1) * ph2 + 0.09 * exp(-od * 0.03) * 0.0796;
      // powder: creases and thin edges darken when the sun is behind the viewer
      let pw = mix(1.0, 0.4 + 0.6 * saturate1(d * 1.3 + hn * 0.3), back * 0.9);
      var S = sunC * ms * pw;
      // sky light: occluded by the mass overhead and by nearby billows
      let over = max(ctop - y, 0.0);
      let core = saturate1(col.x / 1.0);
      let skyv = exp(-over / 1100.0 * (0.4 + 0.8 * core));
      var loc = 1.0;
      if (hi) { loc = mix(1.0, 0.6, saturate1(cuDen(p + vec3f(0.0, 120.0, 0.0), y + 120.0, col, 0.0, lod + 1.0))); }
      // gentle mottling across the flat underside
      let ao = mix(amb.w, 1.0, skyv) * loc * mix(0.8 + 0.4 * col.w, 1.0, hn);
      S += (amb.rgb * ao + gnd * (1.0 - hn) * (1.0 - hn)) * C3.y;
      S *= 1.0 - dark * (1.0 - hn * 0.7);
      S += cFlash(p, 0.35 + 0.65 * exp(-d * 1.2 - od * 0.05));
      let st = exp(-ext * ds);
      let w = hit.T * (1.0 - st);
      hit.L += S * w; dsum += t * w; wsum += w;
      hit.T *= st;
    }
    t += ds;
  }
  return cFinish(hit, rd, dsum, wsum, C4.y, 40000.0, 72000.0);
}

// ------------------------------------------------------------------ overcast and storm deck
const DK_MAP: f32 = 16000.0;
// x = bottom (m above layer base), y = top, z = heaviness 0..1, w = turbulence
fn dkCol(xz: vec2f, lod: f32) -> vec4f {
  let C0 = cSky(); let C1 = rxP(RX_CLOUD1); let storm = rxP(RX_CLOUD5).z;
  let s = xz + C1.xy;
  let a = textureSampleLevel(nDeck, linearRepeat, s / DK_MAP, lod);
  let b = textureSampleLevel(nDeck, linearRepeat, vec2f(s.y, -s.x) / (DK_MAP * 0.41) + 0.31, lod);
  let heavy = a.r * 0.5 + a.a * 0.5 + (b.a - 0.5) * 0.5;
  let hv = smoothstep(0.3, 0.7, heavy);
  // heavier cells hang lower, with pouched undersides
  let bot = 520.0 - hv * mix(160.0, 300.0, storm) - (b.g - 0.5) * mix(140.0, 260.0, storm) + (a.b - 0.5) * 240.0 * storm;
  let top = bot + mix(700.0, 1300.0, hv) * mix(0.8, 1.5, storm) + a.g * 500.0;
  return vec4f(max(bot, 220.0), min(top, C0.y), hv, mix(a.b, b.b, 0.45));
}
fn dkDen(p: vec3f, y: f32, col: vec4f, detail: f32, lod: f32) -> f32 {
  let C0 = cSky(); let C1 = rxP(RX_CLOUD1); let storm = rxP(RX_CLOUD5).z;
  let s = p.xz + C1.xy;
  let evo = rxP(RX_CLOUD3).w;
  // stretched horizontally into layers, warped by the turbulence channel
  let wv = (col.w - 0.5) * 700.0 * (0.4 + storm);
  let q = vec3f(s.x + wv, (y - evo) * mix(1.7, 1.25, storm), s.y - wv * 0.6) / 4600.0;
  let n = textureSampleLevel(nBase, linearRepeat, q, lod);
  let n2 = textureSampleLevel(nBase, linearRepeat, q * 2.6 + 0.37, lod + 1.0);
  let shape = mix(n.r, n.g, 0.3 + 0.4 * storm) * 0.78 + mix(n2.r, n2.b, 0.5) * 0.22;
  let rel = y - col.x + (shape - 0.5) * mix(380.0, 620.0, storm);
  let thick = col.y - col.x;
  let body = smoothstep(0.0, mix(300.0, 220.0, storm), rel) * (1.0 - smoothstep(thick * 0.6, thick, rel));
  // stacked shelves in storm cloud
  let shelf = 0.5 + 0.5 * sin(rel / 110.0 + n.a * 9.0 + col.w * 6.0);
  var d = body * (0.3 + 0.7 * saturate1(shape * 1.2 + col.z * 0.25 - 0.15)) * mix(1.0, 0.65 + 0.5 * shelf, storm * (1.0 - smoothstep(200.0, 700.0, rel)));
  // gaps in a broken deck
  let open = 1.0 - smoothstep(0.75, 0.97, C0.z);
  d *= mix(1.0, smoothstep(0.15, 0.5, col.z + n.a * 0.3), open);
  // ragged scud hanging in a second layer beneath the base
  if (storm > 0.05 && y < col.x + 150.0) {
    let sq = vec3f(s.x - evo * 3.0, y * 2.0, s.y) / 3400.0 + 0.5;
    let sn = textureSampleLevel(nBase, linearRepeat, sq, lod + 0.5);
    let dy = (y - (col.x - 230.0)) / 150.0;
    let sc = smoothstep(0.6, 0.8, sn.r * 0.5 + sn.g * 0.3 + col.w * 0.4) * exp(-dy * dy) * storm;
    d = max(d, sc * 0.3);
  }
  if (d > 0.0 && detail > 0.0) {
    let dq = vec3f(s.x, y * 1.4 - evo * 2.0, s.y) / 1300.0;
    let dn = textureSampleLevel(nDetail, linearRepeat, dq + (n.a - 0.5) * 0.5, max(lod - 0.5, 0.0));
    let dn2 = textureSampleLevel(nDetail, linearRepeat, dq * 3.1 + (dn.a - 0.5) * 0.3, lod + 0.5);
    let e = (1.0 - (mix(dn.g, dn.r, 0.4 + 0.3 * storm) * 0.75 + dn2.r * 0.25)) * 0.45 * detail;
    d = saturate1((d - e * (1.0 - d * 0.5)) * 1.5);
  }
  return d * smoothstep(0.0, 80.0, y);
}
fn dkMarch(ro: vec3f, rd: vec3f, tLimit: f32, steps: i32, jit: f32, hi: bool) -> CloudHit {
  var hit = cNone();
  let C0 = cSky(); let C2 = rxP(RX_CLOUD2); let C4 = rxP(RX_CLOUD4); let C5 = rxP(RX_CLOUD5);
  let storm = C5.z;
  let base = C0.x - 300.0;
  var seg = cShellR(ro, rd, base, C0.y);
  if (seg.x < 0.0 || seg.x > 60000.0) { return hit; }
  seg.y = min(min(seg.y, seg.x + 26000.0), tLimit);
  if (seg.y <= seg.x) { return hit; }
  let L = rxP(RX_CLOUD_DIR).xyz;
  let sunC = rxP(RX_CLOUD_SUN).rgb; let amb = rxP(RX_CLOUD_AMB).rgb; let gnd = rxP(RX_CLOUD_GND).rgb;
  let mu = dot(rd, L);
  let sigma = mix(0.014, 0.018, storm) * C0.w;
  let qk = 96.0 / f32(steps) * select(1.8, 1.0, hi);
  let gk = 0.018 * qk;
  var t = seg.x + clamp(seg.x * gk, 20.0, 500.0) * jit;
  var dsum = 0.0; var wsum = 0.0;
  let maxIt = steps + 30;
  // key direction for relief: from above and to the side of the sun
  let K = normalize(vec3f(L.x, mix(0.55, 0.3, storm), L.z));
  for (var i = 0; i < maxIt; i++) {
    if (t > seg.y || hit.T < 0.02) { break; }
    var ds = clamp(t * gk, 20.0, 500.0 * qk);
    if (i > maxIt - 25) { ds *= 2.5; }
    let p = ro + rd * t;
    let y = cHeight(p, ro) - base;
    let wl = clamp(log2(max(t / 5000.0, 1.0)), 0.0, 3.0);
    let col = dkCol(p.xz, wl);
    if (y < col.x - 550.0 || y > col.y + 350.0) { t += ds * 2.0; continue; }
    let lod = clamp(log2(max(t / 4600.0 * 128.0 * 0.0022, 1.0)), 0.0, 4.0);
    let det = select(0.5, 1.0 - smoothstep(9000.0, 22000.0, t), hi);
    let d = dkDen(p, y, col, det, lod);
    if (d > 0.003) {
      let ext = d * sigma;
      ds = min(ds, max(0.7 / ext, ds * 0.5));
      let hn = saturate1((y - col.x) / (col.y - col.x));
      var od = 0.0; var ls = 70.0; var lt = ls * jit;
      let nl = select(2, 4, hi);
      for (var j = 0; j < nl; j++) {
        let o = K * (lt + ls * 0.5);
        od += dkDen(p + o, y + o.y, col, 0.0, lod + 0.5 + f32(j) * 0.7) * ls;
        lt += ls; ls *= 2.3;
      }
      od *= sigma;
      // light diffusing down through the column: thin cells glow, heavy cells go dark
      let thru = mix(mix(1.5, 1.8, storm), mix(0.6, 0.4, storm), col.z) * mix(mix(0.7, 0.65, storm), mix(1.3, 1.4, storm), col.w);
      let relief = mix(0.5, 0.5, storm) + mix(1.0, 1.1, storm) * exp(-od * 0.22);
      // pouches that hang lowest catch a little side light; recesses above them stay dim
      let hang = saturate1((col.x + 150.0 - y) / 400.0);
      let vert = mix(0.75, 1.5, hn) + hang * 0.25 * storm;
      var S = amb * thru * relief * vert;
      S += sunC * (exp(-od * 0.5) * 0.08 + exp(-od * 0.12) * 0.05) * (0.6 + min(rxHG(mu, 0.5), 0.4) * 4.0) * mix(1.0, 0.4, col.z);
      S += gnd * 0.5 * (1.0 - hn);
      S *= 1.0 - C2.z * 0.45 * (1.0 - hn);
      S += cFlash(p, (0.7 + 1.2 * exp(-od * 0.2)) * (0.7 + 0.8 * (1.0 - col.z)));
      let st = exp(-ext * ds);
      let w = hit.T * (1.0 - st);
      hit.L += S * w; dsum += t * w; wsum += w;
      hit.T *= st;
      t += ds;
    } else { t += ds * 1.5; }
  }
  return cFinish(hit, rd, dsum, wsum, C4.y, 25000.0, 55000.0);
}

// Distant rain shafts hanging from the heaviest cells.
fn rainCurtain(ro: vec3f, rd: vec3f, tLimit: f32, jit: f32, hi: bool) -> CloudHit {
  var hit = cNone();
  let C0 = cSky(); let C1 = rxP(RX_CLOUD1); let k = rxP(RX_CLOUD5).w;
  let top = C0.x + 200.0;
  var t0 = 900.0; var t1 = min(tLimit, 14000.0);
  if (rd.y > 1e-3) { t1 = min(t1, (top - ro.y) / rd.y); }
  else if (rd.y < -1e-3) { t1 = min(t1, (ro.y + 50.0) / -rd.y); }
  if (ro.y > top) { if (rd.y > -1e-3) { return hit; } t0 = max(t0, (ro.y - top) / -rd.y); }
  if (t1 <= t0) { return hit; }
  let n = select(10, 28, hi);
  let amb = rxP(RX_CLOUD_AMB).rgb; let sunC = rxP(RX_CLOUD_SUN).rgb;
  let evo = rxP(RX_CLOUD3).w;
  var dsum = 0.0; var wsum = 0.0;
  var tp = t0;
  let span = 14000.0 - t0;
  for (var i = 0; i < n; i++) {
    let f1 = (f32(i) + 1.0) / f32(n); let tn = min(t0 + span * (f1 * f1 * 0.75 + f1 * 0.25), t1);
    let ds = tn - tp; if (ds <= 0.0) { break; }
    let t = tp + ds * jit; tp = tn;
    let p = ro + rd * t;
    let h = cHeight(p, ro);
    let below = max(top - h, 0.0);
    // shafts slant with the wind
    let xz = p.xz + C_WIND * below * 0.5;
    let s = xz + C1.xy;
    // discrete shafts on a jittered grid
    let G = 2200.0;
    let g = s / G; let gi = floor(g);
    var cell = 0.0;
    let hh = hash33(vec3f(gi, 7.0));
    if (hh.z < 0.7) {
      let c = (gi + 0.36 + hh.xy * 0.28) * G;
      let r = 380.0 + 380.0 * fract(hh.z * 13.7);
      let dv = (s - c) / r;
      cell = 1.0 - smoothstep(0.35, 1.0, length(dv * vec2f(0.9, 1.3)));
    }
    if (cell <= 0.0) { continue; }
    let st = textureSampleLevel(nDeck, linearRepeat, s / 1800.0, 1.0);
    let st2 = textureSampleLevel(nBase, linearRepeat, vec3f(s.x / 1300.0, h / 9000.0 + evo * 0.004, s.y / 1300.0), 1.0);
    let streak = smoothstep(0.3, 0.7, st.b * 0.4 + st2.a * 0.4 + st2.r * 0.25);
    var d = cell * (0.15 + streak * streak * 1.6) * k;
    d *= smoothstep(0.0, 300.0, below) * mix(0.45, 1.0, smoothstep(100.0, 800.0, h)) * smoothstep(900.0, 1800.0, t);
    let ext = d * 0.0019;
    let tr = exp(-ext * ds);
    let w = hit.T * (1.0 - tr);
    let S = amb * (0.9 + 1.1 * streak) * mix(1.3, 0.85, saturate1(h / top)) + sunC * 0.02 + cFlash(p, 0.3);
    hit.L += S * w; dsum += t * w; wsum += w; hit.T *= tr;
  }
  if (wsum > 1e-4) { hit.depth = dsum / wsum; }
  return hit;
}

// ------------------------------------------------------------------ cloud sea
const SEA_MAP: f32 = 12000.0;
fn seaUV(xz: vec2f) -> vec2f { return xz + rxP(RX_CLOUD1).xy * 0.5 + vec2f(2100.0, 900.0); }
// Broad swell only. x = height, y = swell 0..1, z = roughness
fn seaSwell(s: vec2f, lod: f32) -> vec3f {
  let a = textureSampleLevel(nDeck, linearRepeat, s / SEA_MAP, lod);
  let w = (a.r - 0.5) * 4.0 + (a.a - 0.5) * 0.6;
  let u = dot(s, vec2f(-0.7, 0.714)) / 1400.0 * TAU + w;
  let u2 = dot(s, vec2f(0.3, 0.954)) / 2300.0 * TAU + w * 0.8;
  let wv = 0.5 + 0.5 * sin(u + 0.6 * sin(u));
  let swell = saturate1(wv * 0.6 + (0.5 + 0.5 * sin(u2)) * 0.3 + (a.r - 0.5) * 0.8 + 0.05);
  let rough = smoothstep(0.2, 0.85, swell * 0.65 + (a.a - 0.5) * 0.9 + 0.2);
  return vec3f(70.0 + swell * 130.0, swell, rough);
}
// x = surface height (m above base), y = swell, z = roughness, w = billow relief (-1..1)
fn seaCol(xz: vec2f, lod: f32) -> vec4f {
  let s = seaUV(xz);
  let sw = seaSwell(s, lod);
  let b = textureSampleLevel(nDeck, linearRepeat, vec2f(-s.y, s.x) / 5200.0 + 0.43, lod).g;
  let c = textureSampleLevel(nDeck, linearRepeat, s / 1900.0 + 0.71, lod + 1.0).g;
  let rel = (b - 0.5) * 1.3 + (c - 0.5) * 0.7;
  let h = sw.x + rel * mix(22.0, 75.0, sw.z);
  return vec4f(h, sw.y, sw.z, rel);
}
// signed depth below the billowed surface
fn seaSD(p: vec3f, y: f32, col: vec4f, detail: f32, lod: f32) -> f32 {
  var sd = col.x - y;
  if (abs(sd) > 50.0) { return sd; }
  let s = seaUV(p.xz);
  let evo = rxP(RX_CLOUD3).w * 0.3;
  let q = vec3f(s.x, y - evo, s.y) / 520.0;
  let n = textureSampleLevel(nBase, linearRepeat, q, lod);
  let fadeK = 1.0 - smoothstep(35.0, 50.0, abs(sd));
  sd += ((n.g * 0.6 + n.b * 0.4) - 0.5) * mix(18.0, 40.0, col.z) * fadeK;
  if (detail > 0.0 && abs(sd) < 25.0) {
    let dn = textureSampleLevel(nDetail, linearRepeat, q * 3.1 + (n.a - 0.5) * 0.3, max(lod - 0.5, 0.0));
    let dn2 = textureSampleLevel(nDetail, linearRepeat, q * 8.3 + (dn.a - 0.5) * 0.25, lod + 0.5);
    let k = detail * mix(0.6, 1.0, col.z) * (1.0 - smoothstep(15.0, 25.0, abs(sd)));
    sd += ((dn.r - 0.5) * 18.0 + (dn2.r - 0.5) * 8.0 + (dn2.g - 0.5) * 2.5) * k;
  }
  return sd;
}
fn seaD(sd: f32, y: f32) -> f32 { return saturate1(sd / 3.5) * smoothstep(0.0, 40.0, y); }
fn seaMarch(ro: vec3f, rd: vec3f, tLimit: f32, steps: i32, jit: f32, hi: bool) -> CloudHit {
  var hit = cNone();
  let C0 = vec4f(420.0, 400.0, 1.0, 1.0); let C3 = rxP(RX_CLOUD3);
  var seg = cShellR(ro, rd, C0.x, C0.y);
  if (seg.x < 0.0 || seg.x > 60000.0) { return hit; }
  seg.y = min(min(seg.y, seg.x + 30000.0), tLimit);
  if (seg.y <= seg.x) { return hit; }
  // keep some rake even under a high sun so the swells hold their form
  let L0 = rxP(RX_CLOUD_DIR).xyz;
  let L = normalize(vec3f(L0.x, min(L0.y, 0.5 * length(L0.xz) / 0.866), L0.z));
  let sunC = rxP(RX_CLOUD_SUN).rgb; let amb = rxP(RX_CLOUD_AMB).rgb; let gnd = rxP(RX_CLOUD_GND).rgb;
  let mu = dot(rd, L);
  let ph0 = min(cPhase(mu, 1.0), 0.7) + min(rxHG(mu, 0.9), 4.0) * 0.1;
  let ph1 = cPhase(mu, 0.5); let ph2 = mix(0.0796, rxHG(mu, 0.25), 0.5);
  let sigma = 0.3;
  let qk = 96.0 / f32(steps) * select(2.0, 1.0, hi);
  var t = seg.x;
  var dsum = 0.0; var wsum = 0.0;
  let maxIt = steps * 2;
  var inside = false; var prevT = t;
  let Lh = normalize(L.xz + vec2f(1e-4, 0.0)); let slope = L.y / max(length(L.xz), 1e-3);
  var shadeT = -1e9; var form = 0.5; var sh = 1.0; var lam = 0.5; var cav = 0.5;
  for (var i = 0; i < maxIt; i++) {
    if (t > seg.y || hit.T < 0.02) { break; }
    let p = ro + rd * t;
    let y = cHeight(p, ro) - C0.x;
    let wl = clamp(log2(max(t / 2000.0, 1.0)), 0.0, 5.0);
    let col = seaCol(p.xz, wl);
    let gap = y - col.x;
    let smin = clamp(t * 0.004, 1.0, 200.0) * qk;
    if (!inside && gap > 40.0) { prevT = t; t += clamp((gap - 30.0) * 0.9 / max(0.35, -rd.y + 0.25), smin * 2.0, 1500.0) * (0.85 + 0.3 * jit); continue; }
    let lod = clamp(log2(max(t / 520.0 * 128.0 * 0.0016, 1.0)), 0.0, 5.0);
    let det = select(0.0, 1.0 - smoothstep(2500.0, 8000.0, t), hi);
    if (!inside) {
      let sd0 = seaSD(p, y, col, 0.0, lod);
      let margin = 10.0 * det;
      if (sd0 < -margin) { prevT = t; t += clamp((-sd0 - margin) * 0.8, smin * 1.5, 300.0) * (0.8 + 0.4 * jit); continue; }
      inside = true;
      var a = prevT; var b = t;
      for (var k = 0; k < 4; k++) {
        let m = (a + b) * 0.5; let pm = ro + rd * m;
        if (seaSD(pm, cHeight(pm, ro) - C0.x, col, 0.0, lod) > -margin) { b = m; } else { a = m; }
      }
      t = a + smin * jit; prevT = t;
      continue;
    }
    let sd = seaSD(p, y, col, det, lod);
    let d = seaD(sd, y);
    if (d <= 0.002) {
      if (sd < -30.0) { inside = false; }
      var ds0 = clamp(-sd * 0.8, smin, 200.0);
      if (i > maxIt - 30) { ds0 *= 3.0; }
      prevT = t; t += ds0; continue;
    }
    var ds = clamp(1.0 / (d * sigma), smin * 0.5, smin * 2.0);
    if (i > maxIt - 30) { ds *= 3.0; }
    var od = 0.0; var ls = max(2.5, t * 0.003); var lt = ls * jit * 0.8;
    let nl = select(3, 5, hi);
    for (var j = 0; j < nl; j++) {
      let o = L * (lt + ls * 0.5);
      var lc = col; if (j >= 2) { lc = seaCol(p.xz + o.xz, wl); }
      od += seaD(seaSD(p + o, y + o.y, lc, select(0.0, det, j < 3), lod + f32(j) * 0.6), y + o.y) * ls;
      lt += ls; ls *= 2.1;
    }
    od *= sigma * 0.42;
    if (t - shadeT > 20.0 + t * 0.02) {
      shadeT = t;
      let s = seaUV(p.xz);
      // long shadows cast across the swells
      var far = -10.0; var fs = 120.0;
      let nf = select(3, 6, hi);
      for (var j = 0; j < nf; j++) {
        let c2 = seaCol(p.xz + Lh * fs, wl + 1.0 + f32(j) * 0.5);
        far = max(far, (c2.x - (y + fs * slope)) / (fs * 0.12 + 20.0));
        fs *= 1.8;
      }
      sh = 1.0 - smoothstep(-0.6, 1.4, far);
      // broad form of the swell
      let e = 150.0;
      let s0 = seaSwell(s, wl).x; let sx = seaSwell(s + vec2f(e, 0.0), wl).x; let sz = seaSwell(s + vec2f(0.0, e), wl).x;
      let nB = normalize(vec3f((s0 - sx) * 3.0, e, (s0 - sz) * 3.0));
      form = saturate1((dot(nB, L) - L.y) * 2.4 + 0.55);
      // form of the individual billows
      let e2 = 14.0 + t * 0.012;
      let hx = seaCol(p.xz + vec2f(e2, 0.0), wl).x; let hz = seaCol(p.xz + vec2f(0.0, e2), wl).x;
      let nF = normalize(vec3f(col.x - hx, e2, col.x - hz));
      lam = saturate1(dot(nF, L) * 0.8 + 0.45);
      cav = saturate1(0.5 + col.w * 1.2);
    }
    let hiS = smoothstep(0.2, 0.5, L.y);
    let ms = exp(-od) * ph0 + 0.6 * exp(-od * 0.3) * ph1 + mix(0.28, 0.2, hiS) * exp(-od * 0.1) * ph2 + mix(0.08, 0.05, hiS) * exp(-od * 0.03) * 0.0796;
    var S = sunC * ms * mix(0.3, 1.0, sh) * mix(mix(0.5, 0.4, hiS), mix(1.4, 1.6, hiS), form) * mix(mix(0.6, 0.45, hiS), mix(1.3, 1.5, hiS), lam);
    let ao = mix(mix(0.55, 0.45, hiS), 1.1, col.y) * mix(mix(0.6, 0.5, hiS), 1.2, cav) * mix(0.85, 1.1, lam);
    S += amb * ao * C3.y * mix(1.0, 0.85, hiS) + gnd * 0.1;
    S += cFlash(p, 0.5);
    let st = exp(-d * sigma * ds);
    let w = hit.T * (1.0 - st);
    hit.L += S * w; dsum += t * w; wsum += w;
    hit.T *= st;
    prevT = t; t += ds;
  }
  if (wsum > 1e-4) {
    hit.depth = dsum / wsum;
    if (hit.T < 0.02) { hit.L /= (1.0 - hit.T); hit.T = 0.0; }
    let a = 1.0 - hit.T;
    let hz = rxP(RX_CLOUD7); let hz2 = rxP(RX_CLOUD8);
    let toward = pow(saturate1(dot(normalize(rd.xz + vec2f(1e-5, 0.0)), Lh) * 0.5 + 0.5), 2.0);
    let sky = atSkyLUT(normalize(vec3f(rd.x, 0.015, rd.z)));
    let haze = mix(hz.rgb, hz2.rgb, toward);
    let fade = 1.0 - exp(-max(hit.depth - 400.0, 0.0) / hz.w);
    hit.L = mix(hit.L, haze * a, fade * 0.85);
    let edge = smoothstep(8000.0, 26000.0, hit.depth);
    hit.L = mix(hit.L, sky * a, edge);
    let gone = smoothstep(22000.0, 40000.0, hit.depth);
    hit.L *= 1.0 - gone; hit.T = mix(hit.T, 1.0, gone);
  }
  return hit;
}

fn cMarch(ro: vec3f, rd: vec3f, tLimit: f32, steps: i32, jit: f32, hi: bool) -> CloudHit {
  let C2 = rxP(RX_CLOUD2); let C5 = rxP(RX_CLOUD5);
  var hit = cNone();
  if (C2.x < 0.999) {
    if (C5.y < 0.999) { hit = cuMarch(ro, rd, tLimit, steps, jit, hi); }
    if (C5.y > 0.001) {
      let dk = dkMarch(ro, rd, tLimit, steps, jit, hi);
      if (C5.y > 0.999) { hit = dk; } else { hit = cMix(hit, dk, C5.y); }
    }
    if (C5.w > 0.01) {
      let rc = rainCurtain(ro, rd, min(tLimit, select(1e9, hit.depth + 500.0, hit.T < 0.5)), jit, hi);
      hit.L = rc.L + hit.L * rc.T; hit.T *= rc.T;
      if (rc.T < 0.9) { hit.depth = min(hit.depth, rc.depth); }
    }
  }
  if (C2.x > 0.001) {
    let s = seaMarch(ro, rd, tLimit, steps, jit, hi);
    if (C2.x > 0.999) { hit = s; } else { hit = cMix(hit, s, C2.x); }
  }
  return hit;
}
fn cJitter(px: vec2f) -> f32 { return fract(ign(px) + CU.a.w * 0.61803399); }
`;
