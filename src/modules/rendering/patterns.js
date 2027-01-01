// Upgraded stone, roof and wood patterns. Parameters and helper signatures match the engine defaults.
import { PATTERNS_WGSL } from '../../engine/shaders/materials.js';

const UPGRADED = /* wgsl */`
// Masonry cell lookup: returns (f.xy in 0..1, size.xy in metres) and the cell id through cell.
fn rxMasonryCell(uv: vec2f, bw: f32, bh: f32, irregular: f32, cell: ptr<function, vec2f>) -> vec4f {
  var p = uv / vec2f(bw, bh);
  p.y += (vnoise2(vec2f(p.y * 0.7, 3.1)) - 0.5) * irregular * 0.6;
  let row = floor(p.y);
  let rr = hash11(row * 1.37 + 0.5);
  let wscale = 1.0 + (rr - 0.5) * irregular * 0.8;
  p.x = p.x / wscale + rr * 7.0 + row * 0.5;
  p.x += (vnoise2(vec2f(p.x * 0.8, row * 3.3)) - 0.5) * irregular * 0.7;
  *cell = floor(p);
  return vec4f(fract(p), bw * wscale, bh);
}

fn patStone(si: SurfaceInput, s: ptr<function, Surface>, irregular: f32) {
  let m = si.mat;
  let sc = m.color2.a;
  let bw = max(m.params.x, 0.05) * sc; let bh = max(m.params.y, 0.05) * sc;
  let uv = patUV(si);
  let fade = detailFade(si, bh * 0.5);
  let fine = detailFade(si, 0.06);
  let macroN = tnoise(uv * 0.013 + si.worldPos.y * 0.004).r;
  let macro2 = tnoise(uv * 0.051).g;
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((macroN - 0.3) * 1.6 + (macro2 - 0.5) * 0.8));
  var rough = m.pbr.x;
  var h = 0.6; var cav = 0.0;
  let indoor = (m.ids.y & MAT_INTERIOR) != 0u;
  if (fade > 0.001) {
    var cell: vec2f;
    let wob = (tnoise(uv * 0.8).rg - 0.5) * min(0.004 + irregular * 0.035, bh * 0.1);
    let c = rxMasonryCell(uv + wob, bw, bh, irregular, &cell);
    let f = c.xy; let size = c.zw;
    let r = hash12(cell + 0.37); let r2 = hash22(cell + 5.3);
    let q = (f - 0.5) * size;                       // metres from block centre
    let bev = min(0.035 + irregular * 0.03, min(size.x, size.y) * 0.2) * (0.8 + 0.4 * r2.x);
    let rad = bev * (0.4 + irregular * 0.8);
    let dd = abs(q) - (size * 0.5 - rad);
    let ed = max(-(length(max(dd, vec2f(0.0))) + min(max(dd.x, dd.y), 0.0) - rad), 0.0);
    let aa = max(si.footprint, 0.002);
    let mw = min(1.0, min(size.x, size.y) / 0.2);
    let mortar = 1.0 - smoothstep(0.007 * mw - aa * 0.5, 0.02 * mw + aa, ed);
    let bevel = smoothstep(0.0, bev, ed);
    let guv = uv * 0.37 + r * 3.0;
    let grain = tnoise(guv);
    let grain2 = tnoise(uv * 1.9 + r).a;
    let pits = smoothstep(0.62, 0.8, tnoise(uv * 1.1 + r2 * 7.0).g) * fine;
    var bc = col * (1.0 + (r - 0.5) * m.params.z) * (0.82 + 0.36 * grain.r);
    // per-block hue drift
    bc *= mix(vec3f(1.05, 1.0, 0.93), vec3f(0.95, 1.0, 1.06), r2.y);
    bc *= mix(1.0, 0.85 + 0.3 * grain2, fine) * (1.0 - pits * 0.18);
    let rep = step(0.965, fract(r * 13.7));
    bc = mix(bc, col * vec3f(1.25, 1.2, 1.12), rep * 0.7);
    let chip = smoothstep(0.55, 0.8, grain.g + (1.0 - bevel) * 0.45);
    bc *= 1.0 + chip * 0.14 * (1.0 - mortar);
    // hairline crack across a few blocks
    var crack = 0.0;
    if (r2.x > 0.94 && fine > 0.0 && bh > 0.2) {
      let dir = normalize(vec2f((r2.x - 0.95) * 20.0, r2.y - 0.5) + vec2f(0.05, 0.1));
      let cd = abs(dot(q, dir) + (grain.r - 0.5) * 0.12);
      crack = (1.0 - smoothstep(0.0, 0.006 + aa, cd)) * fine;
      bc *= 1.0 - crack * 0.35;
    }
    bc *= mix(0.86, 1.0, smoothstep(0.0, bev * 1.5, ed));
    bc = mix(bc, col * 0.58 * (0.9 + 0.2 * grain2), mortar * 0.85);
    col = mix(col * 0.96, bc, fade);
    h = mix(0.6, bevel * (0.65 + 0.35 * grain.r) - chip * 0.15 - pits * 0.1, fade);
    cav = (mortar + (1.0 - bevel) * 0.3 + crack * 0.5) * fade;
    rough = mix(rough, rough + (grain.g - 0.5) * 0.2 + (r2.y - 0.5) * 0.12 + mortar * 0.1 - chip * 0.08, fade);
    // analytic bevel normal + grain
    let e2 = max(dd + bev * 0.5, vec2f(0.0));
    var out2 = select(select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), dd.x > dd.y), normalize(e2 + 1e-5), e2.x > 0.0 && e2.y > 0.0) * sign(q);
    let eps = max(0.004, si.footprint * 0.37);
    let gx = tnoise(guv + vec2f(eps, 0)).r - grain.r; let gy = tnoise(guv + vec2f(0, eps)).r - grain.r;
    let slope = (1.0 - bevel) * smoothstep(0.0, 0.012 * mw + aa, ed) * 0.55;
    let g = -out2 * slope + vec2f(gx, gy) * (0.011 / eps) * bevel + (r2 - 0.5) * 0.05;
    (*s).normal = perturbNormal(si, clamp(g, vec2f(-1.5), vec2f(1.5)) * m.pbr.z * fade);
  }
  let vert = 1.0 - abs(si.normal.y);
  let streak = tnoise(vec2f(uv.x * 0.35, uv.y * 0.012)).g * 0.7 + tnoise(vec2f(uv.x * 1.3, uv.y * 0.05)).r * 0.3;
  let st = smoothstep(0.5, 0.75, streak) * vert * m.params.w;
  col *= 1.0 - st * 0.36;
  if (!indoor && m.params.w > 0.0) {
    // lichen speckle
    let li = smoothstep(0.66, 0.74, tnoise(uv * 0.23 + 0.7).r * 0.6 + macro2 * 0.45) * m.params.w;
    col = mix(col, col * vec3f(1.1, 1.08, 0.92), li * 0.5);
  }
  (*s).albedo = col * si.color.rgb;
  (*s).roughness = clamp(rough, 0.05, 1.0);
  (*s).height = h; (*s).cavity = cav;
  (*s).ao *= 1.0 - cav * 0.25;
}

fn patRoof(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let sc = m.color2.a;
  let tw = max(m.params.x, 0.05) * sc; let th = max(m.params.y, 0.05) * sc;
  let uv = patUV(si);
  let fade = detailFade(si, th * 0.6);
  let macroN = tnoise(uv * 0.03).r;
  let macro2 = tnoise(vec2f(uv.x * 0.2, uv.y * 0.03)).g;
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((macroN - 0.35) * 2.0 + (macro2 - 0.5)));
  var rough = m.pbr.x;
  // distant courses stay faintly readable
  let far = detailFade(si, th * 3.0) * (1.0 - fade);
  col *= 1.0 + (hash11(floor(uv.y / (th * 3.0))) - 0.5) * 0.12 * far;
  if (fade > 0.001) {
    var p = uv / vec2f(tw, th);
    let row = floor(p.y);
    let rw = 0.85 + 0.3 * hash11(row + 7.0);
    p.x = p.x / rw + row * 0.5 + hash11(row) * 0.3;
    let cell = floor(p); let f = fract(p);
    let r = hash12(cell); let r2 = hash22(cell + 3.1);
    let fy = saturate1(f.y * 1.08 - r2.x * 0.08);
    let ex = min(f.x, 1.0 - f.x);
    let gap = 1.0 - smoothstep(0.0, 0.05 + min(si.footprint / tw, 0.1), ex);
    let corner = max((1.0 - smoothstep(0.0, 0.12, ex + fy * 0.8)) * step(0.6, r2.y), 1.0 - step(r2.x * 0.074, f.y));
    let lip = smoothstep(1.0, 0.7, fy);
    let gn = tnoise(uv * vec2f(0.9, 0.5) + r * 5.0);
    var tc = col * (1.0 + (r - 0.5) * m.params.z) * (0.85 + 0.3 * gn.r);
    tc *= mix(vec3f(1.06, 1.0, 0.95), vec3f(0.95, 1.0, 1.07), r2.y);
    tc *= 1.0 + (1.0 - smoothstep(0.0, 0.1, fy)) * 0.15; // worn lower edge
    tc *= mix(0.5, 1.0, lip) * (1.0 - gap * 0.55) * (1.0 - corner * 0.5);
    col = mix(col * 0.92, tc, fade);
    let tilt = (r2 - 0.5) * 0.3;
    let g = vec2f(tilt.x + (f.x - 0.5) * 0.2 + sign(f.x - 0.5) * gap * 0.5, -0.35 + tilt.y + (1.0 - lip) * 0.6 + (gn.g - 0.5) * 0.2);
    (*s).normal = perturbNormal(si, g * m.pbr.z * fade);
    (*s).height = mix(0.5, (1.0 - fy) * (1.0 - gap), fade);
    (*s).cavity = (gap * 0.6 + (1.0 - lip) * 0.6) * fade;
    (*s).ao *= 1.0 - (1.0 - lip) * 0.3 * fade;
    rough += ((r - 0.5) * 0.25 + (gn.g - 0.5) * 0.15) * fade;
  }
  (*s).albedo = col * si.color.rgb;
  (*s).roughness = clamp(rough, 0.05, 1.0);
}

fn patWood(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let sc = m.color2.a;
  var uv = patUV(si) / sc;
  let pw = m.params.x; // plank width (0 = solid)
  var r = 0.5; var seam = 0.0; var edge = vec2f(0.0);
  var across = uv.x * 0.5;
  let fade = detailFade(si, 0.05 * sc);
  let wear = tnoise(uv * 0.07).g;
  if (pw > 0.0) {
    let px = uv.x / pw; let id = floor(px); let f = fract(px);
    let len = 1.8 + hash11(id + 3.0) * 1.4;
    let py = uv.y / len + hash11(id) * 5.0;
    let seg = floor(py); let fy = fract(py);
    r = hash12(vec2f(id, seg));
    let sf = detailFade(si, pw * 0.3);
    let ex = min(f, 1.0 - f); let ey = min(fy, 1.0 - fy) * len / pw;
    seam = max(1.0 - smoothstep(0.0, 0.035, ex), 1.0 - smoothstep(0.0, 0.035, ey)) * sf;
    edge = vec2f(sign(f - 0.5) * (1.0 - smoothstep(0.0, 0.08, ex)), sign(fy - 0.5) * (1.0 - smoothstep(0.0, 0.08, ey))) * 0.5 * sf;
    across = (f - 0.5) * pw;
    uv += r * 10.0;
  }
  // cathedral grain: rings around an off-centre axis, warped along the board
  let warp = tnoise(uv * vec2f(0.5, 0.08)).r;
  let warp2 = tnoise(uv * vec2f(1.7, 0.3)).g;
  let ringc = length(vec2f(across + (r - 0.5) * 0.3, 0.06 + warp * 0.3));
  let rc = ringc * 70.0 + warp2 * 1.5;
  let fr = fract(rc);
  let rings = mix(0.5, smoothstep(0.1, 0.85, fr) * (1.0 - smoothstep(0.85, 1.0, fr)), detailFade(si, 0.02 * sc) * 0.7 + 0.3);
  let fib = tnoise(uv * vec2f(3.0, 0.15)).g;
  let pores = smoothstep(0.6, 0.75, tnoise(uv * vec2f(9.0, 0.6)).a) * detailFade(si, 0.01 * sc);
  let t = mix(0.5, rings * 0.45 + fib * 0.55, max(fade, 0.25));
  var col = mix(m.baseColor.rgb, m.color2.rgb, t) * (0.85 + 0.3 * r) * (1.0 - pores * 0.25);
  col *= (0.92 + 0.16 * wear) * (1.0 - seam * 0.6);
  (*s).albedo = col * si.color.rgb;
  (*s).roughness = clamp(m.pbr.x + (fib - 0.5) * 0.2 + (wear - 0.5) * 0.16 + (r - 0.5) * 0.1 + pores * 0.15 + seam * 0.2, 0.05, 1.0);
  (*s).normal = perturbNormal(si, (vec2f((rings - 0.5) * 0.06, 0.0) * fade + edge) * m.pbr.z);
  (*s).cavity = seam; (*s).height = 1.0 - seam * 0.8 - t * 0.1;
  (*s).ao *= 1.0 - seam * 0.3;
}

`;

export function upgradedPatterns() {
  const a = PATTERNS_WGSL.indexOf('fn patStone('), b = PATTERNS_WGSL.indexOf('fn patGeneric(');
  return a < 0 || b < a ? null : PATTERNS_WGSL.slice(0, a) + UPGRADED + PATTERNS_WGSL.slice(b);
}
