// Half-resolution normal-oriented SSAO with depth-aware blur.
const COMMON = /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;
@group(1) @binding(1) var normT: texture_2d<f32>;
@group(1) @binding(2) var aoIn: texture_2d<f32>;
fn loadD(uv: vec2f) -> f32 { let dim = vec2f(textureDimensions(depthT)); return textureLoad(depthT, vec2i(clamp(uv * dim, vec2f(0), dim - 1)), 0); }
`;
const MAIN = COMMON + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let d = loadD(i.uv);
  if (d <= 0.0) { return vec4f(1.0); }
  let dim = vec2f(textureDimensions(normT));
  let nt = textureLoad(normT, vec2i(i.uv * dim), 0);
  if (nt.w < 0.0) { return vec4f(1.0); }
  let N = normalize(nt.xyz);
  let P = worldFromDepth(i.uv, d);
  let z = linearDepth(d);
  let radius = clamp(z * 0.06, 0.35, 6.0);
  let pxR = radius / (z * view.camFwd.w) * 0.5; // in uv (vertical)
  let asp = view.viewport.x / view.viewport.y;
  let rnd = ign(i.pos.xy);
  var occ = 0.0;
  let n = 12;
  for (var k = 0; k < n; k++) {
    let t = (f32(k) + rnd) / f32(n);
    let a = f32(k) * 2.39996 + rnd * 6.2831;
    let o = vec2f(cos(a) / asp, sin(a)) * pxR * (0.1 + t * t * 1.2 + t * 0.3);
    let uv2 = i.uv + o;
    let d2 = loadD(uv2);
    let S = worldFromDepth(uv2, d2);
    let v = S - P; let vv = dot(v, v);
    let f = max(radius * radius * 2.0 - vv, 0.0) / (radius * radius * 2.0);
    occ += max(dot(v, N) - 0.02 * radius - z * 0.0015, 0.0) / (vv + 0.01 * radius) * f * radius;
  }
  let ao = saturate1(1.0 - occ / f32(n) * 1.6);
  return vec4f(mix(ao, 1.0, smoothstep(600.0, 1500.0, z)), 0, 0, 1);
}`;
const BLUR = COMMON + /* wgsl */`
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(aoIn));
  let z = linearDepth(loadD(i.uv));
  var s = 0.0; var w = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let uv = i.uv + vec2f(f32(x), f32(y)) * ts;
    let z2 = linearDepth(loadD(uv));
    let ww = exp(-abs(z2 - z) / (z * 0.03 + 0.02)) * (1.0 - 0.15 * f32(abs(x) + abs(y)));
    s += textureSampleLevel(aoIn, linearClamp, uv, 0.0).r * ww; w += ww;
  } }
  return vec4f(s / max(w, 1e-4), 0, 0, 1);
}`;

export async function createAO(ctx) {
  const { gpu, renderer, device } = ctx;
  const F = GPUShaderStage.FRAGMENT;
  const bgl = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: F, texture: { sampleType: 'depth' } }, { binding: 1, visibility: F, texture: {} }, { binding: 2, visibility: F, texture: {} }] });
  const layout = renderer.createPipelineLayout(bgl);
  const lib = renderer.libraryWGSL({ lighting: false });
  const [pMain, pBlur] = await Promise.all([
    gpu.fullscreen('ssao', lib + MAIN, { format: 'r8unorm', layout }),
    gpu.fullscreen('ssaoBlur', lib + BLUR, { format: 'r8unorm', layout }),
  ]);
  if (!pMain || !pBlur) return null;
  const state = new Map();
  return {
    render(c) {
      let s = state.get(c.view);
      if (!s || s.ver !== c.view.version) {
        s?.a.destroy(); s?.b.destroy();
        const size = [Math.max(1, c.width >> 1), Math.max(1, c.height >> 1)];
        const mk = () => gpu.createTexture({ label: 'ao', size, format: 'r8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
        const a = mk(), b = mk(), av = a.createView(), bv = b.createView();
        s = { ver: c.view.version, a, b, av, bv, g1: gpu.bindGroup(bgl, [c.depthView, c.normalView, renderer.dummy.white]), g2: gpu.bindGroup(bgl, [c.depthView, c.normalView, av]) };
        state.set(c.view, s);
      }
      for (const [p, t, g] of [[pMain, s.av, s.g1], [pBlur, s.bv, s.g2]]) {
        const pass = gpu.beginRenderPass(c.encoder, 'ao', { colorAttachments: [{ view: t, loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(p); pass.setBindGroup(0, c.inputBG); pass.setBindGroup(1, g); pass.draw(3); pass.end();
      }
      return s.bv;
    },
  };
}
