// Derived surface shader for the classes2 pack: painted art, carved glowing runes, an aged mirror and the
// dappled light of the enchanted clearing. Every material keeps a plain fallback look if this is unavailable.
import { MATS } from '../../lib.js';
import { ART, ART_SIZE, LAYERS, L } from './layers.js';
import { GLADE, gapOf } from './glade.js';

// mode ids
export const MODE = { art: 30, tile: 31, carve: 32, glyph: 33, leaf: 34, ground: 35, wood: 36, vista: 37, mirror: 38, beam: 39, fur: 40, magic: 41, tilecarve: 42, star: 43 };

/** name -> {mode, layer, scale, p:[a,b,c], patch} filled by mats.js */
export const CUSTOM = {};
export function custom(name, mode, o = {}) { CUSTOM[name] = { mode: MODE[mode], ...o }; }

const f = (v) => (Number.isInteger(v) ? v.toFixed(1) : v.toFixed(4));
const GAPS = GLADE.pools.map(gapOf);

const CODE = /* wgsl */`
struct C2Cfg { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
// a: x stars blend, y rune boost, z dapple gain, w vista gain
// b: glade origin xyz, w cos yaw ; c: x sin yaw, yzw art groups ready ; d: rune glow centre xyz, w pulse
@group(3) @binding(6) var c2art: texture_2d_array<f32>;
@group(3) @binding(7) var<uniform> c2cfg: C2Cfg;

var<private> c2_mode: u32;
var<private> c2_leaf: f32;
var<private> c2_out: vec4f;

const C2SUN = vec3f(${GLADE.sun.map(f).join(',')});
const C2CAN = ${f(GLADE.canopy)};
const C2NG = ${GAPS.length};
fn c2Gap(i: i32) -> vec3f {
  var G = array<vec3f, ${GAPS.length}>(${GAPS.map((g) => `vec3f(${g.map(f).join(',')})`).join(',')});
  return G[i];
}

fn c2Lin(c: vec3f) -> vec3f { return c * c * (c * 0.28 + 0.72); }
fn c2Lod(fp: f32, texPerM: f32) -> f32 { return max(log2(max(fp * texPerM, 1e-4)) - 0.4, 0.0); }
// fitted art: layer packed into u
fn c2Unpack(uv: vec2f) -> vec3f { let l = floor(uv.x / 4.0); let u = uv.x - l * 4.0 - 1.0; return vec3f(clamp(u, 0.001, 0.999), clamp(1.0 - uv.y, 0.001, 0.999), l); }
// c2cfg.c.yzw: readiness of the three groups of painted layers
fn c2Ready(l: f32) -> bool { if (l < ${L.stone_a}.0) { return c2cfg.c.y > 0.5; } if (l < ${L.leaves}.0) { return c2cfg.c.z > 0.5; } return c2cfg.c.w > 0.5; }
fn c2Tex(t: vec3f, lod: f32) -> vec4f {
  if (!c2Ready(t.z)) { // stand-in while the layer is still being painted
    let l = i32(t.z + 0.5);
    if (l < 3) { let q = step(vec2f(0.5), fract(t.xy * 2.0)); return vec4f(select(select(vec3f(0.36, 0.12, 0.1), vec3f(0.3, 0.29, 0.28), l == 2), vec3f(0.12, 0.2, 0.15), l == 1) * (0.8 + 0.2 * (q.x + q.y)), 1.0); }
    if (l < ${L.chart_a} || l == ${L.rboard} || l == ${L.wheel}) { return vec4f(0.12, 0.14, 0.13, 1.0); }
    if (l == ${L.paint_loch} || l == ${L.paint_glen} || l == ${L.banner} || l == ${L.rug_mcg}) { return vec4f(0.2, 0.2, 0.16, 1.0); }
    if (l >= ${L.stone_a} && l <= ${L.glyphs}) { return vec4f(0.0, 0.0, 0.0, 1.0); }
    if (l == ${L.leaves} || l == ${L.ferns}) { let q = fract(t.xy * 2.0) - 0.5; let n = tnoise(t.xy * 3.0).r; return vec4f(0.26, 0.38, 0.16, step(length(q) + (n - 0.5) * 0.5, 0.36)); }
    if (l == ${L.floor}) { return vec4f(vec3f(0.25, 0.32, 0.13) * (0.8 + 0.4 * tnoise(t.xy).r), 1.0); }
    if (l == ${L.rings}) { return vec4f(0.6, 0.5, 0.38, 1.0); }
    return vec4f(0.78, 0.7, 0.56, 1.0);
  }
  return textureSampleLevel(c2art, ismp, t.xy, i32(t.z + 0.5), lod);
}

// world <-> glade local
fn c2Local(p: vec3f) -> vec3f { let d = p - c2cfg.b.xyz; let c = c2cfg.b.w; let s = c2cfg.c.x; return vec3f(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }
fn c2DirL(d: vec3f) -> vec3f { let c = c2cfg.b.w; let s = c2cfg.c.x; return vec3f(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }

fn c2Gaps(q: vec2f) -> f32 {
  var g = 0.0;
  for (var i = 0; i < C2NG; i++) { let G = c2Gap(i); let d = length(q - G.xy) / G.z; g = max(g, 1.0 - smoothstep(0.35, 1.25, d)); }
  return g;
}
fn c2Proj(p: vec3f) -> vec2f { return p.xz + C2SUN.xz / C2SUN.y * (C2CAN - p.y); }
// sunlight passing the canopy at canopy point q
fn c2Dapple(q: vec2f, t: f32) -> f32 {
  let sway = vec2f(sin(t * 0.7 + q.x * 0.8), cos(t * 0.55 + q.y * 0.9)) * 0.035;
  let g = c2Gaps(q);
  let n1 = tnoise((q + sway) * 0.16).b;
  let n2 = tnoise((q - sway * 1.7) * 0.21 + 0.37).r;
  let n3 = tnoise(q * 0.07 + 0.11).g;
  let n4 = tnoise((q + sway * 2.3) * 0.33 + 0.61).b;
  let f = mix(n1, n4, 0.45) + (n2 - 0.5) * 0.9;
  let fleck = smoothstep(0.62, 0.22, f + (1.0 - g) * 0.6 - g * 0.22);
  let stray = smoothstep(0.30, 0.10, f) * smoothstep(0.52, 0.7, n3) * 0.45;
  return max(fleck * smoothstep(0.0, 0.6, g), stray);
}
fn c2SunCol() -> vec3f { return mix(vec3f(1.0, 0.95, 0.70), vec3f(0.30, 0.42, 0.75) * 0.10, c2cfg.a.x) * c2cfg.a.z; }

// furrowed bark height from uv in metres
fn c2Bark(uv: vec2f) -> f32 {
  let w = tnoise(uv * vec2f(0.6, 0.25)).r - 0.5;
  let a = tnoise(vec2f(uv.x * 2.2 + w * 0.35, uv.y * 0.45)).r;
  let b = tnoise(vec2f(uv.x * 5.0 + w * 0.5, uv.y * 1.6) + 0.3).g;
  let c = tnoise(vec2f(uv.x * 1.6 + w * 0.3, uv.y * 0.4) + 0.6).b;
  let fis = smoothstep(0.0, 0.22, abs(a - 0.5) * 2.0);
  return saturate1(fis * 0.45 + smoothstep(0.05, 0.6, c) * 0.25 + (b - 0.5) * 0.7 + 0.15);
}

fn c2Stars(d: vec3f, t: f32) -> vec3f {
  var e = vec3f(0.0);
  let uv = d.xz / (abs(d.y) + 0.35);
  let neb = tnoise(uv * 0.12 + 0.3).r;
  let bq = (uv.x * 0.8 + uv.y * 0.5 - 0.2) * 1.6; let band = exp(-bq * bq);
  e += vec3f(0.010, 0.016, 0.040) * (0.5 + neb) + vec3f(0.03, 0.035, 0.06) * band * neb;
  for (var k = 0; k < 3; k++) {
    let fk = f32(k); let sc = 14.0 + fk * 17.0;
    let p = uv * sc + fk * 7.3; let id = floor(p); let h = hash22(id); let mg = hash12(id + 3.1);
    let dd = length(fract(p) - 0.25 - h * 0.5);
    let on = step(0.86 - band * 0.12, mg);
    let tw = 0.7 + 0.3 * sin(t * (1.0 + h.x * 3.0) + h.y * 50.0);
    e += mix(vec3f(1.0, 0.85, 0.7), vec3f(0.7, 0.82, 1.0), h.x) * exp(-dd * dd * 260.0) * on * tw * (0.25 + 1.6 * pow(h.y, 4.0)) * (1.0 - fk * 0.25);
  }
  return e;
}

// The imagined forest beyond the walls of the clearing.
fn c2Vista(p: vec3f, D: vec3f, t: f32) -> vec3f {
  let night = c2cfg.a.x;
  let fogC = mix(vec3f(0.034, 0.058, 0.036), vec3f(0.006, 0.010, 0.022), night);
  let glowC = mix(vec3f(0.11, 0.155, 0.08), vec3f(0.012, 0.018, 0.04), night);
  let toward = pow(saturate1(dot(normalize(vec3f(D.x, 0.0, D.z) + 1e-5), normalize(vec3f(C2SUN.x, 0.0, C2SUN.z))) * 0.5 + 0.5), 2.0);
  let haze = mix(fogC, glowC, toward * 0.7) * (0.55 + 0.75 * tnoise(vec2f(atan2(D.z, D.x) * 0.6, D.y * 0.8)).r) * (0.6 + 0.6 * smoothstep(-0.1, 0.3, D.y));
  let amb = mix(vec3f(1.0), vec3f(0.10, 0.14, 0.26), night);

  // limits: ground and high canopy
  var tEnd = 70.0; var kind = 0;
  if (D.y < -0.001) { let tg = -p.y / D.y; if (tg < tEnd) { tEnd = tg; kind = 1; } }
  let topY = 11.0;
  if (D.y > 0.001) { let tc = (topY - p.y) / D.y; if (tc < tEnd) { tEnd = tc; kind = 2; } }

  // trunks on a jittered grid
  let cs = 3.0;
  var hitT = tEnd; var hitN = vec3f(0.0); var hitId = 0.0; var hit = false;
  let d2 = D.xz; let l2 = max(length(d2), 1e-4); let rd = d2 / l2;
  var cell = floor(p.xz / cs);
  let st = sign(rd + 1e-6);
  let inv = 1.0 / max(abs(rd), vec2f(1e-4));
  var tm = ((cell + max(st, vec2f(0.0))) * cs - p.xz) * st * inv;
  let tdel = cs * inv;
  let maxT = tEnd * l2;
  for (var i = 0; i < 16; i++) {
    let h = hash22(cell + 17.0); let h3 = hash12(cell + 5.0);
    let ctr = (cell + 0.25 + h * 0.5) * cs;
    let inside = ctr.x > ${f(GLADE.x0 - 0.6)} && ctr.x < ${f(GLADE.x1 + 0.6)} && ctr.y > ${f(GLADE.z0 - 0.6)} && ctr.y < ${f(GLADE.z1 + 0.6)};
    if (!inside && h3 > 0.18) {
      let tc0 = max(dot(ctr - p.xz, rd), 0.0) / l2; let hy = max(p.y + D.y * tc0, 0.0);
      let r = (0.10 + 0.30 * h3 * h3 * h3) * (1.0 + 0.5 * exp(-hy * 2.5) - hy * 0.02);
      let lean = (h - 0.5) * 0.12 * hy;
      let oc = ctr + lean - p.xz; let tc = dot(oc, rd); let perp = dot(oc, oc) - tc * tc;
      if (tc > 0.0 && perp < r * r) {
        let th = (tc - sqrt(r * r - perp)) / l2;
        if (th < tEnd) { hitT = th; let q = p.xz + D.xz * th - ctr - lean; hitN = vec3f(q.x / r, 0.0, q.y / r); hitId = h.x; hit = true; break; }
      }
    }
    if (min(tm.x, tm.y) > maxT) { break; }
    if (tm.x < tm.y) { tm.x += tdel.x; cell.x += st.x; } else { tm.y += tdel.y; cell.y += st.y; }
  }

  var col: vec3f; var dist = hitT;
  let hp = p + D * hitT;
  if (hit) {
    let bark = tnoise(vec2f(atan2(hitN.z, hitN.x) * 0.3 + hitId, hp.y * 0.08)).r;
    let lit = saturate1(dot(hitN, normalize(vec3f(C2SUN.x, 0.3, C2SUN.z)))) ;
    let fleck = smoothstep(0.5, 0.7, tnoise(hp.xy * 0.11 + hp.z * 0.07).g);
    col = vec3f(0.026, 0.024, 0.020) * (0.5 + bark) * amb + vec3f(0.09, 0.09, 0.05) * lit * (0.25 + fleck) * amb;
    col += vec3f(0.012, 0.022, 0.008) * (1.0 - smoothstep(0.0, 2.5, hp.y)) * amb;
  } else if (kind == 1) {
    let n = tnoise(hp.xz * 0.09).rg; let fl = c2Dapple(c2Proj(hp), t);
    let fine = tnoise(hp.xz * 0.7).r;
    col = mix(vec3f(0.022, 0.026, 0.012), vec3f(0.040, 0.060, 0.018), n.r) * (0.6 + 0.5 * n.g + 0.4 * fine) * amb + vec3f(0.10, 0.12, 0.04) * fl * amb * 0.8;
  } else {
    // canopy seen through the leaves
    let q = select(hp.xz, (p + D * ((topY - p.y) / max(D.y, 0.05))).xz, kind == 0);
    let n = tnoise(q * 0.035).r * 0.6 + tnoise(q * 0.16).g * 0.4;
    let gp = c2Gaps(p.xz + D.xz * ((C2CAN - p.y) / max(D.y, 0.05)));
    let open = max(smoothstep(0.56 - night * 0.2, 0.66 - night * 0.2, n), gp * 0.85);
    let leafc = mix(vec3f(0.018, 0.034, 0.010), vec3f(0.10, 0.15, 0.035), smoothstep(0.35, 0.6, n)) * amb;
    let sky = mix(vec3f(0.55, 0.65, 0.48), c2Stars(D, t) * 1.6, night);
    col = mix(leafc, sky, open * select(0.35, 1.0, kind == 2));
    if (kind == 0) { col = haze; }
  }
  // undergrowth and mid foliage curtains
  var acc = vec3f(0.0); var tr = 1.0;
  for (var k = 0; k < 5; k++) {
    let fk = f32(k);
    // shells around the clearing centre
    let R = vec2f(18.5, 9.5) + fk * vec2f(4.5, 4.0);
    let o = (p.xz - vec2f(-0.5, 0.2)) / R; let dd = D.xz / R;
    let A = dot(dd, dd); let B = dot(o, dd); let C = dot(o, o) - 1.0;
    let disc = B * B - A * C;
    if (disc <= 0.0 || A < 1e-7) { continue; }
    let ts = (-B + sqrt(disc)) / A;
    if (ts <= 0.0 || ts > dist) { continue; }
    let sp = p + D * ts;
    let ang = atan2(sp.z, sp.x) * (R.x + R.y) * 0.5;
    let nz = tnoise(vec2f(ang * 0.05 + fk * 0.31, sp.y * 0.05)).r;
    let nf = tnoise(vec2f(ang * 0.33 + fk * 0.7, sp.y * 0.33)).g;
    let nl2 = 1.0 - tnoise(vec2f(ang * 0.9 + fk * 0.3, sp.y * 0.9)).b;
    let mid = smoothstep(0.5, 0.72, tnoise(vec2f(ang * 0.08 + fk * 1.7, sp.y * 0.1 + 0.5)).g);
    let low = 1.0 - smoothstep(0.4, 2.0, sp.y + (nz - 0.5) * 3.0);
    let high = smoothstep(2.6, 5.5, sp.y + (nz - 0.5) * 5.0);
    let m = smoothstep(0.42, 0.62, max(max(low, high), mid * 0.85) * (0.35 + nf * 0.8 + nl2 * 0.5));
    let lc = mix(vec3f(0.014, 0.026, 0.010), vec3f(0.065, 0.10, 0.03), saturate1(nf * nl2 * 1.6) * (0.45 + high)) * amb;
    let fg = 1.0 - exp(-ts * 0.055);
    acc += tr * m * mix(lc, haze, fg);
    tr *= 1.0 - m;
  }
  var fg = 1.0 - exp(-dist * 0.05);
  if (kind == 2 && !hit) { fg *= 0.45; }
  col = acc + tr * mix(col, haze, fg);
  // soft shafts hanging in the far air
  let sh = tnoise(vec2f((p.x + p.z) * 0.05 + D.x * 0.3 + (p.y) * 0.02, 0.4)).r;
  col += glowC * 0.25 * smoothstep(0.5, 0.8, sh) * saturate1(dist / 20.0);
  return col * c2cfg.a.w;
}

// Imagined reflection of the classroom for the great mirror.
fn c2Mirror(p: vec3f, R: vec3f) -> vec3f {
  let r0 = iRoom(0u); let r1 = iRoom(1u); let r2 = iRoom(2u);
  let lp = iLocal(p, r0, r1); let lr = vec2f(R.x * r1.z - R.z * r1.w, R.x * r1.w + R.z * r1.z);
  let o = vec3f(lp.x, p.y - r0.y, lp.y); let d = vec3f(lr.x, R.y, lr.y) + vec3f(1e-5);
  let ext = vec3f(r1.x, r0.w, r1.y);
  let tb = (select(vec3f(-ext.x, 0.0, -ext.z), ext, d > vec3f(0.0)) - o) / d;
  let t = min(min(tb.x, tb.y), tb.z); let h = o + d * t;
  let lvl = iLevel();
  let warm = (r2.rgb * 1.6 + vec3f(0.022, 0.016, 0.011)) * (0.35 + 0.65 * lvl);
  let day = iSky() * r2.w * 1.6;
  let amb = warm + day * 0.5;
  var c: vec3f;
  if (t == tb.y) {
    if (d.y < 0.0) { let pl = 0.8 + 0.4 * hash11(floor(h.z * 5.0)); c = amb * vec3f(0.8, 0.55, 0.38) * pl; if (abs(h.z) < 0.75) { let ch = step(0.5, fract(h.x * 2.5)) * step(0.5, fract(h.z * 2.5)); c = amb * mix(vec3f(0.25, 0.45, 0.3), vec3f(0.15, 0.2, 0.3), ch); if (abs(h.z) > 0.62) { c = amb * vec3f(0.8, 0.25, 0.2); } } }
    else { let bm = step(0.88, fract(h.x / 3.88)) + step(0.9, fract(h.x / 0.97)) * 0.5; c = amb * vec3f(0.5, 0.36, 0.25) * (1.0 - min(bm, 1.0) * 0.6); }
  } else {
    let along = select(h.z * 2.0 + 3.0, h.x, t == tb.z);
    let course = floor(h.y * 2.5); let blk = hash12(vec2f(course, floor(along * 1.2 + course * 0.5)));
    c = amb * vec3f(1.0, 0.9, 0.78) * (0.85 + 0.25 * blk) * (1.0 - 0.5 * smoothstep(4.0, 9.0, h.y));
    if (h.y < 1.3) { c = amb * vec3f(0.5, 0.34, 0.24) * (0.75 + 0.35 * step(0.12, fract(along * 1.3))); }
    let w = abs(fract((along + 7.29) / 3.88 + 0.5) - 0.5) * 3.88;
    let post = step(1.75, w) * step(4.6, h.y);
    c = mix(c, amb * vec3f(0.35, 0.25, 0.18), post);
    let top = 6.6 + sqrt(max(1.0 - w * w, 0.0));
    let win = (1.0 - smoothstep(0.95, 1.02, w)) * step(1.5, h.y) * (1.0 - smoothstep(top - 0.04, top, h.y));
    let q = vec2f(along + h.y, along - h.y) * 3.0; let f = abs(fract(q) - 0.5);
    let lead = 1.0 - 0.5 * smoothstep(0.42, 0.48, max(f.x, f.y));
    let mull = smoothstep(0.04, 0.08, w) * smoothstep(0.04, 0.08, abs(fract(h.y / 2.2) - 0.5) * 2.2);
    let sky = (iSky() * 1.8 + vec3f(0.012, 0.018, 0.035)) * (0.6 + 0.6 * smoothstep(1.5, 7.0, h.y));
    c = mix(c, sky * (0.25 + 0.75 * mull) * lead, win);
  }
  // rows of desks
  if (d.y < 0.0) {
    let td = (0.8 - o.y) / d.y;
    if (td > 0.0 && td < t) { let q = o + d * td; let row = fract((q.x + 6.0) / 2.1); if (q.x > -6.0 && q.x < 6.5 && abs(q.z) > 0.9 && abs(q.z) < 3.4 && row < 0.3) { c = amb * vec3f(1.1, 0.75, 0.5); } }
  }
  // chandeliers
  for (var i = 0; i < 6; i++) {
    let cp = vec3f(-3.4 + f32(i / 2) * 5.5 + 4.0, 4.4, select(-2.2, 2.2, (i & 1) == 1));
    let tc = max(dot(cp - o, d), 0.0); let q = o + d * tc - cp;
    let rr = length(vec2f(length(q.xz) - 0.9, q.y));
    c += vec3f(1.0, 0.6, 0.25) * (exp(-rr * rr * 30.0) * 0.5 + exp(-dot(q, q) * 1.5) * 0.08) * lvl;
  }
  return c;
}
`;

const SURF = /* wgsl */`
    case 30u: { // fitted painted art. params2.y = texels per metre, .w = self light
      let tx = c2Unpack(si.uv);
      let c = c2Lin(c2Tex(tx, c2Lod(si.footprint, m.params2.y)).rgb);
      (*s).albedo = c * m.baseColor.rgb * si.color.rgb * (0.9 + 0.2 * hgt);
      (*s).emissive = (*s).albedo * m.params2.w * iComp();
    }
    case 31u: { // tiling woven art
      let uv = vec2f(si.uv.x, -si.uv.y) * m.params2.z;
      let c = c2Lin(c2Tex(vec3f(uv, m.params2.y), c2Lod(si.footprint, 1024.0 * m.params2.z)).rgb);
      let n = tnoise3(wp * 0.8).r;
      (*s).albedo = c * m.baseColor.rgb * si.color.rgb * (0.82 + 0.3 * hgt) * (0.9 + 0.2 * n);
      (*s).emissive = vec3f(0.0);
    }
    case 32u, 42u: { // carved inscription. R groove, G glow, B pigment. color2 = glow colour, params2.w = glow gain
      var tx: vec3f; var lod: f32;
      if (mode == 32u) { tx = c2Unpack(si.uv); lod = c2Lod(si.footprint, m.params2.y); }
      else { tx = vec3f(si.uv.x * m.params2.z, 1.0 - fract(si.uv.y), m.params2.y); lod = c2Lod(si.footprint, 1024.0 * m.params2.z); }
      var k = vec4f(0.0); var gx = 0.0; var gy = 0.0; var halo = 0.0;
      if (m.params2.w > 0.0) {
        k = c2Tex(tx, lod);
        let e = 2.5 / 1024.0 * exp2(lod);
        gx = c2Tex(vec3f(tx.x + e, tx.y, tx.z), lod).r - c2Tex(vec3f(tx.x - e, tx.y, tx.z), lod).r;
        gy = c2Tex(vec3f(tx.x, tx.y - e, tx.z), lod).r - c2Tex(vec3f(tx.x, tx.y + e, tx.z), lod).r;
        halo = c2Tex(tx, lod + 3.0).g;
      }
      let T = si.tangent.xyz; let B = cross(si.normal, T) * si.tangent.w;
      var a = (*s).albedo; var nb = (*s).normal;
      if (m.params2.z > 0.5) { // weathered granite
        let q = wp * m.params2.z;
        let n1 = tnoise3(q * 0.35).r; let n2 = tnoise3(q * 1.9).g; let n3 = tnoise3(q * 9.0).r; let n4 = tnoise3(q * 23.0).g;
        let fade = saturate1(1.0 - si.footprint * 60.0);
        a = m.baseColor.rgb * si.color.rgb * (0.62 + 0.55 * n1 + 0.35 * (n2 - 0.5) + (0.5 * (n3 - 0.5) + 0.5 * (n4 - 0.5)) * fade);
        a = mix(a, a * vec3f(1.12, 1.0, 0.86), smoothstep(0.45, 0.7, tnoise3(q * 0.6 + 0.3).g));
        let lich = smoothstep(0.66, 0.74, tnoise3(q * 1.1 + 0.7).r + (n3 - 0.5) * 0.2) * step(m.params2.z, 1.5);
        a = mix(a, vec3f(0.11, 0.115, 0.085), lich * 0.45);
        let gq = (tnoise3(q * 2.5 + 0.2).rga - 0.5) * 0.5 + (tnoise3(q * 8.0).rgb - 0.5) * 0.35 * fade;
        nb = normalize(si.normal + gq);
        (*s).roughness = m.pbr.x; (*s).ao = si.extra.x;
      }
      (*s).normal = normalize(nb + (T * gx + B * gy) * 1.8);
      a = mix(a, vec3f(0.16, 0.05, 0.025), k.b * 0.45);
      a *= 1.0 - 0.55 * k.r;
      (*s).albedo = a; (*s).ao *= 1.0 - 0.45 * k.r;
      let wave = 0.72 + 0.28 * sin(t * 0.9 - wp.y * 1.7 + wp.x * 0.6 + wp.z * 0.4);
      let pd = length(wp - c2cfg.d.xyz);
      let pulse = c2cfg.a.y * (0.6 + 0.4 * sin(pd * 1.5 - t * 5.0));
      (*s).emissive = m.color2.rgb * (k.g * 1.0 + halo * 0.35) * m.params2.w * (wave + pulse * 2.5) * si.color.a * iComp();
      (*s).alpha = 1.0;
    }
    case 33u: { // floating rune of light (additive)
      let tx = c2Unpack(si.uv);
      let k = c2Tex(tx, c2Lod(si.footprint, 500.0));
      var g = 1.0; if (si.instParams.y > 0.5) { g = si.instParams.z; }
      let fl = 0.8 + 0.2 * sin(t * 1.3 + wp.x * 2.0 + wp.y * 3.0 + wp.z);
      c2_out = vec4f(si.color.rgb * (k.r * 0.85 + k.g * 0.3) * em * g * fl * (1.0 + c2cfg.a.y) * si.color.a * iComp(), 0.0);
    }
    case 34u: { // cutout foliage
      let tx = c2Unpack(si.uv);
      let lod = c2Lod(si.dist * 2.0 * view.camFwd.w * view.viewport.w, 520.0);
      let k = c2Tex(tx, lod);
      (*s).alpha = k.a * (1.0 + lod * 0.22);
      let lc = c2Lin(k.rgb);
      (*s).albedo = mix(vec3f(luminance(lc)), lc, 0.78) * m.baseColor.rgb * si.color.rgb;
      var n = si.normal; if (!si.frontFacing) { n = -n; } // undo the engine flip: foliage keeps its authored normal
      (*s).normal = normalize(vec3f(n.x, abs(n.y) + 0.2, n.z));
      (*s).emissive = vec3f(0.0);
      c2_leaf = 1.0;
    }
    case 35u: { // mossy floor. vertex alpha-free: si.extra.w = bare earth
      let lp = c2Local(wp);
      let lod = c2Lod(si.footprint, 1024.0 / 3.1);
      let a = c2Lin(c2Tex(vec3f(lp.xz / 3.1, ${L.floor}.0), lod).rgb);
      let b = c2Lin(c2Tex(vec3f(rot2(1.1) * lp.xz / 4.7 + 0.3, ${L.floor}.0), lod).rgb);
      let n = tnoise(lp.xz * 0.06).rg;
      var c = mix(a, b, smoothstep(0.4, 0.6, n.r));
      c *= mix(vec3f(0.75, 0.95, 0.85), vec3f(1.1, 1.05, 0.85), n.g);
      c = mix(vec3f(luminance(c)), c, 0.8);
      let bare = smoothstep(0.3, 0.75, si.extra.w + (tnoise(lp.xz * 0.4).r - 0.5) * 0.8 + (tnoise(lp.xz * 1.7).g - 0.5) * 0.4);
      let soil = vec3f(0.085, 0.066, 0.045) * (0.55 + luminance(a) * 7.0);
      (*s).albedo = mix(c, soil, bare * 0.6) * m.baseColor.rgb * si.color.rgb;
      let e = 0.02; let bump = vec2f(luminance(c2Lin(c2Tex(vec3f((lp.xz + vec2f(e, 0.0)) / 3.1, ${L.floor}.0), lod).rgb)), luminance(c2Lin(c2Tex(vec3f((lp.xz + vec2f(0.0, e)) / 3.1, ${L.floor}.0), lod).rgb))) - luminance(a);
      (*s).normal = normalize(si.normal - vec3f(bump.x, 0.0, bump.y) * 6.0);
      (*s).emissive = vec3f(0.0);
    }
    case 36u: { // bark, rock, wood under the canopy; si.extra.w grows moss. params2.y: 1 furrowed bark, 2 smooth bark, 3 rock
      let n = tnoise3(wp * 0.45).r * 0.65 + tnoise3(wp * 1.7).g * 0.35;
      let kind = m.params2.y;
      var base = (*s).albedo; var hh = hgt;
      let fade = saturate1(1.0 - si.footprint * 40.0);
      if (kind > 0.5 && kind < 1.5) {
        let uv = si.uv; hh = c2Bark(uv);
        let e = 0.012;
        let gx = c2Bark(uv + vec2f(e, 0.0)) - hh; let gy = c2Bark(uv + vec2f(0.0, e * 3.0)) - hh;
        let T = si.tangent.xyz; let B = cross(si.normal, T) * si.tangent.w;
        (*s).normal = normalize(si.normal - (T * gx * 1.6 + B * gy * 0.8) * fade);
        let lich = smoothstep(0.62, 0.78, tnoise3(wp * 1.3 + 0.4).g) * 0.4;
        base = mix(m.baseColor.rgb * (0.6 + 0.75 * hh) * (0.8 + 0.4 * n), vec3f(0.12, 0.13, 0.10) * (0.6 + hh * 0.8), lich) * si.color.rgb;
        (*s).ao *= 0.75 + 0.25 * hh;
      } else if (kind > 1.5 && kind < 2.5) {
        let uv = si.uv;
        let a = tnoise(uv * vec2f(0.7, 0.3)).r; let b = tnoise(uv * vec2f(1.8, 0.5)).g; let c = tnoise(uv * vec2f(2.5, 2.0) + 0.2).r;
        let mark = smoothstep(0.6, 0.8, tnoise(uv * vec2f(0.4, 1.6) + 0.7).r);
        hh = a;
        base = m.baseColor.rgb * (0.55 + 0.8 * a) * (0.75 + 0.5 * b) * (0.85 + 0.3 * c) * (1.0 - mark * 0.35) * si.color.rgb;
      } else if (kind > 2.5) {
        let a = tnoise3(wp * 0.9).r; let b = tnoise3(wp * 4.0).g; let c = tnoise3(wp * 11.0).r;
        hh = a * 0.5 + b * 0.5;
        base = m.baseColor.rgb * (0.55 + 0.6 * a + 0.4 * (b - 0.5) + 0.4 * (c - 0.5)) * si.color.rgb;
        let gq = tnoise3(wp * 3.0 + 0.5).rgb - 0.5;
        (*s).normal = normalize(si.normal + gq * 0.7 * fade);
      }
      let fine = tnoise3(wp * 7.0).r;
      let mm = smoothstep(0.45, 0.68, si.extra.w * 0.72 + (n - 0.5) * 1.0 + (fine - 0.5) * 0.35 + max(si.normal.y, 0.0) * 0.25 * step(0.01, si.extra.w) + m.params2.w);
      let mc = mix(vec3f(0.028, 0.045, 0.012), vec3f(0.075, 0.10, 0.026), tnoise3(wp * 2.3).r) * (0.65 + 0.5 * hh + 0.4 * (fine - 0.5));
      (*s).albedo = mix(base, mc, mm);
      (*s).roughness = mix(m.pbr.x, 0.95, mm);
      (*s).emissive = vec3f(0.0);
    }
    case 37u: { // vista
      let lp = c2Local(wp); let D = c2DirL(-si.V);
      c2_out = vec4f(c2Vista(lp, D, t) * si.color.rgb * iComp(), 1.0);
    }
    case 38u: { // aged mirror
      let wob = (tnoise(si.uv * 0.35).rg - 0.5) * 0.012;
      let R = reflect(-si.V, normalize(si.normal + vec3f(wob.x, wob.y, wob.x)));
      let age = smoothstep(0.6, 0.85, tnoise(si.uv * 0.5 + 0.2).r) * 0.25 + smoothstep(0.7, 0.85, tnoise(si.uv * 2.1).g) * 0.1;
      let c = c2Mirror(wp, R) * vec3f(0.80, 0.86, 0.86);
      (*s).albedo = vec3f(0.01); (*s).metallic = 0.0; (*s).specular = 0.15; (*s).roughness = 0.25;
      (*s).emissive = c * (1.0 - age * si.color.r) * m.params2.w * iComp();
    }
    case 39u: { // light shaft through the canopy (additive). uv.x across, uv.y down the shaft
      let x = si.uv.x; let y = si.uv.y;
      let edge = pow(saturate1(1.0 - abs(x * 2.0 - 1.0)), 1.2);
      let along = smoothstep(0.0, 0.3, y) * (1.0 - smoothstep(0.4, 0.95, y));
      let rays = 0.35 + 1.1 * tnoise(vec2f(x * 0.5 + si.color.a * 7.0, t * 0.006)).r * smoothstep(0.2, 0.8, tnoise(vec2f(x * 1.3 + si.color.a * 3.0, 0.7 + t * 0.004)).g + 0.15);
      let graze = smoothstep(0.1, 0.6, abs(dot(si.normal, si.V)));
      let sd = linearDepth(sceneDepthAt(si.fragCoord));
      let vd = dot(wp - view.camPos.xyz, view.camFwd.xyz);
      let soft = saturate1((sd - vd) / 1.5) * smoothstep(2.0, 7.0, si.dist);
      let k = edge * along * rays * graze * soft;
      c2_out = vec4f(si.color.rgb * c2SunCol() * k * em * iComp(), 0.0);
    }
    case 40u: { // fur with optional tabby striping (params2.w)
      let lp = si.localPos;
      let n = tnoise3(lp * vec3f(9.0, 9.0, 5.0)).r; let fine = tnoise3(lp * vec3f(40.0, 40.0, 14.0)).g;
      let stripe = smoothstep(0.35, 0.75, sin(lp.z * 95.0 + lp.y * 40.0 + n * 7.0) * 0.5 + 0.5) * m.params2.w;
      (*s).albedo = m.baseColor.rgb * si.color.rgb * (0.75 + 0.35 * n + 0.25 * fine) * (1.0 - stripe * 0.62);
      (*s).emissive = vec3f(0.0);
    }
    case 41u: { // shimmering transmutation shell (additive)
      let nv = abs(dot(si.normal, si.V));
      let fr = pow(1.0 - nv, 3.0);
      let n = tnoise3(si.localPos * 1.6 + vec3f(0.0, -t * 0.6, t * 0.2)).r;
      var g = 1.0; if (si.instParams.y > 0.5) { g = si.instParams.z; }
      c2_out = vec4f(si.color.rgb * (fr * 0.9 + smoothstep(0.55, 0.85, n) * 0.3) * em * g * iComp(), 0.0);
    }
    case 43u: { // summoned stars (additive). uv.x > 1.5 marks a connecting line
      var g = 1.0; if (si.instParams.y > 0.5) { g = si.instParams.z; }
      var k: f32;
      if (si.uv.x > 1.5) { k = (1.0 - abs(si.uv.y * 2.0 - 1.0)) * 0.3; }
      else {
        let q = si.uv * 2.0 - 1.0; let d = dot(q, q);
        let tw = 0.75 + 0.25 * sin(t * 2.0 + si.localPos.x * 13.0 + si.localPos.z * 7.0);
        k = (exp(-d * 120.0) * 2.2 + exp(-d * 20.0) * 0.1 + (exp(-abs(q.x) * 70.0) + exp(-abs(q.y) * 70.0)) * exp(-d * 14.0) * 0.08) * tw;
      }
      c2_out = vec4f(si.color.rgb * k * em * g * si.color.a * iComp(), 0.0);
    }
    default: {}`;

const ALPHA = /* wgsl */`
fn customAlpha(uv: vec2f, color: vec4f, worldPos: vec3f, matId: u32, user: vec2f) -> f32 {
  let tx = c2Unpack(uv);
  let fp = length(worldPos - view.camPos.xyz) * 2.0 * view.camFwd.w * view.viewport.w;
  let lod = c2Lod(fp, 520.0);
  return c2Tex(tx, lod).a * (1.0 + lod * 0.22);
}`;

// injected into customShade before emissive is added
const DAPPLE = /* wgsl */`
  if ((c2_mode >= 34u && c2_mode <= 36u) || (c2_mode == 30u && si.mat.params2.z > 0.5)) {
    let lp = c2Local(si.worldPos); let ln = c2DirL(N);
    col *= mix(vec3f(1.0), vec3f(0.62, 0.68, 0.85), c2cfg.a.x);
    let q = c2Proj(lp);
    let dp = c2Dapple(q, world.time.x);
    var nl = saturate1(dot(ln, C2SUN));
    if (c2_leaf > 0.5) { nl = 0.35 + 0.65 * abs(dot(ln, C2SUN)); }
    let sc = c2SunCol() * iComp();
    col += diff * sc * dp * nl * mix(1.0, ao, 0.5) * 0.8;
    // green light filtering down through the leaves
    let g = c2Gaps(q);
    let sky = mix(vec3f(0.085, 0.13, 0.075), vec3f(0.014, 0.02, 0.045), c2cfg.a.x) * c2cfg.a.z * iComp();
    let up = select(0.45 + 0.55 * ln.y, 0.8, c2_leaf > 0.5);
    col += diff * sky * max(up, 0.12) * (0.55 + 0.9 * g) * ao * (0.6 + 0.4 * saturate1(lp.y / 4.0 + 0.5));
    if (c2_leaf > 0.5) { let back = pow(saturate1(dot(-V, C2SUN) * 0.5 + 0.5), 3.0); col += diff * sc * vec3f(0.75, 0.9, 0.35) * (g * 0.12 + 0.02) * (0.4 + back) * ao; }
    // melt the rim of the clearing into the imagined wood
    let ed = min(min(lp.x - (${f(GLADE.x0)}), ${f(GLADE.x1)} - lp.x), min(lp.z - (${f(GLADE.z0)}), ${f(GLADE.z1)} - lp.z));
    let rim = (1.0 - smoothstep(0.0, 1.6, ed)) * select(0.8, 0.4, c2_leaf > 0.5);
    let doorK = smoothstep(2.0, 4.0, length(lp.xz - vec2f(-7.73, ${f(GLADE.z0)})));
    col = mix(col, mix(vec3f(0.022, 0.036, 0.018), vec3f(0.004, 0.006, 0.012), c2cfg.a.x) * c2cfg.a.w * iComp(), rim * doorK);
  }
`;

const DOWN = `@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }`;

export async function installShader(W, ctx) {
  const M = W.mats; if (!M?.shader?.hooks?.surface || typeof OffscreenCanvas === 'undefined') return;
  const src = M.shader.hooks.surface, shade0 = M.shader.hooks.shade;
  const at = src.lastIndexOf('default: {}'), em = shade0.indexOf('col += s.emissive;'), head = shade0.indexOf('{') + 1;
  if (at < 0 || em < 0) return;
  let surface = src.slice(0, at) + SURF.trim() + src.slice(at + 'default: {}'.length);
  surface = surface.replace('i_mode = mode;', 'i_mode = mode; c2_mode = mode; c2_leaf = 0.0; c2_out = vec4f(-1.0);');
  // keep our own use of extra.w out of the shared damp term
  surface = surface.replace('let damp = max(si.extra.w,', 'let damp = max(select(si.extra.w, 0.0, mode >= 30u),');
  const shade = shade0.slice(0, head) + '\n  if (c2_out.x >= 0.0) { return c2_out; }\n' + shade0.slice(head, em) + DAPPLE + shade0.slice(em);

  const gpu = ctx.gpu, dev = ctx.device, n = LAYERS.length, mips = Math.log2(ART_SIZE) + 1;
  const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST;
  let tex = gpu.createTexture({ label: 'classes2.art0', size: [1, 1, 1], format: 'rgba8unorm', usage });
  const cfg = ART.cfg;
  cfg.set([0, 0, ART.dapple ?? 1.6, ART.vista ?? 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0]);
  const gc = W.cell('classroom_eleven');
  if (gc) { const S = gc.S; cfg.set([S.cx, S.y, S.cz, Math.cos(S.yaw), Math.sin(S.yaw)], 4); }
  const buf = gpu.createBuffer({ label: 'classes2.cfg', data: cfg, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });

  const [sh, down] = await Promise.all([
    ctx.renderer.createShader({ name: 'interiors_classes2', code: M.code + CODE, bindings: [...M.bindings, { type: 'textureArray', resource: tex.createView({ dimension: '2d-array' }) }, { type: 'uniform', resource: buf }], vertex: M.shader.hooks.vertex, surface, shade, alpha: ALPHA }),
    gpu.fullscreen('classes2.down', DOWN, { format: 'rgba8unorm' }),
  ]);
  if (!sh || sh.failed || !down) { console.warn('[classes2] custom shader unavailable'); tex.destroy(); return; }

  for (const [name, c] of Object.entries(CUSTOM)) {
    const d = MATS[name], cur = d && ctx.materials.get(d.full); if (!cur) continue;
    const p = cur.def.params, p2 = cur.def.params2, q = c.p || [];
    ctx.materials.update(d.full, { shader: sh, emissive: [1, 1, 1], emissiveIntensity: c.emit ?? 0, params: [p[0], p[1], c.mode, p[3]], params2: [p2[0], q[0] ?? 0, q[1] ?? 0, q[2] ?? 0], ...(c.patch || {}) });
  }

  // ---- painting happens off the main thread, and the full texture is only allocated once needed
  let full = false;
  const alloc = () => {
    if (full) return; full = true;
    const old = tex;
    tex = gpu.createTexture({ label: 'classes2.art', size: [ART_SIZE, ART_SIZE, n], format: 'rgba8unorm', mipLevelCount: mips, usage });
    sh.setBinding(6, tex.createView({ dimension: '2d-array' }));
    setTimeout(() => old.destroy(), 2000);
  };
  const done = new Set(), busy = new Set();
  const GROUPS = ['mcg', 'rune', 'wood'], left = GROUPS.map((g) => LAYERS.filter((l) => l[1] === g).length);
  const finish = (name) => { done.add(name); const gi = GROUPS.indexOf(LAYERS[L[name]][1]); if (--left[gi] === 0) ART.set(9 + gi, 1); };
  const view = (l, m) => tex.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const put = (name, data) => {
    busy.delete(name);
    if (done.has(name)) return; finish(name); alloc();
    const l = L[name];
    dev.queue.writeTexture({ texture: tex, origin: [0, 0, l] }, data, { bytesPerRow: ART_SIZE * 4 }, [ART_SIZE, ART_SIZE, 1]);
    const enc = dev.createCommandEncoder();
    for (let m = 1; m < mips; m++) { const rp = enc.beginRenderPass({ colorAttachments: [{ view: view(l, m), loadOp: 'clear', storeOp: 'store' }] }); rp.setPipeline(down); rp.setBindGroup(0, gpu.bindGroup(down, [view(l, m - 1), gpu.samplers.linear])); rp.draw(3); rp.end(); }
    dev.queue.submit([enc.finish()]);
  };
  let bake = null, queue = [], live = 0, broken = typeof Worker === 'undefined';
  const waiters = [];
  const sync = async (names) => { bake ||= (await import('./art.js')).bakeLayer; for (const k of names) if (!done.has(k)) { put(k, bake(k)); if (!ctx.isCapture) await new Promise((r) => setTimeout(r, 30)); } };
  const pump = (count) => {
    if (broken) { sync(queue.splice(0)).then(() => waiters.splice(0).forEach((r) => r())); return; }
    while (live < count && queue.length) {
      let w; try { w = new Worker(new URL('./artworker.js', import.meta.url), { type: 'module' }); } catch (e) { broken = true; pump(0); return; }
      live++;
      let cur = null;
      const end = () => { w.terminate(); live--; if (!live) waiters.splice(0).forEach((r) => r()); };
      const next = () => { let k; while ((k = queue.shift()) && (done.has(k) || busy.has(k))); if (k) { cur = k; busy.add(k); w.postMessage(k); } else end(); };
      w.onmessage = (e) => { busy.delete(e.data.name); if (e.data.buf) put(e.data.name, new Uint8Array(e.data.buf)); else if (!done.has(e.data.name)) { console.warn('[classes2] art', e.data.name, e.data.err); finish(e.data.name); } next(); };
      w.onerror = (e) => { e.preventDefault?.(); broken = true; if (cur) { busy.delete(cur); queue.unshift(cur); } end(); pump(0); };
      next();
    }
  };
  const want = (group, front) => {
    const miss = LAYERS.filter(([k, g]) => (!group || g === group) && !done.has(k) && !busy.has(k)).map((l) => l[0]);
    if (!miss.length) return;
    queue = front ? [...miss, ...queue.filter((k) => !miss.includes(k))] : [...new Set([...queue, ...miss])];
    pump(ctx.isCapture ? Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)) : 2);
  };

  ART.live = true;
  ART.set = (i, v) => { if (Math.abs(cfg[i] - v) > 1e-4) { cfg[i] = v; gpu.write(buf, cfg); } };
  ART.need = (group) => want(group, true);
  ART.ready = () => done.size;
  W.api.classes2 = ART;
  const mine = [['transfiguration_classroom', 'mcg'], ['mcgonagall_study', 'mcg'], ['runes_classroom', 'rune'], ['classroom_eleven', 'wood']].map(([id, g]) => [W.cell(id), g]).filter((q) => q[0]);
  if (ctx.isCapture) {
    if (/classes2/.test(ctx.params?.get?.('intpacks') || '') || !W.R?.hooks?.show) { want(null); if (live || queue.length) await Promise.race([new Promise((r) => waiters.push(r)), new Promise((r) => setTimeout(r, 60000))]); }
    else {
      // general captures: paint only when one of these rooms is actually shown
      bake = (await import('./art.js')).bakeLayer;
      ART.need = () => {};
      const of = new Map(mine);
      W.R.hooks.show.push((c) => { const g = of.get(c); if (!g) return; of.delete(c); for (const [k, q] of LAYERS) if (q === g && !done.has(k)) { try { put(k, bake(k)); } catch (e) { console.warn('[classes2] art', k, e); if (!done.has(k)) finish(k); } } });
    }
  } else {
    // start painting when the camera comes near one of our rooms
    let tick = 0;
    W.frameFns.push(() => { if (tick++ % 30 || !mine.length) return; const p = ctx.camera.position; for (let i = mine.length - 1; i >= 0; i--) if (W.R.distTo(mine[i][0], p) < 90) { want(mine[i][1]); mine.splice(i, 1); } });
  }
}
