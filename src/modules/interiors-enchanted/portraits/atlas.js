// Sprite atlas for painted layers: a resident low-resolution tier for every sprite and an LRU cache of sharp ones.
import { createBaker, compileTimes, HEAD_WIN, BODY_WIN } from '../paint/baker.js';
import { mipPipeline, genMips } from '../gpuutil.js';

const AW = 2048, AH = 2560;
const LO = [128, 160], HI = [512, 640];
const MIPS = 6;

export const CANVAS_TEX_WGSL = /* wgsl */`
fn hh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hh2(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn wr(i: vec2f, per: f32) -> vec2f { return i - per * floor(i / per); }
fn pn(x: vec2f, per: f32) -> f32 {
  let i = floor(x); let f = fract(x); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hh(wr(i, per)), hh(wr(i + vec2f(1, 0), per)), u.x), mix(hh(wr(i + vec2f(0, 1), per)), hh(wr(i + vec2f(1, 1), per)), u.x), u.y);
}
fn fb(uv: vec2f, per: f32) -> f32 { var s = 0.0; var a = 0.5; var p = per; for (var i = 0; i < 5; i++) { s += a * pn(uv * p, p); a *= 0.5; p *= 2.0; } return s / 0.97; }
fn vor(x: vec2f, per: f32) -> vec2f {
  let i = floor(x); let f = fract(x); var d1 = 9.0; var d2 = 9.0; var id = 0.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = vec2f(f32(k), f32(y)); let c = wr(i + g, per); let o = hh2(c) * 0.85 + 0.07; let r = g + o - f; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; id = hh(c + 7.1); } else if (d < d2) { d2 = d; }
  } }
  return vec2f(sqrt(d2) - sqrt(d1), id);
}
// layered brush dabs -> height
fn dabs(uv: vec2f, per: f32, sd: f32) -> f32 {
  let x = uv * per; let i = floor(x); var h = 0.0; var best = -1.0;
  for (var y = -1; y <= 1; y++) { for (var k = -1; k <= 1; k++) {
    let g = i + vec2f(f32(k), f32(y)); let c = wr(g, per) + sd; let r = hh2(c); let pr = hh(c + 3.3);
    if (pr < best) { continue; }
    let d = x - (g + r);
    let a = (pn(wr(g, per) / per * 6.0, 6.0) - 0.5) * 5.0 + 0.7 + (r.x - 0.5) * 0.8;
    let t = vec2f(cos(a), sin(a)); let u = dot(d, t) / 0.95; let v = dot(d, vec2f(-t.y, t.x)) / 0.42;
    let e = u * u * u * u + v * v;
    if (e < 1.0) { best = pr; h = 0.4 + 0.3 * (1.0 - e) + 0.25 * hh(vec2f(floor(v * 7.0), pr * 91.0)) + 0.2 * smoothstep(0.2, 1.0, u); }
  } }
  return h;
}
fn height(uv: vec2f) -> f32 {
  let weave = sin(uv.x * 6.2832 * 180.0) * sin(uv.y * 6.2832 * 180.0) * 0.06;
  return dabs(uv, 18.0, 1.0) * 0.5 + dabs(uv, 40.0, 7.0) * 0.5 + weave;
}
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let uv = i.uv; let e = 1.0 / 1024.0;
  let h = height(uv); let hx = height(uv + vec2f(e * 1.5, 0)); let hy = height(uv + vec2f(0, e * 1.5));
  let w = vec2f(fb(uv, 8.0), fb(uv + 0.37, 8.0)) - 0.5;
  let c1 = vor(uv * 26.0 + w * 0.7, 26.0); let c2 = vor(uv * 56.0 + w * 1.0, 56.0);
  let mask = smoothstep(0.35, 0.6, fb(uv + 0.71, 4.0));
  let crack = max((1.0 - smoothstep(0.0, 0.03, c1.x)) * (0.3 + 0.7 * mask), (1.0 - smoothstep(0.0, 0.045, c2.x)) * mask * 0.5);
  let g = clamp(vec2f(hx - h, hy - h) * 2.5, vec2f(-1), vec2f(1));
  return vec4f(g * 0.5 + 0.5, crack, fb(uv + 0.13, 3.0));
}`;

export async function createAtlas(gpu, { heads, bodies, headLits, bodyLits, backdrops, props, propLits, propWin, hiLayers = 4 }) {
  const T = {}; let t0 = performance.now(); const mark = (k) => { const t = performance.now(); T[k] = Math.round(t - t0); t0 = t; };
  const baker = await createBaker(gpu); mark('compile'); Object.assign(T, compileTimes);
  const N = heads.length, NP = props.length;
  // part index: head i, body N+i, prop 2N+k.  sprite id: same for figures, backdrop 2N+NP+i
  baker.setParts([...heads, ...bodies, ...props], [...headLits, ...bodyLits, ...propLits]);
  baker.setBackdrops(backdrops);
  const BG0 = 2 * N + NP, total = BG0 + backdrops.length;
  const loC = AW / LO[0], loPer = loC * (AH / LO[1]), hiC = AW / HI[0], hiPer = hiC * (AH / HI[1]);
  const loLayers = Math.ceil(total / loPer), layers = loLayers + hiLayers;
  const U = GPUTextureUsage;
  const tex = gpu.createTexture({ label: 'ench.portraits', size: [AW, AH, layers], format: 'rgba8unorm', mipLevelCount: MIPS, usage: U.RENDER_ATTACHMENT | U.TEXTURE_BINDING | U.COPY_DST | U.COPY_SRC });
  const mip = await mipPipeline(gpu, 'rgba8unorm');

  const loRect = (id) => { const l = Math.floor(id / loPer), k = id % loPer; return { tex, x: (k % loC) * LO[0], y: Math.floor(k / loC) * LO[1], layer: l, w: LO[0], h: LO[1] }; };
  const hiRect = (s) => { const l = loLayers + Math.floor(s / hiPer), k = s % hiPer; return { tex, x: (k % hiC) * HI[0], y: Math.floor(k / hiC) * HI[1], layer: l, w: HI[0], h: HI[1] }; };
  const winOf = (id) => (id < N ? HEAD_WIN : id < 2 * N ? BODY_WIN : propWin);

  // resident tier
  const batch = (first, n, win, o = {}) => {
    for (let i = 0; i < n; i += 64) baker.figures({ first: first + i, count: Math.min(64, n - i), cols: 8, rows: 8, cw: LO[0], ch: LO[1], win, dest: loRect, ...o });
  };
  const prof = typeof location !== 'undefined' && location.search.includes('enchprof');
  const sync = async (k) => { if (prof) { await gpu.device.queue.onSubmittedWorkDone(); mark(k); } };
  batch(0, N, HEAD_WIN, { strength: 0.6 }); await sync('heads');
  batch(N, N, BODY_WIN, { openBottom: true, strength: 0.7 }); await sync('bodies');
  if (NP) batch(2 * N, NP, propWin, { strength: 0.6 });
  for (let i = 0; i < backdrops.length; i += 64) baker.backdrops({ first: i, count: Math.min(64, backdrops.length - i), cols: 8, rows: 8, cw: LO[0], ch: LO[1], dest: (k) => loRect(BG0 + k) });
  await sync('bgs');
  genMips(gpu, mip, tex, 0, loLayers); await sync('mips');
  baker.release();

  // sharp tier
  const slots = Array.from({ length: hiPer * hiLayers }, (_, s) => ({ s, id: -1, used: 0 }));
  const map = new Map();
  const views = [];
  const viewOf = (l, m) => (views[l * MIPS + m] ||= tex.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 }));
  const bgs = [];
  const mipRegion = (enc, r) => {
    for (let m = 1; m < MIPS; m++) {
      const k = r.layer * MIPS + m;
      bgs[k] ||= gpu.bindGroup(mip, [viewOf(r.layer, m - 1), gpu.samplers.linear]);
      const p = enc.beginRenderPass({ colorAttachments: [{ view: viewOf(r.layer, m), loadOp: 'load', storeOp: 'store' }] });
      p.setPipeline(mip); p.setBindGroup(0, bgs[k]);
      p.setScissorRect(r.x >> m, r.y >> m, r.w >> m, r.h >> m); p.draw(3); p.end();
    }
  };
  let tick = 0;
  const api = {
    T, tex, view: tex.createView({ dimension: '2d-array' }), baker, N,
    head: (i) => i, body: (i) => N + i, prop: (k) => 2 * N + k, bg: (i) => BG0 + i,
    frame() { tick++; },
    /** Write rect (uv) and return layer. */
    rect(id, out, o) {
      const s = map.get(id);
      if (s) { const r = s.r; out[o] = r.x / AW; out[o + 1] = r.y / AH; out[o + 2] = r.w / AW; out[o + 3] = r.h / AH; return r.layer; }
      const l = (id / loPer) | 0, k = id - l * loPer, row = (k / loC) | 0;
      out[o] = ((k - row * loC) * LO[0]) / AW; out[o + 1] = (row * LO[1]) / AH; out[o + 2] = LO[0] / AW; out[o + 3] = LO[1] / AH;
      return l;
    },
    isHi: (id) => map.has(id),
    /** Request sharp versions. Returns the list of ids whose residency changed. */
    request(ids, budget) {
      const changed = [];
      for (const id of ids) { const s = map.get(id); if (s) s.used = tick; }
      const done = [];
      for (const id of ids) {
        if (budget <= 0) break;
        if (map.has(id)) continue;
        let best = null;
        for (const s of slots) { if (s.id < 0) { best = s; break; } if (s.used < tick && (!best || s.used < best.used)) best = s; }
        if (!best) break;
        if (best.id >= 0) { map.delete(best.id); changed.push(best.id); }
        best.id = id; best.used = tick; best.r ||= hiRect(best.s); map.set(id, best);
        const dest = () => best.r;
        if (id >= BG0) baker.backdrops({ first: id - BG0, count: 1, cols: 1, rows: 1, cw: HI[0], ch: HI[1], dest });
        else baker.figures({ first: id, count: 1, cols: 1, rows: 1, cw: HI[0], ch: HI[1], win: winOf(id), openBottom: id >= N && id < 2 * N, strength: id < N ? 0.75 : 0.9, brush: id < N ? 0.9 : 1.3, dest });
        done.push(best.r); changed.push(id); budget--;
      }
      if (done.length) { const enc = gpu.device.createCommandEncoder(); for (const r of done) mipRegion(enc, r); gpu.device.queue.submit([enc.finish()]); }
      return changed;
    },
    capacity: slots.length,
    loRect,
  };
  return api;
}

export async function createCanvasTex(gpu) {
  const S = 1024, mips = 11;
  const [p, mip] = await Promise.all([gpu.fullscreen('ench_canvas', CANVAS_TEX_WGSL, { format: 'rgba8unorm' }), mipPipeline(gpu, 'rgba8unorm')]);
  const tex = gpu.createTexture({ label: 'ench.canvas', size: [S, S], format: 'rgba8unorm', mipLevelCount: mips, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const enc = gpu.device.createCommandEncoder();
  const pass = enc.beginRenderPass({ colorAttachments: [{ view: tex.createView({ mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] });
  pass.setPipeline(p); pass.draw(3); pass.end();
  genMips(gpu, mip, tex, 0, 1, enc);
  gpu.device.queue.submit([enc.finish()]);
  return tex.createView();
}
