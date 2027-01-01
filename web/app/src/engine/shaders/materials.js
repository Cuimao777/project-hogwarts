// Built-in procedural material patterns. IDs must match PATTERNS in ../materials.js.
// Contract of chunk 'patterns': fn evalPattern(si: SurfaceInput, s: ptr<function, Surface>)

export const PATTERNS_WGSL = /* wgsl */`
fn patUV(si: SurfaceInput) -> vec2f {
  if ((si.mat.ids.y & MAT_TRIPLANAR) != 0u) {
    let n = abs(si.normal);
    if (n.y > n.x && n.y > n.z) { return si.worldPos.xz; }
    if (n.x > n.z) { return si.worldPos.zy; }
    return si.worldPos.xy;
  }
  return si.uv;
}

// Masonry: returns (height, blockRand, mortar, edge)
fn masonry(uv: vec2f, bw: f32, bh: f32, irregular: f32) -> vec4f {
  var p = uv / vec2f(bw, bh);
  let rowJ = (vnoise2(vec2f(p.y * 0.7, 3.1)) - 0.5) * irregular;
  p.y += rowJ * 0.6;
  let row = floor(p.y);
  let rr = hash11(row * 1.37 + 0.5);
  let wscale = 1.0 + (rr - 0.5) * irregular * 0.8;
  p.x = p.x / wscale + rr * 7.0 + row * 0.5;
  p.x += (vnoise2(vec2f(p.x * 0.8, row * 3.3)) - 0.5) * irregular * 0.7;
  let cell = floor(p); let f = fract(p);
  let e = min(f, 1.0 - f) * vec2f(bw * wscale, bh);
  let ed = min(e.x, e.y);
  let mortar = 1.0 - smoothstep(0.006, 0.022, ed);
  let bevel = smoothstep(0.0, 0.07, ed);
  return vec4f(bevel, hash12(cell + 0.37), mortar, ed);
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
  if (fade > 0.001) {
    let b = masonry(uv, bw, bh, irregular);
    let grain = tnoise(uv * 0.37 + b.y * 3.0);
    let grain2 = tnoise(uv * 1.9 + b.y).a;
    let tint = (b.y - 0.5) * m.params.z;
    var bc = col * (1.0 + tint) * (0.82 + 0.36 * grain.r);
    bc *= mix(1.0, 0.85 + 0.3 * grain2, fine);
    // occasional repaired / replaced block
    let rep = step(0.965, fract(b.y * 13.7));
    bc = mix(bc, col * vec3f(1.25, 1.2, 1.12), rep * 0.7);
    let chip = smoothstep(0.55, 0.8, grain.g + (1.0 - b.x) * 0.4);
    bc *= 1.0 + chip * 0.12 * (1.0 - b.z);
    bc = mix(bc, col * 0.55, b.z * 0.85);
    col = mix(col * 0.96, bc, fade);
    h = mix(0.6, b.x * (0.65 + 0.35 * grain.r) - chip * 0.15, fade);
    cav = b.z * fade + (1.0 - b.x) * 0.3 * fade;
    rough = mix(rough, rough + (grain.g - 0.5) * 0.2 + b.z * 0.1, fade);
    // bump via finite differences of the block profile
    let eps = max(0.01, si.footprint);
    let bx = masonry(uv + vec2f(eps, 0), bw, bh, irregular).x;
    let by = masonry(uv + vec2f(0, eps), bw, bh, irregular).x;
    let gx = tnoise((uv + vec2f(eps, 0)) * 0.37 + b.y * 3.0).r - grain.r;
    let gy = tnoise((uv + vec2f(0, eps)) * 0.37 + b.y * 3.0).r - grain.r;
    let g = (vec2f(bx - b.x, by - b.x) * 0.025 + vec2f(gx, gy) * 0.03) / eps;
    (*s).normal = perturbNormal(si, clamp(g, vec2f(-1.5), vec2f(1.5)) * m.pbr.z * fade);
  }
  // rain streaks
  let vert = 1.0 - abs(si.normal.y);
  let streak = tnoise(vec2f(uv.x * 0.35, uv.y * 0.012)).g;
  let st = smoothstep(0.5, 0.8, streak) * vert * m.params.w;
  col *= 1.0 - st * 0.35;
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
  if (fade > 0.001) {
    var p = uv / vec2f(tw, th);
    let row = floor(p.y);
    p.x += row * 0.5 + hash11(row) * 0.3;
    let cell = floor(p); let f = fract(p);
    let r = hash12(cell);
    let gap = 1.0 - smoothstep(0.0, 0.06, min(f.x, 1.0 - f.x));
    let lip = smoothstep(1.0, 0.75, f.y); // shadow under the row above
    let grain = tnoise(uv * 0.9 + r).r;
    var tc = col * (1.0 + (r - 0.5) * m.params.z) * (0.85 + 0.3 * grain);
    tc *= mix(0.55, 1.0, lip) * (1.0 - gap * 0.5);
    col = mix(col * 0.92, tc, fade);
    let tilt = (hash22(cell + 3.1) - 0.5) * 0.25;
    let g = vec2f(tilt.x + (f.x - 0.5) * 0.15, -0.35 + tilt.y + (1.0 - lip) * 0.6);
    (*s).normal = perturbNormal(si, g * m.pbr.z * fade);
    (*s).height = mix(0.5, (1.0 - f.y) * (1.0 - gap), fade);
    (*s).cavity = (gap * 0.6 + (1.0 - lip) * 0.6) * fade;
    rough += (r - 0.5) * 0.2 * fade;
  }
  (*s).albedo = col * si.color.rgb;
  (*s).roughness = clamp(rough, 0.05, 1.0);
}

fn patWood(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let sc = m.color2.a;
  var uv = patUV(si) / sc;
  let pw = m.params.x; // plank width (0 = solid)
  var r = 0.5; var seam = 0.0;
  let fade = detailFade(si, 0.05 * sc);
  if (pw > 0.0) {
    let px = uv.x / pw; let id = floor(px); let f = fract(px);
    let seg = floor(uv.y / 2.4 + hash11(id) * 5.0);
    r = hash12(vec2f(id, seg));
    let fy = fract(uv.y / 2.4 + hash11(id) * 5.0);
    seam = max(1.0 - smoothstep(0.0, 0.04, min(f, 1.0 - f)), 1.0 - smoothstep(0.0, 0.003, min(fy, 1.0 - fy)));
    seam *= detailFade(si, pw * 0.3);
    uv += r * 10.0;
  }
  let warp = tnoise(uv * vec2f(0.5, 0.08)).r;
  let rings = 0.5 + 0.5 * sin((uv.x * 18.0 + warp * 9.0) * 3.0);
  let fib = tnoise(uv * vec2f(3.0, 0.15)).g;
  let t = mix(0.5, rings * 0.45 + fib * 0.55, max(fade, 0.25));
  var col = mix(m.baseColor.rgb, m.color2.rgb, t) * (0.85 + 0.3 * r);
  col *= 1.0 - seam * 0.6;
  (*s).albedo = col * si.color.rgb;
  (*s).roughness = clamp(m.pbr.x + (fib - 0.5) * 0.2 + seam * 0.2, 0.05, 1.0);
  (*s).normal = perturbNormal(si, vec2f((rings - 0.5) * 0.08 + seam * 0.3, 0.0) * m.pbr.z * fade);
  (*s).cavity = seam; (*s).height = 1.0 - seam * 0.8 - t * 0.1;
}

fn patGeneric(si: SurfaceInput, s: ptr<function, Surface>) {
  // noisy variation: plaster, metal, cloth base, ground
  let m = si.mat; let sc = m.color2.a;
  let uv = patUV(si) / sc;
  let a = tnoise(uv * 0.11); let b = tnoise(uv * 0.73);
  let fade = detailFade(si, 0.08 * sc);
  let t = saturate1((a.r - 0.5) * 1.8 + 0.5 + (b.g - 0.5) * 0.6 * fade);
  (*s).albedo = mix(m.baseColor.rgb, m.color2.rgb, t * m.params.x + (1.0 - m.params.x) * 0.0) * si.color.rgb;
  (*s).roughness = clamp(m.pbr.x + (b.r - 0.5) * m.params.y + (a.g - 0.5) * m.params.y, 0.03, 1.0);
  if (m.pbr.z > 0.0 && fade > 0.0) {
    let e = 0.004;
    let c = tnoise(uv * 0.73 + vec2f(e, 0)).r - b.r; let d = tnoise(uv * 0.73 + vec2f(0, e)).r - b.r;
    (*s).normal = perturbNormal(si, vec2f(c, d) * 6.0 * m.pbr.z * fade);
  }
  (*s).height = b.r; (*s).cavity = saturate1(0.5 - a.g) ;
}

fn patRock(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let sc = m.color2.a;
  let p = si.worldPos / sc;
  let n = abs(si.normal); let w = n * n * n / max(dot(n * n, n), 1e-4);
  let a = tnoise(p.zy * 0.05) * w.x + tnoise(p.xz * 0.05) * w.y + tnoise(p.xy * 0.05) * w.z;
  let b = tnoise(p.zy * 0.31) * w.x + tnoise(p.xz * 0.31) * w.y + tnoise(p.xy * 0.31) * w.z;
  let strata = 0.5 + 0.5 * sin(p.y * 1.3 + a.r * 8.0 + p.x * 0.15);
  let t = saturate1((a.r - 0.5) * 2.0 + 0.5 + (strata - 0.5) * 0.3);
  let crack = 1.0 - smoothstep(0.0, 0.25, a.b);
  var col = mix(m.baseColor.rgb, m.color2.rgb, t) * (0.75 + 0.5 * b.g) * (1.0 - crack * 0.35);
  (*s).albedo = col * si.color.rgb;
  let q = tnoise3(p * 0.21).rgb - 0.5;
  let q2 = tnoise3(p * 1.3).rgb - 0.5;
  (*s).normal = normalize(si.normal + (q * 1.2 + q2 * 0.8 * detailFade(si, 0.3)) * m.pbr.z);
  (*s).roughness = clamp(m.pbr.x + (b.r - 0.5) * 0.2, 0.05, 1.0);
  (*s).height = a.r; (*s).cavity = crack;
}

fn patCloth(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let uv = patUV(si) / m.color2.a;
  let fade = detailFade(si, 0.004);
  let weave = sin(uv.x * 1500.0) * sin(uv.y * 1500.0) * fade;
  let n = tnoise(uv * 0.8).r;
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((n - 0.5) * m.params.x + 0.0));
  if (m.params.y > 0.0) { // stripes / trim band
    let band = step(0.5, fract(uv.y * m.params.y));
    col = mix(col, m.color2.rgb, band * m.params.z);
  }
  (*s).albedo = col * (0.9 + 0.2 * n + weave * 0.08) * si.color.rgb;
}

fn patMarble(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let uv = patUV(si) / m.color2.a;
  let w = tnoise(uv * 0.15).r * 4.0 + tnoise(uv * 0.6).g;
  let v = abs(sin(uv.x * 1.5 + uv.y * 0.8 + w * 2.5));
  let vein = pow(1.0 - v, 12.0) * 0.8 + pow(1.0 - abs(sin(uv.y * 3.0 + w * 4.0)), 20.0) * 0.3;
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(vein));
  if (m.params.x > 0.0) {
    let c = floor(uv / m.params.x); let chk = (c.x + c.y) - 2.0 * floor((c.x + c.y) * 0.5);
    col = mix(col, col * m.params.y, chk * detailFade(si, m.params.x));
  }
  (*s).albedo = col * si.color.rgb;
}

fn patFoliage(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat;
  let n = tnoise3(si.worldPos * 0.15 / m.color2.a);
  let n2 = hash13(floor(si.instOrigin * 3.0) + 0.5);
  var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1(n.r * 1.2 - 0.1 + (n2 - 0.5) * 0.6));
  (*s).albedo = col * si.color.rgb;
  (*s).normal = normalize(si.normal + (n.gba - 0.5) * m.pbr.z);
  (*s).height = n.g;
}

fn patStainedGlass(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let uv = si.uv / m.color2.a;
  let v = voronoi2(uv * vec2f(3.0, 2.2));
  let lead = 1.0 - smoothstep(0.03, 0.09, v.y);
  let k = fract(v.z * 7.13);
  var col = m.baseColor.rgb;
  if (k < 0.3) { col = m.color2.rgb; } else if (k < 0.5) { col = m.params.rgb; } else if (k < 0.62) { col = m.params2.rgb; }
  col *= 0.6 + 0.6 * tnoise(uv * 0.7).r;
  let fade = detailFade(si, 0.05);
  col = mix(mix(m.baseColor.rgb, m.color2.rgb, 0.4), col * (1.0 - lead), max(fade, 0.3));
  (*s).albedo = col * 0.3;
  (*s).emissive = col * m.emissive.a;
  (*s).roughness = mix(m.pbr.x, 0.6, lead);
}

fn patWindow(si: SurfaceInput, s: ptr<function, Surface>) {
  // Opaque/fake leaded window for distant or non-enterable buildings. Glow driven by light group.
  let m = si.mat; let uv = si.uv;
  let q = vec2f(uv.x + uv.y, uv.x - uv.y) * 4.0;
  let f = abs(fract(q) - 0.5);
  let fade = detailFade(si, 0.08);
  let lead = smoothstep(0.42, 0.48, max(f.x, f.y)) * fade;
  let var1 = (0.55 + 0.6 * tnoise(uv * 0.21 + si.worldPos.xz * 0.05).r) * mix(1.15, 0.6, saturate1(uv.y / 4.0));
  (*s).albedo = m.baseColor.rgb;
  (*s).emissive = m.emissive.rgb * m.emissive.a * var1 * (1.0 - lead * 0.8) * si.color.rgb;
}

fn patCobble(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = si.mat; let uv = patUV(si) / m.color2.a;
  let fade = detailFade(si, 0.15);
  let macroN = tnoise(uv * 0.05).r;
  var col = mix(m.baseColor.rgb, m.color2.rgb, macroN);
  if (fade > 0.0) {
    let sc = max(m.params.x, 0.5);
    let v = voronoi2(uv * sc);
    let edge = smoothstep(0.02, 0.18, v.y);
    let c = mix(m.baseColor.rgb, m.color2.rgb, v.z) * (0.5 + 0.5 * edge) * (0.8 + 0.4 * tnoise(uv).g);
    col = mix(col, c, fade);
    let e = 0.02;
    let hx = smoothstep(0.02, 0.3, voronoi2((uv + vec2f(e, 0)) * sc).y);
    let hy = smoothstep(0.02, 0.3, voronoi2((uv + vec2f(0, e)) * sc).y);
    let h0 = smoothstep(0.02, 0.3, v.y);
    (*s).normal = perturbNormal(si, clamp(vec2f(hx - h0, hy - h0) * 1.5, vec2f(-1), vec2f(1)) * m.pbr.z * fade);
    (*s).height = mix(0.5, h0, fade); (*s).cavity = (1.0 - edge) * fade;
  }
  (*s).albedo = col * si.color.rgb;
}

fn evalPattern(si: SurfaceInput, s: ptr<function, Surface>) {
  switch (si.mat.ids.x) {
    case 1u: { patGeneric(si, s); }
    case 2u: { patStone(si, s, 0.15); }
    case 3u: { patStone(si, s, 0.9); }
    case 4u: { patRoof(si, s); }
    case 5u: { patWood(si, s); }
    case 6u: { patRock(si, s); }
    case 7u: { patCloth(si, s); }
    case 8u: { patMarble(si, s); }
    case 9u: { patFoliage(si, s); }
    case 10u: { patStainedGlass(si, s); }
    case 11u: { patWindow(si, s); }
    case 12u: { patCobble(si, s); }
    case 13u: { // bark
      let uv = si.uv / si.mat.color2.a;
      let n = tnoise(uv * vec2f(1.2, 0.25)); let c = smoothstep(0.1, 0.5, n.b * 0.6 + n.r * 0.6);
      (*s).albedo = mix(si.mat.color2.rgb, si.mat.baseColor.rgb, c) * si.color.rgb;
      (*s).normal = perturbNormal(si, vec2f((n.g - 0.5) * 1.5, 0.0) * si.mat.pbr.z * detailFade(si, 0.05));
      (*s).cavity = 1.0 - c; (*s).height = c;
    }
    default: {}
  }
}
`;
