// Smoke plumes, locomotive steam and distance-stable lamp glows.
import { MeshBuilder } from '../../engine/geometry.js';

const PUFF_GEN = /* wgsl */`
@group(0) @binding(0) var outT: texture_storage_2d<rgba8unorm, write>;
fn h3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.zyx + 31.32); return fract((q.x + q.y) * q.z); }
fn vn(p: vec3f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h3(i), h3(i + vec3f(1,0,0)), u.x), mix(h3(i + vec3f(0,1,0)), h3(i + vec3f(1,1,0)), u.x), u.y),
             mix(mix(h3(i + vec3f(0,0,1)), h3(i + vec3f(1,0,1)), u.x), mix(h3(i + vec3f(0,1,1)), h3(i + vec3f(1,1,1)), u.x), u.y), u.z); }
fn fbm(p: vec3f) -> f32 { var a = 0.5; var s = 0.0; var q = p; for (var i = 0; i < 4; i++) { s += a * vn(q); q = q * 2.07 + vec3f(3.1, 1.7, 5.3); a *= 0.5; } return s / 0.9375; }
fn billow(p: vec3f) -> f32 { var a = 0.55; var s = 0.0; var q = p; for (var i = 0; i < 4; i++) { s += a * abs(vn(q) * 2.0 - 1.0); q = q * 2.13 + vec3f(1.3, 7.1, 2.9); a *= 0.5; } return s; }
// an irregular cluster of soft lobes, torn by warped noise
fn dens(p: vec3f, seed: f32, cheap: bool) -> f32 {
  let r = length(p);
  if (r > 1.05) { return 0.0; }
  let o = vec3f(seed * 17.3, seed * 5.1, seed * 3.7);
  let w = vec3f(vn(p * 1.7 + o), vn(p * 1.7 + o + 9.0), vn(p * 1.7 + o + 21.0)) - 0.5;
  let q = p + w * 0.55;
  var shape = 1.0 - length(q) / 0.62;
  for (var i = 0; i < 5; i++) {
    let fi = f32(i) + seed * 7.0;
    let c = (vec3f(h3(vec3f(fi, 1.0, 2.0)), h3(vec3f(fi, 5.0, 3.0)), h3(vec3f(fi, 8.0, 4.0))) - 0.5) * vec3f(0.85, 0.85, 0.5);
    shape = max(shape, 1.0 - length(q - c) / (0.34 + 0.16 * h3(vec3f(fi, 3.0, 9.0))));
  }
  if (shape < -0.75) { return 0.0; }
  var n = 0.5; var b = 0.3;
  if (cheap) { n = vn(q * 2.6 + o) * 0.67 + vn(q * 5.4 + o) * 0.33; } else { n = fbm(q * 2.6 + o); b = billow(q * 3.4 + o); }
  let d = shape * 0.9 + (n - 0.5) * 1.5 + (b - 0.3) * 0.9;
  return clamp(d * 1.6, 0.0, 1.0) * (1.0 - smoothstep(0.72, 0.97, r));
}
// 2x2 atlas. rgb = light arriving from +x, +y, +z; a = optical depth (normalised)
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let cell = id.xy / 256u; let seed = f32(cell.x + cell.y * 2u) + 1.0;
  let uv = (vec2f(id.xy % 256u) + 0.5) / 256.0 * 2.0 - 1.0;
  let jit = h3(vec3f(vec2f(id.xy), 3.0));
  var T = 1.0; var L = vec3f(0.0); var OD = 0.0;
  var dd = array<vec3f, 3>(vec3f(1, 0, 0), vec3f(0, 1, 0), vec3f(0, 0, 1));
  let N = 28;
  for (var i = 0; i < N; i++) {
    let z = 0.95 - (f32(i) + jit) * (1.9 / f32(N));
    let p = vec3f(uv.x, -uv.y, z);
    let d = dens(p, seed, false);
    if (d > 0.01) {
      OD += d * (1.9 / f32(N));
      if (T > 0.05) {
        let a = 1.0 - exp(-d * 0.35);
        var l = vec3f(0.0);
        for (var k = 0; k < 3; k++) { var od = 0.0; for (var j = 1; j <= 4; j++) { od += dens(p + dd[k] * (f32(j) - 0.5 + jit) * 0.15, seed, true); } l[k] = exp(-od * 0.55); }
        L += l * a * T; T *= 1.0 - a;
      }
    }
  }
  let a = 1.0 - T;
  textureStore(outT, id.xy, vec4f(select(vec3f(0.8), L / max(a, 1e-3), a > 0.01), clamp(OD * 1.25, 0.0, 1.0)));
}`;

const SMOKE_COMMON = /* wgsl */`
@group(3) @binding(0) var<uniform> fxU: array<vec4f, 4>; // [0] x density, y glow, z time; [1] warm pos+radius; [2] warm color
@group(3) @binding(1) var puffTex: texture_2d<f32>;
struct Puff { c: vec3f, size: f32, alpha: f32, shade: f32, rot: f32, seed: f32, ero: f32 };

fn fxEmit(v: ptr<function, VertexData>, P: Puff) {
  let corner = (*v).localPos.xy;
  let toC = view.camPos.xyz - P.c; let d = length(toC); let V = toC / max(d, 1e-3);
  var R = cross(vec3f(0, 1, 0), V); if (dot(R, R) < 1e-6) { R = vec3f(1, 0, 0); } R = normalize(R); let U = cross(V, R);
  let cs = cos(P.rot); let sn = sin(P.rot);
  let R2 = R * cs + U * sn; let U2 = U * cs - R * sn;
  let a = P.alpha * smoothstep(P.size * 0.5, P.size * 2.0 + 1.0, d);
  let sz = select(P.size, 0.0, a < 0.003);
  (*v).worldPos = P.c + (R2 * corner.x + U2 * corner.y) * sz;
  let L = world.lightDir.xyz;
  let l = vec3f(dot(L, R2), dot(L, U2), dot(L, V));
  let cell = floor(fract(P.seed * 7.7) * 4.0);
  let co = vec2f(cell - 2.0 * floor(cell / 2.0), floor(cell / 2.0));
  (*v).uv = (vec2f(corner.x, -corner.y) * 0.49 + 0.5 + co) * 0.5;
  (*v).localPos = l;
  (*v).worldNormal = V;
  var sh = 1.0; if (a >= 0.003) { sh = sunShadow(P.c + L * P.size * 0.5, L, vec2f(0.0)); }
  (*v).color = vec4f(P.shade, a, P.ero, sh);
  (*v).extra = vec4f(corner * 0.5 + 0.5, (R2.y * corner.x + U2.y * corner.y) * 0.5 + 0.5, 0.0);
  (*v).user = vec2f(P.size, P.seed);
}
`;

const SMOKE_SHADE = /* wgsl */`

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let tx = textureSampleLevel(puffTex, linearClamp, si.uv, 0.0);
  let ero = si.color.z;
  let q = si.extra.xy * 2.0 - 1.0;
  // optical depth thins with age, eating the wisps first
  let od = max(tx.a - ero * 0.45, 0.0) / (1.0 - ero * 0.3);
  var a = 1.0 - exp(-od * 3.2);
  a *= 1.0 - smoothstep(0.75, 1.0, length(q));
  let sd = linearDepth(sceneDepthAt(si.fragCoord));
  let pd = dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz);
  a *= saturate1((sd - pd) / max(si.user.x * 0.8, 0.1));
  a = saturate1(a * si.color.y);
  if (a < 0.003) { discard; }
  let l = si.localPos;
  // directional self-shadowing from the baked lobes; the far side is approximated by the inverse
  let lx = select(mix(0.25, 0.75, 1.0 - tx.r) * (0.6 + 0.8 * saturate1(-q.x * 0.5 + 0.5)), tx.r, l.x > 0.0);
  let ly = select(mix(0.25, 0.75, 1.0 - tx.g) * (0.6 + 0.8 * saturate1(-q.y * 0.5 + 0.5)), tx.g, l.y > 0.0);
  let lz = select(0.25 + 0.6 * (1.0 - saturate1(tx.a * 1.3)), tx.b, l.z > 0.0);
  let w3 = l * l;
  let det = lx * w3.x + ly * w3.y + lz * w3.z;
  let nrm = normalize(vec3f(q * 0.8, 0.8));
  let wrapd = saturate1(dot(nrm, l) * 0.5 + 0.5);
  let lit = mix(0.12, 1.05, saturate1((det - 0.1) * 1.15 + wrapd * 0.3));
  let mu = saturate1(-l.z);
  let phase = 0.34 + 0.25 * mu * mu + 0.6 * pow(mu, 8.0) * (1.0 - saturate1(tx.a));
  let alb = si.color.x;
  let up = si.extra.z * 2.0 - 1.0;
  let amb = ambientDiffuse(si.worldPos, normalize(vec3f(si.V.x * 0.5, 0.7 + up * 0.4, si.V.z * 0.5)), 0.0) * (0.55 + 0.5 * tx.b) * (0.85 + 0.25 * up);
  var c = alb * (world.lightColor.rgb * (lit * phase) * mix(0.12, 1.0, si.color.w) + amb);
  let wl = fxU[1];
  if (wl.w > 0.0) { let dv = wl.xyz - si.worldPos; let d2 = dot(dv, dv); c += alb * fxU[2].rgb * saturate1(1.0 - d2 / (wl.w * wl.w)) / (1.0 + d2 * 0.2); }
  let ci = clusterIndex(si.fragCoord, pd); let cnt = min(clusterCount(ci), 3u);
  for (var i = 0u; i < cnt; i++) { let Lg = clusterLight(ci, i); c += alb * Lg.color.rgb * lightAttenuation(Lg, si.worldPos) * 0.08; }
  c += vec3f(world.lightning.x * 0.3) * alb;
  if (world.render.y > 0.5) { let f = fogEval(view.camPos.xyz, si.worldPos); c = c * f.a + f.rgb; }
  return vec4f(c * a, a);
}`;

const NOSURF = 'fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {}';
const NPUFF = 40;
const PLUME_VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x scale, y strength, z darkness, w seed
  let k = (*v).user.x; let o = (*v).origin;
  let life = 16.0;
  let tt = world.time.x / life + k / ${NPUFF}.0 + ip.w * 13.0;
  let lin = fract(tt); let cyc = floor(tt); let age = lin * (0.35 + 0.65 * lin); // denser near the pot
  let r1 = hash11(cyc * 1.37 + k * 7.1 + ip.w * 91.0); let r2 = hash11(cyc * 3.11 + k * 1.3 + ip.w * 17.0);
  let t = age * life; let born = world.time.x - t;
  let ws = world.wind.z; let wd = vec3f(world.wind.x, 0.0, world.wind.y);
  let sc = ip.x;
  let rise = (3.2 * (1.0 - exp(-t * 0.35)) + t * 0.55) * sc * (1.0 - 0.4 * saturate1(ws));
  let carry = (ws * 3.6 + 0.25) * max(t - 1.5 * (1.0 - exp(-t / 1.5)), 0.0);
  let side = vec3f(-wd.z, 0.0, wd.x);
  let m1 = sin(born * 0.45 + ip.w * 40.0) + 0.6 * sin(born * 1.3 + ip.w * 9.0);
  let m2 = sin(born * 0.37 + ip.w * 17.0) + 0.5 * sin(born * 1.1 + ip.w * 3.0);
  var P: Puff;
  let spread = (0.05 + t * 0.1) * sc;
  P.c = o + vec3f(0, rise + m2 * t * 0.07 * sc, 0) + wd * carry + side * ((m1 * t * 0.12) * sc + (r1 - 0.5) * spread * 1.6) + wd * ((r2 - 0.5) * spread * 1.6 + m2 * t * 0.06) + vec3f(0, (r1 - r2) * spread * 0.5, 0);
  P.size = (0.55 + 0.22 * t + 0.6 * sqrt(t)) * sc * (0.8 + 0.4 * r2);
  let gust = 0.8 + 0.2 * sin(born * 0.6 + ip.w * 30.0);
  P.alpha = smoothstep(0.0, 0.012, age) * pow(1.0 - age, 1.5) * mix(0.3, 0.55, smoothstep(0.0, 0.3, age)) * ip.y * fxU[0].x * gust;
  P.shade = mix(0.62, 0.28, ip.z) * mix(0.9, 1.1, age);
  P.rot = r1 * 6.283 + t * (r2 - 0.5) * 0.25;
  P.seed = r1 + r2; P.ero = 0.1 + age * 0.75;
  fxEmit(v, P);
}`;

const STEAM_VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  // instance: origin = centre; params = size, alpha, age01, seed ; m0.x = shade
  let ip = (*v).instParams;
  var P: Puff;
  P.c = (*v).origin; P.size = ip.x; P.alpha = ip.y; P.seed = fract(ip.w);
  P.shade = (*v).model[0].x;
  P.ero = ip.z * 1.1;
  P.rot = ip.w * 6.283 + ip.z * (fract(ip.w * 13.1) - 0.5) * 2.5;
  fxEmit(v, P);
}`;

const GLOW_VERT = /* wgsl */`
@group(3) @binding(0) var<uniform> fxU: array<vec4f, 4>;
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x size, y group, z strength, w seed
  let o = (*v).origin; let corner = (*v).localPos.xy;
  let toC = view.camPos.xyz - o; let d = length(toC); let V = toC / max(d, 1e-3);
  let px = d * 2.0 * view.camFwd.w * view.viewport.w;
  let g = lightGroup(u32(ip.y)).a;
  let night = world.skyHorizon.w;
  let base = ip.x * 0.9;
  let size = max(base * (1.0 + world.weather.w * 1.5 + world.weather.y * 0.5), px * 3.5);
  // near: soft halo; far: keep a visible sparkle with partial energy conservation
  let energy = mix(1.0, clamp(pow(base / size, 0.6) * 2.6, 0.7, 2.0), smoothstep(60.0, 400.0, d));
  let tw = 0.85 + 0.15 * sin(world.time.x * (2.0 + ip.w * 3.0) + ip.w * 50.0);
  let k = g * night * ip.z * energy * tw * fxU[0].y * mix(0.35, 1.0, smoothstep(10.0, 120.0, d));
  var R = cross(vec3f(0, 1, 0), V); if (dot(R, R) < 1e-6) { R = vec3f(1, 0, 0); } R = normalize(R); let U = cross(V, R);
  let s = select(size, 0.0, k < 0.002);
  (*v).worldPos = o + V * min(d * 0.5, 0.4 + size * 0.5 + d * 0.004) + (R * corner.x + U * corner.y) * s;
  (*v).uv = corner; (*v).user = vec2f(k, smoothstep(80.0, 600.0, d));
}`;
const GLOW_SHADE = /* wgsl */`

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let r = length(si.uv);
  let core = exp(-r * r * mix(40.0, 14.0, si.user.y));
  let halo = exp(-r * 5.0) * 0.25 * (1.0 - smoothstep(0.6, 1.0, r));
  var c = si.color.rgb * (core * 1.6 + halo) * si.user.x;
  if (world.render.y > 0.5) { let f = fogEval(view.camPos.xyz, si.worldPos); c *= mix(f.a, 1.0, 0.25); }
  return vec4f(c, 0.0);
}`;

function quads(n, mat) {
  const b = new MeshBuilder(n * 4); b.material(mat);
  for (let i = n - 1; i >= 0; i--) { // oldest-first ordering is arbitrary; fine for thin smoke
    b.user(i, 0); const k = b.vcount;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.vertex(x, y, 0, 0, 0, 1, x, y);
    b.quadIdx(k, k + 1, k + 2, k + 3);
  }
  return b;
}

export async function setupFx(ctx, S) {
  const gpu = ctx.gpu;
  const tex = gpu.createTexture({ label: 'grounds.puff', size: [512, 512], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });
  const gen = await gpu.compute('grounds.puffgen', PUFF_GEN);
  if (gen) { const e = gpu.device.createCommandEncoder(), p = e.beginComputePass(); p.setPipeline(gen); p.setBindGroup(0, gpu.bindGroup(gen, [tex.createView()])); p.dispatchWorkgroups(64, 64); p.end(); gpu.device.queue.submit([e.finish()]); }
  const U = new Float32Array(16); U[0] = 1; U[1] = 1;
  const ubuf = gpu.createBuffer({ data: U, usage: GPUBufferUsage.UNIFORM });
  const U2 = new Float32Array(16); U2[0] = 1; U2[1] = 1;
  const ubuf2 = gpu.createBuffer({ data: U2, usage: GPUBufferUsage.UNIFORM });
  const tv = tex.createView();
  const [plume, steam, glow] = await Promise.all([
    ctx.renderer.createShader({ name: 'grounds.plume', code: SMOKE_COMMON, vertex: PLUME_VERT, surface: NOSURF, shade: SMOKE_SHADE, bindings: [{ type: 'uniform', resource: ubuf }, { type: 'texture', resource: tv }] }),
    ctx.renderer.createShader({ name: 'grounds.steam', code: SMOKE_COMMON, vertex: STEAM_VERT, surface: NOSURF, shade: SMOKE_SHADE, bindings: [{ type: 'uniform', resource: ubuf2 }, { type: 'texture', resource: tv }] }),
    ctx.renderer.createShader({ name: 'grounds.glow', vertex: GLOW_VERT, surface: NOSURF, shade: GLOW_SHADE, bindings: [{ type: 'uniform', resource: ubuf }] }),
  ]);
  const fx = { U, density: 1, count: 0 };
  const ok = (s) => s && !s.failed;

  if (ok(plume) && S.smokes.length) {
    ctx.materials.register('grounds_smoke', { shader: plume, renderClass: 'transparent', doubleSided: true, castShadow: false });
    // split into spatial groups so plumes sort and cull sensibly
    const cells = new Map();
    for (const s of S.smokes) { const k = Math.floor(s.x / 300) + ',' + Math.floor(s.z / 300); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); }
    const mesh = ctx.scene.createMesh(quads(NPUFF, 'grounds_smoke'), { name: 'grounds.plume' });
    for (const list of cells.values()) ctx.scene.addInstances(mesh, { name: 'grounds.plumes', instances: list.map((s) => ({ position: [s.x, s.y, s.z], params: [s.s, s.k, s.dark, s.seed] })), bounds: [0, 10, 0, 45], maxDistance: 3500, castShadow: false, layers: 'fx' });

    fx.count += S.smokes.length * NPUFF;
  }
  if (ok(glow) && S.glows.length) {
    ctx.materials.register('grounds_halo', { shader: glow, renderClass: 'additive', doubleSided: true, castShadow: false });
    const mesh = ctx.scene.createMesh(quads(1, 'grounds_halo'), { name: 'grounds.halo' });
    fx.glowBatch = ctx.scene.addInstances(mesh, { name: 'grounds.halos', instances: S.glows.map((g, i) => ({ position: [g.x, g.y, g.z], color: [...g.c, 1], params: [g.s, g.g, g.k, (i * 0.618) % 1] })), bounds: [0, 0, 0, 6], castShadow: false, layers: 'fx' });
  }

  // ---- dynamic steam pool ----
  const CAP = 640;
  const pool = [];
  let batch = null;
  if (ok(steam)) {
    ctx.materials.register('grounds_steam', { shader: steam, renderClass: 'transparent', doubleSided: true, castShadow: false });
    batch = ctx.scene.addInstances(quads(1, 'grounds_steam'), { name: 'grounds.steam', capacity: CAP, count: 0, dynamic: true, bounds: [0, 0, 0, 14], castShadow: false, layers: 'fx' });
  }
  let head = 0;
  for (let i = 0; i < CAP; i++) pool.push({ age: 1, life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, a: 0, shade: 1, seed: 0, drag: 1, buoy: 0, wind: 1 });
  const live = [];
  fx.puff = (x, y, z, vx, vy, vz, o) => {
    const p = pool[head]; head = (head + 1) % CAP;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.age = 0; p.life = o.life; p.s0 = o.s0; p.s1 = o.s1; p.a = o.a; p.shade = o.shade; p.seed = Math.random() * 10;
    p.drag = o.drag ?? 1.2; p.buoy = o.buoy ?? 0.5; p.wind = o.wind ?? 0.8;
    return p;
  };
  fx.clear = () => { for (const p of pool) p.life = 0; };
  fx.stepSteam = (dt) => {
    const W = ctx.world.wind, wx = W.dir[0] * W.strength * 6, wz = W.dir[1] * W.strength * 6;
    for (let i = 0; i < CAP; i++) {
      const p = pool[i]; if (p.age >= p.life) continue;
      p.age += dt; const k = 1 - Math.exp(-p.drag * dt);
      p.vx += (wx * p.wind - p.vx) * k; p.vz += (wz * p.wind - p.vz) * k; p.vy += (p.buoy - p.vy) * k;
      // slow turbulent wander
      const tw = 0.25 + p.age * 0.12; p.x += (p.vx + Math.sin(p.seed * 3 + p.age * 0.7) * tw) * dt; p.y += (p.vy + Math.cos(p.seed * 5 + p.age * 0.5) * tw * 0.5) * dt; p.z += (p.vz + Math.cos(p.seed * 7 + p.age * 0.6) * tw) * dt;
    }
  };
  fx.uploadSteam = () => {
    if (!batch) return;
    const c = ctx.camera.position; live.length = 0;
    for (let i = 0; i < CAP; i++) { const p = pool[i]; if (p.age < p.life) { p.d = (p.x - c[0]) ** 2 + (p.y - c[1]) ** 2 + (p.z - c[2]) ** 2; live.push(p); } }
    live.sort((a, b) => b.d - a.d);
    const f = batch.data; let o = batch.dataOffset;
    for (const p of live) {
      const t = p.age / p.life, s = p.s0 + (p.s1 - p.s0) * Math.pow(t, 0.55);
      const a = p.a * Math.min(1, t * 30 + 0.5) * Math.pow(1 - t, 1.4) * fx.density;
      f[o] = p.shade; f[o + 3] = p.x; f[o + 7] = p.y; f[o + 11] = p.z;
      f[o + 16] = s; f[o + 17] = a; f[o + 18] = t; f[o + 19] = p.seed; o += 24;
    }
    batch.setCount(live.length); if (live.length) batch.markDirty(0, live.length);
    fx.live = live.length;
  };
  fx.warm = (p, r, c) => { U2[4] = p[0]; U2[5] = p[1]; U2[6] = p[2]; U2[7] = r; U2[8] = c[0]; U2[9] = c[1]; U2[10] = c[2]; gpu.write(ubuf2, U2); };
  fx.setDensity = (k) => { if (Math.abs(U[0] - k) > 0.01) { U[0] = k; gpu.write(ubuf, U); } };
  fx.live = 0;
  return fx;
}
