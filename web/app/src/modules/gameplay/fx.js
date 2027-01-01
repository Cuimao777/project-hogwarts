// Screen-space helpers: fades and letterbox inside the rendered frame, and GPU depth picking.
import { clamp, v3 } from './util.js';

const FX = /* wgsl */`
@group(0) @binding(0) var<uniform> P: vec4f; // x darkness, y bar height (uv), z bar width (uv), w edge
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var m = 0.0;
  if (P.y > 0.0) { m = max(m, 1.0 - smoothstep(P.y - P.w, P.y, min(i.uv.y, 1.0 - i.uv.y))); }
  if (P.z > 0.0) { m = max(m, 1.0 - smoothstep(P.z - P.w, P.z, min(i.uv.x, 1.0 - i.uv.x))); }
  return vec4f(0.0, 0.0, 0.0, max(m, P.x));
}`;

const PICK = /* wgsl */`
@group(0) @binding(0) var depthTex: texture_depth_2d;
@group(0) @binding(1) var<uniform> at: vec4f;
@group(0) @binding(2) var<storage, read_write> outv: array<f32, 4>;
@compute @workgroup_size(1) fn main() {
  let dim = vec2i(textureDimensions(depthTex));
  let c = vec2i(at.xy * vec2f(dim));
  var best = 0.0; var sum = 0.0; var n = 0.0;
  for (var y = -2; y <= 2; y++) { for (var x = -2; x <= 2; x++) {
    let d = textureLoad(depthTex, clamp(c + vec2i(x, y) * 2, vec2i(0), dim - 1), 0);
    best = max(best, d);
    if (d > 0.0) { sum += d; n += 1.0; }
  } }
  outv[0] = textureLoad(depthTex, clamp(c, vec2i(0), dim - 1), 0);
  outv[1] = best; outv[2] = select(0.0, sum / max(n, 1.0), n > 0.0); outv[3] = n;
}`;

export function createFx(ctx) {
  const F = { fade: 1, aspect: 0, bars: 0, fx: null, loading: null, anim: null, picker: null };

  // Drawn after tonemapping so bars are truly black, exposure is untouched, and screenshots include them.
  function ensure() {
    if (F.loading) return F.loading;
    const g = ctx.gpu;
    F.loading = g.fullscreen('gameplay.frame', FX, { format: ctx.formats.output, source: ctx.id, blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }).then((pipe) => {
      if (!pipe) return null;
      const ubo = g.createBuffer({ label: 'gameplay.frame', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: ctx.id });
      const bg = g.bindGroup(pipe, [ubo]), arr = new Float32Array(4);
      F.fx = ctx.renderer.addPass({ name: 'gameplay.frame', stage: 'afterPost', order: 1000, owner: ctx.id, enabled: false, execute(c) {
        const a = c.width / c.height; let by = 0, bx = 0;
        if (F.aspect > 0) { if (F.aspect > a) by = (1 - a / F.aspect) / 2; else bx = (1 - F.aspect / a) / 2; }
        arr[0] = 1 - F.fade; arr[1] = by * F.bars; arr[2] = bx * F.bars; arr[3] = 1 / c.height;
        g.write(ubo, arr);
        const p = c.beginPass('gameplay.frame', { depth: null, target: c.outputView });
        p.setPipeline(pipe); p.setBindGroup(0, bg); p.draw(3); p.end();
      } });
      sync();
      return F.fx;
    }).catch(() => null);
    return F.loading;
  }
  function sync() { if (F.fx) F.fx.enabled = F.fade < 0.999 || F.bars > 0.001; }

  /** Fade to black, run fn, fade back. */
  function through(fn, out = 0.35, inn = 0.6) {
    if (F.anim?.fn) { const f = F.anim.fn; F.anim.fn = null; f(); }
    if (ctx.isCapture && !F.allowInCapture) { fn(); return; }
    ensure();
    F.anim = { fn, out, inn, phase: 'out' };
  }
  function cancel() { if (F.anim?.fn) { const f = F.anim.fn; F.anim.fn = null; f(); } F.anim = null; F.fade = 1; sync(); }
  function release(inn = 0.3) { F.anim = F.fade < 1 ? { fn: null, out: 0, inn, phase: 'in', wait: 0 } : null; sync(); }

  function update(dt) {
    const target = F.want ? 1 : 0;
    if (F.bars !== target) F.bars = ctx.isCapture ? target : clamp(F.bars + Math.sign(target - F.bars) * dt * 2.5, 0, 1);
    const A = F.anim; if (!A) return;
    if (A.phase === 'out') {
      F.fade = Math.max(0, F.fade - dt / Math.max(0.01, A.out));
      if (F.fade <= 0) { const f = A.fn; A.fn = null; A.phase = 'in'; A.wait = 2; try { f?.(); } catch (e) { console.warn('[gameplay]', e); } }
    } else if (A.wait > 0) A.wait--;
    else { F.fade = Math.min(1, F.fade + dt / Math.max(0.01, A.inn)); if (F.fade >= 1) F.anim = null; }
  }

  function setLetterbox(aspect) {
    F.want = aspect > 0;
    if (aspect > 0) { F.aspect = aspect; ensure(); }
    if (ctx.isCapture) F.bars = F.want ? 1 : 0;
    sync();
  }

  // ---- depth picking ----
  async function picker() {
    if (F.picker) return F.picker;
    F.picker = (async () => {
      const pipe = await ctx.gpu.compute('gameplay.pick', PICK, { source: ctx.id });
      if (!pipe) return null;
      const d = ctx.device;
      return { pipe, u: d.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }), o: d.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }) };
    })();
    return F.picker;
  }
  function rayDepth(u, v) {
    const cam = ctx.camera, { origin, dir } = cam.ray(u, v);
    const hit = ctx.collision.raycast(origin, dir, 6000);
    let t = hit ? hit.distance : Infinity;
    const wl = ctx.plan.waterLevel;
    if (dir[1] < -1e-4 && origin[1] > wl) { const tw = (wl - origin[1]) / dir[1]; if (tw < t && ctx.terrain.heightFast(origin[0] + dir[0] * tw, origin[2] + dir[2] * tw) < wl) t = tw; }
    return isFinite(t) ? t * v3.dot(dir, cam.forward) : Infinity;
  }
  /** View-space depth in metres at normalized screen coords, from the rendered depth buffer when possible. */
  async function depthAt(u, v) {
    const fallback = rayDepth(u, v);
    try {
      const k = await picker(), mv = ctx.renderer.mainView;
      if (!k || !mv?.depthView || !mv.rendered) return fallback;
      const d = ctx.device, rb = d.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      d.queue.writeBuffer(k.u, 0, new Float32Array([u, v, 0, 0]));
      const bg = ctx.gpu.bindGroup(k.pipe, [mv.depthView, k.u, k.o]);
      const enc = d.createCommandEncoder(), pass = enc.beginComputePass();
      pass.setPipeline(k.pipe); pass.setBindGroup(0, bg); pass.dispatchWorkgroups(1); pass.end();
      enc.copyBufferToBuffer(k.o, 0, rb, 0, 16);
      d.queue.submit([enc.finish()]);
      const near = mv.near;
      await rb.mapAsync(GPUMapMode.READ);
      const [c, best] = new Float32Array(rb.getMappedRange().slice(0));
      rb.unmap(); rb.destroy();
      const z = c > 0 ? c : best;
      if (z <= 1e-7) return fallback;
      let depth = near / z;
      // water usually writes no depth
      const { origin, dir } = ctx.camera.ray(u, v), wl = ctx.plan.waterLevel;
      if (dir[1] < -1e-4 && origin[1] > wl && !ctx.world.interiorRoom) {
        const tw = (wl - origin[1]) / dir[1], zw = tw * v3.dot(dir, ctx.camera.forward);
        if (zw < depth && ctx.terrain.heightFast(origin[0] + dir[0] * tw, origin[2] + dir[2] * tw) < wl) depth = zw;
      }
      return depth;
    } catch { return fallback; }
  }

  return {
    state: F, ensure, through, cancel, release, update(dt) { update(dt); sync(); }, setLetterbox, depthAt, rayDepth,
    setFade(v) { if (v < 0.999) ensure(); F.anim = null; F.fade = clamp(v, 0, 1); sync(); },
    get letterbox() { return F.want ? F.aspect : 0; },
  };
}
