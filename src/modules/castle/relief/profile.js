// Data extracted from the baked layout textures, plus a port of the baker's low-frequency
// domain warp so that masonry patches follow the wobbly joints exactly.

export const PSTRIDE = 6; // vec4 per layout block
// [0] rect in layout metres
// [1] x mean face height (0..1), y/z height slope, w seed
// slate (layout metres): [2] body lift at left, at right, max, min  [3] left chip (w,h), right chip (w,h)  [4] wobble above the body line  [5].x stagger of the course above (fish scale)
// [2..5] stone: inset of the stone edge from each cell side (left,right,bottom,top) at 4 stations

/** Port of the gradient noise in mat/bake.js (only what the joint warp needs). */
export const WARP_WGSL = /* wgsl */`
fn rlw_hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn rlw_g(c: vec2i, p: i32, s: u32) -> vec2f {
  let w = ((c % vec2i(p)) + vec2i(p)) % vec2i(p);
  let a = f32(rlw_hu((u32(w.x) * 73856093u) ^ (u32(w.y) * 19349663u) ^ (s * 83492791u)) & 0xffffffu) / 16777216.0 * 6.2831853;
  return vec2f(cos(a), sin(a));
}
fn rlw_n(x: vec2f, per: i32, s: u32) -> f32 {
  let fl = floor(x); let i = vec2i(fl); let f = x - fl; let u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  let a = dot(rlw_g(i, per, s), f); let b = dot(rlw_g(i + vec2i(1, 0), per, s), f - vec2f(1, 0));
  let c = dot(rlw_g(i + vec2i(0, 1), per, s), f - vec2f(0, 1)); let d = dot(rlw_g(i + vec2i(1, 1), per, s), f - vec2f(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y) * 1.4;
}
// warp(p): the baker looks up blocks at p + warp(p). p in layout metres.
fn rlw_warp(p: vec2f, S: f32, layer: u32, amp: f32) -> vec2f {
  if (amp <= 0.0) { return vec2f(0.0); }
  let per = i32(S * 2.0) * 2; let sd = layer + 1u;
  let q0 = p / S * f32(per);
  return vec2f(rlw_n(q0, per, sd + 1u), rlw_n(q0, per, sd + 2u)) * (0.5 / 0.875) * amp;
}
// texture-space point whose warped lookup lands on c
fn rlw_inv(c: vec2f, S: f32, layer: u32, amp: f32) -> vec2f {
  if (amp <= 0.0) { return c; }
  return c - rlw_warp(c - rlw_warp(c, S, layer, amp) * 0.7, S, layer, amp);
}
`;

const KERNEL = WARP_WGSL + /* wgsl */`
struct Job { rect: vec4f, info: vec4f, lim: vec4f }; // info: layer, size, kind, out ; lim: joint, bevel, warpAmp, heavy
@group(0) @binding(0) var<storage, read> jobs: array<Job>;
@group(0) @binding(1) var texA: texture_2d_array<f32>;
@group(0) @binding(2) var texB: texture_2d_array<f32>;
@group(0) @binding(3) var smp: sampler;
@group(0) @binding(4) var<storage, read_write> outb: array<vec4f>;
var<private> gL: i32; var<private> gS: f32;
fn sA(p: vec2f, l: f32) -> vec4f { return textureSampleLevel(texA, smp, p / gS, gL, l); }
fn sB(p: vec2f, l: f32) -> vec4f { return textureSampleLevel(texB, smp, p / gS, gL, l); }

@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= arrayLength(&jobs)) { return; }
  let J = jobs[g.x];
  gL = i32(J.info.x); gS = J.info.y;
  let o = u32(J.info.w);
  let lo = J.rect.xy; let sz = J.rect.zw - J.rect.xy;
  let texel = gS / f32(textureDimensions(texA).x);
  var sum = 0.0; var sx = 0.0; var sy = 0.0;
  for (var j = 0; j < 4; j++) { for (var i = 0; i < 4; i++) {
    let c = (vec2f(f32(i), f32(j)) + 0.5) / 4.0 - 0.5;
    var p = lo + (c * 0.6 + 0.5) * sz;
    if (J.info.z < 0.5) { p = rlw_inv(p, gS, u32(gL), J.lim.z); }
    let h = sA(p, 1.5).b;
    sum += h; sx += h * c.x; sy += h * c.y;
  } }
  let seed = outb[o + 1u].w;
  outb[o + 1u] = vec4f(sum / 16.0, sx / 16.0, sy / 16.0, seed);
  if (J.info.z < 0.5) {
    let mean = max(sum / 16.0, 0.05);
    let maxIn = min(J.lim.x + J.lim.y * 2.2 + J.lim.z * 0.5, 0.4 * min(sz.x, sz.y));
    for (var e = 0; e < 4; e++) {
      var r = vec4f(0.0);
      for (var i = 0; i < 4; i++) {
        let t = 0.2 + 0.2 * f32(i);
        var acc = 0.0;
        for (var s = -1; s <= 1; s++) {
          let tt = t + f32(s) * 0.06;
          var o0: vec2f; var dr: vec2f;
          switch e {
            case 0: { o0 = lo + vec2f(0.0, tt * sz.y); dr = vec2f(1, 0); }
            case 1: { o0 = lo + vec2f(sz.x, tt * sz.y); dr = vec2f(-1, 0); }
            case 2: { o0 = lo + vec2f(tt * sz.x, 0.0); dr = vec2f(0, 1); }
            default: { o0 = lo + vec2f(tt * sz.x, sz.y); dr = vec2f(0, -1); }
          }
          // outermost crossing found scanning outward from maxIn
          var d = maxIn; var hit = 0.0;
          let n = 16; let stp = maxIn / f32(n);
          var prev = sA(rlw_inv(o0 + dr * d, gS, u32(gL), J.lim.z), 1.0).b / mean;
          for (var k = 1; k <= n; k++) {
            let d2 = d - stp;
            let h = sA(rlw_inv(o0 + dr * d2, gS, u32(gL), J.lim.z), 1.0).b / mean;
            if (h < 0.45 && prev >= 0.45) { hit = d2 + stp * (0.45 - h) / max(prev - h, 1e-3); }
            if (h < 0.45 && k == 1 && prev < 0.45) { hit = maxIn; }
            prev = h; d = d2;
          }
          acc += hit;
        }
        r[i] = acc / 3.0;
      }
      outb[o + 2u + u32(e)] = r;
    }
  } else {
    // lower edge of the slate: body line, corner breaks, wobble
    let top = min(sz.y * 0.7, 0.2);
    let inset = max(J.lim.x * 1.5 + 0.012 * J.lim.w, 0.012);
    let cw = min(0.07, sz.x * 0.3);
    var body: array<f32, 6>;
    var lo6 = 1e3; var hi6 = 0.0;
    for (var i = 0; i < 6; i++) {
      let x = mix(cw, sz.x - cw, f32(i) / 5.0);
      let l = liftAt(lo, x, top, texel);
      body[i] = l; lo6 = min(lo6, l); hi6 = max(hi6, l);
    }
    let lL = min(body[0], min(body[1], body[2])); let lR = min(body[3], min(body[4], body[5]));
    let base = lo6;
    let a = mix(base, lL, 0.5); let b = mix(base, lR, 0.5);
    let e0 = liftAt(lo, inset, top, texel) - a;
    let e1 = liftAt(lo, sz.x - inset, top, texel) - b;
    let thr = 0.008 + 0.02 * J.lim.w;
    var chips = vec4f(0.0);
    if (e0 > thr) { let w = cw * 0.9; chips = vec4f(w, e0 * w / max(w - inset, 0.01), chips.zw); }
    if (e1 > thr) { let w = cw * 0.9; chips = vec4f(chips.xy, w, e1 * w / max(w - inset, 0.01)); }
    outb[o + 2u] = vec4f(a, b, hi6, base);
    outb[o + 3u] = chips;
    outb[o + 4u] = max(vec4f(body[1], body[2], body[3], body[4]) - vec4f(mix(a, b, 0.2), mix(a, b, 0.4), mix(a, b, 0.6), mix(a, b, 0.8)), vec4f(0.0));
  }
}
fn liftAt(lo: vec2f, x: f32, top: f32, texel: f32) -> f32 {
  let n = 40; var prev = 0.0; let stp = top / f32(n);
  for (var k = 0; k <= n; k++) {
    let y = top - stp * f32(k);
    let m = sB(vec2f(lo.x + x, lo.y + max(y, texel * 0.5)), 0.0).g;
    if (m > 0.4) { return y + stp * clamp((m - 0.4) / max(m - prev, 1e-3), 0.0, 1.0); }
    prev = m;
  }
  return 0.0;
}
`;

// Reduce per-layout statistics and validate the warp model -> one vec4 per layout (mean, sd, confidence, score).
const REDUCE = WARP_WGSL + /* wgsl */`
struct Rg { a: vec4u, b: vec4f }; // a: first, count, out, kind ; b: layer, size, amp, 0
@group(0) @binding(0) var<storage, read> rng: array<Rg>;
@group(0) @binding(1) var<storage, read_write> outb: array<vec4f>;
@group(0) @binding(2) var texB: texture_2d_array<f32>;
@group(0) @binding(3) var smp: sampler;
@compute @workgroup_size(1) fn main(@builtin(global_invocation_id) g: vec3u) {
  let r = rng[g.x].a; let P = rng[g.x].b;
  var acc = 0.0; var acc2 = 0.0; var hw = 0.0; var hs = 0.0;
  let stride = max(r.y / 48u, 1u);
  for (var i = 0u; i < r.y; i++) {
    let o = r.x + i * ${PSTRIDE}u;
    let h = outb[o + 1u].x; acc += h; acc2 += h * h;
    if (r.w == 0u && P.z > 0.0 && i % stride == 0u) {
      let R = outb[o];
      for (var k = 0; k < 4; k++) {
        let t = (f32(k) + 0.5) / 4.0;
        let c = select(vec2f(mix(R.x, R.z, t), R.y), vec2f(R.x, mix(R.y, R.w, t)), (k & 1) == 1);
        hw += textureSampleLevel(texB, smp, rlw_inv(c, P.y, u32(P.x), P.z) / P.y, i32(P.x), 1.0).g;
        hs += textureSampleLevel(texB, smp, c / P.y, i32(P.x), 1.0).g;
      }
    }
  }
  let n = f32(max(r.y, 1u));
  let mean = acc / n; let sd = sqrt(max(acc2 / n - mean * mean, 1e-6));
  // trust the ported warp only if it lands on mortar more often than straight joints do
  let conf = select(0.0, 1.0, hw > hs * 1.03 + 0.5);
  outb[r.z] = vec4f(mean, sd, conf, (hw - hs) / max(hs, 1e-3));
}`;

export function defaultProfiles(layouts, dst, statBase) {
  layouts.forEach(({ X, base }, li) => {
    const L = X.L, b = X.b;
    const hn = L.kind === 'slate' ? 0.26 : (L.depth + (L.bulge || 0) * 1.3) / (L.depth * 2.5 + (L.bulge || 0) * 2);
    for (let i = 0; i < X.n; i++) {
      const o = (base + i * PSTRIDE) * 4, q = i * 5;
      dst[o] = b[q]; dst[o + 1] = b[q + 1]; dst[o + 2] = b[q + 2]; dst[o + 3] = b[q + 3];
      dst[o + 4] = hn; dst[o + 5] = 0; dst[o + 6] = 0; dst[o + 7] = b[q + 4];
      if (L.kind !== 'slate') dst.fill((L.joint || 0.01) * 0.5 + (L.bevel || 0.02) * 0.3, o + 8, o + 24);
      else {
        const h = (b[q + 3] - b[q + 1]) * 0.06; dst.set([h, h, h * 2, h], o + 8);
        if (L.scale) {
          // stagger of the course above (breaks at the tile seam when the row count is odd)
          const w = b[q + 2] - b[q], yn = (b[q + 3] + 0.01) % L.size;
          for (let j = 0; j < X.n; j++) if (Math.abs(b[j * 5 + 1] - (yn - 0.01)) < 0.005) { dst[o + 20] = (((b[j * 5] - b[q]) / w) % 1 + 1) % 1; break; }
        }
      }
    }
    dst.set([hn, 0.06, 0, 0], (statBase + li) * 4);
  });
}

// amplitude limited so the warped grid never folds
export const warpAmp = (L) => (L.kind === 'slate' || !(L.wobble > 0.006) ? 0 : Math.min(L.wobble * 2, 0.09));

export function compileExtractor(gpu) {
  return Promise.all([gpu.compute('castle.relief.profile', KERNEL), gpu.compute('castle.relief.stats', REDUCE)]).catch(() => [null, null]);
}

export function extractProfiles(gpu, pipes, tex, layouts, buf, offset, statBase) {
  const [pipe, red] = pipes || [];
  if (!pipe || !red || !tex?.A || !tex?.B) return false;
  let n = 0; for (const l of layouts) n += l.X.n;
  if (!n) return false;
  const J = new Float32Array(n * 12), RB = new ArrayBuffer(layouts.length * 32), Rr = new Uint32Array(RB), Rf = new Float32Array(RB);
  let k = 0;
  layouts.forEach(({ X, layer, base }, li) => {
    const L = X.L, b = X.b, slate = L.kind === 'slate' ? 1 : 0;
    Rr.set([offset + base, X.n, offset + statBase + li, slate], li * 8); Rf.set([layer, L.size, warpAmp(L), 0], li * 8 + 4);
    for (let i = 0; i < X.n; i++, k += 12) {
      const q = i * 5;
      J.set([b[q], b[q + 1], b[q + 2], b[q + 3], layer, L.size, slate, offset + base + i * PSTRIDE, L.joint || 0.01, L.bevel || 0.02, warpAmp(L), L.heavy ? 1 : 0], k);
    }
  });
  const dev = gpu.device;
  const jb = gpu.createBuffer({ label: 'castle.relief.jobs', data: J, usage: GPUBufferUsage.STORAGE });
  const rb = gpu.createBuffer({ label: 'castle.relief.rng', data: Rr, usage: GPUBufferUsage.STORAGE });
  const smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
  const enc = dev.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(pipe);
  pass.setBindGroup(0, gpu.bindGroup(pipe, [jb, tex.A, tex.B, smp, buf]));
  pass.dispatchWorkgroups(Math.ceil(n / 64));
  pass.setPipeline(red);
  pass.setBindGroup(0, gpu.bindGroup(red, [rb, buf, tex.B, smp]));
  pass.dispatchWorkgroups(layouts.length);
  pass.end();
  dev.queue.submit([enc.finish()]);
  dev.queue.onSubmittedWorkDone().then(() => { jb.destroy(); rb.destroy(); });
  return true;
}
