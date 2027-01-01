// GPU-baked tileable detail textures for fur, feathers, scales and skin.
export const TEX = { PLUME: 0, PLUME_N: 1, FUR: 2, FUR_N: 3, CARD: 4, HAIR: 5, SCALE: 6, MISC: 7, SILK: 8 };
const LAYERS = 9, SIZE = 1024, MIPS = 11;

const BAKE = /* wgsl */`
@group(0) @binding(0) var dst: texture_storage_2d_array<rgba8unorm, write>;
const S: f32 = ${SIZE}.0;
const TAU: f32 = 6.2831853;

fn hu(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn hf(x: i32, y: i32, s: u32) -> f32 { return f32(hu((u32(x + 4096) * 73856093u) ^ (u32(y + 4096) * 19349663u) ^ (s * 83492791u)) & 0xffffu) / 65535.0; }
fn wrapi(i: i32, n: i32) -> i32 { return ((i % n) + n) % n; }
// tileable value noise, period n cells over uv 0..1
fn pn(uv: vec2f, n: vec2i, s: u32) -> f32 {
  let p = uv * vec2f(n); let i = vec2i(floor(p)); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  let x0 = wrapi(i.x, n.x); let x1 = wrapi(i.x + 1, n.x); let y0 = wrapi(i.y, n.y); let y1 = wrapi(i.y + 1, n.y);
  return mix(mix(hf(x0, y0, s), hf(x1, y0, s), u.x), mix(hf(x0, y1, s), hf(x1, y1, s), u.x), u.y);
}
fn pfbm(uv: vec2f, n: vec2i, s: u32) -> f32 {
  var a = 0.5; var t = 0.0; var m = n; var w = 0.0;
  for (var i = 0u; i < 5u; i++) { t += a * pn(uv, m, s + i); w += a; a *= 0.5; m *= 2; }
  return t / w;
}
fn pcell(uv: vec2f, n: i32, s: u32) -> vec3f {
  let p = uv * f32(n); let i = vec2i(floor(p)); let f = fract(p);
  var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let c = vec2i(wrapi(i.x + x, n), wrapi(i.y + y, n));
    let o = vec2f(hf(c.x, c.y, s), hf(c.x, c.y, s + 1u));
    let r = vec2f(f32(x), f32(y)) + o - f; let d = length(r);
    if (d < d1) { d2 = d1; d1 = d; id = hf(c.x, c.y, s + 2u); } else if (d < d2) { d2 = d; }
  } }
  return vec3f(d1, d2 - d1, id);
}

// ---------- overlapping contour feathers. Flow is +v (tips point toward +v). ----------
struct Pl { h: f32, id: f32, lv: f32, lu: f32, occ: f32, barb: f32 };
fn plume(uv: vec2f) -> Pl {
  let NX = 8; let NY = 12;
  let warp = vec2f(pn(uv, vec2i(6, 6), 3u), pn(uv, vec2i(6, 6), 4u)) - 0.5;
  let p = (uv + warp * 0.025) * vec2f(f32(NX), f32(NY));
  var o: Pl; o.h = 0.0; o.id = 0.5; o.lv = 0.5; o.lu = 0.5; o.occ = 0.4; o.barb = 0.5;
  var best = 1e9; var shade = 0.0;
  let row0 = i32(floor(p.y));
  // feathers rooted in earlier rows lie on top
  for (var r = -3; r <= 0; r++) {
    let row = row0 + r; let wr = wrapi(row, NY);
    let stag = f32(wr & 1) * 0.5 + hf(wr, 7, 11u) * 0.3;
    let col0 = i32(floor(p.x - stag));
    for (var c = -1; c <= 1; c++) {
      let col = col0 + c; let wc = wrapi(col, NX);
      let j1 = hf(wc, wr, 21u); let j2 = hf(wc, wr, 22u); let j3 = hf(wc, wr, 23u);
      let root = vec2f(f32(col) + 0.5 + stag + (j1 - 0.5) * 0.35, f32(row) + (j2 - 0.5) * 0.4);
      let L = 2.5 + j3 * 0.6; let W = 0.78 + j1 * 0.2;
      var d = p - root;
      d.x -= (j2 - 0.5) * 0.25 * d.y;
      let lv = d.y / L;
      if (lv < 0.0 || lv > 1.08) { continue; }
      // rounded-ovate outline
      let prof = sqrt(max(0.0, 1.0 - pow(max(lv - 0.45, 0.0) / 0.55, 2.0))) * (0.55 + 0.45 * smoothstep(0.0, 0.4, lv));
      let ang = atan2(d.x, d.y - L * 0.2);
      let fray = (pn(vec2f(ang * 0.8 + j1, j3), vec2i(64, 8), 31u) - 0.5) * 0.16;
      let hw = W * prof * (1.0 + fray);
      let ax = abs(d.x);
      let key = f32(r) + j3 * 0.5;
      // soft shadow cast just beyond the tip of an overlying feather
      let outside = max(ax - hw, (lv - 1.0) * L);
      if (lv > 0.3 && outside > -0.02 && key < best) { shade = max(shade, (1.0 - smoothstep(0.0, 0.35, outside)) * 0.9); }
      if (ax < hw && lv < 1.0 && key < best) {
        best = key;
        let lu = d.x / max(hw, 1e-3);
        let dome = sqrt(max(0.0, 1.0 - lu * lu));
        o.h = (0.25 + 0.75 * lv) * (0.55 + 0.45 * dome) - f32(r + 3) * 0.05;
        o.id = hf(wc, wr, 24u); o.lv = lv; o.lu = lu * 0.5 + 0.5;
        o.barb = 0.5 + 0.5 * sin(ang * 70.0 + j1 * 40.0 + pn(vec2f(ang, lv), vec2i(16, 4), 5u) * 6.0);
        o.barb = mix(o.barb, pn(vec2f(ang * 2.0 + j2, lv * 0.5), vec2i(48, 6), 6u), 0.6);
        shade = 0.0;
      }
    }
  }
  o.occ = clamp(1.0 - shade * 0.75, 0.0, 1.0) * (0.55 + 0.45 * smoothstep(0.2, 0.8, o.lv));
  return o;
}

// ---------- fur strands flowing toward +v ----------
struct Fr { h: f32, id: f32, strand: f32, along: f32 };
fn fur(uv: vec2f) -> Fr {
  var o: Fr; o.h = 0.0; o.id = 0.5; o.strand = 0.5; o.along = 0.5;
  let w = (pn(uv, vec2i(4, 3), 41u) - 0.5) * 0.05;
  let q = uv + vec2f(w, 0.0);
  let NX = 14; let NY = 7;
  let p = q * vec2f(f32(NX), f32(NY));
  var best = -1.0;
  let c0 = vec2i(floor(p));
  for (var r = -2; r <= 0; r++) { for (var c = -1; c <= 1; c++) {
    let cell = c0 + vec2i(c, r); let wc = wrapi(cell.x, NX); let wr = wrapi(cell.y, NY);
    let j1 = hf(wc, wr, 51u); let j2 = hf(wc, wr, 52u); let j3 = hf(wc, wr, 53u);
    let root = vec2f(cell) + vec2f(j1, j2);
    let L = 1.6 + j3 * 0.9;
    let d = p - root; let t = d.y / L;
    if (t < 0.0 || t > 1.0) { continue; }
    let bendx = (j2 - 0.5) * 0.8 * t * t;
    let hw = (0.9 + 0.4 * j1) * (1.0 - t * 0.85) * smoothstep(0.0, 0.15, t + 0.05);
    let x = (d.x - bendx) / max(hw, 1e-3);
    if (abs(x) > 1.0) { continue; }
    let s = pn(vec2f(x * 0.5 + j1 * 3.0, t * 0.15 + j3), vec2i(24, 8), 54u);
    let s2 = pn(vec2f(x * 0.5 + j3 * 5.0, t * 0.3), vec2i(64, 8), 55u);
    let hh = (1.0 - x * x) * (0.4 + 0.6 * t) * (0.5 + 0.5 * s) - f32(r) * 0.25;
    if (hh > best) { best = hh; o.h = hh; o.id = hf(wc, wr, 56u); o.strand = s * 0.55 + s2 * 0.45; o.along = t; }
  } }
  let fine = pn(q, vec2i(256, 24), 57u) * 0.6 + pn(q, vec2i(128, 12), 58u) * 0.4;
  o.strand = mix(o.strand, fine, 0.45);
  o.h = clamp(o.h * 0.7 + fine * 0.25, 0.0, 1.0);
  return o;
}

// ---------- feather card atlas: 4 columns. x across card, y along (0 root .. 1 tip) ----------
fn card(uv: vec2f) -> vec4f {
  let ci = i32(floor(uv.x * 4.0));
  let x = fract(uv.x * 4.0) * 2.0 - 1.0; let y = uv.y;
  let ax = abs(x);
  let seed = f32(ci) * 0.37;
  // barb coordinate: barbs run outward and toward the tip
  let bc = y * 1.0 - ax * 0.16;
  let side = select(0.0, 0.5, x > 0.0);
  let barb = pn(vec2f(bc + side + seed, ax * 0.2), vec2i(256, 4), 61u);
  let barb2 = pn(vec2f(bc + side + seed, ax * 0.3), vec2i(512, 6), 62u);
  let clump = pn(vec2f(bc + side * 0.3 + seed, 0.3), vec2i(48, 2), 63u);
  let clump2 = pn(vec2f(bc * 1.0 + side + seed, 0.7), vec2i(20, 2), 64u);
  var edge = 0.9;
  var tipStart = 0.78;
  var fray = 0.05;
  var splits = 0.0;
  if (ci == 0) { edge = 0.92; tipStart = 0.8; fray = 0.04; splits = 0.7; }        // flight feather
  else if (ci == 1) { edge = 0.92; tipStart = 0.6; fray = 0.10; splits = 0.3; } // soft covert
  else if (ci == 2) { edge = 0.95; tipStart = 0.45; fray = 0.3; splits = 0.0; }   // downy / body tuft
  else { edge = 0.92; tipStart = 0.5; fray = 0.08; splits = 0.4; }               // pointed
  var w = edge;
  if (ci == 3) { w *= 1.0 - pow(clamp((y - tipStart) / (1.0 - tipStart), 0.0, 1.0), 1.6); }
  else if (y > tipStart) { let t = (y - tipStart) / (0.985 - tipStart); w *= sqrt(max(0.0, 1.0 - t * t)); }
  w *= 0.75 + 0.25 * smoothstep(0.0, 0.2, y);
  w -= fray * (clump * 0.7 + barb * 0.5) * (0.4 + 0.6 * y);
  // downy base
  let down = 1.0 - smoothstep(0.05, 0.3, y);
  w -= down * 0.25 * barb;
  var a = smoothstep(w, w - 0.06, ax);
  // splits between barb groups
  let sp = pn(vec2f(bc + side + seed * 2.0, 0.1), vec2i(40, 2), 65u);
  let cut = smoothstep(0.86, 0.9, sp) * smoothstep(0.55, 0.9, ax / max(w, 0.05)) * splits * step(0.35, y);
  a *= 1.0 - cut;
  if (ci == 2) {
    let fz = pn(vec2f(bc * 1.0 + side + seed, ax * 0.4), vec2i(96, 6), 66u);
    a *= smoothstep(0.3, 0.6, fz * 0.7 + (1.0 - ax / max(w, 0.05)) * 0.9 + 0.1 - y * 0.2);
  }
  let sw = mix(0.07, 0.015, y);
  let shaft = (1.0 - smoothstep(sw * 0.5, sw, ax)) * (1.0 - smoothstep(0.85, 0.98, y));
  a = max(a, shaft * step(y, 0.95) * select(1.0, 0.0, ci == 2));
  return vec4f(a, barb * 0.5 + barb2 * 0.5, shaft, clump2);
}

// ---------- hair card ----------
fn hair(uv: vec2f) -> vec4f {
  var a = 0.0; var id = 0.5; var dep = 0.0; var cl = 0.0;
  let x = uv.x; let y = uv.y;
  for (var i = 0; i < 90; i++) {
    let r1 = hf(i, 1, 71u); let r2 = hf(i, 2, 71u); let r3 = hf(i, 3, 71u); let r4 = hf(i, 4, 71u);
    let L = 0.55 + 0.45 * r2;
    if (y > L) { continue; }
    let t = y / L;
    let grp = floor(r1 * 6.0);
    let gc = (grp + 0.5) / 6.0;
    let g1 = hf(i32(grp), 9, 72u);
    var cx = mix(0.08 + r1 * 0.84, 0.1 + gc * 0.8 + (r3 - 0.5) * 0.08, t * 0.75);
    cx += sin(y * (5.0 + g1 * 5.0) + g1 * 6.0) * 0.025 * t + (r4 - 0.5) * 0.04 * t;
    let wdt = (0.006 + 0.008 * r3) * (1.0 - t * 0.8);
    let d = abs(x - cx);
    let s = 1.0 - smoothstep(wdt * 0.5, wdt * 1.3, d);
    if (s > 0.0 && r4 + 0.01 > dep) { dep = r4 + 0.01; id = r3; cl = g1; }
    a = max(a, s);
  }
  let fillm = (1.0 - smoothstep(0.1, 0.45, y)) * smoothstep(0.02, 0.12, x) * smoothstep(0.98, 0.88, x);
  return vec4f(max(a, fillm), id, dep, cl);
}

// ---------- long silky lock: dense core, tapering wavy strands ----------
fn silk(uv: vec2f) -> vec4f {
  let x = uv.x; let y = uv.y;
  let sway = sin(y * 7.0 + x * 3.0) * 0.02 * y;
  let q = x + sway;
  let s1 = pn(vec2f(q, y * 0.15), vec2i(160, 6), 111u);
  let s2 = pn(vec2f(q, y * 0.3), vec2i(320, 8), 112u);
  let cl = pn(vec2f(q, 0.3), vec2i(14, 2), 113u);
  let cl2 = pn(vec2f(q, 0.7), vec2i(40, 2), 114u);
  // each clump ends at its own length and narrows to a point
  let len = 0.62 + 0.45 * cl * (0.7 + 0.5 * cl2);
  let t = y / min(len, 1.0);
  let edge = smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x);
  let dens = (1.0 - smoothstep(0.5, 1.05, t)) * edge;
  let a = smoothstep(0.42, 0.58, dens * 1.25 + (s1 - 0.5) * 0.7 + (s2 - 0.5) * 0.4 - 0.1);
  return vec4f(a, s1 * 0.6 + s2 * 0.4, cl2, cl);
}

fn scales(uv: vec2f) -> vec4f {
  let N = 16.0;
  let p = uv * N;
  var best = 1e9; var o = vec4f(0.0, 0.5, 0.5, 0.5);
  let r0 = i32(floor(p.y));
  for (var r = -1; r <= 1; r++) {
    let row = r0 + r; let wr = wrapi(row, 16); let st = f32(wr & 1) * 0.5;
    let c0 = i32(floor(p.x - st));
    for (var c = -1; c <= 1; c++) {
      let col = c0 + c; let ctr = vec2f(f32(col) + 0.5 + st, f32(row) + 0.3);
      let d = (p - ctr) / vec2f(0.72, 0.95); let l = length(d);
      let key = f32(r) + f32(c) * 0.01;
      if (l < 1.0 && key < best) { best = key; o = vec4f(clamp(0.3 + d.y * 0.6 + (1.0 - l) * 0.3, 0.0, 1.0), hf(wrapi(col, 16), wr, 81u), d.x * 0.5 + 0.5, d.y * 0.5 + 0.5); }
    }
  }
  return o;
}

@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let uv = (vec2f(g.xy) + 0.5) / S;
  let e = 1.5 / S;
  var o = vec4f(0.0);
  switch (g.z) {
    case 0u: { let a = plume(uv); o = vec4f(a.h, a.id, a.lv, a.lu); }
    case 1u: {
      let a = plume(uv); let bx = plume(uv + vec2f(e, 0.0)).h; let by = plume(uv + vec2f(0.0, e)).h;
      let n = clamp(vec2f(bx - a.h, by - a.h) * 6.0, vec2f(-1.0), vec2f(1.0));
      o = vec4f(n * 0.5 + 0.5, a.barb, a.occ);
    }
    case 2u: { let a = fur(uv); o = vec4f(a.h, a.id, a.strand, a.along); }
    case 3u: {
      let a = fur(uv); let bx = fur(uv + vec2f(e, 0.0)); let by = fur(uv + vec2f(0.0, e));
      let h0 = a.h + a.strand * 0.3;
      let n = clamp(vec2f(bx.h + bx.strand * 0.3 - h0, by.h + by.strand * 0.3 - h0) * 5.0, vec2f(-1.0), vec2f(1.0));
      o = vec4f(n * 0.5 + 0.5, pfbm(uv, vec2i(4, 4), 91u), a.h);
    }
    case 4u: { o = card(uv); }
    case 5u: { o = hair(uv); }
    case 6u: { o = scales(uv); }
    case 8u: { o = silk(uv); }
    default: {
      let c = pcell(uv, 24, 101u);
      let wq = uv + (vec2f(pfbm(uv, vec2i(4, 4), 102u), pfbm(uv, vec2i(4, 4), 103u)) - 0.5) * 0.15;
      let wr = 1.0 - abs(pn(wq, vec2i(6, 24), 104u) * 2.0 - 1.0);
      let sp = pcell(uv, 48, 105u);
      let vc = pcell(wq, 7, 106u);
      o = vec4f(smoothstep(0.0, 0.25, c.y) * (0.6 + 0.4 * c.z), wr * wr, (1.0 - smoothstep(0.1, 0.35, sp.x)) * step(0.5, sp.z), 1.0 - smoothstep(0.0, 0.08, vc.y));
    }
  }
  textureStore(dst, vec2i(g.xy), i32(g.z), clamp(o, vec4f(0.0), vec4f(1.0)));
}`;

const MIP = /* wgsl */`
@group(0) @binding(0) var src: texture_2d_array<f32>;
@group(0) @binding(1) var dst: texture_storage_2d_array<rgba8unorm, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(dst);
  if (g.x >= dim.x || g.y >= dim.y) { return; }
  let p = vec2i(g.xy) * 2; let l = i32(g.z);
  var c = textureLoad(src, p, l, 0) + textureLoad(src, p + vec2i(1, 0), l, 0) + textureLoad(src, p + vec2i(0, 1), l, 0) + textureLoad(src, p + vec2i(1, 1), l, 0);
  c *= 0.25;
  // preserve alpha coverage for cutout layers
  if (l == 5) { c.r = min(1.0, c.r * 1.25); }
  if (l == 8) { c.r = min(1.0, c.r * 1.15); }
  if (l == 4) { c.r = min(1.0, c.r * 1.06); }
  textureStore(dst, vec2i(g.xy), l, c);
}`;

let warmed = null;
/** Start baking ahead of init. */
export function warmTextures(ctx) { if (warmed) return; const out = {}; warmed = { out, p: bakeTextures(ctx, out) }; warmed.p.catch(() => {}); }
export function takeTextures(ctx, out = {}) {
  if (!warmed) return bakeTextures(ctx, out);
  const w = warmed; warmed = null; Object.assign(out, w.out);
  return w.p.then(() => Object.assign(out, w.out));
}
export async function bakeTextures(ctx, out = {}) {
  const gpu = ctx.gpu, U = GPUTextureUsage;
  const tex = gpu.createTexture({ label: 'creatures.detail', size: [SIZE, SIZE, LAYERS], format: 'rgba8unorm', mipLevelCount: MIPS, usage: U.TEXTURE_BINDING | U.STORAGE_BINDING });
  out.tex = tex; out.view = tex.createView({ dimension: '2d-array' });
  const [bake, mip] = await Promise.all([gpu.compute('creatures.bake', BAKE), gpu.compute('creatures.mip', MIP)]);
  const view = (m) => tex.createView({ dimension: '2d-array', baseMipLevel: m, mipLevelCount: 1 });
  if (bake && mip) {
    const enc = ctx.device.createCommandEncoder();
    let pass = enc.beginComputePass();
    pass.setPipeline(bake); pass.setBindGroup(0, gpu.bindGroup(bake, [view(0)]));
    pass.dispatchWorkgroups(SIZE / 8, SIZE / 8, LAYERS); pass.end();
    for (let m = 1; m < MIPS; m++) {
      const s = Math.max(1, SIZE >> m);
      pass = enc.beginComputePass();
      pass.setPipeline(mip); pass.setBindGroup(0, gpu.bindGroup(mip, [view(m - 1), view(m)]));
      pass.dispatchWorkgroups(Math.ceil(s / 8), Math.ceil(s / 8), LAYERS); pass.end();
    }
    ctx.device.queue.submit([enc.finish()]);
  }
  return out;
}
