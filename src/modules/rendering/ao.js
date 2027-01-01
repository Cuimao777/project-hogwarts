// Screen-space lighting computed from the depth/normal prepass:
// GTAO, sun contact shadows, local-light contact occlusion, SSR and one-bounce SSGI.
import { groups, all } from './common.js';

const COMMON = /* wgsl */`
struct SU { a: vec4f, b: vec4f, prevVP: mat4x4f, l0: vec4f, l1: vec4f, l2: vec4f, l3: vec4f, c: vec4f };
// c: indoor amount, indoor ao power, indoor contact strength, indoor radius scale
// a: w, h, frame, dirs   b: contact, reset, ssr steps, history valid
@group(1) @binding(0) var<uniform> U: SU;
@group(1) @binding(1) var depthT: texture_depth_2d;
@group(1) @binding(2) var normT: texture_2d<f32>;
fn fdim() -> vec2f { return vec2f(textureDimensions(depthT)); }
fn ldD(uv: vec2f) -> f32 { let d = fdim(); return textureLoad(depthT, vec2i(clamp(uv * d, vec2f(0.0), d - 1.0)), 0); }
fn ldN(uv: vec2f) -> vec4f { let d = fdim(); return textureLoad(normT, vec2i(clamp(uv * d, vec2f(0.0), d - 1.0)), 0); }
fn vpos(uv: vec2f, z: f32) -> vec3f { // view space, +z forward
  let n = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0);
  return vec3f(n.x * view.camFwd.w * view.camRight.w * z, n.y * view.camFwd.w * z, z);
}
fn toView(v: vec3f) -> vec3f { return vec3f(dot(v, view.camRight.xyz), dot(v, view.camUp.xyz), dot(v, view.camFwd.xyz)); }
fn projV(p: vec3f) -> vec2f { let n = p.xy / (p.z * vec2f(view.camFwd.w * view.camRight.w, view.camFwd.w)); return vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5); }
fn wpos(v: vec3f) -> vec3f { return view.camPos.xyz + view.camRight.xyz * v.x + view.camUp.xyz * v.y + view.camFwd.xyz * v.z; }
fn noise(px: vec2f) -> f32 { return fract(ign(px) + U.a.z * 0.618034); }
fn fastAcos(x: f32) -> f32 { let r = abs(x); var a = -0.156583 * r + 1.570796; a *= sqrt(max(1.0 - r, 0.0)); return select(PI - a, a, x >= 0.0); }
`;

const K_AO = COMMON + /* wgsl */`
@group(1) @binding(3) var outT: texture_storage_2d<rgba8unorm, write>;

fn march(P: vec3f, L: vec3f, len: f32, steps: i32, j: f32, thick: f32) -> f32 {
  for (var i = 0; i < steps; i++) {
    let t = (f32(i) + j) / f32(steps);
    let S = P + L * len * t * (0.4 + 0.6 * t);
    if (S.z < 0.05) { break; }
    let uv = projV(S);
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { break; }
    let d = ldD(uv);
    if (d <= 0.0) { continue; }
    let dz = S.z - linearDepth(d);
    if (dz > 0.002 * S.z + 0.004 && dz < thick) { return t; }
  }
  return -1.0;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= U.a.xy)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / U.a.xy;
  let d = ldD(uv); let nt = ldN(uv);
  if (d <= 0.0 || nt.w < 0.0) { textureStore(outT, id.xy, vec4f(1.0)); return; }
  let z = linearDepth(d);
  let P = vpos(uv, z);
  let N = normalize(toView(nt.xyz));
  let V = normalize(-P);
  let px = vec2f(id.xy);
  let j1 = noise(px); let j2 = fract(ign(px.yx + 17.0) + U.a.z * 0.7548777);

  // ---- GTAO ----
  let ind = U.c.x;
  let radius = mix(clamp(z * 0.09, 0.5, 9.0), clamp(z * 0.16, 0.9, 5.0) * U.c.w, ind);
  let rUV = min(radius / (z * view.camFwd.w) * 0.5, mix(0.12, 0.2, ind));
  let asp = view.camRight.w;
  let dirs = i32(U.a.w); let steps = select(5, 7, ind > 0.5);
  var vis = 0.0;
  let fall = radius * 1.6;
  for (var k = 0; k < dirs; k++) {
    let phi = (f32(k) + j1) / f32(dirs) * PI;
    let dir = vec2f(cos(phi), sin(phi));
    let omega = vec2f(dir.x / asp, -dir.y) * rUV;
    let dv = vec3f(dir, 0.0);
    let ortho = dv - dot(dv, V) * V;
    let axis = normalize(cross(ortho, V));
    let pn = N - axis * dot(N, axis);
    let pl = max(length(pn), 1e-4);
    let cosN = clamp(dot(pn, V) / pl, -1.0, 1.0);
    let n = sign(dot(ortho, pn)) * fastAcos(cosN);
    var hc = vec2f(-1.0);
    let lowc = vec2f(cos(n + PI * 0.5), cos(n - PI * 0.5));
    hc = lowc;
    for (var s = 0; s < steps; s++) {
      var t = (f32(s) + j2) / f32(steps); t = t * t + 0.02 + 1.5 / (rUV * U.a.y + 1.0) * 0.5;
      let o = omega * t;
      let u0 = uv + o; let u1 = uv - o;
      let d0 = vpos(u0, linearDepth(ldD(u0))) - P; let d1 = vpos(u1, linearDepth(ldD(u1))) - P;
      let l0 = length(d0); let l1 = length(d1);
      let w0 = saturate1((fall - l0) / (fall * 0.6)); let w1 = saturate1((fall - l1) / (fall * 0.6));
      hc.x = max(hc.x, mix(lowc.x, dot(d0 / max(l0, 1e-5), V), w0));
      hc.y = max(hc.y, mix(lowc.y, dot(d1 / max(l1, 1e-5), V), w1));
    }
    let h1 = n + clamp(fastAcos(hc.x) - n, -PI * 0.5, PI * 0.5);
    let h0 = n + clamp(-fastAcos(hc.y) - n, -PI * 0.5, PI * 0.5);
    let sn = sin(n);
    let a0 = (cosN + 2.0 * h0 * sn - cos(2.0 * h0 - n)) * 0.25;
    let a1 = (cosN + 2.0 * h1 * sn - cos(2.0 * h1 - n)) * 0.25;
    vis += pl * (a0 + a1);
  }
  var ao = saturate1(vis / f32(dirs));
  ao = mix(pow(ao, mix(1.4, U.c.y, ind)), 1.0, smoothstep(500.0, 1400.0, z));

  // ---- sun contact shadow ----
  var cs = 1.0;
  let Pb = P + N * (0.01 + z * 0.002);
  if (U.b.x > 0.5 && z < 120.0) {
    let L = toView(world.lightDir.xyz);
    if (dot(N, L) > 0.0) {
      let len = clamp(z * 0.04, 0.25, 2.5);
      let t = march(Pb, L, len, 10, j2, 0.15 + z * 0.02);
      if (t >= 0.0) { cs = mix(0.0, 1.0, t * t) ; cs = mix(cs, 1.0, smoothstep(60.0, 120.0, z)); }
    }
  }
  // ---- contact occlusion toward the dominant local lights ----
  var lo = 1.0;
  if (ind > 0.5 && U.b.x > 0.5) {
    if (z < 45.0 && world.counts.x > 0u) {
      // find the two lights that matter most at this pixel
      let W = wpos(P);
      let ci = clusterIndex(uv * view.viewport.xy, z);
      let cnt = min(clusterCount(ci), 48u);
      var e0 = 0.0; var e1 = 0.0; var i0 = 0u; var i1 = 0u; var tot = 0.0;
      let room = u32(rxP(RX_CAMROOM).x);
      for (var i = 0u; i < cnt; i++) {
        let li = clusterGrid[clusterBase(ci) + 1u + i];
        let l = lights[li];
        let att = lightFalloff(l, W);
        if (att <= 0.0) { continue; }
        let dv = l.posRadius.xyz - W; let dist = length(dv);
        let nl = dot(nt.xyz, dv / max(dist, 1e-3));
        if (nl <= 0.0) { continue; }
        let lr = u32(rxBuf[RX_LIGHT_BASE + li].x);
        var e = att * dot(l.color.rgb, vec3f(0.3, 0.55, 0.15)) * nl;
        if (lr != room && room != 0u) { e *= rxLeak(lr, room); }
        tot += e;
        if (l.color.w > 3.0 || dist < 0.4) { continue; }
        if (e > e0) { e1 = e0; i1 = i0; e0 = e; i0 = li; } else if (e > e1) { e1 = e; i1 = li; }
      }
      var occ = 0.0;
      for (var k = 0; k < 2; k++) {
        let e = select(e1, e0, k == 0);
        if (e <= tot * 0.08 || e <= 1e-4) { break; }
        let l = lights[select(i1, i0, k == 0)];
        let v = toView(l.posRadius.xyz - W); let dist = length(v);
        let L = v / dist;
        let len = min(dist * 0.7, clamp(z * 0.15, 0.6, 1.4));
        let t = march(Pb, L, len, 12, select(j2, j1, k == 0), 0.25 + len * 0.15);
        if (t >= 0.0) { occ += e * (1.0 - t * 0.85) * mix(1.0, 0.6, saturate1(l.color.w / 2.0)); }
      }
      if (tot > 0.0) { lo = 1.0 - U.c.z * saturate1(occ / tot * 1.25) * (1.0 - smoothstep(30.0, 45.0, z)); }
      ao *= mix(1.0, lo, 0.35);
    }
  } else if (U.b.x > 0.5 && U.l0.w > 0.0 && z < 40.0) {
    let W = wpos(P);
    var ls = array<vec4f, 4>(U.l0, U.l1, U.l2, U.l3);
    var occ = 0.0; var ws = 0.0;
    for (var k = 0; k < 4; k++) {
      let l = ls[k]; if (l.w <= 0.0) { break; }
      let v = toView(l.xyz - W); let dist = length(v);
      if (dist > l.w || dist < 0.3) { continue; }
      let L = v / dist; let w = (1.0 - dist / l.w) / (1.0 + dist * dist * 0.05);
      ws += w;
      if (dot(N, L) <= 0.0) { continue; }
      let t = march(Pb, L, min(dist * 0.8, 1.2), 8, j1, 0.35);
      if (t >= 0.0) { occ += w * (1.0 - t * 0.6); }
    }
    if (ws > 0.0) { lo = 1.0 - 0.75 * occ / ws * saturate1(ws * 4.0); }
  }
  textureStore(outT, id.xy, vec4f(ao, cs, lo, 1.0));
}`;

const K_BLUR = COMMON + /* wgsl */`
@group(1) @binding(3) var src: texture_2d<f32>;
@group(1) @binding(4) var hist: texture_2d<f32>;
@group(1) @binding(5) var outT: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= U.a.xy)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / U.a.xy;
  let d = ldD(uv);
  if (d <= 0.0) { textureStore(outT, id.xy, vec4f(1.0)); return; }
  let z = linearDepth(d); let N = ldN(uv).xyz;
  var acc = vec3f(0.0); var wsum = vec3f(0.0);
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let q = clamp(vec2i(id.xy) + vec2i(x, y), vec2i(0), vec2i(U.a.xy) - 1);
    let u2 = (vec2f(q) + 0.5) / U.a.xy;
    let z2 = linearDepth(ldD(u2));
    let w = exp(-abs(z2 - z) / (z * 0.02 + 0.01)) * pow(saturate1(dot(N, ldN(u2).xyz)), 4.0) + 1e-4;
    let r2 = f32(x * x + y * y);
    let ww = vec3f(exp(-r2 * 0.25), exp(-r2 * 1.2), exp(-r2 * 0.5)) * w;
    acc += textureLoad(src, q, 0).rgb * ww; wsum += ww;
  } }
  var c = acc / wsum;
  if (U.b.y < 0.5) {
    let pc = U.prevVP * vec4f(wpos(vpos(uv, z)), 1.0);
    let puv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
    if (pc.w > 0.0 && all(puv > vec2f(0.0)) && all(puv < vec2f(1.0))) {
      let h = textureSampleLevel(hist, linearClamp, puv, 0.0).rgb;
      let mv = length((puv - uv) * U.a.xy);
      let lim = mix(0.25, 0.08, saturate1(mv * 0.2));
      c = mix(clamp(h, c - lim, c + lim), c, mix(0.15, 0.5, saturate1(mv * 0.1)));
    }
  }
  textureStore(outT, id.xy, vec4f(c, 1.0));
}`;

// Previous-frame colour pyramid source + SSR + SSGI
const K_SSR = COMMON + /* wgsl */`
@group(1) @binding(3) var prevC: texture_2d<f32>;
@group(1) @binding(4) var hist: texture_2d<f32>;
@group(1) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
fn prevUV(v: vec3f) -> vec3f { let pc = U.prevVP * vec4f(wpos(v), 1.0); return vec3f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5, pc.w); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(vec2f(id.xy) >= U.a.xy)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / U.a.xy;
  let d = ldD(uv); let nt = ldN(uv);
  if (d <= 0.0 || nt.w < 0.0 || nt.w > 0.6 || U.b.w < 0.5) { textureStore(outT, id.xy, vec4f(0.0)); return; }
  let z = linearDepth(d); let P = vpos(uv, z);
  let N = normalize(toView(nt.xyz)); let V = normalize(P);
  let rough = nt.w;
  let px = vec2f(id.xy); let j = noise(px);
  var R = reflect(V, N);
  // glossy jitter
  let h = hash33(vec3f(px, U.a.z)) - 0.5;
  R = normalize(R + h * rough * rough * 1.2);
  if (dot(R, N) < 0.02) { R = reflect(V, N); }
  let steps = i32(U.b.z);
  let maxD = clamp(z * 4.0, 20.0, 400.0);
  var len = maxD;
  if (R.z < 0.0) { len = min(len, (P.z - 0.1) / -R.z); }
  let O = P + N * (0.02 + z * 0.003);
  var tPrev = 0.0; var hit = -1.0;
  for (var i = 0; i < steps; i++) {
    let f = (f32(i) + j) / f32(steps);
    let t = len * f * f + 0.05;
    let S = O + R * t; let su = projV(S);
    if (any(su < vec2f(0.0)) || any(su > vec2f(1.0))) { break; }
    let sd = ldD(su);
    if (sd > 0.0) {
      let sz = linearDepth(sd); let dz = S.z - sz;
      let thick = max((t - tPrev) * 1.5, 0.2) + sz * 0.02;
      if (dz > 0.0 && dz < thick) {
        var a = tPrev; var b = t;
        for (var k = 0; k < 5; k++) { let m = (a + b) * 0.5; let Q = O + R * m; if (Q.z > linearDepth(ldD(projV(Q)))) { b = m; } else { a = m; } }
        hit = b; break;
      }
    }
    tPrev = t;
  }
  var c = vec4f(0.0);
  if (hit > 0.0) {
    let S = O + R * hit; let su = projV(S);
    let hn = toView(ldN(su).xyz);
    let pu = prevUV(S);
    if (pu.z > 0.0 && all(pu.xy > vec2f(0.0)) && all(pu.xy < vec2f(1.0))) {
      let e = min(su, 1.0 - su);
      var conf = smoothstep(0.0, 0.08, min(e.x, e.y)) * (1.0 - smoothstep(0.35, 0.6, rough)) * (1.0 - smoothstep(0.7, 1.0, hit / maxD));
      conf *= smoothstep(-0.1, 0.2, -dot(hn, R) + 0.1) ;
      conf *= 1.0 - smoothstep(0.3, 0.8, dot(R, -V));
      let lod = clamp(rough * 10.0 * saturate1(hit / (z + 1.0) + 0.2), 0.0, 5.0);
      c = vec4f(min(textureSampleLevel(prevC, linearClamp, pu.xy, lod).rgb, vec3f(30.0)) * conf, conf);
    }
  }
  if (U.b.y < 0.5) {
    let pu = prevUV(P);
    if (pu.z > 0.0 && all(pu.xy > vec2f(0.0)) && all(pu.xy < vec2f(1.0))) {
      let hh = textureSampleLevel(hist, linearClamp, pu.xy, 0.0);
      let mv = saturate1(length((pu.xy - uv) * U.a.xy) * 0.15);
      c = mix(hh, c, mix(mix(0.5, 0.12, saturate1(rough * 4.0)), 0.8, mv));
    }
  }
  textureStore(outT, id.xy, c);
}`;

const K_SSGI = COMMON + /* wgsl */`
@group(1) @binding(3) var prevC: texture_2d<f32>;
@group(1) @binding(4) var hist: texture_2d<f32>;
@group(1) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
fn prevUV(v: vec3f) -> vec3f { let pc = U.prevVP * vec4f(wpos(v), 1.0); return vec3f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5, pc.w); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= dim)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / dim;
  let d = ldD(uv); let nt = ldN(uv);
  if (d <= 0.0 || nt.w < 0.0 || U.b.w < 0.5) { textureStore(outT, id.xy, vec4f(0.0)); return; }
  let z = linearDepth(d); let P = vpos(uv, z); let N = normalize(toView(nt.xyz));
  let radius = clamp(z * 0.35, 1.5, 30.0);
  let rUV = min(radius / (z * view.camFwd.w) * 0.5, 0.3);
  let j = noise(vec2f(id.xy)); let j2 = hash12(vec2f(id.xy) + U.a.z * 1.7);
  var acc = vec3f(0.0);
  let n = 8;
  for (var i = 0; i < n; i++) {
    let t = (f32(i) + j2) / f32(n);
    let a = f32(i) * 2.39996 + j * TAU;
    let su = uv + vec2f(cos(a) / view.camRight.w, sin(a)) * rUV * (0.08 + t * t);
    if (any(su < vec2f(0.0)) || any(su > vec2f(1.0))) { continue; }
    let sd = ldD(su); if (sd <= 0.0) { continue; }
    let S = vpos(su, linearDepth(sd));
    let v = S - P; let l2 = dot(v, v); let L = v * inverseSqrt(max(l2, 1e-6));
    let cr = dot(N, L); if (cr <= 0.05) { continue; }
    let sn = ldN(su); if (sn.w < 0.0) { continue; }
    let ce = saturate1(dot(toView(sn.xyz), -L) + 0.2);
    let fall = saturate1(1.0 - l2 / (radius * radius * 2.0));
    let pu = prevUV(S);
    let c = min(textureSampleLevel(prevC, linearClamp, pu.xy, 3.0).rgb, vec3f(6.0 / max(world.world.y, 0.3)));
    acc += c * cr * ce * fall;
  }
  var c = acc / f32(n) * 2.5;
  var age = 1.0;
  if (U.b.y < 0.5) {
    let pu = prevUV(P);
    if (pu.z > 0.0 && all(pu.xy > vec2f(0.0)) && all(pu.xy < vec2f(1.0))) {
      let h = textureSampleLevel(hist, linearClamp, pu.xy, 0.0);
      age = min(h.a + 1.0, 24.0);
      c = mix(h.rgb, c, 1.0 / age);
    }
  }
  textureStore(outT, id.xy, vec4f(c, age));
}`;

const K_DOWN = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(dst); if (any(id.xy >= dim)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / vec2f(dim);
  let t = 0.5 / vec2f(dim);
  var c = textureSampleLevel(src, smp, uv + t * vec2f(-0.5, -0.5), 0.0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(0.5, -0.5), 0.0).rgb
        + textureSampleLevel(src, smp, uv + t * vec2f(-0.5, 0.5), 0.0).rgb + textureSampleLevel(src, smp, uv + t * vec2f(0.5, 0.5), 0.0).rgb;
  c *= 0.25; if (any(c != c)) { c = vec3f(0.0); }
  textureStore(dst, id.xy, vec4f(min(c, vec3f(200.0)), 1.0));
}`;

export async function createScreenFX(kit, lib) {
  const { r, gpu } = kit; const o = { lib };
  const B = ['u', 'd', 't'];
  const [kAO, kBl, kSSR, kGI, kDn] = await Promise.all([
    kit.kernel('ss.gtao', K_AO, [...B, 'w:rgba8unorm'], o),
    kit.kernel('ss.blur', K_BLUR, [...B, 't', 't', 'w:rgba8unorm'], o),
    kit.kernel('ss.ssr', K_SSR, [...B, 't', 't', 'w:rgba16float'], o),
    kit.kernel('ss.ssgi', K_SSGI, [...B, 't', 't', 'w:rgba16float'], o),
    kit.kernel('ss.down', K_DOWN, ['t', 's', 'w:rgba16float'], { globals: false }),
  ]);
  if (!all(kAO, kBl, kSSR, kGI, kDn)) return null;
  const U = kit.ubo('ssU', 44);
  let S = null, frame = 0, reset = true, haveHist = false;
  const prev = new Float32Array(16);
  const api = {
    scale: 0.5, dirs: 3, contact: true, ssr: 1, ssgi: true, lights: [], indoor: [0, 2.0, 0.85, 1],
    reset() { reset = true; },
    ensure(view) {
      const w = Math.max(8, Math.round(view.width * api.scale)), h = Math.max(8, Math.round(view.height * api.scale));
      if (S && S.ver === view.version && S.w === w) return;
      if (S) { S.tex.forEach((t) => t.destroy()); view.aoView = null; }
      const hw = Math.max(8, view.width >> 1), hh = Math.max(8, view.height >> 1);
      const ao0 = kit.tex('ao0', w, h, 'rgba8unorm'), ao1 = kit.tex('ao1', w, h, 'rgba8unorm'), aoH = kit.tex('aoH', w, h, 'rgba8unorm');
      const mips = 6, col = kit.tex('ssHist', hw, hh, 'rgba16float', { mips });
      const ssr = kit.tex('ssr', hw, hh), ssrH = kit.tex('ssrH', hw, hh);
      const gw = Math.max(8, view.width >> 2), gh = Math.max(8, view.height >> 2);
      const gi = kit.tex('ssgi', gw, gh), giH = kit.tex('ssgiH', gw, gh);
      const mv = (i) => col.createView({ baseMipLevel: i, mipLevelCount: 1 });
      const down = [];
      for (let i = 0; i < mips; i++) down.push({ bg: kDn.bind(i ? mv(i - 1) : view.colorView, gpu.samplers.linear, mv(i)), w: Math.max(1, hw >> i), h: Math.max(1, hh >> i) });
      const b = [U.buf, view.depthView, view.normalView];
      S = { ver: view.version, w, h, hw, hh, gw, gh, ao0, ao1, aoH, col, ssr, ssrH, gi, giH, down, tex: [ao0, ao1, aoH, col, ssr, ssrH, gi, giH],
        gAO: kAO.bind(...b, ao0.view), gBl: kBl.bind(...b, ao0.view, aoH.view, ao1.view) };
      // SSR runs at half res with its own uniform size
      S.U2 = S.U2 || api._u2 || (api._u2 = kit.ubo('ssU2', 44));
      const b2 = [S.U2.buf, view.depthView, view.normalView];
      S.gSSR = kSSR.bind(...b2, col.view, ssrH.view, ssr.view); S.gGI = kGI.bind(...b2, col.view, giH.view, gi.view);
      r.setExtResource('rxViewB', ssr.view, view); r.setGlobalResource('gTex0', gi.view);
      reset = true; haveHist = false;
    },
    prepare(view) {
      api.ensure(view);
      const d = U.data; d.fill(0);
      d.set([S.w, S.h, frame % 256, api.dirs, api.contact ? 1 : 0, reset ? 1 : 0, api.ssr > 1 ? 48 : 32, haveHist ? 1 : 0]);
      d.set(prev, 8);
      api.lights.slice(0, 4).forEach((l, i) => d.set(l, 24 + i * 4));
      d.set(api.indoor, 40);
      U.upload();
      S.U2.data.set(d); S.U2.data[0] = S.hw; S.U2.data[1] = S.hh; S.U2.upload();
    },
    render(c) {
      if (!S || c.view !== r.mainView) return null;
      const g0 = r.extBindGroup(c.view, ['rxViewA', 'rxViewB', 'gTex0', 'rxViewVol']);
      const p = gpu.beginComputePass(c.encoder, 'rx.ao');
      kAO.run(p, S.gAO, groups(S.w), groups(S.h), 1, g0);
      kBl.run(p, S.gBl, groups(S.w), groups(S.h), 1, g0);
      p.end();
      c.encoder.copyTextureToTexture({ texture: S.ao1 }, { texture: S.aoH }, [S.w, S.h]);
      return S.ao1.view;
    },
    trace(enc, view) {
      if (!S) return;
      const g0 = r.extBindGroup(view, ['rxViewA', 'rxViewB', 'gTex0', 'rxViewVol']);
      if (api.ssr || api.ssgi) {
        const p = gpu.beginComputePass(enc, 'rx.ssr');
        if (api.ssr) kSSR.run(p, S.gSSR, groups(S.hw), groups(S.hh), 1, g0);
        if (api.ssgi) kGI.run(p, S.gGI, groups(S.gw), groups(S.gh), 1, g0);
        p.end();
        if (api.ssr) enc.copyTextureToTexture({ texture: S.ssr }, { texture: S.ssrH }, [S.hw, S.hh]);
        if (api.ssgi) enc.copyTextureToTexture({ texture: S.gi }, { texture: S.giH }, [S.gw, S.gh]);
      }
    },
    capture(enc, view) {
      if (!S) return;
      if (api.ssr || api.ssgi) {
        const p = gpu.beginComputePass(enc, 'rx.ssHist');
        for (const m of S.down) kDn.run(p, m.bg, groups(m.w), groups(m.h));
        p.end(); haveHist = true;
      }
      prev.set(view.viewProj); frame++; reset = false;
    },
    dropHistory() { haveHist = false; reset = true; },
  };
  return api;
}
