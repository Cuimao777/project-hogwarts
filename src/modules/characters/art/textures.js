// GPU-baked procedural textures: tileable material detail and face masks.
import { FACE, EYE_X, EYE_Y, MOUTH_Y, NOSE_Y } from './head.js';

export const TEX = 512;
export const L_WRINKLE = 0, L_WEAVE = 1, L_KNIT = 2, L_HAIR = 3, L_GRAIN = 4, L_ORNATE = 5, L_PAGE = 6, L_DRAPE = 7;
export const L_FACE = 8;
export const N_FACES = 12; // 0-3 young male, 4-7 young female, 8-9 older male, 10-11 older female
export const N_LAYERS = L_FACE + N_FACES * 2;

const f = (x) => x.toFixed(5);

const BAKE = /* wgsl */`
@group(0) @binding(0) var dst: texture_storage_2d_array<rgba8unorm, write>;
const N: f32 = ${TEX}.0;
const TAU: f32 = 6.2831853;

fn hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hf(x: i32, y: i32, s: u32) -> f32 { return f32(hu((u32(x) * 1597334677u) ^ hu(u32(y) * 3812015801u + s * 2654435761u)) & 0xffffu) / 65535.0; }
fn wrapi(i: i32, p: i32) -> i32 { return ((i % p) + p) % p; }
// tileable value noise, period p cells
fn tn(uv: vec2f, p: vec2i, s: u32) -> f32 {
  let q = uv * vec2f(p); let i = vec2i(floor(q)); let fr = fract(q); let u = fr * fr * (3.0 - 2.0 * fr);
  let x0 = wrapi(i.x, p.x); let x1 = wrapi(i.x + 1, p.x); let y0 = wrapi(i.y, p.y); let y1 = wrapi(i.y + 1, p.y);
  return mix(mix(hf(x0, y0, s), hf(x1, y0, s), u.x), mix(hf(x0, y1, s), hf(x1, y1, s), u.x), u.y);
}
fn tfbm(uv: vec2f, p: vec2i, s: u32, oct: i32) -> f32 {
  var a = 0.5; var t = 0.0; var n = 0.0; var pp = p;
  for (var i = 0; i < oct; i++) { t += a * tn(uv, pp, s + u32(i) * 7u); n += a; a *= 0.5; pp *= 2; }
  return t / n;
}
fn vn(q: vec2f, s: u32) -> f32 {
  let i = vec2i(floor(q)); let fr = fract(q); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(hf(i.x, i.y, s), hf(i.x + 1, i.y, s), u.x), mix(hf(i.x, i.y + 1, s), hf(i.x + 1, i.y + 1, s), u.x), u.y);
}
fn g(x: f32, c: f32, w: f32) -> f32 { let d = (x - c) / w; return exp(-d * d); }
fn g2(p: vec2f, c: vec2f, w: vec2f) -> f32 { let d = (p - c) / w; return exp(-dot(d, d)); }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }

// ---- height fields for tileable layers
fn hWrinkle(uv: vec2f) -> f32 {
  let w = vec2f(tn(uv, vec2i(4, 4), 11u), tn(uv, vec2i(4, 4), 12u)) - 0.5;
  let q = uv + w * 0.18;
  let a = tfbm(q, vec2i(4, 6), 21u, 4);
  let r1 = 1.0 - abs(tn(q + vec2f(q.y, 0.0) * 1.0, vec2i(5, 3), 31u) * 2.0 - 1.0);
  let r2 = 1.0 - abs(tn(q - vec2f(q.y, 0.0), vec2i(4, 5), 32u) * 2.0 - 1.0);
  let m = ss(0.35, 0.65, tn(uv, vec2i(3, 3), 41u));
  return a * 0.6 + (r1 * r1 * m + r2 * r2 * (1.0 - m)) * 0.35;
}
fn hDrape(uv: vec2f) -> f32 {
  // long vertical pipes with pinched creases between them
  let w = (tn(uv, vec2i(3, 2), 51u) - 0.5) * 0.09;
  let q = vec2f(uv.x + w, uv.y);
  let a = tn(q, vec2i(8, 1), 52u); let b = tn(q, vec2i(15, 2), 53u); let c = tn(q, vec2i(4, 1), 54u);
  let r = abs(a * 2.0 - 1.0);
  let r2 = abs(b * 2.0 - 1.0);
  let amp = 0.4 + 0.6 * tn(q, vec2i(5, 2), 57u);
  return sqrt(r) * amp * 0.55 + r2 * 0.2 * amp + c * 0.3;
}
fn hWeave(uv: vec2f) -> f32 {
  let q = uv * 64.0;
  let tw = sin((q.x + q.y) * TAU * 0.5) * 0.5 + 0.5;
  let th = sin(q.x * TAU) * 0.5 + 0.5; let tv = sin(q.y * TAU) * 0.5 + 0.5;
  let fz = tn(uv, vec2i(128, 128), 61u);
  return tw * 0.45 + (th * tv) * 0.25 + fz * 0.3;
}
fn hKnit(uv: vec2f) -> f32 {
  // columns of V stitches
  let q = uv * vec2f(16.0, 20.0);
  let cx = fract(q.x) - 0.5; let side = abs(cx) * 2.0;
  let y = fract(q.y + side * 0.75);
  let lobe = sin(y * 3.14159) ;
  let across = sin(clamp(side, 0.0, 1.0) * 3.14159);
  let fib = tn(uv * vec2f(1.0, 1.0) + vec2f(side * 0.02, 0.0), vec2i(128, 96), 71u);
  return pow(max(lobe, 0.0), 0.7) * (0.35 + 0.65 * pow(max(across, 0.0), 0.6)) * 0.85 + fib * 0.15;
}
fn hGrain(uv: vec2f) -> f32 {
  let a = tfbm(uv, vec2i(24, 24), 81u, 3);
  let c = 1.0 - abs(tn(uv, vec2i(40, 40), 82u) * 2.0 - 1.0);
  return a * 0.6 + (1.0 - c * c * c) * 0.4;
}
fn hOrnate(uv: vec2f) -> f32 {
  // damask-like ogee lattice with small stars
  let q = uv * vec2f(4.0, 4.0);
  var c = fract(q) - 0.5;
  let row = floor(q.y);
  let q2 = vec2f(q.x + 0.5 * (row - 2.0 * floor(row * 0.5)), q.y);
  c = fract(q2) - 0.5;
  let r = length(c); let an = atan2(c.y, c.x);
  let star = 0.16 + 0.09 * cos(an * 6.0);
  let m1 = ss(star + 0.02, star - 0.02, r) * (0.6 + 0.4 * ss(0.03, 0.08, r));
  let ring = g(r, 0.33, 0.018);
  let d = abs(c.x) + abs(c.y);
  let lat = g(d, 0.62, 0.02) ;
  let pet = g(length(abs(c) - vec2f(0.36, 0.36)), 0.06, 0.03);
  return clamp(max(max(m1, ring * 0.7), max(lat * 0.6, pet * 0.8)), 0.0, 1.0);
}
fn hfield(l: u32, uv: vec2f) -> f32 {
  switch (l) {
    case 0u: { return hWrinkle(uv); }
    case 1u: { return hWeave(uv); }
    case 2u: { return hKnit(uv); }
    case 4u: { return hGrain(uv); }
    case 5u: { return hOrnate(uv); }
    default: { return hDrape(uv); }
  }
}

// ---------------- faces
struct FP { fem: f32, old: f32, eyeW: f32, eyeH: f32, tilt: f32, browT: f32, browA: f32, browY: f32, lipW: f32, lipH: f32, smile: f32, freck: f32, iris: vec3f, blush: f32, lid: f32, seed: f32 };

fn faceParams(i: u32) -> FP {
  var p: FP;
  p.fem = select(0.0, 1.0, (i >= 4u && i < 8u) || i >= 10u);
  p.old = select(0.0, 1.0, i >= 8u);
  let s = f32(i) * 1.618 + 0.3;
  let r = vec4f(hf(i32(i), 1, 99u), hf(i32(i), 2, 99u), hf(i32(i), 3, 99u), hf(i32(i), 4, 99u));
  let r2 = vec4f(hf(i32(i), 5, 99u), hf(i32(i), 6, 99u), hf(i32(i), 7, 99u), hf(i32(i), 8, 99u));
  p.seed = s;
  p.eyeW = 0.0150 + r.x * 0.0010 + p.fem * 0.0005;
  p.eyeH = (0.0054 + r.y * 0.0006 + p.fem * 0.0005) * (1.0 - p.old * 0.18);
  p.tilt = (r.z - 0.4) * 0.10 + p.fem * 0.03 - p.old * 0.06;
  p.browT = mix(0.0044, 0.0030, p.fem) * (0.85 + r.w * 0.35) * (1.0 + p.old * (1.0 - p.fem) * 0.3);
  p.browA = mix(0.0022, 0.0038, p.fem) * (0.7 + r2.x * 0.6);
  p.browY = 0.0185 + (r2.y - 0.5) * 0.004 + p.fem * 0.002;
  p.lipW = 0.0205 + (r2.z - 0.5) * 0.003;
  p.lipH = mix(0.85, 1.15, p.fem) * (0.85 + r2.w * 0.3) * (1.0 - p.old * 0.25);
  p.smile = 0.0012 + r.x * 0.0020;
  p.freck = select(0.0, 1.0, i == 1u || i == 6u);
  p.blush = 0.7 + r.w * 0.6 + p.fem * 0.2;
  p.lid = r2.x;
  var irises = array<vec3f, 6>(vec3f(0.10, 0.055, 0.03), vec3f(0.16, 0.10, 0.045), vec3f(0.085, 0.11, 0.14), vec3f(0.06, 0.035, 0.02), vec3f(0.10, 0.11, 0.07), vec3f(0.11, 0.115, 0.12));
  p.iris = irises[(i * 5u + 1u) % 6u];
  if (i == 9u) { p.smile = -0.003; p.browY -= 0.003; p.tilt = 0.1; }
  if (i == 11u) { p.smile = -0.002; p.lipH *= 0.8; }
  if (i == 8u) { p.smile = 0.002; }
  if (i == 6u) { p.smile = 0.003; p.eyeH += 0.0003; }
  return p;
}

// returns skin multiplier in xyz, brow in w ; overlay via second call
fn segD(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }

struct EyeG { inside: f32, up: f32, dn: f32, q: vec2f, u: f32 };
fn eyeGeo(p: vec2f, F: FP) -> EyeG {
  var e: EyeG;
  let sx = select(-1.0, 1.0, p.x >= 0.0);
  var q = vec2f(abs(p.x) - ${f(EYE_X)}, p.y - ${f(EYE_Y)});
  q.y -= q.x * F.tilt;
  let u = q.x / F.eyeW; // -1 inner .. 1 outer
  let uc = clamp(u, -1.0, 1.0);
  let shape = max(1.0 - uc * uc, 0.0);
  // upper lid peaks toward the inner side, lower lid flatter
  let upS = pow(shape, 0.75) * (1.0 - 0.18 * uc);
  let dnS = pow(shape, 0.9) * (1.0 + 0.2 * uc);
  e.up = F.eyeH * 1.15 * upS - 0.0006;
  e.dn = -F.eyeH * 0.78 * dnS - 0.0006 + 0.0004 * uc;
  let aa = 0.0010;
  e.inside = ss(-aa, aa, e.up - q.y) * ss(-aa, aa, q.y - e.dn) * ss(1.02, 0.94, abs(u));
  e.q = q; e.u = u;
  return e;
}

fn faceA(p: vec2f, F: FP) -> vec4f {
  let ax = abs(p.x); let ap = vec2f(ax, p.y);
  var m = vec3f(1.0);
  let nz = vn(p * 180.0 + F.seed, 5u) * 0.5 + vn(p * 60.0 + F.seed, 6u) * 0.5;
  m *= 0.975 + nz * 0.05;
  // broad tonal zones: warm cheeks/nose, golden forehead, faintly cooler jaw
  let cheek = g2(ap, vec2f(0.038, -0.031), vec2f(0.022, 0.018));
  let noseR = g2(ap, vec2f(0.0, -0.04100 + 0.002), vec2f(0.012, 0.011));
  let warm = clamp((cheek * 0.9 + noseR * 0.5 + g2(ap, vec2f(0.0, -0.102), vec2f(0.02, 0.012)) * 0.3) * F.blush, 0.0, 1.2);
  m *= mix(vec3f(1.0), vec3f(1.03, 0.90, 0.88), warm * 0.5);
  m *= mix(vec3f(1.0), vec3f(1.02, 1.0, 0.95), g(p.y, 0.045, 0.02) * 0.7);
  // gentle socket shading; the form itself now carries most of it
  let sock = g2(ap, vec2f(0.03150 - 0.002, 0.005), vec2f(0.020, 0.013));
  m *= mix(vec3f(1.0), vec3f(0.86, 0.78, 0.78), sock * 0.55);
  let inner = g2(ap, vec2f(0.016, 0.002), vec2f(0.007, 0.010));
  m *= 1.0 - inner * 0.09;
  m *= mix(vec3f(1.0), vec3f(0.90, 0.85, 0.88), g2(ap, vec2f(0.031, -0.012), vec2f(0.014, 0.006)) * (0.35 + F.old * 0.6));
  // nose sides and underside
  let nside = g(ax, 0.0125, 0.006) * ss(0.01, -0.01, p.y) * ss(-0.05, -0.035, p.y);
  m *= 1.0 - nside * 0.05;
  m *= mix(vec3f(1.0), vec3f(0.86, 0.78, 0.76), g2(ap, vec2f(0.004, -0.04100 - 0.011), vec2f(0.015, 0.006)) * 0.7);
  let nos = g2(ap, vec2f(0.0075, -0.04100 - 0.008), vec2f(0.0042, 0.0026));
  m *= mix(vec3f(1.0), vec3f(0.62, 0.46, 0.43), nos * 0.45);
  m *= 1.0 - g(length(ap - vec2f(0.012, -0.04100 - 0.002)), 0.008, 0.003) * ss(0.012, 0.017, ax) * 0.07;
  m *= 1.0 + g(ax, 0.0, 0.005) * g(p.y, -0.018, 0.016) * 0.04;
  // lips
  let my = -0.06650;
  let lu = ax / F.lipW;
  let lc = clamp(lu, 0.0, 1.0);
  let line = my + F.smile * lc * lc - 0.0006 * g(lu, 0.0, 0.2);
  let prof = max(1.0 - lc * lc, 0.0);
  let bow = 1.0 - 0.15 * g(lu, 0.0, 0.12) + 0.08 * g(lu, 0.25, 0.15);
  let upH = 0.0058 * F.lipH * pow(prof, 0.7) * bow;
  let dnH = 0.0074 * F.lipH * pow(prof, 0.8);
  let dy = p.y - line;
  let inX = ss(1.05, 0.7, lu);
  let lipU = ss(upH + 0.003, upH - 0.002, dy) * ss(-0.001, 0.0005, dy) * inX;
  let lipD = ss(dnH + 0.0035, dnH - 0.0025, -dy) * ss(-0.001, 0.0005, -dy) * inX;
  let lipCol = mix(vec3f(0.95, 0.77, 0.75), vec3f(0.95, 0.67, 0.67), F.fem);
  let lipK = mix(0.6, 0.8, F.fem) * (1.0 - F.old * 0.3);
  m *= mix(vec3f(1.0), lipCol * 0.95, lipU * lipK);
  m *= mix(vec3f(1.0), lipCol * 1.05, lipD * lipK);
  let ml = g(dy, 0.0, 0.0015) * ss(1.05, 0.4, lu);
  m *= mix(vec3f(1.0), vec3f(0.60, 0.42, 0.40), ml * 0.68);
  m *= 1.0 - g2(ap, vec2f(F.lipW + 0.001, line), vec2f(0.004, 0.004)) * 0.07;
  m *= 1.0 - g2(ap, vec2f(0.0, my - 0.016), vec2f(0.014, 0.007)) * 0.06;
  m *= 1.0 - g(ax, 0.004, 0.0025) * g(p.y, my + 0.012, 0.005) * 0.03;
  // jaw / stubble hint for men
  let lower = ss(-0.035, -0.075, p.y) * (1.0 - lipU - lipD);
  m *= mix(vec3f(1.0), vec3f(0.93, 0.93, 0.95), clamp(lower, 0.0, 1.0) * (1.0 - F.fem) * (0.5 + F.old * 0.5));
  let nl = segD(ap, vec2f(0.019, -0.040), vec2f(0.029, -0.070));
  m *= 1.0 - g(nl, 0.0, 0.005) * (0.02 + F.old * 0.11);
  if (F.old > 0.0) {
    let fh = sin(p.y * 900.0 + vn(p * 80.0, 9u) * 3.0) * 0.5 + 0.5;
    m *= 1.0 - ss(0.7, 1.0, fh) * g(p.y, 0.045, 0.012) * ss(0.05, 0.02, ax) * 0.08;
    let cf = ap - vec2f(0.047, 0.0);
    let cr = sin(atan2(cf.y, cf.x) * 14.0) * 0.5 + 0.5;
    m *= 1.0 - ss(0.7, 1.0, cr) * g(length(cf), 0.008, 0.005) * step(0.0, cf.x) * 0.09;
    m *= 1.0 - g(segD(ap, vec2f(0.024, -0.072), vec2f(0.026, -0.092)), 0.0, 0.004) * 0.09;
    m *= 1.0 - g2(ap, vec2f(0.046, -0.058), vec2f(0.012, 0.018)) * 0.08;
    m *= 0.96 + 0.08 * vn(p * 300.0, 12u);
  }
  if (F.freck > 0.0) {
    let fq = p * 420.0; let ci = vec2i(floor(fq)); let cf = fract(fq) - 0.5;
    let rr = hf(ci.x, ci.y, 77u);
    let o = (vec2f(hf(ci.x, ci.y, 78u), hf(ci.x, ci.y, 79u)) - 0.5) * 0.5;
    let dots = ss(0.36, 0.05, length(cf - o)) * step(0.55, rr);
    let zone = g2(ap, vec2f(0.022, -0.022), vec2f(0.026, 0.011));
    m *= mix(vec3f(1.0), vec3f(0.80, 0.68, 0.60), dots * zone * 0.6);
  }
  // eyelid crease
  let e = eyeGeo(p, F);
  let crease = g(e.q.y - e.up, 0.0045 + F.lid * 0.001, 0.0018) * ss(1.15, 0.5, abs(e.u + 0.05));
  m *= mix(vec3f(1.0), vec3f(0.84, 0.76, 0.76), crease * (0.8 - F.lid * 0.3));
  m *= mix(vec3f(1.0), vec3f(0.90, 0.80, 0.80), g(e.q.y - e.up, 0.002, 0.003) * ss(1.2, 0.7, abs(e.u)) * 0.5);

  // brows: feathered, fading in at the inner end
  let bx = (ax - 0.012) / 0.040; // 0 inner .. 1 outer
  let bc = clamp(bx, 0.0, 1.0);
  let arch = F.browA * sin(3.14159 * pow(bc, 1.3)) ;
  var by = F.browY + arch - bc * 0.002 + (F.tilt * 0.02) * bc;
  let th = F.browT * mix(1.0, 0.4, bc * bc) * (0.8 + 0.2 * ss(0.0, 0.2, bc));
  let strokes = vn(vec2f(ax * 700.0 - p.y * 450.0, p.y * 1100.0 + ax * 300.0) + F.seed, 21u);
  let bd = abs(p.y - by) / th;
  var brow = ss(1.45, 0.35, bd + (strokes - 0.5) * 0.6) * ss(-0.1, 0.18, bx) * ss(1.1, 0.8, bx);
  brow *= 0.78 + 0.22 * strokes;
  return vec4f(clamp(m * 0.5, vec3f(0.0), vec3f(1.0)), clamp(brow, 0.0, 1.0));
}

fn faceB(p: vec2f, F: FP) -> vec4f {
  let e = eyeGeo(p, F);
  let sx = select(-1.0, 1.0, p.x >= 0.0);
  let c = vec2f(p.x - sx * 0.03150, p.y - 0.00000 - 0.0006);
  let ir = 0.0068;
  let r = length(c);
  // sclera: warm and muted, shaded by the upper lid
  let lidSh = ss(0.005, -0.0005, e.up - e.q.y);
  let corner = ss(0.25, 1.0, abs(e.u));
  var col = vec3f(0.40, 0.345, 0.315) * (1.0 - corner * 0.45);
  col = mix(col, vec3f(0.40, 0.27, 0.25), ss(0.7, 1.0, -e.u) * 0.5);
  let irisM = ss(ir + 0.0009, ir - 0.0009, r);
  let ang = atan2(c.y, c.x);
  var ic = F.iris * (0.85 + 0.4 * vn(vec2f(ang * 6.0, r * 900.0), 3u)) * 1.15;
  ic *= mix(1.35, 0.85, ss(-0.005, 0.003, c.y));
  ic *= 1.0 - 0.45 * ss(ir * 0.65, ir, r);
  ic = mix(ic, vec3f(0.018, 0.014, 0.013), ss(0.0034, 0.0022, r));
  col = mix(col, ic, irisM);
  col *= 1.0 - lidSh * 0.5;
  let cl = ss(0.0015, 0.0005, length(c - vec2f(0.0019, 0.0017)));
  col += vec3f(0.5, 0.48, 0.45) * cl;
  var a = e.inside;
  // soft upper lash line
  let lashT = mix(0.0010, 0.0015, F.fem) * (0.6 + 0.5 * ss(-0.8, 0.8, e.u));
  let du = e.q.y - e.up;
  let ext = select(1.06, 1.16, F.fem > 0.5);
  let lash = ss(lashT + 0.0013, lashT - 0.0005, du) * ss(-0.0014, -0.0002, du) * ss(ext, ext - 0.3, e.u) * ss(-1.1, -0.6, e.u);
  let lower = g(e.q.y - e.dn, -0.0005, 0.0011) * ss(1.0, 0.4, abs(e.u - 0.15)) * 0.2;
  let lc = vec3f(0.045, 0.028, 0.024);
  let la = clamp(max(lash * mix(0.68, 0.85, F.fem), lower), 0.0, 1.0);
  let oa = la + a * (1.0 - la);
  let oc = (lc * la + col * a * (1.0 - la)) / max(oa, 1e-4);
  return vec4f(sqrt(clamp(oc, vec3f(0.0), vec3f(1.0))), oa);
}

@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let l = id.z;
  let uv = (vec2f(id.xy) + 0.5) / N;
  var o = vec4f(0.0);
  if (l >= ${L_FACE}u) {
    let fi = (l - ${L_FACE}u) / 2u;
    let F = faceParams(fi);
    let p = vec2f(mix(${f(FACE.x0)}, ${f(FACE.x1)}, uv.x), mix(${f(FACE.y1)}, ${f(FACE.y0)}, uv.y));
    if (((l - ${L_FACE}u) & 1u) == 0u) { o = faceA(p, F); }
    else {
      // 2x2 supersample, premultiplied average
      var acc = vec4f(0.0);
      let px = ${( (FACE.x1 - FACE.x0) / 512).toFixed(7) };
      if (abs(abs(p.x) - ${f(EYE_X)}) < 0.03 && abs(p.y) < 0.02) {
        for (var k = 0; k < 4; k++) {
          let off = (vec2f(f32(k & 1), f32(k >> 1)) - 0.5) * px * 0.5;
          let s = faceB(p + off, F); acc += vec4f(s.rgb * s.rgb * s.a, s.a);
        }
        acc *= 0.25;
      }
      // store premultiplied (sqrt-encoded handled in shader): keep rgb premultiplied in gamma space
      o = vec4f(sqrt(acc.rgb), acc.a);
    }
  } else if (l == 3u) {
    // hair strands run along v
    let wob = (tn(uv, vec2i(4, 3), 91u) - 0.5) * 0.04;
    let q = vec2f(uv.x + wob, uv.y);
    let s1 = tn(q, vec2i(96, 4), 92u); let s2 = tn(q, vec2i(220, 8), 93u);
    let s3 = tn(q + vec2f(0.37, 0.0), vec2i(56, 3), 98u);
    let clump = tn(q, vec2i(14, 2), 94u); let clump2 = tn(q, vec2i(32, 3), 95u);
    let st = clamp((s1 * 0.4 + s2 * 0.3 + s3 * 0.3 - 0.5) * 1.9 + 0.5, 0.0, 1.0);
    let cl = clamp((clump * 0.55 + clump2 * 0.45 - 0.5) * 1.7 + 0.5, 0.0, 1.0);
    o = vec4f(st, tn(q, vec2i(64, 5), 96u), cl, tfbm(uv, vec2i(8, 8), 97u, 3));
  } else if (l == 6u) {
    // handwritten page: r = ink, g = paper mottling, b = margin/ruling
    var ink = 0.0;
    let rows = 22.0;
    let ry = uv.y * rows; let row = i32(floor(ry)); let fy = fract(ry);
    let inBody = step(0.1, uv.x) * step(uv.x, 0.9) * step(0.08, uv.y) * step(uv.y, 0.92);
    let wq = uv.x * 14.0 + hf(row, 0, 5u) * 3.0; let wi = i32(floor(wq));
    let wordOn = step(0.18, hf(wi, row, 6u)) * step(fract(wq), 0.86) * step(uv.x, 0.9 - 0.4 * step(0.8, hf(row, 1, 7u)) * hf(row, 2, 7u));
    let cq = uv.x * 90.0; let ci = i32(floor(cq));
    let hgt = 0.18 + 0.25 * hf(ci, row, 8u) * step(0.7, hf(ci, row, 9u)) + 0.1;
    let squig = 0.55 + 0.12 * sin(uv.x * 900.0 + f32(row));
    let glyph = ss(0.09, 0.03, abs(fy - squig)) + ss(hgt, hgt - 0.08, abs(fy - 0.55)) * ss(0.35, 0.15, abs(fract(cq) - 0.5)) * 0.8;
    ink = clamp(glyph, 0.0, 1.0) * wordOn * inBody;
    o = vec4f(ink, tfbm(uv, vec2i(6, 6), 101u, 4), tfbm(uv, vec2i(32, 32), 102u, 2), 1.0);
  } else {
    let e = 1.5 / N;
    // looped so the compiler inlines the height fields once
    var hs = array<f32, 3>(0.0, 0.0, 0.0);
    for (var i = 0; i < 3; i++) { hs[i] = hfield(l, uv + vec2f(select(0.0, e, i == 1), select(0.0, e, i == 2))); }
    let h = hs[0]; let hx = (hs[1] - h) * 2.0; let hy = (hs[2] - h) * 2.0;
    var k = 6.0;
    switch (l) { case 0u: { k = 0.10; } case 1u: { k = 0.004; } case 2u: { k = 0.012; } case 4u: { k = 0.006; } case 5u: { k = 0.004; } default: { k = 0.12; } }
    let gr = vec2f(hx, hy) / (2.0 * e) * k;
    let n = normalize(vec3f(-gr, 1.0));
    o = vec4f(n.xy * 0.5 + 0.5, clamp(h, 0.0, 1.0), tfbm(uv, vec2i(4, 4), 200u + l, 4));
  }
  textureStore(dst, vec2i(id.xy), i32(l), o);
}
`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) id: vec3u) {
  let d = textureDimensions(dst);
  if (id.x >= d.x || id.y >= d.y) { return; }
  let p = vec2i(id.xy) * 2; let l = i32(id.z);
  var c = textureLoad(src, p, l, 0) + textureLoad(src, p + vec2i(1, 0), l, 0) + textureLoad(src, p + vec2i(0, 1), l, 0) + textureLoad(src, p + vec2i(1, 1), l, 0);
  textureStore(dst, vec2i(id.xy), l, c * 0.25);
}`;

/** Allocates the texture array at once and fills it as soon as the bake pipelines are compiled. */
export function bakeTextures(ctx) {
  const gpu = ctx.gpu, dev = ctx.device;
  const mips = Math.log2(TEX) + 1;
  const tex = gpu.createTexture({ label: 'npcs_tex', size: [TEX, TEX, N_LAYERS], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
  const job = { tex, done: false, cancelled: false, ready: null };
  job.ready = Promise.all([gpu.compute('npcs_bake', BAKE), gpu.compute('npcs_mip', MIP)]).then(([bake, mip]) => {
    if (bake && mip && !job.cancelled) fill(gpu, dev, tex, mips, bake, mip);
    job.done = true;
  }, (e) => { job.done = true; console.warn('npcs: texture bake failed', e); });
  return job;
}
function fill(gpu, dev, tex, mips, bake, mip) {
  const view = (m) => tex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
  const enc = dev.createCommandEncoder({ label: 'npcs_bake' });
  const pass = enc.beginComputePass();
  pass.setPipeline(bake); pass.setBindGroup(0, gpu.bindGroup(bake, [view(0)]));
  pass.dispatchWorkgroups(TEX / 8, TEX / 8, N_LAYERS);
  pass.setPipeline(mip);
  for (let m = 1; m < mips; m++) {
    pass.setBindGroup(0, gpu.bindGroup(mip, [view(m - 1), view(m)]));
    const n = Math.ceil(Math.max(1, TEX >> m) / 8);
    pass.dispatchWorkgroups(n, n, N_LAYERS);
  }
  pass.end();
  dev.queue.submit([enc.finish()]);
}
