// Uber character shader: vertex pulling, morphs, 4-bone skinning, layered materials.
import { NBONES, K, S, NSLOTS, B, BIND } from './rig.js';
import { APP_SIZE, APP_PAL, POSE_HDR, POSE_SIZE, FIXED } from './layout.js';
import { L_FACE, TEX } from './textures.js';
import { FACE, EYE_X, EYE_Y, HC, MOUTH_Y, NOSE_Y } from './head.js';
import { srgb } from './util.js';

const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : x.toFixed(5));
const v3s = (c) => `vec3f(${c.map((x) => x.toFixed(4)).join(',')})`;

export function shaderCode(L) {
  const kinds = Object.entries(K).map(([k, v]) => `const NK_${k.toUpperCase()}: u32 = ${v}u;`).join('\n');
  return /* wgsl */`
@group(3) @binding(0) var<storage, read> npcD: array<vec4u>;
@group(3) @binding(1) var npcTex: texture_2d_array<f32>;
${kinds}
const N_APP: u32 = ${L.app}u;
const N_POSE: u32 = ${L.pose}u;
const N_DRAW: u32 = ${L.draw}u;
const N_IDX: u32 = ${L.idx}u;
const N_VTX: u32 = ${L.vtx}u;

fn nF(i: u32) -> vec4f { return bitcast<vec4f>(npcD[i]); }
fn nU(base: u32, i: u32) -> u32 { return npcD[base + (i >> 2u)][i & 3u]; }
fn nCol(c: u32) -> vec3f { let v = unpack4x8unorm(c).rgb; return v * v; }

const N_FIX: u32 = ${L.fix}u;
const N_COMBO: u32 = ${L.combo}u;
const N_NATIVE: bool = ${L.native ? 'true' : 'false'};

struct NPal { a: vec3f, b: vec3f, pat: u32, prm: f32 };
fn nPal(app: u32, slot: u32) -> NPal {
  var p: NPal;
  if (slot >= ${NSLOTS}u) {
    let fx = nF(N_FIX + min(slot - ${NSLOTS}u, ${FIXED.length - 1}u)); p.a = fx.rgb; p.b = p.a * 0.6; p.pat = 0u; p.prm = 0.5; return p;
  }
  let q = npcD[app + ${APP_PAL}u + (slot >> 1u)];
  let e = select(q.xy, q.zw, (slot & 1u) == 1u);
  p.a = nCol(e.x); p.b = nCol(e.y); p.pat = e.x >> 24u; p.prm = f32(e.y >> 24u) / 255.0;
  return p;
}
fn nTex(uv: vec2f, l: i32, lod: f32) -> vec4f { return textureSampleLevel(npcTex, linearRepeat, uv, l, lod); }
fn nJoint(bb: u32, b: u32, p: vec3f) -> vec3f {
  let i = bb + b * 3u; let q = vec4f(p, 1.0);
  return vec3f(dot(nF(i), q), dot(nF(i + 1u), q), dot(nF(i + 2u), q));
}
/** Push a cloth point out of the capsule a..b (radius ra..rb), mostly along the cloth's outward direction. */
fn nLegPush(p: vec3f, a: vec3f, b: vec3f, ra: f32, rb: f32, outD: vec3f) -> vec3f {
  let ab = b - a; let t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-5), 0.0, 1.0);
  let d = p - (a + ab * t); let r = mix(ra, rb, t);
  let l = length(d);
  if (l > r * 1.6) { return vec3f(0.0); }
  // only cloth on the outside of this leg responds
  let along = dot(d, outD);
  let side = d - outD * along; let sl = length(side);
  let reach = sqrt(max(r * r - sl * sl, 0.0));
  let need = reach - along;
  if (need <= 0.0 || along < -r * 1.3) { return vec3f(0.0); }
  return outD * min(need, 0.16) * smoothstep(-r * 1.3, -r * 0.6, along);
}
`;
}

export const VERTEX = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;
  let pose = N_POSE + u32(ip.x) * ${POSE_SIZE}u;
  let app = N_APP + u32(ip.y) * ${APP_SIZE}u;
  let dl = u32(ip.z);
  let bshift = u32(ip.w) & 7u;
  let vi = (*v).vertexIndex;
  let tri = vi / 3u;
  let blk = nU(N_DRAW + dl, tri >> bshift);
  let inb = tri & ((1u << bshift) - 1u);
  if (inb >= (blk >> 24u)) {
    (*v).worldPos = (*v).origin; (*v).worldNormal = vec3f(0, 1, 0);
    return;
  }
  let gi = nU(N_IDX, ((blk & 0xffffffu) + inb) * 3u + (vi - tri * 3u));
  let vb = N_VTX + gi * 4u;
  let d0 = npcD[vb]; let d1 = npcD[vb + 1u]; let d2 = npcD[vb + 2u]; let d3 = npcD[vb + 3u];
  var p = bitcast<vec3f>(d0.xyz);
  let bp = p;
  let nrm = unpack4x8snorm(d0.w).xyz;
  let tng = unpack4x8snorm(d2.x).xyz;
  let mat = d2.y;
  let flags = mat >> 24u;
  let at = unpack4x8unorm(d2.z);   // ao cav a b
  let mw = unpack4x8unorm(d2.w);
  let ex = unpack4x8unorm(d3.x);   // sway shade
  let inf = unpack4x8snorm(d3.y);

  let A0 = nF(app); let A1 = nF(app + 1u); let A2 = npcD[app + 2u]; let A3 = nF(app + 3u);
  // ---- morphs
  if ((flags & 1u) != 0u) {
    let h = p - vec3f(${f(HC[0])}, ${f(HC[1])}, ${f(HC[2])});
    let sx = sign(h.x);
    p.x += sx * mw.x * A1.x * 0.009;
    p.y -= mw.y * A1.y * 0.010;
    p.z += mw.y * A1.y * 0.003;
    p.z += mw.z * A1.z * 0.008;
    p.x += h.x * mw.z * A1.z * 0.25;
    p.y -= mw.z * A1.z * 0.003;
    p += vec3f(sx * 0.006, 0.0, 0.004) * mw.w * A1.w;
    p.x += h.x * A0.x * 0.06 * (1.0 - smoothstep(0.0, 0.08, h.y));
  } else {
    p += inf.xyz * (0.12 * A0.x);
    if (mw.x > 0.0) {
      let r = normalize(vec3f(bp.x, 0.0, bp.z + 0.02) + vec3f(1e-5, 0.0, 0.0));
      p += vec3f(r.x * 0.07, -0.01, r.z * 0.11) * mw.x * A0.y;
    }
    if ((flags & 2u) != 0u && bp.y < 0.95) {
      let t = 0.95 - bp.y;
      p.y = 0.95 - t * A0.w;
      let fl = 1.0 + bitcast<f32>(A2.w) * smoothstep(0.0, 0.8, t);
      p.x *= fl; p.z *= fl;
    }
  }
  if ((flags & 4u) != 0u && A3.z > 0.0) {
    // squash hair under headwear
    let h = p - vec3f(${f(HC[0])}, ${f(HC[1])}, ${f(HC[2])});
    let lim = A3.z - 0.03 + h.z * 0.25;
    let k = smoothstep(lim - 0.03, lim + 0.01, h.y);
    let e = vec3f(h.x / 0.080, h.y / 0.128, (h.z + 0.006) / 0.108);
    let l = length(e);
    if (l > 1.0) { let tgt = vec3f(h.x, h.y, h.z + 0.006) / l - vec3f(0.0, 0.0, 0.006); p = mix(p, tgt + vec3f(${f(HC[0])}, ${f(HC[1])}, ${f(HC[2])}), k); }
  }

  // ---- skinning
  let ids = d1.x; let ws = unpack4x8unorm(d1.y);
  let bb = pose + ${POSE_HDR}u;
  var bi = bb + (ids & 255u) * 3u;
  var r0 = nF(bi) * ws.x; var r1 = nF(bi + 1u) * ws.x; var r2 = nF(bi + 2u) * ws.x;
  if (ws.y > 0.0) { bi = bb + ((ids >> 8u) & 255u) * 3u; r0 += nF(bi) * ws.y; r1 += nF(bi + 1u) * ws.y; r2 += nF(bi + 2u) * ws.y; }
  if (ws.z > 0.0) { bi = bb + ((ids >> 16u) & 255u) * 3u; r0 += nF(bi) * ws.z; r1 += nF(bi + 1u) * ws.z; r2 += nF(bi + 2u) * ws.z; }
  if (ws.w > 0.0) { bi = bb + (ids >> 24u) * 3u; r0 += nF(bi) * ws.w; r1 += nF(bi + 1u) * ws.w; r2 += nF(bi + 2u) * ws.w; }
  let p4 = vec4f(p, 1.0);
  var sp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4));
  var sn = vec3f(dot(r0.xyz, nrm), dot(r1.xyz, nrm), dot(r2.xyz, nrm));
  let st = vec3f(dot(r0.xyz, tng), dot(r1.xyz, tng), dot(r2.xyz, tng));

  // ---- cloth ripple
  if (ex.x > 0.01) {
    let H0 = nF(pose); let H1 = nF(pose + 1u); let H2 = nF(pose + 2u);
    let w = ex.x * ex.x;
    let ph = H1.x + bp.y * 9.0 + bp.x * 7.0 + bp.z * 5.0;
    let rip = sin(ph) * 0.6 + sin(ph * 1.73 + bp.x * 13.0) * 0.4;
    let rd = normalize(vec3f(bp.x, 0.0, bp.z) + vec3f(1e-4, 0.0, 0.0));
    if (H2.z > 0.0) {
      // in flight a travelling wave runs down the cloak
      let q = H1.x * 0.8 + bp.y * 7.0 + bp.x * 4.0;
      let wv = sin(q) * 0.7 + sin(q * 1.9 + bp.x * 9.0) * 0.3;
      sp += vec3f(sin(q * 0.7) * 0.4, wv, 0.0) * H0.w * 2.2 * ex.x * H2.z;
      sn += vec3f(0.0, cos(q) * 0.5 * ex.x * H2.z, 0.0);
    } else {
      sp += (H0.xyz * 0.5 + rd * rip * H0.w + vec3f(0.0, rip * H0.w * 0.5, 0.0)) * w;
    }
    // walking legs press into the cloth
    if (H2.w > 0.01 && bp.y < 0.85) {
      let k = H2.w * smoothstep(0.85, 0.65, bp.y);
      let outD = normalize(vec3f(rd.x * 0.6, 0.0, rd.z + 1e-3));
      var push = vec3f(0.0);
      for (var i = 0u; i < 2u; i++) {
        let sx = select(1.0, -1.0, i == 1u);
        let hp = nJoint(bb, 17u + i * 4u, vec3f(sx * 0.0920, 0.9150, 0.0));
        let kn = nJoint(bb, 18u + i * 4u, vec3f(sx * 0.0920, 0.4950, 0.0));
        let an = nJoint(bb, 19u + i * 4u, vec3f(sx * 0.0920, 0.0800, 0.0));
        let p1 = nLegPush(sp, hp, kn, 0.095, 0.085, outD);
        let p2 = nLegPush(sp, kn, an + vec3f(0.0, 0.0, 0.02 * max(outD.z, 0.0)), 0.085, 0.09, outD);
        let pp = select(p1, p2, dot(p2, p2) > dot(p1, p1));
        if (dot(pp, pp) > dot(push, push)) { push = pp; }
      }
      sp += push * k;
    }
  }

  let M = (*v).model;
  let R = mat3x3f(M[0].xyz, M[1].xyz, M[2].xyz);
  (*v).worldPos = (M * vec4f(sp, 1.0)).xyz;
  var wn = R * sn;
  let nl = dot(wn, wn);
  (*v).worldNormal = select(vec3f(0, 1, 0), wn * inverseSqrt(max(nl, 1e-20)), nl > 1e-16);
  (*v).worldTangent = R * st;
  (*v).localPos = bp;
  (*v).uv = bitcast<vec2f>(d1.zw);
  // a small integer survives perspective interpolation; decoded through a table
  (*v).user = vec2f(f32(d3.x >> 16u), bitcast<f32>(d3.z));
  (*v).extra = vec4f(at.x, bitcast<f32>(d3.w), 0.0, 0.0);
  (*v).color = vec4f(at.y, at.z, at.w, ex.y * 2.0);
}
`;


export const SURFACE = /* wgsl */`
var<private> nKind: u32;
var<private> nTan: vec3f;
var<private> nSpecK: f32;
var<private> nShift: f32;
var<private> nSheenC: vec3f;
var<private> nHero: vec4f;
fn nG(x: f32, c: f32, w: f32) -> f32 { let d = (x - c) / w; return exp(-d * d); }

fn nAA(x: f32, w: f32) -> f32 { return clamp(x / max(w, 1e-5) + 0.5, 0.0, 1.0); }
fn nBand(x: f32, period: f32, duty: f32, fw: f32) -> f32 {
  // filtered square wave
  let q = x / period; let w = clamp(fw / period, 0.002, 0.5);
  let t = fract(q);

  let inside = select(-min(t - duty, 1.0 - t), min(t, duty - t), t < duty);
  return mix(clamp(inside / w + 0.5, 0.0, 1.0), duty, smoothstep(0.25, 0.5, fw / period));
}
fn nBump(si: SurfaceInput, n: vec3f, t: vec4f, k: f32) -> vec3f {
  let g = (t.xy * 2.0 - 1.0) * k;
  let T = si.tangent.xyz; let Bt = cross(n, T);
  return normalize(n + T * g.x + Bt * g.y);
}

fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let code = nU(N_COMBO, u32(max(si.user.x, 0.0) + 0.5));
  var slot = code & 63u; var kind = (code >> 6u) & 31u; let back = (code >> 11u) & 63u;
  let vpat = (code >> 17u) & 63u; let noback = (code >> 23u) & 1u;
  let app = N_APP + u32(si.instParams.y) * ${APP_SIZE}u;
  let pose = N_POSE + u32(si.instParams.x) * ${POSE_SIZE}u;
  let A2 = npcD[app + 2u]; let A3 = nF(app + 3u); let A4 = nF(app + 4u);
  let H1 = nF(pose + 1u); let H2 = nF(pose + 2u);
  let seed = bitcast<f32>(A2.z);
  let isBack = !si.frontFacing && noback == 0u;
  if (isBack) { slot = back; if (kind == NK_CLOTH || kind == NK_BROCADE || kind == NK_PLAID || kind == NK_QUILT) { kind = NK_SATIN; } }
  if (slot == ${S.hands}u && (A2.y & 4u) != 0u) { kind = NK_LEATHER; }
  let pal = nPal(app, slot);
  var col = pal.a;
  let cav = si.color.x; let pa = si.color.y; let pb = si.color.z; let shade = si.color.w;
  let edge = si.user.y; let hem = si.extra.y;
  let bp = si.localPos;
  let uv = si.uv;
  let fw = si.footprint;
  var ao = si.extra.x;
  var n = si.normal;
  var rough = 0.85; var spec = 0.3; var metal = 0.0; var sheen = 0.0; var trans = 0.0;
  var emis = vec3f(0.0);
  let interior = H2.y;
  nKind = kind; nTan = si.tangent.xyz; nSpecK = 0.0; nShift = 0.0; nSheenC = vec3f(0.0); nHero = nF(pose + 3u);
  let near = 1.0 - smoothstep(0.004, 0.012, fw);
  let lodW = log2(max(fw * ${TEX}.0, 1e-4)); // lod for 1 uv = 1 m ... adjusted per use
  let ofs = vec2f(seed * 7.13, seed * 3.71);

  switch (kind) {
    case NK_SKIN, NK_FACE: {
      rough = 0.55; spec = 0.3;
      var c = col;
      // warmth
      c *= mix(vec3f(1.0), vec3f(1.02, 0.91, 0.89), pb * 0.45);
      var sss = 1.0;
      if (kind == NK_FACE) {
        let fl = 8 + i32(A2.x) * 2;
        let fuv = clamp(uv, vec2f(0.002), vec2f(0.998));
        let lod = max(log2(max(fw * 3200.0, 1e-4)) - 0.1, 0.0);
        let inb = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x) * smoothstep(0.0, 0.06, uv.y) * smoothstep(1.0, 0.94, uv.y);
        let w = pa * inb;
        let ta = textureSampleLevel(npcTex, linearClamp, fuv, fl, lod);
        var m = ta.rgb * 2.0;
        // deeper skin: soften multiplicative contrast a little, keep lips natural
        let lum = luminance(col);
        let deep = 1.0 - smoothstep(0.08, 0.35, lum);
        m = mix(m, mix(vec3f(luminance(m)), m, 0.6) * 1.0 + (1.0 - luminance(m)) * 0.25, deep * 0.7);
        c = col * mix(vec3f(1.0), m, w);
        let brow = nPal(app, 19u).a;
        c = mix(c, mix(brow, col * 0.35, 0.1), ta.a * w * 0.85);
        let fp = vec2f(mix(-0.08000, 0.08000, uv.x), mix(0.09000, -0.13000, uv.y));
        let eq = vec2f(abs(fp.x) - 0.03150, fp.y - 0.0);
        if (near > 0.0) {
          // subtle form shading and a soft sheen on the forehead, nose and cheekbones
          let hp = bp - vec3f(0.0, 1.60300, 0.01200);
          let ax = abs(hp.x);
          let tzone = nG(ax, 0.0, 0.012) * nG(hp.y, -0.02, 0.03) + nG(ax, 0.0, 0.035) * nG(hp.y, 0.04, 0.015) + nG(ax, 0.042, 0.014) * nG(hp.y, -0.022, 0.012) * 0.7;
          let lips = nG(ax, 0.0, 0.016) * nG(hp.y, -0.06650, 0.007);
          rough = mix(0.6, 0.44, saturate1(tzone) * w * near) - 0.1 * lips * w * near;
          spec = 0.3 + 0.12 * saturate1(tzone + lips) * w * near;
          let under = smoothstep(-0.07, -0.115, hp.y) * smoothstep(0.085, 0.04, hp.z);
          c *= mix(vec3f(1.0), vec3f(0.92, 0.84, 0.82), under * near);
          let g = nTex(hp.xy * 9.0 + hp.z * 5.0, 4, lodW + 3.2).a;
          c *= 1.0 + (g - 0.5) * 0.06 * near;
        }
        if (abs(eq.x) < 0.03 && abs(eq.y) < 0.02) {
          let tb = textureSampleLevel(npcTex, linearClamp, fuv, fl + 1, lod);
          var ec = tb.rgb * tb.rgb; var ea = tb.a;
          let closed = H1.y;
          if (closed > 0.01) {
            let u = eq.x / 0.015;
            let lidY = -0.0025 * max(1.0 - u * u, 0.0) - 0.0005;
            let cover = smoothstep(-0.0012, 0.0012, eq.y - mix(0.008, -0.008, closed));
            let lashL = exp(-((eq.y - lidY) / 0.0013) * ((eq.y - lidY) / 0.0013)) * (1.0 - smoothstep(0.8, 1.1, abs(u))) * smoothstep(0.4, 1.0, closed);
            ec *= 1.0 - cover; ea *= 1.0 - cover;
            c *= 1.0 - 0.10 * cover * exp(-dot(eq / vec2f(0.016, 0.007), eq / vec2f(0.016, 0.007)));
            ec = ec + vec3f(0.04, 0.026, 0.022) * lashL * 0.7; ea = max(ea, lashL * 0.7);
          }
          // deeper complexions get brown irises; whites stay in proportion to the skin
          let deepE = 1.0 - smoothstep(0.14, 0.34, lum);
          let el = luminance(ec);
          let white = smoothstep(0.15, 0.24, el / max(ea, 0.05));
          let wk = clamp(lum * 1.5 + 0.18, 0.32, 1.0);
          ec = mix(ec, vec3f(1.0, 0.58, 0.34) * min(el, 0.06 * ea) * 0.9, deepE * (1.0 - white)) * mix(mix(1.0, 0.85, deepE), wk, white);
          c = c * (1.0 - ea * w) + ec * w;
          rough = mix(rough, 0.3, ea * w);
          spec = mix(spec, 0.35, ea * w);
          sss = 1.0 - ea * w;
        }
        // mouth opening while talking / cheering
        if (H1.w > 0.01) {
          let mq = vec2f(fp.x / 0.016, (fp.y - -0.06650 + 0.002 * H1.w) / (0.0015 + 0.006 * H1.w));
          let mo = (1.0 - smoothstep(0.5, 1.15, length(mq))) * smoothstep(0.0, 0.3, H1.w);
          c = mix(c, vec3f(0.07, 0.022, 0.02), mo * 0.8 * w);
        }
      } else if (near > 0.0) {
        let g = nTex(uv * 3.0 + bp.xy, 4, lodW + 1.6).a;
        c *= 0.97 + 0.06 * g;
      }
      col = c;
      nSpecK = 1.0;
      trans = 0.0;
      if (N_NATIVE) { trans = (0.6 + 0.15 * pb) * sss; nSpecK = 0.0; }
    }
    case NK_HAIR: {
      var huv = vec2f(uv.x * 3.2, uv.y * 1.3) + ofs;
      if (pb > 0.5) { huv = vec2f(uv.x * 7.0 + sin(uv.y * 300.0) * 0.04, uv.y * 5.0) + ofs; }
      let lod = max(lodW + 1.4, 0.0);
      let t = nTex(huv, 3, lod);
      let t2 = nTex(huv * vec2f(2.3, 1.7) + 0.31, 3, lod + 1.0);
      let strand = mix(0.5, t.r * 0.65 + t2.r * 0.35, 0.4 + 0.6 * near);
      var c = col * (0.58 + 0.84 * strand) * (0.74 + 0.52 * t.b);
      // lighter strands lean warmer
      c *= mix(vec3f(0.96, 0.97, 1.0), vec3f(1.06, 1.0, 0.93), strand);
      c *= mix(0.6, 1.14, cav);
      if (pa > 0.01) {
        let sk = nPal(app, 0u).a;
        let hl = smoothstep(0.35, 1.0, pa + (t2.r - 0.5) * 0.35 * smoothstep(0.0, 0.3, pa));
        c = mix(c, sk * 0.68, hl * 0.65);
      }
      // grey streaks
      if (A4.z > 0.0) { c = mix(c, vec3f(0.42, 0.41, 0.40) * (0.6 + 0.8 * strand), smoothstep(1.0 - A4.z, 1.2 - A4.z, t.b * 0.7 + t.g * 0.5) * 0.8); }
      col = c * shade;
      rough = 0.62; spec = 0.12;
      nShift = (t.g - 0.5) + (t.b - 0.5) * 0.6; nSpecK = (0.35 + strand * 1.3) * (1.0 - pb * 0.55) * (1.0 - pa) * mix(0.5, 1.2, cav);
      let T = si.tangent.xyz; let Bt = cross(n, T);
      n = normalize(n + Bt * ((t.b - 0.5) * 0.7 + (t.r - 0.5) * 0.35) * (0.3 + 0.7 * near) * (1.0 - pa));
      if (N_NATIVE) { sheen = 0.25; }
    }
    case NK_METAL: {
      let t = nTex(uv * 4.0, 4, lodW + 2.0);
      col *= 0.8 + 0.4 * t.a; metal = 1.0; rough = 0.32 + 0.2 * t.b; spec = 0.5;
      if (slot < ${NSLOTS}u) { rough = 0.25 + pal.prm * 0.4; }
    }
    case NK_LEATHER: {
      let t = nTex(uv * 5.0 + ofs, 4, lodW + 2.3);
      let t2 = nTex(uv * 1.5 + ofs, 0, lodW + 0.6);
      col *= (0.82 + 0.36 * t.a) * mix(0.8, 1.15, cav);
      col = mix(col, col * 0.45 + vec3f(0.004), pa);
      rough = mix(0.42 + 0.25 * t.b, 0.8, pa); spec = 0.45;
      n = nBump(si, n, t2, 0.5 * near);
      n = normalize(n + (vec3f(t.xy, 0.5) - 0.5) * 0.25 * near);
    }
    case NK_WOOD: {
      let t = nTex(vec2f(uv.x * 6.0, uv.y * 0.5), 3, lodW + 2.0);
      col *= 0.65 + 0.7 * t.b * (0.7 + 0.6 * t.r);
      rough = 0.38; spec = 0.5;
    }
    case NK_STRAW, NK_FEATHER: {
      let t = nTex(vec2f(uv.x * 4.0, uv.y * 0.8), 3, lodW + 2.0);
      col *= (0.55 + 0.9 * t.r) * (0.7 + 0.6 * t.b) * mix(0.6, 1.1, cav);
      rough = 0.7; spec = 0.3;
      if (kind == NK_FEATHER) { trans = 0.3; col = pal.a * (0.85 + 0.3 * t.r); }
    }
    case NK_PAPER, NK_PAGE: {
      let t = textureSampleLevel(npcTex, linearClamp, clamp(uv, vec2f(0.0), vec2f(1.0)), 6, max(lodW + 2.5, 0.0));
      col *= 0.88 + 0.2 * t.g;
      if (kind == NK_PAGE) { col = mix(col, vec3f(0.05, 0.04, 0.035), t.r * 0.75); }
      rough = 0.8; spec = 0.3; trans = 0.15;
    }
    case NK_GLOW: {
      let fl = 0.9 + 0.1 * sin(world.time.x * 11.0 + seed * 40.0) * sin(world.time.x * 7.3);
      let core = 0.55 + 0.45 * pow(saturate1(dot(n, si.V)), 1.5);
      emis = col * (2.2 + 2.5 * world.skyHorizon.w + interior * 1.5) * fl * core * H1.z;
      col *= 0.3; rough = 0.3;
    }
    case NK_GLASS: { rough = 0.08; spec = 1.0; metal = 0.6; }
    default: {
      // ---------------- cloth family
      var pat = pal.pat;
      var c2 = pal.b;
      let isTrimZone = vpat == 1u || vpat == 2u;
      // large-scale drape & wrinkles
      let wuv = uv * 1.3 + ofs;
      let wr = nTex(wuv, 0, lodW + 0.4);
      var macroV = wr.a;
      var bumpK = 0.55;
      var hgt = wr.b;

      // palette patterns
      if (!isBack || true) {
        switch (pat) {
          case 1u: { col = mix(col, c2, smoothstep(0.3, 0.7, macroV) * 0.6); }                     // mottled
          case 2u: { col = mix(col, c2, nBand(bp.y, 0.09, 0.4, fw)); }                              // hoops
          case 3u: { col = mix(col, c2, nBand(uv.x, 0.018, 0.18, fw) * 0.7); }                      // pinstripe
          case 4u: {                                                                                 // tartan
            let a = nBand(uv.x, 0.11, 0.35, fw); let b = nBand(uv.y, 0.11, 0.35, fw);
            let a2 = nBand(uv.x + 0.03, 0.11, 0.06, fw); let b2 = nBand(uv.y + 0.03, 0.11, 0.06, fw);
            col = mix(col, c2, (a + b) * 0.36);
            col = mix(col, c2 * 1.8 + vec3f(0.03, 0.025, 0.01), max(a2, b2) * 0.35);
          }
          case 5u: {                                                                                 // brocade
            let o = nTex(uv * 2.2, 5, lodW + 1.2);
            col = mix(col, c2, o.b * 0.75); rough = mix(0.7, 0.45, o.b); metal = o.b * 0.25 * pal.prm;
            n = nBump(si, n, o, 0.6 * near);
          }
          case 6u: {                                                                                 // patched, worn
            let q = uv * vec2f(5.0, 4.0) + ofs; let ci = floor(q); let cf = fract(q);
            let h = hash12(ci + 3.1);
            let pm = step(0.72, h) * step(0.15, cf.x) * step(cf.x, 0.8) * step(0.2, cf.y) * step(cf.y, 0.75);
            col = mix(col, mix(c2, col * 1.5, fract(h * 7.0)), pm * 0.8);
            col *= 0.8 + 0.4 * macroV;
          }
          case 7u: {                                                                                 // quilted
            let q = vec2f(uv.x + uv.y, uv.x - uv.y) / 0.07; let cf = abs(fract(q) - 0.5);
            let e = smoothstep(0.5, 0.38, max(cf.x, cf.y));
            let k = detailFade(si, 0.03);
            col *= mix(0.9, 0.7 + 0.35 * e, k); ao *= mix(1.0, 0.8 + 0.2 * e, k);
          }
          case 8u: { col = mix(col, c2, smoothstep(0.9, 0.2, bp.y) * 0.6); }                       // dip-dyed hem
          case 9u: {                                                                                 // vertical panels
            let an = atan2(bp.x, bp.z);
            col = mix(col, c2, nBand(an * 1.2732 + 0.25, 1.0, 0.5, fw * 6.0));
          }
          case 10u: {                                                                                // star spangled
            let q = uv * 9.0; let ci = floor(q); let h = hash22(ci);
            let cf = fract(q) - 0.5 - (h - 0.5) * 0.5; let r = length(cf); let an = atan2(cf.y, cf.x);
            let st = step(0.45, h.x) * (1.0 - smoothstep(0.0, 0.04 + fw * 9.0, r - (0.10 + 0.07 * cos(an * 5.0))));
            col = mix(col, c2, st * detailFade(si, 0.02)); metal = st * 0.5; rough = mix(0.8, 0.4, st);
          }
          case 11u: { col = mix(col, c2, nBand(uv.x, 0.05, 0.5, fw) * 0.8); }                       // wide vertical stripe
          case 12u: {                                                                                // embroidered hem band
            let o = nTex(uv * 3.0, 5, lodW + 1.6).b;
            let band = (1.0 - smoothstep(0.16, 0.17, hem)) * step(0.0, hem);
            col = mix(col, c2, max(o * band, (1.0 - smoothstep(0.004, 0.008 + fw, abs(hem - 0.175)))) * 0.9);
          }
          default: {}
        }
      }

      // geometry-driven decoration
      var trimM = 0.0;
      switch (vpat) {
        case 1u, 2u: {
          if (!isBack) {
            let tw = A3.x; let hw = select(A3.y, A3.y * 0.8 + step(0.001, A3.x) * 0.012, vpat == 2u);
            if (vpat == 1u && tw > 0.0) { trimM = nAA(tw - edge, fw); }
            if (hw > 0.0) { trimM = max(trimM, nAA(hw - hem, fw)); }
            // piping line just inside the trim
            if ((A2.y & 1u) != 0u && vpat == 1u) { trimM = max(trimM, nAA(0.004 - abs(edge - tw - 0.012), fw) * 0.9); }
          }
        }
        case 3u: { // scarf: bars along v
          let per = 0.13 * A4.x;
          let q = uv.y + 0.02;
          var m = nBand(q, per, 0.36, fw);
          if ((A2.y & 2u) != 0u) { m = max(nBand(q, per, 0.15, fw), nBand(q + per * 0.25, per, 0.15, fw)); }
          col = mix(col, c2, m);
        }
        case 4u: { // tie
          let q = uv.y * 1.0 + uv.x * 0.8;
          col = mix(col, c2, max(nBand(q, 0.05, 0.2, fw), nBand(q + 0.018, 0.05, 0.07, fw) * 0.8));
        }
        case 5u: { // striped rib trim (jumper neck / cuffs): pa across band
          col = mix(col, c2, nAA(0.16 - abs(pa - 0.5), fw * 30.0));
        }
        case 6u: { // full secondary colour by mask pa
          col = mix(col, c2, smoothstep(0.5 - fw * 20.0, 0.5 + fw * 20.0 + 0.01, pa));
        }
        case 7u: { // crest on chest: uv 0..1
          let q = uv * 2.0 - 1.0;
          let shield = max(abs(q.x) - 0.8 + max(-q.y, 0.0) * 0.7, q.y - 0.85);
          let inner = nAA(-shield - 0.16, fw * 40.0);
          let quarter = step(0.0, q.x * (q.y - 0.1));
          let diag = nAA(0.18 - abs(q.x + q.y * 0.8), fw * 40.0);
          col = mix(c2, mix(col, mix(col, c2, 0.75), max(quarter * 0.5, diag)), inner);
        }
        case 8u: { // buttons down the front centre
          let q = vec2f(bp.x - pa * 0.0, (fract(bp.y / 0.075) - 0.5) * 0.075);
          let b = nAA(0.007 - length(q), fw) * step(0.0, bp.z) * pb;
          col *= 1.0 - 0.35 * nAA(0.002 - abs(bp.x), fw) * step(0.0, bp.z);
          col = mix(col, c2, b);
        }
        case 9u: { // laces / placket
          col *= 1.0 - 0.3 * nAA(0.0025 - abs(abs(bp.x) - 0.014), fw) * step(0.02, bp.z);
          let q = vec2f(bp.x, (fract(bp.y / 0.08) - 0.5) * 0.08);
          col = mix(col, col * 0.7, nAA(0.005 - length(q), fw) * step(0.02, bp.z));
        }
        case 10u, 11u, 15u: { // V-neck jumper / waistcoat / bodice over a shirt
          let front = step(0.0, bp.z);
          let vb = select(select(1.315, 1.27, vpat == 11u), 1.36, vpat == 15u);
          let slope = select(0.46, 0.40, vpat == 11u);
          var dd = abs(bp.x) - (bp.y - vb) * slope;       // < 0 inside the V
          if (vpat == 15u) { dd = (vb + 2.5 * bp.x * bp.x) - bp.y; dd = select(max(dd, 1.40 - bp.y), dd, bp.z > 0.0); }
          else if (bp.z <= 0.0) { dd = 1.0; }
          let inside = nAA(-dd, fw);
          let shirt = nPal(app, ${S.shirt}u).a;
          var inner = shirt * (0.92 + 0.1 * macroV);
          if (vpat != 15u) {
            // tie continuing under the V (also stands in for the geometric tie at distance)
            let tw = 0.011 + (1.438 - bp.y) * 0.062;
            let tm = nAA(tw - abs(bp.x), fw) * step(bp.y, 1.45);
            let tp = nPal(app, ${S.accent}u);
            inner = mix(inner, mix(tp.a, tp.b, nBand(bp.y + bp.x * 0.8, 0.05, 0.2, fw)), tm);
          }
          inner *= mix(0.72, 1.0, smoothstep(0.0, 0.02, -dd));
          if (vpat == 10u) {
            let bandM = nAA(0.022 - dd, fw) * front;
            let stripe = nAA(0.0045 - abs(dd - 0.011), fw) * front;
            let hemS = nAA(0.006 - abs(hem - 0.03), fw);
            let rib = 0.5 + 0.5 * sin(atan2(bp.x, bp.z) * 160.0);
            col *= 1.0 - 0.18 * rib * detailFade(si, 0.004) * max(bandM, step(hem, 0.055));
            col = mix(col, c2, max(stripe, hemS));
          } else if (vpat == 11u) {
            let q = vec2f(bp.x, (fract((bp.y - 0.02) / 0.062) - 0.5) * 0.062);
            let bt = nAA(0.0065 - length(q), fw) * front * step(bp.y, vb);
            col *= 1.0 - 0.4 * nAA(0.0018 - abs(bp.x), fw) * front;
            col *= 1.0 - 0.35 * nAA(0.003 - abs(bp.y - 1.04 + abs(bp.x) * 0.1), fw) * step(abs(abs(bp.x) - 0.085), 0.035) * front;
            col = mix(col, c2, max(bt, nAA(0.006 - dd, fw) * front * 0.8));
          } else {
            col = mix(col, c2, nAA(0.012 - dd, fw));
            // front lacing
            let lq = vec2f(bp.x / 0.018, fract(bp.y / 0.035) - 0.5);
            let lace = nAA(0.12 - abs(abs(lq.x) * 0.5 - abs(lq.y)), 0.08) * step(abs(lq.x), 1.0) * front * step(1.02, bp.y);
            col = mix(col * (1.0 - 0.3 * step(abs(lq.x), 1.0) * front * step(1.02, bp.y)), c2 * 1.2, lace * detailFade(si, 0.01));
          }
          col = mix(col, inner, inside);
          nKind = select(kind, NK_SHIRT, inside > 0.5);
        }
        case 12u: { // shirt placket and buttons
          let front = step(0.02, bp.z);
          col *= 1.0 - 0.18 * nAA(0.0015 - abs(abs(bp.x) - 0.016), fw) * front;
          col *= 1.0 - 0.10 * nAA(0.002 - abs(bp.y - 1.36 + abs(bp.x) * 0.15), fw) * (1.0 - front);
        }
        case 13u: { // laced opening
          let front = step(0.02, bp.z) * step(1.25, bp.y);
          let lq = vec2f(bp.x / 0.02, fract(bp.y / 0.04) - 0.5);
          let zone = step(abs(lq.x), 1.0) * front;
          col *= 1.0 - 0.45 * zone;
          col = mix(col, c2, nAA(0.13 - abs(abs(lq.x) * 0.5 - abs(lq.y)), 0.1) * zone);
        }
        case 14u: { // sport jersey: contrast yoke and chest hoop
          let yoke = nAA(bp.y - 1.36 + abs(bp.x) * 0.25, fw);
          let hoop = max(nAA(0.022 - abs(bp.y - 1.18), fw), nAA(0.006 - abs(bp.y - 1.14), fw));
          col = mix(col, c2, max(yoke, hoop));
          let lq = vec2f(bp.x / 0.016, fract(bp.y / 0.03) - 0.5);
          let zone = step(abs(lq.x), 1.0) * step(0.02, bp.z) * step(1.34, bp.y);
          col = mix(col, vec3f(0.05, 0.035, 0.025), zone * 0.8);
          col = mix(col, vec3f(0.35, 0.28, 0.2), nAA(0.14 - abs(abs(lq.x) * 0.5 - abs(lq.y)), 0.1) * zone);
        }
        case 16u: { trimM = 0.0; }
        case 17u: { if (!isBack) { trimM = max(nAA(max(A3.x, 0.012) - edge, fw), nAA(max(A3.y, 0.015) - hem, fw)); } }
        default: {}
      }
      if (trimM > 0.0) {
        let tp = nPal(app, ${S.trim}u);
        var tc = tp.a;
        if (tp.pat == 5u) { let o = nTex(uv * 6.0, 5, lodW + 2.6).b; tc = mix(tp.a, tp.b, o); }
        col = mix(col, tc, trimM);
        metal = mix(metal, tp.prm * 0.6, trimM); rough = mix(rough, mix(0.7, 0.4, tp.prm), trimM);
      }

      switch (nKind) {
        case NK_KNIT: {
          let sc = select(9.0, 5.5, vpat == 3u);
          let t = nTex(uv * sc, 2, lodW + log2(sc));
          let k = detailFade(si, 0.006);
          col *= mix(0.92, 0.62 + 0.55 * t.b, k);
          n = nBump(si, n, t, 0.9 * k);
          rough = 0.95; spec = 0.2; sheen = 0.6; bumpK = 0.35;
        }
        case NK_SATIN: { if (trimM == 0.0) { rough = 0.62; } spec = 0.32; sheen = 0.5; bumpK = 0.35; }
        case NK_SHIRT: { rough = 0.75; spec = 0.3; sheen = 0.2; bumpK = 0.6; }
        case NK_FELT: { rough = 0.9; spec = 0.25; sheen = 0.5; bumpK = 0.3; }
        case NK_FUR: {
          let t = nTex(vec2f(uv.x * 3.0, uv.y * 3.0) + wr.xy * 0.05, 3, lodW + 1.6);
          col *= 0.5 + 0.9 * t.r * (0.6 + 0.8 * t.b);
          n = normalize(n + (vec3f(t.r, t.g, t.b) - 0.5) * 0.8 * near);
          rough = 1.0; spec = 0.15; sheen = 1.0;
        }
        default: {
          let t = nTex(uv * 7.0, 1, lodW + 2.8);
          let k = detailFade(si, 0.004);
          col *= 1.0 + (t.b - 0.5) * 0.35 * k;
          if (vpat == 1u || vpat == 17u || (vpat != 7u && bp.y < 1.0 && hem < 1.5 && slot < 9u)) {
            // long vertical drape reinforces the sculpted folds and carries them at distance
            let full = vpat == 1u || vpat == 17u;
            let dr = nTex(vec2f(uv.x * 0.75, uv.y * 0.4) + ofs, 7, lodW);
            let dk = select(smoothstep(1.0, 0.8, bp.y) * 0.6, smoothstep(1.36, 0.95, bp.y), full);
            let dr2 = nTex(vec2f(uv.x * 1.9 + 0.4, uv.y * 0.6) + ofs, 7, lodW + 1.0);
            n = nBump(si, n, dr, 0.6 * dk);
            n = nBump(si, n, dr2, 0.2 * dk * near);
            col *= mix(1.0, 0.8 + 0.4 * dr.b, dk) * mix(1.0, 0.95 + 0.1 * dr2.b, dk * near);
            ao *= mix(1.0, 0.84 + 0.24 * dr.b, dk);
            bumpK = mix(bumpK, 0.3, dk);
          } else if (vpat == 2u && bp.y > 0.8) {
            // sleeves: soft lengthwise creases
            let dr = nTex(vec2f(uv.x * 1.6, uv.y * 0.7) + ofs, 7, lodW + 0.7);
            n = nBump(si, n, dr, 0.4);
            col *= 0.88 + 0.24 * dr.b;
          }
          sheen = 0.6; spec = 0.25;
          if (trimM == 0.0 && metal == 0.0) { rough = 0.82 + (pal.prm - 0.5) * 0.3; }
        }
      }
      n = nBump(si, n, wr, bumpK * (0.4 + 0.6 * near));
      // value variation: macro mottling, fold cavities, slight wear toward hems
      col *= (0.88 + 0.24 * macroV) * mix(0.66, 1.22, cav) * (0.94 + 0.12 * hgt);
      if (A4.w > 0.0) { col = mix(col, vec3f(0.09, 0.07, 0.05), A4.w * smoothstep(0.45, 0.05, bp.y + (macroV - 0.5) * 0.3) * 0.6); }
      col *= shade;
      if (isBack) { ao *= 0.7; col *= 0.85; }
      nSpecK = sheen;
      if (N_NATIVE) { nSpecK = 0.0; sheen *= 1.3; }
    }
  }
  if (kind == NK_LEATHER || kind == NK_METAL || kind == NK_WOOD || kind == NK_STRAW) { col *= shade; }

  // cavity darkening that survives direct light; skin keeps its warmth in the shade
  ao = clamp(ao, 0.0, 1.0);
  if (kind == NK_SKIN || kind == NK_FACE) { col *= mix(vec3f(1.0), vec3f(ao, ao * ao, ao * ao), 0.6); }
  else { col *= mix(1.0, ao, 0.55); }

  // weather: own subtle, object-locked dusting of snow on shoulders and heads
  var snowK = 0.0;
  let snowG = world.weather2.y * A3.w * (1.0 - interior);
  if (snowG > 0.01 && kind != NK_SKIN && kind != NK_FACE && kind != NK_GLOW && !isBack) {
    let up = smoothstep(0.62, 0.95, si.normal.y) * smoothstep(1.3, 1.4, bp.y);
    if (up > 0.0) {
      let t = nTex(bp.xz * 6.0 + bp.y * 3.0 + ofs, 4, lodW + 2.5);
      let expo = skyExposure(si.worldPos, vec3f(0, 1, 0));
      snowK = up * expo * smoothstep(0.45, 0.85, t.a * 0.7 + t.b * 0.5 + (snowG - 0.5) * 0.4) * min(snowG * 1.5, 1.0) * 0.38;
      col = mix(col, vec3f(0.80, 0.83, 0.88), snowK);
      rough = mix(rough, 0.7, snowK);
    }
  }

  (*s).albedo = max(col, vec3f(0.0));
  (*s).alpha = 1.0;
  (*s).normal = n;
  (*s).roughness = clamp(rough, 0.05, 1.0);
  (*s).metallic = metal;
  (*s).specular = spec;
  (*s).ao = ao;
  if (N_NATIVE && kind != NK_SKIN && kind != NK_FACE) { trans = 0.0; }
  if (nHero.w > 0.0 && kind != NK_GLOW) {
    // a warm key laid over the one character a scene is about
    let L = nHero.xyz;
    let nl = dot(n, L);
    let wrap = saturate1((nl + 0.35) / 1.35);
    var k = wrap * wrap * 0.9 + 0.04;
    if (kind == NK_PAGE || kind == NK_PAPER) { k = 0.22 + 0.25 * abs(nl); }
    if (kind == NK_SKIN || kind == NK_FACE) { k = k * 0.95 + 0.05; }
    let rim = pow(1.0 - saturate1(dot(n, si.V)), 3.0) * saturate1(nl + 0.5);
    emis += (col * k + (col + 0.02) * rim * 0.5) * vec3f(1.0, 0.66, 0.38) * nHero.w * mix(0.6, 1.0, ao);
  }
  (*s).emissive = emis;
  (*s).translucency = trans;
  (*s).sheen = sheen;
  (*s).interior = interior;
  (*s).snowMask = 0.0;
  (*s).wetMask = select(0.35, 0.15, kind == NK_SKIN || kind == NK_FACE) * (1.0 - interior);
  (*s).cavity = 0.0;
  (*s).height = 0.5;
}
`;

export const SHADE = /* wgsl */`
fn nExtra(L: vec3f, N: vec3f, V: vec3f, alb: vec3f) -> vec3f {
  let nl = dot(N, L);
  if (nKind == NK_SKIN || nKind == NK_FACE) {
    // wrapped diffuse with a warm terminator
    let w = saturate1((nl + 0.45) / 1.45);
    let ext = max(w * w * 1.1 - max(nl, 0.0), 0.0);
    return alb * vec3f(1.0, 0.42, 0.28) * ext * 0.55 / PI;
  }
  if (nKind == NK_HAIR) {
    // two-lobe Kajiya-Kay: a tight neutral band and a broader tinted one below it
    let T = normalize(nTan + N * (nShift * 0.4 - 0.10));
    let H = normalize(L + V);
    let th = dot(T, H); let s1 = pow(sqrt(max(1.0 - th * th, 0.0)), 70.0);
    let T2 = normalize(nTan + N * (nShift * 0.6 + 0.22));
    let th2 = dot(T2, H); let s2 = pow(sqrt(max(1.0 - th2 * th2, 0.0)), 18.0);
    let vis = smoothstep(-0.15, 0.4, nl);
    return (vec3f(0.040, 0.036, 0.032) * s1 + (alb * 0.6 + 0.006) * s2) * vis * nSpecK;
  }
  if (nSpecK > 0.0) {
    // soft cloth sheen so dark wool keeps its form
    let nv = saturate1(dot(N, V));
    let rim = pow(1.0 - nv, 3.0);
    let w = saturate1((nl + 0.3) / 1.3);
    return (alb * 0.5 + vec3f(0.012)) * rim * w * nSpecK * 0.9 / PI * 2.0;
  }
  return vec3f(0.0);
}

fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  var s2 = s;
  if (nSpecK > 0.0 && si.dist < 40.0) {
    let N = s.normal; let V = si.V;
    var e = vec3f(0.0);
    let L = world.lightDir.xyz;
    let lc = world.lightColor.rgb;
    if (dot(lc, lc) > 1e-6 && dot(N, L) > -0.5) {
      let sh = sunShadow(si.worldPos, L, si.fragCoord);
      if (sh > 0.01) { e += nExtra(L, N, V, s.albedo) * lc * sh; }
    }
    if (si.dist < 14.0 && nKind <= NK_HAIR && nKind >= NK_SKIN) {
      let ci = clusterIndex(si.fragCoord, dot(si.worldPos - view.camPos.xyz, view.camFwd.xyz));
      let cnt = min(clusterCount(ci), 5u);
      for (var i = 0u; i < cnt; i++) {
        let l = clusterLight(ci, i);
        let att = lightAttenuation(l, si.worldPos);
        if (att > 0.0) { e += nExtra(normalize(l.posRadius.xyz - si.worldPos), N, V, s.albedo) * min(l.color.rgb * att, vec3f(12.0)); }
      }
    }
    // ambient rim for cloth and hair keeps silhouettes readable indoors and in shade
    let nv = saturate1(dot(N, V));
    let amb = ambientDiffuse(si.worldPos, N, s.interior);
    if (nKind == NK_SKIN || nKind == NK_FACE) {
      e += s.albedo * amb * vec3f(0.10, 0.035, 0.02) * s.ao;
    } else if (nKind == NK_HAIR) {
      let up = saturate1(N.y * 0.5 + 0.6);
      let T = normalize(nTan + N * (nShift * 0.5 - 0.05)); let tv = dot(T, normalize(V + vec3f(0, 1.2, 0)));
      let band = pow(1.0 - abs(tv), 10.0);
      e += (s.albedo * 0.7 + vec3f(0.012, 0.011, 0.010)) * amb * band * up * s.ao * nSpecK;
    } else {
      e += (s.albedo * 0.6 + vec3f(0.010, 0.010, 0.011)) * amb * pow(1.0 - nv, 2.5) * nSpecK * s.ao;
    }
    s2.emissive += max(e, vec3f(0.0)) * (1.0 - smoothstep(28.0, 40.0, si.dist));
  }
  return defaultShade(si, s2);
}
`;
