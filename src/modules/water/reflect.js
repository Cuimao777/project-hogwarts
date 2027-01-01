// Secondary view for the lake: planar reflection above water, upward refraction view below.
// Also builds the mip chain and the vertically smeared highlight layer used for glitter.
import { m4, v3, clamp, DEG } from '../../engine/math.js';
import { bgl, ubuf } from './util.js';
import { DOME_WGSL, createRefractPlanner } from './refract.js';

const MIPS = 6, DOME = 1536, DOME_MIPS = 6;

const PRE = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> P: vec4f; // x exposure, y threshold, z streak length (uv), w near
// for the upward view: the glow of sun or moon is laid into open sky only
struct Glow { inv: mat4x4f, dir: vec4f, col: vec4f }; // dir.w = luminance cap (0 when unused)
@group(0) @binding(5) var<uniform> G: Glow;
@group(0) @binding(3) var dep: texture_depth_2d;
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO { var o: VO; let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); o.pos = vec4f(p * 2.0 - 1.0, 0.0, 1.0); o.uv = vec2f(p.x, 1.0 - p.y); return o; }
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
struct O2 { @location(0) c: vec4f, @location(1) h: vec4f };
@fragment fn fsCopy(i: VO) -> O2 {
  let dim = vec2f(textureDimensions(src));
  let px = vec2i(i.pos.xy);
  var c = textureLoad(src, px, 0).rgb;
  c = clamp(c, vec3f(0.0), vec3f(4000.0));
  let d = textureLoad(dep, px, 0);
  // alpha carries linear distance-ish info for cheap lookups: log depth
  let z = select(60000.0, min(P.w / max(d, 1e-9), 60000.0), d > 0.0);
  var o: O2;
  let lim = 60.0 / P.x;
  let l = lum(c);
  var cc = c * min(1.0, lim / max(l, 1e-5));
  if (G.dir.w > 0.0) {
    cc = cc / (1.0 + lum(cc) / G.dir.w);
    if (d <= 0.0) {
      let w = G.inv * vec4f(i.uv.x * 2.0 - 1.0, 1.0 - i.uv.y * 2.0, 0.5, 1.0);
      let sd = max(dot(normalize(w.xyz / w.w), G.dir.xyz), 0.0);
      cc += G.col.rgb * (pow(sd, 400.0) * 3.0 + pow(sd, 30.0) * 0.15);
    }
  }
  o.c = vec4f(cc, z * 0.1);
  // highlight extraction in exposed units
  let e = l * P.x;
  // at night warm lamplight counts for more than moonlit stone or sky
  let nightK = 1.0 - smoothstep(0.3, 1.5, P.y);
  let warm = saturate((c.r - c.b) / max(c.r, 1e-4) * 2.2) * select(0.0, 1.0, d > 0.0);
  let th = P.y * mix(1.0, 0.3, warm * nightK);
  let k = max(e - th, 0.0) / max(e, 1e-5);
  o.h = vec4f(min(c * k * (1.0 + warm * nightK * 1.1), vec3f(12.0 / P.x)), 1.0);
  return o;
}
@fragment fn fsDown(i: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src));
  return (textureSampleLevel(src, smp, i.uv + t * vec2f(-0.5, -0.5), 0.0) + textureSampleLevel(src, smp, i.uv + t * vec2f(0.5, -0.5), 0.0)
        + textureSampleLevel(src, smp, i.uv + t * vec2f(-0.5, 0.5), 0.0) + textureSampleLevel(src, smp, i.uv + t * vec2f(0.5, 0.5), 0.0)) * 0.25;
}
// highlight downsample that keeps pin-point windows alive
@fragment fn fsDownH(i: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src));
  let a = textureSampleLevel(src, smp, i.uv + t * vec2f(-0.5, -0.5), 0.0); let b = textureSampleLevel(src, smp, i.uv + t * vec2f(0.5, -0.5), 0.0);
  let c = textureSampleLevel(src, smp, i.uv + t * vec2f(-0.5, 0.5), 0.0); let d = textureSampleLevel(src, smp, i.uv + t * vec2f(0.5, 0.5), 0.0);
  return mix((a + b + c + d) * 0.25, max(max(a, b), max(c, d)), 0.3);
}
// separable exponential smear along v; taps wander sideways in proportion to their reach,
// so each source fans out into a soft spindle
@fragment fn fsStreak(i: VO) -> @location(0) vec4f {
  var acc = vec3f(0.0); var ws = 0.0;
  let n = 24;
  let spread = P.y;
  for (var k = -n; k <= n; k++) {
    let x = f32(k) / f32(n);
    let w = exp(-abs(x) * 3.0);
    let j = fract(f32(k + n) * 0.618034) * 2.0 - 1.0;
    let o = vec2f(j * abs(x) * spread, x * P.z);
    acc += textureSampleLevel(src, smp, i.uv + o, 0.0).rgb * w; ws += w;
  }
  return vec4f(acc / ws, 1.0);
}
${DOME_WGSL}
@group(0) @binding(4) var<uniform> DVP: mat4x4f;
@fragment fn fsDome(i: VO) -> @location(0) vec4f {
  let d = domeDir(i.uv);
  let c = DVP * vec4f(d, 0.0);
  if (c.w <= 1e-4) { discard; }
  let n = c.xy / c.w; let uv = vec2f(n.x * 0.5 + 0.5, 0.5 - n.y * 0.5);
  let e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
  if (e <= 0.0) { discard; }
  let a = smoothstep(0.0, 0.06, e);
  return vec4f(textureSampleLevel(src, smp, uv, 0.0).rgb * a, a);
}`;

export async function createReflection(ctx, level) {
  const { gpu, device, renderer } = ctx;
  const L = ctx.LAYERS;
  const mask = (0xffffffff & ~(L.hidden | L.portalOnly | L.noReflect | L.interior)) >>> 0;
  const R = { mode: 0, want: 0, scale: 0.5, stretch: 1.25, refr: null, planner: createRefractPlanner() };

  const view = renderer.createView({
    name: 'lakeReflection', kind: 'reflection', scale: R.scale, layers: mask, lodScale: 2.5, clipPlane: [0, 1, 0, -level + 0.05],
    features: { water: false, particles: true, transparent: true },
    enabled: (cam) => { R.decide?.(cam); return R.want !== 0; },
    update: (v, cam) => {
      R.mode = R.want;
      if (R.mode === 1) {
        const M = m4.create(); M[5] = -1; M[13] = 2 * level;
        const V = m4.multiply(cam.view, M);
        const P = cam.proj.slice(); P[0] = -P[0] / 1.06; P[5] = P[5] / R.stretch;
        v.setMatrices(V, P, [cam.position[0], 2 * level - cam.position[1], cam.position[2]], cam.near);
        v.clipPlane = [0, 1, 0, -(level - 0.3)];
        v.lodScale = R.lod || 2.5;
        v.mask = R.inside ? (mask | L.interior) >>> 0 : mask;
      } else {
        const q = R.refr;
        const V = m4.lookAt(q.eye, v3.add(q.eye, q.dir), q.up);
        const P = m4.perspectiveReversedInf(q.fov * DEG, v.width / v.height, 0.1);
        v.setMatrices(V, P, q.eye, 0.1);
        v.clipPlane = [0, 1, 0, -(level - 0.2)];
        v.lodScale = q.tiled ? 2.5 : 2; v.mask = mask;
      }
    },
  });
  view.planeY = level;
  R.view = view;

  const F = GPUShaderStage.FRAGMENT;
  const L1 = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: F, texture: {} }, { binding: 1, visibility: F, sampler: {} }, { binding: 2, visibility: F, buffer: { type: 'uniform' } },
    { binding: 3, visibility: F, texture: { sampleType: 'depth' } }, { binding: 5, visibility: F, buffer: { type: 'uniform' } }] }), L2 = bgl(device, ['t', 'smp', 'u'], F);
  const { module, ok } = gpu.shader(PRE, 'water.reflPre');
  if (!(await ok)) throw new Error('reflPre');
  const mk = (lay, entry, n = 1) => gpu.renderPipeline({ label: 'water.' + entry, layout: device.createPipelineLayout({ bindGroupLayouts: [lay] }), vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: entry, targets: Array(n).fill({ format: 'rgba16float' }) } });
  const L3 = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: F, texture: {} }, { binding: 1, visibility: F, sampler: {} }, { binding: 4, visibility: F, buffer: { type: 'uniform' } }] });
  const [pCopy, pDown, pStreak, pDownH, pDome] = await Promise.all([mk(L1, 'fsCopy', 2), mk(L2, 'fsDown'), mk(L2, 'fsStreak'), mk(L2, 'fsDownH'),
    gpu.renderPipeline({ label: 'water.fsDome', layout: device.createPipelineLayout({ bindGroupLayouts: [L3] }), vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fsDome', targets: [{ format: 'rgba16float', blend: ctx.BLEND.premult }] } })]);
  const u = ubuf(gpu, 'reflPre', 16), u2 = ubuf(gpu, 'reflPre2', 16), u3 = ubuf(gpu, 'reflPre3', 16), uD = ubuf(gpu, 'domeVP', 64), uG = ubuf(gpu, 'reflGlow', 96), gd = new Float32Array(24), gv = m4.create();
  R.glow = { dir: [0, 1, 0], col: [0, 0, 0], cap: 1 };
  // dome cache of the world above, filled from successive refraction views
  const dome = gpu.createTexture({ label: 'water.dome', size: [DOME, DOME], format: 'rgba16float', mipLevelCount: DOME_MIPS, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const dmv = (m) => dome.createView({ baseMipLevel: m, mipLevelCount: 1 });
  const domeSteps = []; for (let m = 1; m < DOME_MIPS; m++) domeSteps.push([pDown, dmv(m), gpu.bindGroup(L2, [dmv(m - 1), gpu.samplers.linear, u])]);
  const dome0 = dmv(0), dvp = new Float32Array(16);
  R.dome = dome.createView(); R.domeClear = true;
  const pd = new Float32Array(4), pd2 = new Float32Array(4);
  let S = null;

  function ensure() {
    if (S && S.ver === view.version) return S;
    if (S) for (const t of S.texs) t.destroy();
    const w = view.width, h = view.height, U = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
    const mips = Math.min(MIPS, Math.floor(Math.log2(Math.min(w, h))));
    const c = gpu.createTexture({ label: 'water.reflMip', size: [w, h], format: 'rgba16float', mipLevelCount: mips, usage: U });
    const hi = gpu.createTexture({ label: 'water.reflHi', size: [w, h], format: 'rgba16float', mipLevelCount: 3, usage: U });
    const hw = Math.max(1, w >> 2), hh = Math.max(1, h >> 2);
    const s1 = gpu.createTexture({ label: 'water.streak1', size: [hw, hh], format: 'rgba16float', usage: U });
    const s2 = gpu.createTexture({ label: 'water.streak2', size: [hw, hh], format: 'rgba16float', usage: U });
    const mv = (t, m) => t.createView({ baseMipLevel: m, mipLevelCount: 1 });
    const smp = gpu.samplers.linear;
    const steps = [];
    for (let m = 1; m < mips; m++) steps.push([pDown, mv(c, m), gpu.bindGroup(L2, [mv(c, m - 1), smp, u])]);
    const hsteps = [];
    for (let m = 1; m < 3; m++) hsteps.push([pDownH, mv(hi, m), gpu.bindGroup(L2, [mv(hi, m - 1), smp, u])]);
    hsteps.push([pStreak, s1.createView(), gpu.bindGroup(L2, [mv(hi, 2), smp, u3])]);
    hsteps.push([pStreak, s2.createView(), gpu.bindGroup(L2, [s1.createView(), smp, u2])]);
    S = { ver: view.version, texs: [c, hi, s1, s2], domeBG: gpu.bindGroup(L3, { 0: c.createView(), 1: smp, 4: uD }), mips, c0: mv(c, 0), h0: mv(hi, 0), copyBG: gpu.bindGroup(L1, { 0: view.colorView, 1: smp, 2: u, 3: view.depthView, 5: uG }), steps, hsteps, view: c.createView(), streak: s2.createView() };
    R.version = (R.version || 0) + 1;
    return S;
  }
  R.ensure = ensure;
  R.process = (enc, exposure, night, streakLen, doStreak) => {
    const s = ensure();
    pd[0] = exposure; pd[1] = 0.25 + (1 - night) * 1.6; pd[2] = streakLen * 0.15; pd[3] = view.near;
    pd2.set(pd); pd2[2] = streakLen; pd2[1] = streakLen * 0.09;
    gpu.write(u, pd); gpu.write(u2, pd2);
    pd2[2] = pd[2]; pd2[1] = 0.004; gpu.write(u3, pd2);
    if (doStreak) gd[19] = 0;
    else {
      // inverse of the rotation-only view projection
      gv.set(view.view); gv[12] = gv[13] = gv[14] = 0;
      gd.set(m4.invert(m4.multiply(view.proj, gv)));
      gd.set([R.glow.dir[0], R.glow.dir[1], R.glow.dir[2], R.glow.cap], 16); gd.set(R.glow.col, 20);
    }
    gpu.write(uG, gd);
    let p = gpu.beginRenderPass(enc, 'water.reflPre', { colorAttachments: [{ view: s.c0, loadOp: 'clear', storeOp: 'store' }, { view: s.h0, loadOp: 'clear', storeOp: 'store' }] });
    p.setPipeline(pCopy); p.setBindGroup(0, s.copyBG); p.draw(3); p.end();
    const run = (list) => { for (const [pp, v, bg] of list) { p = enc.beginRenderPass({ colorAttachments: [{ view: v, loadOp: 'clear', storeOp: 'store' }] }); p.setPipeline(pp); p.setBindGroup(0, bg); p.draw(3); p.end(); } };
    run(s.steps);
    if (doStreak) run(s.hsteps);
    else {
      if (R.planner.reset) { R.planner.reset = false; R.domeClear = true; }
      dvp.set(view.viewProj); gpu.write(uD, dvp);
      p = enc.beginRenderPass({ colorAttachments: [{ view: dome0, loadOp: R.domeClear ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
      p.setPipeline(pDome); p.setBindGroup(0, s.domeBG); p.draw(3); p.end();
      R.domeClear = false;
      run(domeSteps);
    }
  };
  R.setScale = (sc) => { if (Math.abs(sc - view.scale) < 0.01) return; view.scale = sc; renderer._sizeView(view); };
  ensure();
  return R;
}
