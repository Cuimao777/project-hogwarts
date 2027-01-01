// Surface mist, storm spray and suspended particles. Floating leaves live in leaves.js.
import { fsPipe, drawFS, tex, bgl } from './util.js';
import { OPTICS_WGSL } from './optics.js';
import { createLeaves } from './leaves.js';

const MIST = OPTICS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkD: texture_depth_2d;
const LK_MIST_H = 7.0;

fn lkMistD(p: vec3f, lod: f32) -> f32 {
  let h = p.y - lkU.time.z;
  let amt = lkU.env.y;
  let dr = lkU.drift.zw;
  let q = p.xz - dr;
  // banks
  let bank = lkBake(q / 520.0, 1, 2.0).r;
  let bank2 = lkBake((q - dr * 0.6) / 130.0 + 0.37, 1, 2.0 + lod).g;
  let cover = smoothstep(0.60 - amt * 0.22, 0.78 - amt * 0.18, bank * 0.6 + bank2 * 0.4);
  if (cover <= 0.001) { return 0.0; }
  // curling wisps, stretched along the drift
  let t = lkU.time.x;
  let wd = lkU.wind.xy; let wq = vec2f(dot(q, wd) - t * 0.3, dot(q, vec2f(-wd.y, wd.x)));
  let w3 = vec3f(wq.x * 0.018, h * 0.09 - t * 0.012, wq.y * 0.04);
  let n = tnoise3(w3 + vec3f(bank2, 0.0, bank) * 0.5);
  let n2 = tnoise3(w3 * vec3f(2.7, 2.0, 2.7) + n.g * 0.5 + vec3f(0.0, -t * 0.02, 0.0));
  let fil = lkBake(vec2f(wq.x / 90.0, wq.y / 30.0) + n.rg * 0.15, 1, 1.0 + lod).a;
  let top = (0.8 + 3.2 * cover * (0.4 + amt * 0.8)) * (0.4 + n.g * 1.2);
  let hh = max(h, 0.0) / max(top, 0.3);
  let prof = exp(-hh * 1.8) * (1.0 - smoothstep(0.8, 1.6, hh));
  let shape = n.r * 0.55 + n2.r * 0.35 + fil * 0.35;
  let wisp = smoothstep(0.52, 0.95, shape + cover * 0.18 - hh * 0.25);
  let fd = lkField(p.xz);
  let overWater = smoothstep(-25.0, 10.0, fd.y);
  return cover * prof * wisp * overWater * (0.04 + 0.13 * amt);
}

@fragment fn lkFs(i: LkFS) -> @location(0) vec4f {
  let dim = vec2f(textureDimensions(lkD));
  let d = textureLoad(lkD, vec2i(min(i.uv * dim, dim - 1.0)), 0);
  let rd = viewRay(i.uv); let ro = view.camPos.xyz;
  let tEnd = select(20000.0, linearDepth(d) / max(dot(rd, view.camFwd.xyz), 1e-3), d > 0.0);
  let y0 = lkU.time.z - 0.3; let y1 = lkU.time.z + LK_MIST_H;
  var ta = 0.0; var tb = min(tEnd, 900.0);
  if (abs(rd.y) > 1e-5) {
    // slab intersection
    let a = (y0 - ro.y) / rd.y; let b = (y1 - ro.y) / rd.y;
    ta = max(ta, min(a, b)); tb = min(tb, max(a, b));
  } else if (ro.y > y1 || ro.y < y0) { return vec4f(0, 0, 0, 1); }
  ta = max(ta, 1.5);
  if (tb <= ta) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  let n = 24;
  let j = ign(i.pos.xy);
  let len = min(tb - ta, 500.0);
  var T = 1.0; var acc = vec3f(0.0);
  let L = world.lightDir.xyz;
  let mu = dot(rd, L);
  let ph = 0.35 + lkHG(mu, 0.65) * 6.0;
  let amb = mix(lkU.amb.rgb, world.fogColor.rgb, 0.5) * 1.15;
  // one shadow lookup per ray region is enough for soft mist
  let pm = ro + rd * (ta + min(len, 120.0) * 0.5);
  let vis = sunShadow(vec3f(pm.x, lkU.time.z + 1.5, pm.z), vec3f(0, 1, 0), i.pos.xy);
  let key = world.lightColor.rgb * ph * 0.12 * vis;
  for (var k = 0; k < n; k++) {
    let u0 = (f32(k) + j) / f32(n);
    let s = ta + len * u0 * (0.35 + 0.65 * u0);
    let ds = len * (0.35 + 1.3 * u0) / f32(n);
    let p = ro + rd * s;
    let den = lkMistD(p, saturate(s / 200.0) * 3.0) * smoothstep(1.5, 14.0, s) * (1.0 - smoothstep(150.0, 420.0, s - ta)) * mix(1.0, 0.25, smoothstep(30.0, 200.0, s));
    if (den > 1e-4) {
      let a = 1.0 - exp(-den * ds);
      let hgt = saturate((p.y - lkU.time.z) / 3.0);
      acc += T * a * (amb * (0.75 + 0.35 * hgt) + key * (0.6 + 0.6 * hgt));
      T *= 1.0 - a;
      if (T < 0.03) { break; }
    }
  }
  return vec4f(acc, T);
}`;

const MIST_COMP = OPTICS_WGSL + /* wgsl */`
@group(2) @binding(0) var lkM: texture_2d<f32>;
@fragment fn lkFs(i: LkFS) -> @location(0) vec4f {
  let ts = 1.0 / vec2f(textureDimensions(lkM));
  var m = vec4f(0.0);
  for (var k = 0; k < 4; k++) { m += textureSampleLevel(lkM, linearClamp, i.uv + (vec2f(f32(k & 1), f32(k >> 1u)) - 0.5) * 2.0 * ts, 0.0); }
  m *= 0.25;
  var c = m.rgb; var a = saturate(1.0 - m.a);
  // lantern glow hanging in the mist
  let rd = viewRay(i.uv); let ro = view.camPos.xyz;
  let ng = i32(lkU.counts2.x);
  for (var k = 0; k < ng; k++) {
    let g = lkU.glints[k * 2]; let gc = lkU.glints[k * 2 + 1];
    if (gc.w < 0.0005) { continue; }
    let tc = max(dot(g.xyz - ro, rd), 0.0);
    let h = max(length(g.xyz - ro - rd * tc), 0.3);
    c += gc.rgb * (1.0 / (h * h + 1.0)) * 0.02 * lkU.env.y * exp(-h * 0.25) * exp(-tc * 0.004);
  }
  return vec4f(c, a);
}`;

const MOTES = OPTICS_WGSL + /* wgsl */`
struct LkMV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f };
@vertex fn lkVsM(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> LkMV {
  var o: LkMV; o.clip = vec4f(2, 2, 2, 1);
  let h = vec3f(uhashf(ii * 4u + 1u), uhashf(ii * 4u + 2u), uhashf(ii * 4u + 3u)); let h2 = uhashf(ii * 4u + 4u);
  let layer = f32(ii % 3u);
  let box = 6.0 + layer * 9.0;
  let t = lkU.time.x;
  var p = h * box + vec3f(0.05, -0.012, 0.03) * t * (0.5 + h2);
  p += vec3f(sin(t * 0.3 + h.x * 40.0), sin(t * 0.23 + h.y * 30.0), cos(t * 0.27 + h.z * 50.0)) * 0.25;
  var ctr = view.camPos.xyz + view.camFwd.xyz * box * 0.35;
  if (lkU.cam.w > 2.5) { ctr = view.camPos.xyz + view.camFwd.xyz * (lkDryExit(view.camPos.xyz, view.camFwd.xyz) + box * 0.4); }
  let rel = (fract((p - ctr) / box + 0.5) - 0.5) * box;
  let wp = ctr + rel;
  let dep = lkU.time.z - wp.y;
  if (dep < 0.05) { return o; }
  if (lkU.counts.w > 0.5 && lkInDry(wp)) { return o; }
  let toP = wp - view.camPos.xyz; let dist = length(toP); let rd = toP / dist;
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let c = cs[vi];
  let pxw = dist * 2.0 * view.camFwd.w * view.viewport.w;
  let size = (0.004 + 0.01 * h2 * h2 * h2) * (1.0 + layer * 0.6);
  let s = max(size, pxw * 1.3);
  let energy = min(1.0, (size * size) / (s * s) * 1.5);
  o.clip = view.viewProj * vec4f(wp + (view.camRight.xyz * c.x + view.camUp.xyz * c.y) * s, 1.0);
  o.uv = c;
  let edge = 1.0 - smoothstep(box * 0.3, box * 0.5, length(rel));
  let q = lkSun2Surf(wp);
  let shaft = textureSampleLevel(lkCaustT, linearRepeat, q / 14.0, 1, 3.0).r;
  var L = lkMediumLight(dep) * (0.5 + 0.8 * shaft * lkU.light.w) * (0.6 + 3.0 * lkHG(dot(rd, lkU.lightDirW.xyz), 0.5) * 4.0 * lkU.light.w);
  let ng = min(i32(lkU.counts2.x), 6);
  for (var k = 0; k < ng; k++) { let g = lkU.glints[k * 2]; let dv = g.xyz - wp; L += lkU.glints[k * 2 + 1].rgb / (dot(dv, dv) + 1.0) * 0.12; }
  var trav = dist; var gain = lkU.tune2.x;
  if (lkU.cam.w > 2.5) { trav = max(dist - lkDryExit(view.camPos.xyz, rd), 0.0); gain = lkU.scatW.w; }
  let T = exp(-lkU.ext.rgb * trav);
  let tw = 0.6 + 0.4 * sin(t * (0.5 + h2) + h.x * 90.0);
  o.col = vec4f(L * mix(vec3f(0.9, 1.0, 0.8), vec3f(0.8, 0.9, 1.0) * 0.45, lkU.look.y) * T * 0.2 * gain * tw, edge * energy * smoothstep(0.6, 2.5, dist));
  return o;
}
@fragment fn lkFsM(i: LkMV) -> @location(0) vec4f {
  let r = dot(i.uv, i.uv); if (r > 1.0) { discard; }
  let a = (1.0 - r) * (1.0 - r) * i.col.a;
  return vec4f(i.col.rgb * a, 0.0);
}`;

// Spray torn off storm crests: each puff lives a couple of seconds at a hashed spot and only
// shows where a crest was passing when it was born.
const SPRAY = OPTICS_WGSL + /* wgsl */`
fn lkBaseAgo(p: vec2f, ago: f32) -> f32 {
  var h = 0.0;
  let n = i32(lkU.counts2.w);
  for (var i = 0; i < n; i++) {
    let w = lkU.waves[i]; let k = length(w.xy);
    if (k > 1.6) { continue; }
    h += w.z * sin(dot(w.xy, p) + w.w + sqrt(9.81 * k) * ago);
  }
  return h;
}
struct LkSV { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) col: vec4f, @location(2) misc: vec3f };
@vertex fn lkVsS(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> LkSV {
  var o: LkSV; o.clip = vec4f(2, 2, 2, 1);
  let t = lkU.time.x;
  let h0 = uhashf(ii * 7u + 1u);
  let life = 1.6 + h0 * 1.4;
  let tt = t / life + uhashf(ii * 7u + 2u) * 10.0;
  let cyc = u32(floor(tt)); let age = fract(tt);
  let id = ii * 131u + cyc * 7919u;
  let h = vec3f(uhashf(id + 3u), uhashf(id + 4u), uhashf(id + 5u));
  let layer = f32(ii % 3u);
  let box = 36.0 + layer * 45.0;
  let fwd = normalize(view.camFwd.xz + vec2f(1e-4, 0.0));
  let ctr = view.camPos.xz + fwd * box * 0.35;
  let rel = (fract((h.xy * box - ctr) / box + 0.5) - 0.5) * box;
  let p = ctr + rel;
  let fd = lkField(p);
  if (fd.x > -0.3) { return o; }
  let att = lkAtt(fd);
  let sec = age * life;
  let w0 = lkBaseAgo(p, sec) * att;
  let hs = max(lkU.sea.y, 0.1);
  let crest = smoothstep(0.18, 0.4, w0 / hs);
  let gusty = smoothstep(0.35, 0.65, lkBake(p / 120.0 - lkU.drift.xy * 0.01, 1, 3.0).r);
  let k = saturate(crest * (0.5 + gusty)) * lkU.look.z;
  if (k < 0.05) { return o; }
  let wd = lkU.wind.xy;
  let sc = 1.0 + layer * 0.5;
  let drift = wd * sec * (3.0 + 3.0 * h.z);
  let rise = (0.5 + 1.3 * h.z) * (1.0 - exp(-age * 3.0)) * sc * (0.6 + hs);
  let c3 = vec3f(p.x + drift.x, lkU.time.z + w0 * 0.8 + rise * 0.7, p.y + drift.y);
  let toC = view.camPos.xyz - c3; let dist = length(toC);
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let c = cs[vi];
  let size = (0.5 + 1.3 * age) * sc * (0.7 + 0.6 * h.z);
  // stretch along the wind as seen from the camera
  let rt = view.camRight.xyz; let up = view.camUp.xyz;
  let along = dot(vec3f(wd.x, 0.0, wd.y), rt);
  let wp = c3 + rt * c.x * size * (1.0 + abs(along) * 1.2) + up * c.y * size * 0.6;
  o.clip = view.viewProj * vec4f(wp, 1.0);
  o.uv = c;
  let env = smoothstep(0.0, 0.15, age) * (1.0 - smoothstep(0.35, 1.0, age));
  let edge = 1.0 - smoothstep(box * 0.35, box * 0.5, max(abs(rel.x), abs(rel.y)));
  let L = world.lightDir.xyz;
  let mu = dot(-toC / dist, L);
  let lit = max(lkU.amb.rgb, world.fogColor.rgb) * 1.35 + world.lightColor.rgb * (0.15 + lkHG(mu, 0.6) * 0.5);
  o.col = vec4f(applyFog(lit * vec3f(0.85, 0.9, 0.92), c3), env * edge * min(k, 1.5) * 0.38 * smoothstep(3.0, 10.0, dist) * (1.0 - smoothstep(50.0, 110.0, dist)));
  o.misc = vec3f(h.z * 10.0, age, along);
  return o;
}
@fragment fn lkFsS(i: LkSV) -> @location(0) vec4f {
  let r = length(i.uv); if (r > 1.0) { discard; }
  let q = vec2f(i.uv.x * 0.12 - i.misc.y * 0.08 * sign(i.misc.z), i.uv.y * 0.3) + i.misc.x;
  let n = lkBake(q, 1, 2.0);
  let n2 = lkBake(q * vec2f(2.0, 3.0) + 0.3, 0, 2.0).b;
  let body = (1.0 - r * r);
  let a = saturate(body * body * (0.3 + n.r * 1.6 + n2 * 0.8 - 0.6)) * i.col.a * smoothstep(-1.0, -0.3, i.uv.y);
  return vec4f(i.col.rgb * a, a);
}`;

export async function createFx(ctx, W) {
  const { gpu, renderer } = ctx;
  const mL = W.layout(['d']), cL = W.layout(['t']);
  const PL1 = renderer.createPipelineLayout(W.commonL);
  const N_MOTES = 4500, N_SPRAY = 600;
  const [pMist, pMistC, pMotes, leaves, pSpray] = await Promise.all([
    fsPipe(ctx, W.pipes, 'mist', W.common + MIST, mL.PL),
    fsPipe(ctx, W.pipes, 'mistComp', W.common + MIST_COMP, cL.PL, { blend: ctx.BLEND.premult }),
    W.pipes.add('motes', W.common + MOTES, (module) => gpu.renderPipeline({ label: 'water.motes', layout: PL1, vertex: { module, entryPoint: 'lkVsM' },
      fragment: { module, entryPoint: 'lkFsM', targets: [{ format: 'rgba16float', blend: ctx.BLEND.additive }] },
      depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }, 'water')),
    createLeaves(ctx, W),
    W.pipes.add('spray', W.common + SPRAY, (module) => gpu.renderPipeline({ label: 'water.spray', layout: PL1, vertex: { module, entryPoint: 'lkVsS' },
      fragment: { module, entryPoint: 'lkFsS', targets: [{ format: 'rgba16float', blend: ctx.BLEND.premult }] },
      depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater' } }, 'water')),
  ]);
  let sprayOn = 0;

  let M = null, mistOn = false, motesOn = 0;
  const S = W.state;
  W.afterSurface = (c) => {
    mistOn = false; sprayOn = 0;
    if (S.spray > 0.02 && S.mode === 0 && S.shelter < 0.7 && c.camera.position[1] - W.level < 80) {
      const p = c.beginPass('water.spray', { depth: 'read' });
      p.setPipeline(pSpray.pipe); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, W.commonBG); p.draw(6, N_SPRAY); p.end();
      gpu.countDraw(N_SPRAY * 2); sprayOn = N_SPRAY;
    }
    if (S.mist < 0.02 || (S.mode !== 0 && S.mode !== 2) || S.shelter > 0.7 || c.camera.position[1] - W.level > 400) return;
    if (!M || M.ver !== c.view.version) {
      M?.t.destroy();
      const t = tex(gpu, 'mist', Math.max(1, c.width >> 2), Math.max(1, c.height >> 2)), v = t.createView();
      M = { ver: c.view.version, t, v, a: gpu.bindGroup(mL.L, [c.depthView]), b: gpu.bindGroup(cL.L, [v]) };
    }
    drawFS(gpu, c.encoder, 'water.mist', M.v, pMist.pipe, [c.globalBG, W.commonBG, M.a]);
    drawFS(gpu, c.encoder, 'water.mist', c.colorView, pMistC.pipe, [c.globalBG, W.commonBG, M.b], 'load');
    mistOn = true;
  };
  W.afterComposite = (c) => {
    if (W.tune.motes === false) return;
    const n = S.mode === 3 ? 4000 : N_MOTES;
    const p = c.beginPass('water.motes', { depth: 'read' });
    p.setPipeline(pMotes.pipe); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, W.commonBG); p.draw(6, n); p.end();
    gpu.countDraw(n * 2); motesOn = n;
  };
  W.hooks.push(() => { if (S.mode === 0) motesOn = 0; });
  ctx.stats('extraParticles_water', () => motesOn + sprayOn + leaves.count);
  return { leaves };
}
