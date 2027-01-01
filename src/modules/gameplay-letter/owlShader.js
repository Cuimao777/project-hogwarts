import { FRAME, LIGHTING, VERT_IN } from './common.js';

// obj.c = wet, ruffle, shakeT, glow ; obj.d = look, blink, scale, rig (0 room .. 1 boat)
// F.glowCol = key direction, strength ; F.fogCol = rim direction, strength
export const OWL_SHADER = FRAME + VERT_IN + LIGHTING + /* wgsl */`
struct VO {
  @builtin(position) @invariant clip: vec4f,
  @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec3f,
  @location(4) @interpolate(flat) kind: u32, @location(5) aux: vec4f, @location(6) ex: vec4f, @location(7) lp: vec3f,
  @location(8) @interpolate(flat) inst: u32, @location(9) ao: f32,
};
fn isF(k: u32) -> bool { return k == 1u || k == 2u || k == 7u || k == 8u; }
fn ss(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); return t * t * (3.0 - 2.0 * t); }

@vertex fn vs(v: VIn) -> VO {
  let o = objs[v.inst];
  let k = v.mat.x;
  let sk = skinM(v, u32(o.a.x));
  var lp = (sk * vec4f(v.pos, 1.0)).xyz; let ln = normalize((sk * vec4f(v.nrm, 0.0)).xyz);
  if (isF(k)) {
    let t = v.aux2.x * v.aux2.x * v.aux2.y;
    let r = v.aux.y;
    var off = t * (o.c.y * (0.002 + 0.005 * r) + (1.0 - o.c.x) * 0.003 + o.c.x * 0.003 * (v.aux2.z - 0.4));
    off += t * o.c.y * 0.004 * sin(o.c.z * 40.0 + r * 50.0);
    off += t * 0.0005 * sin(F.time.y * 2.3 + r * 40.0 + lp.y * 20.0);
    lp += ln * off;
  }
  if (k == 10u) {
    // beads sink away as the plumage dries
    let keep = ss(v.aux.x * 0.7, v.aux.x * 0.7 + 0.25, o.c.x);
    lp -= ln * v.aux.y * 0.006 * (1.0 - keep) * 1.5;
  }
  var r: VO;
  let wp = (o.m * vec4f(lp, 1.0)).xyz;
  r.p = wp; r.n = normalize((o.m * vec4f(ln, 0.0)).xyz); r.uv = v.uv; r.col = v.col.rgb * v.col.rgb; r.kind = k; r.aux = v.aux; r.ex = v.aux2; r.lp = v.pos; r.inst = v.inst;
  r.ao = f32(v.mat.w) / 255.0;
  r.clip = F.vp * vec4f(wp, 1.0);
  return r;
}

// Signed coverage of a feather card: > 0 inside.
fn fshape(k: u32, uv: vec2f, seed: f32, wet: f32) -> f32 {
  let y = uv.y; let x = abs(uv.x);
  let side = select(0.0, 7.0, uv.x > 0.0);
  var w: f32; var rag = 0.0;
  // barbs run diagonally out from the shaft
  let b = vn2(vec2f((y - x * 0.45) * 26.0, seed * 91.0 + side));
  if (k == 2u) {
    let e = ss(0.72, 1.0, y);
    w = 0.97 * (1.0 - e * e * 0.85);
    let split = vn2(vec2f((y - x * 0.3) * 9.0, seed * 37.0 + side));
    rag = (b - 0.5) * 0.05 - ss(0.78, 0.9, split) * 0.2 * wet;
  } else if (k == 7u) {
    w = mix(0.9, 0.1, y * y);
    rag = (b - 0.5) * 0.6;
  } else if (k == 8u) {
    w = sqrt(max(1.0 - y * y, 0.0)) * 0.95;
    rag = (b - 0.5) * 0.7 - 0.1;
  } else {
    // a soft, rounded, downy vane when dry
    let yy = max(y - 0.2, 0.0) / 0.8;
    let dry = 0.98 * sqrt(max(1.0 - yy * yy, 0.0));
    let fringe = vn2(vec2f((y - x * 0.6) * 34.0, seed * 53.0 + side));
    let fine = vn2(vec2f((y - x * 0.6) * 70.0, seed * 17.0 + side));
    // drawn into two or three tapered locks when soaked
    let lobes = 1.5 + fract(seed * 7.3) * 1.5;
    let lx = abs(fract((uv.x * 0.5 + 0.5) * lobes + seed * 3.0) - 0.5) * 2.0;
    let tip = max(y - 0.2, 0.0) / 0.8;
    let wetW = 0.98 * (1.0 - tip * tip * 0.7);
    let notch = ss(0.4, 1.0, lx) * ss(0.45, 1.0, y);
    w = mix(dry, wetW, wet * 0.8);
    let dryR = -(fringe * 0.35 + fine * 0.2) * ss(0.1, 0.8, y) - (b - 0.3) * 0.2;
    let wetR = -notch * 0.7 - (fringe * 0.2 + fine * 0.15) * ss(0.2, 0.8, y);
    rag = mix(dryR, wetR, wet);
  }
  return (w + rag * w) - x - step(0.995, y);
}

fn cut(i: VO) -> bool {
  let o = objs[i.inst];
  let dith = ign(i.clip.xy + F.time.w * 7.0);
  if (o.a.w < 0.999 && dith > o.a.w) { return true; }
  if (F.clip.w != 0.0 && dot(F.clip.xyz, i.p) + F.clip.w < 0.0) { return true; }
  if (i.kind == 10u) { return o.c.x < i.aux.x * 0.7 + 0.08; }
  if (isF(i.kind)) {
    let s = fshape(i.kind, i.uv, i.aux.y, o.c.x);
    // a dithered fringe softens downy edges under temporal accumulation
    let soft = select(mix(0.25, 0.1, o.c.x), 0.03, i.kind == 2u);
    return s < (dith - 0.3) * soft;
  }
  return false;
}
@fragment fn fsCut(i: VO) { if (cut(i) || i.kind == 10u) { discard; } }
@fragment fn fsPre(i: VO) -> @location(0) vec4f {
  if (cut(i)) { discard; }
  return vec4f(worldN(normalize(i.n)), 0.9);
}

const C_DISC = vec3f(0.58, 0.43, 0.29);
const C_DISC2 = vec3f(0.36, 0.23, 0.14);
const C_RIM = vec3f(0.075, 0.036, 0.018);
const C_MASK = vec3f(0.16, 0.075, 0.035);
const C_CREAM = vec3f(0.74, 0.64, 0.50);
const C_BACK = vec3f(0.24, 0.105, 0.04);
const DARK = vec3f(0.05, 0.026, 0.014);
const EX = 0.0355; const EY = 0.324; const ER = 0.0172;

// mirrors discR() in owl.js
fn discR(p: vec2f) -> f32 {
  let q = vec2f(p.x, p.y - 0.316) / 0.1;
  let l = max(length(q), 1e-5);
  let c = q.x / l; let s = q.y / l; let ac = abs(c);
  let heart = 0.45;
  var r = 1.0 / length(vec2f(c / 0.84, s / 0.66));
  let top = max(s, 0.0); let bot = max(-s, 0.0);
  r *= 1.0 - exp(-(c / 0.3) * (c / 0.3)) * top * (0.07 + 0.2 * heart);
  let gq = (ac - 0.6) / 0.3;
  r *= 1.0 + (0.03 + 0.07 * heart) * exp(-gq * gq) * top;
  r *= 1.0 - heart * 0.3 * bot * ac;
  r *= 1.0 + heart * 0.16 * bot * bot * bot;
  return l / r;
}

struct Face { c: vec3f, m: f32, ao: f32, bump: vec2f };
// Facial markings in model space.
fn face(p: vec3f, jit: f32, near: f32) -> Face {
  var o: Face;
  let ax = abs(p.x);
  let e = vec2f(ax - EX, p.y - EY) / ER;   // in eye radii
  let r = length(e); let dn = e / max(r, 1e-4);
  let ang = atan2(e.y, e.x);
  let au = ang / 6.2831 + select(0.0, 0.37, p.x < 0.0);
  let rr = discR(p.xy);
  // radial fibres
  let fib = vn2(vec2f(au * 90.0, r * 1.2));
  let fib2 = mix(0.5, vn2(vec2f(au * 260.0, r * 2.5 + fib)), near);
  let fib3 = mix(0.5, vn2(vec2f(au * 520.0, r * 5.0)), near);
  let strand = fib2 * 0.6 + fib3 * 0.4;
  var c = C_DISC * (0.88 + 0.16 * ss(1.0, 2.6, r));
  c *= 0.84 + 0.32 * strand;
  c *= 0.93 + 0.14 * fib;
  c = mix(c, C_DISC2, ss(0.55, 0.95, rr) * 0.45);
  // broken concentric barring
  let ringN = (vn2(dn * 2.5 + r * 0.8) - 0.5) * 0.4 + (fib2 - 0.5) * 0.18;
  let rings = ss(0.55, 0.95, sin((r + ringN) * 8.5) * 0.5 + 0.5) * ss(1.5, 2.3, r) * (0.4 + 0.6 * ss(0.3, 0.6, fib));
  c = mix(c, C_MASK, rings * 0.42);
  c = mix(c, C_MASK, ss(0.6, 0.9, fib * 0.5 + fib2 * 0.5) * 0.25 * ss(1.0, 2.0, r));
  // warm mask around the eye, heavier toward the bill
  let inner = ss(0.2, -0.9, dn.x);
  let halo = ss(1.3 + inner * 0.8, 0.95, r + (fib2 - 0.5) * 0.3);
  c = mix(c, C_MASK * 0.8, saturate(halo * (0.45 + 0.4 * inner)));
  // pale brows: a V rising from the bill over each eye
  let bdir = normalize(vec2f(-0.62, 0.78));
  let arc = ss(0.6, 0.1, abs(r - 1.6) + (fib2 - 0.5) * 0.35) * ss(0.05, 0.7, dot(dn, bdir));
  let fx = ax / ER; let fy = (p.y - EY) / ER;
  let bridge = ss(0.75, 0.2, abs(fx - 0.45 - max(fy, 0.0) * 0.5) + (fib2 - 0.5) * 0.3) * ss(-2.0, -0.8, fy) * ss(1.6, 0.2, fy);
  c = mix(c, C_CREAM * (0.85 + 0.25 * strand), saturate(max(arc, bridge * 0.8)) * 0.7);
  // soft pale crescent under the eye
  c = mix(c, C_CREAM, ss(2.3, 1.3, r) * ss(0.0, -0.8, dn.y) * 0.3);
  // dark forehead wedge between the brows
  let wedge = ss(0.6, 0.0, fx - (fy - 1.1) * 0.8 + (fib2 - 0.5) * 0.4) * ss(0.9, 1.8, fy);
  c = mix(c, C_BACK * 0.9 * (0.8 + 0.4 * strand), wedge * 0.6);
  // the ruff: a crisp dark band flecked with buff
  let rimN = (fib - 0.5) * 0.08 + (fib2 - 0.5) * 0.08 + jit;
  let rimW = mix(1.0, 0.7, ss(0.34, 0.375, p.y));
  let rim = ss(0.87, 0.96, rr + rimN) * rimW;
  let flk = vn2(vec2f(au * 160.0, rr * 30.0));
  let rimC = mix(C_RIM, mix(C_DISC, C_CREAM, 0.3), ss(0.68, 0.95, flk * 0.7 + fib2 * 0.35) * 0.4) * (0.8 + 0.4 * strand);
  c = mix(c, rimC, rim);
  o.c = c;
  o.m = ss(1.12, 1.02, rr + rimN) * ss(0.03, 0.055, p.z) * ss(0.225, 0.245, p.y);
  o.ao = mix(0.6, 1.0, ss(0.9, 1.8, r)) * (0.9 + 0.1 * strand) * (1.0 - 0.15 * ss(0.7, 0.9, rr) * ss(1.0, 0.92, rr));
  o.bump = vec2f(-dn.y, dn.x) * (strand - 0.5) * vec2f(sign(p.x), 1.0);
  return o;
}

// Marking on one feather. x -1..1 across, y 0..1 root->tip. Returns (dark, pale).
fn mark(x: f32, y: f32, id: f32, front: f32, dens: f32, nzv: f32) -> vec2f {
  let ax = abs(x);
  let r2 = fract(id * 7.31 + 0.13); let r3 = fract(id * 13.7 + 0.71); let r4 = fract(id * 3.77 + 0.29);
  let barb = y - ax * 0.18;
  // breast: a tapering shaft streak with faint cross bars
  let on = ss(1.0 - dens, 1.2 - dens, r2);
  let wdt = (0.07 + 0.13 * r3) * sin(clamp(y, 0.0, 1.0) * 3.14159) * ss(0.2, 0.5, y);
  let jag = (nzv - 0.5) * 0.12 + 0.04 * sin(barb * 40.0 + id * 20.0);
  var dv = on * ss(wdt + 0.1, wdt - 0.04, ax + jag) * (0.6 + 0.4 * r4) * step(0.001, wdt);
  let ph = y * 3.2 - ax * 0.6 + (nzv - 0.5) * 0.4 + id * 0.7;
  dv = max(dv, on * ss(0.75, 0.97, sin(ph * 6.2831) * 0.5 + 0.5) * 0.3 * ss(0.4, 0.6, y) * ss(0.8, 0.3, ax));
  // back: mottling, a darker centre and occasional pale spots
  var dd = ss(0.45, 0.8, nzv * 0.75 + r2 * 0.4) * 0.6;
  dd = max(dd, ss(0.3, 0.05, ax + jag) * 0.5 * ss(0.3, 0.6, y));
  let pd = length(vec2f((ax - 0.4) * 1.6, (y - 0.72 - r2 * 0.1) * 3.2));
  let pale = ss(0.7, 0.8, r4) * ss(0.6, 0.25, pd + (nzv - 0.5) * 0.5) * 0.7;
  return vec2f(saturate(mix(dd, dv, front)), pale * (1.0 - front));
}

// Overlapping feather cells for the under-coat. Returns (x, y, id).
fn cells(uv: vec2f) -> vec3f {
  let g = uv / vec2f(0.016, 0.014);
  var best = vec3f(0.0, 0.5, 0.5); var top = 1e9;
  let row = floor(g.y);
  for (var j = -1; j <= 0; j++) {
    let ry = row + f32(j);
    let gx = g.x + 0.5 * (ry - 2.0 * floor(ry / 2.0));
    let cx = floor(gx);
    let id = h2(vec2f(cx, ry));
    let q = vec2f((gx - cx - 0.5) * 2.0, (g.y - ry) * 0.5);
    let inside = length(vec2f(q.x, max(q.y - 0.4, 0.0) * 1.7)) < 1.0;
    if (inside && ry < top) { top = ry; best = vec3f(q, id); }
  }
  return best;
}

@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (cut(i)) { discard; }
  let o = objs[i.inst];
  let k = i.kind; let wet = o.c.x; let rig = o.d.w;
  let V = normalize(F.cam.xyz - i.p);
  var n = normalize(i.n);
  let outK = select(F.ambUp.w, o.b.z, o.b.z >= 0.0);
  gHero = true;
  let uv = i.uv; let seed = i.aux.y; let x = abs(uv.x); let y = uv.y;
  let fpm = length(fwidth(i.lp));
  let near = ss(0.0025, 0.0008, fpm);
  let mid = ss(0.006, 0.002, fpm);
  var ssao = 1.0;
  if (F.misc.y < 0.5) { ssao = mix(1.0, textureSampleLevel(aoT, sClp, i.clip.xy * F.scr.zw, 0.0).r, F.misc.z * 0.7); }
  var ao = i.ao * ssao;
  let R = reflect(-V, n);
  let nv = saturate(dot(n, V));
  // the owl's own lighting: warm key from the room, cool rim from the window
  let KL = normalize(F.glowCol.xyz + vec3f(0.0, 1e-4, 0.0)); let kI = F.glowCol.w;
  let RL = normalize(F.fogCol.xyz + vec3f(0.0, 1e-4, 0.0)); let rI = F.fogCol.w;
  let keyC = mix(vec3f(1.0, 0.70, 0.44), vec3f(1.0, 0.68, 0.42), rig);
  let rimC = vec3f(0.48, 0.68, 1.0);
  let live = max(kI, rI * 0.6);
  let vr = normalize(cross(vec3f(0.0, 1.0, 0.0), V) + vec3f(1e-5, 0.0, 0.0)); let vu = cross(V, vr);
  let side = select(-1.0, 1.0, dot(KL, vr) > 0.0);
  let vq = vec2f(dot(n, vr) * side, dot(n, vu));

  var alb = i.col; var gloss = 0.0; var trans = 0.0; var N = n; var sheen = 1.0; var emis = vec3f(0.0);

  if (k == 3u) {
    let r = length(uv); let a = atan2(uv.y, uv.x);
    let sx = select(-1.0, 1.0, i.aux.x > 0.5);
    let q = vec2f(uv.x * sx, uv.y);
    // lids
    let bl = saturate(o.d.y);
    let curveY = q.x * q.x * 0.4;
    let upper = mix(0.66, -0.2, bl) - curveY * (1.0 - bl * 0.6) + q.x * 0.08;
    let lower = mix(-0.78, -0.16, bl * bl) + curveY * (1.0 - bl * 0.6);
    let du = q.y - upper; let dl = lower - q.y;
    let dd = max(max(du, dl), (r - 1.0) * 1.5);
    let lidK = ss(-0.03, 0.04, dd);
    let shd = ss(-0.45, 0.0, du);
    // deep brown-black iris
    let fib = vn2(vec2f(a * 14.0, r * 5.0)) * 0.6 + vn2(vec2f(a * 40.0, r * 3.0)) * 0.4;
    let iris = ss(0.86, 0.7, r) * ss(0.48, 0.56, r);
    let c = mix(vec3f(0.002, 0.0018, 0.002), vec3f(0.035, 0.017, 0.009) * (0.6 + 0.8 * fib), iris);
    let caust = ss(0.1, -0.7, uv.y) * ss(0.85, 0.55, r) * ss(0.35, 0.6, r);
    var col = c * (0.5 + live) * (1.0 - 0.7 * shd) + vec3f(0.10, 0.045, 0.016) * caust * (0.6 + 0.8 * fib) * (0.3 + live);
    // glassy reflection of the surroundings
    let g5 = 1.0 - nv; let fr = 0.04 + 0.96 * g5 * g5 * g5 * g5 * g5;
    let sky = mix(vec3f(0.01, 0.012, 0.016), vec3f(0.16, 0.2, 0.28), ss(-0.1, 0.7, R.y));
    col += (envSpec(i.p, R, 0.05, outK) * 1.2 + sky * live) * (fr + 0.03) * (1.0 - 0.7 * shd);
    // catchlights, held in view space so they always read
    let c1 = vq - vec2f(0.27, 0.24);
    let box = max(abs(c1.x), abs(c1.y) * 1.25);
    let cl = ss(0.13, 0.08, mix(length(c1), box, 0.5));
    let halo = exp(-dot(c1, c1) * 25.0) * 0.10;
    let cl2 = ss(0.06, 0.03, length(vq - vec2f(-0.3, -0.24)));
    let arc = ss(0.08, 0.0, abs(length(vq) - 0.62)) * ss(0.2, 0.8, dot(normalize(vq + 1e-4), normalize(vec2f(-0.8, 0.6))));
    let open = ss(0.6, 0.2, bl) * (1.0 - shd * 0.6);
    col += (mix(keyC, vec3f(1.0), 0.55) * (cl * 2.4 + halo) + rimC * (cl2 * 0.7 + arc * 0.22)) * open * (0.3 + 0.9 * live);
    if (lidK < 0.01) { return outCol(col); }
    emis = col * (1.0 - lidK);
    let fz = vn2(uv * vec2f(22.0, 10.0));
    alb = mix(vec3f(0.02, 0.012, 0.01), mix(C_DISC * 0.85, C_MASK, 0.5 - 0.35 * bl) * (0.85 + 0.3 * fz), ss(0.05, 0.25, dd)) * lidK * mix(1.0, 0.85, wet);
    sheen = 0.3 * lidK; ao *= 0.85;
  } else if (k == 10u) {
    // water bead: the plumage seen through it, a bright lower caustic and two sharp glints
    let g5 = 1.0 - nv; let fr = 0.03 + 0.97 * g5 * g5 * g5 * g5 * g5;
    let lit = saturate(dot(n, KL) * 0.5 + 0.5);
    var col = C_BACK * 1.2 * (0.15 + 0.5 * lit * kI) * (0.5 + 0.5 * nv);
    col += envSpec(i.p, R, 0.05, outK) * (fr + 0.05) * 1.5 + rimC * fr * 0.35 * rI;
    let g1 = ss(0.36, 0.12, length(vq - vec2f(0.35, 0.4)));
    let g2 = ss(0.22, 0.05, length(vq - vec2f(-0.45, 0.3)));
    let cau = ss(0.3, 0.0, length((vq - vec2f(-0.15, -0.55)) * vec2f(0.7, 1.3)));
    col *= mix(0.6, 1.0, ss(1.0, 0.75, length(vq)));
    col += mix(keyC, vec3f(1.0), 0.5) * g1 * 4.0 * (0.3 + kI) + rimC * g2 * 2.0 * (0.3 + rI);
    col += mix(keyC, rimC, 0.4) * cau * 0.5 * (0.3 + live);
    return outCol(col);
  }

  let clumpN = vol(i.lp * 9.0).r;
  var wk = wet;
  // tangent across the feather
  let T = normalize(cross(vec3f(0.0, 1.0, 0.0), n) + vec3f(1e-4, 0.0, 1e-4));
  if (isF(k)) {
    let under = k == 2u && !ff;
    if (under) { n = -n; N = n; alb = mix(alb, vec3f(0.5, 0.4, 0.28), 0.65); }
    let barb = mix(0.5, sin((y - x * 0.45) * select(110.0, 320.0, k == 2u) + seed * 20.0) * 0.5 + 0.5, near);
    let nzv = vn2(vec2f(uv.x * 1.6 + seed * 40.0, y * 3.0 + seed * 9.0));
    let fine = vn2(vec2f(uv.x * 9.0 + seed * 50.0, (y - x * 0.3) * 2.0));
    var c = alb;
    var rootK = 0.8; var rnd = 0.2;
    if (k == 1u) {
      let covert = i.ex.w > 0.5;
      let front = select(i.aux.x, 0.0, covert);
      let dens = mix(0.8, 0.6, wet) * ss(0.04, 0.1, i.lp.y) * mix(1.0, 0.5, ss(0.23, 0.25, i.lp.y));
      let mk = mark(uv.x, y, seed, front, dens, nzv);
      c = mix(c, DARK * 1.5, mk.x * select(mix(0.65, 0.7, front), 0.45, covert));
      c = mix(c, C_CREAM * 0.9, mk.y * select(0.7, 0.35, covert));
      c *= (0.9 + 0.2 * fine) * mix(0.9, 1.06, y);
      if (!covert && i.lp.y > 0.23 && i.lp.z > 0.03) { let f = face(i.lp, (seed - 0.5) * 0.06, near); c = mix(c, f.c, f.m); }
      wk = saturate(wet * (0.7 + 0.6 * i.aux.w) * (0.8 + 0.4 * clumpN));
      rnd = 0.15 + 0.35 * wk;
      rootK = mix(0.86, 0.74, wk) + select(0.0, 0.1, covert);
    } else if (k == 2u) {
      let nb = select(5.0, 7.0, i.aux.x > 0.7);
      let bb = fract(y * nb - x * 0.22 + i.aux.w * 1.5 + seed * 0.15 + (nzv - 0.5) * 0.2);
      let bar = ss(0.3, 0.5, bb) * ss(0.95, 0.75, bb) * ss(0.1, 0.35, y);
      let mot = vn2(vec2f(uv.x * 5.0 + seed * 40.0, y * 30.0));
      c = mix(c, DARK * 1.6, bar * select(0.62, 0.3, under) * (0.65 + 0.35 * mot));
      c *= 0.88 + 0.24 * mot;
      if (i.aux.x < 0.3 && !under) { c = mix(c, C_CREAM * 0.8, ss(0.82, 0.94, y + (nzv - 0.5) * 0.1) * step(0.7, i.aux.z) * 0.55); }
      c = mix(c, c * 1.35 + 0.03, ss(0.05, 0.0, x) * 0.5);
      c *= mix(1.0, 0.75, ss(0.6, 1.0, x));
      rootK = 0.68; trans = 0.5; rnd = 0.25;
    } else if (k == 7u) {
      let f = face(i.lp, (seed - 0.5) * 0.05, near);
      c = f.c * (0.95 + 0.1 * i.aux.z);
      ao = i.ao * f.ao * mix(1.0, ssao, 0.5); rootK = 0.97; rnd = 0.05; wk = wet * 0.35; gloss = -1.0; sheen = 0.3;
    } else { c *= 0.88 + 0.24 * fine; wk = wet * 0.7; }
    c *= 0.94 + 0.12 * barb;
    ao *= mix(rootK, 1.0, ss(0.0, 0.65, y));
    // soaked plumage: darker, richer, glossy along each lock
    alb = c * mix(1.0, 0.66, wk);
    alb = max(mix(vec3f(lum(alb)), alb, 1.0 + wk * 0.25), vec3f(0.0));
    gloss = select(wk * (0.45 + 0.55 * i.aux.z) * ss(0.25, 0.75, y) * (0.5 + fine), wk * 0.25, gloss < 0.0);
    N = normalize(n + T * uv.x * rnd + T * (fine - 0.5) * 0.25 * wk);
    if (k == 1u) { alb *= 1.0 - wk * 0.22 * ss(0.45, 1.0, x); }
    trans = max(trans, 0.12);
  } else if (k == 0u || k == 9u) {
    let leg = k == 0u && i.aux.z > 0.5;
    var c = i.col;
    if (leg) {
      let fib = vn2(vec2f(uv.x * 500.0, uv.y * 120.0));
      c *= 0.85 + 0.3 * fib; wk = wet * 0.6;
    } else {
      let ce = cells(uv * select(1.0, 1.6, i.lp.y > 0.26));
      let nzv = vn2(uv * 150.0);
      let mk = mark(ce.x, ce.y, ce.z, i.aux.x, 0.6, nzv) * mid;
      c = mix(c, DARK * 1.5, mk.x * 0.6);
      c *= mix(1.0, mix(0.85, 1.08, ce.y), mid);
      c *= 0.9 + 0.2 * vn2(uv * vec2f(700.0, 150.0));
      wk = saturate(wet * (0.8 + 0.4 * clumpN));
      ao *= 0.85 - 0.2 * wet;
      if (k == 0u && i.lp.y > 0.225 && i.lp.z > 0.03) {
        let f = face(i.lp, 0.0, near);
        if (f.m > 0.0) {
          c = mix(c, f.c, f.m);
          ao = mix(ao, i.ao * f.ao * mix(1.0, ssao, 0.5), f.m);
          wk = mix(wk, wet * 0.35, f.m); sheen = mix(1.0, 0.3, f.m);
          let bx = (o.m * vec4f(f.bump, 0.0, 0.0)).xyz;
          N = normalize(n + bx * 0.35 * f.m);
        }
      }
    }
    alb = c * mix(1.0, 0.66, wk);
    alb = max(mix(vec3f(lum(alb)), alb, 1.0 + wk * 0.25), vec3f(0.0));
    gloss = wk * 0.25;
  } else if (k == 4u) {
    alb = mix(vec3f(0.2, 0.14, 0.09), i.col, ss(0.2, 0.6, uv.y)) * mix(1.0, 0.6, ss(0.7, 1.0, uv.y));
    gloss = 0.8; sheen = 0.2;
  } else if (k == 6u) { gloss = 1.0; sheen = 0.2; }

  // ---- light
  let nl = dot(N, KL);
  let wrap = 0.3;
  let dif = max((nl + wrap) / (1.0 + wrap), 0.0);
  // warm scatter through the terminator
  let scat = vec3f(1.0, 0.55, 0.3) * max(dif - max(nl, 0.0), 0.0) * 0.5;
  var diff = keyC * kI * (vec3f(dif * dif * 0.75 + dif * 0.25) + scat) * 0.95;
  let H = normalize(KL + V);
  let shin = mix(16.0, 70.0, saturate(gloss));
  var spec = keyC * kI * pow(max(dot(N, H), 1e-4), shin) * (0.01 + 0.16 * gloss) * saturate(nl * 3.0);

  let g1 = 1.0 - saturate(dot(N, V)); let edge2 = g1 * g1; let edge = edge2 * g1;
  // rim from behind, plus a softer kicker from the other side
  let rl = dot(N, RL);
  let rl2 = dot(N, normalize(vec3f(-RL.x * 0.9, RL.y + 0.3, RL.z)));
  let edge4 = edge2 * edge2;
  var rim = rimC * rI * (edge4 * 3.2 * saturate(rl + 0.6) + edge * 0.7 * saturate(rl + 0.1) + saturate(rl) * 0.1);
  rim += rimC * rI * 1.2 * edge4 * saturate(rl2 + 0.5);
  spec += rimC * rI * pow(max(dot(N, normalize(RL + V)), 1e-4), shin) * (0.02 + 0.5 * gloss);
  spec += rimC * rI * pow(max(dot(N, normalize(normalize(vec3f(RL.x, 1.0, 0.3)) + V)), 1e-4), shin) * 0.14 * gloss;

  // scene lights that still matter: the magic glow and the lantern
  let nl_ = i32(F.misc.x);
  for (var j = 0; j < nl_; j++) {
    let fl = i32(F.lights[j].dir.w + 0.5) / 8;
    if ((fl & 6) != 0) { continue; }
    let li = lightInfo(j, i.p, N, N, i.clip.xy, 0.5, false);
    let rad = min(li.rad, vec3f(2.5)) * mix(0.25, 0.6, max(o.c.w, rig));
    let d = dot(N, li.L);
    diff += rad * (max((d + wrap) / (1.0 + wrap), 0.0) + trans * saturate(-d) * 0.5) / PI;
  }
  if (outK > 0.0) {
    let d = dot(N, F.keyDir.xyz);
    diff += F.keyCol.rgb * outK * (max((d + wrap) / (1.0 + wrap), 0.0) + trans * saturate(-d)) / PI * 0.9;
  }
  var irr = vec3f(0.0);
  if (outK < 1.0) { irr += roomAmb(i.p, N) * (1.0 - outK) * 0.4 + vec3f(0.035, 0.04, 0.055) * rI * (1.0 - outK); }
  if (outK > 0.0) { irr += outAmb(N) * outK * 0.9; }
  irr += keyC * kI * 0.04 * saturate(0.6 - N.y * 0.5);

  let direct = mix(1.0, ao, 0.65);
  var c = alb * (diff * direct + irr * ao);
  c += spec * direct;
  c += rim * (alb * 1.1 + 0.1) * sheen * mix(1.0, ao, 0.7) * (1.0 + 0.6 * saturate(gloss));
  // velvet sheen on the lit side
  c += (alb + 0.02) * edge * keyC * kI * saturate(nl + 0.3) * 0.25 * sheen * ao;
  return outCol(c + emis);
}
`;
