// GPU precipitation: rain streaks that become droplets when time is frozen, wind-driven snow,
// ground splashes and eave drips. Simulated in compute, lit per particle.
import { groups } from './common.js';

const COMMON = /* wgsl */`
struct PU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, f: vec4f, g: vec4f };
// a: rain, snow, drip, streakiness (0 frozen .. 1 full)   b: advected offset xyz (rain), time
// c: advected offset (snow), blizzard   d: counts rain, snow, splash, drip   e: wind velocity xyz, intensity   f: centre offset
struct Part { p: vec4f, v: vec4f, c: vec4f }; // p.w size ; v.w kind ; c.rgb, c.a alpha
`;

const K_SIM = COMMON + /* wgsl */`
@group(1) @binding(0) var<uniform> U: PU;
@group(1) @binding(1) var<storage, read_write> parts: array<Part>;
@group(1) @binding(2) var<storage, read> gnd: array<f32>; // fine terrain heights around the camera

fn h3(i: u32) -> vec3f { let a = uhash(i * 747796405u + 1u); let b = uhash(a); let c = uhash(b); return vec3f(f32(a & 0xffffffu), f32(b & 0xffffffu), f32(c & 0xffffffu)) / 16777216.0; }

// Terrain height for ground that is not drawn into the shelter map.
fn terrAt(xz: vec2f) -> f32 {
  let q = (xz - U.f.xy) * U.f.z;
  if (U.f.w < 0.5 || any(q < vec2f(0.0)) || any(q >= vec2f(63.0))) { return rxTerrain(xz).r; }
  let i = vec2u(q); let f = fract(q); let o = i.y * 64u + i.x;
  return mix(mix(gnd[o], gnd[o + 1u], f.x), mix(gnd[o + 64u], gnd[o + 65u], f.x), f.y);
}
fn topAt(xz: vec2f) -> f32 {
  let g = rxShelterTop(xz);
  if (g > -1e4) { return g; }
  return max(terrAt(xz), world.world.x);
}
fn sheltered(p: vec3f) -> bool {
  let top = rxShelterTop(p.xz);
  if (top > p.y + 0.05) { return true; }
  if (top < -1e4 && U.f.w > 0.5 && terrAt(p.xz) > p.y) { return true; }
  if (p.y < world.world.x) { return true; }
  let r = rxRoomAt(p, 0.2);
  return r != 0u && rxRoomOpen(r) < 0.5 && rxRoomEnclosed(r) > 0.5;
}
fn groundAt(xz: vec2f) -> f32 {
  return max(topAt(xz), world.world.x);
}
fn sunVis(p: vec3f) -> f32 {
  if (world.shadowParams.w < 0.5) { return 1.0; }
  let n = i32(world.shadowParams.y);
  for (var i = 0; i < n; i++) {
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xyz;
    if (all(abs(q.xy) < vec2f(0.98)) && q.z > 0.0 && q.z < 1.0) { return textureSampleCompareLevel(shadowMap, shadowSampler, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i, q.z - 0.0005); }
  }
  return 1.0;
}
var<private> caught: f32; // how much direct light this particle catches
fn lightAt(p: vec3f, snow: f32) -> vec3f {
  let V = normalize(p - view.camPos.xyz);
  var c = (rxP(RX_AMB_UP).rgb + rxP(RX_AMB_SIDE).rgb) * mix(0.6, 0.75, snow);
  var key = vec3f(0.0);
  let mu = dot(V, world.lightDir.xyz);
  let ph = mix(0.1 + rxHG(mu, 0.7) * 1.6, 0.22 + rxHG(mu, 0.5) * 0.6, snow);
  if (dot(world.lightColor.rgb, vec3f(1.0)) > 1e-4) { key += world.lightColor.rgb * ph * sunVis(p) * rxCloudShadow(p); }
  let F3 = rxP(RX_FLASH3);
  if (F3.w > 0.0) {
    let fd = normalize(rxP(RX_FLASH).xyz - p);
    key += rxP(RX_FLASH2).rgb * F3.w * mix(0.06 + rxHG(dot(V, fd), 0.6) * 0.5, 0.12, snow);
  }
  if (world.counts.x > 0u) {
    let s = rxScreenUV(p);
    if (s.z > 0.0) {
      let ci = clusterIndex(clamp(s.xy, vec2f(0.0), vec2f(0.999)) * view.viewport.xy, s.z);
      let cnt = min(clusterCount(ci), 16u);
      var acc = vec3f(0.0);
      for (var i = 0u; i < cnt; i++) {
        let l = clusterLight(ci, i); let att = lightAttenuation(l, p);
        if (att > 0.0) { let L = normalize(l.posRadius.xyz - p); acc += l.color.rgb * att * mix(0.3 + rxHG(dot(V, L), 0.6) * 2.5, 0.4, snow); }
      }
      key += min(acc, vec3f(8.0));
    }
  }
  caught = saturate1(rxLuma(key) / (rxLuma(c) + rxLuma(key) + 1e-4) * 1.3);
  return c + key;
}
// Gusting sheets of driven snow, shared by flakes and spindrift. 0 in the gaps, 1 in the thick of a gust.
// sc scales the pattern with the volume so that every depth shows both sheets and gaps.
fn gust(p: vec3f, sc: f32) -> f32 {
  let wd = normalize(U.e.xz + vec2f(1e-4, 0.0));
  let q = p - U.c.xyz * 0.8;
  let a = dot(q.xz, wd); let b = dot(q.xz, vec2f(-wd.y, wd.x));
  let n = textureSampleLevel(gTex3D1, linearRepeat, vec3f(a / 60.0, q.y / 26.0 + a / 160.0 + U.b.w * 0.01, b / 50.0) / sc + sc * 0.37, 1.0);
  let n2 = textureSampleLevel(gTex3D1, linearRepeat, vec3f(a / 22.0, q.y / 9.0, b / 18.0) / sc + n.a * 0.3, 1.0).r;
  return smoothstep(0.42, 0.66, n.r * 0.7 + n2 * 0.3 + (n.a - 0.5) * 0.25);
}
// wrap a particle into a camera-centred box
fn wrapBox(q: vec3f, ctr: vec3f, box: vec3f) -> vec3f { return ctr + (fract((q - ctr) / box + 0.5) - 0.5) * box; }

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  let nR = u32(U.d.x); let nS = u32(U.d.y); let nP = u32(U.d.z); let nD = u32(U.d.w);
  let nG = u32(U.g.x);
  if (i >= nR + nS + nP + nD + nG) { return; }
  var o: Part; o.p = vec4f(0.0); o.v = vec4f(0.0); o.c = vec4f(0.0);
  let cam = view.camPos.xyz; let t = U.b.w;
  let h = h3(i); let h2 = h3(i + 1000003u);
  let fwd = vec3f(view.camFwd.x, 0.0, view.camFwd.z);

  let h4 = h3(i + 2000029u);
  if (i < nR + nS) {
    let snow = i >= nR;
    let bliz = U.c.w;
    // nested volumes; a few particles ride in a very near shell
    var layer = select(select(select(3.0, 2.0, h2.x < 0.8), 1.0, h2.x < 0.5), 0.0, h2.x < 0.22);
    if (snow) { layer = select(select(select(3.0, 2.0, h2.x < 0.72), 1.0, h2.x < 0.36), 0.0, h2.x < 0.08); }
    var ext = select(select(select(90.0, 40.0, layer == 2.0), 16.0, layer == 1.0), 6.0, layer == 0.0);
    if (snow) { ext *= mix(0.8, 1.0, bliz); }
    let box = vec3f(ext, ext * 0.75, ext);
    let ctr = cam + fwd * ext * 0.3;
    let sp = 0.75 + 0.5 * h2.y;
    var q: vec3f; var vel: vec3f;
    if (!snow) {
      let fall = 9.0 * sp;
      let jit = vec3f(h4.x - 0.5, 0.0, h4.y - 0.5) * (0.8 + length(U.e.xz) * 0.25);
      vel = U.e.xyz * (0.7 + 0.6 * h4.z) + jit + vec3f(0.0, -fall, 0.0);
      q = h * 997.0 + vec3f(U.b.x, -fall * t, U.b.z);
      q += vec3f(U.b.x, 0.0, U.b.z) * (sp - 1.0) * 0.3;
    } else {
      let fall = (1.1 + bliz * 1.2) * sp;
      vel = U.e.xyz * 1.1 * (0.8 + 0.4 * h4.x) + vec3f(0.0, -fall, 0.0);
      q = h * 997.0 + vec3f(U.c.x, -fall * t + U.c.y, U.c.z);
      q += vec3f(U.c.x, 0.0, U.c.z) * (sp - 1.0) * 0.25;
      let ph = h2.z * 40.0;
      let fl = vec3f(sin(t * 1.3 + ph), sin(t * 0.9 + ph * 1.7) * 0.4, cos(t * 1.1 + ph * 2.3));
      let amp = 0.35 + bliz * 0.8;
      q += fl * amp;
      vel += vec3f(cos(t * 1.3 + ph) * 1.3, cos(t * 0.9 + ph * 1.7) * 0.36, -sin(t * 1.1 + ph * 2.3) * 1.1) * amp;
    }
    var p = wrapBox(q, ctr, box);
    var g = 1.0;
    if (snow && bliz > 0.01) {
      // coherent eddies: neighbouring flakes swirl together
      let e = textureSampleLevel(gTex3D1, linearRepeat, (p - U.c.xyz * 0.6) / (ext * 1.3) + vec3f(0.0, t * 0.03, 0.0), 1.0);
      let sw = (vec3f(e.r, e.a, e.g) - 0.5) * 2.0;
      let ang = e.a * 12.0 + t * 1.5;
      let curl = vec3f(cos(ang), sin(ang * 0.7) * 0.8, sin(ang));
      p += (sw + curl * 0.5) * ext * 0.07 * bliz;
      vel = mix(vel, vel * (0.6 + 0.8 * e.r) + (sw * 7.0 + curl * 5.0), bliz);
      g = gust(p, ext / 24.0);
    }
    // local gusts (ventus)
    let nw = min(world.counts.y, 16u);
    for (var k = 0u; k < nw; k++) {
      let s = world.windSrcPos[k]; let dd = world.windSrcDir[k]; let r = p - s.xyz; let dl = length(r);
      if (dl < s.w) { let f = (1.0 - dl / s.w) * dd.w; let dir = select(r / max(dl, 1e-3), dd.xyz, dot(dd.xyz, dd.xyz) > 1e-6); p += dir * f * 0.15; vel += dir * f; }
    }
    let rel = abs(p - ctr) / (box * 0.5);
    let edge = 1.0 - smoothstep(0.75, 1.0, max(rel.x, max(rel.y, rel.z)));
    let dist = distance(p, cam);
    if (edge > 0.0 && dot(p - cam, view.camFwd.xyz) > -0.5 && !sheltered(p)) {
      var a = edge * smoothstep(0.15, 0.6, dist);
      if (snow) {
        // wide spread of flake sizes: mostly fine grains, a few clumps
        let sz = 0.005 + 0.016 * h2.z * h2.z * h2.z + 0.003 * h4.y;
        var size = sz * (1.0 + layer * 0.6);
        if (bliz > 0.01) {
          // near flakes thin out in the gaps; far flakes fill in as a veil
          let depthK = saturate1(layer / 3.0);
          let gate = mix(0.06 + 1.1 * g * g, 0.25 + 0.8 * g, depthK);
          a *= mix(1.0, gate * (0.4 + 0.8 * h4.z), bliz);
          size *= mix(1.0, 0.8 + 0.4 * g, bliz);
        }
        o.p = vec4f(p, size);
        o.v = vec4f(vel, 1.0 + h.x * 0.9);
        if (a > 0.01) {
          // driven snow scatters a little more of the sky than the surfaces behind it
          let lift = rxP(RX_FOG5).rgb * (0.25 + 0.35 * g) * bliz;
          o.c = vec4f((lightAt(p, 1.0) + lift) * 1.3, min(a, 1.2) * 0.85);
        }
      } else {
        // drop size drives length, width and opacity together
        let drop = h2.z * h2.z;
        let size = (0.0011 + 0.0022 * drop) * (1.0 + layer * 0.6);
        // passing sheets of heavier rain
        let sheet = tnoise((p.xz - U.b.xz) * 0.012).r;
        a *= (0.25 + 0.75 * h4.z * h4.z + drop * 0.4) * mix(0.45, 1.3, smoothstep(0.35, 0.65, sheet));
        let L = lightAt(p, 0.0);
        o.p = vec4f(p, size);
        // kind in 0..0.9 carries the per-drop streak length; caught light boosts opacity
        o.v = vec4f(vel, 0.05 + 0.9 * saturate1(drop * 0.6 + h4.x * 0.5));
        o.c = vec4f(L, a * (0.9 + caught * 1.0));
      }
    }
  } else if (i < nR + nS + nP) {
    // splashes: each slot respawns at a new hashed place every cycle
    let rate = 2.5 + h.x * 2.0; let tt = t * rate + h.y * 10.0; let cyc = u32(floor(tt)); let ph = fract(tt);
    let r = h3(i * 31u + cyc * 7919u);
    let ext = 28.0; let ctr = cam + fwd * 9.0;
    let w = wrapBox(vec3f(r.x * 500.0, 0.0, r.z * 500.0), vec3f(ctr.x, 0.0, ctr.z), vec3f(ext, 1.0, ext));
    let g = groundAt(w.xz);
    let p = vec3f(w.x, g + 0.01, w.z);
    if (ph < 0.6 && r.y < U.a.x * 1.2 && abs(g - cam.y) < 25.0) {
      let rid = rxRoomAt(p + vec3f(0, 0.3, 0), 0.0);
      if (rid == 0u) {
        o.p = vec4f(p, 0.035 + 0.04 * h.z);
        o.v = vec4f(ph / 0.6, r.x, 0.0, 2.0);
        o.c = vec4f(lightAt(p + vec3f(0, 0.2, 0), 0.3), (1.0 - smoothstep(8.0, 14.0, distance(p.xz, ctr.xz))));
      }
    }
  } else if (i >= nR + nS + nP + nD) {
    // spindrift: soft plumes of blown snow. Half skim the ground and roofs, half ride the gusts in mid air.
    let air = h2.x > 0.45;
    let ext = select(select(80.0, 240.0, h2.y > 0.5), select(36.0, 110.0, h2.y > 0.4), air);
    let ctr = cam + fwd * ext * 0.35;
    let life = 3.0 + h.x * 3.0; let tt = t / life + h.y * 10.0; let ph = fract(tt);
    let r = h3(i * 13u + u32(floor(tt)) * 7907u);
    let drift = U.e.xyz * (ph - 0.5) * life * 0.9;
    var p: vec3f; var size: f32;
    if (air) {
      let box = vec3f(ext, ext * 0.5, ext);
      p = wrapBox(r * 900.0, ctr, box) + drift;
      size = ext * (0.07 + 0.06 * h.z);
    } else {
      let w = wrapBox(vec3f(r.x * 900.0, 0.0, r.z * 900.0), vec3f(ctr.x, 0.0, ctr.z), vec3f(ext, 1.0, ext)) + drift;
      let gy = groundAt(w.xz);
      size = ext * (0.025 + 0.03 * h.z);
      p = vec3f(w.x, gy + size * (0.3 + 0.8 * ph * r.y), w.z);
    }
    let rel = abs(p.xz - ctr.xz) / (ext * 0.5);
    let edge = 1.0 - smoothstep(0.7, 1.0, max(rel.x, rel.y));
    let g = gust(p, ext / 30.0);
    let env = sin(ph * PI);
    let dist = distance(p, cam);
    var a = edge * env * env * smoothstep(size * 0.8, size * 3.0, dist) * U.c.w;
    a *= select((0.4 + 1.0 * g) * 0.3, g * g * 0.2, air);
    if (a > 0.004 && dot(p - cam, view.camFwd.xyz) > 0.0 && !sheltered(p + vec3f(0, 0.5, 0))) {
      o.p = vec4f(p, size * (0.7 + 0.6 * ph));
      o.v = vec4f(U.e.xyz + vec3f(0.0, select(1.0, 0.0, air) + (h4.x - 0.5) * 3.0, 0.0), 4.0 + h4.y * 0.9);
      o.c = vec4f((lightAt(p, 1.0) + rxP(RX_FOG5).rgb * 0.5) * 1.15, a);
    }
  } else {
    // eave drips: search for a height discontinuity in the shelter map
    let ext = 30.0; let ctr = cam + fwd * 9.0;
    let period = 1.0 + h.x * 2.0; let tt = t / period + h.y * 10.0;
    let cyc = u32(floor(tt / 8.0)); // stay on one drip point for several drops
    let r = h3(i * 17u + cyc * 104729u);
    if (r.y < U.a.z) {
      let w = wrapBox(vec3f(r.x * 700.0, 0.0, r.z * 700.0), vec3f(ctr.x, 0.0, ctr.z), vec3f(ext, 1.0, ext));
      let ang = h.z * TAU; let dir = vec2f(cos(ang), sin(ang));
      var a = w.xz; var ha = topAt(a);
      var found = false; var hiP = a; var loP = a; var hi = 0.0; var lo = 0.0;
      for (var k = 1; k <= 8; k++) {
        let b = w.xz + dir * f32(k) * 0.9; let hb = topAt(b);
        if (abs(hb - ha) > 2.2 && ha > -1e4 && hb > -1e4) {
          if (ha > hb) { hiP = a; loP = b; hi = ha; lo = hb; } else { hiP = b; loP = a; hi = hb; lo = ha; }
          found = true; break;
        }
        a = b; ha = hb;
      }
      if (found) {
        for (var k = 0; k < 4; k++) { let m = (hiP + loP) * 0.5; let hm = topAt(m); if (hm > (hi + lo) * 0.5) { hiP = m; } else { loP = m; } }
        let od = normalize(loP - hiP + vec2f(1e-4, 0.0));
        let xz = loP + od * 0.2;
        let age = fract(tt) * period;
        let hang = 0.25;
        let ft = max(age - hang, 0.0);
        let y = hi - 0.05 - 4.9 * ft * ft;
        let g = max(lo, world.world.x);
        if (y > g) {
          let p = vec3f(xz.x, y, xz.y);
          o.p = vec4f(p, 0.007 * select(1.0, 0.4 + 0.6 * age / hang, age < hang));
          o.v = vec4f(0.0, -9.8 * ft - 0.01, 0.0, 3.0);
          o.c = vec4f(lightAt(p, 0.0) * 1.8, 1.0 - smoothstep(11.0, 15.0, distance(xz, ctr.xz)));
        } else {
          let tl = ft - sqrt(max(hi - g, 0.0) / 4.9);
          if (tl < 0.25) { let p = vec3f(xz.x, g + 0.01, xz.y); o.p = vec4f(p, 0.05); o.v = vec4f(tl / 0.25, h.x, 0.0, 2.0); o.c = vec4f(lightAt(p + vec3f(0, 0.2, 0), 0.3), 1.0); }
        }
      }
    }
  }
  parts[i] = o;
}`;

const DRAW = COMMON + /* wgsl */`
@group(1) @binding(0) var<uniform> U: PU;
@group(1) @binding(1) var<storage, read> parts: array<Part>;
struct VO { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) @interpolate(flat) k: vec4f };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var o: VO; let P = parts[ii];
  if (P.c.a <= 0.001) { o.clip = vec4f(2, 2, 2, 1); return o; }
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let c = cs[vi];
  let p = P.p.xyz; let tc = view.camPos.xyz - p; let dist = length(tc); let V = tc / dist;
  let pxw = dist * 2.0 * view.camFwd.w * view.viewport.w;
  let kind = P.v.w; let streak = U.a.w;
  var size = P.p.w; var a = P.c.a; var pos: vec3f; var elong = 0.0;
  if (kind >= 4.0) {
    let ax = normalize(P.v.xyz + vec3f(1e-3, 0, 0));
    var rt = cross(ax, V); let rl = length(rt);
    rt = select(view.camUp.xyz, rt / max(rl, 1e-5), rl > 1e-3);
    let along = normalize(cross(V, rt));
    pos = p + rt * c.x * size * 0.6 + along * c.y * size * 1.8;
    o.k = vec4f(3.0, fract(kind), dist, size);
  } else if (kind >= 2.0 && kind < 3.0) {
    // splash crown, upright billboard
    let rt = normalize(cross(vec3f(0, 1, 0), V) + vec3f(1e-5, 0, 0));
    let s = max(size, pxw * 1.5); a *= min(1.0, size / s * 1.5);
    pos = p + rt * c.x * s + vec3f(0, (c.y * 0.5 + 0.5) * s * 1.2, 0);
    o.k = vec4f(2.0, P.v.x, P.v.y, 0.0);
  } else {
    let snow = kind >= 1.0 && kind < 2.0;
    let drip = kind > 2.5;
    let rnd = fract(kind * 7.31 + P.p.w * 913.7);
    let sp = length(P.v.xyz); let ax = P.v.xyz / max(sp, 1e-4);
    // frozen droplets are drawn a little larger so they read up close
    if (!snow) { size *= mix(2.2, 1.0, streak); }
    // out-of-focus blur for particles close to the lens
    let coc = select(0.002, 0.008, snow) * max(1.0 - dist / select(2.0, 3.5, snow), 0.0) * select(1.0, streak, !snow);
    let w = max(size + coc, pxw * select(0.75, 0.9, snow));
    let cover = (size * size) / (w * w);
    var shutter: f32;
    if (snow) { shutter = (0.003 + 0.007 * U.c.w) * (0.3 + 1.4 * rnd); }
    else { shutter = select(mix(0.006, 0.017, kind), 0.02, drip); }
    var len = sp * shutter * streak;
    // cap on-screen length so near drops never slash across the frame
    len = min(len, pxw * select(mix(25.0, 70.0, kind), 30.0, snow) * view.viewport.y / 1080.0 + select(0.0, 1e3, drip));
    let half_ = w + len * 0.5;
    elong = len / (len + 2.0 * w);
    var rt = cross(ax, V); let rl = length(rt);
    rt = select(view.camRight.xyz, rt / max(rl, 1e-5), rl > 1e-3);
    let upv = normalize(cross(V, rt));
    let along = normalize(mix(upv, ax, saturate1(elong * 4.0)) + upv * 1e-3);
    let rest = select(1.35, 1.0, snow); // droplets are slightly ovoid
    pos = p + rt * c.x * w + along * c.y * max(half_, w * rest);
    if (snow) {
      let soft = saturate1(coc / max(w, 1e-5));
      a *= mix(clamp(mix(cover * 1.8, sqrt(cover), 0.5), 0.0, 1.0), clamp(cover * 6.0, 0.1, 0.4), soft) * mix(1.0, 0.7, elong) * mix(1.0, 0.8, U.c.w);
      a *= 1.0 - 0.5 * smoothstep(25.0, 70.0, dist);
      o.k = vec4f(1.0, elong, fract(kind) + P.p.w * 100.0, soft);
    } else {
      let depthFade = mix(1.0, 0.45, smoothstep(8.0, 50.0, dist));
      let sa = clamp(sqrt(cover) * 0.45, 0.05, 0.3) * depthFade * select(1.0, 3.0, drip);
      a *= mix(clamp(cover * 1.5, 0.0, 1.0) * 0.9 * (1.0 - 0.7 * smoothstep(6.0, 20.0, dist)), sa, streak);
      a = min(a, select(0.6, 1.0, drip || streak < 0.5));
      o.k = vec4f(0.0, elong, rnd, dist);
    }
  }
  o.clip = view.viewProj * vec4f(pos, 1.0);
  o.uv = c;
  let f = fogEval(view.camPos.xyz, p);
  o.col = vec4f(P.c.rgb * f.a + f.rgb, a);
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  var a = 0.0; var col = i.col.rgb;
  let r = length(i.uv);
  if (i.k.x < 0.5) {
    let e = i.k.y;
    // tapered streak, brighter toward the leading end, with faint beading along its length
    let x = i.uv.x; let y = i.uv.y;
    let bead = 0.75 + 0.25 * sin(y * (5.0 + i.k.z * 6.0) + i.k.z * 40.0);
    let st = exp(-x * x * 3.0) * (1.0 - y * y) * mix(0.45, 1.0, y * 0.5 + 0.5) * bead * 1.5;
    // droplet: refracting bead with bright rim and a caustic highlight
    let disc = 1.0 - smoothstep(0.75, 1.0, r);
    let z = sqrt(max(1.0 - r * r, 0.0));
    let rim = pow(1.0 - z, 3.0);
    // a drop images the world upside down: dark top, bright lower body, one sharp glint
    let body = smoothstep(0.6, -0.8, i.uv.y);
    let q1 = i.uv - vec2f(-0.3, 0.35); let hl = exp(-dot(q1, q1) * 60.0);
    let beadA = disc * (0.22 + 0.3 * body + rim * 0.35 + hl);
    let bc = col * (0.35 + 1.5 * body * body) * (1.0 - rim * 0.5) + (col * 5.0 + 0.03 / max(world.world.y, 0.3)) * hl * 1.5;
    let k = smoothstep(0.1, 0.6, e);
    a = mix(saturate1(beadA), st, k); col = mix(bc, col * 1.6, k);
  } else if (i.k.x < 1.5) {
    let ang = atan2(i.uv.y, i.uv.x) + i.k.z * 50.0;
    let soft = i.k.w;
    let arms = 0.9 + 0.1 * cos(ang * 6.0);
    let shape = mix(arms, 1.0, max(i.k.y, soft));
    let crisp = 1.0 - smoothstep(0.1 * shape, shape, r);
    let bokeh = exp(-r * r * 3.0) * (1.0 - smoothstep(0.7, 1.0, r));
    a = mix(crisp, bokeh, soft);
    col *= 0.85 + 0.3 * (1.0 - min(r, 1.0));
  } else if (i.k.x > 2.5) {
    let q = vec2f(i.uv.x * 0.35, i.uv.y * 0.18 - U.b.w * 0.05) + i.k.y * 9.0;
    let n = tnoise(q).r * 0.65 + tnoise(q * 2.7 + 0.3).g * 0.35;
    let m = saturate1(1.0 - r);
    a = m * m * smoothstep(0.3, 0.68, n + m * 0.2) * 1.8;
  } else {
    let ph = i.k.y; let q = vec2f(i.uv.x, i.uv.y * 0.5 + 0.5);
    // ring + a few ejected droplets
    let ring = exp(-pow(abs(length(vec2f(q.x, (q.y - 0.1) * 4.0)) - ph * 0.9) * 10.0, 2.0)) * 0.5;
    var d = 0.0;
    for (var k = 0; k < 4; k++) {
      let s = (f32(k) - 1.5) / 1.5 + (i.k.z - 0.5) * 0.4;
      let c = vec2f(s * ph * 0.8, 0.1 + 2.4 * ph * (1.0 - ph) * (0.6 + 0.4 * fract(i.k.z * 7.0 + f32(k) * 0.37)));
      d += exp(-dot(q - c, q - c) * 220.0);
    }
    a = saturate1(ring + d) * (1.0 - ph) * 0.55; col *= 1.25;
  }
  a *= i.col.a;
  return vec4f(col * a, a);
}`;

export async function createPrecipitation(kit, lib) {
  const { ctx, gpu, r } = kit;
  const [kS, kD] = await Promise.all([
    kit.kernel('precip.sim', K_SIM, ['u', 'B', 'b'], { lib }),
    kit.pipeline('precip.draw', DRAW, ['u', 'b'], { lib, blend: ctx.BLEND.premult, depth: { format: ctx.formats.depth, depthWriteEnabled: false, depthCompare: 'greater' } }),
  ]);
  if (!kS || !kD) return null;
  const MAX = 160000;
  const buf = gpu.createBuffer({ label: 'precip', size: MAX * 48, usage: GPUBufferUsage.STORAGE, tag: 'rendering' });
  const U = kit.ubo('precipU', 28);
  const GN = 64, GC = 1.5, gdata = new Float32Array(GN * GN);
  const gbuf = gpu.createBuffer({ label: 'precipGround', size: gdata.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, tag: 'rendering' });
  let gx = 1e9, gz = 1e9, gver = -1;
  const gS = kS.bind(U.buf, buf, gbuf), gD = kD.bind(U.buf, buf);
  const refreshGround = () => {
    const T = ctx.terrain; if (!T) return 0;
    const c = ctx.camera.position;
    if (Math.abs(c[0] - gx) > 12 || Math.abs(c[2] - gz) > 12 || gver !== T.version) {
      gx = Math.round(c[0] / GC) * GC; gz = Math.round(c[2] / GC) * GC; gver = T.version;
      for (let j = 0; j < GN; j++) for (let i = 0; i < GN; i++) gdata[j * GN + i] = T.heightFast(gx + (i - GN / 2) * GC, gz + (j - GN / 2) * GC);
      gpu.write(gbuf, gdata);
    }
    return 1;
  };
  const offR = [0, 0, 0], offS = [0, 0, 0];
  let total = 0, streak = 1;
  const vel = [0, 0, 0];
  const api = {
    scale: 1, enabled: true,
    get count() { return total; },
    update(dt) {
      const w = ctx.world.wind, k = w.strength * 6;
      vel[0] = w.dir[0] * k * 0.8; vel[2] = w.dir[1] * k * 0.8;
      if (dt <= 0) return;
      offR[0] += vel[0] * dt; offR[2] += vel[2] * dt;
      offS[0] += vel[0] * 1.1 * dt; offS[2] += vel[2] * 1.1 * dt;
    },
    prepare(drip, allowed) {
      const W = ctx.world, w = W.weather, clk = ctx.clock;
      const target = clk.frozen ? 0 : Math.min(1, Math.max(0, (clk.timeScale - 0.05) / 0.4));
      streak = ctx.isCapture || Math.abs(target - streak) < 0.01 ? target : streak + (target - streak) * Math.min(1, clk.realDt * 8);
      const on = api.enabled && allowed;
      const s = api.scale;
      const bliz = Math.min(1, Math.max(0, (w.snowfall - 0.5) * 2) * Math.min(1, W.wind.strength));
      const nR = on && w.rain > 0.01 ? Math.floor(80000 * s * Math.pow(w.rain, 0.8)) : 0;
      const nS = on && w.snowfall > 0.01 ? Math.floor((70000 + 20000 * bliz) * s * Math.pow(w.snowfall, 0.8)) : 0;
      const nG = on && bliz > 0.02 ? Math.floor(1800 * s * bliz) : 0;
      const nP = on && w.rain > 0.01 ? Math.floor(5000 * s) : 0;
      const nD = on && drip > 0.02 ? Math.floor(2500 * s) : 0;
      api.counts = [Math.min(nR, MAX - nP - nD - nG), nS, nP, nD];
      api.counts[1] = Math.max(0, Math.min(nS, MAX - api.counts[0] - nP - nD - nG));
      total = api.counts[0] + api.counts[1] + nP + nD + nG;
      U.data.set([w.rain, w.snowfall, drip, streak, offR[0], 0, offR[2], clk.time, offS[0], 0, offS[2], bliz, ...api.counts, vel[0], 0, vel[2], 1, 0, 0, 0, 0, nG, 0, 0, 0]);
      if (total && refreshGround()) U.data.set([gx - (GN / 2) * GC, gz - (GN / 2) * GC, 1 / GC, 1], 20);
      if (total) U.upload();
    },
    sim(enc, view) {
      if (!total) return;
      const p = gpu.beginComputePass(enc, 'rx.precipSim');
      kS.run(p, gS, groups(total, 64), 1, 1, r.extBindGroup(view, []));
      p.end();
    },
    draw(c) {
      if (!total || r.debugMode) return;
      c.pass.setPipeline(kD.pipe); c.pass.setBindGroup(0, c.globalBG); c.pass.setBindGroup(1, gD);
      c.pass.draw(6, total); gpu.countDraw(total * 2);
    },
  };
  return api;
}
