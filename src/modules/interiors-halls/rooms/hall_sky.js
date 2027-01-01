// Art direction for the sky seen through the enchanted ceiling.
// The ceiling shows the renderer's own sky through a wide fisheye: the sampled direction is bent so that the
// lower sky and the sun-side horizon rise into the vault, followed by gentle exposure, contrast and saturation
// grading. Colours, cloud cover, cloud positions and transitions therefore agree with the windows.
// Only pixels the engine marked as enchanted ceiling are touched. Toward night and heavy overcast the bend
// relaxes to nothing and the untouched traced sky shows through. Lightning relights the storm clouds in the frame.

// Without these the ceiling keeps the plain sky. Everything else used below is optional.
const NEED = ['fn skyClear(', 'fn skyClouds(', 'fn skyRadiance(', 'fn rxCloudPano(', 'const RX_MISC:'];

// Uniform layout, one float per name.
const SLOTS = [
  'w', 'f0', 'f1', 'tilt',
  'expo', 'con', 'sat', 'adapt',
  'c0', 'c1', 'ctilt', 'cadapt',
  'pull', 'cpull', 'blendR', 'knee',
  'sx', 'sz', 'disp', 'dim',
  'sharp', 'warm', 'split', 'cgain',
  'fx', 'fy', 'fz', 'flash',
  'fgain', 'fbase', 'fcon', 'fwidth',
  'ffloor', 'fcap', 'fogMix', 'rim',
  'famt',
];

function build(lib, full = true) {
  const has = (...t) => full && t.every((s) => lib.includes(s));
  const P = (n) => (has(`const RX_${n}:`) ? `rxP(RX_${n})` : 'vec4f(0.0)');
  const pano = has('fn rxDirToPano(', 'textureSampleLevel(rxTexB');
  const traced = has('textureSampleLevel(rxViewA');
  const fog = has('fn rxFroxel(', 'fn rxHasFroxel(', 'fn rxFogAnalytic(', 'fn rxSkyDist(', 'fn rxSkyHaze(', 'fn rxOver(', 'const RX_FOG4:', 'const RX_FOG3:', 'const RX_CAMROOM:');
  const stars = has('fn rxStarField(', 'fn rxMeteors(', 'fn rxMoon(', 'const RX_NIGHT:', 'const RX_MOON:');
  const acc = SLOTS.map((n, i) => `fn k_${n}() -> f32 { return U.v[${i >> 2}].${'xyzw'[i & 3]}; }`).join('\n');
  return /* wgsl */`
struct HS { v: array<vec4f, ${Math.ceil(SLOTS.length / 4)}> };
@group(1) @binding(0) var<uniform> U: HS;
@group(1) @binding(1) var normT: texture_2d<f32>;
@group(1) @binding(2) var colT: texture_2d<f32>;
${acc}
const HS_HP = 1.5707963;
const HS_E0 = 0.2618; // 15 deg: about where the sky clears the far wall
const HS_E1 = 1.1345; // 65 deg

// ---- direction remap ----
fn hsHerm(x: f32, x0: f32, x1: f32, y0: f32, y1: f32, m0: f32, m1: f32) -> f32 {
  let h = x1 - x0; let t = saturate1((x - x0) / h); let t2 = t * t; let t3 = t2 * t;
  return (2.0 * t3 - 3.0 * t2 + 1.0) * y0 + (t3 - 2.0 * t2 + t) * h * m0 + (-2.0 * t3 + 3.0 * t2) * y1 + (t3 - t2) * h * m1;
}
// Monotone elevation curve through two anchors. The zenith stays the zenith.
fn hsCurve(e: f32, f0: f32, f1: f32) -> f32 {
  let a = mix(HS_E0, f0, k_w()); let b = mix(HS_E1, f1, k_w());
  let s0 = a / HS_E0; let s1 = (b - a) / (HS_E1 - HS_E0); let s2 = (HS_HP - b) / (HS_HP - HS_E1);
  let m0 = 2.0 * s0 * s1 / (s0 + s1); let m1 = 2.0 * s1 * s2 / (s1 + s2);
  if (e < HS_E0) { return hsHerm(e, 0.0, HS_E0, 0.0, a, s0, m0); }
  if (e < HS_E1) { return hsHerm(e, HS_E0, HS_E1, a, b, m0, m1); }
  return hsHerm(e, HS_E1, HS_HP, b, HS_HP, m1, s2);
}
// Bend view direction d into the direction sampled from the real dome. The sun keeps its bearing.
fn hsMap(d: vec3f, f0: f32, f1: f32, tilt: f32, pull: f32) -> vec3f {
  let w = k_w();
  let s = vec2f(k_sx(), k_sz()); let t = vec2f(-s.y, s.x);
  let l = length(d.xz);
  let h = select(s, d.xz / max(l, 1e-6), l > 1e-5);
  var az = atan2(dot(h, t), dot(h, s));
  az -= pull * w * sin(az) * smoothstep(0.0, 0.4, l);
  let r = tan((HS_HP - hsCurve(asin(clamp(d.y, 0.0, 1.0)), f0, f1)) * 0.5);
  // conformal (Mobius) shift of the stereographic disk toward the sun; the horizon stays where it is
  let z = vec2f(cos(az), sin(az)) * r;
  let A = tilt * w;
  let n = z + vec2f(A, 0.0); let dn = vec2f(1.0 + A * z.x, A * z.y);
  let q = vec2f(n.x * dn.x + n.y * dn.y, n.y * dn.x - n.x * dn.y) / max(dot(dn, dn), 1e-6);
  let r2 = dot(q, q);
  let p = vec3f(2.0 * q.x, 1.0 - r2, 2.0 * q.y) / (1.0 + r2);
  let o = s * p.x + t * p.z;
  let m = normalize(vec3f(o.x, max(p.y, 0.004), o.y));
  return normalize(mix(d, m, smoothstep(-0.05, 0.05, d.y)));
}

// ---- clouds, premultiplied rgb + opacity ----
fn hsTraced(d: vec3f, frag: vec2f) -> vec4f {
  ${traced ? `if (textureDimensions(rxViewA).x > 1u) { let c = textureSampleLevel(rxViewA, linearClamp, frag * view.viewport.zw, 0.0); return vec4f(c.rgb, 1.0 - c.a); }` : ''}
  return skyClouds(d, view.camPos.xyz, 4);
}
${pano ? `
fn hsTap(uv: vec2f) -> vec4f {
  let c = textureSampleLevel(rxTexB, linearRepeat, vec2f(uv.x, clamp(uv.y, 0.002, 0.998)), 0.0);
  return vec4f(c.rgb, 1.0 - c.a);
}
// Cubic B-spline in four bilinear taps, which hides the texel grid of the panorama.
fn hsSmooth(uv: vec2f, dim: vec2f) -> vec4f {
  let sp = uv * dim - 0.5; let i = floor(sp); let f = sp - i;
  let f2 = f * f; let f3 = f2 * f;
  let w0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; let w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
  let w2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; let w3 = f3 / 6.0;
  let g0 = w0 + w1; let g1 = w2 + w3;
  let a = (i - 0.5 + w1 / g0) / dim; let b = (i + 1.5 + w3 / g1) / dim;
  return g0.y * (g0.x * hsTap(a) + g1.x * hsTap(vec2f(b.x, a.y))) + g1.y * (g0.x * hsTap(vec2f(a.x, b.y)) + g1.x * hsTap(b));
}
fn hsRing(uv: vec2f, o: vec2f) -> vec4f {
  var a = vec4f(0.0);
  for (var j = 0; j < 6; j++) { let an = f32(j) * 1.0472 + 0.3; a += hsTap(uv + vec2f(cos(an), sin(an)) * o); }
  return a / 6.0;
}
// The 768x384 panorama, filtered and given back some local contrast from its own neighbourhood.
fn hsClouds(m: vec3f) -> vec4f {
  let dim = vec2f(textureDimensions(rxTexB));
  if (dim.x <= 1.0) { return vec4f(0.0); }
  let uv = rxDirToPano(m);
  let el = max(asin(clamp(m.y, 0.0, 1.0)), 0.03);
  let tv = 3.14159 / (dim.y * 0.5) * sqrt(el / HS_HP);
  let tu = 6.28318 / dim.x * cos(el);
  let iso = min(vec2f(1.0 / tu, 1.0 / tv), vec2f(400.0)) / dim; // uv per radian
  // wider across than up, which calms the vertical streaks of the coarse trace
  let near = hsRing(uv, iso * vec2f(0.011, 0.006));
  let wide = hsRing(uv, iso * 0.05);
  if (near.a + wide.a + hsTap(uv).a < 0.002) { return vec4f(0.0); }
  let cl = hsSmooth(uv, dim) * 0.6 + near * 0.4;
  if (cl.a < 0.003) { return cl; }
  let u = cl.rgb / cl.a;
  let conf = saturate1(wide.a * 3.0);
  let lu = max(luminance(u), 1e-5); let lw = max(luminance(wide.rgb / max(wide.a, 0.02)), 1e-5);
  var g = mix(1.0, clamp(pow(lu / lw, k_sharp()), 0.65, 1.5), conf);
  // hold back the hot, ragged rim the coarse trace leaves on thin edges
  let cap = lw * k_rim();
  if (lu * g > cap) { g *= mix(1.0, (cap + (lu * g - cap) * 0.35) / (lu * g), conf); }
  let a = mix(cl.a, smoothstep(0.15, 0.85, cl.a), 0.5);
  return vec4f(u * g * a, a);
}` : `fn hsClouds(m: vec3f) -> vec4f { return skyClouds(m, view.camPos.xyz, 4); }`}

// ---- atmosphere ----
fn hsCirrus(d: vec3f) -> vec4f { return ${has('fn rxCirrus(') ? 'rxCirrus(d)' : 'vec4f(0.0)'}; }
fn hsRainbow(d: vec3f) -> vec3f { return ${has('fn rxRainbow(') ? 'rxRainbow(d) * smoothstep(-0.02, 0.1, d.y)' : 'vec3f(0.0)'}; }
// Stars and moon keep their true places through dusk.
fn hsNight(c0: vec3f, d: vec3f) -> vec3f {
  ${stars ? `var c = c0;
  let N = rxP(RX_NIGHT);
  if (N.x > 0.001 && d.y > -0.02) {
    let px = 2.0 * view.camFwd.w * view.viewport.w; let M = rxP(RX_MOON);
    c += (rxStarField(d, px, true) + rxMeteors(d, px)) * smoothstep(-0.02, 0.3, d.y) * step(dot(d, M.xyz), cos(M.w));
  }
  return rxMoon(d, c);` : 'return c0;'}
}
// Near fog belongs to the pixel, far fog and haze to the sampled direction.
fn hsFog(c: vec3f, d: vec3f, m: vec3f, frag: vec2f) -> vec3f {
  ${fog ? `if (rxP(RX_FOG4).w < 0.5 || rxP(RX_CAMROOM).w > 0.5) { return c; }
  let ro = view.camPos.xyz;
  var f = vec4f(0, 0, 0, 1); var t0 = 0.0;
  if (rxHasFroxel()) {
    let far = rxP(RX_FOG3).x;
    f = rxFroxel(frag * view.viewport.zw, far);
    t0 = far / max(dot(d, view.camFwd.xyz), 0.05);
  }
  f = rxOver(f, rxFogAnalytic(ro, m, t0, max(rxSkyDist(m), t0)));
  f = rxOver(f, rxSkyHaze(ro, m));
  return c * f.a + f.rgb;` : has('fn rxSkyFogView(') ? 'return rxSkyFogView(c, d, frag);' : 'return c;'}
}

fn hsHue(c: vec3f) -> vec3f { return c / max(luminance(c), 1e-5); }

fn hsTone(c0: vec3f, gain: f32, refL: f32) -> vec3f {
  let w = k_w();
  var c = max(c0, vec3f(0.0)) * gain;
  let l = max(luminance(c), 1e-6);
  var lc = refL * pow(l / refL, mix(1.0, k_con(), w));
  // soft shoulder in display units, so lifted highlights keep their colour
  let ex = k_disp(); let kn = k_knee(); let v = lc * ex;
  if (v > kn) { let o = (v - kn) / kn; lc = mix(lc, kn * (1.0 + o / (1.0 + o * 0.7)) / ex, w); }
  c *= lc / l;
  c = max(mix(vec3f(lc), c, mix(1.0, k_sat(), w)), vec3f(0.0));
  // the interior grade drops the outdoor golden split tone; give a little of it back
  let tone = mix(vec3f(0.92, 0.98, 1.12), vec3f(1.12, 1.0, 0.84), smoothstep(0.7, 2.2, lc / refL));
  return c * mix(vec3f(1.0), tone, k_split() * w);
}

fn hsSkyL(q: vec3f) -> f32 { let s = skyClouds(q, view.camPos.xyz, 4); return luminance(s.rgb + skyClear(q) * (1.0 - s.a)); }
fn hsFrameL(q: vec3f, frag: vec2f) -> f32 { let s = hsTraced(q, frag); return luminance(s.rgb + skyClear(q) * (1.0 - s.a)); }

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = vec2i(i.pos.xy);
  if (textureLoad(normT, px, 0).w > -0.5) { discard; }
  let d = viewRay(i.uv);
  let real = textureLoad(colT, px, 0).rgb;
  let comp = rxP(RX_MISC).y;
  var col = real;
  let w = k_w();
  if (w > 0.001) {
    let m = hsMap(d, k_f0(), k_f1(), k_tilt(), k_pull());
    let mc = hsMap(d, k_c0(), k_c1(), k_ctilt(), k_cpull());
    let l0 = max(luminance(skyClear(normalize(vec3f(d.x, max(d.y, 0.12), d.z)))), 1e-5);
    let lz = max(luminance(skyClear(vec3f(0, 1, 0))), 1e-5);
    // carry the hue of the lifted sky but only part of its extra brightness
    var clear = skyClear(mc);
    clear *= mix(1.0, clamp(pow(l0 / max(luminance(clear), 1e-5), k_cadapt()), 0.15, 2.5), w);
    var c = hsNight(clear, d);
    let ci = hsCirrus(m);
    c = c * (1.0 - ci.a) + ci.rgb;
    // where the bend is slight, use the full-resolution traced clouds
    let kT = 1.0 - smoothstep(k_blendR() * 0.2, k_blendR(), length(m - d));
    var cl = vec4f(0.0);
    if (kT < 1.0) { cl = hsClouds(m); }
    if (kT > 0.0) { cl = mix(cl, hsTraced(d, i.pos.xy), kT); }
    var crgb = cl.rgb * mix(1.0, k_cgain(), w);
    let cs = ${P('CLOUD_SUN')}.rgb; let lcs = luminance(cs);
    if (k_warm() > 0.0 && cl.a > 0.01 && lcs > 1e-4) {
      // sunlit cloud leans toward the colour of the light reaching it
      let lit = saturate1((luminance(cl.rgb / cl.a) - luminance(${P('CLOUD_AMB')}.rgb) * 0.8) / (lcs * 0.12));
      crgb = mix(crgb, luminance(crgb) * hsHue(cs), k_warm() * w * lit);
    }
    c = c * (1.0 - cl.a) + crgb;
    c += hsRainbow(m);
    c = hsFog(c, d, normalize(mix(d, m, k_fogMix())), i.pos.xy);
    let lm = max(luminance(skyClear(m)), 1e-5);
    let gain = mix(1.0, clamp(pow(l0 / lm, k_adapt()), 0.3, 2.0) * k_expo(), w);
    c = hsTone(c, gain, lz * 1.5 * mix(1.0, k_expo(), w));
    col = mix(real, c * comp, smoothstep(0.0, 0.1, w));
  }
  let fl = k_flash();
  if (fl > 0.001) {
    // Lightning: a directional glow shaped by the storm clouds already in the frame.
    // lightly blurred, so march noise in the traced buffer is not amplified
    let dimS = vec2f(textureDimensions(normT));
    var src = hsFrameL(d, i.pos.xy); var sn = 1.0;
    for (var j = 0; j < 4; j++) {
      let o = vec2f(select(-1.0, 1.0, (j & 1) == 1), select(-1.0, 1.0, j > 1)) * dimS.y * 0.004;
      let q = clamp(i.pos.xy + o, vec2f(0.5), dimS - 0.5);
      if (textureLoad(normT, vec2i(q), 0).w < -0.5) { src += hsFrameL(viewRay(q * view.viewport.zw), q); sn += 1.0; }
    }
    src /= sn;
    // broad mean of the same deck from the panorama, rescaled to agree with the traced buffer
    let tx = normalize(cross(vec3f(0, 1, 0), d) + vec3f(1e-5, 0, 0)); let ty = cross(d, tx);
    var mean = 0.0;
    for (var j = 0; j < 8; j++) {
      let an = f32(j) * 2.39996;
      // mostly sideways, so the gradient toward the horizon does not count as structure
      let q = normalize(d + (tx * cos(an) * 1.3 + ty * sin(an) * 0.45) * (0.1 + 0.06 * f32(j)));
      mean += hsSkyL(normalize(vec3f(q.x, max(q.y, 0.05), q.z)));
    }
    mean /= 8.0;
    var sa = src * 0.25; var sb = hsSkyL(d) * 0.25;
    for (var j = 0; j < 6; j++) {
      let an = f32(j) * 2.39996; let rr = (0.06 + 0.04 * f32(j)) * dimS.y;
      let q = clamp(i.pos.xy + vec2f(cos(an), sin(an)) * rr, vec2f(0.5), dimS - 0.5);
      if (textureLoad(normT, vec2i(q), 0).w < -0.5) { let qd = viewRay(q * view.viewport.zw); sa += hsFrameL(qd, q); sb += hsSkyL(qd); }
    }
    mean *= clamp(sa / max(sb, 1e-6), 0.1, 10.0);
    let rel = clamp(src / max(mean, 1e-5), 0.5, 2.0);
    let shape = clamp(exp(log(rel) * k_fcon()), 0.3, 3.0);
    let fd = vec3f(k_fx(), k_fy(), k_fz());
    // falloff is wider across the sky than up and down it
    let dh = normalize(d.xz + vec2f(1e-5, 0.0)); let fh = normalize(fd.xz + vec2f(1e-5, 0.0));
    let da = acos(clamp(dot(dh, fh), -1.0, 1.0)) * sqrt(saturate1(1.0 - d.y * d.y) + 0.15);
    let de = (asin(clamp(d.y, -1.0, 1.0)) - asin(clamp(fd.y, -1.0, 1.0))) * 0.8;
    let ang = length(vec2f(da, de)) / k_fwidth();
    let k = exp(-ang * ang) + 0.45 * exp(-ang * 0.7);
    // level of the deck away from the strike
    let amb = (luminance(skyRadiance(normalize(vec3f(-fh.x, 0.8, -fh.y)))) + luminance(skyRadiance(normalize(vec3f(-fh.y, 0.8, fh.x)))) + luminance(skyRadiance(normalize(vec3f(fh.y, 0.8, -fh.x))))) / 3.0 * comp;
    let lev = max(amb, k_ffloor());
    var I = lev * (k_fbase() + k_fgain() * k) * mix(0.55, 1.0, saturate1(fl));
    let cap = max(k_fcap(), lev * 2.5);
    I = cap * (1.0 - exp(-I / cap)) * shape;
    let tint = mix(hsHue(max(col, vec3f(1e-5))), hsHue(vec3f(0.58, 0.7, 1.0)), 0.75);
    col = mix(col, tint * I, saturate1(fl * 1.6) * k_famt());
  }
  col *= k_dim();
  if (any(col != col)) { col = real; }
  return vec4f(min(col, vec3f(60000.0)), 1.0);
}`;
}

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const RAD = Math.PI / 180;

/** How strongly the fisheye applies: full in fair daylight, none at night or under heavy cloud. */
export function skyWeight(world) {
  const X = world.env.rx, w = world.weather;
  if (!X) return 0;
  const C = X.cloud || {};
  const heavy = Math.max(ss(0.2, 0.8, X.oc ?? w.overcast ?? 0), ss(0.58, 0.88, C.cover || 0), ss(0.3, 0.9, w.fog || 0), ss(0.2, 0.8, C.sea || 0));
  return ss(-0.2, -0.05, world.sunDir[1]) * (1 - heavy);
}

// f0, f1: elevation in degrees of the real sky shown at 15 and 65 degrees in the vault. c0, c1: the same for
// the clear sky behind the clouds. tilt and pull draw the sun side inward. expo is relative to the outdoor look.
export const SKY_TUNE = {
  day: { f0: 4, f1: 49, tilt: 0, pull: 0, c0: 8, c1: 54, ctilt: 0, cpull: 0, expo: 1.15, con: 1.12, sat: 1.25, adapt: 0.3, cadapt: 0.5, warm: 0, split: 0, cgain: 1.05 },
  gold: { f0: 4, f1: 46, tilt: 0.08, pull: 0.1, c0: 3, c1: 35, ctilt: 0.28, cpull: 0.32, expo: 0.8, con: 1.18, sat: 1.35, adapt: 0.3, cadapt: 0.7, warm: 0.75, split: 1, cgain: 1 },
  blendR: 0.07, knee: 0.85, sharp: 0.6, rim: 1.9, fogMix: 0.7,
  fgain: 3.0, fbase: 1.25, fcon: 3.5, fwidth: 0.75, ffloor: 0.18, fcap: 1.6,
  on: 1,
};

/** Start compiling early; the result is handed to createHallSky. */
export function compileHallSky(W) {
  const ctx = W.ctx, r = ctx.renderer, gpu = ctx.gpu;
  if (!r?.addPass || !gpu?.fullscreen || !W.rx) return Promise.resolve(null);
  const lib = r.libraryWGSL({ lighting: true });
  if (!NEED.every((t) => lib.includes(t))) return Promise.resolve(null);
  const bgl = gpu.device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float' } },
  ] });
  const opts = { format: ctx.formats?.hdr || 'rgba16float', layout: r.createPipelineLayout(bgl) };
  const make = (full) => Promise.resolve().then(() => gpu.fullscreen('halls.sky', lib + '\n' + build(lib, full), opts)).catch(() => null);
  // if an optional renderer helper has changed shape, fall back to the core sky functions
  return make(true).then((pipe) => pipe || make(false)).then((pipe) => (pipe ? { pipe, bgl } : null));
}

export async function createHallSky(room, W, light, compiled) {
  const ctx = W.ctx, r = ctx.renderer, gpu = ctx.gpu;
  const sh = await (compiled || compileHallSky(W));
  if (!sh) return null;
  const { pipe, bgl } = sh;
  const data = new Float32Array(Math.ceil(SLOTS.length / 4) * 4);
  const buf = gpu.createBuffer({ label: 'halls.sky', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let bg = null, nv = null, cv = null, on = false;
  const K = (light.skyK = structuredClone(SKY_TUNE));
  const o = {};
  const update = () => {
    const world = ctx.world, E = world.env, X = E.rx;
    if (!X) { on = false; return; }
    const sy = world.sunDir[1], C = X.cloud || {};
    const g = ss(-0.22, -0.05, sy) * (1 - ss(0.14, 0.42, sy));
    const weight = skyWeight(world) * K.on;
    const fl = world.lightning.flash || 0;
    const dim = lerp(0.3, 1, light.sky);
    light.skyArt = weight;
    on = weight > 0.001 || fl > 0.001 || dim < 0.999;
    if (!on) return;
    const ex = Math.max(0.3, E.exposure || 1);
    // Interiors are exposed brighter than the outdoors. Undo that, so the lifted sky reads as it does outside.
    const inside = world.interior || 0, day = X.day ?? 1;
    const comp = lerp(1, lerp(1.25, 0.6, day), inside);
    const boost = Math.max(1, Math.pow(2, inside * (lerp(-0.5, 1.7, day) + 0.2 * (X.golden || 0) * (1 - (X.oc || 0)) * ss(0, 0.1, sy))) * comp);
    for (const k in K) if (typeof K[k] === 'number') o[k] = K[k];
    for (const k in K.day) o[k] = lerp(K.day[k], K.gold[k], g);
    const am = 1 - ss(11.5, 13.5, world.hour); o.warm *= 1 - 0.3 * am; o.split *= 1 - 0.4 * am;
    // once the sun is down the afterglow on the clouds is held in check
    const late = ss(0.06, -0.08, sy);
    o.cgain *= 1 - 0.25 * late; o.ctilt *= 1 - 0.4 * late; o.sat *= 1 - 0.1 * late;
    o.expo /= boost;
    for (const k of ['f0', 'f1', 'c0', 'c1']) o[k] *= RAD;
    const hl = Math.hypot(world.sunDir[0], world.sunDir[2]) || 1;
    o.w = weight; o.sx = world.sunDir[0] / hl; o.sz = world.sunDir[2] / hl; o.disp = ex * comp; o.dim = dim; o.flash = fl;
    if (fl > 0.001) {
      const L = world.lightning.dir || [0, 1, 0];
      const lh = Math.hypot(L[0], L[2]) || 1, ly = Math.min(0.6, Math.max(0.4, L[1])), lk = Math.sqrt(1 - ly * ly);
      o.fx = (L[0] / lh) * lk; o.fy = ly; o.fz = (L[2] / lh) * lk;
      // floor and ceiling of the glow follow the exposure actually on screen
      const me = ctx.services.get('atmosphere')?.getExposure?.()?.exposure;
      const seen = me > 0 && isFinite(me) ? Math.min(ex * 4, Math.max(ex * 0.5, me)) : ex;
      o.ffloor = K.ffloor / seen; o.fcap = K.fcap / seen;
      o.fgain = K.fgain * lerp(1, 0.6, day); o.fbase = K.fbase * lerp(1, 1.2, day);
      o.famt = 0.92 * lerp(0.4, 1, ss(0.3, 0.8, C.cover ?? 1));
    }
    for (let i = 0; i < SLOTS.length; i++) data[i] = o[SLOTS[i]] || 0;
    gpu.write(buf, data);
  };
  // evaluated inside the pass, so the flash lands in the same frame as world.lightning.flash
  r.addPass({ name: 'halls.sky', stage: 'afterSky', order: -80, execute(c) {
    if (!room.tierVis[0] || r.debugMode || room.dist > 60 || !c.copyColor) { light.skyArt = 0; return; }
    update();
    if (!on) return;
    const copy = c.copyColor();
    if (nv !== c.normalView || cv !== copy) { nv = c.normalView; cv = copy; bg = gpu.bindGroup(bgl, [buf, nv, cv]); }
    const p = c.beginPass('halls.sky', { depth: null });
    p.setPipeline(pipe); p.setBindGroup(0, c.globalBG); p.setBindGroup(1, bg); p.draw(3); p.end();
  } });
  return { update };
}
