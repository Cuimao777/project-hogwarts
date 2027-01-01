// GPU block compression for painted artwork (BC7 modes 5 and 6).

const ENC = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var<storage, read_write> dst: array<vec4u>;
@group(0) @binding(2) var<uniform> U: vec4u; // blocks x, blocks y, row stride in blocks, first layer

var<private> px: array<vec4f, 16>;
var<private> blk: vec4u;

fn put(v: u32, at: u32, n: u32) {
  let w = at >> 5u; let s = at & 31u;
  let m = v & ((1u << n) - 1u);
  blk[w] |= m << s;
  if (s + n > 32u) { blk[w + 1u] |= m >> (32u - s); }
}
fn wt(i: u32, bits: u32) -> f32 {
  if (bits == 4u) { var t = array<f32, 16>(0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64); return t[i] / 64.0; }
  var t2 = array<f32, 4>(0, 21, 43, 64); return t2[i] / 64.0;
}
fn lerpq(a: vec4f, b: vec4f, w: f32) -> vec4f { return floor(((1.0 - w) * a + w * b) + 0.5); }

// principal axis of the masked channels
fn axis(mean: vec4f, msk: vec4f) -> vec4f {
  var c0 = vec4f(0); var c1 = vec4f(0); var c2 = vec4f(0); var c3 = vec4f(0);
  for (var i = 0; i < 16; i++) { let d = (px[i] - mean) * msk; c0 += d * d.x; c1 += d * d.y; c2 += d * d.z; c3 += d * d.w; }
  var v = vec4f(c0.x, c1.y, c2.z, c3.w) + 1e-3 * msk;
  for (var k = 0; k < 6; k++) {
    v = vec4f(dot(c0, v), dot(c1, v), dot(c2, v), dot(c3, v));
    let l = length(v); if (l < 1e-6) { return normalize(msk); } v /= l;
  }
  return v;
}

struct Fit { e0: vec4f, e1: vec4f };
fn fit(msk: vec4f, bits: u32) -> Fit {
  var mean = vec4f(0);
  for (var i = 0; i < 16; i++) { mean += px[i]; }
  mean /= 16.0;
  let ax = axis(mean, msk);
  var lo = 1e9; var hi = -1e9;
  for (var i = 0; i < 16; i++) { let t = dot((px[i] - mean) * msk, ax); lo = min(lo, t); hi = max(hi, t); }
  var e0 = clamp(mean + ax * lo, vec4f(0), vec4f(255)); var e1 = clamp(mean + ax * hi, vec4f(0), vec4f(255));
  let top = f32((1u << bits) - 1u);
  for (var it = 0; it < 2; it++) {
    let d = (e1 - e0) * msk; let dd = dot(d, d); if (dd < 1e-4) { break; }
    var aa = 0.0; var ab = 0.0; var bb = 0.0; var ax0 = vec4f(0); var bx0 = vec4f(0);
    for (var i = 0; i < 16; i++) {
      let w = wt(u32(round(clamp(dot((px[i] - e0) * msk, d) / dd, 0.0, 1.0) * top)), bits); let v = 1.0 - w;
      aa += v * v; ab += v * w; bb += w * w; ax0 += px[i] * v; bx0 += px[i] * w;
    }
    let det = aa * bb - ab * ab; if (abs(det) < 1e-3) { break; }
    e0 = clamp((ax0 * bb - bx0 * ab) / det, vec4f(0), vec4f(255)); e1 = clamp((bx0 * aa - ax0 * ab) / det, vec4f(0), vec4f(255));
  }
  return Fit(e0, e1);
}

fn q6(e: vec4f, msk: vec4f) -> vec4f {
  let a = clamp(round(e * 0.5), vec4f(0), vec4f(127)) * 2.0;
  let b = clamp(round((e - 1.0) * 0.5), vec4f(0), vec4f(127)) * 2.0 + 1.0;
  let da = (a - e) * msk; let db = (b - e) * msk;
  return select(b, a, dot(da, da) <= dot(db, db));
}
fn q7(e: vec3f) -> vec3f { let q = clamp(round(e * 127.0 / 255.0), vec3f(0), vec3f(127)); return q * 2.0 + floor(q / 64.0); }

fn pick(p: vec4f, e0: vec4f, e1: vec4f, msk: vec4f, bits: u32) -> u32 {
  let d = (e1 - e0) * msk; let dd = dot(d, d); if (dd < 1e-4) { return 0u; }
  let top = (1u << bits) - 1u;
  let i = u32(round(clamp(dot((p - e0) * msk, d) / dd, 0.0, 1.0) * f32(top)));
  return i;
}
fn errOf(e0: vec4f, e1: vec4f, msk: vec4f, bits: u32) -> f32 {
  var s = 0.0;
  for (var i = 0; i < 16; i++) { let d = (lerpq(e0, e1, wt(pick(px[i], e0, e1, msk, bits), bits)) - px[i]) * msk; s += dot(d, d); }
  return s;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= U.x || g.y >= U.y) { return; }
  let dim = vec2i(textureDimensions(src));
  var amin = 255.0; var amax = 0.0;
  for (var i = 0; i < 16; i++) {
    let p = min(vec2i(g.xy) * 4 + vec2i(i & 3, i >> 2), dim - 1);
    px[i] = round(textureLoad(src, p, i32(g.z + U.w), 0) * 255.0);
    amin = min(amin, px[i].a); amax = max(amax, px[i].a);
  }
  blk = vec4u(0);
  let all = vec4f(1); let rgb = vec4f(1, 1, 1, 0); let al = vec4f(0, 0, 0, 1);
  let m6 = select(all, rgb, amax == amin);
  let f6 = fit(m6, 4u);
  var a0 = q6(f6.e0, m6); var a1 = q6(f6.e1, m6);
  var use5 = false;
  var c0 = vec4f(0); var c1 = vec4f(0);
  if (amax > amin) {
    let f5 = fit(rgb, 2u);
    c0 = vec4f(q7(f5.e0.rgb), amin); c1 = vec4f(q7(f5.e1.rgb), amax);
    // refine the alpha endpoints once
    let fa = fit(al, 2u);
    let b0 = vec4f(c0.rgb, round(fa.e0.a)); let b1 = vec4f(c1.rgb, round(fa.e1.a));
    if (errOf(b0, b1, al, 2u) < errOf(c0, c1, al, 2u)) { c0 = b0; c1 = b1; }
    let e6 = errOf(a0, a1, all, 4u);
    let e5 = errOf(c0, c1, rgb, 2u) + errOf(c0, c1, al, 2u);
    use5 = e5 < e6;
  }
  if (use5) {
    if (pick(px[0], c0, c1, rgb, 2u) > 1u) { let t = c0.rgb; c0 = vec4f(c1.rgb, c0.a); c1 = vec4f(t, c1.a); }
    if (pick(px[0], c0, c1, al, 2u) > 1u) { let t = c0.a; c0.a = c1.a; c1.a = t; }
    put(32u, 0u, 8u);
    let q0 = vec4u(c0) >> vec4u(1u); let q1 = vec4u(c1) >> vec4u(1u);
    put(q0.x, 8u, 7u); put(q1.x, 15u, 7u); put(q0.y, 22u, 7u); put(q1.y, 29u, 7u); put(q0.z, 36u, 7u); put(q1.z, 43u, 7u);
    put(u32(c0.a), 50u, 8u); put(u32(c1.a), 58u, 8u);
    var at = 66u;
    for (var i = 0; i < 16; i++) { let n = select(2u, 1u, i == 0); put(pick(px[i], c0, c1, rgb, 2u), at, n); at += n; }
    for (var i = 0; i < 16; i++) { let n = select(2u, 1u, i == 0); put(pick(px[i], c0, c1, al, 2u), at, n); at += n; }
  } else {
    if (pick(px[0], a0, a1, all, 4u) > 7u) { let t = a0; a0 = a1; a1 = t; }
    put(64u, 0u, 7u);
    let q0 = vec4u(a0); let q1 = vec4u(a1);
    put(q0.x >> 1u, 7u, 7u); put(q1.x >> 1u, 14u, 7u); put(q0.y >> 1u, 21u, 7u); put(q1.y >> 1u, 28u, 7u);
    put(q0.z >> 1u, 35u, 7u); put(q1.z >> 1u, 42u, 7u); put(q0.w >> 1u, 49u, 7u); put(q1.w >> 1u, 56u, 7u);
    put(q0.x & 1u, 63u, 1u); put(q1.x & 1u, 64u, 1u);
    var at = 65u;
    for (var i = 0; i < 16; i++) { let n = select(4u, 3u, i == 0); put(pick(px[i], a0, a1, all, 4u), at, n); at += n; }
  }
  dst[(g.z * U.y + g.y) * U.z + g.x] = blk;
}`;

let bc7P = null;
export function compileBC7(gpu) {
  if (!gpu.has?.('texture-compression-bc')) return Promise.resolve(null);
  return (bc7P ||= gpu.compute('halls.bc7', ENC).catch(() => null));
}

const levelBlocks = (size, m) => Math.max(1, (size >> m) >> 2);

/** Encodes one rgba8 layer (with mips) at a time into layers of bc7 arrays. */
export function createEncoder(gpu, pipe, mipPipe, size) {
  const d = gpu.device, T = GPUTextureUsage, mips = Math.log2(size) + 1;
  const src = gpu.createTexture({ label: 'halls.bc7src', size: [size, size, 1], format: 'rgba8unorm', mipLevelCount: mips, usage: T.TEXTURE_BINDING | T.STORAGE_BINDING | T.COPY_DST });
  const lv = []; let bytes = 0;
  for (let m = 0; m < mips; m++) {
    const b = levelBlocks(size, m), stride = Math.ceil(b / 16) * 16; // rows of 256 bytes
    lv.push({ b, stride, off: bytes }); bytes += stride * b * 16;
  }
  const buf = gpu.createBuffer({ label: 'halls.bc7buf', size: bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const u = new Uint32Array(64 * mips);
  lv.forEach((l, m) => u.set([l.b, l.b, l.stride, 0], m * 64));
  const ub = gpu.createBuffer({ label: 'halls.bc7u', data: u, usage: GPUBufferUsage.UNIFORM });
  const view = (m) => src.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
  const mipBG = lv.map((l, m) => (m ? gpu.bindGroup(mipPipe, [view(m - 1), view(m)]) : null));
  const encBG = lv.map((l, m) => gpu.bindGroup(pipe, [view(m), { buffer: buf, offset: l.off, size: l.stride * l.b * 16 }, { buffer: ub, offset: m * 256, size: 16 }]));
  return {
    src,
    /** Compress what is in `src` into layer `layer` of `out`, skipping the top `drop` mips. */
    run(out, layer, drop = 0) {
      const enc = d.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(mipPipe);
      for (let m = 1; m < mips; m++) { const s = Math.ceil((size >> m) / 8); pass.setBindGroup(0, mipBG[m]); pass.dispatchWorkgroups(s, s, 1); }
      pass.setPipeline(pipe);
      for (let m = drop; m < mips; m++) { const s = Math.ceil(lv[m].b / 8); pass.setBindGroup(0, encBG[m]); pass.dispatchWorkgroups(s, s, 1); }
      pass.end();
      for (let m = drop; m < mips; m++) {
        const l = lv[m];
        enc.copyBufferToTexture({ buffer: buf, offset: l.off, bytesPerRow: l.stride * 16, rowsPerImage: l.b }, { texture: out, mipLevel: m - drop, origin: [0, 0, layer] }, [l.b * 4, l.b * 4, 1]);
      }
      d.queue.submit([enc.finish()]);
    },
    destroy() { src.destroy(); buf.destroy(); ub.destroy(); },
  };
}
