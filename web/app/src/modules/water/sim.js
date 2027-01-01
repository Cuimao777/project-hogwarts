// Interactive water: a toroidally addressed wave-equation grid that follows the camera, plus a
// wider, coarser field that keeps wake foam and turbulence alive for tens of seconds.
import { cbgl, cpipe, stex, sbuf, ubuf } from './util.js';
import { NOISE_WGSL } from '../../engine/shaders/common.js';

const N = 512;
const MAXI = 64;
export const SIM_A = 76.8;   // metres covered by the ripple grid (15 cm texels)
export const SIM_B = 384;    // metres covered by the wake field (75 cm texels)

const HEAD = NOISE_WGSL + /* wgsl */`
const N = ${N};
struct SP { a: vec4f, b: vec4f, c: vec4f, d: vec4f, f: vec4f };
// a: origin cell xy (int as float), prev origin xy   b: texel size, dt, count, time   c: damping, speed2, reset, 0   d: drift xy   f: field mapping
struct Imp { a: vec4f, b: vec4f, c: vec4f }; // a: x z radius strength  b: x2 z2 foam kind  c: dirx dirz speed 0
@group(0) @binding(0) var<uniform> S: SP;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(3) var<storage, read> imps: array<Imp>;
@group(0) @binding(4) var fieldT: texture_2d<f32>;
@group(0) @binding(5) var smp: sampler;
fn wrapi(c: vec2i) -> vec2i { return ((c % N) + N) % N; }
fn ld(c: vec2i) -> vec4f {
  let r = c - vec2i(S.a.zw);
  if (any(r < vec2i(0)) || any(r >= vec2i(N)) || S.c.z > 0.5) { return vec4f(0.0); }
  return textureLoad(src, wrapi(c), 0);
}
fn cellOf(id: vec2i) -> vec2i { let o = vec2i(S.a.xy); return o + wrapi(id - o); }
fn segD(p: vec2f, a: vec2f, b: vec2f) -> f32 { let e = b - a; let t = saturate(dot(p - a, e) / max(dot(e, e), 1e-6)); return length(p - a - e * t); }
`;

const STEP_A = HEAD + /* wgsl */`
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let id = vec2i(gid.xy); let c = cellOf(id);
  let s = ld(c);
  let l = ld(c + vec2i(-1, 0)); let r = ld(c + vec2i(1, 0)); let d = ld(c + vec2i(0, -1)); let u = ld(c + vec2i(0, 1));
  let l2 = ld(c + vec2i(-1, -1)); let r2 = ld(c + vec2i(1, 1)); let d2 = ld(c + vec2i(1, -1)); let u2 = ld(c + vec2i(-1, 1));
  let avg = (l.x + r.x + d.x + u.x) * 0.2 + (l2.x + r2.x + d2.x + u2.x) * 0.05;
  var h = s.x; var v = s.y;
  v += (avg - h) * S.c.y;
  v = mix(v, (l.y + r.y + d.y + u.y) * 0.25, 0.04);
  v *= S.c.x; h = (h + v) * 0.9985;
  var foam = mix(s.z, (l.z + r.z + d.z + u.z) * 0.25, 0.08) * exp(-S.b.y * 0.45);
  let p = (vec2f(c) + 0.5) * S.b.x;
  let n = i32(S.b.z);
  for (var i = 0; i < n; i++) {
    let I = imps[i];
    let dist = segD(p, I.a.xy, I.b.xy);
    let rad = I.a.z;
    if (dist < rad * 2.4) {
      var x = dist / rad; var fk = 1.0;
      if (I.b.w > 0.0) {
        // ragged footprint for impacts
        let sd = I.b.w * 37.0; let q = (p - I.a.xy) / rad;
        let n1 = vnoise2(q * 1.6 + sd); let n2 = vnoise2(q * 4.3 + sd * 1.7);
        x *= 0.7 + 0.6 * n1;
        fk = smoothstep(0.25, 0.75, n2 * 0.6 + n1 * 0.5) * 1.3;
      }
      // mexican-hat impulse keeps the mean level
      let k = (1.0 - x * x * 1.6) * exp(-x * x * 2.2);
      v -= k * I.a.w;
      foam = max(foam, min(I.b.z * exp(-x * x * 2.0) * fk, 1.0));
    }
  }
  let fd = textureSampleLevel(fieldT, smp, (p - S.f.xy) * S.f.zw, 0.0);
  let rel = vec2f(c - vec2i(S.a.xy)) / f32(N);
  let e = min(min(rel.x, rel.y), min(1.0 - rel.x, 1.0 - rel.y));
  let edge = smoothstep(0.0, 0.06, e) * smoothstep(-0.5, 0.3, -fd.x);
  let damp = mix(0.9, 1.0, edge);
  h = clamp(h * damp, -0.5, 0.5); v = clamp(v * damp, -0.2, 0.2);
  textureStore(dst, id, vec4f(h, v, foam, 0.0));
}`;

const OUT_A = /* wgsl */`
const N = ${N};
@group(0) @binding(0) var<uniform> S: array<vec4f, 5>;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
fn ld(c: vec2i) -> vec4f { return textureLoad(src, ((c % N) + N) % N, 0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let c = vec2i(gid.xy); let s = ld(c); let k = 0.5 / S[1].x;
  let gx = (ld(c + vec2i(1, 0)).x - ld(c - vec2i(1, 0)).x) * k;
  let gz = (ld(c + vec2i(0, 1)).x - ld(c - vec2i(0, 1)).x) * k;
  textureStore(dst, c, vec4f(gx, gz, s.z, s.x));
}`;

// Wake field: r foam, g turbulence, b slick (flattened), a fresh churn
const STEP_B = HEAD + /* wgsl */`
fn bil(p: vec2f) -> vec4f {
  let q = p / S.b.x - 0.5; let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(ld(i), ld(i + vec2i(1, 0)), f.x), mix(ld(i + vec2i(0, 1)), ld(i + vec2i(1, 1)), f.x), f.y);
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) gid: vec3u) {
  let id = vec2i(gid.xy); let c = cellOf(id);
  let p = (vec2f(c) + 0.5) * S.b.x; let dt = S.b.y; let t = S.b.w;
  // gentle curl advection so old trails meander
  let cu = vec2f(vnoise2(p * 0.08 + t * 0.05), vnoise2(p * 0.08 + 31.7 - t * 0.04)) - 0.5;
  var s = bil(p - (S.d.xy + cu * 0.5) * dt);
  let nb = (ld(c + vec2i(1, 0)) + ld(c - vec2i(1, 0)) + ld(c + vec2i(0, 1)) + ld(c - vec2i(0, 1))) * 0.25;
  s = mix(s, nb, saturate(vec4f(0.5, 2.5, 1.5, 1.0) * dt));
  s *= exp(-vec4f(0.16, 0.07, 0.035, 0.9) * dt);
  s = max(s - vec4f(0.004) * dt, vec4f(0.0));
  let n = i32(S.b.z);
  for (var i = 0; i < n; i++) {
    let I = imps[i];
    let rad = max(I.a.z, S.b.x);
    let dist = segD(p, I.a.xy, I.b.xy);
    if (dist < rad * 2.5) {
      var x = dist / rad;
      if (I.b.w > 0.0) { x *= 0.65 + 0.7 * vnoise2((p - I.a.xy) / rad * 1.8 + I.b.w * 37.0); }
      let k = exp(-x * x * 1.5); let k2 = exp(-x * x * 0.6);
      s.x = max(s.x, I.b.z * k);
      s.y = max(s.y, I.a.w * k2);
      s.z = max(s.z, I.a.w * k * 0.8);
      s.w = max(s.w, I.b.z * k);
    }
  }
  let rel = vec2f(c - vec2i(S.a.xy)) / f32(N);
  let e = min(min(rel.x, rel.y), min(1.0 - rel.x, 1.0 - rel.y));
  textureStore(dst, id, s * smoothstep(0.0, 0.03, e));
}`;

class Grid {
  constructor(gpu, name, size, L, pipe, field) {
    Object.assign(this, { gpu, size, pipe, texel: size / N });
    this.t = [0, 1].map((i) => stex(gpu, name + i, N, N));
    this.v = this.t.map((t) => t.createView());
    this.u = ubuf(gpu, name, 80); this.d = new Float32Array(20);
    this.imp = new Float32Array(MAXI * 12); this.ib = sbuf(gpu, name + 'Imp', this.imp.byteLength);
    this.bg = [0, 1].map((i) => gpu.bindGroup(L, [this.u, this.v[i], this.v[1 - i], this.ib, field.view, gpu.samplers.linear]));
    this.d.set([field.x0, field.z0, 1 / field.w, 1 / field.h], 16);
    this.cur = 0; this.n = 0; this.o = [0, 0]; this.prev = [0, 0]; this.reset = true; this.alive = 0;
  }
  center(x, z) {
    const ox = Math.floor(x / this.texel / 8) * 8 - N / 2, oz = Math.floor(z / this.texel / 8) * 8 - N / 2;
    if (Math.abs(ox - this.o[0]) > N || Math.abs(oz - this.o[1]) > N) this.reset = true;
    this.o = [ox, oz];
  }
  get shown() { return [(this.prev[0] + N / 2) * this.texel, (this.prev[1] + N / 2) * this.texel]; }
  get cx() { return (this.o[0] + N / 2) * this.texel; }
  get cz() { return (this.o[1] + N / 2) * this.texel; }
  contains(x, z, m = 0) { return Math.abs(x - this.cx) < this.size / 2 - m && Math.abs(z - this.cz) < this.size / 2 - m; }
  push(x, z, x2, z2, r, s, foam, life, rag = 0) {
    if (this.n >= MAXI || !this.contains(x, z, -r)) return false;
    this.imp.set([x, z, r, s, x2, z2, foam, rag, 0, 0, 0, 0], this.n++ * 12);
    this.alive = Math.max(this.alive, life);
    return true;
  }
  step(pass, dt, time, damp, c2, dx = 0, dz = 0) {
    const d = this.d;
    d.set([this.o[0], this.o[1], this.prev[0], this.prev[1], this.texel, dt, this.n, time % 1000, damp, c2, this.reset ? 1 : 0, 0, dx, dz, 0, 0]);
    this.gpu.write(this.u, d);
    if (this.n) this.gpu.write(this.ib, this.imp, 0, this.n * 48);
    pass.setPipeline(this.pipe); pass.setBindGroup(0, this.bg[this.cur]); pass.dispatchWorkgroups(N / 8, N / 8);
    this.cur ^= 1; this.prev = [...this.o]; this.reset = false; this.n = 0; this.alive -= dt;
    this.gpu.frame.dispatches++;
  }
}

export async function createSim(ctx, field) {
  const { gpu, device } = ctx;
  const L = cbgl(device, ['u', 't', 'w', 's', 't', 'smp']);
  const Lo = cbgl(device, ['u', 't', 'w']);
  const [pa, pb, po] = await Promise.all([cpipe(gpu, 'simA', STEP_A, L), cpipe(gpu, 'simB', STEP_B, L), cpipe(gpu, 'simOut', OUT_A, Lo)]);
  const A = new Grid(gpu, 'simA', SIM_A, L, pa, field), B = new Grid(gpu, 'simB', SIM_B, L, pb, field);
  // stable output textures so consumers never rebind
  const outA = stex(gpu, 'simOutA', N, N), outB = stex(gpu, 'simOutB', N, N);
  const outAv = outA.createView(), outBv = outB.createView();
  const bo = A.v.map((v) => gpu.bindGroup(Lo, [A.u, v, outAv]));
  // second substep needs its own uniform (no impulses, same origin)
  const u2 = ubuf(gpu, 'simA2', 80), d2 = new Float32Array(20);
  const bg2 = [0, 1].map((i) => gpu.bindGroup(L, [u2, A.v[i], A.v[1 - i], A.ib, field.view, gpu.samplers.linear]));
  let accA = 0, accB = 0, pending = 0;
  const DT = 1 / 60;
  const sim = {
    A, B, viewA: outAv, viewB: outBv,
    get activeA() { return A.alive > 0; }, get activeB() { return B.alive > 0; },
    follow(x, z) { A.center(x, z); B.center(x, z); },
    /** impulse in the ripple grid. strength ~ 1 for a stone. */
    impulse(x, z, r, s, foam = 0, x2 = x, z2 = z, rag = 0) { return A.push(x, z, x2, z2, Math.max(r, 0.25), s, foam, 14, rag); },
    trail(x, z, x2, z2, r, turb, foam, rag = 0) { return B.push(x, z, x2, z2, r, turb, foam, 70, rag); },
    clear() { A.reset = B.reset = true; A.alive = B.alive = 0; A.n = B.n = 0; sim.dirty = true; },
    advance(dt) { pending += dt; },
    run(enc, time, driftX, driftZ) {
      const dt = Math.min(pending, 0.1); pending = 0;
      if (sim.dirty) {
        sim.dirty = false; accA = DT; accB = 1;
        A.alive = Math.max(A.alive, 1e-3); B.alive = Math.max(B.alive, 1e-3);
      } else if (dt <= 0) return;
      const doA = A.alive > 0 || A.n > 0, doB = B.alive > 0 || B.n > 0;
      if (!doA && !doB) { A.reset = B.reset = true; return; }
      if (!doA) A.reset = true; if (!doB) B.reset = true;
      accA += dt; accB += dt;
      const pass = gpu.beginComputePass(enc, 'water.sim');
      let copyB = false;
      if (doA && accA >= DT * 0.99) {
        const steps = Math.min(3, Math.floor(accA / DT + 0.01)); accA = Math.max(0, accA - steps * DT); if (accA > DT) accA = 0;
        A.step(pass, DT, time, 0.994, 0.3);
        if (steps > 1) {
          d2.set(A.d); d2[2] = A.o[0]; d2[3] = A.o[1]; d2[6] = 0; d2[10] = 0; gpu.write(u2, d2);
          for (let i = 1; i < steps; i++) { pass.setBindGroup(0, bg2[A.cur]); pass.dispatchWorkgroups(N / 8, N / 8); A.cur ^= 1; A.alive -= DT; }
        }
        pass.setPipeline(po); pass.setBindGroup(0, bo[A.cur]); pass.dispatchWorkgroups(N / 8, N / 8);
      }
      if (doB && accB >= 1 / 30) { B.step(pass, Math.min(accB, 0.2), time, 1, 0, driftX, driftZ); accB = 0; copyB = true; }
      if (!doA) accA = 0; if (!doB) accB = 0;
      pass.end();
      if (copyB) enc.copyTextureToTexture({ texture: B.t[B.cur] }, { texture: outB }, [N, N]);
    },
  };
  return sim;
}
