// The observatory's private firmament: a baked galaxy and nebulae, procedural stars, a ringed planet and a moon.
// The same shader draws the polished floor that mirrors it.
import { SURF_WGSL, BRDF_WGSL } from '../kit/shade.js';
import { ROOM_WGSL } from './light.js';

const COMMON = /* wgsl */`
const EN_GAL = vec3f(0.80, 0.42, 0.43);
fn enEq(d: vec3f) -> vec2f { return vec2f(atan2(d.z, d.x) / 6.2831853 + 0.5, acos(clamp(d.y, -1.0, 1.0)) / 3.14159265); }
`;

const BAKE = COMMON + /* wgsl */`
fn h3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn n3(p: vec3f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3f(1, 0, 0)), u.x), mix(h3(i + vec3f(0, 1, 0)), h3(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(h3(i + vec3f(0, 0, 1)), h3(i + vec3f(1, 0, 1)), u.x), mix(h3(i + vec3f(0, 1, 1)), h3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
fn fb(p0: vec3f, o: i32) -> f32 { var p = p0; var a = 0.5; var s = 0.0; var n = 0.0; for (var i = 0; i < o; i++) { s += a * n3(p); n += a; a *= 0.5; p = p * 2.07 + vec3f(11.3, 5.1, 7.7); } return s / n; }
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let ph = (i.uv.x - 0.5) * 6.2831853; let th = i.uv.y * 3.14159265;
  let d = vec3f(cos(ph) * sin(th), cos(th), sin(ph) * sin(th));
  let G = normalize(EN_GAL);
  let core = normalize(vec3f(-0.3, 0.6, -0.75));
  let C = normalize(core - G * dot(core, G));
  let lat = dot(d, G);
  let w = vec3f(fb(d * 3.0, 4), fb(d * 3.0 + 9.0, 4), fb(d * 3.0 + 21.0, 4)) - 0.5;
  let q = d + w * 0.35;
  let bulge = pow(max(dot(d, C), 0.0), 5.0);
  let width = 0.09 + 0.08 * bulge;
  let band = exp(-pow(abs(lat + w.x * 0.12) / width, 1.6));
  let clump = fb(q * 7.0, 6);
  let fine = fb(q * 28.0, 4);
  var mw = band * (0.25 + 1.6 * smoothstep(0.3, 0.75, clump)) * (0.6 + 0.8 * fine) * (0.55 + 1.8 * bulge);
  // dust lanes
  let lane = exp(-pow(abs(lat + w.y * 0.10 + 0.01) / (width * 0.35), 2.0));
  let dn = fb(q * 9.0 + 4.0, 7); let ridge = 1.0 - abs(fb(q * 16.0 + 8.0, 5) - 0.5) * 2.0;
  let dust = smoothstep(0.45, 0.7, dn) * (0.25 + lane * 0.9) + smoothstep(0.86, 0.98, ridge) * lane * 0.5;
  mw *= 1.0 - clamp(dust, 0.0, 0.8);
  var c = mix(vec3f(0.42, 0.52, 0.85), vec3f(1.0, 0.78, 0.55), clamp(bulge * 1.3 + clump * 0.3 - 0.1, 0.0, 1.0)) * mw * 0.075;
  // faint nebulae
  let neb = smoothstep(0.52, 0.8, fb(q * 4.0 + 40.0, 6)) * (0.3 + band);
  let neb2 = smoothstep(0.55, 0.85, fb(q * 5.0 + 70.0, 6));
  c += vec3f(0.75, 0.25, 0.28) * neb * 0.03 * (0.5 + fine);
  c += vec3f(0.15, 0.45, 0.6) * neb2 * 0.02 * (0.5 + fine);
  // a distant spiral
  let sd = normalize(vec3f(-0.7, 0.45, 0.55));
  let t1 = normalize(cross(sd, vec3f(0.3, 1, 0))); let t2 = cross(sd, t1);
  if (dot(d, sd) > 0.9) {
    let p = vec2f(dot(d, t1), dot(d, t2) * 2.2) * 14.0; let r = length(p); let a = atan2(p.y, p.x);
    let arms = 0.5 + 0.5 * sin(a * 2.0 - log(r + 0.05) * 5.0);
    c += vec3f(0.8, 0.8, 1.0) * exp(-r * 3.0) * (0.3 + arms * 0.9) * 0.25 + vec3f(1.0, 0.85, 0.65) * exp(-r * 14.0) * 0.5;
  }
  return vec4f(c, clamp(band * (0.4 + clump) * (1.0 - dust * 0.6), 0.0, 1.0));
}`;

const CODE = SURF_WGSL + BRDF_WGSL + ROOM_WGSL + COMMON + /* wgsl */`
@group(3) @binding(7) var enSkyT: texture_2d<f32>;
@group(3) @binding(8) var<uniform> enSkyU: array<vec4f, 2>; // x rotation, y star boost, z aurora, w meteor burst ; planet dir

fn enRotY(d: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return vec3f(c * d.x - s * d.z, d.y, s * d.x + c * d.z); }

fn enStars(d: vec3f, scale: f32, dens: f32, px: f32, gain: f32) -> vec3f {
  // cube-face cells
  let a = abs(d); var uv: vec2f; var face: f32;
  if (a.x >= a.y && a.x >= a.z) { uv = d.zy / a.x; face = sign(d.x); } else if (a.y >= a.z) { uv = d.xz / a.y; face = 3.0 + sign(d.y); } else { uv = d.xy / a.z; face = 6.0 + sign(d.z); }
  uv = atan(uv) * 1.2732;
  let g = uv * scale; let id = floor(g); let f = fract(g);
  let h = hash33(vec3f(id, face + scale));
  if (h.z > dens) { return vec3f(0); }
  let h2 = hash33(vec3f(id + 71.0, face * 3.0 + scale));
  let o = f - (0.25 + 0.5 * h.xy);
  let r = length(o);
  let mag = pow(h2.x, 10.0);
  let raw = px * scale * 1.27;
  let sz = clamp(raw * 0.75, 0.015, 0.16);
  let energy = min(1.0, (sz * sz) / max(raw * raw * 0.56, 1e-6));
  let core = exp(-r * r / (sz * sz));
  let halo = exp(-r / (sz * 3.0 + 0.02)) * mag * 0.08 * (1.0 - smoothstep(0.12, 0.24, r));
  let tw = 0.8 + 0.2 * sin(world.time.x * (1.5 + h2.y * 3.0) + h.x * 90.0);
  let col = mix(mix(vec3f(1.0, 0.75, 0.55), vec3f(1.0, 0.97, 0.92), smoothstep(0.0, 0.4, h2.z)), vec3f(0.7, 0.8, 1.0), smoothstep(0.55, 1.0, h2.z));
  return col * (core * (0.05 + h2.y * 0.08 + mag * 5.0) * energy + halo * 3.0) * tw * gain;
}

fn enFirmament(d0: vec3f, px: f32, detail: f32) -> vec3f {
  let U = enSkyU[0];
  let d = enRotY(d0, U.x);
  let up = d0.y;
  // night gradient
  let hz = vec3f(0.012, 0.018, 0.036);
  var c = mix(hz, vec3f(0.0022, 0.0034, 0.009), smoothstep(0.0, 0.55, up));
  if (up < 0.0) { c = mix(hz, vec3f(0.002, 0.003, 0.008), smoothstep(0.0, -0.45, up)); }
  c += vec3f(0.010, 0.012, 0.014) * exp(-abs(up) * 12.0);
  let sky = textureSampleLevel(enSkyT, enSmp, enEq(d), 0.0);
  c += sky.rgb * (1.0 + U.y * 0.5);
  let sb = (1.0 + U.y) * detail;
  c += enStars(d, 30.0, 0.22, px, 1.4 * sb);
  c += enStars(d, 80.0, 0.16 + sky.a * 0.3, px, 0.6 * sb);
  if (detail > 0.8) { c += enStars(d, 170.0, 0.06 + sky.a * 0.6, px, 0.4 * sb); }

  // aurora veil
  if (U.z > 0.01 && up > 0.02) {
    let t = world.time.x * 0.03;
    var acc = vec3f(0);
    for (var i = 0; i < 10; i++) {
      let hgt = 1.0 + f32(i) * 0.06;
      let p = d0.xz / (up + 0.08) * hgt;
      let wv = tnoise(p * 0.05 + vec2f(t, 0.0)).r;
      let cur = abs(sin(p.x * 0.9 + wv * 7.0 + t * 2.0));
      let m = exp(-cur * 9.0) * smoothstep(0.35, 0.7, tnoise(p * 0.03 + 0.3).g);
      acc += mix(vec3f(0.1, 0.8, 0.45), vec3f(0.5, 0.2, 0.6), f32(i) / 10.0) * m * (1.0 - f32(i) / 11.0);
    }
    c += acc * 0.006 * U.z * smoothstep(0.02, 0.25, up);
  }

  // meteors
  let nm = 2 + i32(U.w * 6.0);
  for (var i = 0; i < nm; i++) {
    let per = 5.0 + f32(i) * 1.7 - U.w * 3.0;
    let tt = world.time.x / per + f32(i) * 0.37; let k = floor(tt); let ph = fract(tt) * 5.0;
    if (ph < 1.0) {
      let h = hash33(vec3f(k, f32(i), 3.0));
      let s0 = normalize(vec3f(h.x - 0.5, 0.25 + h.y * 0.6, h.z - 0.5));
      let dir = normalize(cross(s0, vec3f(h.y - 0.5, 0.3, h.x - 0.2)));
      let nrm = normalize(cross(s0, dir));
      let along = dot(d0, dir); let off = abs(dot(d0, nrm));
      let head = ph * 0.5 - 0.2; let tail = head - along;
      if (dot(d0, s0) > 0.5 && tail > 0.0 && tail < 0.18) { c += vec3f(0.8, 0.9, 1.0) * exp(-off / max(px, 0.0008)) * (1.0 - tail / 0.18) * sin(ph * PI) * 2.5; }
    }
  }

  // ringed planet
  let P = normalize(enSkyU[1].xyz);
  let pr = 0.085;
  let cp = dot(d0, P);
  if (cp > 0.95) {
    let t1 = normalize(cross(vec3f(0.25, 1, 0.1), P)); let t2 = cross(P, t1);
    let q = vec2f(dot(d0, t1), dot(d0, t2)) / pr;
    let L = normalize(vec3f(-0.8, 0.4, 0.45));
    let r2 = dot(q, q);
    let rq = vec2f(q.x, q.y / 0.28); let rr = length(rq);
    var ring = 0.0;
    if (rr > 1.35 && rr < 2.4) { ring = (0.35 + 0.65 * tnoise(vec2f(rr * 1.7, 0.3)).r) * smoothstep(1.35, 1.5, rr) * (1.0 - smoothstep(2.25, 2.4, rr)) * (1.0 - 0.85 * (1.0 - smoothstep(0.02, 0.05, abs(rr - 2.0)))); }
    let ringC = vec3f(0.75, 0.66, 0.52) * 0.07;
    let aa = px / pr * 1.5;
    if (q.y > 0.0 || r2 > 1.0) { c = mix(c, ringC, ring * 0.85 * select(1.0, 0.15, q.x > 0.6 && abs(q.y + q.x * 0.25) < 0.9 && r2 > 1.0)); }
    if (r2 < 1.0 + aa) {
      let n = vec3f(q, sqrt(max(1.0 - r2, 0.0)));
      let bands = tnoise(vec2f(q.x * 0.08 + world.time.x * 0.002, q.y * 0.9)).r * 0.6 + tnoise(vec2f(q.x * 0.2, q.y * 3.0)).g * 0.4;
      let alb = mix(vec3f(0.55, 0.42, 0.30), vec3f(0.85, 0.76, 0.60), smoothstep(0.3, 0.7, bands));
      let lit = smoothstep(-0.1, 0.8, dot(n, L));
      let body = alb * (lit * 0.13 + 0.002) + vec3f(0.3, 0.4, 0.6) * pow(1.0 - n.z, 3.0) * lit * 0.05;
      c = mix(c, body, 1.0 - smoothstep(1.0 - aa, 1.0, sqrt(r2)));
    }
    if (q.y <= 0.0 && r2 <= 1.0) { c = mix(c, ringC, ring * 0.85); }
    c += vec3f(0.5, 0.45, 0.4) * exp(-sqrt(r2) * 1.5) * 0.01;
  }
  // small moon
  let M = normalize(vec3f(0.75, 0.42, 0.5));
  let cm = dot(d0, M);
  if (cm > 0.97) {
    let t1 = normalize(cross(vec3f(0, 1, 0), M)); let t2 = cross(M, t1);
    let q = vec2f(dot(d0, t1), dot(d0, t2)) / 0.028; let r2 = dot(q, q);
    c += vec3f(0.5, 0.6, 0.8) * exp(-sqrt(r2) * 0.9) * 0.05;
    if (r2 < 1.0) {
      let n = vec3f(q, sqrt(1.0 - r2));
      let alb = 0.55 + 0.45 * smoothstep(0.35, 0.65, tnoise(q * 0.25).r);
      c = vec3f(0.9, 0.92, 1.0) * alb * (smoothstep(-0.05, 0.6, dot(n, normalize(vec3f(0.8, 0.3, 0.2)))) * 0.5 + 0.005);
    }
  }
  return c;
}
`;

const SHADE = `fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let px = si.footprint / max(si.dist, 1e-3);
  var c: vec3f;
  if (si.user.x < 0.5) {
    c = enFirmament(-si.V, px, 1.0);
  } else {
    // polished obsidian floor mirroring the sky
    let base = enShadeRoom(si, s);
    let n = normalize(mix(vec3f(0, 1, 0), s.normal, 0.08));
    let R = reflect(-si.V, n);
    let fr = 0.06 + 0.6 * pow(1.0 - max(dot(n, si.V), 0.0), 4.0);
    let sh = mix(0.5, 1.0, enShadowAt(si.worldPos, vec3f(0, 1, 0), si.fragCoord));
    c = enFog(base + enFirmament(vec3f(R.x, abs(R.y), R.z), px * 1.2, 0.3) * fr * si.extra.x * sh * (1.0 - s.metallic), si.worldPos);
  }
  return vec4f(enTone(c), 1.0);
}`;

export async function createSky(ctx, kit, lighting) {
  const gpu = ctx.gpu;
  const U = new Float32Array([0, 0, 0.6, 0, -0.55, 0.32, -0.77, 0]);
  const ubuf = gpu.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  gpu.write(ubuf, U);
  const W = 2048, H = 1024;
  const tex = gpu.createTexture({ label: 'ench.sky', size: [W, H], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const view = tex.createView();
  const pipeP = gpu.fullscreen('ench_skybake', BAKE, { format: 'rgba16float' });
  let pipe = null;
  const [p0, shader] = await Promise.all([
    ctx.background ? ctx.background(pipeP.then((p) => { pipe = p; })) : pipeP,
    ctx.renderer.createShader({ name: 'ench_sky', bindings: [...lighting.bindings, { type: 'texture', resource: view }, { type: 'uniform', resource: ubuf }], code: CODE, vertex: kit.vertex,
      surface: 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { if (si.user.x > 0.5) { enSurface(si, s); } }', shade: SHADE }),
  ]);
  if (p0) pipe = p0;
  let baked = false;
  const sky = {
    U, shader,
    mat: ctx.materials.register('ench_p_sky', { shader, castShadow: false, doubleSided: true, unlit: true, roughness: 1 }),
    floor: ctx.materials.register('ench_p_skyfloor', { base: 'ench_p_marbleDark', shader, color: [0.025, 0.028, 0.036], roughness: 0.3 }),
    chart: ctx.materials.register('ench_p_skychart', { base: 'ench_p_chart', shader }),
    bake() {
      if (baked || !pipe) return; baked = true;
      const enc = gpu.device.createCommandEncoder();
      const p = enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store' }] });
      p.setPipeline(pipe); p.draw(3); p.end(); gpu.device.queue.submit([enc.finish()]);
    },
    bind: (rig) => shader.makeBindGroup([...rig.res, view, ubuf]),
    flush: () => gpu.write(ubuf, U),
  };
  return sky;
}
