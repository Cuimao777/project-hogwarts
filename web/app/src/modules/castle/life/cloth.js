// Flags streaming from poles and heraldic banners hanging on walls, drawn as one instanced batch.
import { ART } from '../mat/art.js';
import { castRays } from './probe.js';
import { list, num, clamp, seedOf, houseOf, rawGeo, regMat, LIFE_WGSL, f, TAU } from './util.js';

// user.x = part
const FLAG = 0, BANNER = 1, ROD = 2, FINIAL = 3, BRACKET = 4, LOOP = 5, TASSEL = 6;
const STANDOFF = 0.06;
const MAX_LOOPS = 14;

const CODE = LIFE_WGSL + /* wgsl */`
const castleLife_ART0: i32 = ${ART.gryff};
const castleLife_PENNANT: i32 = ${ART.pennant};

fn castleLife_field(h: i32) -> vec3f {
  switch (h) {
    case 0: { return vec3f(0.486, 0.082, 0.071); }
    case 1: { return vec3f(0.090, 0.271, 0.173); }
    case 2: { return vec3f(0.106, 0.184, 0.388); }
    case 3: { return vec3f(0.780, 0.604, 0.133); }
    default: { return vec3f(0.227, 0.122, 0.227); }
  }
}
fn castleLife_charge(h: i32) -> vec3f {
  switch (h) {
    case 0: { return vec3f(0.788, 0.592, 0.180); }
    case 1: { return vec3f(0.663, 0.678, 0.690); }
    case 2: { return vec3f(0.690, 0.478, 0.235); }
    case 3: { return vec3f(0.110, 0.102, 0.094); }
    default: { return vec3f(0.788, 0.627, 0.290); }
  }
}
fn castleLife_lin(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.0)), vec3f(2.2)); }

// ---------------- flag ----------------
struct CastleFlag { L: f32, H: f32, lift: f32, amp: f32, fast: f32, seed: f32, t: f32 };

// shape 0 swallowtail streamer, 1 pointed pennant, 2 swallowtail standard
fn castleLife_span(u: f32, shape: f32) -> f32 {
  if (shape < 0.5) { return mix(1.0, 0.86, smoothstep(0.4, 1.0, u)); }
  if (shape < 1.5) { return mix(1.0, 0.04, pow(saturate1((u - 0.32) / 0.68), 1.1)); }
  return 1.0;
}
fn castleLife_wave(F: CastleFlag, u: f32, v: f32) -> f32 {
  let ph = F.seed * 40.0;
  // heavy wool: long, slow waves
  let x = u * 2.2;
  let s1 = sin(x * 2.6 - F.t * 1.9 + ph + v * 1.6) + 0.35 * sin(x * 4.7 - F.t * 3.1 + ph * 1.7 - v * 2.2);
  let s2 = sin(x * 3.1 - F.t * 4.2 + ph + v * 1.5) + 0.4 * sin(x * 5.9 - F.t * 6.5 + ph * 2.3 - v * 2.2);
  return mix(s1, s2, F.fast);
}
// flag space: x downwind, y up, z sideways; origin at the top of the hoist
fn castleLife_flagPos(F: CastleFlag, u: f32, v: f32) -> vec3f {
  let slack = 1.0 - F.lift;
  let droop = slack * 1.15 + 0.16;
  let a0 = droop * 0.55; let da = droop * 0.9 + 0.01;
  let a = a0 + da * u;
  let env = pow(max(u, 0.0), 0.75);
  let shorten = 1.0 - 0.12 * env * F.lift;
  let along = F.L * (sin(a) - sin(a0)) / da * shorten;
  let down = F.L * (cos(a0) - cos(a)) / da * shorten;
  let bob = (sin(u * 4.5 - F.t * 1.4 + F.seed * 20.0) + 0.5 * sin(u * 8.0 - F.t * 2.3 + F.seed * 3.0)) * 0.025 * F.L * env;
  let ca = a * 0.45;
  let across = vec2f(-sin(ca), -cos(ca));
  let gather = 1.0 - slack * 0.3 * smoothstep(0.0, 0.5, u);
  let vv = v * F.H * gather;
  // deep diagonal folds hanging from the hoist
  let fold = (sin(v * 9.0 - u * 7.0 + F.seed * 9.0 + F.t * 0.5) + 0.5 * sin(v * 17.0 - u * 11.0 + F.seed * 4.0)) * (0.35 + slack) * 0.07 * F.H * smoothstep(0.0, 0.2, u);
  let twist = sin(u * 3.2 - F.t * 1.1 + F.seed * 5.0) * (v - 0.5) * F.H * 0.35 * env;
  let z = castleLife_wave(F, u, v) * F.amp * env + fold + twist;
  // the lower edge sags under its own weight
  let sag = sin(u * 3.14159) * v * F.H * 0.08 + v * v * u * F.H * 0.1;
  return vec3f(max(along + across.x * vv, 0.0) + 0.06, -down + across.y * vv + bob - sag, z);
}

// ---------------- banner ----------------
// fraction of the tail zone cut away at u (0 = tip reaches full length)
fn castleLife_cut(u: f32, shape: f32) -> f32 {
  let c = abs(u * 2.0 - 1.0);
  if (shape < 0.5) { return 1.0 - c; }
  if (shape < 1.5) { return c; }
  let k = u * 3.0; let fr = k - min(floor(k), 2.0);
  return abs(fr * 2.0 - 1.0);
}
fn castleLife_tail(w: f32, h: f32, shape: f32) -> f32 {
  var k = 0.6; if (shape > 0.5) { k = 0.5; } if (shape > 1.5) { k = 0.3; }
  return min(w * k, h * 0.2);
}
// slope |dY/dX| of the cut edge
fn castleLife_cutSlope(w: f32, tail: f32, shape: f32) -> f32 { return tail / (w / select(2.0, 6.0, shape > 1.5)); }

// outward offset of the cloth, never negative
fn castleLife_billow(u: f32, y: f32, w: f32, h: f32, seed: f32, push: f32, t: f32) -> f32 {
  let ph = seed * 50.0;
  let X = u * w; let Y = y * h;
  let nf = max(2.5, w / 0.75);
  let open = smoothstep(0.0, 0.3, y);
  let folds = (0.5 + 0.5 * sin(u * nf * TAU + ph + sin(Y * 0.7 + ph) * 0.9 + t * 0.3)) * 0.7
            + (0.5 + 0.5 * sin(u * nf * 1.7 * TAU + ph * 2.0 - Y * 0.6)) * 0.3;
  let sz = clamp(w / 1.6, 0.45, 2.0);
  let foldA = (0.06 + 0.16 * y) * sz * open;
  let breathe = 0.6 + 0.4 * sin(t * 0.9 + ph) * (0.6 + 0.4 * sin(t * 0.37 + ph * 3.0));
  let belly = 0.6 + 0.4 * sin(u * PI + 0.6 * sin(t * 0.5 + ph));
  let lift = pow(max(y, 0.0), 1.7) * push * breathe * belly * min(h, 9.0) * 0.06;
  let rip = (0.5 + 0.5 * sin(Y * 1.9 / sz - t * 2.6 + X * 1.4 + ph)) * (0.55 + 0.45 * sin(Y * 0.8 - t * 1.6 - X * 2.0 + ph * 1.3));
  let ripple = rip * smoothstep(0.05, 1.0, y) * (0.03 + push * 0.12) * sz;
  return max(folds * foldA + lift + ripple, 0.0);
}
`;

const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;                  // x kind (0 flag, 1 banner), y house, z length|width, w hoist|height
  let ic = instances[(*v).instIndex].color;  // x seed, y shape, z age, w bracket reach
  let part = i32((*v).user.x + 0.5);
  let lp = (*v).localPos; let uv = (*v).uv;
  let o = (*v).origin;
  let t = world.time.x;
  let isFlag = ip.x < 0.5;
  (*v).worldPos = o;
  (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0);
  (*v).color = vec4f(ic.x, ic.y, ic.z, select(1.0, 0.0, ic.w <= 0.0));
  if (isFlag != (part == ${FLAG})) { return; }
  if (part == ${BRACKET} && ic.w <= 0.0) { return; }
  let gain = castleLife_vmat((*v).instIndex).params.x;

  if (isFlag) {
    var F: CastleFlag;
    let w = castleLife_wind(o);
    let ws = length(w);
    F.L = ip.z; F.H = ip.w; F.seed = ic.x; F.t = t;
    F.lift = saturate1((1.0 - exp(-ws * 0.45)) * 0.95) * (1.0 - world.weather2.x * 0.3);
    F.fast = smoothstep(1.5, 6.0, world.wind.z * 6.0);
    F.amp = min(F.L * 0.1, F.H * 0.22) * (0.8 + 0.5 * saturate1(ws / 4.0)) * gain;
    var notch = 0.18; if (ic.y > 0.5) { notch = 0.0; } if (ic.y > 1.5) { notch = 0.0; }
    let sv = uv.y;
    let inner = 1.0 - abs(sv * 2.0 - 1.0);
    let u = select(uv.x, 0.6 + (uv.x - 0.6) * (1.0 - notch * inner / 0.4), uv.x > 0.6);
    let k = castleLife_span(u, ic.y);
    let vv = 0.5 + (sv - 0.5) * k;
    let p = castleLife_flagPos(F, u, vv);
    let pu = castleLife_flagPos(F, u + 0.015, vv) - p;
    let pv = castleLife_flagPos(F, u, vv + 0.05) - p;
    let n = normalize(cross(pv, pu) + vec3f(0.0, 0.0, 1e-7));
    var d = castleLife_dir(w);
    d = rot2(sin(t * 0.43 + ic.x * 30.0) * 0.10 + sin(t * 1.1 + ic.x * 11.0) * 0.04) * d;
    (*v).worldPos = o + castleLife_rotY(p, d.x, d.y);
    (*v).worldNormal = castleLife_rotY(n, d.x, d.y);
    (*v).worldTangent = castleLife_rotY(pu, d.x, d.y);
    (*v).uv = vec2f(u, vv);
    (*v).localPos = vec3f(sv, k, 1.0 - notch * inner - u);
    let pz = castleLife_flagPos(F, u + 0.06, vv).z + castleLife_flagPos(F, max(u - 0.06, 0.0), vv).z;
    (*v).extra = vec4f(mix(0.8, 1.0, F.lift), clamp((p.z - pz * 0.5) * 4.0 / max(F.H * 0.3, 0.3), -1.0, 1.0), 0.0, 0.0);
    return;
  }

  let R = mat3x3f((*v).model[0].xyz, (*v).model[1].xyz, (*v).model[2].xyz);
  let W = ip.z; let H = ip.w;
  let sc = clamp(W / 1.6, 0.5, 2.2);
  let so = ${f(STANDOFF)} * clamp(sc, 0.8, 1.6);
  var p = lp; var n = (*v).localNormal;
  (*v).worldTangent = R[0];
  if (part == ${BANNER} || part == ${TASSEL}) {
    let w = castleLife_wind(o - vec3f(0.0, H * 0.5, 0.0));
    let ws = length(w);
    let push = (0.3 + saturate1(ws / 5.0) * 0.9 + saturate1(dot(w, R[2].xz) / 4.0) * 0.4) * gain * (1.0 - world.weather2.x * 0.4);
    let tail = castleLife_tail(W, H, ic.y);
    let u = uv.x;
    let cut = castleLife_cut(u, ic.y);
    let len = H - tail * cut;
    let body = H - tail;
    var Y = select(uv.y / 0.75 * body, body + (uv.y - 0.75) / 0.25 * (len - body), uv.y > 0.75);
    if (part == ${TASSEL}) {
      if (cut > 0.01 || abs((*v).user.y - ic.y) > 0.5) { return; }
      Y = len;
    }
    let y01 = Y / H;
    let z = castleLife_billow(u, y01, W, H, ic.x, push, t);
    let side = clamp(dot(w, R[0].xz) / 5.0, -1.0, 1.0) * 0.03 * min(H, 8.0) * y01 * y01 * (0.7 + 0.3 * sin(t * 1.3 + ic.x * 20.0));
    p = vec3f((u - 0.5) * W + side, -Y + z * z / max(2.0 * H, 0.5) - 0.03 * sc, so + z);
    if (part == ${BANNER}) {
      let eu = 0.025; let ey = 0.015;
      let zx = castleLife_billow(u + eu, y01, W, H, ic.x, push, t) - z;
      let zy = castleLife_billow(u, y01 + ey, W, H, ic.x, push, t) - z;
      n = normalize(vec3f(-zx / (eu * W), zy / (ey * H), 1.0));
      (*v).uv = vec2f(u * W, Y);
      (*v).localPos = vec3f(u, y01, body);
      let zl = castleLife_billow(u - 0.08, y01, W, H, ic.x, push, t) + castleLife_billow(u + 0.08, y01, W, H, ic.x, push, t);
      (*v).extra = vec4f(mix(0.7, 1.0, smoothstep(0.0, 0.3, Y / sc)) * clamp(1.0 + (z - zl * 0.5) * 6.0 / sc, 0.7, 1.0), clamp((z - zl * 0.5) * 8.0 / sc, -1.0, 1.0), 0.0, 0.0);
    } else {
      let sw = -lp.y * 0.25;
      p += lp * sc + vec3f(sin(t * 2.0 + u * 9.0 + ic.x * 7.0) * sw, 0.0, 0.0);
    }
  } else if (part == ${ROD}) {
    p = vec3f(lp.x * (W * 0.5 + 0.14 * sc), lp.y * sc, so + lp.z * sc);
  } else if (part == ${FINIAL}) {
    p = vec3f((*v).user.y * (W * 0.5 + 0.14 * sc) + lp.x * sc, lp.y * sc, so + lp.z * sc);
  } else if (part == ${BRACKET}) {
    p = vec3f((*v).user.y * (W * 0.5 + 0.07 * sc) + lp.x * sc, lp.y * sc, so + lp.z * (so + ic.w));
  } else {
    let nl = clamp(floor(W / (0.42 * sc)), 3.0, ${f(MAX_LOOPS)});
    let i = (*v).user.y;
    if (i >= nl) { return; }
    p = vec3f(((i + 0.5) / nl - 0.5) * W + lp.x * sc, lp.y * sc, so + lp.z * sc);
  }
  (*v).worldPos = o + R * p;
  (*v).worldNormal = normalize(R * n);
}`;

const SURF = /* wgsl */`
fn castleLife_art(uv: vec2f, layer: i32, lod: f32) -> vec3f {
  return textureSampleLevel(cArt, linearClamp, clamp(uv, vec2f(0.003), vec2f(0.997)), layer, lod).rgb;
}
// Coverage of the charge colour in a two-tone, weathered heraldic texel.
fn castleLife_ink(c: vec3f, h: i32) -> f32 {
  let F = castleLife_field(h); let M = castleLife_charge(h);
  // black on gold: weathering multiplies, so separate by chroma
  if (h == 3) { return 1.0 - smoothstep(0.4, 0.68, (c.r - c.b) / max(c.r, 0.02)); }
  // least squares c = a*F + b*M
  let ff = dot(F, F); let mm = dot(M, M); let fm = dot(F, M); let cf = dot(c, F); let cm = dot(c, M);
  let det = max(ff * mm - fm * fm, 1e-5);
  let a = max((cf * mm - cm * fm) / det, 0.0); let b = max((cm * ff - cf * fm) / det, 0.0);
  return smoothstep(0.2, 0.8, b / max(a + b, 1e-3));
}
// Ink of one house's main charge; d in units of the charge radius.
fn castleLife_beast(h: i32, d: vec2f, lod: f32) -> f32 {
  if (abs(d.x) > 1.08 || abs(d.y) > 1.12) { return 0.0; }
  let p = vec2f(200.0, 420.0) + d * 135.0;
  return castleLife_ink(castleLife_art(p / vec2f(400.0, 1000.0), castleLife_ART0 + h, lod), h);
}
fn castleLife_quarter(i: i32) -> i32 { if (i == 2) { return 3; } if (i == 3) { return 2; } return i; }
fn castleLife_star(d: vec2f, aa: f32) -> f32 {
  let a = atan2(d.y, d.x); let r = length(d);
  let k = abs(fract(a / TAU * 8.0 + 0.5) - 0.5) * 2.0;
  let big = 1.0 - step(0.5, fract(floor(a / TAU * 8.0 + 0.5) * 0.5));
  let R = mix(select(0.65, 1.0, big > 0.5), 0.3, k);
  return 1.0 - smoothstep(R - aa, R + aa, r);
}
fn castleLife_band(x: f32, a: f32, b: f32, aa: f32) -> f32 { return smoothstep(a - aa, a + aa, x) * (1.0 - smoothstep(b - aa, b + aa, x)); }

fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let ip = si.instParams;
  let part = i32(si.user.x + 0.5);
  let house = i32(ip.y + 0.5);
  let fp = si.footprint;
  let P = si.worldPos;
  let seed = si.color.x; let shape = si.color.y; let age = si.color.z;
  (*s).alpha = 1.0;
  (*s).snowMask = 0.0;

  if (part >= ${ROD} && part <= ${BRACKET}) {
    let n = c_det(P.xy * 1.3 + P.z * 0.7, 0, 1.0);
    let rust = smoothstep(0.45, 0.7, n.r);
    var col = mix(vec3f(0.075, 0.072, 0.07), vec3f(0.12, 0.06, 0.03), rust * 0.7);
    var met = mix(0.7, 0.2, rust); var ro = mix(0.5, 0.8, rust);
    if (part == ${FINIAL}) { col = mix(vec3f(0.6, 0.42, 0.2), vec3f(0.22, 0.18, 0.11), rust * 0.6); met = 0.85; ro = 0.4; }
    (*s).albedo = col; (*s).metallic = met; (*s).roughness = ro; (*s).translucency = 0.0; (*s).sheen = 0.0;
    (*s).snowMask = 0.4; (*s).specular = 0.5;
    return;
  }
  let trimC = castleLife_charge(house);
  if (part == ${LOOP} || part == ${TASSEL}) {
    var c = castleLife_lin(castleLife_field(house)) * 0.45;
    if (part == ${TASSEL}) { c = castleLife_lin(select(trimC, vec3f(0.75, 0.58, 0.2), house == 3)) * 0.6 * (0.75 + 0.25 * sin(si.uv.y * 90.0)); }
    (*s).albedo = c; (*s).roughness = 0.85; (*s).sheen = 0.5; (*s).translucency = 0.1;
    return;
  }

  var col: vec3f; var pm: vec2f; var edge: f32; var gilt = 0.0;
  let isFlag = part == ${FLAG};
  if (isFlag) {
    let L = ip.z; let H = ip.w;
    let sv = si.localPos.x; let k = si.localPos.y;
    pm = vec2f(si.uv.x * L, si.uv.y * H);
    edge = min(min(sv, 1.0 - sv) * H * k, max(si.localPos.z, 0.0) * L);
    if (house < 4) {
      // a broad standard: the house beast inside a bordered field
      let rad = H * 0.36;
      let cc = vec2f(L * 0.43, H * 0.5);
      let ink = castleLife_beast(house, (pm - cc) / rad, max(0.0, log2(fp / rad * 135.0 * 1.6)));
      let e = min(edge, pm.x) / H; let aa = fp / H;
      let g = max(castleLife_band(e, 0.04, 0.09, aa), castleLife_band(e, 0.115, 0.13, aa) * saturate1(0.03 / aa));
      let mk = max(ink, g);
      col = mix(castleLife_field(house), trimC, mk);
      gilt = select(mk, 0.0, house == 3);
    } else {
      let q = vec2f(si.uv.x, sv);
      let asp = L / H;
      let inner = (q - vec2f(0.06 / asp, 0.06)) / vec2f(1.0 - 0.12 / asp, 0.88);
      let cell = clamp(floor(inner * 2.0), vec2f(0.0), vec2f(1.0));
      let qh = castleLife_quarter(i32(cell.x + cell.y * 2.0));
      let c = (inner * 2.0 - cell - 0.5) * vec2f(asp, 1.0) / 0.36;
      let ink = castleLife_beast(qh, c, max(0.0, log2(fp / H / 0.44 / 0.36 * 135.0 * 1.6)));
      col = mix(castleLife_field(qh), castleLife_charge(qh), ink);
      gilt = select(ink, 0.0, qh == 3);
      let e = min(min(q.x, 1.0 - q.x) * asp, min(q.y, 1.0 - q.y));
      let cr = min(abs(q.x - 0.5) * asp, abs(q.y - 0.5));
      let aa = fp / H;
      let g = max(1.0 - smoothstep(0.06 - aa, 0.06 + aa, e), 1.0 - smoothstep(0.014 - aa, 0.014 + aa, cr));
      col = mix(col, trimC, g); gilt = max(gilt, g);
    }
    let sleeve = 0.045 * clamp(H, 0.8, 2.0);
    col = mix(col, vec3f(0.55, 0.51, 0.44), 1.0 - smoothstep(sleeve - fp, sleeve + fp, pm.x));
  } else {
    let W = ip.z; let H = ip.w; let body = si.localPos.z;
    pm = si.uv;
    let u = pm.x / W;
    let tail = H - body;
    let toEnd = H - tail * castleLife_cut(u, shape) - pm.y;
    let slope = castleLife_cutSlope(W, tail, shape);
    let dEnd = toEnd / sqrt(1.0 + slope * slope);
    let dSide = min(pm.x, W - pm.x);
    edge = min(dSide, dEnd);
    let dAll = min(edge, pm.y);
    // art units: the authored banner is 400 wide
    let unit = W / 400.0;
    let aa = max(fp / unit, 0.7);
    let B = body / unit;
    if (house < 4) {
      let layer = castleLife_ART0 + house;
      // fit content [60..860] into the body; surplus length opens plain gaps, shortfall shrinks then crops
      let need = 800.0;
      let avail = B - 70.0 + tail / unit * select(0.0, 0.45, shape > 0.5 && shape < 1.5);
      let fit = clamp(avail / 700.0, 0.62, 1.0);
      let surplus = max(avail - need, 0.0);
      let g1 = min(surplus * 0.25, 140.0); let g2 = min(surplus * 0.3, 180.0);
      let rest = surplus - g1 - g2;
      var ay = (pm.y / unit - 60.0) / fit + 60.0;
      let ax = (pm.x / unit - 200.0) / fit + 200.0;
      var gap = ay < 55.0 || ax < 50.0 || ax > 350.0;
      if (ay > 148.0) { if (ay < 148.0 + g1) { gap = true; } ay -= g1; }
      if (ay > 592.0) { if (ay < 592.0 + g2) { gap = true; } ay -= g2; }
      if (ay > 880.0) { gap = true; }
      let lod = max(0.0, log2(fp / unit / fit * 1.6));
      var ink = 0.0;
      if (avail < 430.0) {
        // squat banners carry the charge alone, centred
        let rad = min(130.0, (B + tail / unit * 0.3) * 0.5 - 50.0) * unit;
        let cc = vec2f(W * 0.5, (body + tail * 0.3) * 0.5);
        if (rad > 0.0) { ink = castleLife_beast(house, (pm - cc) / rad, max(0.0, log2(fp / rad * 135.0 * 1.6))); }
      } else if (!gap) { ink = castleLife_ink(castleLife_art(vec2f(ax / 400.0, ay / 1000.0), layer, lod), house); }
      // long banners: repeat chevrons and stars down the lower field
      if (rest > 150.0) {
        let nrep = floor((rest + 60.0) / 230.0);
        let y0 = 60.0 + need + g1 + g2 + (rest - nrep * 230.0) * 0.5;
        let ly = pm.y / unit - y0; let lx = pm.x / unit - 200.0;
        if (ly > 0.0 && ly < nrep * 230.0 && abs(lx) < 140.0) {
          let cy = ly - 230.0 * floor(ly / 230.0);
          ink = max(ink, castleLife_band(cy - abs(lx) * 0.57, 10.0, 44.0, aa));
          ink = max(ink, castleLife_star(vec2f(lx, cy - 150.0) / 42.0, aa / 42.0));
        }
      }
      col = mix(castleLife_field(house), trimC, ink);
      gilt = select(ink, 0.0, house == 3);
    } else {
      // school arms: four quarters filling the cloth
      let top = 0.0; let bot = body + tail * 0.25; let midY = (top + bot) * 0.5;
      let qx = select(0, 1, pm.x > W * 0.5); let qy = select(0, 1, pm.y > midY);
      let qh = castleLife_quarter(qx + qy * 2);
      let cw = W * 0.5; let chh = midY;
      let inset = 44.0 * unit;
      let cc = vec2f(select((inset + cw) * 0.5, W - (inset + cw) * 0.5, qx == 1), select((inset + midY) * 0.5, midY + (body - midY + tail * 0.3) * 0.5, qy == 1));
      let rad = min((cw - inset) * 0.46, chh * 0.36);
      let ink = castleLife_beast(qh, (pm - cc) / rad, max(0.0, log2(fp / rad * 135.0 * 1.6)));
      col = mix(castleLife_field(qh), castleLife_charge(qh), ink);
      // stars and lozenges fill tall quarters
      let free = chh * 0.5 - rad * 1.3;
      if (free > rad * 0.5) {
        let sr = min(rad * 0.4, free * 0.45);
        let dy = abs(pm.y - cc.y) - rad * 1.25;
        let pitch = sr * 3.2;
        let cnt = max(1.0, floor(free * 0.85 / pitch));
        let ci = clamp(floor(dy / pitch), 0.0, cnt - 1.0);
        let cy = select((ci + 0.5) * pitch, free * 0.45, cnt < 1.5);
        let sd = vec2f(pm.x - cc.x, dy - cy) / sr;
        var mk = castleLife_star(sd, fp / sr);
        if (fract(ci * 0.5) > 0.25) { mk = 1.0 - smoothstep(0.8 - fp / sr, 0.8 + fp / sr, abs(sd.x) * 1.3 + abs(sd.y)); }
        col = mix(col, castleLife_charge(qh), mk);
      }
      gilt = select(ink, 0.0, qh == 3);
      let cr = min(abs(pm.x - W * 0.5), abs(pm.y - midY)) / unit;
      col = mix(col, trimC, 1.0 - smoothstep(6.0 - aa, 6.0 + aa, cr));
    }
    let e = dAll / unit;
    let g = max(castleLife_band(e, 16.0, 30.0, aa), castleLife_band(e, 40.0, 44.0, aa) * saturate1(6.0 / aa));
    col = mix(col, trimC, g);
    gilt = select(max(gilt, g), 0.0, house == 3);
  }

  // ---- woven, weathered cloth ----
  var alb = castleLife_lin(col);
  let lum = luminance(alb);
  let o2 = vec2f(seed * 7.3, seed * 3.1);
  let lodN = max(0.0, log2(fp * 0.35 * 1024.0));
  let n1 = c_det(pm * 0.22 + o2, 0, lodN);
  let n2 = c_det(pm * vec2f(0.35, 0.08) + o2, 2, lodN);
  // sun-faded, unevenly dyed wool in muted, vegetable-dye tones
  let n3 = c_det(pm * 0.8 + o2 * 1.7, 0, max(0.0, log2(fp * 800.0)));
  let fade = 0.2 + 0.16 * age + (n1.g - 0.5) * 0.3;
  alb = mix(alb, vec3f(lum) * vec3f(1.08, 1.0, 0.88) + 0.012, saturate1(fade));
  alb *= select(vec3f(0.80, 0.76, 0.72), vec3f(0.66, 0.60, 0.54), house == 3) * (0.78 + 0.44 * n1.r) * (0.92 + 0.16 * n3.g);
  let down = select(si.localPos.y, si.uv.x, isFlag);
  let grime = saturate1(smoothstep(0.5, 1.1, down + (n2.b - 0.5) * 0.8) * (0.4 + 0.4 * age) + (1.0 - smoothstep(0.0, 0.06, edge)) * 0.3);
  alb = mix(alb, alb * vec3f(0.6, 0.55, 0.5), grime * 0.75);
  if (!isFlag) {
    alb *= 1.0 - 0.2 * smoothstep(0.5, 0.85, n2.r) * (1.0 - down * 0.5);
    alb *= 1.0 + si.extra.y * 0.16;
  } else { alb *= 1.15 * (1.0 + si.extra.y * 0.18); }

  // weave
  let wq = pm * 160.0;
  let wf = saturate1(1.0 - fp * 160.0);
  let weave = sin(wq.x * 3.14159) * sin(wq.y * 3.14159);
  let slub = c_det(pm * vec2f(3.0, 0.6) + o2, 2, max(0.0, log2(fp * 3000.0))).a;
  alb *= 1.0 + weave * 0.12 * wf + (slub - 0.5) * 0.25 * saturate1(1.0 - fp * 40.0);

  // fine creases
  let T = si.tangent.xyz; let Bt = cross(si.normal, T);
  let cf = saturate1(1.0 - fp * 25.0);
  let cq = select(pm * vec2f(0.9, 0.25), pm * vec2f(0.3, 0.8), isFlag) + o2;
  let cr1 = c_det(cq, 1, max(0.0, log2(fp * 900.0)));
  let pert = (cr1.xy - 0.5) * 1.6 * cf;
  (*s).normal = normalize(si.normal + (T * pert.x + Bt * pert.y) * 0.6);

  if (!si.frontFacing && !isFlag) { alb *= select(0.7, 0.9, si.color.w < 0.5); }
  (*s).albedo = alb;
  var metalThread = gilt;
  if (isFlag) { metalThread *= 0.3; }
  (*s).roughness = mix(0.9, 0.62, metalThread);
  (*s).metallic = metalThread * 0.2;
  (*s).specular = 0.25;
  (*s).sheen = 0.5;
  (*s).translucency = select(0.15, 0.6, isFlag) * (1.0 - metalThread * 0.4);
  (*s).wetMask = 0.8;
  (*s).ao = si.extra.x;
}`;

function grid(g, part, nu, nv, fn, tag = 0) {
  g.user(part, tag);
  const b = g.nv;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const [u, v] = fn(i / nu, j / nv); g.vraw(u, v, 0, 0, 0, 1, u, v); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = b + j * (nu + 1) + i; g.qi(a, a + nu + 1, a + nu + 2, a + 1); }
}

// tube along an axis; emit(along, c, s) -> [pos, nrm]
function tubeAlong(g, prof, seg, map) {
  const b = g.nv;
  for (const [a, r] of prof) for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * TAU, c = Math.cos(t), s = Math.sin(t);
    const [p, n] = map(a, c * r, s * r, c, s);
    g.vraw(p[0], p[1], p[2], n[0], n[1], n[2], i / seg, a);
  }
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < seg; i++) { const a = b + j * (seg + 1) + i; g.qi(a, a + 1, a + seg + 2, a + seg + 1); }
}

function clothMesh(mat, lod, hasFlags, hasBanners) {
  const g = rawGeo(mat, 2048);
  if (hasFlags) {
    const nu = [32, 16, 8][lod], nv = [8, 4, 2][lod];
    for (const h of [0, 1]) grid(g, FLAG, nu, nv, (u, v) => [u, (h + v) / 2]);
  }
  if (hasBanners) {
    const nu = [24, 12, 6][lod], nb = [16, 6, 2][lod], nt = [4, 2, 1][lod];
    grid(g, BANNER, nu, nb + nt, (u, v) => { const j = Math.round(v * (nb + nt)); return [u, j <= nb ? (j / nb) * 0.75 : 0.75 + ((j - nb) / nt) * 0.25]; });
    const seg = [8, 5, 3][lod], r = lod === 2 ? 0.04 : 0.026;
    g.user(ROD, 0);
    tubeAlong(g, [[-1, r], [1, r]], seg, (a, c, s, nc, ns) => [[a, c, s], [0, nc, ns]]);
    if (lod < 2) for (const sd of [-1, 1]) {
      g.user(FINIAL, sd);
      const prof = lod ? [[0, 0.03], [0.05, 0.06], [0.16, 0]] : [[-0.01, 0.028], [0.0, 0.045], [0.02, 0.045], [0.03, 0.03], [0.06, 0.058], [0.09, 0.06], [0.12, 0.04], [0.14, 0.018], [0.22, 0.0]];
      tubeAlong(g, prof, seg, (a, c, s, nc, ns) => [[a * sd, c, s], [0.3 * sd, nc, ns]]);
      g.user(BRACKET, sd);
      tubeAlong(g, [[0.02, 0.018], [-1, 0.018]], 5, (a, c, s, nc, ns) => [[c, s, a], [nc, ns, 0]]);
      // collar around the rod
      tubeAlong(g, [[-0.02, 0.036], [0.02, 0.036]], 6, (a, c, s, nc, ns) => [[a, c, s * 0.1], [0, nc, ns]]);
    }
    if (lod === 0) {
      for (let i = 0; i < MAX_LOOPS; i++) {
        g.user(LOOP, i);
        tubeAlong(g, [[-0.035, 0.036], [0.035, 0.036]], 6, (a, c, s, nc, ns) => [[a, Math.min(c, 1) - (c < 0 ? 0.03 : 0), s], [0, nc, ns]]);
      }
      const tips = [[0, [0.01, 0.99]], [1, [0.5]], [2, [1 / 6, 0.5, 5 / 6]]];
      for (const [shape, us] of tips) for (const u of us) {
        g.user(TASSEL, shape);
        const b = g.nv;
        tubeAlong(g, [[0.02, 0.008], [-0.03, 0.012], [-0.05, 0.03], [-0.08, 0.022], [-0.1, 0.025], [-0.24, 0.045], [-0.24, 0]], 6, (a, c, s, nc, ns) => [[c, a, s], [nc, 0.2, ns]]);
        for (let i = b; i < g.nv; i++) { g.F[i * 16 + 9] = g.F[i * 16 + 8]; g.F[i * 16 + 8] = u; }
      }
    }
  }
  return g.build();
}

const bW = (r) => clamp(num(r.w, 1.6), 0.3, 30), bH = (r) => clamp(num(r.h, 4), 0.5, 60);

/** Reach of the wall brackets behind each banner; 0 means the banner hangs free (on a pole or beam). */
function bracketReach(C, banners) {
  const rays = [], BACK = 0.1, MAX = 2.4;
  for (const r of banners) {
    const yaw = num(r.yaw, 0), nx = Math.sin(yaw), nz = Math.cos(yaw), w = bW(r);
    for (const [s, dy] of [[-1, 0], [1, 0], [0, 0.02], [0, -0.5]]) {
      const x = s * w * 0.5;
      rays.push({ o: [r.p[0] + nz * x + nx * BACK, r.p[1] + dy, r.p[2] - nx * x + nz * BACK], d: [-nx, -nz], max: MAX + BACK });
    }
  }
  let hit = null;
  try { hit = castRays(C, rays); } catch { hit = null; }
  return banners.map((r, i) => {
    if (typeof r.depth === 'number' && isFinite(r.depth)) return clamp(r.depth, 0, 5);
    if (!hit) return 1.0;
    const [a, b, c, d] = Array.from(hit.subarray(i * 4, i * 4 + 4), (v) => v - BACK);
    const sides = [a, b].filter(isFinite);
    if (sides.length) return Math.max(0.02, Math.max(...sides) + 0.08);
    const mid = Math.min(c, d);
    return isFinite(mid) ? Math.max(0.02, mid + 0.15) : 0;
  });
}

export async function createCloth(C, ctx, M) {
  const flags = list(C.flags), banners = list(C.banners);
  const out = { flags: flags.length, banners: banners.length, batch: null };
  if (!flags.length && !banners.length) return out;
  const reach = bracketReach(C, banners);
  const sh = await M.makeShader({ name: 'castle_life_cloth', code: CODE, vertex: VERT, surface: SURF });
  if (sh.failed) return out;
  const mat = regMat(ctx, 'cloth', sh, { color: [1, 1, 1], roughness: 0.85, doubleSided: true, translucency: 0.3, sheen: 0.5, snow: 0.3, wet: 0.8, params: [1, 0, 0, 0] });
  const inst = []; let ext = 2;
  for (const r of flags) {
    const len = clamp(num(r.len, 4), 0.5, 40), house = houseOf(r.house), sd = seedOf(r.p, 6), q = seedOf(r.p, 7);
    let shape, hoist;
    if (house === 4) { shape = 2; hoist = len * 0.66; }
    else { shape = q < 0.7 ? 0 : 2; hoist = len * 0.68; }
    inst.push({ position: r.p, params: [0, house, len, hoist], color: [sd, shape, seedOf(r.p, 8), 1] });
    ext = Math.max(ext, len);
  }
  banners.forEach((r, i) => {
    const w = bW(r), h = bH(r), house = houseOf(r.house), sd = seedOf(r.p, 9);
    // one cut per house keeps a set coherent; very wide banners get three points
    let shape = [0, 1, 0, 1, 0][house];
    if (w > 3.2 && h / w < 2.2) shape = 2;
    inst.push({ position: r.p, rotation: num(r.yaw, 0), params: [1, house, w, h], color: [sd, shape, seedOf(r.p, 10) * 0.8, reach[i]] });
    ext = Math.max(ext, Math.hypot(w / 2, h));
  });
  const mk = (l) => clothMesh(mat, l, flags.length > 0, banners.length > 0);
  out.batch = ctx.scene.addInstances([{ mesh: mk(0), distance: 60 }, { mesh: mk(1), distance: 320 }, { mesh: mk(2), distance: 2500 }],
    { name: 'castle.life.cloth', material: mat, instances: inst, bounds: [0, 0, 0, Math.min(ext, 12) + 1], boundsPadding: Math.max(0, ext - 12), castShadow: true, shadowDistance: 160, shelter: false });
  return out;
}
