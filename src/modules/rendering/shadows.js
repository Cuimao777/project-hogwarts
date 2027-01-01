// Cascaded shadow maps: stable sphere-fitted cascades, staggered far updates, PCSS soft shadows,
// screen-space contact shadows, cloud shadows and long-range terrain shadows.
import { m4, v3 } from './util.js';

export function createShadowProvider(opts = {}) {
  const splits = opts.splits || [14, 55, 220, 1000];
  const cache = [];
  let held = null;
  const api = {
    softness: 1.0,
    splits,
    intervals: [1, 2, 4, 8],
    minRadius: 1,
    invalidate() { cache.length = 0; },
    update({ camera, size, count, lightDir, frame, renderer, world }) {
      const out = [];
      let L = v3.norm(lightDir);
      // quantise slow sun motion so cascades don't shimmer every frame
      // about 0.3 degrees: a few seconds apart on a normal day, so cascades are not all redrawn at once every second
      if (!held || v3.dot(held, L) < (renderer.immediate ? 0.999995 : 0.999985) || renderer.mainView.cut) held = L;
      L = held;
      const up = Math.abs(L[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
      const rotV = m4.lookAt([0, 0, 0], v3.scale(L, -1), up);
      const tanV = Math.tan((camera.fov * Math.PI) / 360), tanH = tanV * camera.aspect;
      const indoor = world && world.interior > 0.5;
      const sp = indoor ? [10, 40, 160, 700] : splits;
      let near = 0.1, spent = 0;
      const live = !renderer.immediate, fwd = camera.forward;
      const dark = world && world.env.lightIsMoon;
      for (let i = 0; i < count; i++) {
        const far = sp[i];
        const k = tanV * tanV + tanH * tanH;
        let cd = ((far + near) / 2) * (1 + k); cd = Math.min(cd, far);
        const slack = live && i > 0 ? 1.1 : 1.04;
        const radius = Math.ceil(Math.sqrt((far - cd) ** 2 + far * far * k) * slack);
        const prev = cache[i];
        const cut = camera.cut || renderer.mainView.cut;
        const center = v3.mad(camera.position, fwd, cd);
        let skip;
        if (!live) {
          const interval = [1, 1, 2, 4][i];
          const moved = !prev || prev.size !== size || v3.dist(prev.cam, camera.position) > radius * 0.06 || v3.dot(prev.fwd, fwd) < 0.995 || prev.L !== L || prev.radius !== radius;
          skip = prev && !moved && !cut && ((frame + i) % interval !== 0 || (i >= 2 && renderer.clock?.frozen));
        } else if (prev && !cut && prev.size === size && prev.radius === radius) {
          // The fitted sphere has slack, so a cached cascade stays valid until its centre drifts out of it.
          // Stagger refreshes: at most one of the outer cascades per frame unless one is overdue.
          const age = frame - prev.frame, drift = v3.dist(prev.center, center);
          let interval = api.intervals[i] || 1;
          if (dark || indoor) interval *= i === 0 ? (dark ? 2 : 1) : 2;
          const urgent = drift > radius * 0.16 || age > interval * 3 || (i === 0 && (drift > radius * 0.05 || prev.L !== L));
          const due = (age >= interval && !(i >= 2 && renderer.clock?.frozen)) || drift > radius * 0.08 || prev.L !== L;
          skip = !(urgent || (due && (i === 0 || spent === 0)));
        }
        if (skip) { out.push(prev.skipOut); near = far; continue; }
        if (i > 0) spent++;
        const texel = (2 * radius) / size;
        let lc = m4.transformPoint(rotV, center);
        lc = [Math.round(lc[0] / texel) * texel, Math.round(lc[1] / texel) * texel, lc[2]];
        const back = 900;
        const view = rotV.slice();
        view[12] = -lc[0]; view[13] = -lc[1]; view[14] = -(lc[2] + back);
        const proj = m4.ortho(-radius, radius, -radius, radius, 1, back + radius + 50);
        const o = { view, proj, split: far, texel, minRadius: (i >= 2 ? texel * 1.5 : live && i === 1 ? texel : 0) * api.minRadius, lodScale: 1 + i * 0.5 };
        cache[i] = { cam: [...camera.position], fwd, center, frame, L, radius, size, out: o, skipOut: { ...o, skip: true } };
        out.push(o); near = far;
      }
      return out;
    },
  };
  return api;
}

export const SHADOW_WGSL = /* wgsl */`
fn cascadeIndex(p: vec3f) -> i32 {
  let n = i32(world.shadowParams.y);
  for (var i = 0; i < n; i++) {
    let q = world.shadowMats[i] * vec4f(p, 1.0);
    if (all(abs(q.xy) < vec2f(0.96)) && q.z > 0.0 && q.z < 1.0) { return i; }
  }
  return -1;
}
fn sampleCascade(i: i32, p: vec3f, n: vec3f, rotA: f32) -> f32 {
  let texelW = world.shadowTexel[i];
  let L = world.lightDir.xyz;
  let ndl = saturate1(dot(n, L));
  let M = world.shadowMats[i];
  let off = p + n * texelW * (0.8 + 1.8 * (1.0 - ndl)) + L * texelW * 0.6;
  let q = (M * vec4f(off, 1.0)).xyz;
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  let px = world.shadowParams.x;
  let Q = rxP(RX_QUAL);
  let depthRange = 1.0 / max(length(vec3f(M[0][2], M[1][2], M[2][2])), 1e-6); // metres per unit depth
  let bias = (texelW * 0.5 + 0.01) / depthRange;
  let z = q.z - bias;
  var radius = 1.6 * world.shadowParams.z; // in texels
  var taps = i32(Q.x);
  if (i >= 2) { taps = max(taps / 2, 4); radius *= 0.8; }
  if (gMeshPass > 1u) { taps = 4; }
  if (view.info.x != 0u) { taps = 2; radius = 1.2; }
  // receiver-plane depth slope so wide kernels don't self-shadow
  let nl = (M * vec4f(n, 0.0)).xyz;
  let sx = length(vec3f(M[0][0], M[1][0], M[2][0]));
  let ln = vec3f(nl.xy / sx, -nl.z * depthRange);
  let dz = (ln.xy / max(ln.z, 0.2)) * vec2f(2.0, -2.0) / sx / depthRange;
  var dir = vec2f(cos(rotA), sin(rotA));
  let rot = mat2x2f(-0.73736, 0.67549, -0.67549, -0.73736);
  if (Q.y > 0.5 && i < 2 && taps > 4) {
    // PCSS blocker search
    let dim = 1.0 / px;
    let search = clamp(0.35 / texelW, 3.0, 14.0) * px;
    var bs = 0.0; var bc = 0.0;
    let nb = i32(rxP(RX_QUAL2).x);
    for (var k = 0; k < nb; k++) {
      let o = dir * sqrt((f32(k) + 0.5) / f32(nb)) * search; dir = rot * dir;
      let d = textureLoad(shadowMap, vec2i(clamp((uv + o) * dim, vec2f(0.0), vec2f(dim - 1.0))), i, 0);
      if (d < z + dot(dz, o) - bias) { bs += d; bc += 1.0; }
    }
    if (bc < 0.5) { taps = 1; radius = 0.0; }
    else { radius = clamp((z - bs / bc) * depthRange * 0.018 * world.shadowParams.z / texelW, 1.0, 12.0); }
  }
  var s = 0.0;
  for (var k = 0; k < taps; k++) {
    let o = dir * sqrt((f32(k) + 0.5) / f32(taps)) * radius * px; dir = rot * dir;
    s += textureSampleCompareLevel(shadowMap, shadowSampler, uv + o, i, z + clamp(dot(dz, o), -0.002, 0.002));
  }
  return s / f32(max(taps, 1));
}
fn rxCascadeShadow(p: vec3f, n: vec3f, fragCoord: vec2f) -> f32 {
  let i = cascadeIndex(p);
  let cnt = i32(world.shadowParams.y);
  var s = 1.0; var farW = 1.0; var farMix = i < 0;
  if (i >= 0) {
    let rotA = rxIGN(fragCoord) * TAU;
    let q = (world.shadowMats[i] * vec4f(p, 1.0)).xy;
    let b = smoothstep(0.82, 0.96, max(abs(q.x), abs(q.y)));
    let two = b > 0.0 && i + 1 < cnt;
    // single call site keeps compile times down
    let reps = select(1, 2, two) + i32(rxP(RX_QUAL2).w);
    for (var k = 0; k < reps; k++) {
      let v = sampleCascade(i + k, p, n, rotA);
      s = select(mix(s, v, b), v, k == 0);
    }
    farMix = b > 0.0 && !two; farW = b;
  }
  if (farMix || (i >= 2 && s > 0.0)) {
    let f = rxFarShadow(p);
    s = select(min(s, f), mix(s, f, farW), farMix);
  }
  return s;
}
fn sunShadow(p: vec3f, n: vec3f, fragCoord: vec2f) -> f32 {
  let cs = rxCloudShadow(p);
  if (world.shadowParams.w < 0.5) { return cs; }
  var s = rxCascadeShadow(p, n, fragCoord);
  // contact shadows, only for the opaque surface the mask was computed for
  if (s > 0.0 && gMeshPass <= 1u && view.info.x == 0u && rxP(RX_SCREEN).x > 0.0) {
    s = min(s, textureSampleLevel(aoTex, linearClamp, fragCoord * view.viewport.zw, 0.0).g);
  }
  return mix(1.0, s, world.lightDir.w) * cs;
}
`;
