// Lets the submerged squid read through the lake surface, where absorption and Fresnel reflection
// would otherwise hide it. The shape comes from the real rendered body (its depth and normals,
// captured before the water is drawn) together with a soft volume built in world space from the
// simulated body and arms. Both are seen along the same straight ray the water uses, so the
// result stays registered with the mesh from any viewpoint.
const NCAP = 128, MASK = 256, EXT = 64; // half extent of the field in metres
const NU = 10;

const MASK_WGSL = /* wgsl */`
@group(0) @binding(0) var<storage, read> caps: array<vec4f>;
// caps[0] = (count, falloff depth, softness, clear depth); then per capsule a=(x,z,r,depth of axis) b=(...)
// out: r soft coverage, g axis depth, b wide halo, a half thickness
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let p = (i.uv * 2.0 - 1.0) * ${EXT}.0;
  let n = i32(caps[0].x); let fall = caps[0].y; let softK = caps[0].z; let d0 = caps[0].w;
  var cov = 0.0; var dsum = 0.0; var tsum = 0.0; var wsum = 0.0; var wide = 0.0;
  for (var k = 0; k < n; k++) {
    let a = caps[1 + k * 2]; let b = caps[2 + k * 2];
    let pa = p - a.xy; let ba = b.xy - a.xy;
    let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-4), 0.0, 1.0);
    let r = mix(a.z, b.z, h);
    let dep = mix(a.w, b.w, h);
    let l = length(pa - ba * h);
    let below = max(dep - r - d0, 0.0);
    let s = (0.7 + below * 0.3) * softK + r * 0.3;
    let e = (l - r) / s;
    let c = exp(-max(e + 0.8, 0.0) * max(e + 0.8, 0.0) * 0.9);
    cov = max(cov, c);
    let vis = exp(-below / fall);
    // shallower parts win where parts overlap
    let w = c * c * (0.05 + vis) + exp(-max(l - r, 0.0) / 4.0) * 0.002;
    dsum += dep * w; tsum += (r + s * 0.5) * w; wsum += w;
    wide = max(wide, exp(-max(l - r, 0.0) / 10.0) * (0.3 + 0.7 * vis) * min(1.0, r / 3.0 + 0.25));
  }
  let edge = 1.0 - smoothstep(${EXT}.0 * 0.7, ${EXT}.0 * 0.97, max(abs(p.x), abs(p.y)));
  let iw = 1.0 / max(wsum, 1e-6);
  return vec4f(cov * edge, select(30.0, dsum * iw, wsum > 1e-6), wide * edge, select(1.0, tsum * iw, wsum > 1e-6));
}`;

const COMMON = /* wgsl */`
struct SqU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, f: vec4f, g: vec4f, h: vec4f, i: vec4f, j: vec4f };
// a: field centre xz, strength, level      b: body centre xz, heading xz
// c: axis depth, half length, half width, time   d: darkness, glow, night, disturbance
// e: speed, shadow amount, swell amount, volume gain   f: arm hint xz, radius, strength
// g: falloff depth, clear depth, blur (m), mesh gain   h: tint rgb, form light
// i: staged legibility, veil scale, diffuse scale, wobble scale   j: arm reach (m), arm fade, slab half height, murk scale
@group(1) @binding(0) var<uniform> U: SqU;
@group(1) @binding(1) var sqMask: texture_2d<f32>;
fn sqSample(p: vec2f) -> vec4f {
  let uv = (p - U.a.xy) / ${EXT}.0 * 0.5 + 0.5;
  if (any(uv < vec2f(0.0)) || any(uv > vec2f(1.0))) { return vec4f(0.0, 30.0, 0.0, 1.0); }
  return textureSampleLevel(sqMask, linearClamp, uv, 0.0);
}
fn sqVis(dep: f32) -> f32 { return exp(-max(dep - U.g.y, 0.0) / U.g.x); }
// staged look: the trailing arms dissolve toward their tips and the nose softens a little
fn sqReach(p: vec2f) -> f32 {
  if (U.i.x <= 0.0) { return 1.0; }
  let r = p - U.b.xy;
  let x = dot(r, U.b.zw) + 5.0; // along the body from its origin
  let y = abs(dot(r, vec2f(-U.b.w, U.b.z)));
  let tail = 1.0 - U.j.y * smoothstep(U.j.x * 0.45, U.j.x, -x - 4.5);
  let nose = (1.0 - 0.25 * smoothstep(13.0, 23.0, x)) * (1.0 - 0.45 * smoothstep(2.5, 7.5, y) * step(10.0, x));
  return mix(1.0, tail * nose, U.i.x);
}
`;

// Low-resolution layer: r = body, g = lit form, b = diffuse deep mass, a = halo
const BODY_WGSL = COMMON + /* wgsl */`
@group(1) @binding(2) var sqDepth: texture_depth_2d;
@group(1) @binding(3) var sqNorm: texture_2d<f32>;

// slow patches of murk, fixed in the world, that swallow parts of the body
fn sqVeil(p: vec2f) -> f32 { return (tnoise(p * 0.011 + vec2f(U.c.w * 0.0015, 0.3)).g - 0.45) * U.g.x * 1.6 * U.i.y; }

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let rd = viewRay(i.uv);
  let cam = view.camPos.xyz; let lvl = U.a.w;
  if (rd.y > -0.0004) { return vec4f(0.0); }
  let tS = (lvl - cam.y) / rd.y;
  let S = cam + rd * tS;
  let down = max(-rd.y, 0.004);
  // clip the ray to the slab and box holding the body
  let t0 = 0.0; var t1 = min((U.g.y + U.g.x * 5.0 + 6.0) / down, 400.0);
  let lo = U.a.xy - ${EXT}.0; let hi = U.a.xy + ${EXT}.0;
  let inv = 1.0 / select(rd.xz, vec2f(1e-5), abs(rd.xz) < vec2f(1e-5));
  let ta = (lo - S.xz) * inv; let tb = (hi - S.xz) * inv;
  let tn = max(t0, max(min(ta.x, tb.x), min(ta.y, tb.y)));
  t1 = min(t1, min(max(ta.x, tb.x), max(ta.y, tb.y)));
  if (t1 <= tn) { return vec4f(0.0); }

  // the real body
  let dim = vec2f(textureDimensions(sqDepth));
  var body = 0.0; var form = 0.0; var hitT = 1e5;
  for (var k = 0; k < 4; k++) {
    let o = (vec2f(f32(k & 1), f32(k >> 1)) - 0.5) * 2.0;
    let px = vec2i(clamp(i.uv * dim + o, vec2f(0.0), dim - 1.0));
    let dz = textureLoad(sqDepth, px, 0);
    if (dz <= 0.0) { continue; }
    let W = worldFromDepth((vec2f(px) + 0.5) / dim, dz);
    let dep = lvl - W.y;
    if (dep < -0.5) { continue; }
    let m = sqSample(W.xz);
    var inside = smoothstep(0.25, 0.6, m.x) * (1.0 - smoothstep(m.w + 1.0, m.w + 3.0, abs(dep - m.y)));
    // the staged look keeps the whole flank of the body
    if (U.i.x > 0.0) { inside = smoothstep(0.04, 0.2, m.x) * (1.0 - smoothstep(m.w + 0.8, m.w + 2.2, abs(dep - m.y))); }
    if (inside <= 0.0) { continue; }
    let n = textureLoad(sqNorm, px, 0).xyz;
    let v = sqVis(dep + sqVeil(W.xz)) * inside * sqReach(W.xz);
    let lit = saturate1(n.y * 0.65 + 0.35);
    body += v * 0.25; form += v * lit * lit * 0.25;
    hitT = min(hitT, length(W - S));
  }

  // soft volume around and below it
  if (U.i.x > 0.0) {
    // staged look: the peak density along the ray inside the slab that holds the body, so grazing views stay clean
    let m0 = clamp((U.c.x - U.j.z) / down, tn, t1); let m1 = clamp((U.c.x + U.j.z) / down, tn, t1);
    let M = 28; let st = (m1 - m0) / f32(M);
    let jj = 0.5 + (ign(i.pos.xy) - 0.5) * 0.5;
    let vl = sqVeil((S + rd * clamp((U.c.x / down), tn, t1)).xz);
    var pk = 0.0; var hl = 0.0;
    for (var k = 0; k < M; k++) {
      let X = S + rd * (m0 + (f32(k) + jj) * st); let dep = lvl - X.y;
      let m = sqSample(X.xz);
      let th = max(m.w * 0.8, 0.7);
      let y = (dep - m.y) / th;
      pk = max(pk, m.x * exp(-y * y * 1.6) * sqVis(dep + vl) * sqReach(X.xz));
      let y2 = (dep - U.c.x - 1.0) / 5.0;
      hl = max(hl, m.z * exp(-y2 * y2));
    }
    return vec4f(max(body * U.g.w, pk * U.e.w), form * U.g.w, pk * U.i.z, hl * U.i.z);
  }
  let N = 20;
  let dt = (t1 - tn) / f32(N);
  let j = 0.5 + (ign(i.pos.xy) - 0.5) * 0.6;
  var od = 0.0; var halo = 0.0;
  let veil = sqVeil((S + rd * clamp((U.c.x / down), tn, t1)).xz);
  for (var k = 0; k < N; k++) {
    let t = tn + (f32(k) + j) * dt;
    let X = S + rd * t; let dep = lvl - X.y;
    let m = sqSample(X.xz);
    let y = (dep - m.y) / max(m.w, 0.5);
    let v = sqVis(dep + veil);
    od += m.x * exp(-y * y * 1.2) * v * dt / max(m.w, 1.0);
    let y2 = (dep - U.c.x - 2.0) / 7.0;
    halo += m.z * exp(-y2 * y2) * dt / 12.0;
  }
  let vol = 1.0 - exp(-od * 0.9);
  return vec4f(max(body * U.g.w, vol * U.e.w), form * U.g.w, vol, 1.0 - exp(-halo * 1.3));
}`;

const BLUR_WGSL = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> B: vec4f; // xy step, z wide spread
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var a = vec4f(0.0); var ws = 0.0;
  for (var k = -6; k <= 6; k++) {
    let x = f32(k) / 3.0; let w = exp(-x * x * 1.1);
    let n = textureSampleLevel(src, smp, i.uv + B.xy * x, 0.0);
    let f = textureSampleLevel(src, smp, i.uv + B.xy * x * B.z, 0.0);
    a += vec4f(n.rg, f.ba) * w; ws += w;
  }
  return a / ws;
}`;

const COMP_WGSL = COMMON + /* wgsl */`
@group(1) @binding(2) var sqDepth: texture_depth_2d;
@group(1) @binding(3) var sqScene: texture_2d<f32>;
@group(1) @binding(4) var sqBody: texture_2d<f32>;

fn sqSceneAt(uv: vec2f) -> vec3f { return textureSampleLevel(sqScene, linearClamp, clamp(uv, vec2f(0.001), vec2f(0.999)), 0.0).rgb; }
fn sqWater(uv: vec2f) -> f32 {
  let dim = vec2f(textureDimensions(sqDepth));
  let px = vec2i(clamp(uv, vec2f(0.0), vec2f(0.999)) * dim);
  let W = worldFromDepth(uv, textureLoad(sqDepth, px, 0));
  return 1.0 - smoothstep(0.8, 1.6, abs(W.y - U.a.w));
}
fn sqProj(p: vec3f) -> vec2f { let c = view.viewProj * vec4f(p, 1.0); return c.xy / max(c.w, 1e-3) * vec2f(0.5, -0.5); }

// World-space ripple slope. Coarser octaves take over with distance.
fn sqRipple(p: vec2f, t: f32, foot: f32) -> vec2f {
  let q = vec2f(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8);
  var g = vec2f(0.0);
  let lv = log2(max(foot, 0.02) * 40.0) + 1.0;
  for (var k = 0; k < 2; k++) {
    let o = floor(lv) + f32(k);
    let w = select(fract(lv), 1.0 - fract(lv), k == 0);
    let sc = 0.5 / exp2(o);
    let uv = q * vec2f(0.6, 1.0) * sc + vec2f(o * 0.37, o * 0.61);
    let a = tnoise(uv + vec2f(t * 0.01, t * 0.035)).rg - 0.5;
    let b = tnoise(uv * 1.7 + vec2f(-t * 0.015, -t * 0.025) + 0.5).gr - 0.5;
    g += (a + b * 0.7) * w;
  }
  return g * 3.2;
}
// Height of the swell riding over the body, in body space (x along heading).
fn sqSwell(q: vec2f, t: f32) -> f32 {
  let x = q.x / U.c.y; let y = q.y / U.c.z;
  let e = x * x + y * y;
  var h = exp(-e * 1.2);
  let back = max(0.7 - x, 0.0);
  let vee = abs(y) - (0.55 + back * 1.1);
  h += 0.4 * exp(-vee * vee * 5.0) * exp(-back * 0.7) * smoothstep(1.3, 0.5, x);
  h += 0.12 * sin(sqrt(e) * 8.0 - t * 1.6) * exp(-e * 0.4);
  return h;
}

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let rd = viewRay(i.uv);
  let cam = view.camPos.xyz; let lvl = U.a.w;
  if (rd.y > -0.0004) { discard; }
  let dz = textureLoad(sqDepth, vec2i(i.pos.xy), 0);
  let W = worldFromDepth(i.uv, dz);
  let over = 1.0 - smoothstep(0.8, 1.6, abs(W.y - lvl));
  if (over <= 0.0) { discard; }
  let tS = (lvl - cam.y) / rd.y;
  let S = cam + rd * tS;
  let down = max(-rd.y, 0.01);
  let hd = U.b.zw; let sd = vec2f(-hd.y, hd.x);
  let rel = S.xz - U.b.xy;
  let reach = min(U.c.x / down, 300.0);
  let B = S + rd * reach;
  if (length(rel) > 90.0 && length(B.xz - U.a.xy) > 100.0) { discard; }
  let q = vec2f(dot(rel, hd), dot(rel, sd));
  let t = U.c.w;
  let dist = length(S.xz - cam.xz);
  let foot = max(tS * view.camFwd.w * 2.0 / 720.0 / max(down, 0.03) * 0.5, tS * 0.004);
  let fw = normalize(rd.xz + vec2f(1e-5, 0.0)); let rt = vec2f(-fw.y, fw.x);
  let rip = sqRipple(S.xz, t, foot);

  let e = 1.5;
  let h0 = sqSwell(q, t);
  let gx = sqSwell(q + vec2f(e, 0.0), t) - h0; let gy = sqSwell(q + vec2f(0.0, e), t) - h0;
  var grad = (hd * gx + sd * gy) / e * U.e.z;
  var swell = h0 * U.e.z;
  if (U.f.w > 0.0) {
    let ar = S.xz - U.f.xy; let al = length(ar); let R2 = U.f.z * U.f.z;
    let ah = exp(-al * al / R2) * U.f.w;
    let env = exp(-al / (U.f.z * 1.8)) * U.f.w;
    let ring = cos(al * 2.2 - t * 3.2 + rip.x) * env;
    grad += ar / max(al, 0.1) * (-ah * al / R2 * 0.8 + ring * 0.06);
    swell = max(swell, max(ah, env * 0.8));
  }

  let k = U.a.z * over * (1.0 - smoothstep(400.0, 800.0, dist)) * smoothstep(0.0, 0.012, -rd.y);
  let asp = vec2f(1.0 / view.camRight.w, 1.0);
  let along = dot(rip, fw) + dot(rip, rt) * 0.5; let across = dot(rip, rt);

  // the mass, broken up by ripples on the surface
  let wob = vec2f(across * 0.8, along) * asp * 0.006 * U.d.w * U.i.w;
  var m = vec4f(0.0);
  if (U.e.y > 0.0) { m = textureSampleLevel(sqBody, linearClamp, i.uv + wob, 0.0); }
  let murk = tnoise(B.xz * 0.018 + vec2f(t * 0.003, 0.0)).r;
  let murk2 = tnoise(B.xz * 0.06 - vec2f(0.0, t * 0.008)).g;
  let facet = saturate1(0.5 + along * 0.6 + across * 0.3);
  let body = clamp(m.x * (1.0 + (murk - 0.5) * 0.6 * U.j.w) * (1.0 + (murk2 - 0.5) * 0.24 * U.j.w), 0.0, 1.0) * U.e.y;
  let deep = m.z * U.e.y;
  let night = U.d.z;
  let expo = 1.0 / max(world.world.y, 0.05);

  // disturbed reflections over the mass
  let dist3 = clamp(swell * 1.3 + m.w * 0.5 * U.e.y, 0.0, 1.0) * U.d.w * k;
  let nrm = normalize(vec3f(-grad.x * 2.0 + rip.x * 0.02, 1.0, -grad.y * 2.0 + rip.y * 0.02));
  let R0 = reflect(rd, vec3f(0, 1, 0)); var R1 = reflect(rd, nrm); R1.y = max(R1.y, 0.01);
  var off = sqProj(S + normalize(R1) * 200.0) - sqProj(S + R0 * 200.0);
  off = clamp(off, vec2f(-0.02), vec2f(0.02)) * dist3;
  var uv2 = i.uv + off;
  if (sqWater(uv2) < 0.5) { uv2 = i.uv; }
  let base = textureLoad(sqScene, vec2i(i.pos.xy), 0);
  var col = mix(base.rgb, sqSceneAt(uv2), saturate1(dist3 * 8.0));
  if (dist3 > 0.02) {
    let sm = vec2f(0.0, 0.004 + 0.006 * facet) * dist3;
    let uvA = uv2 + sm; let uvB = uv2 - sm;
    if (sqWater(uvA) > 0.5 && sqWater(uvB) > 0.5) { col = col * 0.5 + (sqSceneAt(uvA) + sqSceneAt(uvB)) * 0.25; }
  }
  // faces of the swell catch or lose the sky
  let tilt = dot(grad, fw);
  let swellOnly = select(1.6, 1.0, U.e.y > 0.0);
  col *= 1.0 + clamp((-tilt * 4.0 + along * 0.06 * clamp(swell, 0.0, 1.0)) * swellOnly, -0.35, 0.4) * k;

  // the mass absorbs light from below; reflections and glints stay on top of it
  let absorb = clamp((body * U.d.x + deep * 0.3 * (1.0 - body)) * (0.88 + 0.22 * facet), 0.0, 0.92) * min(k, 1.2);
  let lum = luminance(col) / expo;
  let glint = smoothstep(0.5, 2.5, lum) * mix(0.45, 0.3, U.i.x);
  col *= 1.0 - min(absorb, 0.95) * (1.0 - glint) * vec3f(1.0, 0.96, 0.94);

  // stirred water around the mass holds a little light
  let halo = clamp((m.w * 0.8 + m.z * 0.9) - m.x * 1.4, 0.0, 1.0) * (0.3 + 1.2 * murk) * (0.8 + 0.4 * facet);
  let glowC = U.h.rgb;
  var add = glowC * halo * U.e.y;
  // faint modelling on the shallowest back of the mantle
  add += glowC * m.y * U.h.w * U.e.y * (0.5 + facet) * (0.6 + 0.8 * murk2);
  add += glowC * clamp(swell, 0.0, 1.0) * smoothstep(0.5, 1.0, facet) * select(0.7, 0.08, U.e.y > 0.0);
  col += add * U.d.y * expo * k;
  return vec4f(col, base.a);
}`;

export async function createShadowPass(ctx) {
  const gpu = ctx.gpu, r = ctx.renderer;
  const caps = new Float32Array((1 + NCAP * 2) * 4);
  const capBuf = gpu.createBuffer({ label: 'creatures.sqcaps', size: caps.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const U = new Float32Array(NU * 4);
  const uBuf = gpu.createBuffer({ label: 'creatures.squ', size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const tex = (label, w, h) => gpu.createTexture({ label: 'creatures.' + label, size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const maskV = tex('sqmask', MASK, MASK).createView();
  const lay = (list) => ctx.device.createBindGroupLayout({ entries: [...list].map((t, binding) => ({ binding, visibility: GPUShaderStage.FRAGMENT,
    ...(t === 'u' ? { buffer: { type: 'uniform' } } : t === 's' ? { sampler: {} } : { texture: t === 'd' ? { sampleType: 'depth' } : {} }) })) });
  const bglB = lay('utdt'), bglC = lay('utdtt'), bglL = lay('tsu');
  const lib = r.libraryWGSL();
  const [pMask, pBody, pBlur, pComp] = await Promise.all([
    gpu.fullscreen('creatures.sqmask', MASK_WGSL),
    gpu.fullscreen('creatures.sqbody', lib + BODY_WGSL, { layout: r.createPipelineLayout(bglB) }),
    gpu.fullscreen('creatures.sqblur', BLUR_WGSL, { layout: ctx.device.createPipelineLayout({ bindGroupLayouts: [bglL] }) }),
    gpu.fullscreen('creatures.sqshadow', lib + COMP_WGSL, { layout: r.createPipelineLayout(bglC) }),
  ]);
  const S = { U, n: 0, active: false, dirty: true, fall: 4, soft: 1, clear: 1, ready: false };
  if (!pMask || !pComp || !pBody || !pBlur) { S.begin = S.cap = S.commit = () => {}; return S; }
  const bgM = gpu.bindGroup(pMask, [capBuf]);
  const smp = ctx.device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
  const blurU = [0, 1].map(() => gpu.createBuffer({ label: 'creatures.sqblur', size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
  const bd = new Float32Array(4);
  let F = null;
  const draw = (enc, label, view, pipe, g0, g1) => {
    const p = gpu.beginRenderPass(enc, label, { colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
    p.setPipeline(pipe); p.setBindGroup(0, g0); if (g1) p.setBindGroup(1, g1); p.draw(3); p.end();
  };
  S.begin = () => { S.n = 0; };
  /** Capsule in field space; ad/bd = depth of its axis below the water. */
  S.cap = (ax, az, ar, ad, bx, bz, br, bd_) => {
    if (S.n >= NCAP) return;
    const o = 4 + S.n++ * 8;
    caps[o] = ax; caps[o + 1] = az; caps[o + 2] = ar; caps[o + 3] = ad; caps[o + 4] = bx; caps[o + 5] = bz; caps[o + 6] = br; caps[o + 7] = bd_;
  };
  S.commit = () => { caps[0] = S.n; caps[1] = S.fall; caps[2] = S.soft; caps[3] = S.clear; gpu.write(capBuf, caps); gpu.write(uBuf, U); S.dirty = true; };

  r.addPass({ name: 'creatures.squidBody', stage: 'afterSky', order: 60, execute(c) {
    S.ready = false;
    if (!S.active || r.debugMode) return;
    if (S.dirty) { draw(c.encoder, 'creatures.sqmask', maskV, pMask, bgM); S.dirty = false; }
    if (!F || F.ver !== c.view.version || F.d !== c.depthView) {
      F?.a.destroy(); F?.b.destroy();
      const w = Math.max(64, Math.round(c.width / 4)), h = Math.max(36, Math.round(c.height / 4));
      const a = tex('sqbodyA', w, h), b = tex('sqbodyB', w, h), av = a.createView(), bv = b.createView();
      F = { ver: c.view.version, d: c.depthView, a, b, av, bv, w, h,
        body: gpu.bindGroup(bglB, [uBuf, maskV, c.depthView, c.normalView]),
        h0: gpu.bindGroup(bglL, [av, smp, blurU[0]]), v0: gpu.bindGroup(bglL, [bv, smp, blurU[1]]),
        comp: gpu.bindGroup(bglC, [uBuf, maskV, c.depthView, c.colorCopyView, av]) };
    }
    if (U[17] > 0) {
      // blur radius follows the projected size of the body; flattened at grazing angles
      const cam = c.camera.position, dx = U[4] - cam[0], dz = U[5] - cam[2], dy = cam[1] - U[3] + U[8];
      const hd = Math.hypot(dx, dz), D = Math.max(6, Math.hypot(hd, dy));
      const tanH = Math.tan(((c.camera.fov || 50) * Math.PI) / 360);
      // seen from above the staged outline is broader, so it takes a wider blur
      const bl = U[32] > 0 ? U[26] * (1 + 0.5 * Math.min(1, Math.max(0, (dy / D - 0.15) / 0.5))) : U[26];
      const rad = Math.min(0.09, Math.max(1.5 / F.h, (bl / D) / (2 * tanH)));
      const flat = 0.45 + 0.55 * Math.min(1, (dy / D) * 1.6);
      bd[0] = (rad * F.h) / F.w; bd[1] = 0; bd[2] = U[32] > 0 ? 4.5 : 3.2; gpu.write(blurU[0], bd);
      bd[0] = 0; bd[1] = rad * flat; gpu.write(blurU[1], bd);
      draw(c.encoder, 'creatures.sqbody', F.av, pBody, c.globalBG, F.body);
      draw(c.encoder, 'creatures.sqblur', F.bv, pBlur, F.h0);
      draw(c.encoder, 'creatures.sqblur', F.av, pBlur, F.v0);
    }
    S.ready = true;
  } });
  r.addPass({ name: 'creatures.squidShadow', stage: 'afterWater', order: 10, execute(c) {
    if (!S.active || !S.ready || r.debugMode || !F) return;
    c.copyColor();
    const p = c.beginPass('creatures.squidShadow', { depth: null });
    p.setPipeline(pComp); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, F.comp); p.draw(3); p.end();
  } });
  return S;
}
