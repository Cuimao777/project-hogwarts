// Flames, hearth fire, embers, heat shimmer, light shafts, glass.
import { COMMON_WGSL } from './shader.js';
import { Kit } from './kit.js';

// Sprite kinds (instParams.x): 0 candle flame, 1 torch flame, 2 hearth fire, 3 embers, 4 glow halo, 5 smoke, 6 shimmer
const FX_COMMON = COMMON_WGSL + /* wgsl */`
fn fxLevel(group: u32, p: vec4f) -> f32 {
  // p.y = seed, p.z = intensity, p.w = flags: 0 follows room level, 1 always on, 2 follows hall candles
  let f = p.w;
  var k = p.z;
  if (f < 0.5) { k *= hR(hRoom(group), 2u).w; }
  else if (f > 1.5 && f < 2.5) { k *= hG(5u).w; }
  else if (f > 2.5) { k *= max(hR(hRoom(group), 2u).w, 0.45); }
  return k;
}
fn fireRamp(t: f32) -> vec3f {
  let x = saturate1(t);
  var c = mix(vec3f(0.35, 0.03, 0.0), vec3f(1.0, 0.28, 0.03), smoothstep(0.0, 0.35, x));
  c = mix(c, vec3f(1.0, 0.62, 0.18), smoothstep(0.3, 0.7, x));
  c = mix(c, vec3f(1.0, 0.85, 0.55), smoothstep(0.75, 1.0, x));
  return c * (x * x * 1.2 + x * 0.15);
}
// candle drift shared by wax and flame. Returns offset; w-less.
fn candleDrift(o: vec3f, seed: f32, amp: f32) -> vec3f {
  let t = world.time.x;
  let ph = seed * 6.2831;
  let sp = 0.35 + fract(seed * 7.13) * 0.4;
  var d = vec3f(sin(t * sp * 0.7 + ph) * 0.10, sin(t * sp + ph * 1.7) * 0.16 + sin(t * sp * 2.3 + ph) * 0.03, cos(t * sp * 0.6 + ph * 2.3) * 0.10);
  // slow travelling air current
  let cur = sin(t * 0.23 + o.z * 0.08 + o.x * 0.05) * 0.5 + sin(t * 0.41 + o.z * 0.21) * 0.25;
  d += vec3f(cur * 0.18, cur * 0.06, sin(t * 0.31 + o.x * 0.2) * 0.12) * (0.6 + world.wind.z);
  d *= amp;
  let g = hGust(o); let gl = length(g);
  if (gl > 0.001 && amp > 0.0) { d += g / gl * min(gl * 0.12, 1.6) + vec3f(sin(t * 11.0 + ph), cos(t * 13.0 + ph), sin(t * 9.0 + ph * 3.0)) * min(gl * 0.01, 0.08); }
  return d;
}
`;

// Flame sprites. Mesh: unit quad x -0.5..0.5, y 0..1 (several layers distinguished by user.x).
// Instance scale: x = width, y = height.
const FLAME_V = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let M = (*v).model; let o = (*v).origin; let ip = (*v).instParams;
  let sx = length(M[0].xyz); let sy = length(M[1].xyz); let sz = length(M[2].xyz);
  let kind = i32(ip.x + 0.5); let seed = ip.y; let layer = (*v).user.x;
  let lp = (*v).localPos;
  var c = o;
  let toC = view.camPos.xyz - c; let dist = length(toC);
  var right = normalize(cross(vec3f(0, 1, 0), toC) + vec3f(1e-5, 0, 0));
  var up = vec3f(0, 1, 0);
  var w = sx; var h = sy;
  var q = vec2f(lp.x, lp.y);
  var pos: vec3f;
  let t = world.time.x;
  var fade = 1.0;
  if (kind == 0) {
    // keep distant flames at least ~1.5px wide, compensating energy
    let px = dist * view.camFwd.w * 2.0 * view.viewport.w;
    let minW = px * 2.2;
    let grow = max(1.0, minW / w);
    fade = 1.0 / (grow * grow) ;
    fade = max(fade, 0.0) ;
    w *= grow; h *= mix(1.0, grow, 0.8);
    let g = hGust(c);
    let lean = vec3f(sin(t * 5.0 + seed * 40.0) * 0.06 + sin(t * 11.0 + seed * 17.0) * 0.03, 0.0, cos(t * 6.3 + seed * 23.0) * 0.06) + g * 0.12;
    let ll = length(lean); let L = lean / max(ll, 1.0) * min(ll, 1.2);
    // quad is 3x wider than the flame to hold the halo
    let ext = 3.0;
    pos = c + right * q.x * w * ext + up * (q.y * 1.6 - 0.3) * h + L * h * q.y * q.y * 0.8;
    (*v).uv = vec2f(q.x * 2.0 * ext, q.y * 1.6 - 0.3);
    (*v).extra = vec4f(fade, grow, 0, 0);
  } else if (kind == 3) {
    // embers: each quad is one particle; user.y = index hash
    let hs = hash33(vec3f((*v).user.y * 91.7, seed * 13.1, 3.3));
    let life = 1.5 + hs.x * 2.5;
    let ph = fract(t / life + hs.y);
    let cyc = floor(t / life + hs.y);
    let h2 = hash33(vec3f((*v).user.y * 17.3, cyc, seed));
    let ax = M[0].xyz; let az = M[2].xyz;
    var p = c + ax * (h2.x - 0.5) + az * (h2.z - 0.5);
    p.y += ph * sy * (0.6 + h2.y * 0.8);
    p.x += sin(ph * 7.0 + hs.z * 20.0) * 0.12 * sy * ph + (hs.x - 0.5) * 0.3 * ph;
    p.z += cos(ph * 6.0 + hs.y * 20.0) * 0.12 * sy * ph;
    let px = dist * view.camFwd.w * 2.0 * view.viewport.w;
    let s = max(0.006 + hs.z * 0.008, px * 1.2) * (1.0 - ph * 0.6);
    pos = p + view.camRight.xyz * q.x * s * 2.0 + view.camUp.xyz * (q.y - 0.5) * s * 3.0;
    (*v).uv = vec2f(q.x * 2.0, q.y * 2.0 - 1.0);
    let on = step(h2.y, 0.75);
    (*v).extra = vec4f((1.0 - ph) * smoothstep(0.0, 0.08, ph) * on * (0.6 + 0.4 * sin(t * 20.0 + hs.x * 50.0)), ph, 0, 0);
  } else if (kind == 4) {
    pos = c + view.camRight.xyz * q.x * w + view.camUp.xyz * (q.y - 0.5) * h;
    pos += normalize(toC) * min(w * 0.25, dist * 0.5);
    (*v).uv = vec2f(q.x * 2.0, q.y * 2.0 - 1.0);
    (*v).extra = vec4f(1, 0, 0, 0);
  } else {
    // layered fire cards spread through the fire volume
    let n = 5.0;
    let hs = hash12(vec2f(layer, seed));
    let ax = normalize(M[0].xyz); let az = normalize(M[2].xyz);
    let u = (layer + 0.5) / n - 0.5;
    var off = ax * u * sx * 0.55 + az * (hs - 0.5) * sz * 0.6;
    var cw = sx * (0.62 + 0.2 * hs); var ch = sy * (1.0 - abs(u) * 0.9) * (0.8 + 0.35 * hs);
    if (kind == 1 || kind == 5 || kind == 6) { off = (toC / dist) * (layer - 2.0) * sx * 0.08; cw = sx; ch = sy * (0.85 + 0.3 * hs); }
    if (kind >= 5) { off = vec3f(0); ch = sy; if (layer > 0.5 && kind == 6) { ch = 0.0; } if (kind == 5) { off = (toC / dist) * (layer - 2.0) * sx * 0.15; } }
    let g = hGust(c);
    pos = c + off + right * q.x * cw + up * q.y * ch + g * 0.08 * ch * q.y * q.y;
    (*v).uv = vec2f(q.x * 2.0, q.y);
    (*v).extra = vec4f(1, hs, cw / max(ch, 0.01), 0);
  }
  (*v).worldPos = pos;
  (*v).worldNormal = normalize(toC);
}`;

const FLAME_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let ip = si.instParams; let kind = i32(ip.x + 0.5); let seed = ip.y;
  let lvl = fxLevel(si.group, ip);
  if (lvl <= 0.002) { discard; }
  let t = world.time.x; let uv = si.uv; let tint = si.color.rgb;
  let gain = hG(6u).w;
  var c = vec3f(0.0); var a = 0.0;
  if (kind == 0) {
    let fl = 0.9 + 0.1 * sin(t * 13.0 + seed * 50.0) * sin(t * 7.1 + seed * 31.0);
    let y = uv.y / (0.92 + 0.1 * sin(t * 9.0 + seed * 70.0));
    let x = uv.x + sin(y * 5.0 - t * 12.0 + seed * 20.0) * 0.08 * y;
    // teardrop profile
    let yy = clamp(y, 0.0, 1.0);
    let prof = 0.95 * pow(sin(PI * pow(yy, 0.62)), 0.9) * (1.0 - yy * 0.35);
    let d = abs(x) / max(prof, 1e-3);
    let inside = step(0.0, y) * step(y, 1.0);
    let body = (1.0 - smoothstep(0.35, 1.05, d)) * inside;
    let core = (1.0 - smoothstep(0.0, 0.75, d)) * smoothstep(0.08, 0.3, yy) * (1.0 - smoothstep(0.45, 0.85, yy)) * inside;
    let blue = (1.0 - smoothstep(0.3, 1.1, d)) * (1.0 - smoothstep(0.05, 0.28, yy)) * inside;
    var f = vec3f(1.0, 0.42, 0.10) * body * 5.0 + vec3f(1.0, 0.78, 0.45) * core * 14.0;
    f = f * (1.0 - blue * 0.8) + vec3f(0.15, 0.25, 1.0) * blue * 1.2;
    let r = length(vec2f(uv.x / 3.0, (uv.y - 0.4) / 0.75));
    let halo = exp(-r * r * 7.0) * (1.0 - smoothstep(0.6, 1.0, r));
    let far = saturate1((si.extra.y - 1.0) * 0.5);
    c = (f * mix(1.0, si.extra.x, 0.75) + vec3f(1.0, 0.5, 0.18) * halo * (0.35 + far * 1.2 * max(si.extra.x, 0.25))) * fl;
    c *= tint;
  } else if (kind == 3) {
    let r = length(uv); let k = exp(-r * r * 4.0) * (1.0 - smoothstep(0.7, 1.0, r));
    c = mix(vec3f(1.0, 0.55, 0.15), vec3f(1.0, 0.18, 0.03), si.extra.y) * k * si.extra.x * 14.0 * tint;
  } else if (kind == 4) {
    let r = length(uv); let k = exp(-r * r * 5.0) * (1.0 - smoothstep(0.5, 1.0, r));
    let fl = 0.93 + 0.07 * sin(t * 8.0 + seed * 30.0) * sin(t * 3.3 + seed * 10.0);
    c = tint * k * fl;
  } else if (kind == 5) {
    let hs = si.extra.y;
    let q = vec2f(uv.x * 0.25 + hs * 3.0 + seed, uv.y * 0.35 - t * 0.12);
    let n = tnoise(q).r * 0.6 + tnoise(q * 2.3 + 0.3).g * 0.4;
    let wd = 0.25 + uv.y * 0.7;
    let m = (1.0 - smoothstep(wd * 0.3, wd, abs(uv.x + (n - 0.5) * 0.8))) * smoothstep(0.0, 0.25, uv.y) * (1.0 - smoothstep(0.4, 1.0, uv.y));
    a = saturate1((n - 0.35) * 2.5) * m * 0.12 * lvl;
    return vec4f(tint * a, a);
  } else {
    // fire
    let hs = si.extra.y; let asp = si.extra.z;
    let sp = select(1.0, 1.4, kind == 1);
    let y = uv.y;
    let ax = 0.16 * clamp(asp, 0.5, 1.6);
    let q = vec2f(uv.x * ax + hs * 7.0 + seed * 3.0, y * 0.2 - t * 0.3 * sp);
    let w1 = tnoise(q * 0.8 + vec2f(0.0, t * 0.05)).rg - 0.5;
    let n1 = tnoise(q + w1 * 0.2 * (0.5 + y)).r;
    let n2 = tnoise(q * vec2f(2.3, 1.9) + vec2f(0.3, -t * 0.25) + w1 * 0.3).g;
    let n3 = tnoise(q * 5.1 + vec2f(0.7, -t * 0.5)).r;
    let n = (n1 * 0.55 + n2 * 0.32 + n3 * 0.13 - 0.5) * 3.2;
    let x = uv.x + w1.x * 1.4 * (0.2 + y);
    let width = mix(0.85, 0.25, pow(y, 1.1));
    let shape = 1.0 - smoothstep(width * 0.3, width, abs(x));
    let base = smoothstep(0.0, 0.1, y);
    var d = shape * (1.25 - y * 1.1) + n * (0.2 + y * 0.7) - 0.15;
    if (kind == 2) {
      // hearth fires: separate licking tongues so the heart keeps its structure
      let lick = tnoise(vec2f(q.x * 2.6 + 0.2, q.y * 0.7 - t * 0.12) + w1 * 0.15).r - 0.5;
      d = shape * (1.05 - y * 0.85) + n * (0.35 + y * 0.6) + lick * 1.6 - 0.2 - y * 0.15;
    }
    d = saturate1(d * 1.8) * base * (1.0 - smoothstep(0.75, 1.0, abs(uv.x))) * (1.0 - smoothstep(0.8, 1.0, y));
    var temp = saturate1(d * (0.9 - y * 0.55) + n * 0.08);
    if (kind == 2) { temp = saturate1(d * (0.8 - y * 0.5) + n * 0.14); }
    c = fireRamp(temp) * select(1.7, 2.0, kind == 1) * tint;
    a = d * 0.25;
  }
  // soft intersection with scene
  if (kind != 0) {
    let sd = linearDepth(sceneDepthAt(si.fragCoord)); let fd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
    c *= saturate1((sd - fd) / select(0.12, 0.6, kind == 4));
  }
  c *= lvl * gain;
  if (world.render.y > 0.5) { c *= fogEval(view.camPos.xyz, si.worldPos).a; }
  return vec4f(c, a * min(lvl, 1.0));
}`;

const SHIMMER_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let lvl = min(fxLevel(si.group, si.instParams), 1.0);
  let uv = si.uv; let t = world.time.x;
  let m = (1.0 - smoothstep(0.3, 1.0, abs(uv.x))) * smoothstep(0.0, 0.3, uv.y) * (1.0 - smoothstep(0.5, 1.0, uv.y)) * lvl;
  if (m < 0.01) { discard; }
  let q = vec2f(uv.x * 0.8, uv.y * 1.2 - t * 0.9);
  let n = tnoise(q).rg - 0.5 + (tnoise(q * 2.7).gr - 0.5) * 0.5;
  let suv = si.fragCoord * view.viewport.zw;
  let k = 0.004 * m / max(1.0, si.dist * 0.3);
  var o = suv + n * k;
  let fd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  if (linearDepth(sceneDepthAt(o * view.viewport.xy)) < fd || linearDepth(sceneDepthAt(si.fragCoord)) - fd > 6.0) { discard; }
  return vec4f(sceneColorAt(o) * m, m);
}`;

// Light shaft: open-ended prism along local -Y? Mesh built in world or local space; uv.x across 0..1 (around), uv.y along 0..1.
// color = tint, instParams: x mode (0 sun-driven, 1 constant, 2 room level), y intensity, z seed
const SHAFT = COMMON_WGSL + /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {}
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let ip = si.instParams; let t = world.time.x;
  var k = ip.y; var col = si.color.rgb;
  if (ip.x < 0.5) { k *= hG(12u).w; col *= hG(12u).rgb; }
  else if (ip.x > 1.5 && ip.x < 2.5) { k *= hR(hRoom(si.group), 2u).w; }
  else if (ip.x > 2.5) { k *= hG(13u).w; col *= hG(13u).rgb; }
  if (k < 0.001) { discard; }
  let facing = abs(dot(si.normal, si.V));
  let edge = smoothstep(0.0, 0.8, facing);
  let along = smoothstep(0.0, 0.12, si.uv.y) * (1.0 - smoothstep(0.35, 1.0, si.uv.y));
  let P = si.worldPos;
  let streak = tnoise(vec2f(si.uv.x * 1.5 + ip.z, t * 0.01 + ip.z)).r;
  let dust = tnoise3(P * 0.08 + vec3f(t * 0.01, t * 0.004, 0.0)).r;
  var a = edge * edge * along * (0.4 + streak * 1.2) * (0.5 + dust);
  let sd = linearDepth(sceneDepthAt(si.fragCoord)); let fd = dot(P - view.camPos.xyz, view.camFwd.xyz);
  a *= saturate1((sd - fd) / 1.0) * smoothstep(0.5, 4.0, si.dist);
  return vec4f(col * a * k * si.extra.x, 0.0);
}`;

// Glass / crystal: fresnel reflections of a fake interior env + faint tint.
const GLASS = COMMON_WGSL + /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let N = si.normal; let V = si.V; let nv = saturate1(abs(dot(N, V)));
  let room = hRoom(si.group);
  let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let R = reflect(-V, N);
  let m = si.mat;
  var env = mix(hR(room, 3u).rgb, hR(room, 2u).rgb, R.y * 0.5 + 0.5) * 2.0;
  let az = atan2(R.z, R.x);
  let strip = smoothstep(0.92, 0.98, sin(az * 3.0 + 1.0)) * smoothstep(-0.2, 0.3, R.y);
  let strip2 = smoothstep(0.97, 1.0, sin(az * 5.0 + 2.0)) * smoothstep(0.0, 0.4, R.y);
  var glow = hR(room, 4u).rgb;
  if (u32(hR(room, 0u).w + 0.5) == 1u) { glow = hG(5u).rgb * hG(5u).w * 2.0; env += hG(2u).rgb * 2.0; }
  env += glow * (strip * 1.5 + strip2) + hR(room, 5u).rgb * 2.0 * smoothstep(0.2, 0.8, R.y);
  // direct highlights
  var spec = vec3f(0.0);
  let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
  let cnt = min(clusterCount(ci), 24u);
  for (var i = 0u; i < cnt; i++) {
    let l = clusterLight(ci, i); let att = lightAttenuation(l, si.worldPos);
    if (att > 0.0) { let L = normalize(l.posRadius.xyz - si.worldPos); spec += l.color.rgb * att * pow(saturate1(dot(reflect(-L, N), V)), 300.0) * 2.0; }
  }
  let tint = m.baseColor.rgb * si.color.rgb;
  let op = m.baseColor.a;
  var c = env * fr * 1.5 + min(spec, vec3f(20.0)) + tint * (env * 0.5 + glow * 0.05) * op + m.emissive.rgb * m.emissive.a * si.color.rgb;
  var a = saturate1(op + fr * 0.6);
  if (m.params.x > 0.5) { // underwater murk: absorb toward deep green with depth behind
    let suv = si.fragCoord * view.viewport.zw;
    let sd = linearDepth(sceneDepthAt(si.fragCoord)); let fd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
    let thick = max(sd - fd, 0.0);
    let T = exp(-thick * m.params.y);
    let murk = hG(11u).rgb * m.params.z * (0.6 + 0.8 * saturate1(-V.y * 1.5 + 0.4));
    let ray = tnoise(vec2f((si.worldPos.x + V.x * 8.0) * 0.05 + world.time.x * 0.01, 0.3)).r;
    let inside = select(0.0, 1.0, view.camPos.z < si.worldPos.z);
    let k = (1.0 - T) * inside;
    c = c * 0.5 + murk * k * (0.7 + 0.6 * ray);
    a = saturate1(k + fr * 0.3);
  }
  return vec4f(c, a);
}`;

export const FLAME = { candle: 0, torch: 1, fire: 2, embers: 3, halo: 4, smoke: 5, shimmer: 6 };

export function compileFX(ctx, buf) {
  const { renderer } = ctx;
  const b = [{ type: 'storage', resource: buf }];
  return Promise.all([
    renderer.createShader({ name: 'halls_flame', code: FX_COMMON, vertex: FLAME_V, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: FLAME_S.substring(FLAME_S.indexOf('fn customShade')), bindings: b, blend: 'premult' }),
    renderer.createShader({ name: 'halls_shimmer', code: FX_COMMON, vertex: FLAME_V, surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: SHIMMER_S.substring(SHIMMER_S.indexOf('fn customShade')), bindings: b }),
    renderer.createShader({ name: 'halls_shaft', code: SHAFT.split('fn customVertex')[0], vertex: 'fn customVertex(v: ptr<function, VertexData>) {}', surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: 'fn customShade' + SHAFT.split('fn customShade')[1], bindings: b }),
    renderer.createShader({ name: 'halls_glass', code: GLASS.split('fn customSurface')[0], surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}', shade: 'fn customShade' + GLASS.split('fn customShade')[1], bindings: b }),
  ]);
}

export async function createFX(ctx, mats, compiled) {
  const { scene, materials } = ctx;
  const [flame, shimmer, shaft, glass] = await (compiled || compileFX(ctx, mats.buf));
  const G = (n, d) => { const id = materials.register('halls_' + n, { interior: true, shader: glass, renderClass: 'transparent', color: [0.5, 0.5, 0.5], opacity: 0.1, ...d }); mats.ids.set(n, id); return id; };
  G('glass', { opacity: 0.06 });
  G('crystal', { opacity: 0.15, color: [0.6, 0.7, 0.8] });
  G('bottle', { opacity: 0.45, color: [0.8, 0.8, 0.8] });
  G('lakeglass', { opacity: 0.05, params: [1, 0.045, 0.35, 0], doubleSided: true });
  const shaftId = materials.register('halls_shaft', { shader: shaft, renderClass: 'additive', doubleSided: true, interior: true, color: [1, 1, 1] });
  mats.ids.set('shaft', shaftId);
  const fm = materials.register('halls_fx', { shader: flame, renderClass: 'transparent', doubleSided: true, color: [1, 1, 1] });
  const sm = materials.register('halls_shimmerfx', { shader: shimmer, renderClass: 'transparent', doubleSided: true, color: [1, 1, 1] });

  const quad = (k, layer, id = 0, rows = 1) => {
    k.user(layer, id); const a = k.vcount;
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= 1; i++) k.vertex(i - 0.5, j / rows, 0, 0, 0, 1, i, j / rows);
    for (let j = 0; j < rows; j++) k.quadIdx(a + j * 2, a + j * 2 + 1, a + j * 2 + 3, a + j * 2 + 2);
  };
  const mk = (name, mat, fn) => { const k = new Kit(64); k.material(mat); fn(k); return scene.createMesh(k, { name }); };
  const meshes = {
    one: mk('halls.fx1', fm, (k) => quad(k, 0, 0, 2)),
    five: mk('halls.fx5', fm, (k) => { for (let i = 0; i < 5; i++) quad(k, i, 0, 2); }),
    embers: mk('halls.fxe', fm, (k) => { for (let i = 0; i < 40; i++) quad(k, 0, i / 40 + 0.01); }),
    shimmer: mk('halls.fxs', sm, (k) => quad(k, 0)),
  };
  return { meshes, flame, shaft, glass, common: FX_COMMON };
}
