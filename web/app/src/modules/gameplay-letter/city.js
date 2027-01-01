// The rainy city beyond the window, baked once into an HDR panorama and defocused.
import { NOISE } from './tex.js';

const GEN = NOISE + /* wgsl */`
fn hc(p: vec2f) -> f32 { let i = vec2i(floor(p * 4.0 + 0.5)) + vec2i(40000); return uf((u32(i.x) * 73856093u) ^ (u32(i.y) * 19349663u)); }
fn sky(d: vec3f) -> vec3f {
  let e = d.y;
  var c = mix(vec3f(0.075, 0.085, 0.105), vec3f(0.018, 0.024, 0.036), pow(max(saturate(e * 1.6), 1e-4), 0.6));
  c += vec3f(0.05, 0.04, 0.035) * exp(-max(e, 0.0) * 7.0);
  let q = d.xz / (max(e, 0.02) + 0.12);
  let cl = fb2(q * 1.3, 5);
  c *= 0.7 + 0.7 * cl;
  return c;
}
fn lightCol(r: f32) -> vec3f {
  if (r < 0.40) { return vec3f(1.0, 0.72, 0.42); }
  if (r < 0.62) { return vec3f(0.95, 0.88, 0.75); }
  if (r < 0.88) { return vec3f(0.62, 0.78, 1.0); }
  if (r < 0.95) { return vec3f(0.6, 0.9, 0.85); }
  return vec3f(1.0, 0.35, 0.25);
}
// One ring of buildings at distance D. Returns rgb, a = coverage.
fn ring(az: f32, el: f32, D: f32, seed: f32, hmin: f32, hmax: f32, cw: f32) -> vec4f {
  let x = az * D; let y = tan(el) * D;
  let ground = -45.0;
  let ci = floor(x / cw);
  var best = vec4f(0.0); var bz = 9.0;
  for (var k = -1; k <= 1; k++) {
    let id = ci + f32(k);
    let r = h22(vec2f(id, seed)); let r2 = h22(vec2f(id, seed + 17.0)); let r5 = h2(vec2f(id, seed + 41.0));
    let gap = D < 400.0 && r2.y < 0.45;
    if ((r2.y < 0.08 && D >= 400.0) || r5 > bz) { continue; }
    let w = select(cw * (0.6 + 0.7 * r.x), cw * 1.6, gap);
    let cx = (id + 0.5 + (r.y - 0.5) * 0.5) * cw;
    var hgt = mix(hmin, hmax, pow(clamp(r2.x, 1e-4, 1.0), 2.2));
    if (gap) { hgt = 22.0 + r2.x * 10.0; }
    var top = ground + hgt;
    let lx = x - cx;
    if (abs(lx) > w * 0.5) { continue; }
    if (r.y > 0.55 && abs(lx) > w * 0.32) { top -= hgt * 0.15; }
    if (r5 > 0.7 && abs(lx + w * 0.1) > w * 0.12 && y > top) { if (y < top + 4.0) {} }
    let roofBox = step(abs(lx - w * 0.15), w * 0.12) * step(y, top + 3.5) * step(0.4, r.x);
    let mast = step(abs(lx), max(0.5, D * 0.0012)) * step(0.72, r2.x) * step(y, top + hgt * 0.15);
    if (y > top) {
      if (mast > 0.5) { best = vec4f(0.01, 0.012, 0.016, 1.0); bz = r5; if (y > top + hgt * 0.15 - max(1.5, D * 0.003)) { best = vec4f(5.0, 0.5, 0.3, 1.0); } }
      else if (roofBox > 0.5) { best = vec4f(0.012, 0.014, 0.02, 1.0); bz = r5; }
      continue;
    }
    if (y < ground) { continue; }
    bz = r5;
    let split = w * (0.5 - 0.15 - 0.3 * fract(r2.y * 7.0));
    let side = step(split, lx) ;
    var c = vec3f(0.016, 0.019, 0.026) * (0.6 + 0.8 * r.x) * (1.0 - side * 0.45);
    c *= 0.8 + 0.5 * saturate((y - ground) / hgt);
    c += vec3f(0.035, 0.03, 0.028) * exp(-max(y - ground, 0.0) / 14.0);
    let style = floor(fract(r.x * 13.7) * 4.0);
    let fl = 3.4;
    var bay = 3.0; var wf = vec4f(0.2, 0.8, 0.3, 0.8);
    if (style == 1.0) { bay = 1.6; wf = vec4f(0.05, 0.95, 0.25, 0.9); }
    if (style == 2.0) { bay = 4.5; wf = vec4f(0.1, 0.9, 0.35, 0.75); }
    if (style == 3.0) { bay = 2.2; wf = vec4f(0.25, 0.75, 0.1, 0.95); }
    let g = vec2f((lx + w) / bay, (y - ground) / fl);
    let cell = floor(g); let f = fract(g);
    let win = step(wf.x, f.x) * step(f.x, wf.y) * step(wf.z, f.y) * step(f.y, wf.w);
    let occ = 0.06 + 0.30 * h2(vec2f(id, seed + 5.0));
    let floorOn = h2(vec2f(cell.y, id + seed));
    let gw = select(2.0, 6.0, style == 1.0);
    let grp = floor(cell.x / gw);
    let on = step(1.0 - occ * (0.3 + 1.5 * floorOn), hc(vec2f(grp, cell.y) + vec2f(id * 7.0 + seed * 131.0, seed)));
    let tone = h2(vec2f(id, seed + 9.0));
    let lc = lightCol(clamp(select(tone, h2(vec2f(grp, cell.y) + 3.0 + id), style != 1.0) * 0.92, 0.0, 0.92));
    let inten = (0.18 + 0.9 * pow(clamp(hc(vec2f(grp, cell.y) + vec2f(id * 11.0 + seed * 57.0, 900.0)), 1e-4, 1.0), 2.5)) * (0.75 + 0.5 * h2(cell + id));
    let inner = step(abs(lx), w * 0.5 - 1.0) * step(y, top - 2.5);
    c += lc * win * on * inten * (1.0 - side * 0.55) * inner;
    c += vec3f(0.01, 0.013, 0.02) * win * inner;
    // crown lighting on a few towers
    if (r5 < 0.12 && hgt > 80.0) { c += lightCol(tone * 0.9) * (1.0 - smoothstep(0.0, 2.5, top - y)) * 0.8; }
    if (r2.x > 0.5 && r.y < 0.2 && y > top - 9.0 && y < top - 3.0 && abs(lx) < w * 0.3) {
      let s = step(0.45, h2(floor(vec2f(lx * 0.7, y * 0.7)) + id));
      c = mix(vec3f(0.9, 0.5, 0.3), vec3f(0.4, 0.7, 0.9), step(0.1, r.y)) * (0.15 + s * 0.9);
    }
    best = vec4f(c, 1.0);
  }
  return best;
}

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let az = (i.uv.x - 0.5) * 3.4907; let el = (0.5 - i.uv.y) * 1.9199 + 0.0873;
  let d = vec3f(sin(az) * cos(el), sin(el), -cos(az) * cos(el));
  var c = sky(d);
  let haze = vec3f(0.075, 0.082, 0.10) * mix(1.0, 0.55, smoothstep(0.0, -0.25, el));
  // ground carpet of distant lights
  if (el < 0.0) {
    let t = 45.0 / max(-d.y, 1e-3); let p = d.xz * t;
    let q = mat2x2f(0.94, 0.34, -0.34, 0.94) * p + vec2f(37.0, 11.0);
    let g = abs(fract(q / 120.0) - 0.5) * 120.0;
    let across = min(g.x, g.y);
    let along = select(q.x, q.y, g.x < g.y);
    let road = 1.0 - smoothstep(6.0, 10.0, across);
    var s = vec3f(0.014, 0.015, 0.02);
    let la = (fract(along / 30.0) - 0.5) * 30.0; let lb = across - 7.0;
    s += vec3f(1.0, 0.66, 0.36) * exp(-la * la * 0.15 - lb * lb * 0.15) * 1.2;
    s += vec3f(0.6, 0.42, 0.28) * road * (0.03 + 0.04 * exp(-la * la * 0.01));
    let cid = vec2f(floor(along / 7.0), floor(across / 3.5) + floor(q.x / 120.0) * 13.0 + floor(q.y / 120.0) * 7.0);
    let cf = fract(vec2f(along / 7.0, across / 3.5)) - 0.5;
    let car = step(0.85, hc(cid)) * road * exp(-dot(cf, cf) * 12.0);
    s += select(vec3f(1.0, 0.2, 0.1), vec3f(1.0, 0.9, 0.75), across > 3.5) * car * 1.0;
    let sp = step(0.97, hc(floor(q / 5.0) + 5000.0)) * (1.0 - road);
    s += lightCol(h2(floor(q / 5.0) + 3.0) * 0.9) * sp * 0.8;
    let fk = 1.0 - exp(-t / 700.0);
    c = mix(s * 0.6, haze * 0.45, fk);
  }
  var D = 3200.0;
  for (var k = 0; k < 9; k++) {
    let fk = f32(k) / 8.0;
    // a downtown cluster off to one side, lower roofs elsewhere
    let core = 0.55 + 0.6 * exp(-pow(abs(az - 0.35) * 2.2, 2.0)) + 0.3 * exp(-pow(abs(az + 0.6) * 3.0, 2.0));
    let hmax = mix(300.0, 52.0, pow(max(fk, 1e-4), 0.7)) * mix(core, 1.0, fk);
    let b = ring(az + f32(k) * 0.37, el, D, f32(k) * 31.0 + 3.0, mix(50.0, 22.0, fk), hmax, mix(120.0, 34.0, fk));
    let fogk = 1.0 - exp(-D / 1300.0);
    if (b.a > 0.0) {
      let y = tan(el) * D;
      let low = exp(-max(y + 45.0, 0.0) / 60.0) * 0.25;
      c = mix(b.rgb, haze * (1.0 + low), saturate(fogk * 0.9 + low * fogk));
    }
    D *= 0.66;
  }
  c = select(vec3f(0.05), clamp(c, vec3f(0.0), vec3f(3.0)), (c >= vec3f(0.0)) & (c < vec3f(1e4)));
  return vec4f(c, 1.0);
}`;

const BOKEH = /* wgsl */`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(t));
  var acc = vec3f(0.0); var ws = 0.0;
  let R = 6.5;
  for (var k = 0; k < 96; k++) {
    let r = sqrt((f32(k) + 0.5) / 96.0); let a = f32(k) * 2.39996;
    let o = vec2f(cos(a), sin(a)) * r * R * px;
    var c = textureSampleLevel(t, s, i.uv + o, 1.0).rgb; c = select(vec3f(0.0), min(c, vec3f(8.0)), c >= vec3f(0.0));
    let w = 1.0 + r * r * 0.8;
    acc += c * w; ws += w;
  }
  var c = acc / ws;
  // keep it cool and tired
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c = mix(vec3f(l), c, 0.7) * vec3f(0.92, 1.0, 1.1);
  return vec4f(c, 1.0);
}`;

export async function bakeCity(kit) {
  const W = 2048, H = 1024;
  const L = kit.layout(['t', 's'], GPUShaderStage.FRAGMENT);
  const [gen, bok] = await Promise.all([kit.fs('city', GEN, 'auto'), kit.fs('cityBlur', BOKEH, kit.pl(L))]);
  const U = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
  const src = kit.device.createTexture({ size: [W, H], format: 'rgba16float', mipLevelCount: 3, usage: U });
  const dst = kit.tex('city', W, H, { format: 'rgba16float', mips: 10 });
  const enc = kit.device.createCommandEncoder();
  let p = enc.beginRenderPass({ colorAttachments: [{ view: src.createView({ mipLevelCount: 1 }), loadOp: 'clear', storeOp: 'store' }] });
  p.setPipeline(gen); p.draw(3); p.end();
  kit.genMips(src, enc);
  kit.draw(enc, 'cityBlur', dst.createView({ mipLevelCount: 1 }), bok, [kit.bg(L, [src.createView(), kit.sLin])]);
  kit.genMips(dst, enc);
  kit.device.queue.submit([enc.finish()]);
  await kit.device.queue.onSubmittedWorkDone();
  src.destroy();
  return dst.createView();
}
