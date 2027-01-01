// Conservative Hi-Z occlusion culling for the main view, tested against the previous frame's depth pyramid.
import { groups, layout } from './common.js';

const W = 512, H = 256, MIPS = 9;
const K0 = /* wgsl */`
@group(0) @binding(0) var src: texture_depth_2d;
@group(0) @binding(1) var dst: texture_storage_2d<r32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let sd = vec2f(textureDimensions(src)); let sc = sd / vec2f(${W}.0, ${H}.0);
  let a = vec2i(floor(vec2f(id.xy) * sc)); let b = min(vec2i(ceil(vec2f(id.xy + 1u) * sc)), vec2i(sd));
  var m = 1.0;
  for (var y = a.y; y < min(b.y, a.y + 16); y++) { for (var x = a.x; x < min(b.x, a.x + 16); x++) { m = min(m, textureLoad(src, vec2i(x, y), 0)); } }
  textureStore(dst, id.xy, vec4f(m));
}`;
const K1 = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<r32float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(dst); if (any(id.xy >= dim)) { return; }
  let b = vec2i(id.xy) * 2;
  let m = min(min(textureLoad(src, b, 0).r, textureLoad(src, b + vec2i(1, 0), 0).r), min(textureLoad(src, b + vec2i(0, 1), 0).r, textureLoad(src, b + vec2i(1, 1), 0).r));
  textureStore(dst, id.xy, vec4f(m));
}`;
const CULL = /* wgsl */`
struct HZ { vp: mat4x4f, cam: vec4f, p: vec4f }; // cam.w near ; p.x enabled, p.y inflate
@group(1) @binding(0) var<uniform> hz: HZ;
@group(1) @binding(1) var hzTex: texture_2d<f32>;
fn customCull(center: vec3f, radius: f32, mode: u32, layers: u32) -> bool {
  if (cullViewIndex != 0u || hz.p.x < 0.5 || radius > 150.0 || !cullOccludable || (layers & 136u) != 0u) { return true; }
  let r = radius * 1.15 + 0.5 + hz.p.y;
  let dist = distance(center, hz.cam.xyz);
  if (dist < r + 4.0) { return true; }
  var lo = vec2f(1e9); var hi = vec2f(-1e9); var zn = 0.0;
  for (var k = 0; k < 8; k++) {
    let o = vec3f(f32(k & 1), f32((k >> 1) & 1), f32((k >> 2) & 1)) * 2.0 - 1.0;
    let c = hz.vp * vec4f(center + o * r, 1.0);
    if (c.w <= hz.cam.w) { return true; }
    let n = c.xyz / c.w;
    lo = min(lo, n.xy); hi = max(hi, n.xy); zn = max(zn, n.z);
  }
  if (any(lo < vec2f(-0.98)) || any(hi > vec2f(0.98))) { return true; }
  let uv0 = vec2f(lo.x * 0.5 + 0.5, 0.5 - hi.y * 0.5); let uv1 = vec2f(hi.x * 0.5 + 0.5, 0.5 - lo.y * 0.5);
  let size = (uv1 - uv0) * vec2f(${W}.0, ${H}.0);
  let mip = i32(ceil(log2(max(max(size.x, size.y), 1.0))));
  if (mip >= ${MIPS}) { return true; }
  let md = vec2f(textureDimensions(hzTex, mip));
  let a = vec2i(clamp(uv0 * md, vec2f(0.0), md - 1.0)); let b = vec2i(clamp(uv1 * md, vec2f(0.0), md - 1.0));
  let far = min(min(textureLoad(hzTex, a, mip).r, textureLoad(hzTex, vec2i(b.x, a.y), mip).r), min(textureLoad(hzTex, vec2i(a.x, b.y), mip).r, textureLoad(hzTex, b, mip).r));
  return zn * 1.02 >= far;
}`;

export async function createHiZ(kit) {
  const { r, gpu, device } = kit; const g = { globals: false };
  if (r.scene.cullExtra) return null;
  const [k0, k1] = await Promise.all([kit.kernel('hiz0', K0, ['d', 'w:r32float'], g), kit.kernel('hiz1', K1, ['T', 'w:r32float'], g)]);
  if (!k0 || !k1) return null;
  const tex = kit.tex('hiz', W, H, 'r32float', { mips: MIPS });
  const mv = (i) => tex.createView({ baseMipLevel: i, mipLevelCount: 1 });
  const chain = []; for (let i = 1; i < MIPS; i++) chain.push({ bg: k1.bind(mv(i - 1), mv(i)), w: Math.max(1, W >> i), h: Math.max(1, H >> i) });
  const U = kit.ubo('hizU', 24);
  const bgl = layout(device, ['u', 'T']);
  const bg = gpu.bindGroup(bgl, [U.buf, tex.view]);
  if (!(await r.scene.setCullingExtension(CULL, bgl, () => bg))) return null;
  let valid = false, ver = -1, epoch = '', g0 = null, last = [0, 0, 0], lastF = [0, 0, -1];
  const vp = new Float32Array(16);
  const ep = () => r.scene.layoutVersion + ':' + (r.scene.occluderEpoch || 0) + ':' + r.mainView.mask;
  const api = {
    enabled: true,
    prepare(view, cam) {
      const p = cam.position, f = cam.forward;
      const mv_ = Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]);
      const turn = f[0] * lastF[0] + f[1] * lastF[1] + f[2] * lastF[2];
      const on = api.enabled && valid && !view.cut && ver === view.version && epoch === ep() && mv_ < 3 && turn > 0.995 && !r.debugMode;
      U.data.set(vp, 0); U.data.set([last[0], last[1], last[2], view.near, on ? 1 : 0, mv_ * 2, 0, 0], 16); U.upload();
      api.active = on;
    },
    build(enc, view, cam) {
      if (!api.enabled) { valid = false; return; }
      if (ver !== view.version) { ver = view.version; g0 = k0.bind(view.depthView, mv(0)); }
      const p = gpu.beginComputePass(enc, 'rx.hiz');
      k0.run(p, g0, W / 8, H / 8);
      for (const c of chain) k1.run(p, c.bg, groups(c.w), groups(c.h));
      p.end();
      epoch = ep(); vp.set(view.viewProj); last = [...cam.position]; lastF = cam.forward; valid = true;
    },
  };
  return api;
}
