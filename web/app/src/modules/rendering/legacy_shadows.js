// Cascaded shadow maps: stable sphere-fitted cascades with staggered updates for far cascades.
import { m4, v3 } from './legacy_util.js';

export function createShadowProvider(opts = {}) {
  const splits = opts.splits || [18, 70, 260, 1100];
  const cache = [];
  return {
    softness: 1.0,
    splits,
    update({ camera, size, count, lightDir, frame, renderer }) {
      const out = [];
      const L = v3.norm(lightDir);
      const up = Math.abs(L[1]) > 0.99 ? [0, 0, 1] : [0, 1, 0];
      const rotV = m4.lookAt([0, 0, 0], v3.scale(L, -1), up);
      const tanV = Math.tan((camera.fov * Math.PI) / 360), tanH = tanV * camera.aspect;
      let near = 0.1;
      for (let i = 0; i < count; i++) {
        const far = splits[i];
        // bounding sphere of the frustum slice
        const k = tanV * tanV + tanH * tanH;
        let cd = ((far + near) / 2) * (1 + k); cd = Math.min(cd, far);
        const radius = Math.ceil(Math.sqrt((far - cd) ** 2 + far * far * k));
        const prev = cache[i];
        const interval = [1, 1, 2, 4][i];
        const moved = !prev || v3.dist(prev.cam, camera.position) > radius * 0.08 || v3.dot(prev.L, L) < 0.99995 || prev.radius !== radius;
        if (prev && !moved && !camera.cut && !renderer.mainView.cut && (frame + i) % interval !== 0) { out.push({ ...prev.out, skip: true }); near = far; continue; }
        if (prev && i >= 2 && !moved && renderer.clock?.frozen) { out.push({ ...prev.out, skip: true }); near = far; continue; }
        const center = v3.mad(camera.position, camera.forward, cd);
        const texel = (2 * radius) / size;
        let lc = m4.transformPoint(rotV, center);
        lc = [Math.round(lc[0] / texel) * texel, Math.round(lc[1] / texel) * texel, lc[2]];
        const back = 900;
        const view = rotV.slice();
        view[12] = -lc[0]; view[13] = -lc[1]; view[14] = -(lc[2] + back);
        const proj = m4.ortho(-radius, radius, -radius, radius, 1, back + radius + 50);
        const o = { view, proj, split: far, texel, minRadius: i >= 2 ? texel * 1.5 : 0, lodScale: 1 + i * 0.5 };
        cache[i] = { cam: [...camera.position], L, radius, out: o };
        out.push(o); near = far;
      }
      return out;
    },
  };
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
  let ndl = saturate1(dot(n, world.lightDir.xyz));
  let off = p + n * texelW * (1.0 + 2.0 * (1.0 - ndl)) + world.lightDir.xyz * texelW * 0.5;
  let q = (world.shadowMats[i] * vec4f(off, 1.0)).xyz;
  let uv = vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5);
  let r = world.shadowParams.x * 1.6 * world.shadowParams.z;
  var s = 0.0;
  let taps = select(4, 8, i < 2 && view.info.x == 0u);
  for (var k = 0; k < taps; k++) {
    let a = f32(k) * 2.39996 + rotA; let rr = sqrt((f32(k) + 0.5) / f32(taps)) * r * 1.5;
    s += textureSampleCompareLevel(shadowMap, shadowSampler, uv + vec2f(cos(a), sin(a)) * rr, i, q.z - 0.0002);
  }
  return s / f32(taps);
}
fn sunShadow(p: vec3f, n: vec3f, fragCoord: vec2f) -> f32 {
  if (world.shadowParams.w < 0.5) { return 1.0; }
  let i = cascadeIndex(p);
  if (i < 0) { return 1.0; }
  let rotA = ign(fragCoord) * TAU;
  var s = sampleCascade(i, p, n, rotA);
  // blend into the next cascade near the border
  let q = (world.shadowMats[i] * vec4f(p, 1.0)).xy;
  let e = max(abs(q.x), abs(q.y));
  let cnt = i32(world.shadowParams.y);
  if (e > 0.8) {
    let b = smoothstep(0.8, 0.96, e);
    if (i + 1 < cnt) { s = mix(s, sampleCascade(i + 1, p, n, rotA), b); } else { s = mix(s, 1.0, b); }
  }
  return mix(1.0, s, world.lightDir.w);
}
`;
