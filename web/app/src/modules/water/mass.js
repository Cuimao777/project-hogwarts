// Silhouettes of large bodies gliding just under the surface. At grazing angles Fresnel hides
// anything submerged, so from low viewpoints the shape is laid out in view-angle space around
// its true bearing. When another module composites its own silhouette, `settings.shadow` scales
// that contribution instead of drawing a second one.
import { clamp, smoothstep, damp, DEG } from '../../engine/math.js';
import { tex, ubuf, bgl, drawFS } from './util.js';

export const MASS_WGSL = /* wgsl */`
fn lkMass(col: vec3f, P: vec3f, rd: vec3f, g: vec2f) -> vec3f {
  let A = lkU.mass[0]; let B = lkU.mass[1];
  let cam = view.camPos.xyz; let ch = max(cam.y - lkU.time.z, 0.05);
  let toM = A.xy - cam.xz; let D = max(length(toM), 1.0); let fw = toM / D; let rt = vec2f(-fw.y, fw.x);
  let Tr = refract(rd, vec3f(0, 1, 0), 0.75);
  let phys = P.xz + Tr.xz * (B.z / max(-Tr.y, 0.25)) - A.xy;
  let art = 1.0 - smoothstep(12.0, 40.0, ch);
  let hd = normalize(rd.xz + vec2f(1e-6, 0.0));
  let az = atan2(dot(hd, rt), dot(hd, fw));
  let dep = asin(clamp(-rd.y, 0.0, 1.0));
  let d0 = lkU.look.x;
  let Ka = B.x / max(d0 * 0.75, 0.02);
  let Kl = max(Ka * 0.4, B.x * 1.6 / max(atan(view.camFwd.w) * view.camRight.w * 0.95, 0.3));
  let along = (d0 - dep) * Ka;
  var rel = mix(phys, fw * along + rt * az * Kl, art);
  let t = lkU.time.x;
  let w3 = lkBake(vec2f(az * 1.5, dep * 14.0) + vec2f(t * 0.01, t * 0.02), 1, 2.0).rg - 0.5;
  rel += w3 * 1.8 + clamp(g * 8.0, vec2f(-1.0), vec2f(1.0));
  let a = dot(rel, A.zw) / B.x; let b = dot(rel, vec2f(-A.w, A.z)) / B.y;
  if (abs(a) > 3.2 || abs(b) > 6.0) { return col; }
  // spindle mantle, a pair of fins and trailing arms
  let w = sqrt(max(1.0 - a * a, 0.0)) * (0.8 - 0.3 * a);
  let fin = max(0.0, 1.0 - abs(a - 0.6) * 3.0) * 0.9;
  let wd = max(w, fin);
  var m = (1.0 - smoothstep(wd - 0.35, wd + 0.45, abs(b))) * (1.0 - smoothstep(0.8, 1.15, abs(a)));
  let tail = saturate((-a - 0.5) / 1.6);
  let sway = sin(a * 3.5 + t * 0.9) * 0.35 * tail;
  let fan = (b + sway) / (0.8 + tail * 1.4);
  let strands = smoothstep(0.1, 0.8, cos(fan * 11.0) * 0.5 + 0.5);
  m = max(m, strands * (1.0 - tail) * smoothstep(-0.4, -0.8, a) * (1.0 - smoothstep(0.7, 1.1, abs(fan))) * 0.85);
  let e = length(vec2f(max(a, a * 0.6), b * 0.75));
  let halo = exp(-max(e - 0.8, 0.0) * 2.2) * (1.0 - m) * (1.0 - smoothstep(2.2, 3.0, e));
  let k = B.w * (1.0 - smoothstep(500.0, 900.0, D)) * smoothstep(0.0, 0.025, -rd.y + (1.0 - art));
  let night = lkU.look.w;
  let expo = 1.0 / max(world.world.y, 0.05);
  let swirl = lkBake(rel / 40.0 + vec2f(t * 0.01, 0.0), 1, 3.0).r;
  return col * (1.0 - clamp(m * mix(0.55, 0.75, night) * k, 0.0, 0.94)) + vec3f(0.42, 0.68, 0.78) * halo * (0.5 + 0.9 * swirl) * 0.08 * night * k * expo;
}
`;

const SCALE = /* wgsl */`
@group(0) @binding(0) var pre: texture_2d<f32>;
@group(0) @binding(1) var post: texture_2d<f32>;
@group(0) @binding(2) var<uniform> K: vec4f;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  let a = textureLoad(pre, px, 0); let b = textureLoad(post, px, 0);
  let d = b.rgb - a.rgb;
  if (K.x <= 1.0) { return vec4f(max(a.rgb + d * K.x, vec3f(0.0)), b.a); }
  // Above 1, deepen the darkening measured over a small neighbourhood, so that reflections the
  // other pass merely displaced are not amplified, and lift any glow only gently.
  let dim = vec2i(textureDimensions(pre)) - 1;
  let st = max(2, dim.y / 120);
  var sa = vec3f(0.0); var sb = vec3f(0.0);
  for (var j = -2; j <= 2; j++) { for (var q = -2; q <= 2; q++) {
    let o = clamp(px + vec2i(q * st * 2, j * st), vec2i(0), dim);
    sa += textureLoad(pre, o, 0).rgb; sb += textureLoad(post, o, 0).rgb;
  } }
  let w = vec3f(0.2126, 0.7152, 0.0722);
  let la = max(dot(sa, w), 1e-5); let lb = dot(sb, w);
  let r = clamp(lb / la, 0.02, 1.0);
  let extra = max(pow(r, K.x - 1.0), min(1.0, 0.03 / r));
  let glow = max(d, vec3f(0.0)) * (0.5 * (K.x - 1.0)) * smoothstep(1.0, 1.15, lb / la);
  return vec4f(max(b.rgb * extra + glow, vec3f(0.0)), b.a);
}`;

export async function createMass(ctx, W) {
  const { gpu, renderer, device } = ctx;
  const M = { x: 0, z: 0, dx: 1, dz: 0, len: 16, wid: 6, depth: 4, k: 0, src: null, dep: 0.15, ext: null, extCheck: -1e9 };
  let R = null, armed = false;
  const u = ubuf(gpu, 'massK', 16), kd = new Float32Array(4);
  const L = bgl(device, ['t', 't', 'u'], GPUShaderStage.FRAGMENT);
  const pipe = await gpu.fullscreen('water.massK', SCALE, { layout: device.createPipelineLayout({ bindGroupLayouts: [L] }) });

  const findExt = () => {
    const f = renderer.frameIndex;
    if (f - M.extCheck > 120 || (M.ext && !renderer.passes.includes(M.ext))) {
      M.extCheck = f;
      M.ext = renderer.passes.find((p) => p.stage === 'afterWater' && /squid/i.test(p.name) && p.order > -50 && p.order < 40) || null;
    }
    return M.ext && M.ext.enabled ? M.ext : null;
  };

  M.write = (U, cam, dt, on) => {
    const ext = findExt();
    let best = null, bd = 1e9;
    if (on) for (const s of W.waves.swells) {
      if (s.pulse || s.shadow === false || s.shadow === 0) continue;
      if (ext && s.squid && !s.local) continue;
      const d = Math.hypot(s.x - cam.position[0], s.z - cam.position[2]);
      if (d < bd && d < 900) { bd = d; best = s; }
    }
    if (best !== M.src) {
      M.k = damp(M.k, 0, 3, dt);
      if (M.k < 0.02 || !on) { M.src = best; M.k = 0; M.fresh = true; }
    }
    const s = M.src;
    if (s) {
      const half = (cam.fov * DEG) / 2, pitch = Math.asin(clamp(cam.forward[1], -1, 1));
      const tgt = clamp(half - pitch, 0.08, 0.7) * 0.56;
      M.dep = M.fresh ? tgt : damp(M.dep, tgt, 0.5, dt); M.fresh = false;
      M.x = s.x; M.z = s.z; M.dx = s.dx; M.dz = s.dz; M.len = s.len * 1.05; M.wid = s.wid * 0.8;
      M.depth = clamp(W.level - s.y - 2, 0.5, 12);
      const gain = typeof s.shadow === 'number' ? s.shadow : 1;
      if (s === best) M.k = damp(M.k, s.dying || s.dead ? 0 : gain * (1 - smoothstep(12, 28, W.level - s.y)), 0.8, dt);
    }
    U.setAt('mass', 0, M.x, M.z, M.dx, M.dz);
    U.setAt('mass', 1, M.len, M.wid, M.depth, on ? M.k * Math.max(0, W.tune.shadow) : 0);
    return M.dep;
  };

  const want = () => {
    const k = W.tune.shadow;
    return Math.abs(k - 1) > 0.01 && W.state.drawn && W.state.mode === 0 && !renderer.debugMode && W.inter.squidLive?.() && findExt();
  };
  renderer.addPass({ name: 'water.massPre', stage: 'afterWater', order: -49, execute(c) {
    armed = false;
    if (!pipe || !want()) return;
    if (!R || R.ver !== c.view.version) {
      R?.a.destroy(); R?.b.destroy();
      const a = tex(gpu, 'massPre', c.width, c.height), b = tex(gpu, 'massPost', c.width, c.height);
      R = { ver: c.view.version, a, b, bg: gpu.bindGroup(L, [a.createView(), b.createView(), u]) };
    }
    kd[0] = clamp(W.tune.shadow, 0, 3); gpu.write(u, kd);
    c.encoder.copyTextureToTexture({ texture: c.view.color }, { texture: R.a }, [c.width, c.height]);
    armed = true;
  } });
  renderer.addPass({ name: 'water.massK', stage: 'afterWater', order: 39, execute(c) {
    if (!armed) return; armed = false;
    c.encoder.copyTextureToTexture({ texture: c.view.color }, { texture: R.b }, [c.width, c.height]);
    drawFS(gpu, c.encoder, 'water.massK', c.colorView, pipe, [R.bg]);
  } });
  return M;
}
