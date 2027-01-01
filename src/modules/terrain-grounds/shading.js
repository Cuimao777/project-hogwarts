// Shared surface shader and material library for everything on the grounds.
import { TEX, TEX_INFO, bakeTextures } from './textures.js';
import { buildAtlas } from './atlas.js';

export const K = { TEX: 1, WINDOW: 2, CARD: 3, BANNER: 4, SIGN: 5, GLOW: 6, PITCH: 7, LEAF: 8, TRACK: 9, CLOTH: 10, FLAT: 11, ICE: 12 };
// vertex animation modes, packed into user.y as mode*1000 + param
export const AN = { SWAY: 1, BANNER: 2, FLAG: 3, WRITHE: 4, STRAND: 5, CANVAS: 6, SNOW: 7, PULSE: 8, SWING: 9, CROP: 10, FLAME: 11 };

export const HOUSES = [
  { id: 'gryffindor', a: [0.22, 0.035, 0.025], b: [0.40, 0.26, 0.09], c: [0.45, 0.3, 0.1] },
  { id: 'slytherin', a: [0.03, 0.095, 0.055], b: [0.28, 0.29, 0.28], c: [0.35, 0.35, 0.35] },
  { id: 'ravenclaw', a: [0.035, 0.06, 0.14], b: [0.34, 0.22, 0.11], c: [0.38, 0.25, 0.12] },
  { id: 'hufflepuff', a: [0.38, 0.25, 0.07], b: [0.045, 0.04, 0.035], c: [0.5, 0.48, 0.42] },
];

// instance palettes (multipliers)
const WALL_PAL = [[1, 1, 1], [1.08, 1.0, 0.9], [0.88, 0.9, 0.94], [1.12, 0.95, 0.86], [0.95, 0.98, 0.9], [1.15, 1.1, 1.0], [0.82, 0.8, 0.78], [1.05, 0.92, 0.8]];
const ROOF_PAL = [[1, 1, 1], [0.9, 1.0, 1.15], [1.15, 1.05, 0.95], [0.95, 1.08, 0.98], [1.2, 1.2, 1.2], [0.85, 0.85, 0.9], [1.1, 0.98, 1.08], [1.0, 1.05, 0.9]];
const PAINT_PAL = [[0.16, 0.03, 0.025], [0.03, 0.08, 0.05], [0.03, 0.05, 0.11], [0.05, 0.035, 0.025], [0.22, 0.14, 0.04], [0.04, 0.09, 0.09], [0.025, 0.025, 0.025], [0.12, 0.05, 0.07]];

const COMMON = /* wgsl */`
struct GrU {
  willow: vec4f,   // x agitation, yzw unused
  misc: vec4f,     // x glow scale, y night lights, z crop growth, w time
  pal: array<vec4f, 24>,
};
@group(3) @binding(0) var<uniform> grU: GrU;
@group(3) @binding(1) var grA: texture_2d_array<f32>;
@group(3) @binding(2) var grB: texture_2d_array<f32>;
@group(3) @binding(3) var grAtlas: texture_2d<f32>;
@group(3) @binding(4) var grSmp: sampler;
@group(3) @binding(5) var grSmpC: sampler;

fn grMode(u: vec2f) -> u32 { return u32(max(floor(u.y / 1000.0 + 0.0001), 0.0)); }
fn grParam(u: vec2f) -> f32 { return u.y - floor(u.y / 1000.0 + 0.0001) * 1000.0; }
fn grRot(v: vec3f, k: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
fn grLin(c: vec3f) -> vec3f { return c * c * (c * 0.3 + 0.7); }
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let u = (*v).user;
  if (u.y < 999.0) { return; }
  let mode = grMode(u); let prm = grParam(u);
  let wgt = (*v).extra.y;
  var p = (*v).worldPos;
  let t = world.time.x;
  switch (mode) {
    case 1u: { // foliage sway
      let w = windAt(p);
      let ph = prm + dot(p, vec3f(0.7, 0.3, 0.5));
      let s = 0.7 + 0.3 * sin(t * 1.7 + ph) + 0.15 * sin(t * 3.9 + ph * 1.7);
      let fl = vec3f(sin(t * 7.3 + ph * 3.0 + p.x * 3.0), sin(t * 6.1 + p.z * 3.1), cos(t * 6.7 + p.y * 2.7)) * (0.01 + 0.03 * world.wind.z);
      p += (w * 0.05 * s + fl) * wgt * max(u.x, 0.0);
    }
    case 2u: { // hanging banner: u.x = across (m), wgt = 0 top .. 1 bottom
      let w = windAt(p); let ws = length(w);
      let n = (*v).worldNormal; let tg = normalize((*v).worldTangent + vec3f(1e-5));
      let amp = (0.12 + min(ws, 9.0) * 0.11) * wgt * wgt;
      let ph = t * (1.6 + min(ws, 8.0) * 0.35) - wgt * 5.0 + prm + u.x * 0.9;
      let wave = sin(ph) * 0.7 + sin(ph * 2.3 + u.x * 2.1 + 1.0) * 0.3;
      let push = dot(w, n) * 0.10 * wgt * wgt;
      let side = dot(w, tg) * 0.05 * wgt * wgt;
      p += n * (abs(wave) * amp * 0.6 + wave * amp * 0.5 + max(push, -0.05)) + tg * (side + sin(ph * 0.7) * amp * 0.3);
      p.y += abs(push) * 0.15;
      (*v).worldNormal = normalize(n + vec3f(0, cos(ph) * amp * 1.5, 0) + tg * cos(ph * 2.3 + u.x * 2.1) * amp * 0.8);
    }
    case 3u: { // flag on a pole at the instance origin, modelled along +X
      let o = (*v).origin; let w = windAt(o); let ws = length(w.xz);
      var d = select(vec2f(1, 0), w.xz / max(ws, 1e-3), ws > 0.05);
      let ph0 = dot(o, vec3f(0.37, 0.1, 0.71));
      let sw = sin(t * 0.7 + ph0) * 0.25; d = rot2(sw) * d;
      let lp = (*v).localPos; let sc = length((*v).model[0].xyz);
      let along = lp.x * sc; let k = wgt;
      let lift = saturate1(ws / 5.0);
      let droop = (1.0 - lift) * 1.1;
      let fr = 3.0 + ws * 1.1;
      let ph = t * fr - along * 2.2 + ph0 + lp.y * 0.8;
      let amp = (0.06 + 0.05 * min(ws, 8.0)) * k * (0.6 + along * 0.25);
      let off = (sin(ph) + 0.4 * sin(ph * 2.1 + 1.3)) * amp;
      let dir = vec3f(d.x, 0, d.y); let side = vec3f(-d.y, 0, d.x);
      let a2 = along * cos(droop) * (1.0 - 0.08 * k);
      p = o + dir * a2 + side * off + vec3f(0, lp.y * sc - along * sin(droop) + sin(ph * 0.8) * amp * 0.4, 0);
      (*v).worldNormal = normalize(side - dir * cos(ph) * amp * 2.0);
      (*v).worldTangent = dir;
    }
    case 4u: { // writhing magical growth. u.x = amplitude (m)
      let ph = prm * 6.283 + t * (0.8 + fract(prm * 7.31) * 0.8);
      let k = wgt * wgt * u.x;
      let burst = 0.55 + 0.45 * sin(t * 0.37 + prm * 20.0);
      let q = wgt * 4.0;
      p += vec3f(sin(ph - q) + 0.4 * sin(ph * 2.7 - q * 1.5), 0.35 * sin(ph * 1.3 - q), cos(ph * 0.9 - q * 1.2) + 0.4 * cos(ph * 2.3)) * k * burst;
    }
    case 5u: { // willow strands
      let w = windAt(p); let ag = grU.willow.x;
      let ph = prm * 6.283;
      let k = wgt * u.x;
      let idle = vec3f(sin(t * 1.1 + ph - wgt * 2.0), 0.0, cos(t * 0.9 + ph * 1.3 - wgt * 2.0)) * 0.25;
      let wild = vec3f(sin(t * 7.0 + ph * 3.0 - wgt * 4.0), sin(t * 5.3 + ph) * 0.6, cos(t * 6.1 + ph * 2.0 - wgt * 4.0)) * 1.3;
      p += (idle + w * 0.12 * (0.7 + 0.3 * sin(t * 1.3 + ph))) * k + wild * k * ag;
    }
    case 6u: { // taut canvas
      let w = windAt(p); let ws = min(length(w), 10.0);
      let n = (*v).worldNormal;
      let ph = t * (2.0 + ws * 0.6) + prm + dot(p, vec3f(0.9, 0.6, 0.8));
      let a = (0.02 + ws * 0.018) * wgt * u.x;
      p += n * (sin(ph) + 0.5 * sin(ph * 2.7 + p.y * 2.0)) * a;
    }
    case 7u: { // snow-only geometry: u.x = drop below anchor
      let s = smoothstep(0.25, 0.9, world.weather2.y);
      p.y += u.x * (1.0 - s);
      if (s <= 0.001) { p = (*v).origin - vec3f(0, 500, 0); }
    }
    case 8u: { // breathing / chomping along the normal
      let ph = t * (1.5 + fract(prm * 3.7)) + prm * 6.283;
      let s = sin(ph) * 0.6 + sin(ph * 0.31) * 0.4;
      p += (*v).worldNormal * s * u.x * wgt;
    }
    case 9u: { // swinging hanging object, u.x = drop
      let w = windAt(p); let ws = min(length(w), 8.0);
      let a = sin(t * 1.9 + prm * 6.28) * (0.02 + ws * 0.02);
      p += (*v).worldNormal * a * u.x + w * 0.01 * u.x;
    }
    case 10u: { // seasonal crops: u.x = height above root; shrink in winter
      let g = grU.misc.z;
      let w = windAt(p);
      p.y -= u.x * (1.0 - g);
      p += w * 0.03 * wgt * (0.6 + 0.4 * sin(t * 2.0 + prm * 6.28 + p.x));
    }
    case 11u: { // flame lick
      let ph = t * 9.0 + prm * 6.28;
      p += vec3f(sin(ph + p.y * 8.0), sin(ph * 1.3) * 0.8, cos(ph * 1.1 + p.x * 5.0)) * u.x * wgt;
    }
    default: {}
  }
  (*v).worldPos = p;
}`;

const SURF_LIB = /* wgsl */`
struct GrG { dx: vec2f, dy: vec2f, T: vec3f, B: vec3f };
// Analytic screen-space gradients of a metric uv on the surface plane (derivatives are unavailable here).
fn grGrad(si: SurfaceInput) -> GrG {
  var g: GrG;
  let n = si.normal; g.T = si.tangent.xyz; g.B = cross(n, g.T) * si.tangent.w;
  let px = 2.0 * view.camFwd.w * view.viewport.w;
  let rd = -si.V; let dn = dot(rd, n);
  let dd = select(min(dn, -0.06), max(dn, 0.06), dn > 0.0);
  let rx = view.camRight.xyz * px; let ry = view.camUp.xyz * px;
  let ex = (rx - rd * (dot(rx, n) / dd)) * si.dist;
  let ey = (ry - rd * (dot(ry, n) / dd)) * si.dist;
  g.dx = vec2f(dot(ex, g.T), dot(ex, g.B)); g.dy = vec2f(dot(ey, g.T), dot(ey, g.B));
  return g;
}
fn grAtlasLod(si: SurfaceInput, texPerM: f32) -> f32 { return clamp(log2(max(si.dist * 2.0 * view.camFwd.w * view.viewport.w * texPerM, 1e-4)), 0.0, 6.0); }

fn grSeason(c: vec3f, amt: f32, r: f32, r2: f32) -> vec3f {
  let w = world.seasonW; let l = luminance(c);
  let spring = c * vec3f(1.1, 1.25, 0.8);
  let summer = c * vec3f(0.95, 1.05, 0.9);
  var aut = mix(vec3f(0.42, 0.24, 0.03), vec3f(0.36, 0.13, 0.025), r2);
  aut = mix(aut, vec3f(0.30, 0.07, 0.02), smoothstep(0.65, 0.95, r));
  aut *= clamp(l * 6.0, 0.45, 1.2);
  let turn = saturate1(w.z * 1.5 - r * 0.7);
  let winter = vec3f(l * 1.1, l * 0.9, l * 0.7);
  var o = spring * w.x + summer * w.y + c * w.z + winter * w.w;
  o = mix(o, aut, turn);
  return mix(c, o, amt);
}

fn grCardAlpha(uv: vec2f, m: Material, user: vec2f, lod: f32) -> f32 {
  let a = textureSampleLevel(grAtlas, grSmpC, uv, lod).a;
  // deciduous cards thin out in winter
  let dec = m.params.y;
  if (dec > 0.0) {
    let keep = 1.0 - dec * (1.0 - world.season.z);
    let r = hash12(floor(uv * 900.0)) * 0.5 + fract(grParam(user) * 7.13 + user.x) * 0.5;
    if (r > keep * 1.05) { return 0.0; }
  }
  return a;
}

fn grWindow(si: SurfaceInput, s: ptr<function, Surface>, g: GrG) {
  // uv in meters from the lower-left corner, user = (width, height)
  let m = si.mat; let sz = max(si.user, vec2f(0.2)); let q = si.uv / sz;
  let style = i32(m.params.x + 0.5);
  var seed = hash13(floor((si.worldPos - g.T * si.uv.x - g.B * si.uv.y) * 2.0) + 0.5);
  if (style == 2) { seed = hash13(floor(vec3f(si.localPos.x, 0.0, si.localPos.z + si.uv.x * sign(si.localPos.x)) * 1.5) + si.instParams.x * 7.0 + 0.5); }
  let seed2 = fract(seed * 17.31 + 0.37);
  let fp = si.footprint;
  let near = 1.0 - smoothstep(0.03, 0.12, fp);
  // glazing bars
  var bar = 0.0;
  let e = min(min(si.uv.x, sz.x - si.uv.x), min(si.uv.y, sz.y - si.uv.y));
  let aa = max(fp, 0.004);
  bar = 1.0 - smoothstep(0.05 - aa, 0.05 + aa, e);
  if (style == 0) { // small-paned casement
    let n = max(round(sz / vec2f(0.28, 0.34)), vec2f(1));
    let c = sz / n; let f = abs(fract(si.uv / c + 0.5) - 0.5) * c;
    bar = max(bar, 1.0 - smoothstep(0.014 - aa, 0.014 + aa, min(f.x, f.y)));
    if (sz.x > 0.9) { bar = max(bar, 1.0 - smoothstep(0.035 - aa, 0.035 + aa, abs(si.uv.x - sz.x * 0.5))); }
  } else if (style == 1) { // diamond leaded
    let d = vec2f(si.uv.x + si.uv.y * 0.7, si.uv.x - si.uv.y * 0.7) / 0.16;
    let f = abs(fract(d) - 0.5) * 0.16;
    bar = max(bar, (1.0 - smoothstep(0.006, 0.012 + aa, min(f.x, f.y))) * 0.8);
    let n = max(round(sz.x / 0.6), 1.0); let c = sz.x / n; let fx = abs(fract(si.uv.x / c + 0.5) - 0.5) * c;
    bar = max(bar, 1.0 - smoothstep(0.03 - aa, 0.03 + aa, fx));
  } else if (style == 2) { // carriage / plain with transom
    bar = max(bar, 1.0 - smoothstep(0.02 - aa, 0.02 + aa, abs(q.y - 0.72) * sz.y));
  } else if (style == 3) { // shop front
    let n = max(round(sz / vec2f(0.4, 0.5)), vec2f(1));
    let c = sz / n; let f = abs(fract(si.uv / c + 0.5) - 0.5) * c;
    bar = max(bar, 1.0 - smoothstep(0.018 - aa, 0.018 + aa, min(f.x, f.y)));
  }
  bar = mix(0.18, bar, near);

  // interior mapping
  let rd = -si.V; let rv = vec3f(dot(rd, g.T), dot(rd, g.B), max(-dot(rd, si.normal), 0.05));
  let room = vec3f(max(sz.x + 1.6, 3.0), max(sz.y + 1.4, 2.8), select(3.5, 2.4, style == 2));
  let ro = vec3f(si.uv.x - sz.x * 0.5, si.uv.y + 0.9, 0.0);
  let tx = (select(-0.5, 0.5, rv.x > 0.0) * room.x - ro.x) / (rv.x + 1e-5 * sign(rv.x + 1e-9) + 1e-6);
  let ty = (select(0.0, room.y, rv.y > 0.0) - ro.y) / (rv.y + 1e-6);
  let tz = room.z / rv.z;
  let th = max(min(min(abs(tx), abs(ty)), tz), 0.0);
  let hp = ro + rv * th;
  let lampP = vec3f((seed - 0.5) * 1.5, 1.3 + seed2 * 0.6, room.z * 0.55);
  let ld = length(hp - lampP);
  var inside = 1.6 / (1.0 + ld * ld * 0.9);
  var wallc = mix(vec3f(0.9, 0.75, 0.6), vec3f(0.7, 0.75, 0.7), seed2);
  if (th == abs(ty)) { if (rv.y < 0.0) { wallc = vec3f(0.5, 0.35, 0.25); inside *= 0.8; } else { inside *= 0.7 + 0.3 * step(0.3, fract(hp.x * 1.5)); } }
  else if (style == 2) { // carriage compartment: wood panelling, luggage rack, opposite window
    let hx = select(hp.x, hp.z, th == abs(tx));
    wallc = vec3f(1.0, 0.78, 0.55);
    let cl = length(hp - vec3f(0.0, 2.3, 1.2));
    inside = 0.22 + 1.2 / (1.0 + cl * cl * 2.2);
    inside *= 0.85 + 0.15 * smoothstep(0.0, 0.1, abs(fract(hx * 2.5) - 0.5));
    inside *= mix(0.45, 1.0, smoothstep(1.0, 1.2, hp.y));
    inside *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.05, abs(hp.y - 1.9)));
    if (th == tz) { let ow = smoothstep(0.0, 0.08, sz.x * 0.4 - abs(hp.x)) * smoothstep(0.0, 0.08, 0.35 - abs(hp.y - 1.4)); inside *= 1.0 - ow * 0.6; }
    else { let sb = smoothstep(0.0, 0.1, 1.45 - hp.y); inside *= 1.0 - sb * 0.55; wallc = mix(wallc, vec3f(0.8, 0.35, 0.25), sb); }
    // luggage on the rack
    let lg = hash11(floor(hx * 2.0) + seed * 31.0); if (hp.y > 1.92 && hp.y < 1.95 + lg * 0.35 && lg > 0.4) { inside *= 0.4; }
  }
  else {
    let hx = select(hp.x, hp.z, th == abs(tx));
    // furniture silhouettes and shelves
    let fh = 0.7 + 0.9 * hash11(floor(hx * 1.3) + seed * 50.0);
    if (hp.y < fh) { inside *= 0.45; wallc *= vec3f(0.8, 0.6, 0.45); }
    if (style == 3 || seed2 > 0.75) { let sh = step(0.88, fract(hp.y * 2.2)); let it = hash12(floor(vec2f(hx * 6.0, hp.y * 2.2))); inside *= 1.0 - sh * 0.5; wallc *= mix(vec3f(1), hash33(vec3f(it * 90.0, 1, 2)) * 1.2 + 0.3, step(0.4, it) * 0.35); }
  }
  // mid-plane clutter
  let mid = ro + rv * (0.5 / rv.z);
  if (style == 2 && seed2 > 0.45) { // a passenger's head and shoulders
    let pm = ro + rv * (0.7 / rv.z); let px = (seed - 0.5) * sz.x * 0.8;
    let hd = length((pm.xy - vec2f(px, 1.3)) * vec2f(1.0, 0.85));
    let body = step(abs(pm.x - px), 0.24 - max(pm.y - 1.05, 0.0) * 1.2) * step(pm.y, 1.2);
    inside *= 1.0 - 0.6 * max(1.0 - smoothstep(0.09, 0.13, hd), body);
  }
  if (style == 3) {
    let cell = floor(vec2f(mid.x * 3.0, mid.y * 2.5)); let hh = hash12(cell + seed * 10.0);
    let f = fract(vec2f(mid.x * 3.0, mid.y * 2.5));
    let obj = step(length((f - vec2f(0.5, 0.35)) * vec2f(1.0, 0.8)), 0.22 + hh * 0.15) * step(0.3, hh);
    inside = mix(inside * 1.2, 0.5, obj); wallc = mix(wallc, hash33(vec3f(hh * 50.0, 3, 1)) * 0.8 + 0.4, obj);
  }
  // curtains
  var cur = 0.0;
  if (style != 3) {
    let cw = select(0.12 + seed2 * 0.25, 0.0, seed < 0.25);
    let cx = min(q.x, 1.0 - q.x) + sin(q.y * 3.0) * 0.03;
    cur = (1.0 - smoothstep(cw - 0.01, cw + 0.01, cx)) * step(0.01, cw);
    if (style == 2) { cur = max(cur * 0.9, step(1.0 - seed * 0.4 * step(0.6, seed2), q.y)); }
  }
  let curc = mix(vec3f(0.9, 0.5, 0.3), vec3f(0.8, 0.75, 0.6), step(0.5, fract(seed * 5.3))) * (0.75 + 0.25 * sin(si.uv.x * 60.0));
  var glowc = mix(wallc * inside, curc * 0.45, cur);
  let avg = vec3f(0.62, 0.52, 0.42);
  glowc = mix(avg, glowc, near);

  // per-window occupancy
  let grp = lightGroup(si.group);
  let occ = m.params.y;
  let on = step(seed * occ, grp.a * 1.05 + 0.0) * step(0.001, grp.a);
  let lvl = select(on * mix(0.6, 1.0, grp.a), grp.a, occ <= 0.0);
  let night = mix(m.params.z, 1.0, world.skyHorizon.w);
  let tintv = mix(vec3f(1.0, 0.85, 0.7), vec3f(1.0, 1.1, 1.3), fract(seed * 3.7));
  let fl = 0.93 + 0.07 * sin(world.time.x * (3.0 + seed * 4.0) + seed * 40.0) * sin(world.time.x * 1.7 + seed2 * 9.0);
  let far = 1.0 + smoothstep(150.0, 1200.0, si.dist) * 1.5;
  let em = m.emissive.rgb * m.emissive.a * glowc * tintv * lvl * night * fl * (0.6 + 0.8 * seed2) * far * grU.misc.x;

  let pane = hash22(floor(si.uv / 0.3) + seed * 10.0) - 0.5;
  let wav = tnoise(si.uv * 0.7 + seed).rg - 0.5;
  let glassN = normalize(si.normal + (g.T * (pane.x * 0.05 + wav.x * 0.06) + g.B * (pane.y * 0.05 + wav.y * 0.06)) * near);
  let dayIn = glowc * 0.035;
  (*s).albedo = mix(dayIn, m.color2.rgb, bar);
  (*s).roughness = mix(0.08 + 0.1 * tnoise(si.uv * 0.5 + seed).r, 0.7, bar);
  (*s).normal = normalize(mix(glassN, si.normal, bar));
  (*s).specular = 0.6;
  (*s).emissive = em * (1.0 - bar * 0.92);
  (*s).ao *= mix(0.6, 1.0, bar);
}
`;

const SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let kind = m.ids.w;
  let g = grGrad(si);
  let expo = si.color.a;
  (*s).alpha = 1.0;
  (*s).snowMask *= expo; (*s).wetMask *= expo;
  switch (kind) {
    case 1u, 10u: {
      let layer = i32(m.params.x + 0.5); let sc = m.params.y;
      var uv = si.uv * sc + si.instParams.x * vec2f(0.37, 0.0) * step(0.5, m.params2.w);
      var dx = g.dx * sc; var dy = g.dy * sc;
      var T = g.T; var B = g.B;
      let tri = (i32(m.shade.w + 0.5) & 1) != 0;
      if (tri) {
        let an = abs(si.normal); let P = si.worldPos;
        let fp = si.footprint * sc;
        if (an.y > an.x && an.y > an.z) { uv = P.xz * sc; T = vec3f(1, 0, 0); B = vec3f(0, 0, 1); }
        else if (an.x > an.z) { uv = P.zy * sc; T = vec3f(0, 0, 1); B = vec3f(0, 1, 0); }
        else { uv = P.xy * sc; T = vec3f(1, 0, 0); B = vec3f(0, 1, 0); }
        dx = vec2f(fp, 0); dy = vec2f(0, fp);
      }
      let A = textureSampleGrad(grA, grSmp, uv, layer, dx, dy);
      let Bt = textureSampleGrad(grB, grSmp, uv, layer, dx, dy);
      let h = A.a; let mask = Bt.a * m.params.z;
      var base = m.baseColor.rgb; var c2 = m.color2.rgb;
      let palI = i32(m.params2.w + 0.5);
      if (palI == 1) { base *= grU.pal[u32(si.instParams.y) & 7u].rgb; }
      else if (palI == 2) { base *= grU.pal[8u + (u32(si.instParams.z) & 7u)].rgb; }
      else if (palI == 3 && si.instParams.w > 0.5) { base = grU.pal[16u + (u32(si.instParams.w) & 7u)].rgb; }
      let P = si.worldPos;
      let vert = 1.0 - abs(si.normal.y);
      let mp = select(P.xz, vec2f(P.x + P.z, P.y), vert > 0.5);
      let mac = tnoise(mp * 0.021 + 0.13); let mac2 = tnoise(mp * 0.093 + 0.71);
      var col = mix(base, c2, saturate1(mask)) * (A.rgb * 2.0);
      let mv = m.params.w;
      col *= 1.0 + ((mac.r - 0.5) * 1.3 + (mac2.g - 0.5) * 0.7) * mv;
      col *= mix(vec3f(1), vec3f(1.08, 1.0, 0.9), saturate1((mac.g - 0.5) * 3.0 * mv + 0.0));
      var rough = m.pbr.x + (Bt.b - 0.5) * 2.0 * 0.6;
      var metal = m.pbr.y;
      let flags = i32(m.shade.w + 0.5);
      if ((flags & 2) != 0) { metal *= 1.0 - saturate1(mask); rough = mix(rough, 0.85, saturate1(mask)); } // rust
      if ((flags & 4) != 0) { rough = mix(rough, 0.8, saturate1(mask)); }
      // rain streaks
      let st = m.params2.x;
      if (st > 0.0 && vert > 0.3) {
        let sn = tnoise(vec2f((P.x + P.z) * 0.21, P.y * 0.012)).g;
        let sn2 = tnoise(vec2f((P.x - P.z) * 0.9, P.y * 0.05)).r;
        let k = smoothstep(0.48, 0.75, sn * 0.7 + sn2 * 0.3 + (mac.r - 0.5) * 0.3) * st * vert;
        col *= mix(vec3f(1), vec3f(0.55, 0.56, 0.52), k);
      }
      // lichen
      let li = m.params2.y;
      if (li > 0.0) {
        let ln = tnoise(mp * 0.37 + P.zy * 0.11);
        let l1 = smoothstep(0.62, 0.68, ln.r + (h - 0.5) * 0.3 + (mac2.r - 0.5) * 0.5) * li;
        let l2 = smoothstep(0.70, 0.74, ln.g + (mac.g - 0.5) * 0.6) * li * saturate1(si.normal.y + 0.6);
        col = mix(col, vec3f(0.26, 0.27, 0.22) * (0.7 + 0.6 * ln.a), l1 * 0.6);
        col = mix(col, vec3f(0.32, 0.17, 0.04) * (0.7 + 0.6 * ln.a), l2 * 0.55);
      }
      // rising damp: user.x carries height above ground + 100 on static grounded geometry
      if (si.user.x > 50.0) {
        let hg = si.user.x - 100.0;
        let damp = (1.0 - smoothstep(0.0, 0.5 + mac2.r * 1.4 + (0.5 - h) * 0.5, hg)) * m.params2.z;
        col *= mix(vec3f(1), vec3f(0.52, 0.55, 0.45), damp);
        rough -= damp * 0.15;
        (*s).ao *= mix(0.55, 1.0, smoothstep(-0.1, 0.9, hg));
        (*s).cavity = damp * 0.5;
      }
      // edge wear
      col *= 1.0 + si.extra.z * (h - 0.3) * 0.5;
      let nxy = (Bt.rg * 2.0 - 1.0) * m.pbr.z;
      var N = normalize(si.normal + T * nxy.x + B * nxy.y);
      if (kind == 10u) { // sun-faded, rain-stained canvas with stitched seams
        let fade = tnoise(si.uv * vec2f(0.05, 0.03) + 0.3).r;
        let run = tnoise(vec2f(si.uv.x * 0.35, si.uv.y * 0.025)).g;
        col = mix(col, vec3f(luminance(col)) * 1.15 + vec3f(0.012, 0.01, 0.008), 0.12 + 0.3 * smoothstep(0.35, 0.7, fade));
        col *= 0.72 + 0.4 * smoothstep(0.3, 0.7, run);
        col = mix(col, col * vec3f(0.7, 0.66, 0.6), smoothstep(0.5, 0.8, mac2.r) * 0.6);
        let seam = abs(fract(si.uv.x / 1.1) - 0.5) * 1.1;
        col *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.02 + si.footprint, 0.55 - seam)) * detailFade(si, 0.1);
      }
      if ((flags & 8) != 0) { col = grSeason(col, 0.5, mac.r, mac2.g); }
      (*s).albedo = col * si.color.rgb;
      (*s).roughness = clamp(rough, 0.05, 1.0);
      (*s).metallic = metal;
      (*s).normal = N;
      (*s).height = h;
      (*s).cavity = max((*s).cavity, saturate1((0.45 - h) * 2.5));
      (*s).ao *= mix(0.6, 1.0, smoothstep(0.0, 0.6, h));
      if (m.emissive.a > 0.0) { (*s).emissive = m.emissive.rgb * m.emissive.a * (0.4 + mask); }
    }
    case 2u: { grWindow(si, s, g); }
    case 3u: {
      let lod = grAtlasLod(si, m.params.x);
      let tx = textureSampleLevel(grAtlas, grSmpC, si.uv, lod);
      (*s).alpha = grCardAlpha(si.uv, m, si.user, lod);
      let r = fract(grParam(si.user) * 3.17 + hash13(floor(si.instOrigin)));
      let nz = tnoise3(si.worldPos * 0.05).r;
      var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(r * 0.7 + (nz - 0.5) * 1.5 + 0.15));
      col = grSeason(col, m.params.z, fract(r + nz), nz);
      (*s).albedo = col * grLin(tx.rgb) * 1.6 * si.color.rgb;
      // keep the authored volumetric normal on both faces
      var N = si.normal; if (!si.frontFacing && m.params.w < 0.5) { N = -N; }
      (*s).normal = normalize(N + (tnoise3(si.worldPos * 0.7).rgb - 0.5) * 0.6);
      (*s).specular = 0.3;
      if (m.emissive.a > 0.0) { (*s).emissive = m.emissive.rgb * m.emissive.a * tx.r * mix(0.15, 1.0, world.skyHorizon.w) * (0.7 + 0.3 * sin(world.time.x * 1.3 + r * 30.0)); }
    }
    case 4u: {
      let lod = grAtlasLod(si, m.params.x);
      let tx = textureSampleLevel(grAtlas, grSmpC, si.uv, lod);
      (*s).alpha = tx.a;
      var col = mix(m.baseColor.rgb, m.color2.rgb, tx.r);
      col = mix(col, m.params2.rgb, tx.g); col = mix(col, col * 0.15, tx.b);
      let cuv = si.uv * 14.0;
      let cl = textureSampleLevel(grA, grSmp, cuv, ${TEX.cloth}, max(lod - 3.0, 0.0));
      let fadeN = tnoise(si.uv * 3.0).r;
      col = mix(col, vec3f(luminance(col)) * 1.1 + 0.01, 0.12 + fadeN * 0.2);
      (*s).albedo = col * (cl.rgb * 2.0) * si.color.rgb;
      (*s).roughness = 0.9;
    }
    case 5u: {
      let lod = grAtlasLod(si, m.params.x);
      let tx = textureSampleLevel(grAtlas, grSmpC, si.uv, lod);
      let col = grLin(tx.rgb) * m.baseColor.rgb;
      (*s).albedo = col * si.color.rgb;
      (*s).emissive = col * m.emissive.a * world.skyHorizon.w;
      let gl = smoothstep(0.25, 0.5, luminance(col)) * m.params.y;
      (*s).metallic = gl * 0.6; (*s).roughness = mix(m.pbr.x, 0.35, gl);
    }
    case 6u: { // lamp glass / glow
      let nv = saturate1(dot(si.normal, si.V));
      var k = 1.0;
      if (m.params.x > 0.0) { let ph = dot(floor(si.worldPos * 0.7), vec3f(1.3, 2.1, 0.7)); let t = world.time.x; k = 1.0 - m.params.x * (0.5 + 0.3 * sin(t * 8.0 + ph) + 0.2 * sin(t * 13.7 + ph * 2.0)); }
      if (m.params.z > 0.0) { k *= 1.0 - m.params.z * (0.5 + 0.5 * sin(world.time.x * 1.2 + dot(si.worldPos, vec3f(0.8, 0.5, 0.6)))); }
      let night = mix(m.params.y, 1.0, world.skyHorizon.w);
      let core = mix(1.0, 0.35 + 1.3 * nv * nv, m.params.w);
      (*s).emissive = m.emissive.rgb * m.emissive.a * si.color.rgb * k * night * core * grU.misc.x;
      (*s).albedo = m.baseColor.rgb * si.color.rgb;
    }
    case 7u: { // quidditch turf. uv = pitch-local meters, user = half extents
      let q = si.uv; let he = max(si.user, vec2f(1));
      let sc = 0.33;
      let A = textureSampleGrad(grA, grSmp, q * sc, ${TEX.turf}, g.dx * sc, g.dy * sc);
      let A2 = textureSampleGrad(grA, grSmp, rot2(0.7) * q * 0.071, ${TEX.turf}, g.dx * 0.071, g.dy * 0.071);
      let Bt = textureSampleGrad(grB, grSmp, q * sc, ${TEX.turf}, g.dx * sc, g.dy * sc);
      let n1 = tnoise(q * 0.011); let n2 = tnoise(q * 0.07);
      let w = world.seasonW;
      var grass = vec3f(0.075, 0.125, 0.03) * w.x + vec3f(0.06, 0.105, 0.026) * w.y + vec3f(0.085, 0.10, 0.03) * w.z + vec3f(0.09, 0.085, 0.05) * w.w;
      // mowing pattern: broad stripes plus a faint cross cut
      let aa = si.footprint;
      let sw = 7.6;
      let sx = q.x / sw; let stripe = smoothstep(-0.15, 0.15, sin(sx * PI)) ;
      let sx2 = (q.x + q.y) / 11.0; let stripe2 = smoothstep(-0.2, 0.2, sin(sx2 * PI));
      let vdir = dot(normalize(si.V.xz + 1e-4), g.T.xz);
      grass *= 0.84 + 0.26 * mix(stripe, 1.0 - stripe, step(0.0, vdir)) + 0.08 * stripe2;
      grass *= 0.75 + 0.5 * n1.r;
      grass = mix(grass, grass * vec3f(1.25, 1.05, 0.7), smoothstep(0.5, 0.75, n1.g) * 0.6);
      var col = grass * mix(vec3f(1), A.rgb * 2.0, 0.8) * mix(vec3f(1), A2.rgb * 2.0, 0.5);
      // wear around centre and goals
      let er = length(q / he);
      let goalD = length(vec2f((abs(q.x) - (he.x - 8.0)) * 0.8, q.y * 0.6));
      let wear = saturate1((1.0 - smoothstep(2.0, 9.0, length(q))) * 0.6 + (1.0 - smoothstep(3.0, 12.0, goalD)) * 0.8) * smoothstep(0.3, 0.7, n2.r + 0.15);
      let soil = textureSampleGrad(grA, grSmp, q * 0.33, ${TEX.soil}, g.dx * 0.33, g.dy * 0.33).rgb * 2.0 * vec3f(0.11, 0.08, 0.05);
      col = mix(col, soil, wear * 0.7);
      // sand in the scoring areas
      let sandM = 1.0 - smoothstep(0.85, 1.0, length(vec2f((abs(q.x) - (he.x - 7.0)) / 6.0, q.y / 12.0)) + (n2.g - 0.5) * 0.2);
      col = mix(col, vec3f(0.17, 0.135, 0.09) * (A.rgb * 2.0 * 0.6 + 0.4), sandM * (0.25 + 0.4 * n2.r));
      // chalk lines
      let lw = max(0.12, aa * 0.7);
      let cov = 0.12 / lw;
      let ed = abs(er - 1.0) * min(he.x, he.y) * mix(1.0, he.x / he.y, abs(q.x) / (length(q) + 1e-3));
      var line = 1.0 - smoothstep(lw, lw + aa + 0.03, ed);
      line = max(line, 1.0 - smoothstep(lw, lw + aa + 0.03, abs(length(q) - 3.0)));
      line = max(line, (1.0 - smoothstep(lw, lw + aa + 0.03, abs(q.x))) * step(er, 1.0));
      let sa = abs(length(vec2f(abs(q.x) - (he.x - 4.0), q.y)) - 24.0);
      line = max(line, (1.0 - smoothstep(lw, lw + aa + 0.03, sa)) * step(er, 1.0));
      col = mix(col, vec3f(0.5, 0.5, 0.46), line * max(cov, 0.35) * (0.45 + 0.5 * n2.r) * (0.5 + 0.5 * A.a));
      // outside the boundary: rougher, trampled margin
      let outside = smoothstep(1.0, 1.08, er);
      col = mix(col, mix(grass * vec3f(0.95, 0.9, 0.8) * A.rgb * 2.0, soil, smoothstep(0.45, 0.7, n2.g + (n1.r - 0.5)) * 0.6), outside);
      (*s).albedo = col * si.color.rgb;
      (*s).roughness = 0.85; (*s).specular = 0.3;
      let nxy = Bt.rg * 2.0 - 1.0;
      (*s).normal = normalize(si.normal + (g.T * nxy.x + g.B * nxy.y) * 0.8);
      (*s).height = A.a;
      (*s).snowMask *= 1.0 - 0.25 * (1.0 - outside) * n1.r;
    }
    case 8u: { // solid leaf: uv.x across -1..1, uv.y along 0..1
      let x = abs(si.uv.x); let y = si.uv.y;
      let mid = 1.0 - smoothstep(0.0, 0.05, x);
      let vv = fract(y * m.params.x - x * 1.5);
      let vein = (1.0 - smoothstep(0.0, 0.12, abs(vv - 0.5))) * (1.0 - x * 0.6) * detailFade(si, 0.05);
      let nz = tnoise(si.uv * vec2f(0.5, 0.8) + si.worldPos.xz * 0.1).r;
      var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(y * m.params.y + (nz - 0.5) * 0.8 + x * x * m.params.z));
      col = col * (1.0 + vein * 0.35 + mid * 0.5);
      col = grSeason(col, m.params.w, nz, fract(nz * 7.0));
      (*s).albedo = col * si.color.rgb;
      (*s).normal = normalize(si.normal + g.T * sign(si.uv.x) * 0.25 + g.B * (vv - 0.5) * 0.3 * detailFade(si, 0.05));
      if (m.emissive.a > 0.0) {
        let pulse = 0.65 + 0.35 * sin(world.time.x * 1.1 + dot(si.worldPos, vec3f(0.9, 0.4, 0.7)) - y * 3.0);
        (*s).emissive = m.emissive.rgb * m.emissive.a * (vein * 0.8 + mid + smoothstep(0.6, 1.0, y) * 0.6 + 0.08) * pulse * mix(m.params2.x, 1.0, world.skyHorizon.w);
      }
    }
    case 9u: { // distant track bed: uv.x across (m), uv.y along
      let x = abs(si.uv.x); let aa = max(si.footprint, 0.01);
      let A = textureSampleGrad(grA, grSmp, si.uv * 0.5, ${TEX.ballast}, g.dx * 0.5, g.dy * 0.5);
      var col = m.baseColor.rgb * A.rgb * 2.0;
      let sl = step(x, 1.3) * mix(step(fract(si.uv.y / 0.7), 0.36), 0.36, saturate1(aa * 3.0));
      col = mix(col, vec3f(0.05, 0.04, 0.032), sl * m.params.x);
      let rw = max(0.04, aa * 0.6);
      let rail = (1.0 - smoothstep(rw, rw + aa, abs(x - 0.75))) * m.params.x;
      col = mix(col, vec3f(0.2, 0.17, 0.15), rail * max(0.04 / rw, 0.3));
      col *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.6, x));
      (*s).albedo = col * si.color.rgb; (*s).roughness = 0.9; (*s).height = A.a;
    }
    case 11u: {
      let nz = tnoise(si.uv * m.params.x + si.worldPos.xy * 0.05);
      (*s).albedo = mix(m.baseColor.rgb, m.color2.rgb, saturate1((nz.r - 0.5) * 2.0 + 0.5)) * si.color.rgb;
      (*s).roughness = clamp(m.pbr.x + (nz.g - 0.5) * 0.3, 0.05, 1.0);
      if (m.emissive.a > 0.0) { (*s).emissive *= (0.7 + 0.3 * sin(world.time.x * 1.3 + si.worldPos.x + si.worldPos.z)) * mix(m.params.y, 1.0, world.skyHorizon.w) * si.color.rgb; }
    }
    case 12u: { (*s).albedo = m.baseColor.rgb; (*s).roughness = 0.15; (*s).snowMask = 0.0; }
    default: { evalMaterial(si, s); }
  }
}`;

const ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  let m = materials[matId];
  let d = distance(worldPos, view.camPos.xyz);
  let fp = d * 2.0 * view.camFwd.w * view.viewport.w;
  let lod = clamp(log2(max(fp * m.params.x, 1e-4)), 0.0, 6.0);
  if (m.ids.w == 3u) { return grCardAlpha(uv, m, user, lod); }
  if (m.ids.w == 4u) { return textureSampleLevel(grAtlas, grSmpC, uv, lod).a; }
  return 1.0;
}`;

export const M = {}; // short name -> material id
export const grounded = new Set();

/** With `early`, textures keep baking while geometry is built; await `ready` before drawing. */
export async function setupShading(ctx, { early = false } = {}) {
  const texP = bakeTextures(ctx); texP.catch(() => {});
  const atlas = await buildAtlas(ctx);
  const tex = early ? { A: null, B: null } : await texP;
  const gpu = ctx.gpu;
  const U = new Float32Array(8 + 24 * 4);
  [...WALL_PAL, ...ROOF_PAL, ...PAINT_PAL].forEach((c, i) => U.set([...c, 1], 8 + i * 4));
  U[4] = 1; U[5] = 0; U[6] = 1;
  const ubuf = gpu.createBuffer({ label: 'grounds.u', data: U, usage: GPUBufferUsage.UNIFORM });
  const smpC = gpu.device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' });
  const shader = await ctx.renderer.createShader({
    name: 'grounds', code: COMMON + SURF_LIB, vertex: VERT, surface: SURF, alpha: ALPHA,
    bindings: [{ type: 'uniform', resource: ubuf }, { type: 'textureArray', resource: tex.A }, { type: 'textureArray', resource: tex.B },
      { type: 'texture', resource: atlas }, { type: 'sampler', resource: gpu.samplers.repeat }, { type: 'sampler', resource: smpC }],
  });
  if (shader.failed) throw new Error('grounds shader failed');
  const ready = early ? texP.then((t) => { shader.bindings[1] = t.A; shader.setBinding(2, t.B); }) : null;
  ready?.catch(() => {});

  const reg = (name, def) => (M[name] = ctx.materials.register('grounds_' + name, { shader, ...def }));
  // textured material
  const T = (name, layer, color, color2, o = {}) => {
    const L = TEX[layer], tile = TEX_INFO[L][0] * (o.scale || 1);
    const flags = (o.tri ? 1 : 0) | (o.rust ? 2 : 0) | (o.chip ? 4 : 0) | (o.seasonal ? 8 : 0);
    const id = reg(name, {
      userId: o.cloth ? K.CLOTH : K.TEX, color, color2: color2 || color, roughness: o.r ?? 0.85, metallic: o.metal || 0, bump: o.bump ?? 1, specular: o.spec ?? 0.5,
      params: [L, 1 / tile, o.mask ?? 1, o.macro ?? 0.5], params2: [o.streak ?? 0, o.lichen || 0, o.damp ?? 0.8, o.pal || 0], ior: flags,
      moss: o.moss || 0, snow: o.snow ?? 1, wet: o.wet ?? 1, translucency: o.trans || 0, sheen: o.sheen || 0, doubleSided: !!o.ds,
      ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}),
    });
    if (o.ground !== false) grounded.add(id);
    return id;
  };
  // --- masonry ---
  T('rubble', 'rubble', [0.17, 0.155, 0.135], [0.20, 0.185, 0.16], { streak: 0.6, lichen: 0.4, moss: 0.2, pal: 1 });
  T('rubble_warm', 'rubble', [0.21, 0.17, 0.125], [0.24, 0.21, 0.17], { streak: 0.6, lichen: 0.3, moss: 0.15, pal: 1 });
  T('rubble_dark', 'rubble', [0.10, 0.098, 0.095], [0.17, 0.16, 0.145], { streak: 0.5, lichen: 0.5, moss: 0.3, pal: 1 });
  T('rubble_old', 'rubble', [0.15, 0.145, 0.125], [0.13, 0.125, 0.105], { streak: 0.9, lichen: 0.9, moss: 0.55, scale: 1.3, bump: 1.3 });
  T('ashlar', 'ashlar', [0.22, 0.20, 0.17], [0.17, 0.16, 0.14], { streak: 0.7, lichen: 0.4, moss: 0.2 });
  T('ashlar_big', 'ashlar', [0.17, 0.155, 0.135], [0.14, 0.13, 0.115], { streak: 1.0, lichen: 0.5, moss: 0.3, scale: 1.8, bump: 1.5 });
  T('viaduct', 'rubble', [0.16, 0.15, 0.135], [0.15, 0.14, 0.125], { streak: 1.0, lichen: 0.6, moss: 0.35, scale: 2.2, bump: 1.4, macro: 0.8 });
  T('drystone', 'drystone', [0.17, 0.165, 0.15], [0.02, 0.02, 0.018], { lichen: 1.0, moss: 0.45, bump: 1.3, macro: 0.7 });
  T('brick', 'brick', [0.20, 0.085, 0.055], [0.24, 0.22, 0.19], { streak: 0.6, moss: 0.2, lichen: 0.2 });
  T('brick_old', 'brick', [0.15, 0.075, 0.055], [0.17, 0.16, 0.14], { streak: 0.8, moss: 0.35, lichen: 0.3 });
  T('trim', 'dressed', [0.24, 0.22, 0.19], [0.17, 0.16, 0.14], { streak: 0.5, lichen: 0.4, moss: 0.15, mask: 0.7 });
  T('trim_dark', 'dressed', [0.13, 0.125, 0.118], [0.09, 0.088, 0.085], { streak: 0.5, lichen: 0.6, moss: 0.25, mask: 0.7 });
  T('statue', 'dressed', [0.21, 0.2, 0.18], [0.14, 0.135, 0.12], { streak: 0.6, lichen: 0.5, moss: 0.3, mask: 0.6, tri: true, scale: 0.5, damp: 0, bump: 0.7 });
  T('fieldstone', 'dressed', [0.16, 0.155, 0.145], [0.10, 0.10, 0.095], { lichen: 1.0, moss: 0.4, tri: true, scale: 0.6, bump: 1.5, macro: 0.8 });
  T('harl', 'harl', [0.36, 0.335, 0.29], [0.17, 0.155, 0.135], { streak: 0.9, moss: 0.1, pal: 1, r: 0.92, damp: 1 });
  T('harl_ochre', 'harl', [0.33, 0.26, 0.17], [0.17, 0.15, 0.13], { streak: 0.9, moss: 0.1, pal: 1, r: 0.92, damp: 1 });
  T('harl_rose', 'harl', [0.33, 0.24, 0.21], [0.17, 0.15, 0.13], { streak: 0.9, moss: 0.1, pal: 1, r: 0.92, damp: 1 });
  T('harl_grey', 'harl', [0.26, 0.255, 0.24], [0.14, 0.135, 0.125], { streak: 0.9, moss: 0.15, pal: 1, r: 0.92, damp: 1 });
  T('daub', 'harl', [0.33, 0.30, 0.24], [0.2, 0.16, 0.11], { streak: 0.7, mask: 0.8, pal: 1, r: 0.92, scale: 0.7 });
  T('marble', 'marble', [0.62, 0.61, 0.58], [0.34, 0.35, 0.36], { r: 0.28, macro: 0.15, streak: 0.15, damp: 0.5, mask: 0.8 });
  T('flags', 'flags', [0.19, 0.18, 0.165], [0.07, 0.065, 0.05], { r: 0.75, moss: 0.25, lichen: 0.3, damp: 0 });
  T('cobble', 'cobble', [0.15, 0.14, 0.125], [0.08, 0.068, 0.05], { r: 0.8, moss: 0.2, damp: 0, macro: 0.9, bump: 0.8 });
  T('terracotta', 'dressed', [0.24, 0.115, 0.07], [0.16, 0.1, 0.07], { scale: 0.4, mask: 0.6, damp: 0.3, r: 0.8 });
  // --- roofs ---
  T('slate', 'slate', [0.075, 0.08, 0.09], [0.06, 0.065, 0.05], { r: 0.55, moss: 0.25, mask: 0.5, pal: 2, damp: 0, macro: 0.7, lichen: 0.3 });
  T('slate_green', 'slate', [0.085, 0.10, 0.09], [0.07, 0.075, 0.04], { r: 0.6, moss: 0.35, mask: 0.5, pal: 2, damp: 0, macro: 0.7, lichen: 0.3 });
  T('slate_purple', 'slate', [0.09, 0.078, 0.09], [0.07, 0.07, 0.05], { r: 0.55, moss: 0.2, mask: 0.5, pal: 2, damp: 0, macro: 0.7 });
  T('stoneflag', 'slate', [0.15, 0.14, 0.12], [0.08, 0.08, 0.05], { r: 0.8, moss: 0.5, mask: 0.6, scale: 1.7, bump: 1.5, damp: 0, lichen: 0.6 });
  T('shingle', 'shingle', [0.13, 0.105, 0.085], [0.07, 0.075, 0.04], { r: 0.85, moss: 0.45, mask: 0.6, pal: 2, damp: 0, macro: 0.7 });
  T('tiles', 'shingle', [0.17, 0.085, 0.055], [0.10, 0.08, 0.05], { r: 0.8, moss: 0.35, mask: 0.6, pal: 2, damp: 0, macro: 0.7, scale: 0.8 });
  T('thatch', 'thatch', [0.17, 0.135, 0.085], [0.085, 0.078, 0.055], { r: 0.95, moss: 0.5, mask: 0.8, damp: 0, macro: 0.8, spec: 0.3 });
  T('lead', 'metal', [0.20, 0.21, 0.22], [0.3, 0.3, 0.3], { r: 0.55, metal: 0.4, mask: 0.3, damp: 0 });
  T('verdigris', 'metal', [0.10, 0.20, 0.16], [0.16, 0.10, 0.06], { r: 0.6, metal: 0.2, mask: 0.5, damp: 0 });
  // --- wood ---
  T('planks', 'planks', [0.16, 0.115, 0.08], [0.07, 0.055, 0.04], { mask: 0.6, moss: 0.12, streak: 0.4 });
  T('planks_grey', 'planks', [0.17, 0.155, 0.135], [0.08, 0.075, 0.065], { mask: 0.6, moss: 0.2, streak: 0.5, r: 0.9 });
  T('planks_dark', 'planks', [0.075, 0.055, 0.04], [0.04, 0.03, 0.025], { mask: 0.6, moss: 0.1, streak: 0.3 });
  T('boards', 'weatherboard', [0.15, 0.115, 0.085], [0.07, 0.055, 0.04], { mask: 0.6, moss: 0.2, streak: 0.5 });
  T('boards_grey', 'weatherboard', [0.16, 0.15, 0.135], [0.07, 0.068, 0.06], { mask: 0.6, moss: 0.25, streak: 0.6, r: 0.9 });
  T('boards_tar', 'weatherboard', [0.05, 0.042, 0.036], [0.08, 0.065, 0.05], { mask: 0.5, moss: 0.15, r: 0.7 });
  T('timber', 'timber', [0.14, 0.10, 0.07], [0.06, 0.045, 0.035], { mask: 0.6, moss: 0.12, streak: 0.3 });
  T('timber_dark', 'timber', [0.065, 0.048, 0.036], [0.03, 0.025, 0.02], { mask: 0.6, moss: 0.08 });
  T('timber_grey', 'timber', [0.17, 0.155, 0.135], [0.08, 0.075, 0.07], { mask: 0.6, moss: 0.2, lichen: 0.3 });
  T('timber_fresh', 'timber', [0.36, 0.25, 0.15], [0.22, 0.14, 0.08], { mask: 0.5, damp: 0.3 });
  T('bark', 'bark', [0.13, 0.11, 0.09], [0.05, 0.042, 0.035], { mask: 0.6, moss: 0.45, r: 0.95, bump: 1.4, lichen: 0.5 });
  T('bark_willow', 'bark', [0.14, 0.125, 0.105], [0.045, 0.04, 0.035], { mask: 0.7, moss: 0.4, r: 0.95, bump: 1.6, lichen: 0.12, scale: 2.2, ground: false, macro: 0.7 });
  T('endgrain', 'dressed', [0.36, 0.26, 0.16], [0.2, 0.13, 0.08], { scale: 0.15, mask: 0.8, damp: 0.2 });
  // --- painted ---
  T('paint', 'paint', [0.12, 0.04, 0.03], [0.12, 0.09, 0.06], { r: 0.55, pal: 3, chip: true, damp: 0.4 });
  T('paint_cream', 'paint', [0.50, 0.45, 0.34], [0.14, 0.11, 0.08], { r: 0.6, chip: true, streak: 0.5, damp: 0.5 });
  T('paint_green', 'paint', [0.04, 0.062, 0.045], [0.10, 0.08, 0.06], { r: 0.5, chip: true, damp: 0.4 });
  T('paint_white', 'paint', [0.52, 0.52, 0.48], [0.16, 0.10, 0.06], { r: 0.5, chip: true, streak: 0.5, damp: 0.6, moss: 0.1 });
  T('paint_gh', 'paint', [0.30, 0.36, 0.31], [0.14, 0.08, 0.05], { r: 0.5, chip: true, streak: 0.4, damp: 0.6 });
  T('paint_red', 'paint', [0.22, 0.035, 0.025], [0.10, 0.07, 0.05], { r: 0.55, chip: true, damp: 0.4 });
  T('paint_blue', 'paint', [0.04, 0.07, 0.13], [0.10, 0.08, 0.06], { r: 0.55, chip: true, damp: 0.4 });
  T('scarlet', 'paint', [0.30, 0.02, 0.014], [0.05, 0.04, 0.035], { r: 0.32, mask: 0.2, macro: 0.3, ground: false, snow: 0.5, sheen: 0.2, bump: 0.15, spec: 0.6, scale: 2 });
  T('maroon', 'paint', [0.16, 0.02, 0.016], [0.05, 0.04, 0.035], { r: 0.36, mask: 0.15, macro: 0.3, ground: false, snow: 0.5, bump: 0.12, spec: 0.55, scale: 2.5 });
  T('loco_black', 'paint', [0.022, 0.022, 0.024], [0.07, 0.045, 0.03], { r: 0.42, mask: 0.4, macro: 0.4, ground: false, snow: 0.4, metal: 0.3 });
  T('loco_roof', 'paint', [0.06, 0.058, 0.056], [0.03, 0.03, 0.03], { r: 0.7, mask: 0.5, macro: 0.6, ground: false });
  T('lining', 'paint', [0.6, 0.42, 0.12], [0.4, 0.3, 0.1], { r: 0.35, metal: 0.6, mask: 0.2, ground: false, snow: 0.3 });
  // --- metal ---
  T('iron', 'metal', [0.07, 0.068, 0.066], [0.13, 0.06, 0.03], { r: 0.5, metal: 0.8, rust: true, mask: 0.8, damp: 0.2 });
  T('gold', 'metal', [0.85, 0.52, 0.14], [0.45, 0.28, 0.09], { r: 0.36, metal: 0.6, mask: 0.35, macro: 0.2, bump: 0.3, damp: 0, snow: 0.5 });
  T('brass', 'metal', [0.78, 0.56, 0.26], [0.3, 0.24, 0.12], { r: 0.32, metal: 1, mask: 0.5, macro: 0.2, bump: 0.3, damp: 0, ground: false });
  T('copper', 'metal', [0.8, 0.42, 0.28], [0.2, 0.3, 0.24], { r: 0.35, metal: 1, mask: 0.4, bump: 0.4, ground: false });
  T('steel', 'metal', [0.55, 0.55, 0.56], [0.25, 0.18, 0.13], { r: 0.3, metal: 1, mask: 0.3, bump: 0.2, ground: false, snow: 0.2 });
  T('rail', 'metal', [0.16, 0.10, 0.07], [0.12, 0.06, 0.035], { r: 0.6, metal: 0.6, rust: true, ground: false, snow: 0.5 });
  T('zinc', 'metal', [0.36, 0.37, 0.38], [0.2, 0.14, 0.1], { r: 0.45, metal: 0.9, rust: true, mask: 0.5, ground: false });
  // --- ground & organic ---
  T('soil', 'soil', [0.085, 0.062, 0.045], [0.16, 0.15, 0.13], { r: 0.95, damp: 0, macro: 0.6, spec: 0.35 });
  T('earth', 'soil', [0.12, 0.095, 0.065], [0.18, 0.17, 0.15], { r: 0.95, damp: 0, macro: 0.7, spec: 0.35, scale: 1.5 });
  T('gravel', 'ballast', [0.19, 0.165, 0.13], [0.11, 0.09, 0.065], { r: 0.9, damp: 0, scale: 0.3, mask: 0.6, macro: 0.8 });
  T('ballast', 'ballast', [0.17, 0.155, 0.14], [0.08, 0.07, 0.06], { r: 0.9, damp: 0, mask: 0.6, macro: 0.6 });
  T('coal', 'ballast', [0.025, 0.025, 0.027], [0.01, 0.01, 0.01], { r: 0.4, scale: 1.6, ground: false, snow: 0.5 });
  T('turf', 'turf', [0.07, 0.10, 0.03], [0.12, 0.10, 0.05], { r: 0.9, damp: 0, mask: 0.5, seasonal: true, spec: 0.3, macro: 0.7 });
  T('straw', 'straw', [0.42, 0.32, 0.15], [0.22, 0.16, 0.08], { r: 0.9, mask: 0.7, damp: 0.3, spec: 0.3 });
  T('straw_old', 'straw', [0.25, 0.20, 0.12], [0.12, 0.10, 0.07], { r: 0.95, mask: 0.7, damp: 0.3, spec: 0.3 });
  T('pumpkin', 'skin', [0.50, 0.16, 0.025], [0.26, 0.20, 0.05], { r: 0.5, mask: 0.5, damp: 0.6, macro: 0.3, scale: 1.2 });
  T('gourd', 'skin', [0.45, 0.36, 0.16], [0.15, 0.2, 0.05], { r: 0.5, mask: 0.8, damp: 0.5 });
  T('veg', 'skin', [0.8, 0.8, 0.8], [0.6, 0.65, 0.5], { r: 0.5, mask: 0.5, scale: 0.4, ground: false, macro: 0.2 });
  T('flesh', 'skin', [0.8, 0.8, 0.8], [0.5, 0.4, 0.4], { r: 0.4, mask: 0.6, scale: 0.6, ground: false, macro: 0.3, trans: 0.3, snow: 0, wet: 0 });
  T('cactus', 'skin', [0.07, 0.13, 0.06], [0.3, 0.28, 0.2], { r: 0.55, mask: 0.6, scale: 0.5, ground: false, snow: 0, wet: 0 });
  T('rope', 'straw', [0.30, 0.24, 0.15], [0.18, 0.14, 0.09], { scale: 0.2, ground: false });
  T('sack', 'cloth', [0.30, 0.24, 0.16], [0.2, 0.16, 0.1], { scale: 0.4, mask: 0.6, r: 0.95, ground: false });
  // --- cloth ---
  const C = (n, a, b, o = {}) => T(n, 'cloth', a, b, { cloth: true, ds: true, r: 0.92, mask: 0.5, trans: 0.35, sheen: 0.4, spec: 0.3, snow: 0.6, ground: false, macro: 0.4, scale: 1.5, ...o });
  C('canvas', [0.48, 0.43, 0.34], [0.32, 0.28, 0.21]);
  C('canvas_dirty', [0.30, 0.27, 0.21], [0.18, 0.16, 0.12]);
  C('tarp', [0.10, 0.11, 0.08], [0.07, 0.07, 0.05], { trans: 0.1 });
  C('cloth', [0.7, 0.7, 0.7], [0.5, 0.5, 0.5], { scale: 0.6 });
  C('cloth_staff', [0.07, 0.035, 0.06], [0.05, 0.03, 0.045]); C('cloth2_staff', [0.42, 0.30, 0.12], [0.3, 0.22, 0.1]);
  HOUSES.forEach((h, i) => { C('cloth_' + h.id, h.a, h.a.map((v) => v * 0.7)); C('cloth2_' + h.id, h.b, h.b.map((v) => v * 0.75)); });

  // --- windows ---
  const Wn = (n, style, occ, day, ei, frame = [0.05, 0.04, 0.03], em = [1.0, 0.52, 0.2]) => reg(n, { userId: K.WINDOW, color: [0.02, 0.02, 0.02], color2: frame, roughness: 0.1, emissive: em, emissiveIntensity: ei, params: [style, occ, day, 0], snow: 0, wet: 0.3 });
  Wn('window', 0, 1.35, 0.03, 2.0, [0.16, 0.15, 0.13]);
  Wn('window_lead', 1, 1.35, 0.03, 2.0);
  Wn('window_lit', 1, 0, 0.06, 1.7);
  Wn('window_shop', 3, 0, 0.12, 1.6);
  Wn('window_train', 2, 0.15, 0.05, 1.4, [0.08, 0.05, 0.03], [1.0, 0.6, 0.28]);
  Wn('window_dark', 0, 0, 0, 0.0001, [0.08, 0.07, 0.06]);

  // --- cards ---
  const Cd = (n, a, b, o = {}) => reg(n, { userId: K.CARD, color: a, color2: b, roughness: 0.6, renderClass: 'cutout', doubleSided: true, alphaCutoff: o.cut ?? 0.4,
    params: [o.tpm ?? 400, o.dec || 0, o.season ?? 0.8, o.flip ? 1 : 0], translucency: o.trans ?? 0.5, snow: o.snow ?? 0.6, wet: o.wet ?? 0.6, specular: 0.3,
    ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}) });
  Cd('willow_leaf', [0.10, 0.15, 0.04], [0.19, 0.22, 0.06], { tpm: 250, dec: 1, season: 0.6, trans: 0.7 });
  Cd('willow_withy', [0.16, 0.11, 0.05], [0.22, 0.14, 0.06], { tpm: 200, season: 0, trans: 0.1, cut: 0.22 });
  Cd('ivy', [0.03, 0.065, 0.02], [0.06, 0.10, 0.03], { tpm: 350, season: 0.25, trans: 0.3 });
  Cd('creeper', [0.05, 0.10, 0.025], [0.09, 0.13, 0.03], { tpm: 350, season: 1, dec: 0.8 });
  Cd('hedge', [0.035, 0.07, 0.022], [0.07, 0.10, 0.03], { tpm: 300, season: 0.3, trans: 0.35 });
  Cd('yew', [0.02, 0.045, 0.02], [0.035, 0.06, 0.025], { tpm: 300, season: 0.05, trans: 0.2 });
  Cd('shrub', [0.06, 0.11, 0.03], [0.11, 0.14, 0.04], { tpm: 350, season: 0.9, dec: 0.7 });
  Cd('tuft', [0.08, 0.12, 0.035], [0.16, 0.16, 0.06], { tpm: 500, season: 0.45, trans: 0.5, dec: 0.9, snow: 1 });
  Cd('grass', [0.08, 0.12, 0.035], [0.16, 0.16, 0.06], { tpm: 500, season: 0.45, trans: 0.5 });
  Cd('flowers', [0.75, 0.7, 0.65], [0.7, 0.55, 0.6], { tpm: 600, season: 0, dec: 0.9 });
  Cd('fern', [0.05, 0.12, 0.03], [0.10, 0.16, 0.04], { tpm: 400, season: 0, snow: 0, wet: 0, flip: true, trans: 0.6 });
  Cd('fern_out', [0.06, 0.11, 0.03], [0.11, 0.14, 0.04], { tpm: 400, season: 1, dec: 0.6, flip: true });
  Cd('gh_card', [0.04, 0.11, 0.03], [0.10, 0.17, 0.04], { tpm: 350, season: 0, snow: 0, wet: 0, trans: 0.6 });
  Cd('gh_card2', [0.12, 0.05, 0.05], [0.10, 0.12, 0.04], { tpm: 350, season: 0, snow: 0, wet: 0, trans: 0.6 });
  Cd('gh_flowers', [0.8, 0.6, 0.3], [0.8, 0.35, 0.3], { tpm: 600, season: 0, snow: 0, wet: 0 });
  Cd('gh_glowcard', [0.3, 0.4, 0.3], [0.4, 0.4, 0.25], { tpm: 600, season: 0, snow: 0, wet: 0, emissive: [0.5, 0.9, 0.6], ei: 0.5 });
  Cd('twigs', [0.12, 0.10, 0.08], [0.16, 0.13, 0.10], { tpm: 300, season: 0, trans: 0 });
  Cd('crop', [0.07, 0.14, 0.04], [0.12, 0.18, 0.06], { tpm: 600, season: 0.2, flip: true });

  HOUSES.forEach((h, i) => reg('banner_' + h.id, { userId: K.BANNER, color: h.a, color2: h.b, params: [160, 0, 0, 0], params2: [...h.c, 0], roughness: 0.9, renderClass: 'cutout', doubleSided: true, alphaCutoff: 0.5, translucency: 0.25, sheen: 0.4, specular: 0.3, snow: 0 }));
  reg('sign', { userId: K.SIGN, color: [0.8, 0.8, 0.8], params: [220, 0.5, 0, 0], roughness: 0.6, emissive: [1, 1, 1], emissiveIntensity: 0.03, snow: 0.3 });

  // --- glow ---
  const Gl = (n, em, ei, o = {}) => reg(n, { userId: K.GLOW, color: o.color || [0.3, 0.25, 0.18], roughness: 0.2, emissive: em, emissiveIntensity: ei, params: [o.flicker ?? 0.15, o.day ?? 0, o.pulse || 0, o.core ?? 0.6], groupEmissive: o.group ?? true, snow: 0, wet: 0 });
  Gl('lamp', [1.0, 0.52, 0.2], 4.5);
  Gl('lamp_soft', [1.0, 0.55, 0.22], 3);
  Gl('headlamp', [1.0, 0.78, 0.5], 30, { flicker: 0.03, day: 0.08, core: 0.3 });
  Gl('taillamp', [1.0, 0.08, 0.03], 8, { flicker: 0.05, day: 0.15 });
  Gl('fire', [1.0, 0.38, 0.08], 9, { flicker: 0.4, day: 0.6, group: false, color: [0.1, 0.03, 0.01] });
  Gl('firebox', [1.0, 0.35, 0.06], 6, { flicker: 0.3, day: 0.5, group: false });
  Gl('glow_amber', [1.0, 0.55, 0.18], 0.55, { flicker: 0, pulse: 0.5, day: 0.12, group: false, color: [0.36, 0.2, 0.06], core: 1 });
  Gl('glow_green', [0.5, 0.85, 0.45], 0.45, { flicker: 0, pulse: 0.5, day: 0.1, group: false, color: [0.16, 0.24, 0.12], core: 1 });
  Gl('glow_moon', [0.6, 0.72, 1.0], 0.45, { flicker: 0, pulse: 0.4, day: 0.06, group: false, color: [0.3, 0.32, 0.36], core: 1 });
  Gl('jack', [1.0, 0.45, 0.1], 5, { flicker: 0.35, day: 0.05, core: 0.2 });

  reg('pitch', { userId: K.PITCH, color: [0.07, 0.1, 0.03], roughness: 0.85 });
  reg('track_far', { userId: K.TRACK, color: [0.2, 0.18, 0.155], roughness: 0.9, params: [1, 0, 0, 0] });
  reg('track_bed', { userId: K.TRACK, color: [0.2, 0.18, 0.155], roughness: 0.9, params: [0, 0, 0, 0] });

  const Lf = (n, a, b, o = {}) => reg(n, { userId: K.LEAF, color: a, color2: b, roughness: o.r ?? 0.45, doubleSided: true, translucency: o.trans ?? 0.5, params: [o.veins ?? 9, o.grad ?? 0.6, o.edge ?? 0.3, o.season || 0], params2: [o.day ?? 0.1, 0, 0, 0], snow: o.out ? 0.7 : 0, wet: o.out ? 0.8 : 0, specular: 0.4, ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}) });
  Lf('leaf', [0.035, 0.10, 0.025], [0.10, 0.17, 0.04]);
  Lf('leaf_dark', [0.02, 0.06, 0.025], [0.05, 0.11, 0.04], { r: 0.35 });
  Lf('leaf_red', [0.16, 0.03, 0.03], [0.30, 0.10, 0.04]);
  Lf('leaf_pale', [0.12, 0.18, 0.08], [0.25, 0.28, 0.12]);
  Lf('leaf_var', [0.05, 0.12, 0.04], [0.40, 0.36, 0.18], { grad: 0.1, edge: 1.0 });
  Lf('leaf_glow', [0.04, 0.10, 0.07], [0.10, 0.2, 0.12], { emissive: [0.4, 0.9, 0.6], ei: 0.7 });
  Lf('petal', [0.45, 0.14, 0.05], [0.65, 0.42, 0.14], { veins: 14, trans: 0.8, grad: 1 });
  Lf('petal_cream', [0.6, 0.5, 0.35], [0.7, 0.65, 0.55], { veins: 14, trans: 0.8, grad: 1 });
  Lf('petal_rose', [0.40, 0.06, 0.10], [0.65, 0.3, 0.3], { veins: 14, trans: 0.8, grad: 1 });
  Lf('petal_glow', [0.5, 0.5, 0.55], [0.7, 0.7, 0.7], { veins: 10, trans: 0.8, emissive: [0.65, 0.75, 1.0], ei: 0.8 });
  Lf('cabbage', [0.06, 0.11, 0.06], [0.12, 0.17, 0.09], { out: true, veins: 7, season: 0.15 });
  Lf('leaf_out', [0.05, 0.11, 0.03], [0.12, 0.16, 0.04], { out: true, season: 0.5 });
  Lf('leaf_pumpkin', [0.06, 0.11, 0.03], [0.16, 0.16, 0.05], { out: true, season: 0.45, veins: 6 });

  const F = (n, a, b, o = {}) => reg(n, { userId: K.FLAT, color: a, color2: b || a.map((v) => v * 0.7), roughness: o.r ?? 0.7, metallic: o.metal || 0, params: [o.f ?? 1.5, o.day ?? 0.1, 0, 0], snow: o.snow ?? 1, wet: o.wet ?? 1, doubleSided: !!o.ds, translucency: o.trans || 0, ...(o.emissive ? { emissive: o.emissive, emissiveIntensity: o.ei ?? 1 } : {}) });
  F('vc', [1, 1, 1], [0.8, 0.8, 0.8]);
  F('vc_gloss', [1, 1, 1], [0.85, 0.85, 0.85], { r: 0.3 });
  F('vc_in', [1, 1, 1], [0.8, 0.8, 0.8], { snow: 0, wet: 0, r: 0.5 });
  F('dark', [0.012, 0.011, 0.01], null, { r: 0.9, snow: 0, wet: 0 });
  F('soot', [0.03, 0.028, 0.026], null, { r: 0.9 });
  F('water_dark', [0.01, 0.015, 0.012], null, { r: 0.05, snow: 0.3 });
  F('bone', [0.55, 0.5, 0.4], [0.35, 0.3, 0.22], { r: 0.5 });
  F('leather', [0.12, 0.06, 0.03], null, { r: 0.5 });
  F('hedge_core', [0.02, 0.04, 0.015], [0.04, 0.06, 0.02], { r: 0.9, f: 0.8 });
  reg('ice', { userId: K.ICE, color: [0.6, 0.7, 0.78], roughness: 0.15, snow: 0, wet: 0, translucency: 0.5 });

  return {
    shader, U, ready,
    flush() { gpu.write(ubuf, U, 0, 32); },
  };
}
