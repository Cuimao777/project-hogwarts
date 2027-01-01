// Art-directed local atmosphere for cinematics: a drifting fog bank that can part on cue, lit by up to four
// practical lights. The global fog cannot be shaped per shot, so this supplements it inside a bounded volume.
const MARCH = /* wgsl */`
struct CB {
  box: vec4f,     // centre xyz, radius
  shape: vec4f,   // density, height, noise scale, erosion
  wind: vec4f,    // offset xyz, time
  amb: vec4f,     // rgb, top light
  sun: vec4f,     // dir, g
  sunC: vec4f,    // rgb, max dist
  clear: vec4f,   // clearing centre xyz, radius
  misc: vec4f,    // near fade, frame, floor y, reflect
  extra: vec4f,   // base fill, contrast, self shade, near start
  L: array<vec4f, 8>,
};
@group(1) @binding(0) var<uniform> cb: CB;
@group(1) @binding(1) var cbDepth: texture_depth_2d;

fn cbDens(p: vec3f, fine: bool) -> f32 {
  let h = p.y - cb.box.y;
  if (h > cb.shape.y * 1.4) { return 0.0; }
  let r = length(p.xz - cb.box.xz) / cb.box.w;
  if (r > 1.0) { return 0.0; }
  let q = (p - cb.wind.xyz) * cb.shape.z;
  let big = saturate1((tnoise(q.xz * 0.11).r - 0.5) * 2.6 + 0.5);
  let n1 = saturate1((tnoise3(q * vec3f(0.5, 0.9, 0.5)).r - 0.5) * 2.6 + 0.5);
  var n = big * 0.5 + n1 * 0.5;
  if (fine) { n += (tnoise3(q * vec3f(1.9, 3.0, 1.9) + vec3f(cb.wind.w * 0.01, 0.0, 0.0)).g - 0.5) * 0.9; }
  let top = cb.shape.y * (0.5 + 0.8 * big);
  let prof = (1.0 - smoothstep(top * 0.15, top, h));
  var d = saturate1((n - 0.2 - cb.shape.w) * cb.extra.y) ;
  d = (cb.extra.x + (1.0 - cb.extra.x) * d) * prof * (1.0 - smoothstep(0.6, 1.0, r));
  if (cb.clear.w > 0.0) { let c = length(p.xz - cb.clear.xz) / cb.clear.w; d *= smoothstep(0.45, 1.15, c + (n1 - 0.5) * 0.7); }
  return d * cb.shape.x;
}
fn cbLight(p: vec3f, rd: vec3f, shade: bool) -> vec3f {
  let hk = saturate1((p.y - cb.box.y) / cb.shape.y);
  let mu = dot(rd, cb.sun.xyz); let g = cb.sun.w;
  let ph = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.25;
  var sh = 1.0;
  if (shade && cb.extra.z > 0.0) { sh = exp(-cbDens(p + cb.sun.xyz * 9.0 + vec3f(0.0, 2.0, 0.0), false) * cb.extra.z); }
  var c = cb.amb.rgb * mix(0.55, 1.0 + cb.amb.w, hk) * mix(0.7, 1.0, sh) + cb.sunC.rgb * (0.15 + ph) * mix(0.4, 1.0, hk) * sh;
  for (var i = 0; i < 4; i++) {
    let l = cb.L[i * 2];
    if (l.w > 0.0) { let d = length(l.xyz - p); let a = saturate1(1.0 - d / l.w); c += cb.L[i * 2 + 1].rgb * a * a / (1.0 + d * d * 0.35); }
  }
  return c;
}
fn cbMarch(ro: vec3f, rd: vec3f, tmax: f32, tbase: f32, steps: i32, jit: f32, shade: bool) -> vec4f {
  // clip to the slab
  let y0 = cb.box.y - 1.0; let y1 = cb.box.y + cb.shape.y * 1.4;
  var t0 = 0.0; var t1 = min(tmax, cb.sunC.w);
  if (abs(rd.y) > 1e-4) { let a = (y0 - ro.y) / rd.y; let b = (y1 - ro.y) / rd.y; t0 = max(t0, min(a, b)); t1 = min(t1, max(a, b)); }
  else if (ro.y < y0 || ro.y > y1) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  // clip to the bounding cylinder
  let oc = ro.xz - cb.box.xz; let A = dot(rd.xz, rd.xz);
  if (A > 1e-6) { let B = dot(oc, rd.xz); let Cc = dot(oc, oc) - cb.box.w * cb.box.w; let D = B * B - A * Cc; if (D < 0.0) { return vec4f(0.0, 0.0, 0.0, 1.0); } let s = sqrt(D); t0 = max(t0, (-B - s) / A); t1 = min(t1, (-B + s) / A); }
  t0 = max(t0, cb.extra.w - tbase);
  if (t1 <= t0) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  var T = 1.0; var acc = vec3f(0.0);
  let span = t1 - t0;
  var prev = t0;
  for (var i = 0; i < steps; i++) {
    let u = (f32(i) + 1.0) / f32(steps);
    let tn = t0 + span * u * (0.35 + 0.65 * u);
    let dt = tn - prev; let t = prev + dt * jit; prev = tn;
    let p = ro + rd * t;
    let tt = t + tbase;
    let d = cbDens(p, tt < 160.0) * smoothstep(cb.extra.w, cb.extra.w + cb.misc.x, tt);
    if (d > 1e-5) { let a = exp(-d * dt); acc += T * (1.0 - a) * cbLight(p, rd, shade); T *= a; if (T < 0.004) { T = 0.0; break; } }
  }
  return vec4f(acc, T);
}
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let dim = vec2f(textureDimensions(cbDepth));
  let z = textureLoad(cbDepth, vec2i(i.uv * dim), 0);
  let ro = view.camPos.xyz; let rd = viewRay(i.uv);
  var tmax = select(linearDepth(z) / max(dot(rd, view.camFwd.xyz), 1e-3), 1e5, z <= 0.0);
  var hitW = false;
  if (cb.misc.w > 0.0 && rd.y < -1e-4 && ro.y > cb.misc.z) { let tw = (cb.misc.z - ro.y) / rd.y; if (tw < tmax * 1.15 + 0.5) { tmax = min(tw, tmax); hitW = true; } }
  let jit = fract(ign(i.pos.xy) + cb.misc.y * 0.618034);
  var r = cbMarch(ro, rd, tmax, 0.0, 40, jit, true);
  if (hitW && r.a > 0.05) {
    let rr = vec3f(rd.x, -rd.y, rd.z);
    let m = cbMarch(ro + rd * tmax + vec3f(0.0, 0.05, 0.0), rr, 300.0, tmax, 18, jit, false);
    let F = (0.02 + 0.98 * pow(1.0 - saturate1(-rd.y), 5.0));
    // glitter is stretched down the surface, so occlude reflections a little more firmly than Fresnel alone
    let k = saturate1(F * 1.5 + 0.2) * cb.misc.w;
    r = vec4f(r.rgb + r.a * m.rgb * k * 0.75, r.a * mix(1.0, m.a, k));
  }
  return vec4f(r.rgb, 1.0 - r.a);
}`;
const COMP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(src));
  return (textureSampleLevel(src, smp, i.uv + px * vec2f(0.6, 0.6), 0.0) + textureSampleLevel(src, smp, i.uv + px * vec2f(-0.6, 0.6), 0.0)
        + textureSampleLevel(src, smp, i.uv + px * vec2f(0.6, -0.6), 0.0) + textureSampleLevel(src, smp, i.uv + px * vec2f(-0.6, -0.6), 0.0)) * 0.25;
}`;

export function createAtmos(ctx) {
  const g = ctx.gpu, r = ctx.renderer;
  const A = { bank: null, pass: null, loading: null, t: 0 };
  const U = new Float32Array(68);
  function ensure() {
    if (A.loading) return A.loading;
    A.loading = (async () => {
      const F = GPUShaderStage.FRAGMENT;
      const bgl = ctx.device.createBindGroupLayout({ entries: [{ binding: 0, visibility: F, buffer: {} }, { binding: 1, visibility: F, texture: { sampleType: 'depth' } }] });
      const [pm, pc] = await Promise.all([
        g.fullscreen('cinema.fogbank', r.libraryWGSL({ lighting: false }) + MARCH, { layout: r.createPipelineLayout(bgl), source: ctx.id }),
        g.fullscreen('cinema.fogcomp', COMP, { blend: ctx.BLEND.premult, source: ctx.id }),
      ]);
      if (!pm || !pc) return null;
      const ubo = g.createBuffer({ label: 'cinema.fogbank', size: 272, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, tag: ctx.id });
      let T = null, frame = 0;
      A.pass = r.addPass({ name: 'cinema.fogbank', stage: 'afterTransparent', order: 950, owner: ctx.id, enabled: !!A.bank, execute(c) {
        const b = A.bank; if (!b || r.debugMode) return;
        const w = Math.max(8, c.width >> 1), h = Math.max(8, c.height >> 1);
        if (!T || T.w !== w || T.h !== h || T.depth !== c.depthView) {
          T?.tex.destroy();
          const tex = g.createTexture({ label: 'cinema.fogbank', size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, tag: ctx.id });
          const v = tex.createView();
          T = { w, h, tex, v, depth: c.depthView, m: g.bindGroup(bgl, [ubo, c.depthView]), c: g.bindGroup(pc, [v, g.samplers.linear]) };
        }
        const E = ctx.world.env, X = E.rx, t = b.t ?? A.t;
        const k = b.gain ?? 1;
        const tint = b.tint || [1, 1, 1];
        const amb = b.color || (X ? X.fogAmb : E.fogColor).map((v, i) => v * k * tint[i]);
        const sd = b.sunDir || E.lightDir, sc = b.sunColor || E.lightColor.map((v) => v * (b.sunGain ?? 0.5));
        const wind = b.wind || [1.5, 0.1, 0.6];
        U.fill(0);
        U.set([b.center[0], b.center[1], b.center[2], b.radius ?? 300, b.density ?? 0.05, b.height ?? 12, b.scale ?? 0.02, b.erosion ?? 0,
          wind[0] * t + (b.seed || 0) * 37, wind[1] * t, wind[2] * t, t, amb[0], amb[1], amb[2], b.top ?? 0.6,
          sd[0], sd[1], sd[2], b.g ?? 0.6, sc[0], sc[1], sc[2], b.range ?? 600,
          ...(b.clear || [0, 0, 0, 0]), Math.max(0.01, b.near ?? 3), frame++ % 64, b.floor ?? 0, b.reflect ?? 0]);
        U.set([b.fill ?? 0, b.contrast ?? 2.4, b.shade ?? 0, b.start ?? 0], 32);
        (b.lights || []).slice(0, 4).forEach((l, i) => { if (l?.position) U.set([...l.position, l.radius ?? 12, ...(l.color || [1, 0.6, 0.3]).map((v) => v * (l.intensity ?? 1)), 0], 36 + i * 8); });
        g.write(ubo, U);
        let p = c.encoder.beginRenderPass({ colorAttachments: [{ view: T.v, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
        p.setPipeline(pm); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, T.m); p.draw(3); p.end();
        p = c.beginPass('cinema.fogbank', { depth: null });
        p.setPipeline(pc); p.setBindGroup(0, T.c); p.draw(3); p.end();
      } });
      return A.pass;
    })().catch((e) => { console.warn('[cinema] fog bank unavailable:', e?.message || e); return null; });
    return A.loading;
  }
  return Object.assign(A, {
    ensure,
    set(b) { A.bank = b; if (b) ensure(); if (A.pass) A.pass.enabled = !!b; return b; },
    dispose() { A.pass?.remove(); },
  });
}
