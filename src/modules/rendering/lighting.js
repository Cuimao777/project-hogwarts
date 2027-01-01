// PBR lighting: GGX with multiscatter compensation, specular AA, thin and thick translucency, cloth sheen,
// sky-visibility ambient, per-room interior lighting, irradiance-volume bounce, SSGI and SSR.

export const AMBIENT_WGSL = /* wgsl */`
fn rxSkyIrr(n: vec3f) -> vec3f {
  let up = rxP(RX_AMB_UP).rgb; let side = rxP(RX_AMB_SIDE).rgb; let down = rxP(RX_AMB_DOWN).rgb;
  var c = select(mix(side, down, saturate1(-n.y * 1.2)), mix(side, up, n.y), n.y > 0.0);
  // azimuthal variation: the sky is brighter toward the sun
  let S = rxP(RX_AMB_SUN);
  c += S.rgb * saturate1(dot(n, normalize(vec3f(world.lightDir.x, 0.25, world.lightDir.z))) * 0.8 + 0.2) * (1.0 - abs(n.y) * 0.6);
  if (S.w > 0.0) { c += world.lightColor.rgb * S.w * saturate1(dot(n, normalize(vec3f(-world.lightDir.z - world.lightDir.x * 0.6, 0.35, world.lightDir.x - world.lightDir.z * 0.6)))); }
  return c;
}
// Large-scale sky visibility at p. Returns visibility in x.
fn rxSkyVis(p: vec3f, n: vec3f) -> f32 {
  let k = rxP(RX_GI).z;
  if (k <= 0.0) { return 1.0; }
  let t = rxTerrain(p.xz);
  var v = mix(t.b, 1.0, saturate1((p.y - t.r) / 150.0));
  let q = p + n * 1.2;
  let nm = rxNear(q.xz);
  if (nm.a > 0.0) {
    let below = nm.r - q.y;
    var nv = nm.g;
    // under an overhang or roof: visibility falls with depth below the cover and recovers near openings
    if (below > 0.8) {
      let open = saturate1(1.0 - (nm.b - q.y) / max(below, 1.0));
      nv = mix(0.25, 0.7, open) * mix(1.0, 0.8, saturate1(below / 10.0));
      nv = mix(nm.g, nv, smoothstep(0.8, 2.5, below));
    } else { nv = mix(nv, 1.0, saturate1(-below / 12.0)); }
    v = mix(v, min(v, nv * 1.08), nm.a);
  }
  return mix(1.0, clamp(v, 0.2, 1.0), k);
}
fn rxOutdoorIrr(p: vec3f, n: vec3f) -> vec3f {
  let v = rxSkyVis(p, n);
  let sky = rxSkyIrr(n);
  // occluded sky is partly replaced by bounce from surrounding surfaces
  let bounce = rxP(RX_AMB_DOWN).rgb * 1.2 + rxP(RX_AMB_SIDE).rgb * 0.15;
  return (sky * v + bounce * (1.0 - v) * 0.6 * rxP(RX_GI).x) * world.skyZenith.w;
}
fn rxRoomIrr(id: u32, p: vec3f, n: vec3f) -> vec3f {
  let G = rxP(RX_GI);
  if (id == 0u) { return world.camInterior.rgb * (0.75 + 0.25 * n.y); }
  let a = rxRoom(id, 0u); let b = rxRoom(id, 1u);
  let amb = rxRoom(id, 2u); let win = rxRoom(id, 3u); let wd = rxRoom(id, 4u).xyz; let bo = rxRoom(id, 5u).rgb; let wc = rxRoom(id, 6u);
  let hN = saturate1((p.y - a.y) / max(b.y, 1.0));
  let K = select(rxP(RX_IN1).y, 0.0, a.z < -5000.0);
  var c = amb.rgb * mix(0.8 + 0.2 * n.y, 0.72 + 0.38 * n.y, K) * mix(0.9, 1.1, hN);
  // window daylight falls off with distance into the room
  let toW = wc.xyz - p; let dw = length(toW);
  let fall = clamp(1.5 - dw / max(wc.w * 1.3, 2.0), mix(0.35, 0.25, K), 1.5);
  let dirW = normalize(mix(wd, toW / max(dw, 1e-3), 0.5) + vec3f(0, 0.15, 0));
  let wr = mix(0.4, 0.25, K);
  c += win.rgb * fall * saturate1(dot(n, dirW) * (1.0 - wr) + wr) * (1.0 + 0.2 * K);
  // uniform interreflection; the irradiance volume carries the local part near the camera
  let vf = select(0.0, rxVolFade(rxVolUVW(p)), rxP(RX_GI3).w > 0.0);
  var bk = (0.85 + 0.15 * n.y + 0.1 * max(-n.y, 0.0));
  if (K > 0.0) {
    // bounce gathers at lamp height and thins toward the ceiling and the far corners
    let hy = p.y - a.y;
    let band = mix(1.15, 0.5, smoothstep(2.5, max(b.y, 5.0), hy));
    let dd = p.xz - a.xz;
    let lq = abs(vec2f(dd.x * b.z - dd.y * b.w, dd.x * b.w + dd.y * b.z)) / max(vec2f(a.w, select(b.x, a.w, b.x < 0.0)), vec2f(1.0));
    let edge = mix(1.1, 0.8, smoothstep(0.6, 1.25, length(lq)));
    bk = mix(bk, (0.78 + 0.3 * n.y) * band * edge, K);
  }
  c += bo * mix(1.0, mix(0.45, rxP(RX_IN2).y, K), vf) * bk * G.x;
  return c * G.y;
}
fn rxFindRoom(p: vec3f, n: vec3f, interior: f32) -> u32 {
  var id = 0u;
  let tries = select(1, 2, interior > 0.5) + i32(rxP(RX_QUAL2).w);
  for (var k = 0; k < tries; k++) {
    id = rxRoomAt(p + n * select(0.35, 1.0, k == 1), select(0.0, 2.0, k == 1));
    if (id != 0u) { break; }
  }
  return id;
}
fn ambientDiffuse(p: vec3f, n: vec3f, interior: f32) -> vec3f {
  var o = vec3f(0.0); var i = vec3f(0.0);
  if (interior < 1.0) { o = rxOutdoorIrr(p, n); }
  if (interior > 0.0) { i = rxRoomIrr(rxFindRoom(p, n, interior), p, n) + rxLightVolN(p, n) * rxP(RX_GI).x; }
  return mix(o, i, interior);
}
// Box-projected procedural interior reflection.
fn rxRoomSpec(id: u32, p: vec3f, r: vec3f, rough: f32) -> vec3f {
  if (id == 0u) { return world.camInterior.rgb * 1.5; }
  let a = rxRoom(id, 0u); let b = rxRoom(id, 1u);
  let amb = rxRoom(id, 2u).rgb; let win = rxRoom(id, 3u); let wd = rxRoom(id, 4u).xyz; let bo = rxRoom(id, 5u).rgb;
  let d = p.xz - a.xz;
  let lp = vec3f(d.x * b.z - d.y * b.w, p.y - a.y - b.y * 0.5, d.x * b.w + d.y * b.z);
  let lr = vec3f(r.x * b.z - r.z * b.w, r.y, r.x * b.w + r.z * b.z);
  let ext = vec3f(a.w, b.y * 0.5, select(b.x, a.w, b.x < 0.0));
  let inv = 1.0 / select(lr, vec3f(1e-4), abs(lr) < vec3f(1e-4));
  let tt = max((ext - lp) * inv, (-ext - lp) * inv);
  let t = max(min(tt.x, min(tt.y, tt.z)), 0.0);
  let hit = lp + lr * t;
  let bl = rough * rough;
  let base = (amb + bo) * 0.9 + rxLightVol(p).rgb * 0.6;
  let hy = hit.y / max(ext.y, 0.5);
  var c = base * mix(0.55, 1.0, smoothstep(-1.0, 0.3, hy)) * mix(1.0, 0.7, smoothstep(0.5, 1.0, hy));
  let onWall = step(min(tt.x, tt.z), tt.y);
  let along = select(hit.x, hit.z, tt.x < tt.z);
  let blur = 0.15 + rough * 2.0;
  let bay = abs(fract(along / 6.0) - 0.5) * 6.0;
  let wy = hit.y + ext.y;
  let top = min(b.y * 0.8, 14.0);
  let pane = (1.0 - smoothstep(1.0 - blur * 0.4, 1.0 + blur, bay)) * smoothstep(1.0 - blur, 1.3, wy) * (1.0 - smoothstep(top, top + 0.3 + blur, wy)) * onWall;
  let hd = normalize(vec3f(hit.x * b.z + hit.z * b.w, 0.0, -hit.x * b.w + hit.z * b.z) + vec3f(1e-4, 0, 0));
  let sideW = saturate1(dot(hd, wd) * 0.7 + 0.6);
  c += win.rgb * mix(pane, 0.15 * onWall, bl) * sideW * 6.0;
  if (win.w > 0.5 && r.y > 0.0) { c = mix(c, sampleEnv(r, rough) * 0.8, (1.0 - onWall) * step(0.0, lr.y)); }
  // scattered warm sources
  let cellq = vec2f(along / 3.0, wy / 3.0); let cid = floor(cellq); let cf = fract(cellq) - 0.5 - (hash22(cid) - 0.5) * 0.5;
  let lamp = exp(-dot(cf, cf) / (0.004 + bl * 0.2)) * step(0.6, hash12(cid + 3.1)) * onWall;
  c += bo * mix(lamp * 12.0, 0.3, saturate1(bl * 3.0));
  return mix(c, base, bl * 0.6) * rxP(RX_GI).y;
}
fn ambientSpecular(p: vec3f, r: vec3f, rough: f32, interior: f32) -> vec3f {
  var o = vec3f(0.0); var i = vec3f(0.0);
  if (interior < 1.0) { o = sampleEnv(r, rough) * world.skyZenith.w; }
  if (interior > 0.0) { i = rxRoomSpec(rxFindRoom(p, r, interior), p, r, rough); }
  return mix(o, i, interior);
}
`;

export const LIGHTING_WGSL = /* wgsl */`
fn dGGX(nh: f32, a: f32) -> f32 { let a2 = a * a; let d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d); }
fn vSmith(nv: f32, nl: f32, a: f32) -> f32 {
  let a2 = a * a;
  let gv = nl * sqrt(nv * nv * (1.0 - a2) + a2); let gl = nv * sqrt(nl * nl * (1.0 - a2) + a2);
  return 0.5 / max(gv + gl, 1e-5);
}
fn fSchlick(f0: vec3f, vh: f32) -> vec3f { let f = 1.0 - vh; let f2 = f * f; return f0 + (1.0 - f0) * (f2 * f2 * f); }
fn rxEnvAB(rough: f32, nv: f32) -> vec2f {
  let c0 = vec4f(-1.0, -0.0275, -0.572, 0.022); let c1 = vec4f(1.0, 0.0425, 1.04, -0.04);
  let r = rough * c0 + c1; let a004 = min(r.x * r.x, exp2(-9.28 * nv)) * r.x + r.y;
  return vec2f(-1.04, 1.04) * a004 + r.zw;
}
fn envBRDF(f0: vec3f, rough: f32, nv: f32) -> vec3f { let ab = rxEnvAB(rough, nv); return f0 * ab.x + ab.y; }

struct Brdf { diff: vec3f, f0: vec3f, a: f32, N: vec3f, V: vec3f, nv: f32, trans: f32, sheen: f32 };
var<private> rxThick: f32;      // 0 thin sheet (leaf, cloth), 1 thick medium (skin, wax)
var<private> rxMS: vec3f = vec3f(1.0); // multiple-scattering compensation

fn rxCharlie(nh: f32, r: f32) -> f32 { let inv = 1.0 / max(r, 0.07); let s2 = max(1.0 - nh * nh, 0.0078125); return (2.0 + inv) * pow(s2, inv * 0.5) / TAU; }

fn evalLight(b: Brdf, L: vec3f, rad: vec3f, specScale: f32) -> vec3f {
  let nl = dot(b.N, L);
  var res = vec3f(0.0);
  let H = normalize(L + b.V);
  if (nl > 0.0) {
    let nh = saturate1(dot(b.N, H)); let vh = saturate1(dot(b.V, H));
    let F = fSchlick(b.f0, vh);
    let spec = min(dGGX(nh, b.a) * vSmith(b.nv, nl, b.a) * F * rxMS, vec3f(80.0)) * specScale;
    // Burley-style diffuse retro-reflection, kept subtle
    let fd90 = 0.5 + 2.0 * sqrt(b.a) * vh * vh;
    let fl = 1.0 + (fd90 - 1.0) * pow(1.0 - nl, 5.0); let fv = 1.0 + (fd90 - 1.0) * pow(1.0 - b.nv, 5.0);
    res = (b.diff * (1.0 - F) * (fl * fv / PI) + spec) * nl;
    if (b.sheen > 0.0) { res += (b.diff * 0.8 + 0.08) * b.sheen * rxCharlie(nh, 0.5) * 0.25 / (4.0 * (nl + b.nv - nl * b.nv) + 1e-3) * nl * 2.0; }
  }
  if (b.sheen > 0.0) {
    // fibres catch light past the terminator and rim when backlit
    let wrap = saturate1((nl + 0.45) / 1.45) - saturate1(nl);
    let rim = pow(1.0 - b.nv, 3.0) * saturate1(nl + 0.6) * (0.2 + 0.8 * saturate1(dot(b.V, -L) * 0.5 + 0.5));
    res += (b.diff + 0.02) * b.sheen * (wrap * 0.5 + rim * 0.6) / PI;
  }
  if (b.trans > 0.0) {
    let tcol = b.diff * mix(vec3f(1.0), b.diff / max(max(b.diff.r, max(b.diff.g, b.diff.b)), 1e-3), 0.5);
    if (rxThick > 0.5) {
      // wrapped, per-channel scattering across the terminator
      let w = vec3f(0.5, 0.25, 0.15) * (0.5 + b.trans);
      let wrapped = max((vec3f(nl) + w) / ((1.0 + w) * (1.0 + w)), vec3f(0.0));
      res += b.diff * max(wrapped - vec3f(max(nl, 0.0)), vec3f(0.0)) / PI * 1.6 + b.diff * wrapped * vec3f(0.25, 0.08, 0.04) / PI * b.trans;
      let bl = pow(saturate1(dot(b.V, -normalize(L + b.N * 0.4))), 3.0);
      res += tcol * vec3f(1.0, 0.55, 0.35) * bl * b.trans * 0.5 / PI;
    } else {
      let fwd = pow(saturate1(dot(b.V, -normalize(L + b.N * 0.3))), 4.0);
      let back = saturate1(-nl) * 0.45 + fwd * 1.1 + 0.08;
      res += tcol * b.trans * back / PI;
      // soft wrap for canopies
      res += b.diff * b.trans * max(saturate1(nl * 0.5 + 0.5) - max(nl, 0.0), 0.0) * 0.35 / PI;
    }
  }
  return res * rad;
}

fn rxMultiBounce(ao: f32, alb: vec3f) -> vec3f {
  let a = 2.0404 * alb - 0.3324; let b = -4.7951 * alb + 0.6417; let c = 2.7552 * alb + 0.6903;
  return max(vec3f(ao), ((ao * a + b) * ao + c) * ao);
}

// Sparse ice-crystal glints. Cell size follows the pixel footprint so they stay about a pixel or two wide.
fn rxGlint(P: vec3f, N: vec3f, V: vec3f, L: vec3f, fp: f32) -> f32 {
  let lv = log2(max(fp * 4.0, 0.012));
  let l0 = floor(lv); let fr = lv - l0;
  let H = normalize(L + V);
  // project onto the dominant plane so every cell can hold a glint
  let an = abs(N);
  var uv = P.xz;
  if (an.x > an.y && an.x > an.z) { uv = P.zy; } else if (an.z > an.y) { uv = P.xy; }
  var acc = 0.0;
  for (var k = 0; k < 2; k++) {
    let cs = exp2(l0 + f32(k));
    let q = uv / cs; let c = floor(q);
    let h = hash33(vec3f(c, (l0 + f32(k)) * 17.0));
    if (h.x < 0.9) { continue; }
    let o = fract(q) - 0.5 - (h.yz - 0.5) * 0.5;
    let spot = saturate1(1.0 - length(o) * 3.2);
    let fn_ = normalize(mix(N, H, 0.45) + (hash33(vec3f(c, 3.7 + l0)) - 0.5) * 1.1);
    let g = smoothstep(0.95, 0.995, dot(fn_, H));
    acc += spot * spot * g * select(1.0 - fr, fr, k == 1);
  }
  return acc;
}

fn shadeSurface(si: SurfaceInput, s: Surface) -> vec3f {
  var b: Brdf;
  let P = si.worldPos;
  b.N = s.normal; b.V = si.V; b.nv = max(dot(b.N, b.V), 1e-3);
  let Q = rxP(RX_QUAL);
  var rough = clamp(s.roughness, 0.045, 1.0);
  // specular anti-aliasing: geometric normal variance + shading-normal deviation at distance
  if (Q.z > 0.0) {
    let dev = 1.0 - saturate1(dot(s.normal, si.normal));
    let kern = min(gNormalVar * 0.5 + dev * saturate1(si.footprint * 20.0) * 0.5, 0.18) * Q.z;
    let a2 = rough * rough * rough * rough;
    rough = sqrt(sqrt(saturate1(a2 + kern)));
  }
  b.a = rough * rough;
  b.diff = s.albedo * (1.0 - s.metallic);
  b.f0 = mix(vec3f(0.08 * s.specular), s.albedo, s.metallic);
  b.trans = s.translucency; b.sheen = s.sheen;
  let ab = rxEnvAB(rough, b.nv);
  rxMS = 1.0 + b.f0 * (1.0 / max(ab.x + ab.y, 0.2) - 1.0);
  let fl = si.mat.ids.y;
  rxThick = 0.0;
  if (b.trans > 0.0) {
    let leafy = (fl & (MAT_FOLIAGE | MAT_DOUBLE_SIDED)) != 0u || s.albedo.g > s.albedo.r * 1.05 || gMeshPass == 1u;
    rxThick = select(select(1.0, 0.0, leafy), 1.0, (fl & MAT_SUBSURFACE) != 0u);
  }

  let mainV = view.info.x == 0u && gMeshPass <= 1u;
  let suv = si.fragCoord * view.viewport.zw;
  var ss = vec4f(1.0);
  if (mainV && world.render.x > 0.0) { ss = textureSampleLevel(aoTex, linearClamp, suv, 0.0); }
  let ao = s.ao * mix(1.0, ss.r, world.render.x);

  // which room are we in
  var interior = s.interior;
  var room = 0u;
  let needRoom = interior > 0.0 || world.counts.x > 0u || rxP(RX_CAMROOM).y > 0.0;
  if (needRoom && rxP(RX_GRID).w > 0.5) {
    room = rxFindRoom(P, si.normal, interior);
    // unflagged props and characters standing inside a room are lit as interior
    if (room != 0u && interior < 0.5 && rxRoom(room, 7u).w < 0.1 && rxP(RX_GI4).w > 0.5) {
      if (rxRoomSDF(room, P + si.normal * 0.35) < -0.05 || rxRoomSDF(room, P) < -0.3) { interior = max(interior, 1.0 - rxRoomOpen(room) * 0.5); }
    }
  }

  var col = vec3f(0.0);
  let L = world.lightDir.xyz;
  let gnl = dot(si.normal, L);
  let micro = mix(1.0, ao, 0.35);
  var keyRad = vec3f(0.0);
  if ((gnl > -0.05 || b.trans > 0.0) && dot(world.lightColor.rgb, vec3f(1.0)) > 1e-5) {
    let backlit = b.trans > 0.0 && gnl < 0.1;
    var sh = sunShadow(select(P, P + L * select(0.25, 0.04, rxThick > 0.5), backlit), select(si.normal, L, backlit), si.fragCoord);
    if (b.trans <= 0.0) { sh *= smoothstep(-0.05, 0.15, gnl); }
    if (sh > 0.001) {
      keyRad = world.lightColor.rgb * sh * micro;
      if (rxSnow > 0.3 && si.dist < 900.0) {
        let gk = rxP(RX_SNOW).x * rxSnow * (1.0 - smoothstep(300.0, 900.0, si.dist));
        if (gk > 0.0) { col += keyRad * rxGlint(P, si.normal, b.V, L, si.footprint) * gk * mix(2.2, 0.8, smoothstep(20.0, 400.0, si.dist)); }
      }
      // turf response for vegetated ground that carries no translucency of its own:
      // forward-scattered glow through blades plus a soft grazing sheen
      if (b.trans <= 0.0 && rough > 0.7 && si.normal.y > 0.6 && s.metallic < 0.1) {
        let veg = saturate1((s.albedo.g - max(s.albedo.r, s.albedo.b)) / max(s.albedo.g, 1e-3) * 5.0) * (1.0 - interior);
        if (veg > 0.0) {
          let Lh = normalize(vec3f(L.x, 0.0, L.z) + vec3f(1e-4, 0, 0)); let Vh = normalize(vec3f(b.V.x, 0.0, b.V.z) + vec3f(1e-4, 0, 0));
          let c = dot(Lh, Vh); let gz = 1.0 - b.nv;
          let fwd = pow(saturate1(-c), 3.0) * gz; let retro = pow(saturate1(c), 2.0) * gz;
          col += (b.diff * vec3f(1.25, 1.3, 0.6) * fwd * 0.9 + b.diff * retro * 0.25 + (b.diff * 0.6 + 0.01) * gz * gz * gz * 0.25) / PI * world.lightColor.rgb * sh * veg * saturate1(L.y * 4.0) * ao;
        }
      }
    }
  }
  // lightning as a second directional light
  let F3 = rxP(RX_FLASH3);
  var flRad = vec3f(0.0); var flDir = vec3f(0, 1, 0);
  if (F3.w > 0.0) {
    flDir = normalize(rxP(RX_FLASH).xyz - P);
    var k = 1.0 - interior;
    if (room != 0u) { k = mix(saturate1(rxRoom(room, 2u).w * 3.0 + rxRoom(room, 3u).w), 1.0, 1.0 - interior); }
    flRad = rxP(RX_FLASH2).rgb * F3.w * k * ao;
  }

  // All lights share one BRDF call site: slot 0 = key, 1 = flash, 2.. = clustered punctual lights.
  let vd = dot(P - view.camPos.xyz, view.camFwd.xyz);
  let ci = clusterIndex(si.fragCoord, vd);
  let cnt = clusterCount(ci);
  let ik = rxP(RX_IN2).z * interior;
  let lmul = mix(1.0, ss.b, mix(0.8, 1.0, ik)) * mix(1.0, ao, mix(0.5, 0.7, ik));
  rxOwnLeak = true;
  var bl = b; let a0 = b.a;
  let cheap = Q.w < 0.5 || view.info.x == 1u;
  let lean = cnt > 12u && b.trans <= 0.0;
  for (var it = 0u; it < cnt + 2u; it++) {
    var Ld = L; var rad = keyRad; var spc = 1.0;
    if (it == 1u) { Ld = flDir; rad = flRad; }
    else if (it >= 2u) {
      let li = clusterGrid[clusterBase(ci) + it - 1u];
      let l = lights[li];
      var att = lightAttenuation(l, P);
      if (att <= 0.0) { continue; }
      let lr = u32(rxBuf[RX_LIGHT_BASE + li].x);
      if (lr != room) { att *= rxLeak(lr, room); if (att <= 0.0) { continue; } }
      let dv = l.posRadius.xyz - P; let dist = length(dv); Ld = dv / max(dist, 1e-4);
      rad = l.color.rgb * att;
      // soft knee on extreme near-field irradiance (wax around its own flame)
      let pk = max(rad.r, max(rad.g, rad.b));
      if (pk > 12.0) { rad *= (12.0 + (pk - 12.0) / (1.0 + (pk - 12.0) / 24.0)) / pk; }
      rad *= lmul;
      let nl = dot(b.N, Ld);
      if (cheap) { col += b.diff / PI * rad * max(nl, 0.0); continue; }
      // wider lobe for larger sources
      bl.a = clamp(a0 + l.color.w / (2.0 * max(dist, 0.1)), a0, 1.0);
      spc = l.extra.w;
      if (lean) {
        if (nl <= 0.0) { continue; }
        let H = normalize(Ld + b.V);
        let F = fSchlick(b.f0, saturate1(dot(b.V, H)));
        col += (b.diff * (1.0 - F) / PI + min(dGGX(saturate1(dot(b.N, H)), bl.a) * vSmith(b.nv, nl, bl.a) * F, vec3f(60.0)) * spc) * rad * nl;
        continue;
      }
    } else if (rad.r + rad.g + rad.b <= 0.0) { continue; }
    col += evalLight(bl, Ld, rad, spc);
  }

  rxOwnLeak = false;

  // indirect diffuse
  var irr = rxLightVolN(P, b.N) * rxP(RX_GI).x; var skyV = 1.0;
  if (interior < 1.0) {
    skyV = rxSkyVis(P, si.normal);
    let bounce = rxP(RX_AMB_DOWN).rgb * 1.2 + rxP(RX_AMB_SIDE).rgb * 0.15;
    irr += (rxSkyIrr(b.N) * skyV + bounce * (1.0 - skyV) * 0.6 * rxP(RX_GI).x) * world.skyZenith.w * (1.0 - interior);
  }
  if (interior > 0.0) { irr += rxRoomIrr(room, P, b.N) * interior; }
  let S2 = rxP(RX_SCREEN2);
  if (mainV && S2.x > 0.0) { irr += textureSampleLevel(gTex0, linearClamp, suv, 0.0).rgb * S2.x; }
  let aoc = rxMultiBounce(ao, b.diff);
  if (rxSnow > 0.0) {
    // light that has travelled through snow comes back blue
    irr *= mix(vec3f(1.0), vec3f(0.92, 0.99, 1.08), rxSnow * rxP(RX_SNOW2).z);
  }
  col += b.diff * irr * aoc;
  if (b.trans > 0.0) { col += b.diff * irr * b.trans * 0.3 * ao; }
  if (b.sheen > 0.0) { col += (b.diff + 0.04) * b.sheen * pow(1.0 - b.nv, 4.0) * irr * ao; }

  // indirect specular
  let R = reflect(-b.V, b.N);
  let F = b.f0 * ab.x + ab.y * saturate1(s.specular * 2.0 + s.metallic);
  var env = vec3f(0.0);
  if (interior < 1.0) {
    let Rd = normalize(mix(R, b.N, b.a * b.a));
    var e = sampleEnv(Rd, rough) * world.skyZenith.w;
    e = mix(rxP(RX_AMB_DOWN).rgb + rxP(RX_AMB_SIDE).rgb * 0.2, e, skyV * skyV);
    env = e * (1.0 - interior);
  }
  if (interior > 0.0) { env += rxRoomSpec(room, P, R, rough) * interior; }
  let so = saturate1(pow(b.nv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao);
  let hor = saturate1(1.0 + 1.2 * dot(R, si.normal));
  env *= so * hor * hor;
  if (mainV && rxP(RX_SCREEN).y > 0.0 && rough < 0.6) {
    let r4 = textureSampleLevel(rxViewB, linearClamp, suv, 0.0);
    let w = 1.0 - smoothstep(0.4, 0.6, rough);
    env = env * (1.0 - r4.a * w) + r4.rgb * w;
  }
  col += env * F * rxMS;
  return col + s.emissive;
}
`;
