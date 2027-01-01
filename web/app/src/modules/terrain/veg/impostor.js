// Bakes multi-view impostors of each tree variant on the GPU.
import { VERTEX_LAYOUT } from '../../../engine/geometry.js';
import { genMips } from '../util.js';
import { LEAF, BARE } from './leafTex.js';

export const IMP_VIEWS = 8, IMP_CELL = 128, IMP_COLS = 3; // 3x3: 8 azimuths + top

const BAKE = /* wgsl */`
struct U { right: vec4f, up: vec4f, fwd: vec4f, center: vec4f }; // center.w = radius ; right.w = mode
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var leafTex: texture_2d_array<f32>;
@group(0) @binding(2) var smp: sampler;
struct VI { @location(0) pos: vec3f, @location(2) n: vec3f, @location(3) ex: vec4f, @location(4) uv: vec2f, @location(5) col: vec4f, @location(9) user: vec2f };
struct VO { @builtin(position) p: vec4f, @location(0) n: vec3f, @location(1) uv: vec2f, @location(2) d: vec4f };
@vertex fn vs(v: VI) -> VO {
  var o: VO; let q = v.pos - u.center.xyz;
  o.p = vec4f(dot(q, u.right.xyz) / u.center.w, dot(q, u.up.xyz) / u.center.w, 0.5 - dot(q, u.fwd.xyz) / u.center.w * 0.5, 1.0);
  o.n = v.n; o.uv = v.uv; o.d = vec4f(v.ex.x, v.col.r, v.user.x, abs(v.user.y));
  return o;
}
struct FO { @location(0) a: vec4f, @location(1) b: vec4f };
fn twigL(l: i32) -> i32 { switch l { ${Object.entries(BARE).map(([a, b]) => 'case ' + LEAF[a] + ': { return ' + LEAF[b] + '; }').join(' ')} default: { return ${LEAF.TWIG}; } } }
@fragment fn fs(i: VO) -> FO {
  var o: FO; let l = i32(round(i.d.z)); let n = normalize(i.n) * 0.5 + 0.5;
  let bare = u.right.w > 0.5;
  if (l < 0) { o.a = vec4f(0.4, i.d.x * 0.45, 0.5, 1.0); o.b = vec4f(n, 1.0); return o; }
  let lod = clamp(log2(2.0 * u.center.w / 128.0 * 512.0 / max(i.d.w, 0.25)), 0.0, 6.0);
  if (bare) {
    if (l == ${LEAF.HANGING}) { discard; }
    let t = textureSampleLevel(leafTex, smp, i.uv, select(twigL(l), l, l == ${LEAF.TWIG}), lod);
    if (t.a < 0.62) { discard; }
    o.a = vec4f(0.3, 0.0, 0.5, 1.0); o.b = vec4f(n, 1.0); return o;
  }
  let t = textureSampleLevel(leafTex, smp, i.uv, l, lod);
  if (t.a < 0.5) { discard; }
  let wood = select(0.0, 1.0, (t.b > 0.3 && t.b < 0.7) || l == ${LEAF.HANGING});
  o.a = vec4f(clamp((0.4 + t.r * 1.1) * 0.5, 0.0, 1.0) , (1.0 - wood) * (0.5 + 0.5 * i.d.x) + wood * 0.0, i.d.y, 1.0);
  if (wood > 0.5) { o.a.g = i.d.x * 0.45; }
  o.b = vec4f(n, 1.0);
  return o;
}`;

/** variants: [{geo, center, radius, deciduous}] */
export async function bakeImpostors(gpu, leafView, variants) {
  const S = IMP_CELL * 4, n = variants.length; // 512 atlas, 3x3 used + spare
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
  const mk = (label) => gpu.createTexture({ label, size: [S, S, n], format: 'rgba8unorm', mipLevelCount: 5, usage });
  const A = mk('land.impA'), B = mk('land.impB'), D = mk('land.impBare');
  const depth = gpu.createTexture({ size: [S, S], format: 'depth32float', usage: GPUTextureUsage.RENDER_ATTACHMENT });
  const { module, ok } = gpu.shader(BAKE, 'land.impBake');
  if (!(await ok)) throw new Error('impostor bake shader');
  const attrs = VERTEX_LAYOUT.attributes.filter((a) => [0, 2, 3, 4, 5, 9].includes(a.shaderLocation));
  const pipe = await gpu.renderPipeline({ label: 'land.impBake', layout: 'auto', vertex: { module, entryPoint: 'vs', buffers: [{ arrayStride: 64, attributes: attrs }] },
    fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }] }, primitive: { cullMode: 'none' },
    depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less' } });
  const nv = IMP_VIEWS + 1, stride = 256;
  const data = new Float32Array((n * nv * 2 * stride) / 4);
  const views = [];
  for (let k = 0; k < nv; k++) {
    if (k < IMP_VIEWS) { const a = (k / IMP_VIEWS) * Math.PI * 2, e = 0.12; const f = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]; const r = [Math.cos(a), 0, -Math.sin(a)]; const up = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; views.push({ f, r, up }); }
    else views.push({ f: [0, 1, 0], r: [1, 0, 0], up: [0, 0, -1] });
  }
  variants.forEach((v, i) => views.forEach((w, k) => { for (let m = 0; m < 2; m++) data.set([...w.r, m, ...w.up, 0, ...w.f, 0, ...v.center, v.radius], ((i * nv + k) * 2 + m) * 64); }));
  const ub = gpu.createBuffer({ data, usage: GPUBufferUsage.UNIFORM });
  const dev = gpu.device, dv = depth.createView();
  const tmpB = gpu.createTexture({ size: [S, S], format: 'rgba8unorm', usage });
  let enc = dev.createCommandEncoder();
  const trash = [ub, depth, tmpB];
  variants.forEach((v, i) => {
    const vb = gpu.createBuffer({ data: new Uint8Array(v.geo.vertices), usage: GPUBufferUsage.VERTEX });
    const ib = gpu.createBuffer({ data: v.geo.indices, usage: GPUBufferUsage.INDEX });
    trash.push(vb, ib);
    for (let m = 0; m < (v.deciduous ? 2 : 1); m++) {
      const tv = (t) => t.createView({ dimension: '2d', baseArrayLayer: i, arrayLayerCount: 1, mipLevelCount: 1 });
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: m ? tv(D) : tv(A), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }, { view: m ? tmpB.createView() : tv(B), loadOp: 'clear', storeOp: 'store', clearValue: [0.5, 1, 0.5, 0] }],
        depthStencilAttachment: { view: dv, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
      pass.setPipeline(pipe); pass.setVertexBuffer(0, vb); pass.setIndexBuffer(ib, 'uint32');
      for (let k = 0; k < nv; k++) {
        const x = (k % 4) * IMP_CELL, y = Math.floor(k / 4) * IMP_CELL;
        pass.setViewport(x, y, IMP_CELL, IMP_CELL, 0, 1);
        pass.setBindGroup(0, dev.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: ub, offset: ((i * nv + k) * 2 + m) * stride, size: 64 } }, { binding: 1, resource: leafView }, { binding: 2, resource: gpu.samplers.linear }] }));
        pass.drawIndexed(v.geo.indices.length);
      }
      pass.end();
    }
    if (i % 8 === 7) { dev.queue.submit([enc.finish()]); enc = dev.createCommandEncoder(); }
  });
  dev.queue.submit([enc.finish()]);
  await Promise.all([genMips(gpu, A, 'rgba8unorm', 'cutout'), genMips(gpu, B, 'rgba8unorm', 'cutout'), genMips(gpu, D, 'rgba8unorm', 'cutout')]);
  trash.forEach((t) => t.destroy());
  const view = (t) => t.createView({ dimension: '2d-array' });
  return { A: view(A), B: view(B), D: view(D) };
}
