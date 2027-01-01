// Shared creature uber-shader. Skinning is done here so the fragment stage keeps rest-space position.
import { K } from './geo.js';

export const LOOK_STRIDE = 24; // vec4 per appearance record
export const LS = { DORSAL: 0, VENTRAL: 1, ACCENT: 2, DARK: 3, PALE: 4, KERATIN: 5, IRIS: 6, X1: 7, X2: 8, X3: 9, P0: 10, P1: 11, S0: 12, S1: 13, D0: 14, D1: 15, P2: 16, P3: 17, X4: 18, D2: 19, G0: 20, G1: 21, G2: 22, G3: 23 };
//  0 dorsal.rgb, detail scale      1 ventral.rgb, pattern amount   2 accent.rgb, style     3 dark.rgb, dark amount
//  4 pale.rgb, pale amount         5 keratin.rgb, tip darkening    6 iris.rgb, pupil size
//  7 X1  8 X2  9 X3  (species colours)   10 P0  11 P1  (pattern params)
// 12 S0 rough, sheen, translucency, iridescence    13 S1 seed, glow, pupil shape, eye glow
// 14 D0 morph0, morph1, flutter amp, trail         15 D1 morph scale, flutter wavelength, flutter freq, phase
// 16 P2  17 P3  18 X4  19 D2 (x wet, y glow boost, z blink, w inflate)
// 14 D0 is now: morph ch2, morph ch3, flutter amp, trail. instParams z,w = morph ch0, ch1
// instParams: x look index, y interior 0..1, z , w

const consts = Object.entries(K).map(([k, v]) => `const CR_${k}: u32 = ${v}u;`).join('\n');

export const CR_COMMON = /* wgsl */`
${consts}
@group(3) @binding(0) var<storage, read> crVerts: array<vec4u>;
@group(3) @binding(1) var<storage, read> crLooks: array<vec4f>;
@group(3) @binding(2) var crTex: texture_2d_array<f32>;
@group(3) @binding(3) var<storage, read> crMorph: array<vec4f>;

fn crLook(i: u32, k: u32) -> vec4f { return crLooks[min(i * ${LOOK_STRIDE}u + k, arrayLength(&crLooks) - 1u)]; }
fn crT(uv: vec2f, l: i32, lod: f32) -> vec4f { return textureSampleLevel(crTex, linearRepeat, uv, l, lod); }
fn crIsTri(k: u32) -> bool { return k == CR_FUR || k == CR_SKIN || k == CR_CHITIN; }

fn crCard(uv: vec2f, variant: u32, lod: f32) -> vec4f {
  let x = clamp(uv.x * 0.5 + 0.5, 0.012, 0.988);
  return crT(vec2f((f32(variant & 3u) + x) * 0.25, clamp(uv.y, 0.004, 0.996)), 4, min(lod, 5.0));
}
fn crHair(uv: vec2f, r: f32, lod: f32) -> vec4f {
  let x = 0.04 + 0.5 * clamp(uv.x, 0.0, 1.0) + fract(r) * 0.42;
  return crT(vec2f(x, clamp(uv.y, 0.004, 0.996)), 5, min(lod, 5.0));
}
fn crSilk(uv: vec2f, r: f32, lod: f32) -> vec4f {
  let x = clamp(uv.x, 0.0, 1.0);
  return crT(vec2f(select(x, 1.0 - x, fract(r * 3.7) > 0.5) * 0.98 + 0.01, clamp(uv.y, 0.004, 0.996)), 8, min(lod, 5.0));
}
fn crAlphaLod(worldPos: vec3f, matId: u32) -> f32 {
  let d = distance(worldPos, view.camPos.xyz);
  let fp = d * 2.0 * view.camFwd.w * view.viewport.w;
  return max(0.0, log2(max(fp * materials[matId].params.x, 1e-6)));
}
// Shell fur: strands in coat space (metres). Returns coverage for shell height h.
fn crShell(uv: vec2f, h: f32, fp: f32) -> f32 {
  let dens = 620.0;
  let q = vec2f(uv.x, uv.y * 0.6) * dens;
  let clump = tnoise(uv * vec2f(9.0, 5.0)).r;
  let cell = floor(q); let f = fract(q) - 0.5;
  let r = fract(sin(dot(cell, vec2f(127.1, 311.7))) * 43758.5453);
  let r2 = fract(r * 17.31);
  let len = 0.45 + 0.75 * r + (clump - 0.5) * 0.9;
  let rad = (1.0 - h / max(len, 0.05)) * 0.85;
  let d = length(f + (vec2f(r, r2) - 0.5) * 0.4);
  let a = select(0.0, 1.0, d < rad);
  // far away, thin the outer shells instead of aliasing
  let far = smoothstep(0.6, 2.0, fp * dens);
  return mix(a, select(0.0, 1.0, h < 0.35 + (clump - 0.5) * 0.8), far);
}
fn crTuft(uv: vec2f, r: f32, lod: f32) -> vec4f { return crHair(vec2f(uv.x, 0.18 + uv.y * 0.8), r, lod); }
fn crAlpha(code: u32, uv: vec2f, param: f32, lod: f32) -> f32 {
  let k = code / 32u; let sb = code % 32u;
  if (k == CR_PELT && sb == 3u) { return crTuft(uv, param, lod).r; }
  if (k == CR_FEATHER) { return crCard(uv, sb, lod).r; }
  if (k == CR_HAIR) { if (sb == 1u) { return crSilk(uv, param, lod).r; } return crHair(uv, param, lod).r; }
  return 1.0;
}
`;

export const CR_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let inst = instances[(*v).instIndex];
  let rec = crVerts[min(u32((*v).user.x + 0.5), arrayLength(&crVerts) - 1u)];
  let ids = vec4u(rec.x & 255u, (rec.x >> 8u) & 255u, (rec.x >> 16u) & 255u, rec.x >> 24u);
  let w = unpack4x8unorm(rec.y);
  let kind = rec.z & 31u; let subv = (rec.z >> 5u) & 31u; let mi = rec.z >> 10u;
  let q = unpack4x8unorm(rec.w);
  let rp = (*v).localPos; let rn = (*v).localNormal;
  let M = (*v).model;
  let R = mat3x3f(M[0].xyz, M[1].xyz, M[2].xyz);
  let sc2 = max(dot(M[0].xyz, M[0].xyz), 1e-12);
  let lt = (transpose(R) * (*v).worldTangent) / sc2;

  let look = u32((*v).instParams.x + 0.5);
  let d0 = crLook(look, 14u);
  let d1 = crLook(look, 15u);
  let mp = rp + rn * ((q.x - q.y) * d1.x * crLook(look, 19u).w);

  let b = inst.ids.w;
  var sk = boneMatrix(b + ids.x) * w.x;
  if (w.y > 0.0) { sk += boneMatrix(b + ids.y) * w.y; }
  if (w.z > 0.0) { sk += boneMatrix(b + ids.z) * w.z; }
  if (w.w > 0.0) { sk += boneMatrix(b + ids.w) * w.w; }
  let ws = dot(w, vec4f(1.0));
  if (ws > 0.001) { sk = sk * (1.0 / ws); } else { sk = mat4x4f(vec4f(1, 0, 0, 0), vec4f(0, 1, 0, 0), vec4f(0, 0, 1, 0), vec4f(0, 0, 0, 1)); }

  var lp = (sk * vec4f(mp, 1.0)).xyz;
  var ln = (sk * vec4f(rn, 0.0)).xyz;
  if (mi > 0u) {
    let ma = crMorph[mi * 2u]; let mb = crMorph[mi * 2u + 1u];
    var mw = (*v).instParams.z;
    if (mb.w > 2.5) { mw = d0.y; } else if (mb.w > 1.5) { mw = d0.x; } else if (mb.w > 0.5) { mw = (*v).instParams.w; }
    if (mw > 0.0) {
      let bm = boneMatrix(b + u32(ma.w + 0.5));
      lp = mix(lp, (bm * vec4f(ma.xyz, 1.0)).xyz, mw);
      ln = mix(ln, (bm * vec4f(mb.xyz, 0.0)).xyz, mw);
    }
  }
  if (q.z > 0.0) {
    let t = world.time.x * d1.z + d1.w;
    let ph = dot(rp, vec3f(1.3, 0.9, 1.1)) * 6.2831 / max(d1.y, 0.01);
    let a = q.z * q.z;
    lp += vec3f(sin(t * 2.1 + ph), sin(t * 2.9 + ph * 1.3) * 0.6, cos(t * 1.7 + ph * 0.7)) * (a * d0.z);
    lp.z -= a * d0.w;
  }
  (*v).worldPos = (M * vec4f(lp, 1.0)).xyz;
  let wn = R * ln;
  (*v).worldNormal = wn / max(length(wn), 1e-8);
  (*v).worldTangent = R * (sk * vec4f(lt, 0.0)).xyz;
  var prm = (*v).user.y;
  if (crIsTri(kind)) { (*v).uv = rn.xy; prm = rn.z; }
  (*v).user = vec2f(f32(kind * 32u + subv), prm);
  (*v).localPos = rp;
}`;

export const CR_ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  let code = u32(user.x + 0.5);
  if (code == CR_PELT * 32u + 1u) { return crShell(uv, color.a, distance(worldPos, view.camPos.xyz) * 2.0 * view.camFwd.w * view.viewport.w); }
  return crAlpha(code, uv, user.y, crAlphaLod(worldPos, matId));
}`;

export const CR_LIB = /* wgsl */`
fn crSS(a: f32, b: f32, x: f32) -> f32 { let t = saturate1((x - a) / (b - a)); return t * t * (3.0 - 2.0 * t); }
// Radiance of the lake medium behind submerged glazing, in forward-pass units (see lake/glass.js).
fn crMedium() -> vec3f { return crLook(0u, 20u).rgb; }
// Soft, slowly drifting pools of light falling through the water.
fn crDapple(p: vec3f) -> f32 {
  let t = world.time.x;
  let a = tnoise(p.xz * 0.11 + vec2f(t * 0.02, t * 0.013)).r;
  let b = tnoise(p.xz * 0.31 + vec2f(-t * 0.03, t * 0.025) + p.y * 0.05).g;
  return 0.6 + 0.9 * crSS(0.35, 0.7, a * 0.65 + b * 0.35);
}
fn crMip(fp: f32, texPerM: f32) -> f32 { return max(0.0, log2(max(fp * texPerM, 1e-6)) - 0.3); }

// rotate vector v by the minimal rotation taking unit a to unit b
fn crRotAB(v: vec3f, a: vec3f, b: vec3f) -> vec3f {
  let c = dot(a, b);
  if (c < -0.999) { return -v; }
  let ax = cross(a, b);
  return v * c + cross(ax, v) + ax * (dot(ax, v) / (1.0 + c));
}

struct CrTri { a: vec4f, n: vec3f, g: vec3f };
// Triplanar fetch of a data layer + normal layer. Flow (+v) runs downward and backward.
fn crTri(p: vec3f, n: vec3f, la: i32, ln: i32, lod: f32, flow: f32) -> CrTri {
  var w = pow(abs(n), vec3f(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  var o: CrTri; o.a = vec4f(0.0); o.g = vec3f(0.0); o.n = n;
  // side projection: u along z (tilted), v downward-backward
  let cs = vec2f(cos(flow), sin(flow));
  let R = mat2x2f(cs.x, cs.y, -cs.y, cs.x);
  if (w.x > 0.02) {
    let uv = R * vec2f(p.z, -p.y);
    o.a += crT(uv, la, lod) * w.x;
    let g = (crT(uv, ln, lod).xy * 2.0 - 1.0); let gu = transpose(R) * g;
    o.g += vec3f(0.0, -gu.y, gu.x) * w.x;
  }
  if (w.y > 0.02) {
    let uv = vec2f(p.x, -p.z);
    o.a += crT(uv, la, lod) * w.y;
    let g = crT(uv, ln, lod).xy * 2.0 - 1.0;
    o.g += vec3f(g.x, 0.0, -g.y) * w.y;
  }
  if (w.z > 0.02) {
    let uv = vec2f(p.x, -p.y);
    o.a += crT(uv, la, lod) * w.z;
    let g = crT(uv, ln, lod).xy * 2.0 - 1.0;
    o.g += vec3f(g.x, -g.y, 0.0) * w.z;
  }
  return o;
}
fn crTri1(p: vec3f, n: vec3f, l: i32, lod: f32) -> vec4f {
  var w = pow(abs(n), vec3f(4.0)); w /= (w.x + w.y + w.z + 1e-5);
  return crT(p.zy, l, lod) * w.x + crT(p.xz, l, lod) * w.y + crT(p.xy, l, lod) * w.z;
}

// Plumage marking on one feather. lu -1..1 across, lv 0..1 root->tip, id random.
// P0 = (streak, bars, mottle, speckle). Returns (dark, pale).
fn crPlumeMark(lu: f32, lv: f32, id: f32, P0: vec4f, dens: f32, paleD: f32, nz: f32) -> vec2f {
  let ax = abs(lu);
  let r2 = fract(id * 7.31 + 0.13); let r3 = fract(id * 13.7 + 0.71); let r4 = fract(id * 3.77 + 0.29);
  var dark = 0.0; var pale = 0.0;
  let barb = lv - ax * 0.18;
  if (P0.x > 0.0) {
    let on = crSS(1.0 - dens * 1.2, 1.15 - dens * 1.2, r2);
    let wdt = P0.x * (0.10 + 0.22 * r3) * sin(clamp(lv * 1.05, 0.0, 1.0) * 3.14159) ;
    let jag = (nz - 0.5) * 0.3 + 0.06 * sin(barb * 40.0 + id * 20.0);
    dark = max(dark, on * crSS(wdt + 0.14, wdt - 0.06, ax + jag) * (0.6 + 0.4 * r4));
  }
  if (P0.y > 0.0) {
    let on = crSS(1.0 - dens * 1.2, 1.2 - dens * 1.2, r3);
    let ph = lv * (1.6 + P0.y * 2.6) - ax * ax * 0.5 + (nz - 0.5) * 0.35 + id * 0.7;
    let bar = crSS(0.75 - dens * 0.35, 0.95 - dens * 0.3, sin(ph * 6.2831) * 0.5 + 0.5);
    dark = max(dark, on * bar * min(1.0, P0.y * 1.5) * crSS(0.35, 0.6, lv) * crSS(1.0, 0.6, ax));
  }
  if (P0.z > 0.0) {
    let m = crSS(0.4, 0.75, nz * 0.75 + r2 * 0.4);
    dark = max(dark, m * P0.z * dens);
  }
  if (P0.w > 0.0) {
    let on = step(1.0 - P0.w * (0.3 + dens), r3);
    let d = length(vec2f(lu * 1.6, (lv - 0.8) * 4.0));
    dark = max(dark, on * crSS(0.4, 0.2, d));
    pale = max(pale, on * crSS(0.2, 0.08, length(vec2f(lu * 1.6, (lv - 0.85) * 4.0))));
  }
  if (paleD > 0.0) {
    let on = crSS(1.0 - paleD, 1.1 - paleD, r4);
    let d = length(vec2f((ax - 0.45) * 1.5, (lv - 0.72 - r2 * 0.1) * 3.0));
    pale = max(pale, on * crSS(0.6, 0.25, d + (nz - 0.5) * 0.5) * 0.85);
  }
  return vec2f(saturate1(dark), saturate1(pale));
}
// Normalised radius inside an owl facial disc (1 = outline). Mirrors discR() in birds/owl.js.
fn crDiscR(fc: vec2f, ab: vec2f, heart: f32) -> f32 {
  let q = fc - vec2f(0.0, -0.08);
  let l = max(length(q), 1e-5);
  let c = q.x / l; let s = q.y / l; let ac = abs(c);
  var r = 1.0 / length(vec2f(c / ab.x, s / ab.y));
  let top = max(s, 0.0); let bot = max(-s, 0.0);
  r *= 1.0 - exp(-(c / 0.3) * (c / 0.3)) * top * (0.07 + 0.2 * heart);
  let gq = (ac - 0.6) / 0.3;
  r *= 1.0 + (0.03 + 0.07 * heart) * exp(-gq * gq) * top;
  r *= 1.0 - heart * 0.3 * bot * ac;
  // (a plain cube of a clamped term can turn into pow() of a negative and leave NaN dashes)
  let bq = s * s; r *= 1.0 + heart * 0.16 * select(0.0, bq * abs(s), s < 0.0);
  return l / r;
}
`;

export const CR_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let code = u32(si.user.x + 0.5);
  let kind = code / 32u; let sb = code % 32u;
  let li = u32(si.instParams.x + 0.5);
  let A = crLook(li, 0u); let B = crLook(li, 1u); let C = crLook(li, 2u); let D = crLook(li, 3u);
  let E = crLook(li, 4u); let F = crLook(li, 5u); let G = crLook(li, 6u);
  let X1 = crLook(li, 7u); let X2 = crLook(li, 8u); let X3 = crLook(li, 9u);
  let P0 = crLook(li, 10u); let P1 = crLook(li, 11u); let S0 = crLook(li, 12u); let S1 = crLook(li, 13u);
  let P2 = crLook(li, 16u); let P3 = crLook(li, 17u); let X4 = crLook(li, 18u); let D2 = crLook(li, 19u);
  let seed = S1.x;
  let m = si.color; let e = si.extra;
  let fp = si.footprint;
  let rp = si.localPos;
  var alb = A.rgb; var rough = S0.x; var ao = e.x; var N = si.normal;
  var spec = 0.35; var trans = S0.z; var sheen = S0.y; var metal = 0.0; var emis = vec3f(0.0);
  var alpha = 1.0;
  let scale = max(A.w, 1e-3);
  let so = vec2f(seed * 0.371, seed * 0.713);

  switch (kind) {
    case CR_PLUMAGE, CR_OWLCOAT: {
      // uv in plumage tiles (8 feathers across). +v toward tips. user.y = tiles per metre.
      let psc = select(scale, 1.0, crLook(li, 22u).z > 0.0);
      let uv = si.uv * psc + so;
      let tpm = 1024.0 * psc * max(si.user.y, 0.05);
      let lod = crMip(fp, tpm);
      let pa = crT(uv, 0, lod); let pb = crT(uv, 1, lod);
      let near = 1.0 - crSS(2.5, 6.0, lod);
      let big = tnoise(si.uv * 0.09 + so).r;
      let big2 = tnoise(si.uv * 0.23 + so * 1.7).g;
      let fid = fract(pa.g + floor(seed * 7.0) * 0.137);
      let vent = crSS(0.2, 0.8, m.r + (big - 0.5) * 0.3 + (pa.g - 0.5) * 0.25 * near);
      alb = mix(A.rgb, B.rgb, vent);
      alb = mix(alb, C.rgb, crSS(0.15, 0.85, m.g + (big2 - 0.5) * 0.6 * step(0.01, m.g)) );
      let lu = pa.a * 2.0 - 1.0; let lv = pa.b;
      let nz = tnoise(uv * vec2f(0.9, 1.4) + pa.g * 3.0).r;
      let dens = D.w * m.a * mix(1.0, P2.x, vent) * (0.7 + 0.6 * big2);
      let mk = crPlumeMark(lu, lv, fid, P0, dens, E.w * e.y, nz);
      let avgD = saturate1(dens * (P0.x * 0.2 + P0.y * 0.3 + P0.z * 0.3 + P0.w * 0.04));
      let dk = mix(avgD, mk.x, near); let pl = mix(E.w * e.y * 0.15, mk.y, near);
      alb *= 1.0 + ((pa.g - 0.5) * 0.22 * near + (big - 0.5) * 0.35);
      let verm = tnoise(vec2f(uv.x * 1.5, uv.y * 5.0) + so).g;
      alb *= 1.0 + (verm - 0.5) * P2.y * near;
      alb = mix(alb, D.rgb, saturate1(dk * B.w + m.b));
      alb = mix(alb, E.rgb, pl * (1.0 - m.b));
      alb *= mix(0.96, mix(0.86, 1.06, lv) * (0.92 + 0.16 * pb.b), near);
      var g2 = ((pb.xy * 2.0 - 1.0) * 0.4 + vec2f((pb.b - 0.5) * 0.2, 0.0)) * near;
      var occ = mix(0.92, 0.62 + 0.38 * pb.a, near);
      if (kind == CR_OWLCOAT && e.z < 0.5) {
        // deeper layering over the torso, held further into the distance
        let mid = 1.0 - crSS(4.0, 7.5, lod);
        g2 = ((pb.xy * 2.0 - 1.0) * 0.75 + vec2f((pb.b - 0.5) * 0.3, 0.0)) * mid;
        occ = mix(0.9, 0.5 + 0.5 * pb.a, mid);
        alb *= mix(1.0, mix(0.88, 1.08, lv) * (0.93 + 0.14 * pa.g), mid);
      }
      if (kind == CR_PLUMAGE) {
        alb = mix(alb, X1.rgb, e.z);
        alb = mix(alb, X2.rgb, e.w);
      } else if (e.z > 0.01) {
        // facial disc in head space. G0 = head centre, 1/unit ; G1 = pitch cos,sin, discW, discH
        let G0 = crLook(li, 20u); let G1 = crLook(li, 21u);
        let q = (rp - G0.xyz) * G0.w;
        let fc = vec2f(q.x, q.y * G1.x + q.z * G1.y);
        let rr = crDiscR(fc, G1.zw, P1.w);
        let f = vec2f(abs(fc.x), fc.y);
        let ec = P1.xy; let er = P1.z;
        let d = f - ec; let r = length(d);
        let dn = d / max(r, 1e-4);
        let ang = atan2(d.y, d.x);
        let au = ang / 6.2831 + select(0.0, 0.37, fc.x < 0.0);
        let duv = vec2f(au * 4.0, r * 1.6);
        let dl = crMip(fp, 1024.0 * 30.0 * G0.w / 12.0);
        let fnr = 1.0 - crSS(3.0, 6.5, dl);
        let fa = crT(duv + so, 0, dl); let fbn = crT(duv + so, 1, dl);
        let fib = tnoise(dn * 0.35 + vec2f(r * 0.25, r * 0.1) + so).g * 0.5 + crT(vec2f(au * 6.0, r * 0.4) + so, 2, dl).r * 0.5;
        let fib2 = crT(vec2f(au * 5.0, r * 0.5), 2, dl).b;
        var dc = X1.rgb * (0.9 + 0.14 * crSS(er, er * 3.0, r));
        dc *= mix(1.0, (0.92 + 0.14 * fa.g) * (0.9 + 0.1 * fbn.a) * (0.86 + 0.28 * fib2), fnr);
        dc *= 1.0 - 0.18 * crSS(0.55, 0.95, rr);
        dc *= 0.94 + 0.12 * fib;
        // broken concentric barring
        let ringN = (tnoise(dn * 0.2 + vec2f(r * 0.6) + so).r - 0.5) * 0.08 + (fa.g - 0.5) * 0.03;
        let rings = crSS(0.5, 0.95, sin((r + ringN) * 48.0) * 0.5 + 0.5) * X1.w * crSS(er * 1.6, er * 2.6, r) * (0.45 + 0.55 * crSS(0.3, 0.6, fib));
        dc = mix(dc, D.rgb, rings * 0.55);
        dc = mix(dc, D.rgb, crSS(0.55, 0.85, fib) * P3.z * 0.5 * crSS(er, er * 2.0, r));
        let inner = crSS(0.2, -0.9, dn.x);
        let halo = crSS(er * (1.35 + inner * 0.8), er * 0.95, r);
        dc = mix(dc, X4.rgb, saturate1(halo * (0.2 + 0.6 * inner) * X4.w * 0.8));
        // pale brows: a V rising from the bill over each eye
        // arc hugging the upper-inner quadrant of the eye, continuing down beside the bill
        let bdir = normalize(vec2f(-0.62, 0.78));
        let arc = crSS(er * 0.55, er * 0.1, abs(r - er * 1.55) + (fib - 0.5) * 0.06) * crSS(0.1, 0.75, dot(dn, bdir));
        let bridge = crSS(0.16, 0.05, abs(f.x - 0.1 - max(f.y - ec.y, 0.0) * 0.5)) * crSS(ec.y - er * 2.2, ec.y - er * 0.8, f.y) * crSS(ec.y + er * 1.5, ec.y, f.y);
        let brow = max(arc, bridge * 0.7);
        dc = mix(dc, E.rgb, saturate1(brow) * P3.w * 0.75);
        // soft pale crescent under the eye
        dc = mix(dc, E.rgb, crSS(er * 2.2, er * 1.3, r) * crSS(0.0, -0.8, dn.y) * P3.w * 0.25);
        let rimN = (fib - 0.5) * 0.1 + (fib2 - 0.5) * 0.08 * fnr;
        let rimW = e.w;
        let rim = crSS(0.82, 0.96, rr + rimN) * rimW;
        let flk = crT(vec2f(au * 9.0, rr * 3.0), 2, dl).b;
        let rimC = mix(X2.rgb, mix(X1.rgb, E.rgb, 0.4), crSS(0.5, 0.85, flk * 0.7 + fa.g * 0.35) * X2.w) * (0.85 + 0.3 * fa.b);
        dc = mix(dc, rimC, rim);
        let edgeW = mix(0.16, 0.08, rimW);
        let inside = crSS(1.06 + edgeW, 1.06 - edgeW * 0.5, rr + rimN) * crSS(0.01, 0.5, e.z);
        alb = mix(alb, dc, inside);
        occ = mix(occ, mix(0.55, 1.0, crSS(er * 0.9, er * 1.7, r)) * mix(1.0, 0.85 + 0.15 * fbn.a, fnr), inside);
        g2 = mix(g2, (fbn.xy * 2.0 - 1.0) * 0.18 * fnr, inside);
      }
      ao *= occ;
      N = perturbNormal(si, g2);
    }
    case CR_FEATHER: {
      let role = sb / 4u; // 0 flight, 1 covert, 2 body, 3 tail, 4 ruff/special (e.z -> X2), 5 facial (e.z -> X1)
      let lodA = crAlphaLod(si.worldPos, si.matId);
      let cd = crCard(si.uv, sb, lodA);
      alpha = cd.r;
      let x = si.uv.x; let y = si.uv.y; let ax = abs(x);
      let rnd = fract(e.y + floor(seed * 7.0) * 0.137);
      let span = si.user.y;
      let under = !si.frontFacing;
      let nz = tnoise(vec2f(x * 0.25 + rnd * 7.0, y * 1.2 + rnd * 3.0)).r;
      if (role == 0u || role == 3u) {
        let nz2 = tnoise(vec2f(x * 0.8 + rnd * 5.0, y * 4.0 + rnd)).g;
        // coherent across the wing so bars line up into bands
        let coh = tnoise(vec2f(span * 1.3, y * 0.8) + so).r;
        var base = mix(A.rgb, C.rgb, saturate1(m.g + (coh - 0.5) * 0.6));
        if (under) { base = mix(X3.rgb, base, 0.2); }
        let nb = P2.z;
        let bc = y * nb - ax * 0.22 + (coh - 0.5) * 0.9 + (rnd - 0.5) * 0.25 + (nz - 0.5) * 0.25;
        let bw = P2.w * (0.7 + 0.6 * coh);
        var bar = crSS(bw + 0.25, bw - 0.15, abs(fract(bc) - 0.5) * 2.0) * step(0.01, nb);
        bar *= (0.55 + 0.45 * nz2) * crSS(0.15, 0.4, y);
        let tipD = crSS(1.0 - P3.x - 0.15, 1.0 - P3.x + 0.1, y + (nz - 0.5) * 0.2) * step(0.001, P3.x);
        let mott = crSS(0.45, 0.8, nz2 * 0.6 + nz * 0.5) * P0.z * 0.7;
        var dk = max(max(bar * min(1.0, D.w * 1.25), tipD * 0.85), mott) * m.a;
        if (under) { dk *= mix(0.3, 0.85, crSS(0.4, 0.9, y)) * P3.y; }
        alb = base * (0.92 + 0.16 * rnd);
        let inter = crSS(0.5, 0.0, abs(fract(bc + 0.5) - 0.5) * 2.0);
        alb = mix(alb, E.rgb, inter * E.w * 0.3 * m.a * select(1.0, 0.2, under) * (0.4 + nz));
        alb = mix(alb, select(D.rgb, mix(D.rgb, X3.rgb, 0.35), under), saturate1(dk * 0.92 + m.b));
        alb = mix(alb, E.rgb, (crSS(0.72, 0.92, ax) * 0.12 + crSS(0.9, 0.99, y) * 0.35) * e.w);
        alb *= 0.9 + 0.2 * cd.g;
        alb = mix(alb, mix(alb, E.rgb, 0.35), cd.b * 0.6);
        ao *= mix(0.6, 1.0, crSS(0.05, 0.5, y));
        trans = S0.z * 1.5;
        N = perturbNormal(si, vec2f(x * 0.2 + (cd.g - 0.5) * 0.25, (cd.g - 0.5) * 0.15));
      } else {
        var base = mix(A.rgb, B.rgb, m.r);
        base = mix(base, C.rgb, m.g);
        if (role == 1u) { base = mix(mix(A.rgb, C.rgb, m.g), X3.rgb, m.r); if (under) { base = mix(base, X3.rgb, 0.6); } }
        let dens = D.w * m.a * mix(1.0, P2.x, m.r);
        var mk = crPlumeMark(x * 1.1, y, rnd, P0, dens, E.w * e.w, nz);
        if (role == 1u) {
          // coverts: bolder terminal markings
          let tb = crSS(0.55, 0.7, y + (nz - 0.5) * 0.3 - ax * 0.15) * crSS(0.95, 0.8, y);
          mk.x = max(mk.x, tb * P0.y * dens * step(0.4, rnd));
        }
        let soft = select(select(1.0, 0.6, role == 2u), 0.95, role == 6u);
        alb = base * (1.0 + (rnd - 0.5) * 0.2 * soft);
        alb = mix(alb, D.rgb, saturate1(mk.x * B.w * soft + m.b));
        alb = mix(alb, E.rgb, mk.y * (1.0 - m.b) * soft);
        if (role == 4u) { alb = mix(alb, X2.rgb, e.z); }
        else if (role == 5u || role == 2u) { alb = mix(alb, X1.rgb, e.z); }
        alb *= mix(1.0, 0.86 + 0.2 * y, soft) * (0.92 + 0.16 * cd.g);
        ao *= mix(mix(1.0, 0.72, soft), 1.0, crSS(0.1, 0.7, y));
        N = perturbNormal(si, vec2f(x * 0.25 + (cd.g - 0.5) * 0.2, 0.0));
        if (role == 6u) {
          ao *= mix(0.8, 1.0, crSS(0.2, 0.8, y));
          alb *= 1.0 + 0.1 * crSS(0.7, 0.95, y);
          if (under) { N = -si.normal; }
          trans = 0.0;
        }
      }
    }
    case CR_EYE: {
      // sb 1: shader eyelids in X1 colour, blink in D2.z, resting lid in X3.w
      let p = si.uv; let r = length(p);
      let ir = select(0.8, 0.8, sb == 1u);
      let ang = atan2(p.y, p.x);
      var pr = r;
      let ps = G.w * (1.0 + 0.25 * world.skyHorizon.w);
      if (S1.z > 0.5 && S1.z < 1.5) { pr = length(vec2f(p.x * 3.0, p.y * 0.62)); }
      else if (S1.z > 1.5 && S1.z < 2.5) { pr = length(vec2f(max(abs(p.x) - 0.22, 0.0) * 1.3, p.y * 1.7)); }
      let stri = vnoise2(vec2f(ang * 12.0, r * 5.0)) * 0.6 + vnoise2(vec2f(ang * 37.0, r * 3.0)) * 0.4;
      var ic = G.rgb * (0.7 + 0.6 * stri);
      ic = mix(ic * vec3f(1.2, 1.1, 0.85), ic * vec3f(0.75, 0.55, 0.45), crSS(ps, ir, r));
      ic *= 1.0 - 0.8 * crSS(ir * 0.75, ir, r);
      // light focused through the cornea brightens the lower iris
      ic *= 1.0 + 0.6 * crSS(0.0, -0.6, p.y) * crSS(ir, ir * 0.6, r);
      var pupil = crSS(ps + 0.035, ps - 0.035, pr);
      alb = mix(ic, vec3f(0.003), pupil);
      alb = mix(alb, vec3f(0.015, 0.012, 0.01), crSS(ir - 0.02, ir + 0.05, r));
      if (S1.z > 2.5) { alb = G.rgb * (1.0 - 0.4 * crSS(0.3, 1.0, r)); pupil = 0.0; }
      rough = 0.12; spec = 0.45; sheen = 0.0; trans = 0.0;
      emis = G.rgb * S1.w * (1.0 - pupil * 0.9) * (1.0 - crSS(ir * 0.8, ir, r)) * (0.2 + 0.8 * world.skyHorizon.w);
      if (S1.z > 2.5) { emis = G.rgb * S1.w * (1.0 - 0.5 * crSS(0.2, 1.0, r)); }
      var lid = 0.0;
      if (sb >= 1u) {
        let bl = saturate1(D2.z);
        let rest = X3.w;
        let curveY = p.x * p.x * 0.45;
        let upper = mix(0.74 - rest, -0.2, bl) - curveY * (1.0 - bl * 0.6);
        let lower = mix(-0.8, -0.16, bl * bl) + curveY * (1.0 - bl * 0.6);
        let du = p.y - upper; let dl = lower - p.y;
        let dd = max(max(du, dl), (r - 0.9) * 1.5);
        // shadow cast by the upper lid
        let shd = crSS(-0.4, 0.0, du);
        alb *= 1.0 - 0.65 * shd; ao *= 1.0 - 0.6 * shd;
        lid = crSS(-0.03, 0.04, dd);
        let lc = select(X1.rgb, A.rgb, sb == 2u);
        let fz = vnoise2(p * vec2f(18.0, 9.0));
        var lidC = mix(lc * 0.6, X4.rgb, 0.5 + 0.3 * X4.w) * (0.85 + 0.3 * fz);
        lidC = mix(vec3f(0.025, 0.02, 0.018), lidC, crSS(0.03, 0.2, dd));
        alb = mix(alb, lidC, lid);
        rough = mix(rough, 0.8, lid); spec = mix(spec, 0.3, lid); emis *= 1.0 - lid;
        sheen = 0.3 * lid;
      } else {
        ao *= 1.0 - 0.6 * crSS(0.1, 0.8, p.y);
        alb *= 1.0 - 0.5 * crSS(0.2, 0.8, p.y);
      }

    }
    case CR_KERATIN: {
      // uv.y 0 base .. 1 tip ; m.r selects alternate colour (X4), m.g darken, m.b metal, m.a ridge
      let y = si.uv.y;
      var c = mix(F.rgb, X4.rgb, m.r);
      c = mix(c, C.rgb, e.y);
      let st = tnoise(vec2f(si.uv.x * 3.0, y * 0.4)).g;
      c *= 0.85 + 0.3 * st;
      c = mix(c, c * 0.12, saturate1(crSS(0.35, 1.0, y) * F.w + m.g));
      let ridge = sin(y * 60.0 + si.uv.x * 6.2831 * e.z) * m.a;
      alb = c * (1.0 + ridge * 0.15);
      rough = mix(0.38, 0.25, m.b) + (st - 0.5) * 0.15 - e.w * 0.2; spec = 0.5; metal = m.b; sheen = 0.0; trans = 0.05;
      N = perturbNormal(si, vec2f((st - 0.5) * 0.15, ridge * 0.5));
    }
    case CR_FUR, CR_SKIN, CR_CHITIN: {
      let rn = normalize(vec3f(si.uv, si.user.y));
      let q = rp * scale;
      let lod = crMip(fp, 1024.0 * scale);
      let near = 1.0 - crSS(3.5, 7.0, lod);
      let sp = rp * P1.x + vec3f(seed * 1.37, seed * 0.71, seed * 2.11);
      let n1 = tnoise3(sp * 0.35).r; let n2 = tnoise3(sp * 1.3).g;
      var g = vec3f(0.0);
      var hgt = 0.5; var strand = 0.5;
      if (kind == CR_FUR) {
        let t = crTri(q + seed, rn, 2, 3, lod, P1.y);
        hgt = t.a.r; strand = t.a.b;
        g = t.g * 0.9;
        let t2 = crTri1(q * 0.31 + seed * 0.5, rn, 2, max(lod - 1.7, 0.0));
        strand = mix(strand, t2.b, 0.35);
        hgt = mix(hgt, t2.r, 0.4);
      } else {
        let t = crTri1(q + seed, rn, 7, lod);
        hgt = mix(t.r, t.g, P1.y); strand = t.b;
        let t3 = tnoise3(q * 0.5);
        g = (t3.rgb - 0.5) * 0.8 + (vec3f(t.r, t.g, t.a) - 0.5) * 0.5;
        if (kind == CR_CHITIN) { hgt = t.r; }
      }
      let jit = ((n1 - 0.5) * 0.5 + (strand - 0.5) * 0.25 * near) * P1.z;
      let vent = crSS(0.3, 0.7, m.r + jit);
      alb = mix(A.rgb, B.rgb, vent);
      alb = mix(alb, C.rgb, crSS(0.25, 0.75, m.g + jit));
      // coat pattern
      let style = i32(C.w + 0.5);
      var pat = 0.0; var pale = 0.0;
      let pm = m.a;
      if (style == 1) { // tabby stripes around the body axis
        let warp = (n1 - 0.5) * 1.1 + (n2 - 0.5) * 0.25;
        // on the legs stripes run as rings
        let G3c = crLook(li, 23u);
        let legk = select(0.0, crSS(G3c.x, G3c.x * 0.7, rp.y), G3c.x > 0.0);
        let ph = mix(rp.z * P0.x + abs(rp.x) * P0.y + rp.y * P0.z, rp.y * P0.x * 1.2, legk) + warp;
        pat = crSS(0.6 - P0.w * 0.4, 0.95 - P0.w * 0.4, sin(ph * 6.2831) * 0.5 + 0.5 + (strand - 0.5) * 0.35);
        pat *= 0.45 + 0.55 * crSS(0.3, 0.55, n2);
      } else if (style == 2) { // spots
        let c = voronoi2(vec2f(rp.z + rp.x * 0.3, rp.y + abs(rp.x) * 0.5) * P0.x + seed);
        pat = crSS(P0.y + 0.08, P0.y - 0.05, c.x + (n2 - 0.5) * 0.2) * step(c.z, P0.z + 0.3);
      } else if (style == 3) { // dapple
        let c = voronoi2(vec2f(rp.z, rp.y + abs(rp.x)) * P0.x + (n1 - 0.5) * 1.5);
        pale = crSS(0.05, 0.4, c.y) * P0.y;
        pat = (1.0 - crSS(0.0, 0.25, c.y)) * P0.z;
      } else if (style == 4) { // patches / brindle / mottle
        let c = tnoise3(rp * P0.x + seed * 3.1);
        pat = crSS(0.62 - P0.y * 0.3, 0.68 - P0.y * 0.3, c.r + (n2 - 0.5) * 0.15);
        pale = crSS(0.62 - P0.z * 0.3, 0.68 - P0.z * 0.3, c.g + (n2 - 0.5) * 0.15);
      } else if (style == 6) { // stripes around a curled body
        let ph = atan2(rp.x, rp.z - 0.12) / 6.2831 * P0.x + (n1 - 0.5) * 1.2 + rp.y * 4.0;
        pat = crSS(0.6 - P0.y * 0.4, 0.95 - P0.y * 0.4, sin(ph * 6.2831) * 0.5 + 0.5 + (strand - 0.5) * 0.35) * (0.5 + 0.5 * crSS(0.3, 0.55, n2));
      } else if (style == 5) { // chromatophore mottle + speckles
        let c = tnoise3(rp * P0.x + seed);
        pat = crSS(0.45, 0.7, c.r * 0.7 + c.b * 0.4) * P0.y;
        pale = strand * P0.z;
        let bands = crSS(0.6, 0.9, sin(rp.z * P0.w + c.g * 6.0) * 0.5 + 0.5);
        pat = max(pat, bands * 0.5 * P0.y);
      }
      alb *= 1.0 + (n1 - 0.5) * 0.35 * P1.w + (n2 - 0.5) * 0.15 * P1.w;
      alb = mix(alb, E.rgb, saturate1(pale * pm * E.w));
      alb = mix(alb, D.rgb, saturate1(max(pat * pm * D.w, crSS(0.2, 0.8, m.b + jit * 0.8))));
      alb = mix(alb, X1.rgb, crSS(0.2, 0.8, e.y + jit * 0.6));
      alb = mix(alb, X2.rgb, crSS(0.2, 0.8, e.z + jit * 0.6));
      let bare = e.w;
      if (kind == CR_FUR && sb == 2u) {
        // fine satin coat: short hair, faint dappling, soft shading in the hollows
        let fz = (1.0 - bare);
        alb *= mix(1.0, (0.93 + 0.14 * strand) * (0.95 + 0.1 * hgt), near * fz);
        let dp = voronoi2(vec2f(rp.z + rp.x * 0.4, rp.y + abs(rp.x) * 0.6) * 11.0 + (n1 - 0.5) * 2.0);
        alb *= 1.0 - P0.x * pm * crSS(0.0, 0.5, dp.y) * (0.4 + 0.6 * n2);
        alb = mix(alb, alb * vec3f(0.86, 0.88, 0.96), (1.0 - e.x) * 0.8);
        ao *= mix(1.0, 0.9 + 0.1 * hgt, near * fz);
        g *= near * fz * 0.35;
        rough = mix(rough + (hgt - 0.5) * 0.1, 0.4, bare); sheen *= fz; spec = mix(0.35, 0.45, bare);
      } else if (kind == CR_FUR) {
        let fz = (1.0 - bare);
        alb *= mix(1.0, (0.72 + 0.56 * strand) * (0.8 + 0.35 * hgt), near * fz * (0.5 + 0.5 * B.w));
        ao *= mix(1.0, 0.7 + 0.3 * hgt, near * fz);
        g *= near * fz;
        rough = mix(rough, 0.35, bare); sheen *= fz; spec = mix(0.3, 0.5, bare);
      } else {
        alb *= mix(1.0, 0.8 + 0.35 * hgt, near);
        g *= near * (0.4 + B.w);
        rough = clamp(rough + (hgt - 0.5) * 0.25 - bare * 0.3, 0.08, 1.0);
        spec = 0.5;
        ao *= mix(1.0, 0.75 + 0.25 * hgt, near);
      }
      let gw = crRotAB(g - rn * dot(g, rn), rn, si.normal);
      N = normalize(si.normal - gw * 0.6);
      if (sb == 1u) { // feathered forequarters over a fur coat. G2 = z cut, width, tiles/m, slope ; G3 = plumage marks
        let G2 = crLook(li, 22u); let G3 = crLook(li, 23u);
        let zc = rp.z + (rp.y - 1.25) * G2.w - G2.x + (n1 - 0.5) * G2.y * 1.5;
        if (zc > -G2.y * 1.5) {
          let tq = rp * G2.z;
          let plod = crMip(fp, 1024.0 * G2.z);
          let pnear = 1.0 - crSS(2.5, 6.0, plod);
          // dominant-axis projection keeps feather ids crisp; feathers flow backward and down
          var w3 = pow(abs(rn), vec3f(6.0)); w3 /= (w3.x + w3.y + w3.z + 1e-5);
          let fl = vec2f(0.8, 0.6);
          let Rm = mat2x2f(fl.x, fl.y, -fl.y, fl.x);
          var puv = Rm * vec2f(tq.z, -tq.y);
          var ax = 0;
          if (w3.y > w3.x && w3.y > w3.z) { puv = vec2f(tq.x, -tq.z); ax = 1; } else if (w3.z > w3.x) { puv = vec2f(tq.x, -tq.y); ax = 2; }
          puv += so;
          let pa = crT(puv, 0, plod); let pb = crT(puv, 1, plod);
          let k = crSS(-0.5, 0.5, zc / G2.y + (pa.g - 0.5) * 1.2 * pnear + (0.5 - pa.b) * 0.6 * pnear);
          let lu = pa.a * 2.0 - 1.0; let lv = pa.b;
          let nz = tnoise(puv * vec2f(0.9, 1.4) + pa.g * 3.0).r;
          let mk = crPlumeMark(lu, lv, fract(pa.g + 0.37), G3, D.w * m.a, E.w, nz);
          var fc = mix(A.rgb, B.rgb, vent);
          fc = mix(fc, C.rgb, crSS(0.25, 0.75, m.g + jit));
          fc *= 1.0 + ((pa.g - 0.5) * 0.25 * pnear + (n1 - 0.5) * 0.3);
          fc = mix(fc, D.rgb, saturate1(mk.x * pnear + m.b));
          fc = mix(fc, E.rgb, mk.y * pnear);
          fc *= mix(1.0, mix(0.9, 1.12, lv) * (0.94 + 0.14 * pb.b), pnear);
          let gg = (pb.xy * 2.0 - 1.0) * 0.7 * pnear;
          var g3 = vec3f(gg.x, -gg.y, 0.0);
          if (ax == 0) { let gu = transpose(Rm) * gg; g3 = vec3f(0.0, -gu.y, gu.x); } else if (ax == 1) { g3 = vec3f(gg.x, 0.0, -gg.y); }
          let gw3 = crRotAB(g3 - rn * dot(g3, rn), rn, si.normal);
          alb = mix(alb, fc, k);
          N = normalize(mix(N, normalize(si.normal - gw3 * 0.6), k));
          ao = mix(ao, e.x * mix(0.95, 0.72 + 0.28 * pb.a, pnear), k);
        }
      }
    }
    case CR_PELT: {
      // c: ventral, warm, marking, shell height. e: ao, pink, head mask. uv in metres along the coat.
      var uv = si.uv * scale;
      var h = 0.0; var strand = 0.5; var hgt = 0.5; var g2 = vec2f(0.0);
      if (sb == 3u) {
        let t = crTuft(si.uv, si.user.y, crAlphaLod(si.worldPos, si.matId));
        alpha = t.r; strand = t.g; h = 0.3 + si.uv.y * 0.5; hgt = 0.6;
      } else {
        if (sb == 2u) { uv = si.uv * 0.5; }
        let lod = crMip(fp, 1024.0 * scale);
        let t = crT(uv + so, 2, lod); let tn = crT(uv + so, 3, lod);
        let t2 = crT(uv * vec2f(2.3, 1.7) + 0.37, 2, lod + 1.0);
        strand = mix(t.b, t2.b, 0.4); hgt = t.r; g2 = tn.xy * 2.0 - 1.0;
        if (sb == 1u) { h = m.a; alpha = crShell(si.uv, h, si.dist * 2.0 * view.camFwd.w * view.viewport.w); }
      }
      let n1 = tnoise3(rp * 3.0 + seed).r;
      let jit = (strand - 0.5) * 0.35 + (hgt - 0.5) * 0.2;
      alb = mix(A.rgb, C.rgb, saturate1(m.g));
      alb *= 0.88 + 0.24 * n1;
      alb = mix(alb, D.rgb, saturate1(crSS(0.1, 0.95, m.b + jit * 0.8) * D.w));
      alb = mix(alb, B.rgb, crSS(0.15, 0.9, m.r + jit));
      alb = mix(alb, X2.rgb, saturate1(e.y));
      var bare = 0.0;
      if (e.z > 0.3 && sb < 2u) {
        // face in head space
        let G0 = crLook(li, 20u); let hx = crLook(li, 21u).xyz; let hy = crLook(li, 22u).xyz; let hz = cross(hx, hy);
        let d = (rp - G0.xyz) * G0.w;
        let q = vec3f(dot(d, hx), dot(d, hy), dot(d, hz));
        let ax = abs(q.x);
        let front = crSS(0.015, 0.025, q.z) * crSS(0.3, 0.7, e.z);
        // closed eye: a shallow downward arc, outer corner raised
        let ex = ax - 0.0215; let ey = q.y - 0.004 - ex * 0.35;
        let arc = ey - (ex * ex * 28.0 - 0.002);
        let span = crSS(0.0125, 0.008, abs(ex));
        let lid = crSS(0.0017, 0.0006, abs(arc) + abs(ex) * 0.06) * span * front;
        let lidSh = crSS(0.008, 0.0, abs(arc - 0.002)) * span * front;
        alb *= 1.0 - 0.12 * lidSh;
        alb = mix(alb, X4.rgb, lid * 0.8);
        // nose leather
        let ny = q.y + 0.0075;
        let nw = 0.0075 * saturate1(0.35 + (ny + 0.005) * 110.0);
        let nose = crSS(0.0012, -0.0008, max(ax - nw, abs(ny) - 0.0048)) * crSS(0.052, 0.057, q.z);
        alb = mix(alb, X2.rgb * 0.85, nose); bare = nose;
        // mouth
        let phil = crSS(0.0014, 0.0005, ax) * crSS(-0.011, -0.013, q.y) * crSS(-0.024, -0.021, q.y);
        let my = q.y + 0.0225 + ax * ax * 22.0 - ax * 0.1;
        let mouth = max(phil, crSS(0.0016, 0.0005, abs(my)) * crSS(0.016, 0.01, ax)) * crSS(0.04, 0.048, q.z);
        alb = mix(alb, X4.rgb * 2.0, mouth * 0.5);
        // whisker spots
        let ws = fract(vec2f(ax * 260.0, q.y * 300.0 + floor(ax * 260.0) * 0.5)) - 0.5;
        alb *= 1.0 - 0.3 * crSS(0.25, 0.1, length(ws)) * crSS(0.008, 0.011, ax) * crSS(0.022, 0.018, ax) * crSS(0.007, 0.004, abs(q.y + 0.017)) * crSS(0.045, 0.05, q.z);
      }
      let fz = 1.0 - bare;
      alb *= mix(1.0, (0.84 + 0.32 * strand) * (0.9 + 0.2 * hgt), fz);
      // roots sit in shade, tips catch the light
      alb *= mix(0.86, 1.18, h) ;
      alb = mix(alb, E.rgb, h * h * 0.08);
      ao *= mix(0.82 + 0.18 * hgt, 1.0, h);
      rough = mix(0.8, 0.4, bare); spec = mix(0.25, 0.45, bare); sheen = S0.y * fz;
      if (sb != 3u) { N = perturbNormal(si, g2 * 0.5 * fz); } else if (!si.frontFacing) { N = -N; }
    }
    case CR_SCALE: {
      let ssc = select(scale, crLook(li, 22u).z, crLook(li, 22u).z > 0.0);
      let uv = si.uv * ssc;
      let lod = crMip(fp, 1024.0 * ssc * max(si.user.y, 0.05));
      let near = 1.0 - crSS(3.0, 6.0, lod);
      let t = crT(uv, 6, lod);
      let n1 = tnoise(si.uv * 0.2 + so).r;
      alb = mix(A.rgb, B.rgb, crSS(0.3, 0.7, m.r + (n1 - 0.5) * 0.3));
      alb = mix(alb, C.rgb, m.g);
      let bars = crSS(0.5, 0.8, sin(si.uv.y * P0.x + n1 * 3.0) * 0.5 + 0.5) * P0.y;
      let spots = step(1.0 - P0.z, t.g) * near;
      alb = mix(alb, D.rgb, saturate1(max(bars, spots) * D.w * m.a + m.b));
      alb = mix(alb, X1.rgb, e.y);
      alb *= mix(1.0, 0.75 + 0.4 * t.r + (t.g - 0.5) * 0.2, near);
      metal = P0.w * (1.0 - m.b) * (0.6 + 0.4 * t.g);
      rough = S0.x + (t.g - 0.5) * 0.15; spec = 0.6;
      N = perturbNormal(si, (t.ba * 2.0 - 1.0) * 0.35 * near);
    }
    case CR_MEMBRANE: {
      let uv = si.uv;
      let t = crT(uv * scale + so, 7, crMip(fp, 1024.0 * scale));
      let n1 = tnoise(uv * 0.8 + so).r;
      alb = mix(A.rgb, C.rgb, m.g) ;
      alb = mix(X3.rgb, alb, m.r);
      alb *= 0.75 + 0.5 * n1;
      alb = mix(alb, D.rgb, saturate1(t.a * 0.5 * D.w + m.b));
      alb *= 0.9 + 0.2 * t.g;
      trans = S0.z * (1.0 - m.b) * 1.5;
      rough = S0.x; spec = 0.4; sheen = S0.y * 0.5;
      N = perturbNormal(si, (vec2f(t.g, n1) - 0.5) * 0.5);
    }
    case CR_FIN: {
      let u = si.uv.x; let v = si.uv.y;
      let ray = crSS(0.55, 1.0, sin(u * 6.2831) * 0.5 + 0.5);
      let n1 = tnoise(vec2f(u * 0.05, v * 0.7) + so).r;
      alb = mix(X3.rgb, C.rgb, m.g);
      alb = mix(alb, B.rgb, m.r);
      alb = mix(alb, D.rgb, saturate1(m.b + ray * 0.35 * D.w));
      alb *= 0.8 + 0.4 * n1;
      alb = mix(alb, E.rgb, crSS(0.7, 1.0, v) * m.a);
      trans = S0.z * 2.0; rough = 0.45; spec = 0.5; sheen = 0.2;
      ao *= mix(0.7, 1.0, v);
      N = perturbNormal(si, vec2f(cos(u * 6.2831) * 0.3, 0.0));
    }
    case CR_HAIR: {
      let lodA = crAlphaLod(si.worldPos, si.matId);
      if (sb == 1u) {
        // silky mane: soft root shading, lit like the mass it belongs to
        let h = crSilk(si.uv, si.user.y, lodA);
        alpha = h.r;
        var c = mix(X1.rgb, X3.rgb, saturate1(m.r + (h.a - 0.5) * 0.6));
        c = mix(c, E.rgb, m.a * crSS(0.3, 1.0, si.uv.y));
        alb = c * (0.9 + 0.18 * h.g) * mix(0.9, 1.05, crSS(0.0, 0.5, si.uv.y));
        ao *= mix(0.85, 1.0, crSS(0.0, 0.5, si.uv.y)) * (0.92 + 0.08 * h.b);
        rough = 0.42; sheen = 0.8; spec = 0.4; trans = 0.3;
        if (!si.frontFacing) { N = -N; }
        break;
      }
      let h = crHair(si.uv, si.user.y, lodA);
      alpha = h.r;
      var c = mix(X1.rgb, X2.rgb, saturate1(m.r + (h.a - 0.5) * 0.5));
      c = mix(c, A.rgb, m.g);
      c = mix(c, D.rgb, m.b);
      c = mix(c, E.rgb, m.a * crSS(0.3, 1.0, si.uv.y));
      alb = c * (0.7 + 0.6 * h.g) * mix(0.6, 1.1, si.uv.y);
      ao *= mix(0.5, 1.0, crSS(0.0, 0.6, si.uv.y)) * (0.7 + 0.3 * h.b);
      rough = 0.5; sheen = 0.6; spec = 0.4; trans = 0.25;
    }
    case CR_SOLID: {
      alb = m.rgb * m.rgb; // stored with sqrt encoding
      let n1 = tnoise(si.uv * 2.0 + rp.xy).r;
      alb *= 0.9 + 0.2 * n1;
      rough = mix(0.7, 0.15, e.y); metal = e.z; spec = 0.5; sheen = 0.1; trans = 0.0;
      emis = alb * e.w * 8.0;
    }
    default: { // PLAIN
      let n1 = tnoise3(rp * scale * 0.5 + seed).r;
      alb = mix(A.rgb, B.rgb, m.r); alb = mix(alb, C.rgb, m.g); alb = mix(alb, D.rgb, m.b); alb = mix(alb, X1.rgb, e.y);
      alb = mix(alb, X3.rgb, e.z);
      alb *= 0.85 + 0.3 * n1;
      rough = mix(rough, 0.3, e.w);
      emis = alb * m.a * 4.0;
    }
  }

  // wetness
  let wet = D2.x * (1.0 - si.instParams.y * 0.5);
  if (kind != CR_EYE) { alb *= 1.0 - 0.35 * wet; rough = mix(rough, 0.3, wet * 0.7); }
  if (S0.w > 0.0 && kind != CR_EYE && kind != CR_SOLID) {
    let nv = saturate1(dot(N, si.V));
    let ir = 0.5 + 0.5 * cos(6.2831 * (vec3f(0.0, 0.33, 0.67) + nv * 0.9 + 0.55));
    alb += ir * vec3f(0.5, 0.6, 1.0) * S0.w * 0.06;
  }
  emis += alb * (S1.y + D2.y);

  (*s).albedo = max(alb, vec3f(0.0));
  (*s).alpha = alpha;
  (*s).normal = N;
  (*s).roughness = clamp(rough, 0.05, 1.0);
  (*s).metallic = metal;
  (*s).specular = spec;
  (*s).ao = ao;
  (*s).translucency = trans;
  (*s).sheen = sheen;
  (*s).emissive = emis;
  // solid bodies scatter only a little; thin sheets keep their translucency
  // fur and plumage are opaque coats: the skin-like red scatter would make pale animals look waxy
  if (kind == CR_SKIN) { (*s).translucency = trans * 0.35; }
  else if (kind != CR_FEATHER && kind != CR_MEMBRANE && kind != CR_FIN && kind != CR_HAIR) { (*s).translucency = 0.0; }
  if (kind == CR_FEATHER && (sb / 4u == 2u || sb / 4u == 6u)) { (*s).translucency = 0.0; }
  // claim 'interior' so the engine's weathering (which reads extra.zw as moss/tint) skips us; crShade restores it
  (*s).interior = 1.0;
  (*s).snowMask = 0.0;
  (*s).wetMask = 0.0;

  (*s).cavity = 0.0;
}`;

export const crShade = (modern) => /* wgsl */`
const CR_MODERN: bool = ${modern ? 'true' : 'false'};
fn customShade(si: SurfaceInput, s0: Surface) -> vec4f {
  var s = s0;
  s.interior = select(si.instParams.y, 0.0, CR_MODERN);
  if (si.instParams.z > 0.0 && crLook(u32(si.instParams.x + 0.5), 21u).w == 64.0) {
    // fish seen through submerged glazing: silvery flanks that stand clear of the murk, a darker back
    let G1w = crLook(u32(si.instParams.x + 0.5), 21u);
    let kd = u32(si.user.x + 0.5) / 32u;
    let med = crMedium() * si.instParams.z;
    let lightC = mix(vec3f(luminance(med)), med, 0.6);
    let n = si.normal;
    let alb = mix(vec3f(luminance(s.albedo)), s.albedo, 0.6);
    let top = crSS(-0.6, 0.9, n.y);
    let g = 1.0 - saturate1(abs(dot(n, si.V)));
    let R = reflect(-si.V, n);
    let flash = pow(saturate1(dot(R, normalize(vec3f(0.25, 0.75, -0.6)))), 5.0) * G1w.y;
    let dap = crDapple(si.worldPos);
    var o = alb * lightC * G1w.x * (0.7 + 0.7 * top) * (0.75 + 0.3 * dap);
    if (kd == CR_FIN) { o = mix(o, med * 1.1, 0.45); }
    else if (kd == CR_EYE) { o *= 0.3; }
    else {
      o += lightC * (flash * 2.2 + g * g * crSS(-0.2, 0.7, n.y) * G1w.z) * dap;
    }
    return vec4f(o, 1.0);
  }
  var c = defaultShade(si, s).rgb;
  let nv = saturate1(dot(s.normal, si.V));
  let L = world.lightDir.xyz;
  if (u32(si.user.x + 0.5) / 32u == CR_EYE && s.roughness < 0.4) {
    // eye catchlight: a soft sky-like glint keeps eyes alive in shade
    let R = reflect(-si.V, s.normal);
    let amb = ambientDiffuse(si.worldPos, vec3f(0, 1, 0), si.instParams.y);
    let key = normalize(si.V + vec3f(0.0, 0.6, 0.0) + view.camRight.xyz * 0.35);
    let gl = pow(saturate1(dot(R, key)), 400.0);
    let fr = 0.03 + 0.5 * pow(1.0 - nv, 5.0);
    c += (amb * 2.5 + vec3f(0.02) / max(world.world.y, 0.2)) * (gl * 5.0 + fr * 0.35 * crSS(-0.2, 0.6, R.y)) * (1.0 - crSS(0.6, 0.85, length(si.uv)));
    return vec4f(c, 1.0);
  }
  let G3 = crLook(u32(si.instParams.x + 0.5), 23u);
  let kind = u32(si.user.x + 0.5) / 32u;
  if (kind == CR_PELT) {
    // light scattering through the outer hairs at grazing angles
    let g = 1.0 - saturate1(dot(si.normal, si.V));
    let rim = g * g * (0.6 + 0.4 * saturate1(si.normal.y + 0.5));
    let amb = ambientDiffuse(si.worldPos, si.normal, si.instParams.y);
    c += (c * 0.9 + amb * s.albedo * 0.6) * vec3f(1.1, 1.0, 0.9) * rim * G3.x * s.ao * s.sheen;
  }
  let li = u32(si.instParams.x + 0.5);
  let pearl = select(0.0, crLook(li, 10u).w, abs(crLook(li, 2u).w - 7.0) < 0.5);
  if (pearl > 0.0 && kind != CR_EYE) {
    // nacre: a faint hue shift that drifts with the view angle, strongest toward the rim
    let g = 1.0 - saturate1(dot(si.normal, si.V));
    let drift = tnoise3(si.localPos * 0.8).r;
    let ph = g * 0.9 + drift * 0.9 + si.normal.y * 0.25;
    // rose, lilac and pale aqua only
    let hue = mix(mix(vec3f(1.08, 0.95, 1.02), vec3f(0.96, 0.98, 1.12), 0.5 + 0.5 * sin(ph * 6.2831)), vec3f(0.95, 1.05, 1.06), 0.5 + 0.5 * sin(ph * 4.1 + 1.3));
    let w = smoothstep(0.2, 1.0, g) * pearl;
    let amb = ambientDiffuse(si.worldPos, si.normal, si.instParams.y);
    c = c * mix(vec3f(1.0), hue, saturate1(w * 1.2)) + (c * 0.3 + amb * s.albedo * 0.3) * hue * w * w * s.ao;
  }
  if (s.sheen > 0.01 && !CR_MODERN) {
    // soft fibre response: wrapped key light past the terminator + velvet rim
    let rim = pow(1.0 - nv, 3.0);
    let ndl = dot(si.normal, L);
    let amb = ambientDiffuse(si.worldPos, normalize(s.normal + vec3f(0, 0.5, 0)), s.interior);
    var add = s.albedo * amb * rim * s.sheen * 0.9 * s.ao;
    let wrap = saturate1((ndl + 0.45) / 1.45) - saturate1(ndl);
    let back = pow(saturate1(dot(si.V, -L) * 0.5 + 0.5), 3.0);
    if (s.interior < 0.5 && (wrap > 0.0 || rim > 0.05)) {
      let sh = sunShadow(si.worldPos + L * 0.05, L, si.fragCoord);
      add += s.albedo * world.lightColor.rgb * sh * (wrap * 0.6 + rim * (0.25 + back * 1.2) * saturate1(ndl + 0.6)) * s.sheen / PI;
    }
    c += add;
  }
  return vec4f(c, 1.0);
}`;
