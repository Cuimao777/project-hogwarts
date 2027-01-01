// Multi-cascade FFT wave synthesis on the GPU (Tessendorf). Produces tileable, mip-mapped
// slope fields with second moments (LEAN-style) so filtered slopes turn into roughness.
import { rng } from '../../engine/math.js';
import { cbgl, cpipe, stex, sbuf, ubuf } from './util.js';

export const FFT_N = 256;
export const CASCADES = [83.0, 19.3, 4.7, 1.21];
export const CASC_MSS = 0.05; // mean square slope each cascade is normalised to
const NC = CASCADES.length;
const MIPS = 9;
const PERIOD = 512;

const EVOLVE = /* wgsl */`
const N = ${FFT_N}u;
@group(0) @binding(0) var<uniform> P: vec4f; // time
@group(0) @binding(1) var<storage, read> H0: array<vec4f>;   // h0(k).xy, conj(h0(-k)).xy
@group(0) @binding(2) var<storage, read> K: array<vec4f>;    // kx, kz, omega, 1/k
@group(0) @binding(3) var<storage, read_write> O: array<vec4f>;
fn cm(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = (id.z * N + id.y) * N + id.x;
  let h0 = H0[i]; let k = K[i];
  let ph = k.z * P.x;
  let e = vec2f(cos(ph), sin(ph));
  // travelling along +k: h0(k) * exp(-i w t)
  let h = cm(h0.xy, vec2f(e.x, -e.y)) + cm(h0.zw, e);
  let ih = vec2f(-h.y, h.x);
  let sx = ih * k.x; let sz = ih * k.y;
  // pack two real fields into one complex: a + i b
  let A = sx + vec2f(-sz.y, sz.x);
  // displacement derivative sum dDx/dx + dDz/dz = -|k| h  (for D = i k/|k| h)
  let kk = length(k.xy);
  let dj = -h * kk;
  let B = h + vec2f(-dj.y, dj.x);
  O[i * 2u] = vec4f(A, B);
  // cross terms for jacobian: dDx/dx, dDz/dz
  let jx = -h * (k.x * k.x * k.w); let jz = -h * (k.y * k.y * k.w);
  let jxz = -h * (k.x * k.y * k.w);
  let dx = ih * (k.x * k.w);
  O[i * 2u + 1u] = vec4f(jx + vec2f(-jz.y, jz.x), jxz + vec2f(-dx.y, dx.x));
}`;

const FFT = (vertical) => /* wgsl */`
const N = ${FFT_N}u;
const LOGN = 8u;
@group(0) @binding(0) var<storage, read_write> D: array<vec4f>;
var<workgroup> buf: array<vec4f, ${FFT_N * 2}>;
fn idx(line: u32, i: u32, c: u32, pl: u32) -> u32 {
  ${vertical ? 'return ((c * N + i) * N + line) * 2u + pl;' : 'return ((c * N + line) * N + i) * 2u + pl;'}
}
fn cm(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }
@compute @workgroup_size(${FFT_N / 2}) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let line = wg.x; let c = wg.y; let pl = wg.z;
  // load bit-reversed
  let r0 = reverseBits(t) >> (32u - LOGN); let r1 = reverseBits(t + N / 2u) >> (32u - LOGN);
  buf[r0] = D[idx(line, t, c, pl)]; buf[r1] = D[idx(line, t + N / 2u, c, pl)];
  workgroupBarrier();
  var src = 0u;
  for (var s = 0u; s < LOGN; s++) {
    let hs = 1u << s;
    let pos = t & (hs - 1u);
    let i0 = ((t >> s) << (s + 1u)) + pos; let i1 = i0 + hs;
    let ang = 3.14159265358979 * f32(pos) / f32(hs);
    let w = vec2f(cos(ang), sin(ang));
    let a = buf[src + i0]; let b = buf[src + i1];
    let bw = vec4f(cm(b.xy, w), cm(b.zw, w));
    let dst = N - src;
    buf[dst + i0] = a + bw; buf[dst + i1] = a - bw;
    src = dst;
    workgroupBarrier();
  }
  D[idx(line, t, c, pl)] = buf[src + t];
  D[idx(line, t + N / 2u, c, pl)] = buf[src + t + N / 2u];
}`;

const ASSEMBLE = /* wgsl */`
const N = ${FFT_N}u;
@group(0) @binding(0) var<uniform> P: array<vec4f, 2>; // [0] choppiness per cascade [1] height norm per cascade
@group(0) @binding(1) var<storage, read> D: array<vec4f>;
@group(0) @binding(2) var slopeOut: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(3) var auxOut: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let i = ((id.z * N + id.y) * N + id.x) * 2u;
  let a = D[i]; let b = D[i + 1u];
  let lam = P[0][id.z];
  let jxx = 1.0 + lam * b.x; let jzz = 1.0 + lam * b.y; let jxz = lam * b.z;
  let J = jxx * jzz - jxz * jxz;
  // slopes of the horizontally displaced surface
  let s = a.xy / max(vec2f(jxx, jzz), vec2f(0.35));
  textureStore(slopeOut, id.xy, id.z, vec4f(s, dot(s, s), J));
  // aux: normalised height, laplacian-like compression, dDx/dx, dDz/dz (unscaled, for caustics)
  textureStore(auxOut, id.xy, id.z, vec4f(a.z * P[1][id.z], b.x, b.y, b.z));
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let dim = textureDimensions(dst);
  if (id.x >= dim.x || id.y >= dim.y) { return; }
  let p = vec2i(id.xy) * 2;
  let v = textureLoad(src, p, id.z, 0) + textureLoad(src, p + vec2i(1, 0), id.z, 0) + textureLoad(src, p + vec2i(0, 1), id.z, 0) + textureLoad(src, p + vec2i(1, 1), id.z, 0);
  textureStore(dst, id.xy, id.z, v * 0.25);
}`;

export async function makeMipper(gpu) {
  const V = {};
  await Promise.all(['rgba16float', 'rgba8unorm'].map(async (fmt) => {
    const L = cbgl(gpu.device, ['ta', 'wa:' + fmt]);
    V[fmt] = { L, pipe: await cpipe(gpu, 'mip', MIP.replace('rgba16float', fmt), L) };
  }));
  return {
    chain(t, layers, mips, size, fmt = 'rgba16float') {
      const { L, pipe } = V[fmt];
      const steps = [];
      for (let m = 1; m < mips; m++) {
        const a = t.createView({ dimension: '2d-array', baseMipLevel: m - 1, mipLevelCount: 1 });
        const b = t.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
        const s = Math.max(1, size >> m);
        steps.push({ bg: gpu.bindGroup(L, [a, b]), n: Math.ceil(s / 8) });
      }
      return (pass) => { pass.setPipeline(pipe); for (const s of steps) { pass.setBindGroup(0, s.bg); pass.dispatchWorkgroups(s.n, s.n, layers); } };
    },
  };
}

export async function createFFT(ctx, mipper) {
  const { gpu, device } = ctx;
  const N = FFT_N, total = N * N * NC;
  const h0 = new Float32Array(total * 4), kd = new Float32Array(total * 4);
  const h0b = sbuf(gpu, 'fftH0', h0.byteLength), kb = sbuf(gpu, 'fftK', kd.byteLength), work = sbuf(gpu, 'fftWork', total * 32);
  const pu = ubuf(gpu, 'fftP', 16), au = ubuf(gpu, 'fftA', 32);
  const slope = stex(gpu, 'fftSlope', N, N, 'rgba16float', { layers: NC, mips: MIPS });
  const aux = stex(gpu, 'fftAux', N, N, 'rgba16float', { layers: NC, mips: MIPS });
  const Le = cbgl(device, ['u', 's', 's', 'rw']), Lf = cbgl(device, ['rw']), La = cbgl(device, ['u', 's', 'wa', 'wa']);
  const [pe, pr, pc, pa] = await Promise.all([cpipe(gpu, 'fftEvolve', EVOLVE, Le), cpipe(gpu, 'fftRow', FFT(false), Lf), cpipe(gpu, 'fftCol', FFT(true), Lf), cpipe(gpu, 'fftAsm', ASSEMBLE, La)]);
  const m0 = (t) => t.createView({ dimension: '2d-array', baseMipLevel: 0, mipLevelCount: 1 });
  const be = gpu.bindGroup(Le, [pu, h0b, kb, work]), bf = gpu.bindGroup(Lf, [work]), ba = gpu.bindGroup(La, [au, work, m0(slope), m0(aux)]);
  const mipS = mipper.chain(slope, NC, MIPS, N), mipA = mipper.chain(aux, NC, MIPS, N);
  const asm = new Float32Array(8);
  let curAngle = null;

  // Everything but the directional term is independent of the wind, so it is tabulated once.
  const tables = [];
  {
    const R = rng(9173);
    const gauss = () => { const u = Math.max(R(), 1e-7), v = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    for (let c = 0; c < NC; c++) {
      const L = CASCADES[c], dk = (2 * Math.PI) / L;
      const kLo = c === 0 ? dk * 3.5 : ((2 * Math.PI) / L) * 5;
      const kHi = c === NC - 1 ? dk * 110 : ((2 * Math.PI) / CASCADES[c + 1]) * 5;
      const idx = [], val = [];
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = j * N + i;
        const nx = i < N / 2 ? i : i - N, nz = j < N / 2 ? j : j - N;
        const kx = nx * dk, kz = nz * dk, k = Math.hypot(kx, kz);
        const g1 = gauss(), g2 = gauss();
        const q = (c * N * N + o) * 4;
        let w = Math.sqrt(9.81 * k + 7.4e-5 * k * k * k);
        // slow the finest ripples a touch; they read as nervous otherwise
        if (c === NC - 1) w *= 0.75;
        w = (Math.floor((w * PERIOD) / (2 * Math.PI)) * 2 * Math.PI) / PERIOD;
        kd[q] = kx; kd[q + 1] = kz; kd[q + 2] = w; kd[q + 3] = k > 0 ? 1 / k : 0;
        if (k < kLo * 0.7 || k > kHi * 1.3 || i === N / 2 || j === N / 2) continue;
        const band = Math.min(1, Math.max(0, (k - kLo * 0.7) / (kLo * 0.6))) * Math.min(1, Math.max(0, (kHi * 1.3 - k) / (kHi * 0.6)));
        // saturation spectrum: height variance ~ k^-4 => constant slope variance per octave; slight roll-off
        let S = (band / (k * k * k * k)) * Math.pow(k / kLo, -0.25);
        if (c === NC - 1) S *= Math.exp(-(k * k) / (2 * (dk * 70) ** 2));
        idx.push(o); val.push(kx / k, kz / k, k, S, g1, g2);
      }
      tables.push({ idx: Int32Array.from(idx), val: Float64Array.from(val) });
    }
    gpu.write(kb, kd);
  }
  const re = new Float32Array(N * N), im = new Float32Array(N * N);

  function build(angle) {
    curAngle = angle;
    const wx = Math.cos(angle), wz = Math.sin(angle);
    for (let c = 0; c < NC; c++) {
      const { idx, val } = tables[c];
      // directional spreading, broader for capillary-gravity ripples
      const sp = [6, 4, 2.5, 1.5][c] * 2, floorD = [0.02, 0.05, 0.12, 0.3][c];
      re.fill(0); im.fill(0);
      let mss = 0, hv = 0;
      for (let t = 0, v = 0; t < idx.length; t++, v += 6) {
        const o = idx[t], k = val[v + 2];
        const cs = val[v] * wx + val[v + 1] * wz;
        const half = Math.sqrt(Math.max(0, 0.5 + 0.5 * cs));
        const D = Math.pow(half, sp) + floorD;
        const a = Math.sqrt(val[v + 3] * D);
        re[o] = val[v + 4] * a; im[o] = val[v + 5] * a;
        const e = 2 * (re[o] * re[o] + im[o] * im[o]);
        mss += e * k * k; hv += e;
      }
      const sc = Math.sqrt(CASC_MSS / mss);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const o = j * N + i, m = ((N - j) % N) * N + ((N - i) % N), q = (c * N * N + o) * 4;
        h0[q] = re[o] * sc; h0[q + 1] = im[o] * sc; h0[q + 2] = re[m] * sc; h0[q + 3] = -im[m] * sc;
      }
      asm[4 + c] = 1 / (Math.sqrt(hv) * sc);
    }
    gpu.write(h0b, h0);
  }
  build(ctx.world.wind.angle);
  const pd = new Float32Array(4);
  let last = -1;
  return {
    slope, aux, slopeView: slope.createView({ dimension: '2d-array' }), auxView: aux.createView({ dimension: '2d-array' }),
    setWind(angle, force) {
      const d = Math.abs(Math.atan2(Math.sin(angle - curAngle), Math.cos(angle - curAngle)));
      if (d > (force ? 0.2 : 0.6)) { build(angle); last = -1; }
    },
    run(pass, time, chop) {
      if (time === last) return;
      last = time;
      pd[0] = time % PERIOD; gpu.write(pu, pd);
      asm[0] = 1.6 * chop; asm[1] = 1.5 * chop; asm[2] = 1.2 * chop; asm[3] = 0.8 * chop;
      gpu.write(au, asm);
      pass.setPipeline(pe); pass.setBindGroup(0, be); pass.dispatchWorkgroups(N / 8, N / 8, NC);
      pass.setPipeline(pr); pass.setBindGroup(0, bf); pass.dispatchWorkgroups(N, NC, 2);
      pass.setPipeline(pc); pass.dispatchWorkgroups(N, NC, 2);
      pass.setPipeline(pa); pass.setBindGroup(0, ba); pass.dispatchWorkgroups(N / 8, N / 8, NC);
      mipS(pass); mipA(pass);
      gpu.frame.dispatches += 4 + 16;
    },
  };
}
