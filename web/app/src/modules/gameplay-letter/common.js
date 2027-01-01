// Shared WGSL: frame uniforms, lighting, shadows, deconstruction timing.
import { NOISE } from './tex.js';
import { FLOOR, ROOM, WIN } from './layout.js';

export const MAXL = 12, NSH = 4;

// Frame uniform layout, in vec4 slots.
export const FU = { vp: 0, ivp: 4, view: 8, cam: 12, scr: 13, time: 14, ambUp: 15, ambDn: 16, ambSide: 17, keyDir: 18, keyCol: 19, outUp: 20, outSide: 21, outDn: 22,
  misc: 23, dis: 24, dis2: 25, fog: 26, fogCol: 27, glow: 28, glowCol: 29, room: 30, city: 31, dof: 32, toWorld: 33, clip: 37, extra: 38, extra2: 39, sh: 40, lights: 56, ink: 56 + MAXL * 4, fx0: 105, fx1: 106, fx2: 107, fx3: 108, fx4: 109, fx5: 110, fx6: 111, fx7: 112, count: 113 };

const f = (x) => x.toFixed(4);

export const FRAME = NOISE + /* wgsl */`
const PI = 3.14159265;
struct Lt { pos: vec4f, col: vec4f, dir: vec4f, ext: vec4f };
// pos: xyz, range | col: rgb, size | dir: xyz, type (0 point, 1 spot, 2 rect, 3 directional) | ext: x cosOuter/halfW, y cosInner/halfH, z shadow idx, w spec scale
struct Frame {
  vp: mat4x4f, ivp: mat4x4f, view: mat4x4f,
  cam: vec4f,      // xyz, near
  scr: vec4f,      // w h 1/w 1/h
  time: vec4f,     // t (timeline), amb (free clock), outScale, frame
  ambUp: vec4f, ambDn: vec4f, ambSide: vec4f,   // room ambient; ambUp.w = outdoor blend
  keyDir: vec4f, keyCol: vec4f,                 // keyDir.w shadow idx
  outUp: vec4f, outSide: vec4f, outDn: vec4f,
  misc: vec4f,     // light count, view kind (0 main 1 refl), ao strength, tanHalfFov
  dis: vec4f,      // dissolve origin xyz, clock
  dis2: vec4f,     // x active, y boat build, z paper glow, w
  fog: vec4f, fogCol: vec4f,      // fogCol: owl rim direction, strength
  glow: vec4f, glowCol: vec4f,    // glowCol: owl key direction, strength
  room: vec4f,     // lamp, screen, city, wet
  city: vec4f,
  dof: vec4f,      // focus, coc scale (px*m), max coc, enabled
  toWorld: mat4x4f,
  clip: vec4f,
  extra: vec4f, extra2: vec4f,
  sh: array<mat4x4f, ${NSH}>,
  lights: array<Lt, ${MAXL}>,
  ink: vec4f,
  fx: array<vec4f, 8>,
};
@group(0) @binding(0) var<uniform> F: Frame;
@group(0) @binding(1) var matA: texture_2d_array<f32>;
@group(0) @binding(2) var matB: texture_2d_array<f32>;
@group(0) @binding(3) var sRep: sampler;
@group(0) @binding(4) var sClp: sampler;
@group(0) @binding(5) var volT: texture_3d<f32>;
@group(0) @binding(6) var atlasT: texture_2d<f32>;
@group(0) @binding(7) var cityT: texture_2d<f32>;
@group(0) @binding(8) var<storage, read> objs: array<Obj>;
@group(0) @binding(9) var<storage, read> bones: array<mat4x4f>;
@group(0) @binding(10) var inkT: texture_2d<f32>;
@group(0) @binding(11) var inkT2: texture_2d<f32>;

struct Obj { m: mat4x4f, a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: x bone base, y mode, z dissolve group, w alpha/fade

const FLOOR = ${f(FLOOR)};
const RX0 = ${f(ROOM.x0)}; const RX1 = ${f(ROOM.x1)}; const RZ0 = ${f(ROOM.z0)}; const RZ1 = ${f(ROOM.z1)}; const RH = ${f(ROOM.h)};
const WX0 = ${f(WIN.x0)}; const WX1 = ${f(WIN.x1)}; const WY0 = ${f(FLOOR + WIN.y0)}; const WY1 = ${f(FLOOR + WIN.y1)};

fn nz(uv: vec2f) -> vec4f { return textureSampleLevel(matA, sRep, uv, 0, 0.0); }
fn nzl(uv: vec2f, l: f32) -> vec4f { return textureSampleLevel(matA, sRep, uv, 0, l); }
fn vol(p: vec3f) -> vec4f { return textureSampleLevel(volT, sRep, p, 0.0); }

fn outCol(c: vec3f) -> vec4f { var o = c * F.time.z; if (any(o != o)) { o = vec3f(0.0); } return vec4f(clamp(o, vec3f(0.0), vec3f(2000.0)), 1.0); }
fn worldN(n: vec3f) -> vec3f { return (F.toWorld * vec4f(n, 0.0)).xyz; }
fn cityUV(d: vec3f) -> vec2f {
  // cylindrical panorama centred on -Z, spanning +-100 deg azimuth and -50..+60 deg elevation
  let az = atan2(d.x, -d.z); let el = asin(clamp(d.y, -1.0, 1.0));
  return vec2f(az / 3.4907 + 0.5, 0.5 - (el - 0.0873) / 1.9199);
}
fn cityAt(d: vec3f, lod: f32) -> vec3f { return min(textureSampleLevel(cityT, sClp, cityUV(d), lod).rgb, vec3f(4.0)) * F.city.x; }
// ---- deconstruction ----
// A slow, wandering field that bends the front of the unmaking. Mirrored on the CPU.
fn tide(c: vec3f) -> f32 {
  let q = c + vec3f(sin(c.y * 2.3 + c.z * 1.1), sin(c.z * 2.1 + c.x * 1.7), sin(c.x * 1.9 + c.y * 1.3)) * 0.35;
  return sin(q.x * 1.7 + q.z * 1.3 + q.y * 2.1) * 0.5 + sin(q.x * 3.1 - q.y * 3.7 + q.z * 2.3 + 1.3) * 0.3 + sin(q.z * 5.3 + q.x * 4.1 - q.y * 4.7 + 2.1) * 0.2;
}
// seconds after dis.w = 0 at which a point lets go. grp: 0 walls, 1 ceiling, 2 furniture, 3 floor, 4 outside
fn releaseAt(c: vec3f, grp: f32) -> f32 {
  let d = min(distance(c, F.dis.xyz), 6.0);
  let y = clamp(c.y - FLOOR, 0.0, RH);
  let w = tide(c);
  let j = 1.7 + w * 2.0;
  if (grp < 0.5) { return 1.5 + d * 0.8 + (RH - y) * 1.6 + j; }
  if (grp < 1.5) { return 0.5 + d * 0.8 + j; }
  if (grp < 2.5) { return 3.8 + d * 0.6 + (1.6 - min(y, 1.6)) * 1.8 + j * 0.8; }
  if (grp < 3.5) { return 10.5 + min(length(c.xz - F.dis.xz), 5.0) * 0.9 + w * 1.2; }
  return 4.75 + d * 0.6 + w * 1.2;
}
`;

// CPU mirror of tide() and releaseAt()
export function tide(c) {
  const [x, y, z] = c, s = Math.sin;
  const qx = x + s(y * 2.3 + z * 1.1) * 0.35, qy = y + s(z * 2.1 + x * 1.7) * 0.35, qz = z + s(x * 1.9 + y * 1.3) * 0.35;
  return s(qx * 1.7 + qz * 1.3 + qy * 2.1) * 0.5 + s(qx * 3.1 - qy * 3.7 + qz * 2.3 + 1.3) * 0.3 + s(qz * 5.3 + qx * 4.1 - qy * 4.7 + 2.1) * 0.2;
}
export function releaseAt(c, grp, o) {
  const d = Math.min(Math.hypot(c[0] - o[0], c[1] - o[1], c[2] - o[2]), 6), y = Math.min(Math.max(c[1] - FLOOR, 0), ROOM.h);
  const w = tide(c), j = 1.7 + w * 2.0;
  if (grp < 0.5) return 1.5 + d * 0.8 + (ROOM.h - y) * 1.6 + j;
  if (grp < 1.5) return 0.5 + d * 0.8 + j;
  if (grp < 2.5) return 3.8 + d * 0.6 + (1.6 - Math.min(y, 1.6)) * 1.8 + j * 0.8;
  if (grp < 3.5) return 10.5 + Math.min(Math.hypot(c[0] - o[0], c[2] - o[2]), 5) * 0.9 + w * 1.2;
  return 4.75 + d * 0.6 + w * 1.2;
}

export const LIGHTING = /* wgsl */`
@group(1) @binding(0) var shT: texture_depth_2d_array;
@group(1) @binding(1) var sCmp: sampler_comparison;
@group(1) @binding(2) var aoT: texture_2d<f32>;

fn shadowAt(i: i32, p: vec3f, n: vec3f, fc: vec2f, soft: f32) -> f32 {
  if (i < 0) { return 1.0; }
  let q = F.sh[i] * vec4f(p + n * 0.012, 1.0);
  let s = q.xyz / q.w; let uv = vec2f(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || s.z > 1.0 || q.w < 0.0) { return 1.0; }
  let a = ign(fc + F.time.w * 5.588) * 6.2832;
  let ca = cos(a); let sa = sin(a);
  let R = mat2x2f(ca, sa, -sa, ca);
  var acc = 0.0; let rad = soft / 2048.0;
  let N = i32(F.extra.x);
  for (var k = 0; k < N; k++) {
    let r = sqrt((f32(k) + 0.5) / f32(N)); let th = f32(k) * 2.39996;
    let o = R * vec2f(cos(th), sin(th)) * r * rad;
    acc += textureSampleCompareLevel(shT, sCmp, uv + o, i, s.z - 0.0012);
  }
  return acc / f32(N);
}
fn shadow1(i: i32, p: vec3f) -> f32 {
  if (i < 0) { return 1.0; }
  let q = F.sh[i] * vec4f(p, 1.0); let s = q.xyz / q.w; let uv = vec2f(s.x * 0.5 + 0.5, 0.5 - s.y * 0.5);
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0)) || s.z > 1.0) { return 1.0; }
  return textureSampleCompareLevel(shT, sCmp, uv, i, s.z - 0.001);
}

var<private> gHero: bool = false;
struct Surf { alb: vec3f, N: vec3f, gN: vec3f, rough: f32, metal: f32, ao: f32, emis: vec3f, trans: f32, sheen: f32, spec: f32, wrap: f32, outK: f32 };
fn surf0(alb: vec3f, n: vec3f) -> Surf { var s: Surf; s.alb = alb; s.N = n; s.gN = n; s.rough = 0.6; s.metal = 0.0; s.ao = 1.0; s.emis = vec3f(0.0); s.trans = 0.0; s.sheen = 0.0; s.spec = 0.5; s.wrap = 0.0; s.outK = F.ambUp.w; return s; }

fn ggx(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn vis(nv: f32, nl: f32, a: f32) -> f32 { let a2 = a * a; return 0.5 / max(nl * sqrt(nv * nv * (1.0 - a2) + a2) + nv * sqrt(nl * nl * (1.0 - a2) + a2), 1e-4); }
fn schlick(f0: vec3f, c: f32) -> vec3f { let m = 1.0 - c; let m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }
fn envB(f0: vec3f, r: f32, nv: f32) -> vec3f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let q = r * c0 + c1; let a = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y; let ab = vec2f(-1.04, 1.04) * a + q.zw; return f0 * ab.x + ab.y; }

// rain running down the pane, used both on the glass and as a projected shadow
fn rainStreak(p: vec2f, t: f32) -> f32 {
  var acc = 0.0;
  for (var l = 0; l < 2; l++) {
    let sc = select(14.0, 23.0, l == 1);
    let x = p.x * sc + f32(l) * 3.7; let ci = floor(x); let r = h1(ci * 1.37 + f32(l) * 9.1);
    let sp = 0.12 + r * 0.25;
    let y = p.y * 1.3 + t * sp + r * 10.0;
    let seg = floor(y); let fy = fract(y);
    let on = step(0.45, h2(vec2f(ci, seg)));
    let cx = 0.5 + (sin(p.y * 9.0 + r * 20.0) * 0.12) + (h2(vec2f(ci, seg + 3.0)) - 0.5) * 0.4;
    let dx = abs(fract(x) - cx);
    let w = 0.10 + 0.06 * r;
    let trail = (1.0 - smoothstep(w * 0.4, w, dx)) * smoothstep(0.0, 0.05, fy) * (1.0 - smoothstep(0.1, 0.9, fy));
    acc += trail * on;
  }
  return acc;
}



// Light arriving from light i. Returns radiance in rgb; fills L and the specular direction.
struct LI { L: vec3f, Ls: vec3f, rad: vec3f, a: f32, spc: f32 };
fn lightInfo(i: i32, p: vec3f, n: vec3f, R: vec3f, fc: vec2f, a: f32, doShadow: bool) -> LI {
  let l = F.lights[i]; var o: LI; o.rad = vec3f(0.0); o.a = a; o.spc = l.ext.w; o.L = vec3f(0, 1, 0); o.Ls = o.L;
  let ty = i32(l.dir.w + 0.5) % 8; let flags = i32(l.dir.w + 0.5) / 8;
  var d = l.pos.xyz - p; var dist = length(d);
  if (ty == 3) {
    o.L = -l.dir.xyz; o.Ls = o.L; o.rad = l.col.rgb; dist = 10.0;
  } else {
    if (dist > l.pos.w) { return o; }
    let x = dist / l.pos.w; let w = saturate(1.0 - x * x * x * x);
    o.L = d / max(dist, 1e-4); o.Ls = o.L;
    var att = w * w / (dist * dist + l.col.w * l.col.w + 0.002);
    if (ty == 1) { att *= smoothstep(l.ext.x, l.ext.y, dot(-o.L, l.dir.xyz)); }
    if (ty == 2) {
      // rectangular emitter facing l.dir
      let N = l.dir.xyz; var T = cross(vec3f(0, 1, 0), N); if (dot(T, T) < 1e-4) { T = vec3f(1, 0, 0); } T = normalize(T); let B = cross(N, T);
      let cs = dot(-o.L, N);
      let facing = saturate(cs * 1.2 + 0.05) * smoothstep(-0.05, 0.1, cs);
      att *= facing * facing;
      // representative point for specular
      let dn = dot(R, N);
      var hitp = l.pos.xyz;
      if (dn < -1e-3) { let t = dot(d, N) / dn; hitp = p + R * t; } else { hitp = p + R * dist; }
      let rel = hitp - l.pos.xyz;
      let q = l.pos.xyz + T * clamp(dot(rel, T), -l.ext.x, l.ext.x) + B * clamp(dot(rel, B), -l.ext.y, l.ext.y);
      o.Ls = normalize(q - p);
      // diffuse from the nearest point blended with centre
      let rel2 = p - l.pos.xyz;
      let q2 = l.pos.xyz + T * clamp(dot(rel2, T), -l.ext.x, l.ext.x) * 0.7 + B * clamp(dot(rel2, B), -l.ext.y, l.ext.y) * 0.7;
      o.L = normalize(q2 - p + N * -0.02);
      o.a = max(a, 0.08);
      let area = (l.ext.x * l.ext.y * 4.0) / (dist * dist + 0.05);
      o.spc *= clamp(a * a * 6.0 / (a * a * 6.0 + area * 0.5), 0.02, 1.0) ;
    } else {
      let c2r = dot(d, R) * R - d; let cp = d + c2r * saturate(l.col.w / max(length(c2r), 1e-4));
      o.Ls = normalize(cp);
      let a2 = saturate(a + l.col.w / (2.0 * max(dist, 0.05)));
      o.spc *= (a * a) / (a2 * a2) * 0.5 + 0.5 * a / a2; o.a = a2;
    }
    o.rad = l.col.rgb * att;
  }
  if ((flags & 1) != 0) {
    // light that enters through the window, carrying the shadows of rain on the glass
    if (o.L.z < -0.05 && p.z > RZ0 - 0.1) {
      let t = (RZ0 - 0.12 - p.z) / o.L.z; let hp = p + o.L * t;
      let e = min(min(hp.x - WX0, WX1 - hp.x), min(hp.y - WY0, WY1 - hp.y));
      o.rad *= smoothstep(-0.02, 0.06, e);
      let st = rainStreak(hp.xy, F.time.y);
      let beads = smoothstep(0.62, 0.8, nzl(hp.xy * 3.1, 3.0).b);
      o.rad *= 1.0 - 0.35 * saturate(st) * F.room.w - 0.12 * beads * F.room.w;
    }
  }
  if (doShadow && l.ext.z >= 0.0 && (o.rad.r + o.rad.g + o.rad.b) > 1e-5) {
    o.rad *= shadowAt(i32(l.ext.z), p, n, fc, select(3.0, 9.0, ty >= 2));
  }
  return o;
}

fn roomAmb(p: vec3f, n: vec3f) -> vec3f {
  var c = select(mix(F.ambSide.rgb, F.ambDn.rgb, -n.y), mix(F.ambSide.rgb, F.ambUp.rgb, n.y), n.y > 0.0);
  // corner darkening inside the shell
  let q = vec3f(min(p.x - RX0, RX1 - p.x), min(p.y - FLOOR, FLOOR + RH - p.y), min(p.z - RZ0, RZ1 - p.z));
  let an = abs(n);
  let e = max(q, vec3f(0.0)) + an * 10.0;
  let occ = 1.0 - 0.45 * exp(-min(e.x, min(e.y, e.z)) * 2.2);
  // more light near the window
  let wd = vec3f((WX0 + WX1) * 0.5, (WY0 + WY1) * 0.5, RZ0) - p; let wl = length(wd);
  c = c * occ + F.city.yzw * saturate(dot(n, wd / wl) * 0.6 + 0.4) / (1.0 + wl * wl * 0.8);
  return c;
}
fn outAmb(n: vec3f) -> vec3f { return select(mix(F.outSide.rgb, F.outDn.rgb, saturate(-n.y * 1.2)), mix(F.outSide.rgb, F.outUp.rgb, n.y), n.y > 0.0); }

fn envSpec(p: vec3f, R: vec3f, rough: f32, outK: f32) -> vec3f {
  var c = vec3f(0.0);
  if (outK < 1.0) {
    var e = roomAmb(p, R) * 0.8;
    let inside = step(RZ0 - 0.05, p.z);
    if (R.z < -0.02 && inside > 0.5) {
      let t = (RZ0 - p.z) / R.z; let h = p + R * t; let b = 0.03 + rough * rough * t * 1.5;
      let m = smoothstep(WX0 - b, WX0 + b, h.x) * (1.0 - smoothstep(WX1 - b, WX1 + b, h.x)) * smoothstep(WY0 - b, WY0 + b, h.y) * (1.0 - smoothstep(WY1 - b, WY1 + b, h.y));
      let area = (WX1 - WX0) * (WY1 - WY0); let spread = area / ((WX1 - WX0 + b) * (WY1 - WY0 + b));
      e += cityAt(R, 3.0 + rough * 6.0) * m * spread * (1.0 - smoothstep(0.3, 0.8, rough) * 0.85);
    }
    if (inside < 0.5) { e = cityAt(normalize(vec3f(R.x, R.y, -abs(R.z) - 0.2)), 2.0 + rough * 6.0) * select(1.2, 0.5, gHero) + F.ambSide.rgb; }
    c = e * (1.0 - outK);
  }
  if (outK > 0.0) {
    let hz = F.outSide.rgb * 1.6;
    var e = mix(hz, F.outUp.rgb * 0.8, saturate(R.y * 2.0));
    e = mix(e, F.outDn.rgb * 1.5 + F.outSide.rgb * 0.3, saturate(-R.y * 4.0));
    // warm band of castle light ahead
    let ahead = saturate(-R.z) * exp(-abs(R.y - 0.12) * 6.0);
    e += vec3f(1.0, 0.6, 0.28) * ahead * F.extra.y;
    c += e * outK;
  }
  return c;
}

fn shade(s: Surf, p: vec3f, V: vec3f, fc: vec2f) -> vec3f {
  let N = s.N; let nv = max(dot(N, V), 1e-3);
  let rough = clamp(s.rough, 0.05, 1.0); let a = rough * rough;
  let diff = s.alb * (1.0 - s.metal); let f0 = mix(vec3f(0.08 * s.spec), s.alb, s.metal);
  let R = reflect(-V, N);
  var ao = s.ao;
  if (F.misc.y < 0.5) { ao *= mix(1.0, textureSampleLevel(aoT, sClp, fc * F.scr.zw, 0.0).r, F.misc.z); }
  var col = vec3f(0.0);
  let nl_ = i32(F.misc.x);
  let direct = mix(1.0, ao, 0.45);
  for (var i = -1; i < nl_; i++) {
    var li: LI;
    if (i < 0) {
      if (s.outK <= 0.001 || F.keyCol.r + F.keyCol.g <= 0.0) { continue; }
      li.L = F.keyDir.xyz; li.Ls = li.L; li.a = a; li.spc = 1.0;
      li.rad = F.keyCol.rgb * s.outK * shadowAt(i32(F.keyDir.w), p, s.gN, fc, 2.5);
    } else {
      let fl = i32(F.lights[i].dir.w + 0.5) / 8;
      if (((fl & 2) != 0 && !gHero) || ((fl & 4) != 0 && gHero)) { continue; }
      li = lightInfo(i, p, s.gN, R, fc, a, F.misc.y < 0.5);
    }
    if (li.rad.r + li.rad.g + li.rad.b < 1e-6) { continue; }
    let nl = dot(N, li.L);
    let w = s.wrap;
    let dif = max((nl + w) / ((1.0 + w) * (1.0 + w)), 0.0);
    var c = diff * dif / PI;
    let nls = dot(N, li.Ls);
    if (nls > 0.0) {
      let H = normalize(li.Ls + V);
      c += min(ggx(saturate(dot(N, H)), li.a) * vis(max(nv, 0.05), nls, li.a) * schlick(f0, saturate(dot(V, H))), vec3f(select(40.0, mix(3.0, 0.5, smoothstep(0.3, 0.5, rough)), gHero))) * nls * li.spc;
    }
    if (s.trans > 0.0) {
      let back = saturate(-nl) * 0.5 + pow(saturate(dot(V, -li.L)), 4.0) * 0.5;
      c += diff * diff * 1.6 * s.trans * back / PI + diff * s.trans * 0.1 / PI;
    }
    if (s.sheen > 0.0) {
      let rim = pow(1.0 - nv, 3.0);
      c += (diff + 0.02) * s.sheen * rim * saturate(nl + 0.3) * 0.6 / PI;
    }
    col += c * li.rad * direct;
  }
  var irr = vec3f(0.0);
  if (s.outK < 1.0) { irr += roomAmb(p, N) * (1.0 - s.outK); }
  if (s.outK > 0.0) { irr += outAmb(N) * s.outK; }
  let aoc = mix(vec3f(ao), vec3f(ao) * (0.6 + 0.4 * s.alb) + (1.0 - ao) * s.alb * 0.25 * ao, 0.5);
  col += diff * irr * aoc;
  col += diff * irr * s.trans * 0.35 * ao;
  col += (diff + 0.015) * s.sheen * pow(1.0 - nv, 4.0) * irr * ao * 0.7;
  let so = saturate(pow(nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao);
  var eb = max(envB(f0, rough, nv), vec3f(0.0));
  if (gHero) { eb = min(eb, vec3f(mix(0.3, 0.08, smoothstep(0.2, 0.5, rough)))); }
  col += envSpec(p, R, rough, s.outK) * eb * so * saturate(s.spec * 2.0 + s.metal);
  return col + s.emis;
}

// cheap diffuse-only irradiance for particles and paper
fn irrAt(p: vec3f, n: vec3f, outK: f32, twoSided: f32) -> vec3f {
  var c = vec3f(0.0);
  let nl_ = i32(F.misc.x);
  for (var i = 0; i < nl_; i++) {
    if (((i32(F.lights[i].dir.w + 0.5) / 8) & 2) != 0) { continue; }
    let li = lightInfo(i, p, n, n, vec2f(0.0), 0.5, false);
    let d = dot(n, li.L);
    c += li.rad * mix(max(d, 0.0), abs(d) * 0.6 + 0.4, twoSided) / PI;
  }
  c += F.keyCol.rgb * outK * mix(max(dot(n, F.keyDir.xyz), 0.0), abs(dot(n, F.keyDir.xyz)) * 0.6 + 0.4, twoSided) / PI;
  if (outK < 1.0) { c += roomAmb(p, n) * (1.0 - outK); }
  c += outAmb(n) * outK;
  return c;
}



`;

export const VERT_IN = /* wgsl */`
struct VIn {
  @location(0) pos: vec3f, @location(1) nrm: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f,
  @location(4) mat: vec4u, @location(5) aux: vec4f, @location(6) bi: vec4u, @location(7) bw: vec4f, @location(8) aux2: vec4f,
  @builtin(instance_index) inst: u32,
};
fn skinM(v: VIn, base: u32) -> mat4x4f {
  var m = bones[base + v.bi.x] * v.bw.x;
  if (v.bw.y > 0.0) { m = m + bones[base + v.bi.y] * v.bw.y; }
  if (v.bw.z > 0.0) { m = m + bones[base + v.bi.z] * v.bw.z; }
  if (v.bw.w > 0.0) { m = m + bones[base + v.bi.w] * v.bw.w; }
  return m;
}
`;
