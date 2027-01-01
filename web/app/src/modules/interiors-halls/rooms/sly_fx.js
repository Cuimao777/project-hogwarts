// Slytherin common room: lake glazing, projected caustics, light shafts and stand-in lake life.
import { Kit, v3, lerp, clamp, PI, TAU, rng, noise2 } from '../kit.js';
import { BAYS, BAY, GLASS_Z, WIN, XW, ZN, ZS, winOutline } from './sly_arch.js';
import { tube } from './sly_geo.js';

const f = (v) => v.toFixed(4);

// U[0] origin.xyz, daylight        U[1] caustic gain, shaft gain, glass gain, advanced water
// U[2] light colour rgb, room level U[3] lamp row z, fill gain, reference luminance, lamp height
// U[4] ambient rgb, grade gain      U[5] lamp glow rgb, bounce gain
// U[6] falloff per metre, shadow depth, warm lift, reference luminance   U[7] rgb shadow tint, w strength
const code = /* wgsl */`
@group(3) @binding(0) var<uniform> sU: array<vec4f, 8>;
const S_BAY = ${f(BAY)};
const S_GZ = ${f(GLASS_Z)};
const S_SILL = ${f(WIN.sill)};
const S_HW = ${f(WIN.w / 2)};
const S_WH = ${f(WIN.h)};
const S_XW = ${f(XW)};
const S_ZN = ${f(ZN)};
const S_ZS = ${f(ZS)};

// signed distance inside the arched opening (positive inside), q = (x from centre, y from sill)
fn sAperture(q: vec2f) -> f32 {
  let sy = S_WH - S_HW;
  if (q.y > sy) { return S_HW - length(vec2f(q.x, q.y - sy)); }
  return min(S_HW - abs(q.x), q.y);
}
fn sCell(x: f32) -> f32 { return clamp(round(x / S_BAY), -2.0, 2.0); }

// Animated cellular web: distance to the nearest cell border.
fn sWeb(p: vec2f, t: f32) -> f32 {
  let i = floor(p); let fr = fract(p);
  var d1 = 8.0; var d2 = 8.0;
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) {
    let g = vec2f(f32(x), f32(y));
    let h = hash22(i + g);
    let o = 0.5 + 0.42 * sin(t * (0.6 + h * 0.5) + h * 6.2831);
    let r = g + o - fr; let d = dot(r, r);
    if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
  } }
  return sqrt(d2) - sqrt(d1);
}
// Caustic light. p in cells. blur 0..1 widens the filaments. Mean is about 0.25.
fn sCaustic(p: vec2f, t: f32, blur: f32) -> f32 {
  let w = tnoise(p * 0.03 + vec2f(t * 0.007, t * 0.004)).rg - 0.5;
  let w2 = tnoise(p * 0.09 - vec2f(t * 0.011, -t * 0.008)).gr - 0.5;
  let q = p + w * 3.0 + w2 * 1.1;
  let e1 = sWeb(q, t * 0.8);
  let e2 = sWeb(rot2(1.1) * (q + w2 * 0.8) * 1.6 + vec2f(3.1, t * 0.06), t * 1.1);
  let k = mix(6.0, 2.2, blur);
  let a = exp(-e1 * k); let b = exp(-e2 * k * 0.8);
  // filaments come and go, brightest where they cross
  let gate = smoothstep(-0.18, 0.2, w2.x + w.y * 0.6);
  let c = a * (0.25 + 0.75 * gate) + b * 0.35 * (1.2 - gate) + a * b * 2.2;
  return c * mix(1.0, 0.65, blur);
}
fn sCausticCheap(p: vec2f, t: f32) -> f32 {
  let a = tnoise(p * 0.09 + vec2f(t * 0.012, t * 0.008));
  let b = tnoise(p * 0.13 - vec2f(t * 0.01, -t * 0.011) + a.rg * 0.3);
  return pow(1.0 - saturate1(b.b * 1.5), 3.0) * 1.4 + pow(1.0 - saturate1(a.b * 1.7), 4.0) * 0.6;
}

// Direction the lake light travels into the room (downward and inward).
const S_LD = vec3f(0.06, -0.5, -1.0);

fn sHit(p: vec3f, d: f32) -> vec3f {
  let h = p - S_LD * d;
  let ci = sCell(h.x);
  let fan = 1.0 + d * 0.03;
  return vec3f((h.x - ci * S_BAY) / fan, (h.y - S_SILL - 1.9) / (1.0 + d * 0.04) + 1.9, ci);
}
// Light reaching room-local point p straight through the windows. Returns (mask, depthIn, cell).
fn sBeam(p: vec3f, soft: f32) -> vec3f {
  let d = S_GZ - p.z;
  if (d < 0.0) { return vec3f(0.0); }
  let q = sHit(p, d);
  let sd = sAperture(q.xy);
  let w = soft + d * 0.04;
  return vec3f(smoothstep(-w, w, sd), d, q.z);
}
// shadow of the glazing bars
fn sBars(p: vec3f) -> f32 {
  let d = S_GZ - p.z;
  let q = sHit(p, d).xy;
  let w = 0.03 + d * 0.01;
  var m = 1.0;
  if (q.y < 2.0) { let bx = abs(fract((q.x + 1.8) / 0.72 + 0.5) - 0.5) * 0.72; m = smoothstep(0.0, w * 2.0, bx); m = min(m, smoothstep(0.0, w * 1.6, abs(q.y - 1.0))); }
  m = min(m, smoothstep(0.0, w * 2.2, abs(q.y - 2.0)));
  return mix(m, 1.0, saturate1(0.3 + d * 0.05));
}

// ---- lake medium ----
fn sMedium(rd: vec3f, depth: f32) -> vec3f {
  let day = sU[0].w;
  let up = rd.y;
  let deep = vec3f(0.0015, 0.009, 0.010);
  let mid = vec3f(0.008, 0.075, 0.05);
  let high = vec3f(0.07, 0.38, 0.24);
  var c = mix(deep, mid, smoothstep(-0.3, 0.1, up));
  c = mix(c, high, smoothstep(0.08, 0.65, up));
  let nightC = c * vec3f(0.07, 0.13, 0.17) + vec3f(0.001, 0.005, 0.006) * (0.7 + up);
  return mix(nightC, c, day) * exp(-max(depth - 13.0, -8.0) * 0.03);
}
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let mode = (*v).user.x;
  let t = world.time.x;
  if (mode > 0.5 && mode < 1.5) {
    // full-screen quad hugging the near plane
    let q = (*v).localPos.xy;
    let n = view.camPos.w * 1.5;
    let th = view.camFwd.w * 1.02;
    (*v).worldPos = view.camPos.xyz + view.camFwd.xyz * n + view.camRight.xyz * q.x * th * view.camRight.w * n + view.camUp.xyz * q.y * th * n;
  } else if (mode > 1.5 && mode < 2.5) {
    // kelp sway
    let w = (*v).extra.y; let p = (*v).worldPos; let ph = (*v).user.y;
    let a = w * w * 1.3;
    (*v).worldPos = p + vec3f(sin(t * 0.5 + ph + p.y * 0.25) * a + sin(t * 1.3 + ph * 3.0 + p.y) * 0.08 * w, 0.0, cos(t * 0.4 + ph * 1.7 + p.y * 0.2) * a * 0.6);
  } else if (mode > 3.5 && mode < 4.5) {
    // shoal of fish circling; localPos is the fish vertex, origin of the shoal in instOrigin-free form
    let id = (*v).user.y;
    let h = hash33(vec3f(id * 91.7, 3.1, 7.7));
    let grp = floor(id * 3.0);
    let g = hash33(vec3f(grp, 1.0, 5.0));
    let dir = select(-1.0, 1.0, g.x > 0.5);
    let sp = (0.035 + g.y * 0.02) * dir;
    let a = t * sp + g.z * 6.28 + (h.x - 0.5) * 0.5;
    let R = vec2f(14.0, 3.5 + g.y * 2.5);
    let c = sU[0].xyz + vec3f(0.0, 1.8 + g.x * 2.0, 18.0 + g.z * 3.0);
    let off = (h - 0.5) * vec3f(2.5, 1.6, 2.5) + vec3f(sin(t * 0.7 + id * 40.0), sin(t * 0.9 + id * 70.0) * 0.5, cos(t * 0.6 + id * 20.0)) * 0.25;
    let pos = c + vec3f(cos(a) * R.x, sin(a * 2.0 + g.x * 5.0) * 0.8, sin(a) * R.y) + off;
    let fw = normalize(vec3f(-sin(a) * R.x, cos(a * 2.0 + g.x * 5.0) * 1.6, cos(a) * R.y) * dir);
    let rt = normalize(cross(vec3f(0, 1, 0), fw)); let upv = cross(fw, rt);
    var l = (*v).localPos * (1.1 + h.y * 1.0);
    l.x += sin(t * 9.0 + id * 50.0 + l.z * 14.0) * 0.03 * saturate1(0.5 - l.z * 4.0);
    let n = (*v).localNormal;
    (*v).worldPos = pos + rt * l.x + upv * l.y + fw * l.z;
    (*v).worldNormal = rt * n.x + upv * n.y + fw * n.z;
  } else if (mode > 4.5) {
    // a vast slow shape passing far out in the murk
    let ph = fract(t / 150.0 + 0.42);
    let x = mix(-70.0, 70.0, ph);
    var l = (*v).localPos;
    let tail = saturate1(-l.x / 22.0);
    l.y += sin(t * 0.8 + l.x * 0.35 + l.z) * 1.4 * tail;
    l.z += cos(t * 0.6 + l.x * 0.3 + l.y) * 1.0 * tail;
    (*v).worldPos = sU[0].xyz + vec3f(x, 5.0 + sin(t * 0.1) * 1.2, 34.0) + l * 0.8;
  }
}`;

const SURF = `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) { (*s).alpha = 1.0; }`;

const SHADE = /* wgsl */`
fn sGlass(si: SurfaceInput) -> vec4f {
  let O = sU[0].xyz; let day = sU[0].w; let adv = sU[1].w; let gain = sU[1].z;
  let t = world.time.x;
  let P = si.worldPos; let lp = P - O;
  let rd = -si.V;
  let inside = view.camPos.z < P.z;
  let suv = si.fragCoord * view.viewport.zw;
  let ci = sCell(lp.x);
  let q = vec2f(lp.x - ci * S_BAY, lp.y - S_SILL);
  // old thick glass: gentle waviness
  let wob = (tnoise(q * 0.35 + ci * 0.37).rg - 0.5) * 0.05 + (tnoise(q * 1.3 + 0.2).rg - 0.5) * 0.012;
  var N = normalize(vec3f(wob.x, wob.y, select(1.0, -1.0, inside)));
  let nv = saturate1(dot(N, si.V));
  let F = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  if (!inside) {
    // seen from the lake: a faint sheen only
    let g = vec3f(0.02, 0.07, 0.05) * sU[2].w;
    return vec4f(g * 0.5, 0.12 + F * 0.3);
  }
  // reflection of the dim room with a few lamp glints
  let R = reflect(rd, N);
  var env = sU[4].rgb * (1.0 + R.y * 0.6);
  // lamps hang in a row; intersect reflection with their plane
  let tl = (lp.z - sU[3].x) / max(-R.z, 0.05);
  let hl = lp + R * tl;
  let lc = sCell(hl.x) * S_BAY;
  let dl = length(vec2f(hl.x - lc, hl.y - sU[3].w));
  env += sU[5].rgb * (exp(-dl * dl * 14.0) * 0.5 + exp(-dl * 1.5) * 0.03);
  var refl = env * F * 1.2;

  let edge = sAperture(q);
  let grime = smoothstep(0.5, 0.0, edge) * (0.5 + tnoise(q * 0.8 + ci).r) + smoothstep(0.6, 0.0, q.y) * 0.3 * tnoise(q * 2.0).g;

  let rawD = sceneDepthAt(si.fragCoord);
  let fd = max(dot(P - view.camPos.xyz, view.camFwd.xyz), 1e-3);
  var thick = 400.0;
  if (rawD > 0.0) { thick = max(linearDepth(rawD) - fd, 0.0) * (si.dist / fd); }
  // distance to the surface
  let depth = world.world.x - P.y;
  var tSurf = 1e4;
  if (rd.y > 0.001) { tSurf = depth / rd.y; }
  let len = min(thick, tSurf);

  // drifting motes in three parallax layers
  var motes = 0.0;
  for (var k = 0; k < 3; k++) {
    let dist = 1.2 + f32(k) * 2.2;
    let tt = dist / max(rd.z, 0.15);
    if (tt < len) {
      let m = (P + rd * tt).xy + vec2f(t * 0.05 * (1.0 + f32(k) * 0.3), sin(t * 0.2 + f32(k)) * 0.2 - t * 0.015);
      let cs = 0.45 + f32(k) * 0.25;
      let cell = floor(m / cs); let h = hash22(cell + f32(k) * 17.0);
      let cpos = (cell + 0.2 + h * 0.6) * cs + vec2f(sin(t * 0.5 + h.x * 30.0), cos(t * 0.4 + h.y * 30.0)) * 0.04;
      let r = (0.006 + h.y * 0.008) * (1.0 + f32(k) * 0.5);
      let px = max(r, si.footprint * (1.0 + tt / si.dist));
      motes += (1.0 - smoothstep(px * 0.3, px * 1.3, length(m - cpos))) * step(0.72, hash12(cell + 3.3)) * (r * r) / (px * px) * (1.0 - f32(k) * 0.25);
    }
  }
  // sparse rising bubbles near the frame
  var bub = 0.0;
  {
    let col = floor(q.x * 2.5); let hb = hash12(vec2f(col, ci));
    if (hb > 0.72) {
      let y = fract(q.y * 0.35 - t * (0.12 + hb * 0.1) + hb * 7.0);
      let seg = floor(q.y * 0.35 - t * (0.12 + hb * 0.1) + hb * 7.0);
      let bx = (col + 0.5) / 2.5 + sin(q.y * 9.0 + t * 3.0 + hb * 20.0) * 0.02;
      for (var j = 0; j < 3; j++) {
        let cy = 0.3 + f32(j) * 0.07 + hash12(vec2f(seg, col + f32(j))) * 0.05;
        let dd = length(vec2f(q.x - bx - (f32(j) - 1.0) * 0.03, (y - cy) / 0.35));
        let rr = 0.012 + 0.01 * hash12(vec2f(seg + f32(j), ci));
        bub += smoothstep(rr, rr * 0.7, dd) * (0.35 + smoothstep(rr * 0.4, rr, dd));
      }
    }
  }

  // light shafts in the water
  var rays = 0.0;
  let Ld = normalize(vec3f(world.lightDir.x * 0.5, 1.0, world.lightDir.z * 0.5));
  let rl = min(len, 36.0);
  let jit = ign(si.fragCoord + f32(view.info.w % 16u) * 5.588);
  for (var k = 0; k < 8; k++) {
    let s = (f32(k) + jit) / 8.0 * rl;
    let p = P + rd * s;
    let sp = p.xz + Ld.xz / Ld.y * (world.world.x - p.y);
    let n = tnoise(sp * 0.035 + vec2f(t * 0.004, t * 0.003)).r * 0.65 + tnoise(sp * 0.09 - vec2f(t * 0.006, 0.0)).g * 0.35;
    rays += smoothstep(0.55, 0.7, n) * exp(-s * 0.06) * exp(-max(world.world.x - p.y, 0.0) * 0.05);
  }
  rays *= rl / 8.0 * 0.14;
  let rayCol = mix(vec3f(0.006, 0.022, 0.028), vec3f(0.16, 0.5, 0.36), day);
  let moteCol = mix(vec3f(0.02, 0.06, 0.06), vec3f(0.35, 0.7, 0.55), day);

  if (adv > 0.5) {
    // the lake module renders the medium (thinned behind our glazing); restore some depth and a green cast
    let k = 1.0 - exp(-max(len - 4.0, 0.0) * 0.03);
    let grade = sMedium(rd, depth) * sU[4].w;
    var c = grade * (k * 0.7 + 0.06) + rayCol * rays * 0.15 + moteCol * (motes * 0.4 + bub * 0.2);
    var a = 0.4 * k + 0.05;
    c = c * gain * (1.0 - grime * 0.5) + refl;
    a = saturate1(a + F * 0.5 + grime * 0.3);
    return vec4f(c, a);
  }

  // stand-in medium over the real scene
  let ext = vec3f(0.11, 0.052, 0.06);
  let T = exp(-ext * len);
  var bg = sceneColorAt(suv + wob * 0.08);
  // compress and tint whatever lies behind
  let bl = luminance(bg);
  let bgn = bg / (1.0 + bl * 1.5);
  let amb = mix(vec3f(0.03, 0.07, 0.09), vec3f(0.5, 1.0, 0.8), day);
  var behind = mix(vec3f(luminance(bgn)), bgn, 0.5) * amb * 0.9;
  if (rawD > 0.0) {
    let nt = textureLoad(sceneNormalTex, vec2i(si.fragCoord), 0);
    let wp = P + rd * thick;
    if (abs(nt.w - 0.4375) < 0.003) { behind = bg; } // our own lake life is pre-lit
    else {
      let nn = normalize(nt.xyz + vec3f(0, 1e-4, 0));
      behind = behind * 0.5 + amb * 0.05 * (0.4 + 0.6 * saturate1(nn.y)) * (0.5 + sCausticCheap(wp.xz * 0.5, t));
    }
  }
  var med = sMedium(rd, depth);
  let tq = P + rd * min(len, 14.0);
  med *= 0.8 + 0.4 * tnoise3(tq * 0.03 + vec3f(t * 0.004, 0.0, 0.0)).r;
  var c = behind * T + med * (1.0 - T);
  // shimmering underside of the surface
  if (tSurf < thick && rd.y > 0.05) {
    let sp = P + rd * tSurf;
    let sh = sCausticCheap(sp.xz * 0.35, t * 0.8);
    c += rayCol * sh * exp(-tSurf * 0.07) * 0.8;
  }
  c += rayCol * rays + moteCol * (motes * 0.6 + bub * 0.3);
  c *= gain * (1.0 - grime * 0.6);
  c += refl;
  // keep a sliver of true transmission for anything translucent out in the lake
  let a = saturate1(0.9 + 0.1 * (1.0 - T.g) );
  return vec4f(c * a, a);
}

fn sRoomLight(si: SurfaceInput) -> vec4f {
  let O = sU[0].xyz; let t = world.time.x;
  let suv = si.fragCoord * view.viewport.zw;
  let rawD = sceneDepthAt(si.fragCoord);
  let cam = view.camPos.xyz - O;
  let rd = viewRay(suv);
  let cosF = max(dot(rd, view.camFwd.xyz), 1e-3);
  var tEnd = 60.0;
  if (rawD > 0.0) { tEnd = linearDepth(rawD) / cosF; }
  let col = sU[2].rgb;
  let cg = sU[1].x; let sg = sU[1].y;
  var add = vec3f(0.0); var dim = 0.0;
  let K = sU[6];

  if (rawD > 0.0 && cg > 0.0) {
    let p = cam + rd * tEnd;
    if (abs(p.x) < S_XW + 0.3 && p.z > S_ZN - 0.15 && p.z < S_GZ + 0.05 && p.y > -0.2 && p.y < 5.7) {
      let nt = textureLoad(sceneNormalTex, vec2i(si.fragCoord), 0);
      let N = normalize(nt.xyz + vec3f(0, 1e-5, 0));
      let src = textureSampleLevel(sceneColorTex, linearClamp, suv, 0.0).rgb;
      let ao = select(1.0, textureSampleLevel(aoTex, linearClamp, suv, 0.0).r, world.render.x > 0.0);
      let d = S_GZ - p.z;
      let fp = tEnd * view.camFwd.w * 2.0 * view.viewport.w;
      let fade = saturate1(fp * 14.0 - 0.25);
      // 1. direct pool through the aperture
      let b = sBeam(p, 0.08);
      var L = 0.0;
      if (b.x > 0.001) {
        let Ld = normalize(-S_LD);
        let nl = saturate1(dot(N, Ld) * 1.1 + 0.2);
        // project onto a plane that suits both floors and walls
        let q = vec2f(p.x + p.y * 0.5, p.z * 0.7 + p.y * 0.9) * 1.9;
        var cs = 0.25;
        if (fade < 1.0) { cs = mix(sCaustic(q, t, saturate1(0.1 + d * 0.07 + fp * 10.0)), 0.25, fade); }
        // caustic light gathers under the windows and dies away toward the inner wall
        let fall = exp(-max(d - 3.0, 0.0) * K.x);
        L += b.x * nl * fall * (0.15 + cs * 2.0) * sBars(p);
      }
      // 2. light bounced upward onto the vault and walls
      let ci = sCell(p.x);
      var up = 0.0;
      for (var k = -1; k <= 1; k++) {
        let c2 = ci + f32(k);
        if (abs(c2) > 2.5) { continue; }
        let wc = vec3f(c2 * S_BAY, 1.0, S_GZ + 1.0);
        let dv = wc - p; let dist = length(dv); let dn = dv / dist;
        let spread = 1.6 + d * 0.25;
        let m = 1.0 - smoothstep(spread * 0.4, spread * 1.2, abs(p.x - wc.x));
        up += m * saturate1(dot(N, dn) * 0.8 + 0.2) * exp(-max(d - 2.0, 0.0) * K.x * 1.1);
      }
      up *= smoothstep(0.8, 2.6, p.y) * sU[5].w;
      if (up > 0.02) {
        let q = vec2f(p.x + p.z * 0.2, p.y * 0.9 - p.z * 0.8) * 1.5;
        var cs = 0.25;
        if (fade < 1.0) { cs = mix(sCaustic(q + 7.3, t * 0.8, saturate1(0.3 + d * 0.06 + fp * 10.0)), 0.25, fade); }
        L += up * (0.06 + cs * 1.2);
      }
      // broad fill from the window wall
      let fill = exp(-max(d - 1.0, 0.0) * 0.35) * saturate1(N.z * 0.6 + 0.4) * sU[3].y;
      // let the surface texture show through the added light
      let lum = luminance(src);
      // spare the hearth and let surface texture show through
      let hearth = 1.0 - 0.8 * (1.0 - smoothstep(3.0, 8.0, length(p.xz - vec2f(S_XW, 1.3))));
      let tex = clamp(0.5 + lum / max(sU[3].z, 1e-3) * 0.5, 0.45, 1.7);
      add += col * (L * cg + fill) * tex * hearth * mix(1.0, ao, 0.85);
      // the body of the room sinks into shadow; firelight, candle pools and glowing lamps are spared
      let fire = 1.0 - smoothstep(2.5, 7.5, length((p - vec3f(S_XW - 1.0, 1.2, 1.3)) * vec3f(1.0, 1.3, 1.0)));
      let warm = max(smoothstep(0.15, 0.45, (src.r - src.g) / max(src.r, 1e-4)) * smoothstep(K.w * 0.3, K.w * 1.5, lum), fire * 0.85);
      let hot = smoothstep(K.w * 8.0, K.w * 30.0, lum);
      let deep = smoothstep(2.5, 11.0, d);
      let edge = (1.0 - smoothstep(S_XW - 0.6, S_XW + 0.3, abs(p.x))) * smoothstep(S_ZN - 0.15, S_ZN - 0.02, p.z);
      let k2 = (1.0 - warm * 0.9) * (1.0 - hot) * mix(0.7, 1.0, edge);
      dim = K.y * mix(0.4, 1.0, deep) * k2;
      // what remains in the shadows leans toward deep emerald
      let tk = sU[7].w * k2;
      add += mix(src, vec3f(lum), 0.6) * sU[7].rgb * tk * (1.0 - dim);
      dim = 1.0 - (1.0 - dim) * (1.0 - tk);
      add += src * vec3f(1.0, 0.6, 0.28) * warm * K.z * (1.0 - hot);
    }
  }

  // volumetric shafts
  if (sg > 0.0) {
    // clip the ray to the lit slab of the room
    let bmin = vec3f(-S_XW, 0.0, -3.5); let bmax = vec3f(S_XW, 5.0, S_GZ);
    let inv = 1.0 / select(rd, vec3f(1e-5), abs(rd) < vec3f(1e-5));
    let ta = (bmin - cam) * inv; let tb = (bmax - cam) * inv;
    let t0 = max(max(max(min(ta.x, tb.x), min(ta.y, tb.y)), min(ta.z, tb.z)), 0.0);
    let t1 = min(min(min(max(ta.x, tb.x), max(ta.y, tb.y)), max(ta.z, tb.z)), tEnd);
    if (t1 > t0) {
      let n = 14;
      let ds = (t1 - t0) / f32(n);
      let jit = ign(si.fragCoord + f32(view.info.w % 32u) * 5.588);
      var acc = 0.0;
      for (var k = 0; k < n; k++) {
        let p = cam + rd * (t0 + (f32(k) + jit) * ds);
        let b = sBeam(p, 0.1);
        if (b.x > 0.01) {
          let h = p - S_LD * b.y;
          let st = tnoise(vec2f(h.x * 0.21 + t * 0.01, h.y * 0.12 + t * 0.006)).r;
          let dust = tnoise3(p * 0.12 + vec3f(t * 0.01, t * 0.004, 0.0)).g;
          acc += b.x * exp(-b.y * 0.3) * (0.08 + 2.0 * smoothstep(0.48, 0.68, st)) * (0.6 + 0.8 * dust) * smoothstep(0.3, 2.5, b.y);
        }
      }
      let mu = dot(rd, normalize(-S_LD));
      let ph = 0.6 + 1.2 * pow(saturate1(mu * 0.5 + 0.5), 3.0);
      add += col * acc * ds * sg * ph;
    }
  }
  return vec4f(add, dim);
}

fn sLife(si: SurfaceInput) -> vec4f {
  let mode = si.user.x; let day = sU[0].w; let t = world.time.x;
  let N = si.normal; let P = si.worldPos;
  let Ld = normalize(vec3f(0.2, 1.0, 0.3));
  let lightC = mix(vec3f(0.012, 0.03, 0.04), vec3f(0.55, 1.0, 0.8), day);
  let alb = si.color.rgb;
  let dif = saturate1(dot(N, Ld) * 0.6 + 0.4);
  let depthK = exp(-max(world.world.x - P.y - 8.0, 0.0) * 0.06);
  var c: vec3f;
  if (mode < 2.5) { // kelp
    let tr = 0.5 + 0.5 * abs(dot(N, Ld));
    c = alb * lightC * (0.08 + tr * 0.45) * si.extra.x;
  } else if (mode < 3.5) { // rock
    let n = tnoise3(P * 0.15).r * 0.6 + tnoise3(P * 0.7).g * 0.4;
    let cs = sCausticCheap(P.xz * 0.6 + P.y * 0.2, t) * saturate1(N.y);
    c = alb * (0.4 + n * 1.2) * lightC * (0.04 + dif * dif * dif * 0.7 + cs * 0.7) * si.extra.x;
  } else if (mode < 4.5) { // fish
    let gl = pow(saturate1(dot(reflect(-si.V, N), Ld)), 8.0);
    c = alb * lightC * (0.08 + dif * dif * 0.5 + gl * 2.5);
  } else {
    c = alb * lightC * (0.05 + dif * 0.3);
  }
  c *= depthK;
  // faint bioluminescence
  c += vec3f(0.1, 0.8, 0.6) * si.extra.z * (0.25 + 0.2 * sin(t * 1.5 + P.x * 3.0 + P.y)) * mix(1.0, 0.3, day);
  return vec4f(c, 1.0);
}

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  let mode = si.user.x;
  if (PASS_KIND <= 1u) { return sLife(si); }
  if (mode < 0.5) { return sGlass(si); }
  if (view.info.x != 0u) { discard; }
  return sRoomLight(si);
}`;

function kelp(k, x, y0, z, H, R) {
  const ph = R() * 6.28, n = 12, lean = [R.range(-1.5, 1.5), R.range(-1, 1)];
  const at = (t) => [x + lean[0] * t * t + Math.sin(t * 5 + ph) * 0.4 * t, y0 + H * t, z + lean[1] * t * t + Math.cos(t * 4 + ph) * 0.3 * t];
  k.user(2, ph);
  const tone = R.range(0.7, 1.2);
  k.c(0.08 * tone, 0.12 * tone, 0.05 * tone);
  const stem = Array.from({ length: n + 1 }, (_, i) => at(i / n));
  tube(k, stem, (t) => 0.06 * (1 - t * 0.6), { seg: 3, pen: (t) => { k.sway(t); k.occ(0.5 + 0.5 * t); } });
  // fronds only where they can be seen
  const t0 = clamp((-3 - y0) / H, 0.1, 0.8), leaves = Math.round(H * (1 - t0) * 2.6);
  for (let i = 0; i < leaves; i++) {
    const t = t0 + ((1 - t0) * i) / leaves, p = at(t), a = i * 2.4 + ph, L = R.range(1.0, 2.0) * (1.1 - t * 0.5), w = R.range(0.14, 0.24);
    const dx = Math.cos(a), dz = Math.sin(a), g = R.range(0.8, 1.3) * tone;
    k.c(0.11 * g, 0.17 * g, 0.06 * g);
    const base = k.vcount;
    for (let j = 0; j <= 4; j++) {
      const s = j / 4, out = L * s * 0.7, up = L * (s * 1.0 - s * s * 0.4), ww = w * Math.sin(Math.min(1, s * 1.05 + 0.08) * PI) + 0.01, tw = Math.sin(s * 6 + i) * 0.1;
      k.sway(Math.min(1, t + s * 0.08)); k.occ(0.5 + 0.5 * s);
      k.v(p[0] + dx * out - dz * ww, p[1] + up + tw, p[2] + dz * out + dx * ww, -dz * 0.5, 0.7, dx * 0.5, 0, s);
      k.v(p[0] + dx * out + dz * ww, p[1] + up - tw, p[2] + dz * out - dx * ww, dz * 0.5, 0.7, -dx * 0.5, 1, s);
    }
    for (let j = 0; j < 4; j++) { const q = base + j * 2; k.quadIdx(q, q + 1, q + 3, q + 2); }
  }
  k.pen(); k.user(2, ph);
}

function crag(k, x, y0, z, H, r, seed, lean = 0.4) {
  k.user(3, 0); k.c(0.16, 0.17, 0.15);
  const at = (u, v) => {
    const a = u * TAU, c = Math.cos(a), s = Math.sin(a);
    const n = noise2(c * 1.3 + seed, v * 3 + s * 1.3, seed) * 0.5 + noise2(c * 3 + seed, v * 9 + s * 3, seed + 1) * 0.2;
    const rr = r * (1.3 - v * 0.85) * (1 + n) * (v > 0.8 ? Math.sqrt(Math.max(0, 1 - ((v - 0.8) / 0.2) ** 2)) : 1) * (1 + 0.1 * Math.sin(v * 26 + seed));
    return [x + c * rr + v * v * r * lean, y0 + v * H, z + s * rr * 0.85];
  };
  k.surf(16, 14, at, { wrap: true, face: (p) => [p[0] - x, 0.2, p[2] - z], pen: (u, v) => { k.occ(0.35 + 0.65 * v); k.user(3, 0); } });
  return at;
}

function buildLife(room, mat) {
  const ctx = room.ctx, R = rng('sly_lake');
  const k = new Kit(16384); k.push(room.M); k.material(mat);
  const bed = (x, z) => { const w = room.W(x, 0, z); const h = ctx.terrain ? ctx.terrain.heightAt(w[0], w[2]) - room.y : -8; return clamp(h, -20, -3); };
  // ledge of rock under the windows
  for (let x = -22; x <= 22; x += 3.4) { const y0 = bed(x, 12) - 1; crag(k, x + R.range(-1, 1), y0, 12 + R() * 1.2, -y0 + R.range(-0.4, 0.6), R.range(1.8, 2.6), R.int(1, 99), 0); }
  // crags framing each view, layered in depth
  const spots = [[-17.5, 17, 4.5, 2.4], [-10, 23, 6, 3], [-4.2, 16.5, 2.2, 1.8], [3.6, 25, 7, 3.2], [9.8, 17.5, 3.4, 2], [16.5, 22, 6.5, 3], [24, 18, 5, 3], [-25, 20, 5, 3], [-1, 31, 8, 4], [12, 32, 9, 4], [-14, 33, 8, 4]];
  const glows = [];
  for (const [x, z, top, r] of spots) {
    const y0 = bed(x, z) - 1, at = crag(k, x, y0, z, top - y0, r, R.int(1, 99), R.range(-0.6, 0.6));
    crag(k, x + r * 1.1 * R.sign(), y0, z + R.range(-1, 1.5), (top - y0) * R.range(0.55, 0.75), r * 0.7, R.int(1, 99));
    for (let i = 0; i < 6; i++) glows.push(at(R.range(0.55, 0.95), R.range(0.6, 0.95)));
  }
  // glowing anemones
  k.user(3, 0); k.edge(1); k.c(0.2, 0.5, 0.4);
  for (const p of glows) k.ball(p[0], p[1], p[2] - 0.05, R.range(0.06, 0.12), 1, 5, { rings: 3 });
  k.pen();
  // kelp: clumps at the flanks of each window, sparser further out
  for (const bx of BAYS) for (const s of [-1, 1]) {
    const n = R.int(2, 3);
    for (let i = 0; i < n; i++) { const x = bx + s * R.range(1.6, 3.2), z = R.range(13.5, 19), y0 = bed(x, z); kelp(k, x, y0, z, -y0 + R.range(2.5, 7), R); }
  }
  for (let i = 0; i < 26; i++) { const x = R.range(-28, 28), z = R.range(19, 34), y0 = bed(x, z); kelp(k, x, y0, z, Math.min(15 - y0, -y0 + R.range(2, 10)), R); }
  // fish
  k.pop();
  const fk = new Kit(4096); fk.material(mat);
  for (let i = 0; i < 90; i++) {
    fk.user(4, (i + 0.5) / 90); fk.c(0.5, 0.6, 0.6);
    const b = fk.vcount, L = 0.22;
    const V = [[0, 0, L], [0.035, 0, 0.05], [0, 0.07, 0.03], [-0.035, 0, 0.05], [0, -0.06, 0.03], [0, 0, -L * 0.7], [0, 0.08, -L * 1.2], [0, -0.08, -L * 1.2]];
    for (const p of V) { const n = v3.norm([p[0] * 3, p[1] * 2 + 0.01, p[2] * 0.3 + (p[0] === 0 ? 0.05 : 0)]); fk.vertex(p[0], p[1], p[2], n[0] + (Math.abs(p[0]) < 1e-3 ? 0.3 : 0), n[1], n[2], 0, 0); }
    for (let j = 0; j < 4; j++) { const a = b + 1 + j, c = b + 1 + ((j + 1) % 4); fk.tri(b, a, c); fk.tri(b + 5, c, a); }
    fk.tri(b + 5, b + 6, b + 7);
  }
  // leviathan silhouette
  fk.user(5, 0); fk.c(0.05, 0.06, 0.06);
  const body = []; for (let i = 0; i <= 12; i++) body.push([lerp(12, -6, i / 12), 0, 0]);
  tube(fk, body, (t) => 0.2 + 3.2 * Math.sin(Math.min(1, t * 1.05) * PI * 0.85) , { seg: 12, caps: true });
  for (const s of [-1, 1]) fk.face([11, 0, 0], [5, 0, s * 6], [3, 0, 0], null, [0, 1, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, L = i < 2 ? 26 : 15 + (i % 3) * 2, pts = [];
    for (let j = 0; j <= 12; j++) { const t = j / 12, r = 1.5 + t * 3 + Math.sin(t * 5 + i) * 0.8; pts.push([-5 - t * L, Math.cos(a) * r, Math.sin(a) * r]); }
    tube(fk, pts, (t) => (i < 2 ? 0.45 : 0.8) * (1 - t * 0.9), { seg: 6 });
  }
  return { k, fk };
}

export const isAdvancedWater = (w) => !!(w && (w.state?.cameraMode !== undefined || w.settings?.interiorCaustics !== undefined || typeof w.addSwell === 'function'));

export async function createLakeFX(room, W, o = {}) {
  const ctx = W.ctx;
  const U = new Float32Array(32);
  const buf = ctx.gpu.createBuffer({ label: 'sly.fx', size: U.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shader = await ctx.renderer.createShader({ name: 'sly_lake', code, vertex: VERT, surface: SURF, shade: SHADE, bindings: [{ type: 'uniform', resource: buf }] });
  if (shader.failed) return null;
  const reg = (n, d) => { const id = ctx.materials.register('halls_' + n, { shader, castShadow: false, color: [1, 1, 1], ...d }); W.mats.ids.set(n, id); return id; };
  const glass = reg('sly_lakeglass', { renderClass: 'transparent', doubleSided: true, interior: true });
  const light = reg('sly_lakelight', { renderClass: 'transparent', doubleSided: true, interior: true });
  const life = reg('sly_lakelife', { renderClass: 'opaque', doubleSided: true, roughness: 0.4375, wet: 0, snow: 0 });

  // glazing
  const g = new Kit(256); g.push(room.M); g.material(glass); g.user(0, 0);
  for (const bx of BAYS) g.tf(bx, WIN.sill, GLASS_Z, PI, () => g.poly(winOutline(0.05, 14, 0.05), 0));
  const gb = room.addBatch(ctx.scene.add(g, { name: 'halls.sly.glass', layers: 'interior', castShadow: false, sortBias: -500 }), 0);

  // sun blocker: keeps raw sunlight out of the drowned hall
  const sb = new Kit(64); sb.push(room.M); sb.m('black');
  sb.rectXY(-XW - 2, -1, XW + 2, 7, GLASS_Z - 0.3, 1);
  sb.rectXZ(-XW - 2, ZN - 2, XW + 2, GLASS_Z, 6.2, 1);
  sb.rectXZ(-XW - 16, ZN - 2, XW + 16, -3, 4.6, 1);
  sb.rectXY(-XW - 16, -1, -XW - 1, 5, -3.5, 1); sb.rectXY(XW + 1, -1, XW + 16, 5, -3.5, 1);
  room.addBatch(ctx.scene.add(sb, { name: 'halls.sly.sunblock', layers: 'interior', castShadow: true, shadowOnly: true, shelter: false, shadowDistance: 200 }), 0);

  // projected light
  const q = new Kit(8); q.material(light); q.user(1, 0);
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) q.vertex(x, y, 0, 0, 0, 1, x, y);
  q.quadIdx(0, 1, 2, 3);
  const lb = room.addBatch(ctx.scene.add(q, { name: 'halls.sly.light', layers: 'interior', castShadow: false, noCull: true, sortBias: -1000 }), 1);

  const tune = { caustic: 0.36, shaft: 0.012, glass: 1.1, fill: 0.004, night: 0.25, ref: 0.03, up: 0.5, grade: 0.6, fall: 0.3, dim: 0.4, warm: 0.3, tint: [0.65, 1.1, 0.88], tintK: 0.35, ...(o.tune || {}) };
  const fx = { tune, U, glass: gb, light: lb, adv: false, life: [] };

  const setup = () => {
    let w = null; try { w = ctx.services.get('water'); } catch { /* none */ }
    fx.adv = isAdvancedWater(w);
    if (!fx.adv && !fx.life.length) {
      const { k, fk } = buildLife(room, life);
      fx.life.push(room.addBatch(ctx.scene.add(k, { name: 'halls.sly.life', layers: 'noReflect', castShadow: false, maxDistance: 120, boundsPadding: 2 }), 0));
      fx.life.push(room.addBatch(ctx.scene.add(fk, { name: 'halls.sly.fish', layers: 'noReflect', castShadow: false, noCull: true }), 1));
      W.stats.tris += k.triangleCount + fk.triangleCount;
    }
  };
  W.onStart.push(setup);

  const update = () => {
    const wd = ctx.world, day = clamp(wd.daylight ?? 1, 0, 1);
    const oc = wd.weather?.overcast || 0, storm = wd.weather?.storm || 0;
    const k = lerp(tune.night, 1, day) * (1 - 0.3 * oc * day) * (1 - 0.3 * storm) * W.gain;
    const dc = [0.14, 1.0, 0.55], nc = [0.12, 0.72, 0.7];
    U.set([room.cx, room.y, room.cz, day], 0);
    U.set([tune.caustic * k, tune.shaft * k, tune.glass, fx.adv ? 1 : 0], 4);
    U.set([lerp(nc[0], dc[0], day), lerp(nc[1], dc[1], day), lerp(nc[2], dc[2], day), room.level], 8);
    U.set([o.lampZ ?? 2.5, tune.fill * k, tune.ref, o.lampY ?? 3.3], 12);
    U.set([0.03, 0.04, 0.035, tune.grade], 16);
    U.set([0.25 * room.level, 1.0 * room.level, 0.5 * room.level, tune.up], 20);
    U.set([tune.fall, tune.dim, tune.warm, tune.ref * W.gain], 24);
    U.set([...tune.tint, tune.tintK], 28);
    ctx.gpu.write(buf, U);
  };
  update();
  room.updaters.push(update);
  fx.update = update;
  return fx;
}
