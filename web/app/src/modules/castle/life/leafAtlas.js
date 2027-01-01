// GPU bake of the ivy / creeper leaf atlas.
// A: r value, g vein, b leaf random (0 = woody stem), a coverage
// B: rg tangent normal (x right, y up), b ambient openness, a leaf rank (0 = stem, always kept)
import { rng, TAU, noise2, clamp } from './util.js';

export const ATLAS = 1024;
export const LAYER = { single: 0, ivyCl: 1, creepCl: 2, ivyMat: 3, creepMat: 4, twigs: 5, strands: 6, strandsC: 7 };
const NLAYERS = 8;
export const MAT_SIZE = 3.0;   // metres covered by a tileable mat layer
export const SPRAY = 0.9;      // metres across one spray cell
export const TWIG = 1.5;       // metres across one twig cell
export const STRIP_W = 0.8, STRIP_H = 3.2;

const BAKE = /* wgsl */`
struct Leaf { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: centre xy (0..1, y down), half size, rotation   b: type, seed, rnd, rank
// c: tilt xy, openness, value                       d: aspect, shadow, len, 0
@group(0) @binding(0) var<storage, read> leaves: array<Leaf>;
struct VO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) i: u32 };

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let L = leaves[ii]; let c = cs[vi];
  var o: VO; o.i = ii;
  let ext = select(1.0, 1.5, L.d.y > 0.5);
  o.q = c * ext;
  let r = L.a.w; let cr = cos(r); let sr = sin(r);
  var l = c * ext * L.a.z;
  if (L.b.x > 9.5) { l = vec2f(c.x * L.a.z * 1.6, c.y * L.d.z); o.q = c; }
  let w = vec2f(l.x * cr - l.y * sr, l.x * sr + l.y * cr);
  let p = L.a.xy + vec2f(w.x, -w.y);
  o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
  return o;
}

fn h1(x: f32) -> f32 { return fract(sin(x * 127.1) * 43758.5453); }
fn h2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn vn(p: vec2f) -> f32 { let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2f(1, 0)), u.x), mix(h2(i + vec2f(0, 1)), h2(i + vec2f(1, 1)), u.x), u.y); }
fn smin(a: f32, b: f32, k: f32) -> f32 { let h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0); return mix(b, a, h) - k * h * (1.0 - h); }

// pointed lobe along +y from origin, length len, half width wid
fn lobe(p: vec2f, len: f32, wid: f32, sharp: f32) -> f32 {
  let t = clamp(p.y / len, 0.0, 1.0);
  let prof = sin(3.14159 * pow(t, 0.62)) ;
  let w = wid * pow(max(prof, 0.0), sharp) + wid * 0.35 * (1.0 - t);
  let d = (abs(p.x) - w) * 0.8;
  return max(d, max(p.y - len, -p.y - 0.05));
}
fn rotp(p: vec2f, a: f32) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(p.x * c - p.y * s, p.x * s + p.y * c); }

struct LS { d: f32, vein: f32, n: vec2f, edge: f32 };

// English ivy. q in -1..1, tip toward +y, petiole junction near (0,-0.45)
fn ivyLeaf(q: vec2f, kind: i32, seed: f32) -> LS {
  var o: LS;
  let j = vec2f(0.0, -0.42);
  var p = q - j;
  p.x += (h1(seed) - 0.5) * 0.12 * p.y;
  p += (vec2f(vn(p * 3.0 + seed), vn(p * 3.0 + seed + 9.0)) - 0.5) * 0.06;
  var d = 1e3; var vein = 0.0; var nrm = vec2f(0.0);
  if (kind == 3) {
    // adult, unlobed ovate leaf
    let pp = p - vec2f(0.0, -0.25);
    d = lobe(pp, 1.6, 0.62, 0.8);
    vein = 1.0 - smoothstep(0.0, 0.035, abs(p.x));
    let sv = abs(fract((p.y - abs(p.x) * 0.9) * 3.2) - 0.5);
    vein = max(vein, (1.0 - smoothstep(0.02, 0.07, sv)) * 0.45 * step(0.0, p.y));
    nrm = vec2f(sign(p.x) * 0.35 * smoothstep(0.0, 0.3, abs(p.x)), 0.0);
  } else {
    var nl = 5; var spread = 1.05; var wid = 0.36; var sharp = 1.0; var mid = 1.36; var sideL = 0.95; var k = 0.16;
    if (kind == 1) { nl = 3; spread = 1.15; wid = 0.46; mid = 1.3; sideL = 0.95; k = 0.22; sharp = 0.9; }
    if (kind == 2) { nl = 5; spread = 1.0; wid = 0.31; mid = 1.36; sideL = 1.0; k = 0.12; sharp = 1.15; }
    let hl = nl / 2;
    var best = 1e3;
    for (var i = -hl; i <= hl; i++) {
      let fi = f32(i); let ai = abs(fi);
      let a = fi * spread * (0.92 + 0.16 * h1(seed + fi * 3.1));
      var len = mid; if (ai > 0.5) { len = sideL; } if (ai > 1.5) { len = sideL * 0.68; }
      len *= 0.9 + 0.2 * h1(seed * 1.7 + fi);
      let lp = rotp(p, a);
      let w = wid * select(1.0, 0.8, ai > 1.5);
      let dl = lobe(lp + vec2f(0.0, 0.12), len + 0.12, w, sharp);
      d = smin(d, dl, k);
      let vw = 0.03 * (1.0 - clamp(lp.y / len, 0.0, 1.0)) + 0.008;
      let mv = (1.0 - smoothstep(vw * 0.4, vw * 1.3, abs(lp.x))) * step(-0.02, lp.y) * step(lp.y, len);
      let sv = abs(fract((lp.y - abs(lp.x) * 1.1) * 4.5 + fi) - 0.5);
      let svv = (1.0 - smoothstep(0.03, 0.09, sv)) * 0.4 * step(0.1, lp.y) * (1.0 - smoothstep(0.1, w, abs(lp.x)));
      if (dl < best) { best = dl; nrm = rotp(vec2f(clamp(lp.x / w, -1.0, 1.0) * 0.45, 0.15 * lp.y), -a); vein = max(vein * 0.0, svv); }
      vein = max(vein, mv);
    }
    // basal lobes
    let bl = length((vec2f(abs(p.x), p.y) - vec2f(0.26, -0.12)) * vec2f(1.0, 1.25)) - 0.3;
    d = smin(d, bl, 0.12);
    d = smin(d, length(p - vec2f(0.0, 0.2)) - 0.36, 0.1);
    // recompute main veins (the loop above may drop earlier ones)
    for (var i = -hl; i <= hl; i++) {
      let fi = f32(i); let ai = abs(fi);
      let a = fi * spread * (0.92 + 0.16 * h1(seed + fi * 3.1));
      var len = mid; if (ai > 0.5) { len = sideL; } if (ai > 1.5) { len = sideL * 0.68; }
      len *= 0.9 + 0.2 * h1(seed * 1.7 + fi);
      let lp = rotp(p, a);
      let vw = 0.028 * (1.0 - clamp(lp.y / len, 0.0, 1.0)) + 0.008;
      vein = max(vein, (1.0 - smoothstep(vw * 0.4, vw * 1.4, abs(lp.x))) * step(-0.02, lp.y) * (1.0 - smoothstep(len * 0.7, len, lp.y)));
    }
  }
  o.d = d; o.vein = vein; o.n = nrm; o.edge = clamp(-d * 6.0, 0.0, 1.0);
  return o;
}

// Virginia creeper: five toothed leaflets fanning forward from the petiole and overlapping slightly
fn creepLeaf(q: vec2f, kind: i32, seed: f32) -> LS {
  var o: LS;
  let j = vec2f(0.0, -0.62);
  let p = q - j;
  var d = 1e3; var vein = 0.0; var nrm = vec2f(0.0); var shade = 1.0;
  let spread = 0.52 + 0.07 * f32(kind);
  var order = array<i32, 5>(-2, 2, -1, 1, 0);
  for (var n = 0; n < 5; n++) {
    let fi = f32(order[n]); let ai = abs(fi);
    let a = fi * spread + (h1(seed + fi * 5.3) - 0.5) * 0.16;
    var len = 1.55 - ai * 0.22 - select(0.0, 0.25, ai > 1.5);
    len *= 0.92 + 0.12 * h1(seed * 2.3 + fi * 1.9);
    var lp = rotp(p, a);
    lp.x -= fi * 0.06 * lp.y * lp.y;
    let st = 0.08;
    let t = clamp((lp.y - st) / (len - st), 0.0, 1.0);
    let wid = 0.27 - ai * 0.03;
    var w = wid * pow(max(sin(3.14159 * pow(t, 1.35)), 0.0), 0.8);
    let tooth = fract(t * 11.0 + sign(lp.x) * 0.3);
    w *= 1.0 - 0.13 * tooth * smoothstep(0.3, 0.55, t);
    var dl = max((abs(lp.x) - w) * 0.75, max(lp.y - len, st - lp.y));
    dl = min(dl, max(abs(lp.x) - 0.016, max(lp.y - st - 0.15, -lp.y)));
    if (dl < 0.0 || (d >= 0.0 && dl < d)) {
      let mv = 1.0 - smoothstep(0.005, 0.02, abs(lp.x));
      let sv = abs(fract((lp.y - abs(lp.x) * 0.8) * 7.5) - 0.5);
      vein = max(mv, (1.0 - smoothstep(0.03, 0.1, sv)) * 0.45);
      nrm = rotp(vec2f(clamp(lp.x / wid, -1.0, 1.0) * 0.4, (t - 0.4) * 0.4), -a);
      shade = 0.8 + 0.05 * f32(n) + 0.1 * h1(seed + fi);
    }
    d = min(d, dl);
  }
  o.d = d; o.vein = vein; o.n = nrm; o.edge = clamp(-d * 8.0, 0.0, 1.0) * shade;
  return o;
}

fn leafAt(q: vec2f, L: Leaf) -> LS {
  let k = i32(L.b.x + 0.5);
  let qq = vec2f(q.x / L.d.x, q.y);
  if (k >= 4) { return creepLeaf(qq, k - 4, L.b.y); }
  return ivyLeaf(qq, k, L.b.y);
}

struct FO { @location(0) a: vec4f, @location(1) b: vec4f };

@fragment fn fs(i: VO) -> FO {
  let L = leaves[i.i];
  var o: FO;
  let r = L.a.w;
  let px = 1.0 / (L.a.z * ${ATLAS}.0);
  if (L.b.x > 9.5) { // stem segment
    let x = i.q.x * 1.6;
    let taper = mix(1.0, L.d.x, i.q.y * 0.5 + 0.5);
    let xx = x / taper;
    if (abs(xx) > 1.0) { discard; }
    let n = rotp(vec2f(xx * 0.8, 0.0), r);
    let g = vn(vec2f(xx * 3.0, i.q.y * L.d.z * 300.0) + L.b.y);
    o.a = vec4f(L.c.w * (0.7 + 0.5 * g), 0.0, 0.0, 1.0);
    o.b = vec4f(n * 0.5 + 0.5, L.c.z * (1.0 - abs(xx) * 0.4), 0.0);
    return o;
  }
  if (L.d.y > 0.5) { // contact shadow onto what lies beneath
    let s = leafAt(i.q, L);
    let a = (1.0 - smoothstep(-0.1, 0.45, s.d)) * 0.5;
    o.a = vec4f(0.0, 0.0, 0.0, a); o.b = vec4f(0.0, 0.0, 0.0, a);
    return o;
  }
  let s = leafAt(i.q, L);
  let cov = clamp(0.5 - s.d / (px * 1.2), 0.0, 1.0);
  if (cov < 0.5) { discard; }
  let mott = vn(i.q * 5.0 + L.b.y * 3.0) * 0.6 + vn(i.q * 13.0 + L.b.y) * 0.4;
  let val = clamp(L.c.w * (0.85 + 0.3 * mott) * (0.8 + 0.2 * s.edge), 0.0, 1.0);
  var n = rotp(s.n * 0.8 + (vec2f(mott, vn(i.q * 7.0 + 3.0 + L.b.y)) - 0.5) * 0.25, r) + L.c.xy;
  n = clamp(n, vec2f(-0.95), vec2f(0.95));
  o.a = vec4f(val, s.vein, 0.1 + 0.9 * L.b.z, 1.0);
  o.b = vec4f(n * 0.5 + 0.5, L.c.z, max(L.b.w, 0.02));
  return o;
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var sa: texture_2d<f32>;
@group(0) @binding(1) var sb: texture_2d<f32>;
@group(0) @binding(2) var da: texture_storage_2d<rgba8unorm, write>;
@group(0) @binding(3) var db: texture_storage_2d<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(da); if (g.x >= dim.x || g.y >= dim.y) { return; }
  var A = vec3f(0.0); var B = vec4f(0.0); var w = 0.0; var cov = 0.0; var fa = vec3f(0.0); var fb = vec4f(0.0);
  for (var k = 0; k < 4; k++) {
    let p = vec2i(g.xy) * 2 + vec2i(k & 1, k >> 1u);
    let a = textureLoad(sa, p, 0); let b = textureLoad(sb, p, 0);
    A += a.rgb * a.a; B += b * a.a; w += a.a; cov += a.a; fa += a.rgb; fb += b;
  }
  if (w > 0.001) { A /= w; B /= w; } else { A = fa * 0.25; B = fb * 0.25; }
  textureStore(da, vec2i(g.xy), vec4f(A, cov * 0.25));
  textureStore(db, vec2i(g.xy), B);
}`;


/** Tileable meso-relief and evenly distributed noise, generated on the CPU with mips.
 *  T0: r height, g rank noise (uniform), b second noise (uniform), a fine noise (uniform)
 *  T1: rg normal (x right, y up), b openness, a broad noise (uniform) */
export const RELIEF = 256;
export function makeRelief() {
  const N = RELIEF, R = rng(911);
  const per = (x, y, p, s) => { // periodic value-ish noise from gradient noise blended across the seam
    const fx = x * p, fy = y * p;
    const a = noise2(fx, fy, s), b = noise2(fx - p, fy, s), c = noise2(fx, fy - p, s), d = noise2(fx - p, fy - p, s);
    return (a * (1 - x) + b * x) * (1 - y) + (c * (1 - x) + d * x) * y;
  };
  const fbm = (x, y, p, s, o = 3) => { let v = 0, a = 1; for (let i = 0; i < o; i++) { v += a * per(x, y, p, s + i * 13); a *= 0.5; p *= 2; } return v; };
  const equal = (arr) => {
    let lo = Infinity, hi = -Infinity; for (const v of arr) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const B = 2048, k = (B - 1) / (hi - lo || 1), cdf = new Float32Array(B + 1);
    for (const v of arr) cdf[((v - lo) * k) | 0]++;
    let acc = 0; for (let i = 0; i <= B; i++) { const c = cdf[i]; cdf[i] = (acc + c * 0.5) / arr.length; acc += c; }
    return arr.map((v) => cdf[((v - lo) * k) | 0]);
  };
  const field = (fn) => { const a = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) a[j * N + i] = fn(i / N, j / N); return a; };
  // overlapping soft mounds, wider than tall like shingled foliage
  const H = new Float32Array(N * N);
  const mound = (cx, cy, rx, ry, h) => {
    const ex = Math.ceil(rx * N), ey = Math.ceil(ry * N), ci = Math.round(cx * N), cj = Math.round(cy * N);
    for (let y = -ey; y <= ey; y++) for (let x = -ex; x <= ex; x++) {
      const dx = x / (rx * N), dy = y / (ry * N), d = dx * dx + dy * dy; if (d >= 1) continue;
      const k = (((cj + y) % N + N) % N) * N + (((ci + x) % N + N) % N);
      const v = h * Math.sqrt(1 - d);
      const m = Math.max(H[k], v); H[k] = m + 0.15 * Math.min(H[k], v);
    }
  };
  for (let i = 0; i < 26; i++) { const r = 0.09 + R() * 0.07; mound(R(), R(), r * 1.2, r * 0.9, 0.6 + R() * 0.5); }
  for (let i = 0; i < 110; i++) { const r = 0.035 + R() * 0.03; mound(R(), R(), r * 1.15, r, 0.35 + R() * 0.5); }
  const det = field((x, y) => fbm(x, y, 12, 5, 2));
  let mx = 0; for (let k = 0; k < N * N; k++) { H[k] = Math.max(0, H[k] + det[k] * 0.25); if (H[k] > mx) mx = H[k]; }
  for (let k = 0; k < N * N; k++) H[k] /= mx;
  const at = (A, i, j) => A[((j + N) % N) * N + ((i + N) % N)];
  const blur = (A, r) => {
    const t = new Float32Array(N * N), o = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let d = -r; d <= r; d++) s += at(A, i + d, j); t[j * N + i] = s / (2 * r + 1); }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let d = -r; d <= r; d++) s += at(t, i, j + d); o[j * N + i] = s / (2 * r + 1); }
    return o;
  };
  const Hs = blur(H, 1), Hb = blur(H, 10);
  const n1 = equal(field((x, y) => fbm(x, y, 6, 21, 3)));
  const n2 = equal(field((x, y) => fbm(x, y, 4, 41, 3)));
  const n3 = equal(field((x, y) => fbm(x, y, 20, 61, 2)));
  const n4 = equal(field((x, y) => fbm(x, y, 3, 81, 2)));
  const A = new Uint8Array(N * N * 4), B = new Uint8Array(N * N * 4);
  const u8 = (v) => Math.round(clamp(v, 0, 1) * 255);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, o = k * 4;
    const gx = (at(Hs, i + 1, j) - at(Hs, i - 1, j)) * 9, gy = (at(Hs, i, j - 1) - at(Hs, i, j + 1)) * 9; // row index grows downward
    // occlusion: hollows and the band just under an overhang
    const over = Math.max(0, at(Hs, i, j - 5) - Hs[k]);
    const open = clamp(0.72 + (Hs[k] - Hb[k]) * 2.2 - over * 1.6 + (Hs[k] - 0.4) * 0.4, 0, 1);
    A[o] = u8(Hs[k]); A[o + 1] = u8(n1[k]); A[o + 2] = u8(n2[k]); A[o + 3] = u8(n3[k]);
    B[o] = u8(0.5 - gx * 0.5); B[o + 1] = u8(0.5 - gy * 0.5); B[o + 2] = u8(open); B[o + 3] = u8(n4[k]);
  }
  const chain = (src) => {
    const out = [src]; let n = N, cur = src;
    while (n > 1) {
      const m = n >> 1, nx = new Uint8Array(m * m * 4);
      for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) for (let c = 0; c < 4; c++) {
        const s = (j * 2 * n + i * 2) * 4 + c; nx[(j * m + i) * 4 + c] = (cur[s] + cur[s + 4] + cur[s + n * 4] + cur[s + n * 4 + 4] + 2) >> 2;
      }
      out.push(nx); cur = nx; n = m;
    }
    return out;
  };
  return [chain(A), chain(B)];
}

export async function bakeIvy(gpu) {
  const dev = gpu.device, mips = 11;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
  const mk = (l) => gpu.createTexture({ label: l, size: [ATLAS, ATLAS, NLAYERS], format: 'rgba8unorm', mipLevelCount: mips, usage });
  const TA = mk('castle.life.ivyA'), TB = mk('castle.life.ivyB');

  const rel = makeRelief();
  const TR = gpu.createTexture({ label: 'castle.life.ivyRelief', size: [RELIEF, RELIEF, 2], format: 'rgba8unorm', mipLevelCount: rel[0].length, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  rel.forEach((ch, l) => ch.forEach((d, m) => { const n = RELIEF >> m; dev.queue.writeTexture({ texture: TR, mipLevel: m, origin: [0, 0, l] }, d, { bytesPerRow: n * 4 }, [n, n, 1]); }));

  // ---- build draw lists ----
  const layers = [];
  for (let l = 0; l < NLAYERS; l++) layers.push([]);
  const R = rng(4242);
  // rotation: leaf tip (+y in leaf space) points along angle `dir` measured from +y, counter-clockwise
  const push = (l, x, y, s, rot, type, o = {}) => {
    const rec = [x, y, s, rot, type, o.seed ?? R() * 100, o.rnd ?? R(), o.rank ?? R(), o.tx ?? 0, o.ty ?? 0, o.ao ?? 1, o.val ?? 0.5, o.asp ?? 1, 0, o.len ?? 0, 0];
    if (o.shadow) { const sh = rec.slice(); sh[0] += s * 0.1; sh[1] += s * 0.32; sh[13] = 1; sh[2] = s * 1.08; layers[l].push(sh); }
    layers[l].push(rec);
  };
  const stem = (l, x0, y0, x1, y1, w, o = {}) => {
    const dx = x1 - x0, dy = -(y1 - y0), len = Math.hypot(dx, dy);
    if (len < 1e-5) return;
    push(l, (x0 + x1) / 2, (y0 + y1) / 2, w, Math.atan2(-dx, dy), 10, { len: len / 2 + w * 0.5, asp: o.taper ?? 1, ao: o.ao ?? 0.6, val: o.val ?? 0.5 });
  };
  const ivyType = () => { const r = R(); return r < 0.45 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 2 : 3; };
  const creepType = () => 4 + Math.floor(R() * 4);
  const typeOf = (sp) => (sp ? creepType() : ivyType());
  const half = (sp) => (sp ? 0.13 : 0.085); // leaf half size in metres

  // singles: 4x4, first two rows ivy, last two creeper. Leaves fill the cell.
  for (let i = 0; i < 16; i++) {
    const cx = (i % 4 + 0.5) / 4, cy = (Math.floor(i / 4) + 0.5) / 4;
    const type = i < 8 ? [0, 0, 1, 2, 0, 1, 2, 3][i] : 4 + (i % 4);
    push(0, cx, cy, 0.118, 0, type, { seed: 3.7 + i * 11.3, rnd: 0.5, rank: 0.5, val: 0.5 });
  }

  // loose sprays: 4x4 cells, each SPRAY metres across. Leaves are drawn a little oversize to survive distance.
  for (const sp of [0, 1]) for (let c = 0; c < 16; c++) {
    const l = sp ? LAYER.creepCl : LAYER.ivyCl, cx = (c % 4 + 0.5) / 4, cy = (Math.floor(c / 4) + 0.5) / 4, k = 0.25 / SPRAY;
    const n = Math.round((sp ? 9 : 16) * (0.7 + R() * 0.5));
    const stretch = 0.6 + R() * 0.8, items = [];
    for (let i = 0; i < n; i++) {
      const s = half(sp) * k * (1.05 + R() * 0.45), lim = 0.122 - s * 0.95;
      const a = R() * TAU, rr = Math.sqrt(R()) * lim;
      let x = Math.cos(a) * rr * Math.min(1, stretch), y = Math.sin(a) * rr * Math.min(1, 1 / stretch);
      items.push({ x: cx + x, y: cy + y, s, rot: Math.PI + (x / lim) * 0.5 + (R() - 0.5) * 1.5, depth: i / n, tx: (x / lim) * 0.3 + (R() - 0.5) * 0.6, ty: 0.1 - (y / lim) * 0.2 + (R() - 0.5) * 0.5 });
    }
    for (let b = 0; b < n; b += 5) items.splice(b, 5, ...items.slice(b, b + 5).sort((p, q) => q.y - p.y));
    for (const it of items) push(l, it.x, it.y, it.s, it.rot, typeOf(sp), { ...it, ao: 0.6 + 0.4 * it.depth, val: 0.3 + R() * 0.4, shadow: true, asp: 0.8 + R() * 0.2 });
  }

  // tileable mats built from overlapping mounds so some structure survives minification
  const wrap = (x, y, m, fn) => { x -= Math.floor(x); y -= Math.floor(y); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const X = x + i, Y = y + j; if (X > -m && X < 1 + m && Y > -m && Y < 1 + m) fn(X, Y); } };
  for (const sp of [0, 1]) {
    const l = sp ? LAYER.creepMat : LAYER.ivyMat, k = 1 / MAT_SIZE;
    const items = [];
    const base = half(sp) * k * 1.15;
    const mkLeaf = (x, y, h, o = {}) => items.push({ x, y, h, s: base * (0.75 + R() * 0.5), rot: Math.PI + (o.lean || 0) + (R() - 0.5) * 1.6, type: typeOf(sp), seed: R() * 100, rnd: o.rnd ?? R(),
      rank: clamp((o.rank ?? R()) + (R() - 0.5) * 0.3, 0.03, 1), val: clamp(0.22 + R() * 0.5 + (o.dv || 0), 0.05, 1), tx: (o.tx || 0) + (R() - 0.5) * 0.7, ty: 0.12 + (o.ty || 0) + (R() - 0.5) * 0.6, ao: clamp(0.3 + 0.75 * h + (R() - 0.5) * 0.15, 0.15, 1), asp: 0.75 + R() * 0.25 });
    const fill = sp ? 420 : 800;
    for (let i = 0; i < fill; i++) mkLeaf(R(), R(), R() * 0.35, { rank: 0.75 + R() * 0.25 });
    const mounds = sp ? 46 : 60;
    for (let m = 0; m < mounds; m++) {
      const cx = R(), cy = R(), r = (0.22 + R() * 0.22) * k, top = 0.55 + R() * 0.45, rank = R() * 0.85, dv = (R() - 0.5) * 0.2, mr = R();
      const cnt = Math.round((sp ? 11 : 20) * (r / (0.33 * k)) ** 2);
      for (let i = 0; i < cnt; i++) {
        const a = R() * TAU, rr = Math.sqrt(R()), dx = Math.cos(a) * rr, dy = Math.sin(a) * rr;
        mkLeaf(cx + dx * r * 1.15, cy + dy * r, top * (1 - rr * rr * 0.55) * (0.8 + R() * 0.2), { rank, dv, lean: dx * 0.5, tx: dx * 0.35, ty: -dy * 0.35, rnd: R() < 0.5 ? clamp(mr + (R() - 0.5) * 0.4, 0, 1) : R() });
      }
    }
    // draw back to front in bands; within a band lower leaves first so upper ones overlap like shingles
    items.sort((p, q) => p.h - q.h);
    for (let b = 0; b < items.length; b += 50) items.splice(b, 50, ...items.slice(b, b + 50).sort((p, q) => (q.y - Math.floor(q.y)) - (p.y - Math.floor(p.y))));
    for (const it of items) wrap(it.x, it.y, it.s * 1.6, (x, y) => push(l, x, y, it.s, it.rot, it.type, { ...it, shadow: it.h > 0.2 }));
  }

  // twig sprays for leafless creeper: 2x2 cells, rooted at the bottom centre, growing up
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * 0.5, oy = Math.floor(c / 2) * 0.5, k = 0.5 / TWIG;
    const inside = (x, y) => x > ox + 0.012 && x < ox + 0.488 && y > oy + 0.012 && y < oy + 0.495;
    const walk = (x, y, a, len, w, depth) => {
      const n = Math.max(2, Math.round(len / 0.07)), st = (len / n) * k; let sg = R() < 0.5 ? 1 : -1, next = 1 + Math.floor(R() * 2);
      const curl = (R() - 0.5) * 0.06;
      for (let i = 0; i < n; i++) {
        a += (R() - 0.5) * 0.35 + curl;
        const nx = x + Math.cos(a) * st, ny = y - Math.sin(a) * st;
        if (!inside(nx, ny)) return;
        const t = i / n, ww = w * (1 - t * 0.7);
        stem(LAYER.twigs, x, y, nx, ny, Math.max(ww * k, 0.0013), { ao: 0.9, val: 0.35 + R() * 0.3, taper: 0.95 });
        x = nx; y = ny;
        if (depth < 2 && i >= next && t < 0.85) {
          next = i + 3 + Math.floor(R() * 3); sg = -sg;
          walk(x, y, a + sg * (0.45 + R() * 0.6), len * (1 - t) * (0.45 + R() * 0.4) + 0.1, ww * 0.7, depth + 1);
        }
      }
    };
    walk(ox + 0.25, oy + 0.49, Math.PI / 2 + (R() - 0.5) * 0.4, 1.25, 0.011, 0);
    if (c % 2) walk(ox + 0.25, oy + 0.49, Math.PI / 2 + (c === 1 ? 0.6 : -0.6), 0.8, 0.008, 1);
  }

  // hanging bunches: 4 strips of 256x1024 (0.8 m x 3.2 m). Strips 0-1 tile vertically, 2-3 taper to a tip.
  for (const sp of [0, 1]) for (let c = 0; c < 4; c++) {
    const l = sp ? LAYER.strandsC : LAYER.strands, cx = (c + 0.5) / 4, tip = c >= 2, k = 1 / STRIP_H, lim = 0.123;
    const items = [], nS = 3;
    for (let sI = 0; sI < nS; sI++) {
      const ph = R() * 6, ph2 = R() * 6, off = (sI - 1) * 0.035 + (R() - 0.5) * 0.01;
      const end = tip ? (sI === 1 ? 0.97 : 0.6 + R() * 0.25) : 1;
      const X = (y) => cx + off * (tip ? 1 - y * 0.8 : 1) + Math.sin(y * TAU * 2 + ph) * 0.012 + Math.sin(y * TAU * 5 + ph2) * 0.005;
      const N = 40;
      for (let i = 0; i < N; i++) { const y0 = (i / N) * end, y1 = ((i + 1) / N) * end; stem(l, X(y0), y0, X(y1), y1, 0.0026 * (tip ? 1 - (i / N) * 0.6 : 1), { ao: 0.6 }); }
      const n = Math.round((sp ? 22 : 40) * end), ph3 = R() * 6;
      for (let i = 0; i < n; i++) {
        const t = (i + R() * 0.9) / n, side = i % 2 ? 1 : -1, y = t * (tip ? end * 0.97 : 1);
        const tuft = 0.5 + 0.5 * Math.sin(y * TAU * 4 + ph3);
        if (R() > 0.55 + tuft * 0.6) continue;
        if (tip && R() < t * t * 0.7) continue;
        const s = half(sp) * k * (0.85 + R() * 0.45) * (tip ? 1 - t * 0.45 : 1);
        const spread = s * (0.3 + R() * 0.9) * (0.6 + tuft * 0.8) * (tip ? 1 - t * 0.6 : 1);
        const x = clamp(X(y) + side * spread, cx - lim + s, cx + lim - s);
        items.push({ x, y, s, rot: Math.PI + side * (0.2 + R() * 0.9), type: typeOf(sp), seed: R() * 100, rnd: R(), rank: 0.05 + R() * 0.95, tx: side * 0.3 + (R() - 0.5) * 0.5, ty: 0.1 + (R() - 0.5) * 0.4, ao: 0.45 + R() * 0.55, val: 0.25 + R() * 0.45, asp: 0.7 + R() * 0.3 });
      }
    }
    items.sort((a, b) => b.y - a.y);
    for (const it of items) for (const o of tip ? [0] : [-1, 0, 1]) if (it.y + o > -0.06 && it.y + o < 1.06) push(l, it.x, it.y + o, it.s, it.rot, it.type, { ...it, shadow: false });
  }

  // ---- GPU ----
  const { module, ok } = gpu.shader(BAKE, 'castle.life.ivyBake');
  const mipP = gpu.compute('castle.life.ivyMip', MIP);
  const result = { A: TA.createView({ dimension: '2d-array' }), B: TB.createView({ dimension: '2d-array' }), R: TR.createView({ dimension: '2d-array' }) };
  if (!(await ok)) return result;
  const bgl = dev.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } }] });
  const layout = dev.createPipelineLayout({ bindGroupLayouts: [bgl] });
  const desc = (targets) => ({ label: 'castle.life.ivyBake', layout, vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets }, primitive: { topology: 'triangle-list' } });
  const mul = { color: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
  const [pLeaf, pShadow] = await Promise.all([
    gpu.renderPipeline(desc([{ format: 'rgba8unorm' }, { format: 'rgba8unorm' }])),
    gpu.renderPipeline(desc([{ format: 'rgba8unorm', blend: mul, writeMask: 0x1 }, { format: 'rgba8unorm', blend: mul, writeMask: 0x4 }])),
  ]);
  if (!pLeaf || !pShadow) return result;

  // batch into alternating runs: groups of shadows then their leaves (approximate ordering keeps draw count low)
  const all = []; const runs = [];
  layers.forEach((list, l) => {
    let i = 0;
    while (i < list.length) {
      const grp = list.slice(i, i + (l >= 3 ? 120 : 16)); i += grp.length;
      for (const sh of [1, 0]) { const part = grp.filter((r) => r[13] === sh); if (!part.length) continue; runs.push({ l, sh, first: all.length, n: part.length }); all.push(...part); }
    }
  });
  const data = new Float32Array(all.length * 16); all.forEach((r, i) => data.set(r, i * 16));
  const buf = gpu.createBuffer({ label: 'castle.life.ivyBakeBuf', data, usage: GPUBufferUsage.STORAGE });
  const bg = gpu.bindGroup(bgl, [buf]);
  const view = (t, l, m = 0) => t.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const enc = dev.createCommandEncoder();
  for (let l = 0; l < NLAYERS; l++) {
    const pass = enc.beginRenderPass({ colorAttachments: [
      { view: view(TA, l), loadOp: 'clear', storeOp: 'store', clearValue: l === LAYER.twigs ? [0.5, 0, 0, 0] : [0.45, 0, 0.5, 0] },
      { view: view(TB, l), loadOp: 'clear', storeOp: 'store', clearValue: [0.5, 0.5, 0.6, 0.5] }] });
    pass.setBindGroup(0, bg);
    for (const r of runs) if (r.l === l) { pass.setPipeline(r.sh ? pShadow : pLeaf); pass.draw(6, r.n, 0, r.first); }
    pass.end();
  }
  const mp = await mipP;
  if (mp) {
    const cp = enc.beginComputePass(); cp.setPipeline(mp);
    for (let l = 0; l < NLAYERS; l++) for (let m = 1; m < mips; m++) {
      cp.setBindGroup(0, gpu.bindGroup(mp, [view(TA, l, m - 1), view(TB, l, m - 1), view(TA, l, m), view(TB, l, m)]));
      const s = Math.ceil(Math.max(1, ATLAS >> m) / 8); cp.dispatchWorkgroups(s, s);
    }
    cp.end();
  }
  dev.queue.submit([enc.finish()]);
  dev.queue.onSubmittedWorkDone().then(() => buf.destroy());
  return result;
}

