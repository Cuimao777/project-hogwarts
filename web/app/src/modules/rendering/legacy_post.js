// Baseline camera effects in the post slots: depth of field and camera motion blur.
const DOF = /* wgsl */`
fn coc(z: f32) -> f32 {
  // thin lens: fxParams[0] = focus (m), f-stop, focal length (m), sensor height (m)
  let P = fxParams[0]; let f = P.z; let S = max(P.x, f * 1.01);
  let c = (f * f) / (P.y * (S - f)) * (z - S) / z;       // meters on sensor
  return clamp(c / P.w * view.viewport.y, -24.0, 24.0);  // pixels
}
fn zAt(uv: vec2f) -> f32 { return linearDepth(textureLoad(fxDepth, vec2i(clamp(uv, vec2f(0), vec2f(0.9999)) * view.viewport.xy), 0)); }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let z0 = zAt(i.uv); let c0 = abs(coc(z0));
  var acc = textureSampleLevel(fxSrc, fxSmp, i.uv, 0.0).rgb; var w = 1.0;
  let R = max(c0, 6.0);
  let rot = ign(i.pos.xy) * 6.28;
  for (var k = 0; k < 32; k++) {
    let r = sqrt((f32(k) + 0.5) / 32.0) * R; let a = f32(k) * 2.39996 + rot;
    let uv = i.uv + vec2f(cos(a), sin(a)) * r * view.viewport.zw;
    let z = zAt(uv); var c = abs(coc(z));
    if (z > z0) { c = min(c, c0); }
    let ww = saturate1(c - r + 0.5);
    acc += min(textureSampleLevel(fxSrc, fxSmp, uv, 0.0).rgb, vec3f(50.0)) * ww; w += ww;
  }
  return vec4f(acc / w, 1.0);
}`;
const MB = /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let d = textureLoad(fxDepth, vec2i(i.pos.xy), 0);
  let p = worldFromDepth(i.uv, max(d, 1e-6));
  let pc = view.prevViewProj * vec4f(p, 1.0);
  let puv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
  var v = (i.uv - puv) * fxParams[0].x;
  let l = length(v); if (l > 0.05) { v *= 0.05 / l; }
  var acc = vec3f(0.0); let j = ign(i.pos.xy);
  for (var k = 0; k < 10; k++) { acc += textureSampleLevel(fxSrc, fxSmp, i.uv + v * ((f32(k) + j) / 10.0 - 0.5), 0.0).rgb; }
  return vec4f(acc / 10.0, 1.0);
}`;

export async function setupPost(ctx) {
  await ctx.post.createEffect({ name: 'dof', slot: 'dof', code: DOF, globals: true, enabled: (cam) => cam.aperture > 0,
    params: (c) => [c.camera.focusDistance, c.camera.aperture, c.camera.focalLength / 1000, 0.024] });
  await ctx.post.createEffect({ name: 'motionBlur', slot: 'motionBlur', code: MB, globals: true, enabled: (cam) => cam.shutter > 0,
    params: (c) => [c.camera.shutter, 0, 0, 0] });
}
