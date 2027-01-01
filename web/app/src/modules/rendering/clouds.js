// Raymarched volumetric clouds: low-res trace + temporal reprojection for the main view,
// a panorama for secondary views and the env cubemap, and a top-down cloud shadow map.
import { groups, all } from './common.js';
import { MODEL } from './cloudmodel.js';

const K_TRACE = MODEL + /* wgsl */`
@group(1) @binding(5) var depthT: texture_depth_2d;
@group(1) @binding(6) var normT: texture_2d<f32>;
@group(1) @binding(7) var outC: texture_storage_2d<rgba16float, write>;
@group(1) @binding(8) var outD: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = vec2u(CU.a.xy);
  var px = id.xy;
  if (CU.b.w > 0.5) {
    let f = u32(CU.a.w) & 3u;
    var offs = array<vec2u, 4>(vec2u(0, 0), vec2u(1, 1), vec2u(1, 0), vec2u(0, 1));
    px = id.xy * 2u + offs[f];
  }
  if (any(px >= dim)) { return; }
  let uv = (vec2f(px) + 0.5) / CU.a.xy;
  // farthest depth in the footprint so silhouettes keep cloud behind them
  let fd = vec2f(textureDimensions(depthT));
  let sc = fd / CU.a.xy;
  var dmin = 1.0; var sky = false;
  for (var k = 0; k < 4; k++) {
    let o = vec2f(f32(k & 1), f32(k >> 1)) - 0.5;
    let c = vec2i(clamp(uv * fd + o * sc * 0.5, vec2f(0.0), fd - 1.0));
    let d = textureLoad(depthT, c, 0);
    if (d <= 0.0 || textureLoad(normT, c, 0).w < 0.0) { sky = true; }
    dmin = min(dmin, d);
  }
  let rd = viewRay(uv); let ro = view.camPos.xyz;
  var lim = 1e9;
  if (!sky) {
    lim = linearDepth(dmin) / max(dot(rd, view.camFwd.xyz), 0.05);
    if (rd.y < -1e-3 && ro.y > world.world.x) { lim = min(lim, (ro.y - world.world.x) / -rd.y); }
  }
  let h = cMarch(ro, rd, lim, i32(CU.a.z), cJitter(vec2f(px)), true);
  textureStore(outC, px, vec4f(min(h.L, vec3f(500.0)), h.T));
  textureStore(outD, px, vec4f(h.depth * 0.001, min(lim, 60000.0) * 0.001, CU.a.w % 1024.0, 1.0));
}`;

const K_RESOLVE = /* wgsl */`
struct CloudU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, prevVP: mat4x4f };
@group(1) @binding(0) var<uniform> CU: CloudU;
@group(1) @binding(1) var curC: texture_2d<f32>;
@group(1) @binding(2) var curD: texture_2d<f32>;
@group(1) @binding(3) var histC: texture_2d<f32>;
@group(1) @binding(4) var outC: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = vec2i(CU.a.xy); let px = vec2i(id.xy);
  if (any(px >= dim)) { return; }
  let uv = (vec2f(px) + 0.5) / CU.a.xy;
  let D = textureLoad(curD, px, 0);
  var cur = textureLoad(curC, px, 0);
  let fresh = abs(D.z - (CU.a.w % 1024.0)) < 0.5;
  var m1 = vec4f(0.0); var m2 = vec4f(0.0); var cnt = 0.0; var dmin = D.x;
  var fsum = vec4f(0.0); var fcnt = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let q = clamp(px + vec2i(x, y), vec2i(0), dim - 1);
    let c = textureLoad(curC, q, 0); let dd = textureLoad(curD, q, 0);
    let same = abs(dd.y - D.y) < 0.1 * D.y + 0.05 || (dd.y > 59.0 && D.y > 59.0);
    if (same) {
      m1 += c; m2 += c * c; cnt += 1.0; dmin = min(dmin, dd.x);
      if (abs(dd.z - (CU.a.w % 1024.0)) < 0.5) { fsum += c; fcnt += 1.0; }
    }
  } }
  m1 /= cnt; let sd = sqrt(max(m2 / cnt - m1 * m1, vec4f(0.0)));
  if (CU.d.w > 0.5) { textureStore(outC, px, mix(cur, m1, 0.6)); return; }
  let rd = viewRay(uv);
  let wp = view.camPos.xyz + rd * dmin * 1000.0 + CU.d.xyz;
  let pc = CU.prevVP * vec4f(wp, 1.0);
  let puv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
  if (pc.w <= 0.0 || any(puv < vec2f(0.0)) || any(puv > vec2f(1.0))) {
    if (!fresh && fcnt > 0.0) { cur = fsum / fcnt; }
    textureStore(outC, px, mix(cur, m1, 0.5)); return;
  }
  var hist = textureSampleLevel(histC, linearClamp, puv, 0.0);
  let g = select(2.5, 1.5, fresh) * CU.c.w;
  let lo = m1 - sd * g - vec4f(0.002); let hi = m1 + sd * g + vec4f(0.002);
  hist = clamp(hist, lo, hi);
  let a = select(0.0, CU.b.x, fresh);
  textureStore(outC, px, mix(hist, cur, a));
}`;

const K_PANO = MODEL + /* wgsl */`
@group(1) @binding(5) var outC: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(outC);
  let px = vec2u(id.x, id.y * u32(CU.b.z) + u32(CU.b.y));
  if (any(px >= dim)) { return; }
  let uv = (vec2f(px) + 0.5) / vec2f(dim);
  let rd = rxPanoToDir(uv);
  let ro = CU.c.xyz;
  var lim = 1e9;
  if (rd.y < -1e-3) { lim = max(ro.y - world.world.x, 1.0) / -rd.y; }
  let h = cMarch(ro, rd, lim, i32(CU.a.z * 0.6), ign(vec2f(px)) * 0.8, false);
  textureStore(outC, px, vec4f(min(h.L, vec3f(500.0)), h.T));
}`;

const K_SHADOW = MODEL + /* wgsl */`
@group(1) @binding(5) var outC: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(outC);
  if (any(id.xy >= dim)) { return; }
  let M = rxP(RX_CSM); let C0 = cSky(); let C4 = rxP(RX_CLOUD4); let C5 = rxP(RX_CLOUD5);
  let uv = (vec2f(id.xy) + 0.5) / vec2f(dim);
  let xz = M.xy + (uv - 0.5) / M.z;
  let Ld = world.lightDir.xyz;
  let L = normalize(vec3f(Ld.x, max(Ld.y, 0.12), Ld.z));
  let o = vec3f(xz.x, M.w, xz.y);
  let t0 = max((C0.x - o.y) / L.y, 0.0); let t1 = max((C0.x + C0.y * 0.5 - o.y) / L.y, 0.0);
  // a grazing path would cross many formations and shade the whole valley, so only the nearest stretch counts
  var od = 0.0; let n = 12; let ds = min(t1 - t0, 3200.0) / f32(n);
  if (C0.z > 0.005 && C5.y < 0.999) {
    for (var i = 0; i < n; i++) {
      let p = o + L * (t0 + (f32(i) + 0.5) * ds);
      let y = p.y - C0.x;
      od += cuDen(p, y, cuCol(cuShear(p.xz, y), 1.5), 0.0, 2.0) * ds;
    }
  }
  var T = exp(-od * C4.z * 0.12);
  if (C5.y > 0.0) { T = mix(T, mix(0.5, 0.05, dkCol(xz + L.xz * t0, 2.0).z), C5.y); }
  T = mix(T, 0.3, rxP(RX_CLOUD2).x);
  // keep the castle itself out of deep cloud shadow more often than not
  let hc = vec2f(40.0, -40.0) - L.xz * (120.0 / L.y);
  let hero = 1.0 - smoothstep(250.0, 800.0, length(xz - hc));
  T = mix(T, max(T, 0.95), hero * (1.0 - smoothstep(0.6, 0.9, C0.z)));
  textureStore(outC, id.xy, vec4f(T, 0.0, 0.0, 1.0));
}`;

const F_COMP = /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;
@group(1) @binding(1) var normT: texture_2d<f32>;
@group(1) @binding(2) var cD: texture_2d<f32>;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let d = textureLoad(depthT, px, 0);
  if (d <= 0.0 || textureLoad(normT, px, 0).w < 0.0) { discard; }
  let rd = viewRay(i.uv);
  let dist = linearDepth(d) / max(dot(rd, view.camFwd.xyz), 0.05) * 0.001;
  let dim = vec2f(textureDimensions(cD));
  let f = i.uv * dim - 0.5; let b = floor(f); let fr = f - b;
  var acc = vec4f(0.0); var ws = 0.0; var best = vec4f(0, 0, 0, 1); var bd = 1e9;
  for (var k = 0; k < 4; k++) {
    let o = vec2f(f32(k & 1), f32(k >> 1));
    let q = clamp(vec2i(b + o), vec2i(0), vec2i(dim) - 1);
    let c = textureLoad(rxViewA, q, 0); let sd = textureLoad(cD, q, 0).y;
    let bw = mix(1.0 - fr.x, fr.x, o.x) * mix(1.0 - fr.y, fr.y, o.y);
    let diff = abs(sd - dist) / (dist + 0.02);
    let w = bw * exp(-diff * 6.0) + 1e-5 * bw;
    acc += c * w; ws += w;
    if (diff < bd) { bd = diff; best = c; }
  }
  var c = acc / max(ws, 1e-8);
  if (ws < 0.01) { c = best; }
  // distant peaks buried in the deck: let the surrounding cloud swallow them instead of leaving holes
  let C0 = rxP(RX_CLOUD0);
  let y = view.camPos.y + rd.y * dist * 1000.0;
  let deck = rxP(RX_CLOUD5).y;
  let b0 = C0.x - deck * 450.0;
  let bury = smoothstep(b0 - 150.0, b0 + mix(250.0, 350.0, deck), y) * smoothstep(1.5, 4.0, dist) * (1.0 - rxP(RX_CLOUD2).x);
  if (bury > 0.0) { c = mix(c, rxCloudPano(rd), bury * mix(0.85, 0.95, deck)); }
  return vec4f(c.rgb, 1.0 - c.a);
}`;

export async function createClouds(kit, noise, lib) {
  const r = kit.r, gpu = kit.gpu;
  const M = ['3', '3', 't', 'u', 't'];
  const o = { lib };
  const [kT, kR, kP, kS, fC] = await Promise.all([
    kit.kernel('cloud.trace', K_TRACE, [...M, 'd', 't', 'w:rgba16float', 'w:rgba16float'], o),
    kit.kernel('cloud.resolve', K_RESOLVE, ['u', 't', 't', 't', 'w:rgba16float'], o),
    kit.kernel('cloud.pano', K_PANO, [...M, 'w:rgba16float'], o),
    kit.kernel('cloud.shadow', K_SHADOW, [...M, 'w:rgba16float'], o),
    kit.fullscreen('cloud.comp', F_COMP, ['d', 't', 't'], { lib, blend: kit.ctx.BLEND.premult }),
  ]);
  if (!all(kT, kR, kP, kS, fC)) return null;
  const N = [noise.base.view, noise.detail.view, noise.weather.view];
  const U = kit.ubo('cloudU', 32);
  const pano = kit.tex('cloudPano', 768, 384), shadow = kit.tex('cloudShadow', 256, 256);
  const gP = kP.bind(...N, U.buf, noise.deck.view, pano.view), gS = kS.bind(...N, U.buf, noise.deck.view, shadow.view);
  r.setExtResource('rxTexB', pano.view); r.setExtResource('rxTexC', shadow.view);

  let S = null, frame = 0, age = 0, row = 0, fullPano = true;
  const prevVP = new Float32Array(16); let prevWind = [0, 0];
  const api = {
    pano, shadow, scale: 0.5, steps: 96, table: noise.table, interleave: false, enabled: true,
    reset() { age = 0; fullPano = true; },
    get active() { return !!S; },
    get view() { return S?.out.view; },
    ensure(view) {
      // cap the traced pixel count so 4K stays affordable
      const boost = api.boost || 1;
      let sc = Math.min(1, api.scale * boost); const maxPx = (api.maxPixels || 960 * 540) * boost * boost;
      if (view.width * view.height * sc * sc > maxPx) sc = Math.sqrt(maxPx / (view.width * view.height));
      const w = Math.max(8, Math.round(view.width * sc)), h = Math.max(8, Math.round(view.height * sc));
      if (S && S.ver === view.version && S.w === w && S.h === h) return;
      if (S) for (const t of S.tex) t.destroy();
      const mk = (l) => kit.tex(l, w, h);
      const cur = mk('cloudCur'), dep = mk('cloudDep'), out = mk('cloudOut'), hist = mk('cloudHist');
      S = { ver: view.version, w, h, cur, dep, out, hist, tex: [cur, dep, out, hist],
        gT: kT.bind(...N, U.buf, noise.deck.view, view.depthView, view.normalView, cur.view, dep.view),
        gR: kR.bind(U.buf, cur.view, dep.view, hist.view, out.view),
        gC: fC.bind(view.depthView, view.normalView, dep.view) };
      r.setExtResource('rxViewA', out.view, view);
      age = 0;
    },
    /** CPU side, before uniforms upload. */
    prepare(view, wind, fast) {
      api.ensure(view);
      const d = U.data;
      const inter = api.interleave && age > 8;
      const stride = fullPano || fast ? 1 : 8;
      if (stride === 1) row = 0; else row = (row + 1) % stride;
      const blend = age === 0 ? 1 : Math.max(fast ? 0.5 : inter ? 0.35 : 0.12, 1 / (age + 1));
      d.set([S.w, S.h, api.steps, frame % 4096, blend, row, stride, inter ? 1 : 0,
        view.position[0], Math.max(view.position[1], 20), view.position[2], age < 12 ? 3 : 1,
        wind[0] - prevWind[0], 0, wind[1] - prevWind[1], age === 0 ? 1 : 0]);
      d.set(prevVP, 16);
      api._inter = inter; api._stride = stride;
      prevWind = [wind[0], wind[1]];
    },
    pre(enc, view) {
      const g0 = r.extBindGroup(view, ['rxViewA', 'rxTexB', 'rxTexC', 'rxViewB', 'gTex0', 'rxViewVol']);
      const pass = gpu.beginComputePass(enc, 'rx.cloudMaps');
      kP.run(pass, gP, groups(pano.w), groups(Math.ceil(pano.h / api._stride)), 1, g0);
      if (fullPano || frame % 4 === 0) kS.run(pass, gS, groups(256), groups(256), 1, g0);
      pass.end();
      fullPano = false;
    },
    trace(enc, view) {
      const g0 = r.extBindGroup(view, ['rxViewA', 'rxViewB', 'gTex0', 'rxViewVol']);
      const pass = gpu.beginComputePass(enc, 'rx.clouds');
      const k = api._inter ? 2 : 1;
      kT.run(pass, S.gT, groups(Math.ceil(S.w / k)), groups(Math.ceil(S.h / k)), 1, g0);
      kR.run(pass, S.gR, groups(S.w), groups(S.h), 1, g0);
      pass.end();
      enc.copyTextureToTexture({ texture: S.out }, { texture: S.hist }, [S.w, S.h]);
      prevVP.set(view.viewProj);
      frame++; age++;
    },
    composite(enc, view) { fC.draw(enc, view.colorView, S.gC, { g0: view.globalBG, load: 'load', label: 'rx.cloudComp' }); },
    upload() { U.upload(); },
  };
  return api;
}
