// Torch and brazier flames, embers, and distant night glints.
import { list, num, clamp, seedOf, spriteMesh, regMat, LIFE_WGSL, NO_SURFACE, f } from './util.js';

const FIRE_MAX = 1800;

const FIRE_CODE = LIFE_WGSL + /* wgsl */`
fn castleLife_fireRamp(x: f32) -> vec3f {
  let a = vec3f(0.45, 0.04, 0.005); let b = vec3f(1.0, 0.17, 0.015); let c = vec3f(1.0, 0.36, 0.05); let d = vec3f(1.0, 0.60, 0.20);
  if (x < 0.3) { return mix(a, b, x / 0.3); }
  if (x < 0.65) { return mix(b, c, (x - 0.3) / 0.35); }
  return mix(c, d, saturate1((x - 0.65) / 0.35));
}
// deeper ramp for night: holds its hue through the tonemapper's path to white
fn castleLife_fireRampN(x: f32) -> vec3f {
  let a = vec3f(0.85, 0.08, 0.005); let b = vec3f(1.0, 0.16, 0.012); let c = vec3f(1.0, 0.27, 0.025); let d = vec3f(1.0, 0.46, 0.10);
  if (x < 0.3) { return mix(a, b, x / 0.3); }
  if (x < 0.65) { return mix(b, c, (x - 0.3) / 0.35); }
  return mix(c, d, saturate1((x - 0.65) / 0.35));
}
// mean luminance of the opaque scene behind a flame, ignoring whatever stands in front of it
fn castleLife_backdrop(c: vec3f, R: vec3f, H: f32) -> f32 {
  var sum = 0.0; var n = 0.0;
  for (var i = 0; i < 6; i++) {
    let fi = f32(i);
    let o = vec2f((fract(fi * 0.5) * 2.0 - 0.5) * 0.5 + (floor(fi * 0.5) - 1.0) * 0.08, 0.25 + floor(fi * 0.5) * 0.3);
    let p = c + R * o.x * H + vec3f(0.0, o.y * H, 0.0);
    let cp = view.viewProj * vec4f(p, 1.0);
    if (cp.w <= 0.05) { continue; }
    let uv = vec2f(cp.x / cp.w * 0.5 + 0.5, 0.5 - cp.y / cp.w * 0.5);
    if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { continue; }
    if (linearDepth(sceneDepthAt(uv * view.viewport.xy)) < cp.w - 0.3) { continue; }
    let s = sceneColorAt(uv);
    sum += min(luminance(max(s, vec3f(0.0))), 20.0); n += 1.0;
  }
  return sum / max(n, 1.0);
}
fn castleLife_flick(t: f32, s: f32) -> f32 { return 0.86 + 0.08 * sin(t * 11.0 + s * 40.0) + 0.06 * sin(t * 17.3 + s * 13.0) + 0.06 * sin(t * 5.1 + s * 7.0); }
`;

// user.y: 0 main flame, 1 side tongue, 2 halo, 3 ember
const FIRE_VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x k, y seed
  let k = ip.x; let seed = ip.y;
  let o = (*v).origin;
  let q = (*v).localPos.xy;
  let idx = (*v).user.x; let kind = i32((*v).user.y + 0.5);
  let m = castleLife_vmat((*v).instIndex);
  let t = world.time.x;
  let toC0 = view.camPos.xyz - o; let d = length(toC0); let V = toC0 / max(d, 1e-3);
  let R = castleLife_right(V);
  // tilt the card back when seen from above so it never vanishes
  let tilt = smoothstep(0.45, 0.95, abs(V.y));
  let U = normalize(mix(vec3f(0.0, 1.0, 0.0), cross(V, R), tilt));
  let w = castleLife_wind(o);
  let lean = vec3f(w.x, 0.0, w.y) * 0.07;
  let big = smoothstep(0.5, 1.0, k);
  let H = mix(0.68, 1.15, big) * select(1.0, k, k > 1.0) * select(1.0, k / 0.5, k < 0.5);
  let Wd = mix(0.5, 1.05, big) * select(1.0, k, k > 1.0) * select(1.0, k / 0.5, k < 0.5);
  let px = castleLife_px(d);
  let night = world.skyHorizon.w;
  let fl = castleLife_flick(t, seed);
  // exposure-aware brightness: strong enough to read at noon, not blown out at night
  let expo = clamp(world.world.y, 0.3, 8.0);
  let farB = smoothstep(30.0, 160.0, d);
  // 0 = dark backdrop, 1 = stone blown out by the flame's own light
  var glare = 0.0;
  if (night > 0.01 && kind <= 1 && d < 160.0) {
    glare = smoothstep(0.35, 1.5, castleLife_backdrop(o, R, H) * expo) * (1.0 - farB) * night;
  }
  let gain = m.params.x * mix(2.3 / pow(expo, 0.85), (1.0 + 0.8 * farB) / expo, night) * fl;
  let fade = 1.0 - smoothstep(${f(FIRE_MAX * 0.7)}, ${f(FIRE_MAX)}, d);
  var fogT = 1.0;
  if (d > 60.0) { fogT = castleLife_fog(o).a; }
  (*v).worldNormal = V;
  (*v).uv = q;
  let base = o - vec3f(0.0, H * mix(0.2, 0.27, big), 0.0);

  if (kind <= 1) {
    var c = base; var hh = H * 1.5; var ww = Wd * 1.7; var sd = seed * 50.0; var g = 0.9;
    if (kind == 1) {
      let r = castleLife_h(idx * 3.1 + seed * 91.0);
      let a = idx * 2.4 + seed * 6.28;
      let off = vec3f(cos(a), 0.0, sin(a)) * Wd * mix(0.12, 0.24, big);
      c = base + off + V * (r - 0.5) * Wd * 0.5;
      hh = H * (0.8 + 0.5 * r) * (0.85 + 0.2 * sin(t * (3.0 + r * 2.0) + idx));
      ww = Wd * mix(1.2, 1.0, big);
      sd += idx * 7.3; g = mix(mix(0.35, 0.4, big), mix(0.65, 0.55, big), night);
      if (idx > 2.5 && big < 0.3) { (*v).worldPos = o; (*v).color = vec4f(0.0); return; }
    }
    // minimum on-screen size
    let grow = max(1.0, px * 5.0 / hh);
    let keep = 1.0 / (grow * sqrt(grow));
    hh *= grow; ww *= grow;
    let y = q.y * 0.5 + 0.5;
    let l3 = lean * hh * y * y * 1.6;
    (*v).worldPos = c + R * q.x * ww * 0.5 + U * y * hh + l3 - U * (grow - 1.0) * H * 0.4;
    (*v).uv = vec2f(q.x, y);
    (*v).color = vec4f(gain * g * max(keep, 0.25) * fade * fogT, sd, big, 0.0);
    (*v).extra = vec4f(glare, smoothstep(25.0, 120.0, d), night, dot(lean, R));
    (*v).user = vec2f(f32(kind), hh);
  } else if (kind == 2) {
    let c = o + vec3f(0.0, H * 0.4, 0.0) + lean * H * 0.3;
    let s0 = H * 1.5;
    let s = max(s0, px * 6.0);
    let e = mix(1.0, clamp(s0 / s * 3.0, 0.35, 1.0), 1.0);
    (*v).worldPos = c + V * min(0.5 * k + d * 0.004, d * 0.3) + (R * q.x + cross(V, R) * q.y) * s;
    (*v).color = vec4f(mix(0.09, 0.24, night) * fl * e * fade * fogT * m.params.x * (0.6 + 0.4 * min(k, 2.0)), 0.0, 0.0, 0.0);
    (*v).extra = vec4f(0.0);
    (*v).user = vec2f(2.0, s);
  } else {
    let r0 = castleLife_h(idx * 1.7 + seed * 33.0);
    let life = 1.2 + r0 * 1.4;
    let tt = t / life + r0 * 10.0;
    let age = fract(tt); let cyc = floor(tt) - 512.0 * floor(floor(tt) / 512.0);
    let r1 = castleLife_h2(vec2f(cyc, idx + seed * 100.0)); let r2 = castleLife_h2(vec2f(cyc + 9.0, idx * 3.0 + seed * 50.0));
    let vis = step(r2, mix(0.25, 0.75, big)) * (1.0 - smoothstep(30.0, 60.0, d));
    if (vis < 0.01) { (*v).worldPos = o; (*v).color = vec4f(0.0); return; }
    let a = r1 * 6.283;
    let rise = age * life * (1.1 + r2) * (0.6 + H * 0.6);
    let sw = vec3f(sin(t * 3.0 + r1 * 20.0), 0.0, cos(t * 2.3 + r2 * 20.0)) * 0.12 * age * H;
    let c = o + vec3f(cos(a), 0.0, sin(a)) * Wd * 0.3 * r2 + vec3f(0.0, H * 0.4 + rise, 0.0) + sw + vec3f(w.x, 0.0, w.y) * age * life * 0.35;
    let s = max(0.008 + 0.008 * r1, px * 0.9);
    let vel = normalize(vec3f(w.x * 0.35, 1.4, w.y * 0.35));
    (*v).worldPos = c + R * q.x * s + vel * q.y * s * 2.5;
    (*v).color = vec4f(gain * mix(1.3, 3.0, night) * vis * (1.0 - age) * smoothstep(0.0, 0.1, age), 0.0, 0.0, 0.0);
    (*v).extra = vec4f(0.0);
    (*v).user = vec2f(3.0, s);
  }
}`;

const FIRE_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let kind = i32(si.user.x + 0.5);
  let gain = si.color.x;
  if (kind == 3) {
    let r = length(si.uv); let a = saturate1(1.0 - r);
    return vec4f(vec3f(1.0, 0.42, 0.08) * a * a * gain, 0.0);
  }
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let pd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  if (kind == 2) {
    let r = length(si.uv);
    let a = exp(-r * 4.5) * (1.0 - smoothstep(0.55, 1.0, r)) + exp(-r * r * 30.0) * 0.6;
    let soft = saturate1((sd - pd + si.user.y * 0.3) / (si.user.y * 0.6));
    return vec4f(vec3f(1.0, 0.45, 0.13) * a * gain * soft, 0.0);
  }
  let x = si.uv.x; let y = si.uv.y;
  let seed = si.color.y; let big = si.color.z * select(1.0, 0.4, kind == 1);
  let far = si.extra.y; let night = si.extra.z;
  let t = world.time.x;
  let sp = mix(1.35, 1.0, si.color.z);
  let detail = 1.0 - far * 0.75;
  // upward-flowing, vertically stretched turbulence
  let fx = mix(0.45, 0.9, big);
  let p3 = vec3f(x * fx + seed, y * 0.55 - t * 0.8 * sp, t * 0.2 + seed * 0.37);
  let n1 = tnoise3(p3);
  let n2 = tnoise3(vec3f(p3.x * 2.1 + 0.3, p3.y * 1.7 - t * 0.5 * sp, p3.z * 1.3));
  let n3 = tnoise3(vec3f(p3.x * 4.3, p3.y * 3.1 - t * 0.9 * sp, p3.z + 0.5));
  let warp = ((n1.r - 0.5) * 1.4 + (n2.g - 0.5) * 0.8) * detail;
  let xx = x + warp * (0.1 + y * 0.8);
  // soft body envelope: several overlapping tongues, each with its own reach
  var dens = 0.0;
  let tongues = select(3, 5, big > 0.5);
  for (var i = 0; i < tongues; i++) {
    let fi = f32(i);
    let h1 = castleLife_h(seed + fi * 3.7); let h2 = castleLife_h(seed * 1.3 + fi * 9.1);
    let spread = mix(0.32, 0.45, big);
    let cx = (fi / f32(tongues - 1) - 0.5) * 2.0 * spread * (0.7 + 0.5 * h1) * (1.0 - y * 0.5) + sin(t * (2.0 + h2 * 2.0) + fi * 2.0 + y * 4.0) * 0.08 * y;
    let reach = (0.62 + 0.4 * h2) * (1.0 - abs(cx) * 0.6) * (0.8 + 0.25 * sin(t * (3.0 + h1 * 3.0) + fi * 5.0));
    let ty = y / reach;
    let tw = mix(0.3, 0.26, big) * (0.8 + 0.4 * h1) * pow(saturate1(1.0 - ty), 0.85) * (0.8 + 0.2 * smoothstep(0.0, 0.2, ty));
    let d = (xx - cx) / max(tw, 0.02);
    dens = max(dens, exp(-d * d * 1.1) * saturate1(1.4 - ty * 1.3) * step(ty, 1.0)) + exp(-d * d * 0.6) * 0.1 * step(ty, 1.0);
  }
  let erode = ((n2.r - 0.5) * 1.2 + (n3.g - 0.5) * 0.4 + (0.5 - n2.b) * 0.3) * detail;
  var heat = min(dens, 1.2) * 0.95 + erode * (0.15 + y * 1.1) * smoothstep(0.02, 0.5, dens);
  heat *= smoothstep(0.0, 0.16, y);
  heat -= (smoothstep(0.75, 1.0, y) + smoothstep(0.7, 1.0, abs(x))) * 0.5;
  let glare = si.extra.x;
  // a wide, feathered edge instead of a cut outline
  let a = smoothstep(0.0, mix(1.0, 0.45, glare), heat);
  if (a < 0.004) { discard; }
  let soft = saturate1((sd - pd) / (si.user.y * 0.18) + 0.25);
  let temp = saturate1(heat * 0.8 + (n2.g - 0.5) * 0.3 * detail);
  let colD = castleLife_fireRamp(temp * 0.9) * (0.25 + 0.7 * temp * temp);
  // night radiance in exposed units: a hot core against the dark, a saturated body against glaring stone
  let tN = saturate1(temp * mix(1.2, 1.0, si.color.z));
  let hot = castleLife_fireRampN(tN) * (0.8 + 3.2 * tN * tN);
  let deep = castleLife_fireRampN(tN * 0.85) * (1.0 + 1.9 * tN * tN);
  let col = mix(colD, mix(hot, deep, glare), night);
  let A = mix(a * (0.4 + 0.6 * a), a * a * (3.0 - 2.0 * a), night) * soft;
  // mostly additive: only the dense core hides what lies behind
  let covD = 0.4 * smoothstep(0.2, 0.9, temp) * select(1.0, 0.6, kind == 1);
  let covN = mix(mix(0.6, 0.4, si.color.z), 0.95, glare) * select(1.0, mix(0.4, 0.3, si.color.z), kind == 1) * mix(smoothstep(0.1, 0.8, temp), 1.0, glare);
  let cover = A * mix(covD, covN, night);
  return vec4f(col * A * gain, cover);
}`;

const GLOW_VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x size, y seed, z group
  let o = (*v).origin; let q = (*v).localPos.xy;
  let m = castleLife_vmat((*v).instIndex);
  let toC = view.camPos.xyz - o; let d = length(toC); let V = toC / max(d, 1e-3);
  var grp = lightGroup(u32(ip.z + 0.5)).rgb;
  let gl = max(grp.r, max(grp.g, grp.b));
  if (ip.w > 0.5 && gl > 0.08 && gl < 0.7) { grp *= 0.7 / gl; }
  let broad = step(1.5, ip.w);
  let night = smoothstep(0.15, 0.75, world.skyHorizon.w);
  // large glints and shared halos belong to the long view; nearer, the windows speak for themselves
  let farK = smoothstep(180.0, 650.0, d);
  let near = select(smoothstep(45.0, 110.0, d), smoothstep(220.0, 600.0, d), broad > 0.5);
  // boosts from other directors apply gently, and not at all to the broad halos
  let boost = m.params.x * ccfg.a.y;
  var k = night * near * select(select(boost, 1.0 + (boost - 1.0) * 0.4, boost > 1.0), min(boost, 1.0), broad > 0.5);
  if (ip.w < -0.5) { k *= ccfg.d.y; } // glints held back for cinematic reveals
  (*v).worldPos = o;
  if (k * max(grp.r, max(grp.g, grp.b)) < 0.003) { (*v).color = vec4f(0.0); return; }
  let px = castleLife_px(d);
  let sz = mix(min(ip.x, 2.5), ip.x, farK);
  let s0 = select(0.5 * sqrt(sz) * (0.6 + 0.4 * min(sz, 5.0)), ip.x * 3.2, broad > 0.5);
  let haze = 1.0 + world.weather.w * 1.2 + world.weather.y * 0.4;
  let s = max(s0 * haze, px * 3.2);
  // partial energy conservation as the sprite is held at its minimum size
  let e = select(clamp(pow(s0 / s, 0.5) * 1.3, 0.4, 1.0) * (0.7 + 0.5 * fract(ip.y * 7.77)) * (0.8 + 0.2 * min(sz, 4.0)), 1.0, broad > 0.5);
  let t = world.time.x;
  let tw = select(0.88 + 0.08 * sin(t * (1.3 + ip.y * 2.1) + ip.y * 60.0) + 0.05 * sin(t * (5.0 + ip.y * 4.0) + ip.y * 17.0), 1.0, broad > 0.5);
  let fogT = castleLife_fog(o).a;
  k *= e * tw * mix(fogT, 1.0, 0.2) * (1.0 - smoothstep(4000.0, 6000.0, d));
  var col = (*v).color.rgb;
  col *= mix(min(1.0, 1.1 / max(max(col.r, col.g), 1e-3)), 1.0, max(farK, broad));
  let R = castleLife_right(V); let U = cross(V, R);
  (*v).worldPos = o + V * min(d * 0.3, 0.6 + s * 0.4 + d * 0.003 + broad * 12.0) + (R * q.x + U * q.y) * s;
  (*v).worldNormal = V;
  (*v).uv = q;
  (*v).color = vec4f(col * grp * k, 0.0);
  (*v).user = select(vec2f(smoothstep(100.0, 900.0, d), smoothstep(2.0, 6.0, sz) * farK), vec2f(s, 2.0), broad > 0.5);
}`;

const GLOW_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let r2 = dot(si.uv, si.uv);
  if (r2 >= 1.0) { discard; }
  let r = sqrt(r2);
  if (si.user.y > 1.5) {
    let sd = linearDepth(sceneDepthAt(si.fragCoord));
    let pd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
    let soft = saturate1((sd - pd + si.user.x * 0.3) / (si.user.x * 0.8));
    return vec4f(si.color.rgb * exp(-r2 * 5.0) * (1.0 - r2) * soft, 0.0);
  }
  let core = exp(-r2 * mix(mix(50.0, 16.0, si.user.x), 10.0, si.user.y));
  let halo = exp(-r * mix(5.0, 3.4, si.user.y)) * (1.0 - r2) * mix(0.12, 0.35, si.user.y);
  return vec4f(si.color.rgb * (core * mix(1.6, 1.1, si.user.y) + halo), 0.0);
}`;

export async function createFire(C, ctx, M, S) {
  const fires = list(C.fires), glows = list(C.glows);
  const out = { fires: fires.length, glows: glows.length, fire: null, glow: null, update() {}, setGlow() {}, setFire() {} };
  const [fs, gs] = await Promise.all([
    fires.length ? M.makeShader({ name: 'castle_life_fire', code: FIRE_CODE, vertex: FIRE_VERT, surface: NO_SURFACE, shade: FIRE_SHADE }) : null,
    glows.length ? M.makeShader({ name: 'castle_life_glow', code: LIFE_WGSL, vertex: GLOW_VERT, surface: NO_SURFACE, shade: GLOW_SHADE }) : null,
  ]);
  if (fs && !fs.failed) {
    const mat = regMat(ctx, 'fire', fs, { renderClass: 'transparent', doubleSided: true, castShadow: false, wet: 0, snow: 0, params: [1, 0, 0, 0] });
    const near = spriteMesh(mat, 1, 2); spriteMesh(mat, 1, 0, near); spriteMesh(mat, 5, 1, near); spriteMesh(mat, 12, 3, near);
    const far = spriteMesh(mat, 1, 2); spriteMesh(mat, 1, 0, far);
    out.fire = ctx.scene.addInstances([{ mesh: near.build(), distance: 70 }, { mesh: far.build(), distance: FIRE_MAX }], {
      name: 'castle.life.fire', material: mat, instances: fires.map((r) => ({ position: r.p, params: [clamp(num(r.k, 1), 0.15, 5), seedOf(r.p, 4), 0, 0] })),
      bounds: [0, 1, 0, 5], castShadow: false, layers: 'fx', shelter: false, sortBias: 1000,
    });
    out.setFire = (v) => ctx.materials.update(mat, { params: [v, 0, 0, 0] });
  }
  if (gs && !gs.failed) {
    const mat = regMat(ctx, 'glow', gs, { renderClass: 'additive', doubleSided: true, castShadow: false, wet: 0, snow: 0, params: [S.glow, 0, 0, 0] });
    const inst = glows.map((r) => {
      let c = r.c && r.c.length >= 3 ? [+r.c[0] || 0, +r.c[1] || 0, +r.c[2] || 0] : [1, 0.56, 0.24];
      const mx = Math.max(...c); if (mx > 4) c = c.map((x) => x / (mx > 16 ? 255 : mx)); // tolerate 0..255 or pre-scaled colours
      let g = 0;
      if ((typeof r.group === 'string' && r.group) || (typeof r.group === 'number' && r.group > 0)) { try { g = ctx.lights.groupId(r.group) || 0; } catch { g = 0; } }
      return { position: r.p, color: [...c, 1], params: [clamp(num(r.s, 1), 0.1, 10), seedOf(r.p, 5), g, r.reveal ? -1 : num(r.focal, 0)] };
    });
    out.glow = ctx.scene.addInstances(spriteMesh(mat, 1).build(), { name: 'castle.life.glow', material: mat, instances: inst, bounds: [0, 0, 0, 50], minDistance: 30, maxDistance: 6000, castShadow: false, layers: 'fx', shelter: false });
    out.update = () => { const on = S.glow > 0.001 && ctx.world.night > 0.14; if (out.glow.visible !== on) out.glow.visible = on; };
    out.setGlow = (v) => { ctx.materials.update(mat, { params: [v, 0, 0, 0] }); out.update(); };
    out.update();
  }
  return out;
}
