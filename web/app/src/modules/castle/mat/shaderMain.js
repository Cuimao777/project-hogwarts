import { KIND } from './shaderCommon.js';

export const MAIN_CODE = /* wgsl */`
fn c_mat(id: u32, ip: vec4f) -> Material {
  var m = materials[id];
  let slot = (m.ids.w >> 8u) & 15u;
  if (slot > 0u && ip.x > 0.5) {
    let pal = cdata[u32(cdata[0].w) + u32(ip.x)];
    m = materials[u32(pal[slot - 1u])];
  }
  return m;
}

struct CIn { uv: vec2f, gx: vec2f, gy: vec2f, T: vec3f, B: vec3f, N: vec3f, fp: f32, grime: f32, wear: f32, damp: f32, soot: f32, tint: vec3f, streak: f32, crack: f32, near: f32, occ: f32, hag: f32, shelter: f32 };

fn c_lod(scale: f32, fp: f32) -> f32 { return max(0.0, log2(max(fp * scale * 1024.0, 1e-4))); }

// Parallax occlusion against the baked height.
fn c_pom(uv: vec2f, layer: i32, vt: vec3f, depthUV: f32, gx: vec2f, gy: vec2f, k: f32) -> vec2f {
  let steps = 10;
  let dir = -vt.xy / max(vt.z, 0.25) * depthUV * k;
  let st = dir / f32(steps);
  var cur = uv; var d = 0.0;
  var h = 1.0 - textureSampleGrad(cTexA, cSmp, cur, layer, gx, gy).b;
  var prevH = h; var prevD = 0.0;
  for (var i = 0; i < steps; i++) {
    if (d >= h) { break; }
    prevH = h; prevD = d; cur += st; d += 1.0 / f32(steps);
    h = 1.0 - textureSampleGrad(cTexA, cSmp, cur, layer, gx, gy).b;
  }
  let a = h - d; let b = prevH - prevD;
  let w = clamp(a / min(a - b, -1e-5), 0.0, 1.0);
  return cur - st * w * step(0.0001, d);
}

// Weathering common to stone-like surfaces.
fn c_weather(I: CIn, si: SurfaceInput, alb0: vec3f, cav: f32, hgt: f32, m: Material, rough: ptr<function, f32>, mossOut: ptr<function, f32>) -> vec3f {
  var alb = alb0;
  let P = si.worldPos;
  let vert = 1.0 - abs(I.N.y);
  let wq = vec2f(dot(P, I.T), P.y);
  let hq = select(wq, P.xz, abs(I.N.y) > 0.7);
  let amt = m.params.w * ccfg.a.z;
  let l1 = c_lod(0.11, I.fp); let l2 = c_lod(0.6, I.fp);
  let n1 = c_det(hq * 0.11, 0, l1);
  let n2 = c_det(hq * vec2f(0.08, 0.035), 2, c_lod(0.08, I.fp));
  let n3 = c_det(hq * 0.6, 0, l2);
  let farK = smoothstep(0.05, 0.4, I.fp);
  // building-scale variation, legible from across the lake
  let big = c_det(vec2f(hq.x * 0.011 + P.x * 0.002, hq.y * 0.0045), 2, 1.0);
  let big2 = c_det(hq * 0.017 + 0.31, 0, 1.5);

  // rain streaks
  let sN = smoothstep(0.32, 0.82, n2.r * 0.75 + n2.a * 0.3);
  let sM = mix(sN, 0.55, farK * 0.6);
  let broad = smoothstep(0.5, 0.75, big.r);
  var st = (I.streak * (0.35 + 1.0 * sM) * (0.65 + 0.7 * n1.g) + I.grime * (0.4 + 0.8 * sM) + broad * 0.4 * m.params2.z * (0.45 + 0.7 * sM)) * vert;
  st = saturate1(st * amt);
  alb *= mix(vec3f(1.0), vec3f(0.5, 0.48, 0.45), st * 0.85);
  // sheltered soffits gather dark crust
  let under = saturate1(-I.N.y * 1.5);
  alb *= 1.0 - under * 0.35 * amt;
  // grime in cavities and in sheltered corners
  alb *= 1.0 - cav * 0.12 * amt;
  alb *= 1.0 - saturate1(I.occ + I.shelter * 0.5) * 0.18 * amt;

  // rising damp; ancient footing grows darker and mossier toward the water
  let low = step(0.95, m.params2.w) * (1.0 - smoothstep(5.0, 55.0, P.y + (n1.r - 0.5) * 30.0)) * step(0.55, m.params2.y);
  let foot = (1.0 - smoothstep(0.0, 6.0 + big2.r * 8.0, I.hag + (n1.g - 0.5) * 4.0)) * vert * 0.5 * step(0.01, m.params2.y);
  let damp = saturate1(max(max(I.damp, low * 0.5), foot) * (0.6 + n1.g * 0.8) * amt);
  alb = mix(alb, alb * vec3f(0.50, 0.54, 0.44), damp * 0.85);
  *rough = mix(*rough, *rough * 0.8, damp);

  // cracks
  if (m.params2.w > 0.0 && I.fp < 0.12) {
    let cr = c_det(hq * 0.16 + 0.37, 2, c_lod(0.16, I.fp)).g;
    let cm = cr * saturate1(m.params2.w * smoothstep(0.6, 0.75, n1.r) * 1.2) * vert * saturate1(1.5 - I.fp * 12.0) * (1.0 - cav);
    alb *= 1.0 - cm * 0.35;
  }

  // soot
  alb = mix(alb, alb * vec3f(0.16, 0.155, 0.15) + vec3f(0.006), saturate1(I.soot * (0.65 + 0.6 * n1.r + 0.25 * (n3.r - 0.5)) * (0.8 + cav * 0.4)));

  let north = saturate1(0.5 - I.N.z * 0.6);
  let ledge = saturate1(I.N.y * 1.4);
  // lichen: pale crusts on exposed and north faces, the odd ochre colony
  let lich = m.params2.x * amt;
  if (lich > 0.0) {
    let expo = saturate1(0.3 + I.N.y * 0.8 + north * 0.35);
    let patchm = smoothstep(0.48, 0.72, n1.r * 0.6 + big2.g * 0.5 + (n2.b - 0.5) * 0.4);
    let sp = c_det(hq * 0.7, 1, c_lod(0.7, I.fp)).a;
    let lm = mix(saturate1(sp * 1.4), 0.35, farK) * patchm * expo * lich * (1.0 - cav);
    let lc = mix(alb * 1.3 + vec3f(0.025, 0.032, 0.018), vec3f(0.32, 0.21, 0.08), smoothstep(0.6, 0.7, n1.g) * 0.7);
    alb = mix(alb, lc, saturate1(lm) * 0.6);
  }

  // moss
  let up = saturate1(I.N.y * 0.9 + 0.3);
  let mm = m.params2.y * (0.22 + north * 0.75) * up + m.params2.y * ledge * 0.35 + damp * 0.75 + I.damp * 0.2 + st * 0.15 + I.occ * 0.1;
  // colonies gather where water lingers; fine grain breaks up their edges
  let col3 = c_det(hq * 0.037 + 0.21, 2, 2.0).b;
  let mv = mm * (0.6 + cav * 0.6) + (n1.g - 0.5) * 0.5 + (col3 - 0.5) * 0.8 + (n3.r - 0.5) * 0.35 + (n3.a - 0.5) * 0.3 - hgt * 0.15;
  let moss = smoothstep(0.44 - farK * 0.08, 0.64 + farK * 0.08, mv) * saturate1(amt) * step(-0.3, I.N.y) * smoothstep(0.08, 0.3, mm);
  if (moss > 0.0) {
    var mc = mix(vec3f(0.042, 0.056, 0.016), vec3f(0.100, 0.108, 0.034), saturate1(n3.g * n3.a * 1.8 + (n1.r - 0.5) * 0.6));
    mc = mix(mc, mc * vec3f(1.35, 0.95, 0.6), world.seasonW.z * 0.6);
    mc *= 1.0 - world.seasonW.w * 0.3;
    alb = mix(alb, mc, moss * 0.85);
    *rough = mix(*rough, 0.95, moss);
  }
  *mossOut = moss;
  return alb;
}

fn c_applyN(I: CIn, g: vec2f) -> vec3f { return normalize(I.N + I.T * g.x + I.B * g.y); }

// Snow on steep masonry and roofs, evaluated in surface space. The engine's own rime is projected from above
// and smears across walls, so steep faces are handled here and handed back only where they are shallow.
fn c_snow(I: CIn, si: SurfaceInput, s: ptr<function, Surface>, roof: bool) {
  let amt = world.weather2.y * (*s).snowMask * (1.0 - (*s).interior);
  if (amt <= 0.001) { return; }
  let ny = I.N.y;
  if (ny > 0.72) { return; }
  let P = si.worldPos;
  let q = select(vec2f(dot(P, I.T), P.y), I.uv, roof);
  let n1 = c_det(q * 0.07, 0, c_lod(0.07, I.fp));
  let n2 = c_det(q * 0.45, 0, c_lod(0.45, I.fp));
  let windward = saturate1(0.5 - dot(I.N.xz, world.wind.xy) * 0.8 * min(world.wind.z, 1.0));
  let expo = skyExposure(P + I.N * 0.5, I.N);
  let up = (*s).normal.y - ny; // micro relief facing the sky
  var cover: f32;
  if (roof) {
    let run = c_det(vec2f(q.x * 0.06, q.y * 0.018), 2, c_lod(0.06, I.fp)).r;
    let hold = ny * 1.5 + 0.06 + (n1.r - 0.5) * 0.6 + (run - 0.5) * 0.4 + (n2.g - 0.5) * 0.2 - I.N.z * 0.06 + ((*s).cavity - 0.2) * 0.25;
    cover = smoothstep(0.42, 0.62, hold + (amt - 1.0) * 0.8) * mix(0.35, 1.0, smoothstep(0.1, 0.6, expo));
  } else {
    let ledge = smoothstep(0.08, 0.35, up + ny * 0.8 + (n2.r - 0.5) * 0.2);
    let drift = smoothstep(0.62, 0.85, n1.g * 0.7 + n2.r * 0.4 + (windward - 0.5) * 0.3) * (0.15 + 0.4 * (*s).cavity);
    let slope = smoothstep(0.3, 0.6, ny + (n1.r - 0.5) * 0.4);
    cover = max(max(ledge * 0.85, drift * 0.5), slope) * amt * mix(0.2, 1.0, expo) * step(-0.1, ny);
  }
  cover = saturate1(cover);
  // hand over to the engine on shallow slopes
  let own = 1.0 - smoothstep(0.55, 0.72, ny);
  (*s).snowMask *= 1.0 - own;
  cover *= own;
  if (cover > 0.001) {
    (*s).albedo = mix((*s).albedo, vec3f(0.78, 0.81, 0.86) * (0.93 + 0.1 * n2.a), cover);
    (*s).roughness = mix((*s).roughness, 0.65, cover);
    (*s).metallic *= 1.0 - cover;
    (*s).specular = mix((*s).specular, 0.4, cover);
    (*s).normal = normalize(mix((*s).normal, normalize(I.N + vec3f(0.0, 0.35, 0.0)), cover * 0.6));
  }
}
`;

export const MAIN_VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let t = (*v).worldTangent;
  if (dot(t, t) < 0.01) { (*v).worldTangent = c_frameT((*v).worldNormal); }
  let ip = (*v).instParams;
  // carry grime / wear / damp past the engine weather chunk
  (*v).localPos = (*v).extra.yzw;
  (*v).extra = vec4f((*v).extra.x, 0.0, 0.0, 0.0);
  if (ip.w > 0.5) { // instanced kit: decorrelate texture per instance
    let o = (*v).origin;
    (*v).uv += vec2f(fract(o.x * 0.137 + o.z * 0.291) * 8.0, 0.0) * step(ip.y, 0.5);
  }
}`;

export const MAIN_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let m = c_mat(si.matId, si.instParams);
  let kind = m.ids.w & 255u;
  var I: CIn;
  I.N = si.normal; I.T = si.tangent.xyz; I.B = cross(si.normal, I.T) * si.tangent.w;
  I.uv = si.uv; I.fp = si.footprint;
  // analytic gradients (derivatives are unavailable in this non-uniform control flow)
  let facing = max(abs(dot(si.normal, si.V)), 0.08);
  let px = si.dist * 2.0 * view.camFwd.w * view.viewport.w;
  let vt0 = vec3f(dot(si.V, I.T), dot(si.V, I.B), dot(si.V, I.N));
  let ax = normalize(vt0.xy + vec2f(1e-5, 0.0));
  I.gx = ax * px / facing; I.gy = vec2f(-ax.y, ax.x) * px;
  I.grime = si.localPos.x; I.wear = si.localPos.y; I.damp = si.localPos.z;
  I.soot = 1.0 - si.color.a; I.tint = si.color.rgb * 1.25;
  I.streak = 0.0; I.crack = 0.0; I.occ = 0.0; I.hag = 48.0; I.shelter = 0.0;
  I.near = saturate1(1.0 - si.dist / 30.0);
  (*s).alpha = 1.0;
  (*s).roughness = m.pbr.x; (*s).metallic = m.pbr.y; (*s).specular = m.pbr.w;
  (*s).emissive = m.emissive.rgb * m.emissive.a;
  (*s).snowMask = m.weather.y; (*s).wetMask = m.weather.x;
  (*s).translucency = m.shade.x; (*s).sheen = m.shade.y;
  (*s).interior = select(0.0, 1.0, (m.ids.y & MAT_INTERIOR) != 0u);

  // facade weathering atlas
  if (si.user.x > 0.5 && si.user.y < 0.001 && kind != ${KIND.window}u && kind != ${KIND.lamp}u && kind != ${KIND.clock}u) {
    let fi = u32(si.user.x + 0.5);
    let f0 = c_fac(fi, 0u); let f1 = c_fac(fi, 1u);
    let q = clamp((si.uv - f1.xy) * f1.zw, vec2f(0.0), vec2f(1.0));
    let a = textureSampleLevel(cAtlas, linearClamp, f0.xy + q * f0.zw, 0.0);
    I.streak = a.r; I.damp = max(I.damp, a.g); I.soot = max(I.soot, a.b); I.occ = a.a;
  }
  // ground damp for everything near the terrain is baked per vertex; add generic base grime from instance param
  if (si.instParams.z > 0.0 && kind != ${KIND.window}u) { I.damp = max(I.damp, si.instParams.z); }

  var rough = m.pbr.x;
  var moss = 0.0;
  let P = si.worldPos;
  var moc = 1.0;
  let lit = kind == ${KIND.window}u || kind == ${KIND.lamp}u || kind == ${KIND.clock}u;
  if (!lit && (*s).interior < 0.5) {
    let v1 = c_vol(P + I.N * 3.5 + vec3f(0.0, 1.0, 0.0));
    let v2 = c_vol(P + I.N * 9.0 + vec3f(0.0, 5.0, 0.0));
    let v3 = c_vol(P + I.N * 2.5 + vec3f(0.0, 6.0, 0.0));
    let o = saturate1((v1.r - 0.12) * 1.5) * 0.55 + saturate1((v2.g - 0.12) * 1.8) * 0.55 + saturate1((v3.r - 0.2) * 1.6) * 0.35 * (1.0 - abs(I.N.y));
    I.shelter = saturate1(o); I.hag = v1.b * 48.0;
    moc = 1.0 - saturate1(I.shelter * 0.55 + I.occ * 0.55) * 0.9 * ccfg.d.x;
  }

  switch (kind) {
    case ${KIND.masonry}u, ${KIND.harl}u, ${KIND.relief}u: {
      let layer = i32(m.params.x); let S = C_LSIZE[layer]; let sc = m.color2.a;
      let k = 1.0 / (S * sc);
      var uv = I.uv * k;
      let gx = I.gx * k; let gy = I.gy * k;
      let isRelief = kind == ${KIND.relief}u;
      if (ccfg.b.z > 0.5 && si.dist < 22.0 && !isRelief && view.info.x == 0u) {
        uv = c_pom(uv, layer, vt0, C_LDEPTH[layer] / S * 0.8, gx, gy, saturate1((22.0 - si.dist) / 10.0));
      }
      let A = textureSampleGrad(cTexA, cSmp, uv, layer, gx, gy);
      let Bt = textureSampleGrad(cTexB, cSmp, uv, layer, gx, gy);
      let lp = uv * S;
      let blk = c_block(lp, u32(layer));
      let detail = saturate1(1.5 - I.fp * 6.0 / sc);
      // macro variation
      let mq = vec2f(dot(P, I.T), P.y + P.x * 0.13);
      let mac = c_det(mq * 0.0123, 0, 2.0);
      let mac2 = c_det(mq * 0.047 + 0.5, 0, c_lod(0.047, I.fp));
      var base = mix(m.baseColor.rgb, m.color2.rgb, saturate1((mac.r - 0.5) * 3.0 + 0.5 + (mac2.g - 0.5) * 1.4));
      let lift = c_det(vec2f(mq.x * 0.004, P.y * 0.035), 0, 3.0).g;
      base *= 0.86 + 0.28 * lift;
      let isHarl = kind == ${KIND.harl}u;
      let spread = select(m.emissive.r, 0.16, isHarl);
      let fixK = select(m.emissive.g, 0.6, isHarl);
      // per block tint, unique in the world
      let bc = (lp - blk.lo + blk.sz * 0.5) * sc;
      let vr = m.params.z;
      var tintB = 1.0 + (blk.rnd - 0.5) * vr * 1.3 + (Bt.r - 0.5) * vr * 0.4;
      let hue = (blk.rnd2 - 0.5) * spread;
      var bcol = vec3f(1.0 + hue, 1.0 + hue * 0.1, 1.0 - hue * 1.3);
      // odd stones from another bed
      let odd = c_h2(blk.cell + 5.5);
      if (odd > 0.92) { tintB *= 0.72; bcol *= vec3f(0.96, 0.99, 1.05); } else if (odd < 0.05) { tintB *= 1.22; bcol *= vec3f(1.07, 1.0, 0.9); } else if (odd > 0.5 && odd < 0.57) { bcol *= vec3f(1.14, 0.96, 0.86); } else if (odd > 0.3 && odd < 0.36) { bcol *= vec3f(0.93, 1.0, 1.08); }
      // repair patches snapped to blocks, large enough to read from afar
      let rp = c_det(bc * vec2f(0.016, 0.022) + vec2f(P.x + P.z, 0.0) * 0.002, 2, 2.0).b + (blk.rnd - 0.5) * 0.07;
      let thr = 0.74 - m.params2.w * 0.07;
      let repair = step(thr, rp) * step(0.2, m.params2.w) * fixK;
      let repair2 = step(rp, 0.27 + m.params2.w * 0.06) * step(0.2, m.params2.w) * fixK;
      var col = base * mix(vec3f(1.0), bcol * tintB, max(detail, 0.0));
      let rl = 0.92 + 0.16 * blk.rnd * detail;
      col = mix(col, mix(base, vec3f(luminance(base)), 0.35) * vec3f(1.32, 1.27, 1.18) * rl, repair * 0.8);
      col = mix(col, base * vec3f(0.80, 0.74, 0.70) * rl, repair2 * 0.75);
      // face grain
      col *= 0.68 + 0.64 * Bt.b;
      var nrm = A.xy * 2.0 - 1.0;
      var hgt = A.b; var cav = Bt.g; var ao = A.a;
      if (I.near > 0.0) {
        let dq = I.uv * 1.7 + blk.rnd * 3.0;
        let d1 = c_det(dq, 1, c_lod(1.7, I.fp));
        let d2 = c_det(I.uv * 6.3, 1, c_lod(6.3, I.fp));
        let d3 = c_det(dq * 0.8, 0, c_lod(1.4, I.fp));
        nrm += ((d1.xy * 2.0 - 1.0) * -0.35 + (d2.xy * 2.0 - 1.0) * -0.35) * I.near;
        col *= 1.0 + ((d1.b - 0.5) * 0.4 + (d2.b - 0.5) * 0.3 + (d3.a - 0.5) * 0.35) * I.near;
      }
      // worn arrises are paler
      col *= 1.0 + Bt.a * 0.2;
      // recessed lime mortar
      let mort = mix(base * 0.9, vec3f(luminance(base)) * vec3f(1.9, 1.8, 1.6) + vec3f(0.05), m.shade.w);
      col = mix(col, mort * (0.75 + 0.5 * Bt.b), cav * 0.92);
      (*s).emissive = vec3f(0.0);
      rough = clamp(m.pbr.x + (blk.rnd2 - 0.5) * 0.2 * detail + (Bt.b - 0.5) * 0.2 + cav * 0.1 - repair * 0.05, 0.4, 1.0);

      if (kind == ${KIND.harl}u) {
        // lime harling, fallen away in patches to show rubble beneath
        let hn = c_det(mq * vec2f(0.019, 0.024), 2, c_lod(0.02, I.fp)).b * 0.7 + c_det(mq * 0.08, 0, c_lod(0.08, I.fp)).g * 0.3 + (c_det(mq * 0.5, 0, c_lod(0.5, I.fp)).r - 0.5) * 0.12;
        let hv = hn + m.emissive.r - I.damp * 0.15 - (1.0 - hgt) * 0.04;
        let cover = smoothstep(0.31, 0.34, hv);
        let hd = c_det(I.uv * 0.9, 1, c_lod(0.9, I.fp));
        let hd2 = c_det(I.uv * 3.1, 1, c_lod(3.1, I.fp));
        let hm = c_det(mq * 0.13 + 0.3, 0, c_lod(0.13, I.fp));
        let lump = c_det(I.uv * 0.21, 1, c_lod(0.21, I.fp));
        var hcol = vec3f(m.emissive.g * 1.08, m.emissive.g * 0.97, m.emissive.b) * (0.82 + 0.36 * mac2.r) * (0.88 + 0.24 * hd.b) * (0.88 + 0.24 * mac.g) * (0.9 + 0.2 * hm.r);
        // older, greyer lime and fresher ochre patching
        hcol *= mix(vec3f(1.0), vec3f(0.9, 0.92, 0.95), smoothstep(0.5, 0.7, hm.g));
        hcol *= mix(vec3f(1.0), vec3f(1.05, 1.0, 0.93), smoothstep(0.55, 0.7, mac2.g));
        hcol *= 0.95 + 0.1 * blk.rnd * detail;
        let edge = smoothstep(0.26, 0.32, hv) * (1.0 - cover);
        col = mix(mix(col, hcol, 0.3) * (1.0 - edge * 0.25), hcol, cover);
        nrm = mix(nrm, -(hd.xy * 2.0 - 1.0) * 0.6 - (hd2.xy * 2.0 - 1.0) * 0.5 - (lump.xy * 2.0 - 1.0) * 0.35 + nrm * 0.22, cover);
        I.streak *= 0.85; I.grime *= 0.6;
        cav *= 1.0 - cover; ao = mix(ao * (1.0 - edge * 0.4), 1.0, cover); hgt = mix(hgt, 0.8, cover);
        rough = mix(rough, 0.92, cover);
      }
      if (isRelief) { nrm *= 0.6; }
      col = c_weather(I, si, col * I.tint, cav, hgt, m, &rough, &moss);
      col *= 1.0 + I.wear * 0.12;
      (*s).albedo = col * mix(1.0, ao, 0.35);
      (*s).normal = c_applyN(I, nrm / max(sqrt(max(1.0 - dot(nrm, nrm), 0.0)), 0.35) * m.pbr.z * (1.0 - moss * 0.5));
      (*s).ao *= mix(1.0, ao, 0.7);
      (*s).height = hgt; (*s).cavity = cav;
      (*s).roughness = rough;
    }
    case ${KIND.trim}u, ${KIND.carved}u: {
      let q = I.uv;
      let mq = vec2f(dot(P, I.T), P.y + P.z * 0.21);
      let mac = c_det(mq * 0.031, 0, 1.0);
      let n1 = c_det(q * 0.23, 0, c_lod(0.23, I.fp));
      let d1 = c_det(q * 0.8, 1, c_lod(0.8, I.fp));
      var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((mac.g - 0.5) * 1.8 + 0.5 + (n1.r - 0.5) * 1.2));
      col *= (0.84 + 0.32 * d1.b) * (0.88 + 0.2 * mac.r) * (0.92 + 0.16 * n1.g);
      var nrm = -(d1.xy * 2.0 - 1.0) * 0.45;
      var cav = saturate1((0.45 - d1.b) * 2.0) * 0.5;
      // joints between dressed stones
      let jl = m.params.x;
      if (jl > 0.0) {
        let row = floor(q.y / (jl * 0.6));
        let jx = q.x / jl + c_h1(row) * 3.0;
        let e = min(abs(fract(jx) - 0.5), 0.5);
        let ej = (0.5 - e) * jl;
        let ey = (0.5 - abs(fract(q.y / (jl * 0.6)) - 0.5)) * jl * 0.6;
        let ee = select(ej, min(ej, ey), m.params.y > 0.5);
        let fade = saturate1(1.0 - I.fp * 25.0);
        let j = (1.0 - smoothstep(0.003, 0.008 + I.fp, ee)) * fade;
        let id = c_h2(vec2f(floor(jx), select(0.0, row, m.params.y > 0.5)));
        col *= 1.0 + (id - 0.5) * m.params.z * max(fade, 0.3);
        col *= 1.0 - j * 0.3; cav = max(cav, j * 0.6);
      }
      if (I.near > 0.0) {
        let d2 = c_det(q * 4.7, 1, c_lod(4.7, I.fp));
        nrm += -(d2.xy * 2.0 - 1.0) * 0.3 * I.near; col *= 1.0 + (d2.b - 0.5) * 0.3 * I.near;
      }
      col *= 1.0 + I.wear * (0.10 + 0.2 * n1.g);
      rough = clamp(m.pbr.x + (n1.g - 0.5) * 0.2 - I.wear * 0.1, 0.3, 1.0);
      col = c_weather(I, si, col * I.tint, cav, d1.b, m, &rough, &moss);
      (*s).albedo = col;
      (*s).normal = c_applyN(I, nrm * m.pbr.z);
      (*s).roughness = rough; (*s).height = d1.b; (*s).cavity = cav;
    }
    case ${KIND.slate}u: {
      let layer = i32(m.params.x); let S = C_LSIZE[layer]; let sc = m.color2.a; let k = 1.0 / (S * sc);
      var uv = I.uv * k; let gx = I.gx * k; let gy = I.gy * k;
      let geo = m.params.y > 0.5; // geometric slates
      if (ccfg.b.z > 0.5 && si.dist < 25.0 && !geo && view.info.x == 0u) { uv = c_pom(uv, layer, vt0, C_LDEPTH[layer] / S, gx, gy, saturate1((25.0 - si.dist) / 10.0)); }
      let A = textureSampleGrad(cTexA, cSmp, uv, layer, gx, gy);
      let Bt = textureSampleGrad(cTexB, cSmp, uv, layer, gx, gy);
      let lp = uv * S; let blk = c_block(lp, u32(layer));
      let detail = saturate1(1.6 - I.fp * 9.0 / sc);
      let mq = P.xz + P.y * 0.7;
      let mac = c_det(mq * 0.02, 0, 1.0);
      let bc = (lp - blk.lo + blk.sz * 0.5) * sc;
      var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((mac.r - 0.5) * 2.6 + 0.5));
      // per-slate variation incl. purple / green / rusty slates
      var sv = 1.0 + (blk.rnd - 0.5) * m.params.z * 1.25;
      var sh = vec3f(1.0);
      if (blk.rnd2 > 0.92) { sh = vec3f(1.08, 0.97, 1.05); } else if (blk.rnd2 < 0.08) { sh = vec3f(0.97, 1.06, 0.99); } else if (blk.rnd2 > 0.5 && blk.rnd2 < 0.54) { sh = vec3f(1.16, 1.04, 0.9); sv *= 1.15; }
      // patched areas of newer slate
      let pn = c_det(bc * 0.043 + floor(P.xz / 60.0) * 0.31, 2, 3.0).b;
      let patched = step(0.70, pn + (blk.rnd - 0.5) * 0.06);
      col = mix(col * mix(vec3f(1.0), sh * sv, detail), m.baseColor.rgb * vec3f(0.74, 0.80, 0.92) * (0.9 + 0.2 * blk.rnd * detail), patched * 0.75);
      // banding: decorative courses
      if (m.params2.w > 0.0) { let band = step(0.8, fract(bc.y / m.params2.w)); col *= mix(vec3f(1.0), vec3f(1.6, 1.35, 1.05), band); }
      col *= 0.62 + 0.76 * Bt.b;
      col *= 1.0 - Bt.g * 0.6;
      col *= 1.0 + Bt.a * 0.3;
      rough = clamp(m.pbr.x + (blk.rnd2 - 0.5) * 0.2 + (Bt.b - 0.5) * 0.25 - patched * 0.08, 0.62, 1.0);
      // run-off streaking down the slope
      let rs = c_det(vec2f(I.uv.x * 0.08, I.uv.y * 0.015), 2, c_lod(0.08, I.fp));
      let rs2 = c_det(vec2f(I.uv.x * 0.021, I.uv.y * 0.008) + 0.4, 2, 1.0);
      col *= (0.82 + 0.36 * rs.r) * (0.8 + 0.4 * rs2.r);
      var nrm = A.xy * 2.0 - 1.0;
      // per slate tilt and riven micro relief
      nrm += (vec2f(blk.rnd, blk.rnd2) - 0.5) * 0.2 * detail;
      if (I.near > 0.0) {
        let dq = I.uv * vec2f(1.3, 2.6) + blk.rnd * 7.0;
        let d1 = c_det(dq, 1, c_lod(2.0, I.fp));
        let d2 = c_det(I.uv * 5.1 + blk.rnd2 * 5.0, 0, c_lod(5.1, I.fp));
        let d3 = c_det(vec2f(I.uv.x * 0.9, I.uv.y * 0.5) + blk.rnd2 * 11.0, 2, c_lod(0.9, I.fp));
        nrm += (d1.xy * 2.0 - 1.0) * -0.8 * I.near;
        col *= 1.0 + ((d1.b - 0.5) * 0.6 + (d2.a - 0.5) * 0.5 + (d3.b - 0.5) * 0.7) * I.near;
        // hairline splits and rust bloom on individual slates
        col *= 1.0 - d3.g * step(0.6, blk.rnd) * 0.5 * I.near;
        col = mix(col, col * vec3f(1.35, 1.05, 0.75), smoothstep(0.6, 0.8, d3.r) * step(blk.rnd2, 0.35) * 0.6 * I.near);
        rough = clamp(rough + (d1.b - 0.5) * 0.3 * I.near, 0.6, 1.0);
      }
      // grime gathers in the overlap
      let fy = clamp(blk.lo.y / max(blk.sz.y, 0.01), 0.0, 1.0);
      col *= mix(1.0, 1.08 - 0.3 * fy * fy, detail);
      var J = I; J.damp = I.damp * (1.0 - patched); J.occ = 0.0; J.shelter = 0.0;
      J.damp = max(J.damp, smoothstep(0.55, 0.8, rs2.b) * m.params2.y * 0.35 * (1.0 - patched));
      col = c_weather(J, si, col * I.tint, Bt.g * 0.8 + (1.0 - A.a) * 0.6 + fy * 0.25 * detail, A.b, m, &rough, &moss);
      (*s).specular = m.pbr.w * (1.0 - moss) * (0.5 + 0.7 * blk.rnd) * mix(1.0, 0.6, I.near);
      (*s).albedo = col * mix(1.0, A.a, 0.6);
      (*s).normal = c_applyN(I, nrm / max(sqrt(max(1.0 - dot(nrm, nrm), 0.0)), 0.4) * m.pbr.z);
      (*s).ao *= mix(1.0, A.a, 0.8); (*s).roughness = rough; (*s).height = A.b; (*s).cavity = 1.0 - A.a;
    }
    case ${KIND.sheet}u: {
      let layer = i32(m.params.x); let S = C_LSIZE[layer]; let k = 1.0 / (S * m.color2.a);
      let uv = I.uv * k;
      let A = textureSampleGrad(cTexA, cSmp, uv, layer, I.gx * k, I.gy * k);
      let Bt = textureSampleGrad(cTexB, cSmp, uv, layer, I.gx * k, I.gy * k);
      let mac = c_det((P.xz + P.y) * 0.03, 0, 1.0);
      let t = saturate1((Bt.b - 0.5) * 1.5 + 0.5 + (Bt.r - 0.5) * m.params.z + (mac.r - 0.5) * 0.8);
      var col = mix(m.color2.rgb, m.baseColor.rgb, t);
      col *= (1.0 - Bt.g * 0.4) * (1.0 + Bt.a * 0.12);
      let nrm = A.xy * 2.0 - 1.0;
      let run = c_det(vec2f(I.uv.x * 0.12, I.uv.y * 0.02), 2, c_lod(0.12, I.fp));
      col *= 0.82 + 0.36 * run.r;
      col = mix(col, col * vec3f(0.8, 0.82, 0.8), smoothstep(0.55, 0.75, run.b) * 0.7);
      (*s).albedo = col * I.tint * mix(1.0, A.a, 0.5);
      (*s).albedo = mix((*s).albedo, vec3f(0.02), I.soot * 0.8);
      (*s).metallic = m.pbr.y * (1.0 - t * 0.7);
      (*s).roughness = clamp(m.pbr.x + (t - 0.5) * 0.3, 0.2, 1.0);
      (*s).normal = c_applyN(I, nrm * 1.2 * m.pbr.z);
      (*s).ao *= A.a; (*s).height = A.b; (*s).cavity = 1.0 - A.a;
    }
    case ${KIND.wood}u: {
      let layer = i32(m.params.x); let k = 1.0 / (C_LSIZE[layer] * m.color2.a);
      var uv = I.uv; var gxx = I.gx; var gyy = I.gy; let sw = m.params.y > 0.5;
      if (sw) { uv = uv.yx; gxx = gxx.yx; gyy = gyy.yx; }
      let A = textureSampleGrad(cTexA, cSmp, uv * k, layer, gxx * k, gyy * k);
      let Bt = textureSampleGrad(cTexB, cSmp, uv * k, layer, gxx * k, gyy * k);
      var col = mix(m.color2.rgb, m.baseColor.rgb, saturate1(Bt.b + (Bt.r - 0.5) * 0.6));
      col *= 1.0 - Bt.g * 0.7;
      var nrm = A.xy * 2.0 - 1.0; if (sw) { nrm = nrm.yx; }
      rough = m.pbr.x + (Bt.b - 0.5) * 0.2;
      col = c_weather(I, si, col * I.tint, Bt.g, A.b, m, &rough, &moss);
      (*s).albedo = col * (1.0 + I.wear * 0.2); (*s).roughness = rough;
      (*s).normal = c_applyN(I, nrm * m.pbr.z); (*s).ao *= mix(1.0, A.a, 0.7); (*s).cavity = Bt.g; (*s).height = A.b;
    }
    case ${KIND.metal}u: {
      let q = I.uv + P.xy * 0.37;
      let n1 = c_det(q * 0.7, 0, c_lod(0.7, I.fp)); let n2 = c_det(q * 0.13, 2, c_lod(0.13, I.fp));
      let patina = smoothstep(0.35, 0.75, n1.r * 0.6 + n2.b * 0.5 + (m.params.x - 0.5)) ;
      var col = mix(m.baseColor.rgb, m.color2.rgb, patina);
      col = mix(col, m.baseColor.rgb * 1.3, I.wear * 0.5);
      (*s).albedo = col * I.tint;
      (*s).metallic = mix(m.pbr.y, m.pbr.y * m.params.y, patina);
      (*s).roughness = clamp(mix(m.pbr.x, m.pbr.x + 0.3, patina) + (n1.a - 0.5) * 0.15, 0.08, 1.0);
      let d1 = c_det(q * 2.0, 1, c_lod(2.0, I.fp));
      (*s).normal = c_applyN(I, -(d1.xy * 2.0 - 1.0) * 0.3 * m.pbr.z);
    }
    case ${KIND.window}u: {
      let wi = u32(select(si.user.x, si.instParams.y, si.instParams.y > 0.5) + 0.5);
      let W0 = c_win(wi, 0u); let W1 = c_win(wi, 1u); let W2 = c_fill(W0, c_win(wi, 2u)); let W3 = c_win(wi, 3u);
      let night = c_night();
      let flags = u32(W2.w + 0.5);
      let grp = vec4f(c_grp(lightGroup(si.group).rgb, flags), 1.0);
      var p = I.uv;
      // scale-correct for instanced variants
      let ld = c_lead(p, W3.x, I.fp, W0.z);
      let dir = -vec3f(vt0.x, vt0.y, max(vt0.z, 0.05));
      let wob = (ld.yz - 0.5) * 0.05 * saturate1(1.0 - I.fp * 20.0);
      var gain = W2.y * ccfg.a.x * smoothstep(0.1, 0.7, night);
      var lc = c_warm(W2.x);
      if ((flags & 4u) != 0u) { lc = vec3f(0.35, 0.85, 0.6); gain = W2.y * ccfg.a.x; }
      if ((flags & 8u) != 0u) { gain = W2.y * ccfg.a.x * mix(0.25, 1.0, night); }
      let lit = lc * grp.rgb * gain;
      let day = (ambientDiffuse(P, I.N, 0.0)) * 0.16;
      var col: vec3f;
      let open = (flags & 1u) != 0u;
      col = c_room(p, normalize(dir + vec3f(wob, 0.0)), W0, W1, W2, lit, day, I.fp, W3.y);
      if ((flags & 2u) != 0u) { // stained
        let sg = c_stained(p, W0, W3, flags, I.fp);
        let sgc = sg.rgb * (0.3 + 0.7 * sg.a);
        col = (grp.rgb * vec3f(1.0, 0.85, 0.65) * ccfg.a.x * 1.5 * c_stainedGlow(p, W0, W2, W3, flags, I.fp) * smoothstep(0.1, 0.7, night) + day * 0.6) * sgc;
        (*s).albedo = sgc * 0.05;
      } else { (*s).albedo = vec3f(0.014, 0.016, 0.017) * (0.7 + 0.6 * ld.y); }
      if (open) {
        (*s).emissive = col * 0.8; (*s).albedo = vec3f(0.0); (*s).specular = 0.0; (*s).roughness = 1.0;
      } else {
        let cov = max(ld.x, ld.w) * select(1.0, 0.0, (flags & 2u) != 0u);
        (*s).emissive = col * (1.0 - cov * 0.9) * (1.0 + (ld.y - 0.5) * 0.35 * saturate1(1.0 - I.fp * 10.0));
        (*s).albedo = mix((*s).albedo, vec3f(0.035), cov);
        (*s).roughness = mix(0.1 + ld.z * 0.06, 0.6, cov);
        (*s).roughness = mix((*s).roughness, 0.2, saturate1(I.fp * 8.0));
        (*s).specular = 0.6;
        (*s).normal = c_applyN(I, wob * 0.6);
      }
      (*s).ao = 0.75; (*s).snowMask = 0.0; (*s).wetMask = 0.0;
    }
    case ${KIND.lamp}u: {
      let grp = lightGroup(si.group);
      let night = c_night();
      let ph = c_h2(floor(P.xz * 0.5) + floor(P.y));
      let t = world.time.x;
      let fl = 1.0 - m.params.x * (0.5 + 0.3 * sin(t * 9.0 + ph * 50.0) + 0.2 * sin(t * 23.0 + ph * 20.0));
      let on = mix(m.params.y, 1.0, smoothstep(0.05, 0.6, night));
      let core = 0.55 + 0.45 * saturate1(dot(si.normal, si.V));
      (*s).albedo = m.baseColor.rgb;
      (*s).emissive = m.emissive.rgb * m.emissive.a * grp.rgb * on * fl * core * I.tint * ccfg.a.y;
      (*s).snowMask = 0.0;
    }
    case ${KIND.rock}u: {
      let n = abs(I.N); var w = n * n * n * n; w /= (w.x + w.y + w.z);
      let sc = 0.11 * m.color2.a; let l = c_lod(sc, I.fp);
      let a = c_det(P.zy * sc, 0, l) * w.x + c_det(P.xz * sc, 0, l) * w.y + c_det(P.xy * sc, 0, l) * w.z;
      let sc2 = sc * 4.3; let l2 = c_lod(sc2, I.fp);
      let dx = c_det(P.zy * sc2, 1, l2); let dy = c_det(P.xz * sc2, 1, l2); let dz = c_det(P.xy * sc2, 1, l2);
      let bx = c_det(P.zy * sc, 1, l); let by = c_det(P.xz * sc, 1, l); let bz = c_det(P.xy * sc, 1, l);
      let hb = (bx.b * w.x + by.b * w.y + bz.b * w.z); let hf = dx.b * w.x + dy.b * w.y + dz.b * w.z;
      let strata = sin(P.y * 2.1 + a.r * 9.0 + P.x * 0.2) * 0.5 + 0.5;
      var col = mix(m.color2.rgb, m.baseColor.rgb, saturate1((a.r - 0.5) * 2.0 + 0.5 + (strata - 0.5) * 0.35));
      col *= 0.65 + 0.7 * hb * (0.6 + 0.8 * hf);
      let cr = 1.0 - smoothstep(0.0, 0.5, a.b);
      let pert = vec3f(0.0, -(bx.y - 0.5) - (dx.y - 0.5) * 0.6, -(bx.x - 0.5) - (dx.x - 0.5) * 0.6) * w.x
               + vec3f(-(by.x - 0.5) - (dy.x - 0.5) * 0.6, 0.0, -(by.y - 0.5) - (dy.y - 0.5) * 0.6) * w.y
               + vec3f(-(bz.x - 0.5) - (dz.x - 0.5) * 0.6, -(bz.y - 0.5) - (dz.y - 0.5) * 0.6, 0.0) * w.z;
      rough = m.pbr.x - I.damp * 0.4;
      if (m.params.x > 0.5) {
        // cave rock: mineral banding, pale calcite runs, iron stains and green damp near the water
        let zone = c_det(P.xz * 0.021 + P.y * 0.01, 0, 2.0);
        let run = c_det(vec2f((P.x + P.z * 0.7) * 0.09, P.y * 0.012), 2, c_lod(0.09, I.fp));
        let bed = sin(P.y * 0.9 + zone.r * 14.0 + P.x * 0.08) * 0.5 + 0.5;
        let calc = smoothstep(0.55, 0.75, run.r * 0.7 + zone.g * 0.45);
        let iron = smoothstep(0.58, 0.78, run.b * 0.6 + zone.r * 0.55);
        if (m.params.x < 1.5) {
          col *= mix(0.6, 1.35, smoothstep(0.2, 0.8, bed * 0.6 + a.g * 0.5));
          col = mix(col, col * vec3f(0.62, 0.92, 1.4), smoothstep(0.35, 0.6, zone.g));
          col = mix(col, vec3f(0.20, 0.20, 0.19) * (0.7 + 0.6 * hb), calc * 0.6);
          col = mix(col, col * vec3f(1.5, 1.0, 0.7), iron * 0.5);
          col = mix(col, col * vec3f(0.7, 1.15, 1.0), smoothstep(0.55, 0.7, zone.r) * 0.6);
          let alg = (1.0 - smoothstep(0.5, 5.0, P.y + (a.r - 0.5) * 5.0)) * smoothstep(0.35, 0.6, zone.r + run.a * 0.3);
          col = mix(col, vec3f(0.03, 0.065, 0.04) * (0.6 + hb), alg * 0.75);
          rough = mix(rough, 0.35, max(calc * 0.7, alg));
        } else {
          let band = sin(P.y * 5.0 + a.r * 8.0) * 0.5 + 0.5;
          col *= 0.75 + 0.5 * band;
          col = mix(col, col * vec3f(1.3, 1.05, 0.8), iron * 0.5);
          col = mix(col, col * vec3f(0.7, 0.98, 1.3), smoothstep(0.4, 0.65, zone.g) * 0.8);
          rough = mix(rough, 0.3, calc);
        }
      }
      col = c_weather(I, si, col * I.tint, saturate1(0.6 - hb) + cr * 0.2, hb, m, &rough, &moss);
      (*s).albedo = col; (*s).roughness = rough;
      (*s).normal = normalize(I.N + pert * 2.2 * m.pbr.z);
      (*s).height = hb; (*s).cavity = saturate1(0.6 - hb); (*s).ao *= 0.6 + 0.6 * hb;
    }
    case ${KIND.turf}u: {
      let q = select(I.uv, P.xz, abs(I.N.y) > 0.5);
      let a = c_det(q * 0.08, 0, c_lod(0.08, I.fp)); let b = c_det(q * 0.9, 1, c_lod(0.9, I.fp)); let c = c_det(q * 3.0, 0, c_lod(3.0, I.fp));
      var col = mix(m.color2.rgb, m.baseColor.rgb, saturate1(a.r * 1.4 - 0.2 + (b.b - 0.5))) * (0.7 + 0.6 * c.a);
      col = mix(col, col * vec3f(1.5, 1.0, 0.55), world.seasonW.z * 0.7);
      col = mix(col, col * vec3f(0.9, 1.15, 0.8), world.seasonW.x);
      (*s).albedo = col * I.tint; (*s).normal = c_applyN(I, -(b.xy * 2.0 - 1.0) * 0.8); (*s).height = b.b; (*s).roughness = 0.95;
    }
    case ${KIND.ice}u: {
      let a = c_det(I.uv * vec2f(3.0, 0.7), 0, 0.0).r;
      (*s).albedo = m.baseColor.rgb * (0.8 + 0.3 * a); (*s).roughness = 0.12 + a * 0.2; (*s).translucency = 0.6; (*s).specular = 0.6;
    }
    case ${KIND.clock}u: {
      let q = I.uv; // -1..1
      let tex = textureSampleLevel(cArt, cSmp, vec2f(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5), i32(m.params.x), max(0.0, log2(I.fp * 512.0 / max(si.user.y, 1.0))));
      (*s).albedo = mix(vec3f(luminance(tex.rgb * tex.rgb)), tex.rgb * tex.rgb, 0.75) * 0.55;
      let gold = tex.a;
      (*s).metallic = gold * 0.8; (*s).roughness = mix(0.5, 0.3, gold);
      (*s).emissive = (tex.rgb * tex.rgb) * vec3f(1.0, 0.72, 0.42) * m.params.y * smoothstep(0.1, 0.7, c_night()) * (1.0 - gold * 0.5) * ccfg.a.y;
      (*s).snowMask = 0.0;
    }
    case ${KIND.water}u: {
      let t = world.time.x;
      let a = c_det(P.xz * 0.35 + vec2f(t * 0.03, t * 0.02), 1, 1.0).xy - 0.5; let b = c_det(P.xz * 0.6 - vec2f(t * 0.025, -t * 0.03), 1, 1.0).xy - 0.5;
      let g = (a + b) * 0.25 * m.params.x;
      (*s).albedo = m.baseColor.rgb; (*s).roughness = 0.05; (*s).normal = normalize(vec3f(g.x, 1.0, g.y)); (*s).specular = 0.5;
      let ice = smoothstep(0.4, 0.9, world.weather2.y);
      (*s).albedo = mix((*s).albedo, vec3f(0.45, 0.5, 0.55), ice); (*s).roughness = mix(0.05, 0.3, ice);
    }
    case ${KIND.dark}u: { (*s).albedo = m.baseColor.rgb * I.tint; (*s).specular = m.pbr.w; }
    default: {
      let a = c_det(I.uv * 0.5 * m.color2.a + P.zx * 0.1, 0, c_lod(0.5, I.fp));
      let b = c_det(I.uv * 1.5, 1, c_lod(1.5, I.fp));
      var col = mix(m.baseColor.rgb, m.color2.rgb, saturate1((a.r - 0.5) * 2.0 + 0.5)) * I.tint;
      col = mix(col, vec3f(0.02), I.soot);
      (*s).albedo = col * (1.0 + I.wear * 0.2);
      (*s).roughness = clamp(m.pbr.x + (a.g - 0.5) * 0.2, 0.05, 1.0);
      (*s).normal = c_applyN(I, -(b.xy * 2.0 - 1.0) * 0.4 * m.pbr.z);
      (*s).height = b.b;
    }
  }
  // macro occlusion baked in vertex ao also slightly affects direct light for depth in crevices
  (*s).albedo *= mix(1.0, si.extra.x, 0.4) * mix(1.0, moc, 0.6);
  (*s).ao *= moc;
  // lamplight spilling from a window onto its reveals
  if (!lit && si.user.y > 0.001 && (*s).interior < 0.5) {
    let wi = u32(select(si.user.x, si.instParams.y, si.instParams.y > 0.5) + 0.5);
    let W2 = c_fill(c_win(wi, 0u), c_win(wi, 2u));
    let nk = smoothstep(0.1, 0.7, c_night());
    if (nk > 0.0 && wi > 0u && si.user.y > 0.004) { let fl = u32(W2.w + 0.5); let sp = saturate1(si.user.y); let sc2 = select(c_warm(W2.x), vec3f(1.0, 0.6, 0.45), (fl & 2u) != 0u);
      (*s).emissive += (*s).albedo * sc2 * c_grp(lightGroup(si.group).rgb, fl) * min(W2.y, 1.6) * ccfg.a.x * nk * sp * sp * select(0.75, 0.4, (fl & 3u) != 0u); }
  }
  if (world.weather2.y > 0.001 && kind != ${KIND.window}u && kind != ${KIND.lamp}u) { c_snow(I, si, s, kind == ${KIND.slate}u || kind == ${KIND.sheet}u); }
}`;
