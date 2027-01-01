// WGSL shared by all castle shaders.
import { TEX, IDN } from './bake.js';
import { LAYOUT_NAMES, LAYOUTS } from './layout.js';
import { VOL } from '../core/volume.js';

export const KIND = { masonry: 1, trim: 2, slate: 3, sheet: 4, wood: 5, metal: 6, window: 7, lamp: 8, rock: 9, plain: 10, harl: 11, turf: 12, ice: 13, relief: 14, carved: 15, clock: 16, water: 17, dark: 18 };

// cdata layout (in vec4 units)
export const HDR = 64;          // header slots
export const WIN_STRIDE = 4;    // vec4 per window
export const FAC_STRIDE = 2;    // vec4 per facade

export const COMMON = /* wgsl */`
struct CCfg {
  a: vec4f,   // x glow gain, y extra lights gain, z wetness/weathering gain, w time-independent debug
  b: vec4f,   // x relief fade start, y relief fade end, z parallax on, w night boost
  c: vec4f,   // x bell swing, y clock hour, z impostor distance, w 0
  d: vec4f,
  cam: vec4f, // main camera position
};
@group(3) @binding(0) var<uniform> ccfg: CCfg;
@group(3) @binding(1) var cTexA: texture_2d_array<f32>;
@group(3) @binding(2) var cTexB: texture_2d_array<f32>;
@group(3) @binding(3) var cDet: texture_2d_array<f32>;
@group(3) @binding(4) var cIds: texture_2d_array<f32>;
@group(3) @binding(5) var cAtlas: texture_2d<f32>;
@group(3) @binding(6) var<storage, read> cdata: array<vec4f>;
@group(3) @binding(7) var cSmp: sampler;
@group(3) @binding(8) var cArt: texture_2d_array<f32>;
@group(3) @binding(9) var cVol: texture_3d<f32>;

// r near occupancy, g wide occupancy, b height above ground / 48
fn c_vol(p: vec3f) -> vec4f {
  let q = (p - vec3f(${VOL.x0}.0, ${VOL.y0}.0, ${VOL.z0}.0)) / vec3f(${VOL.nx * VOL.cell}.0, ${VOL.ny * VOL.cell}.0, ${VOL.nz * VOL.cell}.0);
  let v = textureSampleLevel(cVol, linearClamp, q, 0.0);
  let inside = step(0.0, min(min(q.x, q.y), q.z)) * step(max(max(q.x, q.y), q.z), 1.0) * step(0.5, v.a);
  return mix(vec4f(0.0, 0.0, 1.0, 0.0), v, inside);
}

const C_TEX: f32 = ${TEX}.0;
const C_IDN: f32 = ${IDN}.0;
const C_NL: u32 = ${LAYOUT_NAMES.length}u;
var<private> C_LSIZE: array<f32, ${LAYOUT_NAMES.length}> = array<f32, ${LAYOUT_NAMES.length}>(${LAYOUT_NAMES.map((n) => LAYOUTS[n].size.toFixed(1)).join(',')});
var<private> C_LDEPTH: array<f32, ${LAYOUT_NAMES.length}> = array<f32, ${LAYOUT_NAMES.length}>(${LAYOUT_NAMES.map((n) => (LAYOUTS[n].depth * 2.5 + (LAYOUTS[n].bulge || 0) * 2).toFixed(4)).join(',')});

// header: cdata[0] = (tableBase, facadeBase, windowBase, paletteBase); cdata[1+i] = (layoutOffset, count, 0, 0)
fn c_fac(i: u32, k: u32) -> vec4f { return cdata[u32(cdata[0].y) + i * ${FAC_STRIDE}u + k]; }
fn c_win(i: u32, k: u32) -> vec4f { return cdata[u32(cdata[0].z) + i * ${WIN_STRIDE}u + k]; }

fn c_h1(x: f32) -> f32 { return fract(sin(x * 127.1 + 311.7) * 43758.5453); }
fn c_h2(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn c_h22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn c_hu(x: u32) -> f32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return f32(h & 0xffffffu) / 16777216.0; }

fn c_frameT(n: vec3f) -> vec3f {
  let l = length(n.xz);
  if (l > 0.08) { return vec3f(n.z / l, 0.0, -n.x / l); }
  return normalize(vec3f(1.0, 0.0, 0.0) - n * n.x);
}

struct CBlk { lo: vec2f, sz: vec2f, cell: vec2f, id: u32, rnd: f32, rnd2: f32 };
// Exact block lookup in layout space (metres). rnd is unique per block across tiles.
fn c_block(p: vec2f, layer: u32) -> CBlk {
  let S = C_LSIZE[layer];
  let t = fract(p / S);
  let q = vec2i(min(t * C_IDN, vec2f(C_IDN - 1.0)));
  let e = textureLoad(cIds, q, i32(layer), 0);
  var b: CBlk;
  b.id = u32(e.r * 255.0 + 0.5) + u32(e.g * 255.0 + 0.5) * 256u;
  let r = cdata[u32(cdata[0].x) + u32(cdata[1u + layer].x) + b.id];
  b.sz = r.zw - r.xy;
  var d = p - r.xy; d = d - S * floor((d + (S - b.sz) * 0.5) / S);
  b.lo = d;
  b.cell = floor((p - d + b.sz * 0.5) * 8.0);
  b.rnd = c_h2(b.cell + f32(layer) * 17.0);
  b.rnd2 = c_h2(b.cell * 1.37 + 91.7);
  return b;
}

fn c_det(uv: vec2f, l: i32, lod: f32) -> vec4f { return textureSampleLevel(cDet, cSmp, uv, l, lod); }

// Warm light colour by temperature 0 (deep ember) .. 1 (pale candle)
fn c_warm(t: f32) -> vec3f {
  let a = vec3f(1.0, 0.20, 0.03); let b = vec3f(1.0, 0.46, 0.13); let c = vec3f(1.0, 0.80, 0.56);
  return select(mix(b, c, (t - 0.5) * 2.0), mix(a, b, t * 2.0), t < 0.5);
}
fn c_night() -> f32 { return saturate1(max(world.skyHorizon.w, world.fogParams2.w * 0.35)); }

// ---------------------------------------------------------------------------------
// Interior mapping. p: point on glass in window space (x right, y up from sill). d: ray dir in window space (z<0 going in).
// W0 = (width, height, seed, kind)  W1 = (floorDrop, roomDepth, roomHalfW, ceilAbove)  W2 = (temp, gain, curtain, flags)
// returns radiance (rgb) ; lit = group intensity * tint
fn c_interior(p: vec2f, dir: vec3f, W0: vec4f, W1: vec4f, W2: vec4f, lit: vec3f, day: vec3f, fp: f32) -> vec3f {
  let seed = W0.z; let kind = i32(W0.w + 0.5);
  let r1 = c_h1(seed * 91.3); let r2 = c_h1(seed * 47.1 + 3.0); let r3 = c_h1(seed * 13.7 + 7.0);
  let xo = (r1 - 0.5) * max(W1.z * 2.0 - W0.x, 0.0) * 0.6;
  let bmin = vec3f(-W1.z + xo, -W1.x, -W1.y); let bmax = vec3f(W1.z + xo, W0.y + W1.w, 0.6);
  let o = vec3f(p, 0.0);
  let dd = vec3f(select(dir.x, 1e-4, abs(dir.x) < 1e-4), select(dir.y, 1e-4, abs(dir.y) < 1e-4), min(dir.z, -1e-3));
  let tb = (select(bmin, bmax, dd > vec3f(0.0)) - o) / dd;
  let t = min(min(tb.x, tb.y), tb.z);
  let h = o + dd * t;
  let roomH = bmax.y - bmin.y;
  let hy = (h.y - bmin.y) / roomH;
  let lodn = clamp(log2(max(fp * 60.0, 1.0)), 0.0, 8.0);
  var alb = vec3f(0.42, 0.36, 0.29);
  // wall palette per room
  let pal = c_h1(seed * 5.3);
  var wallc = mix(vec3f(0.46, 0.40, 0.32), vec3f(0.36, 0.33, 0.30), r2);
  if (pal < 0.18) { wallc = vec3f(0.40, 0.17, 0.12); } else if (pal < 0.32) { wallc = vec3f(0.20, 0.27, 0.20); } else if (pal < 0.42) { wallc = vec3f(0.20, 0.23, 0.32); } else if (pal < 0.55) { wallc = vec3f(0.30, 0.20, 0.12); }
  var q: vec2f; var face = 0;
  if (t == tb.z) { q = h.xy; face = 0; } else if (t == tb.x) { q = h.zy; face = 1; } else { q = h.xz; face = select(2, 3, dd.y > 0.0); }
  let nz = c_det(q * 0.35 + seed * 7.0, 0, lodn).r;
  var emit = vec3f(0.0);
  // the lamp usually sits somewhere in view of the window
  let lp = vec3f((r2 - 0.5) * min(W1.z * 1.4, W0.x * 1.3 + 1.5), clamp(W0.y * (0.15 + 0.5 * r3), bmin.y + 1.0, bmax.y - 0.8), -W1.y * (0.25 + 0.5 * r1));
  if (face <= 1) {
    alb = wallc * (0.75 + 0.5 * nz);
    let wy = h.y - bmin.y;
    // wainscot
    if (wy < 1.0) { alb = vec3f(0.16, 0.10, 0.06) * (0.8 + 0.3 * step(0.5, fract(q.x * 1.5))); }
    let bay = floor(q.x / 2.2 + r3 * 3.0); let bx = fract(q.x / 2.2 + r3 * 3.0); let bh = c_h2(vec2f(bay, seed * 31.0 + f32(face)));
    let tall = min(roomH - 0.6, 3.2);
    if (kind == 1 || bh < 0.3) { // bookshelves
      if (bx > 0.08 && bx < 0.92 && wy > 0.2 && wy < select(tall, roomH - 1.0, kind == 1)) {
        let sh = floor(wy / 0.42); let sy = fract(wy / 0.42);
        let bk = floor(q.x * 16.0); let bc = c_h2(vec2f(bk, sh + bay * 7.0));
        var book = mix(vec3f(0.30, 0.10, 0.06), vec3f(0.12, 0.16, 0.10), bc) * (0.5 + bc);
        book = mix(book, vec3f(0.35, 0.26, 0.12), step(0.8, fract(bc * 7.0)));
        let aa = saturate1(fp * 12.0);
        book = mix(book, vec3f(0.2, 0.13, 0.08), aa);
        alb = select(book, vec3f(0.10, 0.06, 0.03), sy < 0.1 || sy > 0.72 + bc * 0.2 * (1.0 - aa));
      }
    } else if (bh < 0.5) { // doorway / dark arch
      let ax = (bx - 0.5) * 2.2; let ay = wy - 1.9;
      if (abs(ax) < 0.6 && (ay < 0.0 || length(vec2f(ax, ay)) < 0.6)) { alb = vec3f(0.03, 0.025, 0.02); if (bh < 0.38) { emit = lit * 0.25; } }
    } else if (bh < 0.68) { // hanging / portrait
      if (bx > 0.25 && bx < 0.75 && wy > 1.3 && wy < 2.6) { alb = mix(vec3f(0.35, 0.08, 0.05), vec3f(0.10, 0.14, 0.25), fract(bh * 13.0)) * (0.6 + 0.8 * nz); if (bx < 0.29 || bx > 0.71 || wy < 1.38 || wy > 2.52) { alb = vec3f(0.5, 0.36, 0.14); } }
    } else if (bh < 0.78 && face == 0) { // hearth
      let ax = (bx - 0.5) * 2.2;
      if (abs(ax) < 0.8 && wy < 1.5) { alb = vec3f(0.3, 0.28, 0.25); if (abs(ax) < 0.55 && wy < 1.1) { alb = vec3f(0.02); emit = lit * vec3f(1.2, 0.6, 0.3) * 3.0 * smoothstep(0.9, 0.0, wy + abs(ax) * 0.6); } }
    }
    if (roomH > 8.0) { // tall halls: arcading rhythm with hangings
      let ax = fract(q.x / 4.5) - 0.5; let bay2 = floor(q.x / 4.5); let ty = fract(wy / 9.0);
      alb = wallc * (0.7 + 0.5 * nz) * (0.75 + 0.6 * smoothstep(0.36, 0.42, abs(ax)));
      if (abs(ax) < 0.2 && ty > 0.2 && ty < 0.8 && c_h2(vec2f(bay2, floor(wy / 9.0))) < 0.6) { alb = mix(vec3f(0.30, 0.07, 0.05), vec3f(0.10, 0.13, 0.22), step(0.5, c_h2(vec2f(bay2, 3.0)))); }
      alb *= 0.6 + 0.4 * step(0.08, ty);
    }
  } else if (face == 2) {
    alb = vec3f(0.20, 0.14, 0.09) * (0.7 + 0.6 * nz);
    let rc = abs(h.xz - vec2f(xo, -W1.y * 0.5));
    if (rc.x < W1.z * 0.6 && rc.y < W1.y * 0.3) { alb = mix(vec3f(0.30, 0.07, 0.05), vec3f(0.10, 0.12, 0.2), step(0.6, r3)); }
  } else {
    alb = vec3f(0.30, 0.26, 0.21);
    let beam = step(0.72, fract(h.x / 1.4));
    alb = mix(alb, vec3f(0.12, 0.08, 0.05), beam);
  }
  // corner occlusion
  let e3 = min(h - bmin, bmax - h);
  let ed = select(select(min(e3.x, e3.z), min(e3.y, e3.z), face == 1), min(e3.x, e3.y), face == 0);
  let occ = 0.45 + 0.55 * smoothstep(0.0, 1.2, ed);
  let ld = h - lp; let l2 = dot(ld, ld);
  let rr = max(2.2, W1.y * 0.5 + min(roomH, 14.0) * 0.3);
  var irr = lit * (0.08 + 3.4 / (1.0 + l2 / (rr * rr * 0.10))) * (0.7 + 0.4 * hy);
  let dl = day * (0.25 + 0.75 * exp(h.z * 0.35));
  var col = alb * (irr + dl) * occ + emit;

  // mid-depth furniture card
  let zc = -W1.y * (0.35 + 0.3 * r3);
  let tc = zc / dd.z;
  if (tc < t) {
    let c = o + dd * tc; let cy = c.y - bmin.y; let cx = c.x - xo;
    var m = 0.0; var cc = vec3f(0.10, 0.065, 0.04);
    let fx = (r3 - 0.5) * min(W1.z, W0.x + 1.0) - xo;
    if (kind == 2) { // bed / tall furniture
      if (abs(cx - fx) < 1.0 && cy < 0.7) { m = 1.0; cc = vec3f(0.3, 0.08, 0.06); }
      if (abs(abs(cx - fx) - 1.0) < 0.05 && cy < 2.3) { m = 1.0; }
      if (abs(cx - fx) < 1.05 && cy > 2.1 && cy < 2.4) { m = 1.0; cc = vec3f(0.3, 0.08, 0.06); }
    } else if (roomH < 8.0) {
      if (abs(cx - fx) < 1.1 && cy > 0.72 && cy < 0.82) { m = 1.0; }
      if (abs(abs(cx - fx) - 0.95) < 0.05 && cy < 0.75) { m = 1.0; }
      if (abs(cx - fx - 1.5) < 0.25 && cy < 1.1 && r1 > 0.4) { m = 1.0; }
      if (abs(cx - fx + 0.4) < 0.18 && cy > 0.82 && cy < 1.05) { m = 1.0; cc = vec3f(0.25, 0.18, 0.1); }
    } else {
      // columns / long tables in halls
      let px = abs(fract(cx / 6.0 + 0.5) - 0.5) * 6.0;
      if (px < 0.45) { m = 1.0; cc = vec3f(0.35, 0.31, 0.26) * (1.0 - px); }
      if (cy < 1.0) { m = 1.0; }
    }
    if (m > 0.0) { let l3 = dot(c - lp, c - lp); col = cc * (lit * (0.2 + 2.0 / (1.0 + l3 / (rr * rr * 0.16))) + day * 0.5); }
  }
  // visible flame / chandelier glow
  let tl = lp.z / dd.z;
  if (tl > 0.0 && tl < t + 0.5) {
    let c = o + dd * tl; let g = length(c.xy - lp.xy);
    let fl = 0.9 + 0.1 * sin(world.time.x * 7.0 + seed * 40.0);
    col += lit * fl * (6.0 * smoothstep(0.09 + fp, 0.0, g) * saturate1(0.12 / (0.05 + fp)) + 0.5 * exp(-g * 2.2));
    if (roomH > 8.0) { // scatter of candle points
      let gq = c.xy / 1.3; let gi = floor(gq); let go = c_h22(gi + seed) - 0.5;
      let gd = length((fract(gq) - 0.5 - go * 0.6) * 1.3);
      let band = step(abs(c.y - lp.y), roomH * 0.18);
      col += lit * band * step(0.45, c_h2(gi * 3.1)) * (3.0 * smoothstep(0.07 + fp, 0.0, gd) * saturate1(0.15 / (0.07 + fp)));
    }
  }
  // curtains / shutters just behind the glass
  let cur = W2.z;
  if (cur > 0.01) {
    let tz = -0.25 / dd.z; let c = o.xy + dd.xy * tz;
    let ex = W0.x * 0.5 - abs(c.x);
    // tied-back drapes, or a single drape drawn across one side
    let side = select(1.0, select(0.4, 1.6, c.x * (r1 - 0.5) > 0.0), r3 > 0.6);
    let tie = select(1.0, 0.75 + 0.5 * smoothstep(0.0, 0.6, abs(c.y / W0.y - 0.35)), r2 < 0.5);
    let cw = cur * min(W0.x, 1.2 + W0.x * 0.3) * 0.42 * tie * side;
    let cm = smoothstep(cw + fp, cw - fp - 0.01, ex);
    let fold = 0.65 + 0.35 * sin(c.x * 28.0 + sin(c.y * 2.0) * 1.5) * saturate1(1.0 - fp * 15.0);
    var ccol = vec3f(0.32, 0.06, 0.04);
    if (r2 > 0.75) { ccol = vec3f(0.08, 0.16, 0.10); } else if (r2 > 0.55) { ccol = vec3f(0.10, 0.12, 0.24); } else if (r2 > 0.4) { ccol = vec3f(0.36, 0.25, 0.10); }
    let pel = smoothstep(W0.y * 0.9 - fp, W0.y * 0.9 + fp + 0.01, c.y + sin(c.x * 5.0) * 0.03) * step(0.75, r2 + r1 * 0.3);
    col = mix(col, ccol * fold * (lit * (0.12 + 0.3 * smoothstep(0.0, max(cw, 0.05), ex)) + day * 0.9), max(cm, pel));
  }
  return col;
}

// Leaded glazing. Returns (lead coverage, pane rand x, pane rand y, bar coverage)
fn c_lead(p: vec2f, style: f32, fp: f32, seed: f32) -> vec4f {
  var q: vec2f; var sz: f32;
  if (style < 0.5) { // diamond quarries
    let s = vec2f(0.13, 0.19);
    q = vec2f(p.x / s.x + p.y / s.y, p.x / s.x - p.y / s.y); sz = 0.107;
  } else if (style < 1.5) { // rectangular
    let s = vec2f(0.16, 0.22); q = p / s; sz = 0.16;
  } else { // large panes
    let s = vec2f(0.42, 0.55); q = p / s; sz = 0.42;
  }
  let f = abs(fract(q) - 0.5); let e = (0.5 - max(f.x, f.y)) * sz;
  let w = 0.008;
  let aa = max(fp, 0.0005);
  var lead = 1.0 - smoothstep(w - aa * 0.5, w + aa, e);
  let avg = clamp(w * 4.0 / sz, 0.0, 0.5);
  lead = mix(lead, avg, saturate1(fp / (sz * 0.45)));
  // saddle bars
  let by = abs(fract(p.y / 0.75 + 0.5) - 0.5) * 0.75;
  var barc = 1.0 - smoothstep(0.016, 0.016 + aa * 1.5, by);
  barc = mix(barc, 0.045, saturate1(fp / 0.12));
  let r = c_h22(floor(q) + seed * 17.0);
  return vec4f(lead, r, barc);
}

// Soft shoulder so bright rooms keep their hue instead of clipping to white.
fn c_shoulder(c: vec3f, k: f32) -> vec3f { let l = max(max(c.r, c.g), max(c.b, 1e-5)); return c * select(1.0, (k + (l - k) / (1.0 + (l - k) * 0.9 / k)) / l, l > k); }

// Distant stand-in for c_interior.
fn c_farRoom(p: vec2f, W0: vec4f, W2: vec4f, lit: vec3f, day: vec3f) -> vec3f {
  let r = c_h22(vec2f(W0.z * 7.3, W0.z * 3.1));
  let q = vec2f(p.x / max(W0.x, 0.3) - (r.x - 0.5) * 0.8, p.y / max(W0.y, 0.5) - (0.2 + r.y * 0.35));
  let g = 0.55 + 1.2 * exp(-dot(q, q) * 5.0);
  return lit * (0.6 + 0.1 * clamp(W2.y - 1.0, 0.0, 5.0)) * g * (1.0 - W2.z * 0.25) + day * 0.2;
}

// Silhouette of mullions, transoms and an inner frame, kept legible at mid distance.
fn c_mullion(p: vec2f, W0: vec4f, flags: u32, fp: f32, lw0: f32) -> f32 {
  let w = max(W0.x, 0.2); let h = max(W0.y, 0.3);
  if ((flags & 80u) != 0u || w < 0.6) { return 0.0; }
  let n = clamp(round(w / select(0.85, max(lw0, 0.4), (flags & 128u) != 0u && lw0 < w * 0.75)), 1.0, 8.0);
  let lw = w / n;
  let x = (p.x + w * 0.5) / lw;
  let bw = clamp(w * 0.05, 0.05, 0.18);
  let aa = max(fp, 0.002);
  let k = clamp(bw * 3.0 / aa, 0.0, 1.0);
  var m = 0.0;
  if (n > 1.5) {
    let i = round(x);
    let d = abs(x - i) * lw;
    m = (1.0 - smoothstep(bw, bw + aa, d)) * step(0.5, i) * step(i, n - 0.5);
  } else if (h > 1.6 && w > 0.75) {
    m = (1.0 - smoothstep(bw * 0.6, bw * 0.6 + aa, abs(p.x))) * 0.85;
  }
  // transoms
  let nt = clamp(floor(h / 1.5), 0.0, 5.0);
  if (nt >= 1.0) {
    let th = h / (nt + 1.0);
    let j = round(p.y / th);
    let d = abs(p.y - j * th);
    m = max(m, (1.0 - smoothstep(bw * 0.8, bw * 0.8 + aa, d)) * step(0.5, j) * step(j, nt + 0.5));
  }
  // arched heads of the individual lights
  if ((flags & 256u) == 0u && n > 1.5 && h > w * 1.2) {
    let spring = h - w * 0.55;
    let lx = (fract(x) - 0.5) * lw;
    let ly = p.y - spring;
    let r = lw * 0.8;
    let dd = length(vec2f(abs(lx) + (r - lw * 0.5), max(ly, 0.0))) - r;
    if (ly > 0.0) { m = max(m, (1.0 - smoothstep(bw, bw + aa, abs(dd))) * 0.9); }
  }
  // inner frame
  let e = min(w * 0.5 - abs(p.x), p.y);
  m = max(m, 1.0 - smoothstep(bw * 0.7, bw * 0.7 + aa, e));
  return m * mix(0.3, 1.0, k);
}

// Radiance seen through a window from outside.
fn c_room(p: vec2f, dir: vec3f, W0: vec4f, W1: vec4f, W2: vec4f, lit: vec3f, day: vec3f, fp: f32, lw0: f32) -> vec3f {
  var col: vec3f;
  let flags = u32(W2.w + 0.5);
  let far = c_farRoom(p, W0, W2, lit, day);
  if (fp > 0.4) { col = far; } else {
    let nearG = select(1.0, (1.6 + (W2.y - 1.6) * 0.15) / W2.y, W2.y > 1.6);
    col = c_interior(p, dir, W0, W1, W2, lit * mix(nearG, 1.0, smoothstep(0.08, 0.3, fp)), day, fp);
    // light pools low in the opening and falls off toward the head and reveals
    let r = c_h22(vec2f(W0.z * 7.3, W0.z * 3.1));
    let q = vec2f(p.x / max(W0.x, 0.3) - (r.x - 0.5) * 0.7, p.y / max(W0.y, 0.5) - (0.22 + r.y * 0.3));
    let pq = q * vec2f(1.0, 1.25);
    let pool = 0.16 + 1.1 * exp(-dot(pq, pq) * 7.0);
    let e = min(W0.x * 0.5 - abs(p.x), min(p.y, W0.y - p.y));
    col *= pool * (0.35 + 0.65 * smoothstep(0.0, min(1.0, W0.x * 0.35), e));
    // unglazed openings: a deep inner reveal in shadow and hanging banners inside the hall
    if ((flags & 1u) != 0u) {
      let ip = p + dir.xy / max(-dir.z, 0.25) * 1.2;
      let ie = min(W0.x * 0.5 - abs(ip.x), min(ip.y, W0.y - ip.y));
      col *= mix(0.22, 1.0, smoothstep(-0.05, 0.25, ie));
      let hang = smoothstep(0.3, 0.36, abs(fract(ip.x / 1.9 + r.x) - 0.5)) * smoothstep(0.25, 0.4, p.y / W0.y);
      col = mix(col, col * vec3f(0.45, 0.16, 0.12), hang * 0.8);
    }
    // each light of a mullioned window catches the lamp a little differently
    if ((flags & 128u) != 0u && lw0 < W0.x * 0.75) { col *= 0.75 + 0.5 * c_h1(floor((p.x + W0.x * 0.5) / max(lw0, 0.3)) + W0.z * 3.0); }
    col = mix(col, far, smoothstep(0.2, 0.4, fp));
  }
  col = c_shoulder(col, mix(0.55, 1.2 + clamp(W2.y, 0.0, 6.0) * 1.6, smoothstep(0.08, 0.45, fp)));
  let traced = (flags & 128u) != 0u;
  if (!traced || fp > 0.05) { col *= 1.0 - 0.92 * c_mullion(p, W0, flags, fp, lw0) * select(1.0, smoothstep(0.05, 0.12, fp), traced) * (1.0 - 0.7 * smoothstep(0.3, 0.8, fp)); }
  return col;
}

// Stained glass lit from within: light pools low and each light differs.
fn c_stainedGlow(p: vec2f, W0: vec4f, W2: vec4f, W3: vec4f, flags: u32, fp: f32) -> f32 {
  let r = c_h22(vec2f(W0.z * 5.1, W0.z * 2.3));
  let q = vec2f(p.x / max(W0.x, 0.3) - (r.x - 0.5) * 0.4, p.y / max(W0.y, 0.5) - (0.25 + r.y * 0.2));
  var g = 0.4 + 1.15 * exp(-dot(q * vec2f(1.0, 1.3), q * vec2f(1.0, 1.3)) * 4.5);
  let lw = max(W3.y, 0.5);
  if ((flags & 64u) == 0u) {
    let cell = vec2f(floor(p.x / lw + 0.5), floor(p.y / (lw * 3.0)));
    g *= 0.7 + 0.6 * c_h2(cell + W0.z * 7.0);
    if (fp > 0.06) { g *= 1.0 - 0.8 * c_mullion(p, W0, flags, fp, lw) * smoothstep(0.06, 0.14, fp); }
  }
  return g * clamp(W2.y, 0.1, mix(1.8, 6.0, smoothstep(0.1, 0.5, fp)));
}
// When a director forces most groups on (ccfg.d.y), the clusters relax: dark stretches fill in with varied
// light while clusters and landmarks keep the lead.
fn c_fill(W0: vec4f, W2: vec4f) -> vec4f {
  let fill = ccfg.d.y;
  if (fill <= 0.0 || (u32(W2.w + 0.5) & 556u) != 0u) { return W2; }
  let r = c_h22(vec2f(W0.z * 3.7, W0.z * 11.3));
  let g = select(0.6 + 1.5 * r.y * r.y, 0.3, r.x > 0.94);
  return vec4f(W2.x, mix(W2.y, max(g, min(W2.y, 1.6 + (W2.y - 1.6) * 0.6)), fill), W2.z, W2.w);
}

// Group level as seen through a window: landmarks keep a glow while their group is only dimmed.
fn c_grp(grp: vec3f, flags: u32) -> vec3f {
  if ((flags & 512u) == 0u) { return grp; }
  let l = max(grp.r, max(grp.g, grp.b));
  return grp * select(1.0, max(l, 0.7) / max(l, 1e-3), l > 0.08);
}

// Stained glass sample: rgb linear tint, a = glass coverage.
fn c_stained(p: vec2f, W0: vec4f, W3: vec4f, flags: u32, fp: f32) -> vec4f {
  var sg: vec4f;
  if ((flags & 64u) != 0u) {
    sg = textureSampleLevel(cArt, cSmp, vec2f(p.x / W0.x + 0.5, 1.0 - p.y / W0.y), i32(W3.z), max(0.0, log2(fp * 1024.0 / W0.x)));
  } else {
    let lw = max(W3.y, 0.5); let sc = select(1.0, 1.5, W0.y > 9.0);
    let u = p.x / lw + 0.5; let v = p.y / (lw * 2.0 * sc);
    let cell = vec2f(floor(u), floor(v));
    let h = c_h2(cell + W0.z * 13.0);
    var lay = i32(W3.z);
    if (h > 0.72) { lay = select(select(0, 1, lay == 0), 3, lay == 1); }
    var fu = fract(u); if (fract(h * 7.0) > 0.5) { fu = 1.0 - fu; }
    let fv = fract(v) + select(0.0, 0.5, fract(h * 13.0) > 0.5);
    sg = textureSampleLevel(cArt, cSmp, vec2f(fu, 1.0 - fv), lay, max(0.0, log2(fp * 1024.0 / (lw * 2.0 * sc))));
  }
  var t = sg.rgb * sg.rgb;
  t = mix(vec3f(luminance(t)), t, 0.85);
  return vec4f(t, sg.a);
}
`;
