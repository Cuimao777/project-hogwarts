// WGSL for near-field relief, derived at runtime from the castle's main shader.
import { PSTRIDE, WARP_WGSL } from './profile.js';

export const SSTRIDE = 8;  // vec4 per style
export const FSTRIDE = 8;  // vec4 per surface
export const HDR4 = 8;     // vec4 control header

// ------------------------------------------------------------------ source patching helpers
function matchBrace(src, open) {
  let d = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === '/' && src[i + 1] === '/') { i = src.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '{') d++;
    else if (c === '}') { d--; if (d === 0) return i; }
  }
  return -1;
}
function matchParen(src, open) {
  let d = 0;
  for (let i = open; i < src.length; i++) { if (src[i] === '(') d++; else if (src[i] === ')') { d--; if (!d) return i; } }
  return -1;
}
function splitArgs(s) {
  const out = []; let d = 0, a = 0;
  for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(') d++; else if (c === ')') d--; else if (c === ',' && !d) { out.push(s.slice(a, i).trim()); a = i + 1; } }
  out.push(s.slice(a).trim());
  return out;
}
const caseIds = (s) => s.split(',').map((x) => x.trim()).filter(Boolean).map((x) => (/^\d+u?$/.test(x) ? parseInt(x, 10) : NaN));

/** Find the body range of `case <id>u ...: { ... }`. */
function findCase(src, id) {
  const re = /case\s+([^{:]*):\s*\{/g; let m;
  while ((m = re.exec(src))) {
    if (caseIds(m[1]).includes(id)) { const open = m.index + m[0].length - 1, close = matchBrace(src, open); if (close > 0) return [open + 1, close, m.index]; }
  }
  return null;
}
function renameFn(src, from, to) {
  const re = new RegExp(`fn\\s+${from}\\s*\\(`);
  return re.test(src) ? src.replace(re, `fn ${to}(`) : null;
}

/** Drop switch cases for material kinds relief never draws. Returns the source unchanged if the layout is unexpected. */
function pruneCases(src, keep) {
  const first = findCase(src, keep[0]);
  if (!first) return src;
  // enclosing switch
  let sw = -1; const re = /switch\s*\(?\s*\w+\s*\)?\s*\{/g; let m;
  while ((m = re.exec(src)) && m.index < first[2]) { const o = m.index + m[0].length - 1; if (matchBrace(src, o) > first[1]) sw = o; }
  if (sw < 0) return src;
  const end = matchBrace(src, sw);
  let i = sw + 1, out = '', kept = 0;
  const head = /\s*(?:\/\/[^\n]*\n\s*)*(?:case\s+([^{:]*?)|(default))\s*:?\s*\{/y;
  for (;;) {
    head.lastIndex = i; const h = head.exec(src);
    if (!h) break;
    const o = head.lastIndex - 1, c = matchBrace(src, o);
    if (c < 0) return src;
    const ids = h[2] ? [] : caseIds(h[1].replace(/default/, ''));
    if (ids.some(Number.isNaN)) return src;
    if (h[2] || /default/.test(h[1]) || ids.some((x) => keep.includes(x))) { out += src.slice(i, c + 1); if (!h[2]) kept++; }
    i = c + 1;
  }
  if (!/^(\s|\/\/[^\n]*)*$/.test(src.slice(i, end)) || !kept) return src;
  return src.slice(0, sw + 1) + out + '\n' + src.slice(end);
}
/** Remove `if (kind == <id>u) { ... }` blocks for kinds that are never drawn. */
function dropKindBlocks(body, id) {
  if (id == null) return body;
  const m = new RegExp(`if\\s*\\(\\s*kind\\s*==\\s*${id}u\\s*\\)\\s*\\{`).exec(body);
  if (!m) return body;
  const o = m.index + m[0].length - 1, c = matchBrace(body, o);
  if (c < 0 || /^\s*else/.test(body.slice(c + 1))) return body;
  return body.slice(0, m.index) + body.slice(c + 1);
}

function patchCase(body, tag, info, hasBlk) {
  let out = body;
  const tex = (name, fnName, key) => {
    const re = new RegExp(`(let|var)\\s+(\\w+)\\s*(?::\\s*vec4f\\s*)?=\\s*textureSampleGrad\\s*\\(\\s*${name}\\s*,`);
    const m = re.exec(out); if (!m) return;
    const callStart = m.index + m[0].indexOf('textureSampleGrad');
    const open = out.indexOf('(', callStart), close = matchParen(out, open); if (close < 0) return;
    out = out.slice(0, callStart) + `${fnName}(${out.slice(callStart, close + 1)})` + out.slice(close + 1);
    info[tag + key] = true;
  };
  tex('cTexA', `rl_${tag}A`, 'A');
  if (tag === 'slate') tex('cTexB', `rl_${tag}B`, 'B');
  if (hasBlk && tag === 'slate') {
    const re = /\bc_block\s*\(/;
    if (re.test(out)) { out = out.replace(re, 'rl_block('); info[tag + 'Blk'] = true; }
  }
  // normal attenuation hook
  const rn = /if\s*\(\s*(\w+)\s*\)\s*\{\s*nrm\s*\*=\s*([0-9.]+)\s*;\s*\}/;
  const mn = rn.exec(out);
  if (mn) { out = out.replace(rn, `if (${mn[1]}) { nrm *= rlNK; }`); info[tag + 'N'] = true; }
  // parallax cross-fade: bring the base parallax back as relief fades out
  const rp = /!\s*(isRelief|geo)\b/;
  const cp = /\bc_pom\s*\(/.exec(out);
  if (cp && rp.test(out)) {
    const open = cp.index + cp[0].length - 1, close = matchParen(out, open);
    if (close > 0) {
      const args = splitArgs(out.slice(open + 1, close));
      if (args.length === 7) {
        args[6] = `(${args[6]}) * rlPom`;
        out = out.slice(0, open + 1) + args.join(', ') + out.slice(close);
        out = out.replace(rp, '(rlPom > 0.02)');
        info[tag + 'Pom'] = true;
      }
    }
  }
  return out;
}

/**
 * Derive shader sources. Returns {code, vertex, surface, shade, info} or null.
 * level 2 = full patches, 1 = minimal wrapper.
 */
export function deriveShader(src, common, KIND, cfg, level = 2) {
  const info = { level };
  let vert = renameFn(src.MAIN_VERTEX || '', 'customVertex', 'rl_baseVertex');
  let surf = renameFn(src.MAIN_SURFACE || '', 'customSurface', 'rl_baseSurface');
  if (!surf) return null;
  const all = (common || '') + (src.MAIN_CODE || '');
  const hasBlk = /struct\s+CBlk\s*\{[^}]*\blo\s*:\s*vec2f[^}]*\bsz\s*:\s*vec2f[^}]*\bid\s*:\s*u32/.test(all) && /fn\s+c_block\s*\(\s*\w+\s*:\s*vec2f\s*,\s*\w+\s*:\s*u32\s*\)\s*->\s*CBlk/.test(all);
  const hasTex = /\bcTexA\b/.test(all) && /\bcTexB\b/.test(all) && /\bcSmp\b/.test(all);
  if (!hasTex) return null;
  let snow = null;
  if (level >= 2) {
    const stoneKind = KIND.relief != null && findCase(surf, KIND.relief) ? KIND.relief : KIND.masonry;
    info.stoneKind = stoneKind;
    const pruned = pruneCases(surf, [stoneKind, KIND.slate]);
    if (pruned !== surf) { surf = pruned; info.pruned = true; }
    for (const [id, tag] of [[stoneKind, 'stone'], [KIND.slate, 'slate']]) {
      const r = findCase(surf, id);
      if (!r) continue;
      let body = surf.slice(r[0], r[1]);
      if (tag === 'stone') body = dropKindBlocks(body, KIND.harl);
      surf = surf.slice(0, r[0]) + patchCase(body, tag, info, hasBlk) + surf.slice(r[1]);
    }
    // let relief shape the surface before the castle's own snow is laid on it
    const sm = /fn\s+c_snow\s*\(\s*\w+\s*:\s*CIn\s*,\s*\w+\s*:\s*SurfaceInput\s*,\s*\w+\s*:\s*ptr\s*<\s*function\s*,\s*Surface\s*>\s*,\s*\w+\s*:\s*bool\s*,?\s*\)/.exec(src.MAIN_CODE || '');
    const calls = surf.match(/\bc_snow\s*\(/g);
    if (sm && calls && calls.length === 1) { snow = true; surf = surf.replace(/\bc_snow\s*\(/, 'rl_snow('); info.snow = true; }
  } else { vert = null; info.stoneKind = KIND.relief ?? KIND.masonry; }
  info.vert = !!vert;
  const env = { ...cfg, info, snow, reliefKind: KIND.relief != null && info.stoneKind === KIND.relief, snowUV: /struct\s+CIn\s*\{[^}]*\buv\s*:\s*vec2f/.test(src.MAIN_CODE || ''), hasBlk: hasBlk && level >= 2, useVert: !!vert };
  return { code: (src.MAIN_CODE || '') + '\n' + commonWGSL(env), vertex: (vert || '') + '\n' + vertexWGSL(env), surface: surf + '\n' + surfaceWGSL(env), shade: shadeWGSL(env), info };
}

// ------------------------------------------------------------------ shared WGSL
function commonWGSL(E) {
  return WARP_WGSL + /* wgsl */`
${E.decl}
// header: 0 fadeStart fadeEnd strength debug | 1 cam.xyz | 2 surfBase styleBase profBase blockBase | 3 ctl | 4..6 tune
var<private> rlNK: f32 = 1.0;
var<private> rlPom: f32 = 0.0;
var<private> rlForce: bool = false;
var<private> rlCtr: vec2f;
var<private> rlClean: f32 = 0.0;
var<private> rlMortar: f32 = 0.0;
var<private> rlFlatN: f32 = 0.0;
var<private> rlWear: f32 = 0.0;
var<private> rlA: vec4f = vec4f(0.5, 0.5, 0.5, 1.0);
var<private> rlAo: f32 = 1.0;
var<private> rlShadow: f32 = 1.0;
var<private> rlLitN: vec3f;

fn rlH(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn rlR(s: u32, k: u32) -> f32 { return f32(rlH(s + k * 0x9e3779b9u) & 0xffffu) / 65535.0; }
fn rlR4(s: u32) -> vec4f { let a = rlH(s ^ 0x68e31da4u); let b = rlH(a ^ 0xb5297a4du); return vec4f(f32(a & 0xffffu), f32(a >> 16u), f32(b & 0xffffu), f32(b >> 16u)) / 65535.0; }
fn rlSeed(o: vec2f, ss: u32) -> u32 {
  let c = vec2i(floor(o * 16.0 + vec2f(0.5137, 0.4871)));
  return rlH((bitcast<u32>(c.x) * 73856093u) ^ (bitcast<u32>(c.y) * 19349663u) ^ (ss * 83492791u));
}
// cheap smooth noise in [-1,1]
fn rlN1(x: f32, s: u32) -> f32 { let i = floor(x); let f = x - i; let k = bitcast<u32>(i32(i)); return mix(rlR(s, k), rlR(s, k + 1u), f * f * (3.0 - 2.0 * f)) * 2.0 - 1.0; }

struct RlS { o: vec3f, t: vec3f, b: vec3f, n: vec3f, rnd: bool, style: u32, facade: f32, seed: u32, off: vec2f, idx: u32, u2: f32 };
fn rlSurf(i: u32) -> RlS {
  let a = u32(rlD(2u).x) + i * ${FSTRIDE}u;
  let f0 = rlD(a); let f1 = rlD(a + 1u); let f2 = rlD(a + 2u); let f3 = rlD(a + 3u); let f6 = rlD(a + 6u);
  var S: RlS;
  S.o = f0.xyz; S.rnd = f0.w > 0.5; S.t = f1.xyz; S.style = u32(f1.w); S.b = f2.xyz; S.facade = f2.w; S.n = f3.xyz; S.seed = u32(f3.w); S.off = f6.xy; S.u2 = f6.z; S.idx = a;
  return S;
}
struct RlF { p: vec3f, t: vec3f, b: vec3f, n: vec3f };
fn rlFrame(S: RlS, uv: vec2f) -> RlF {
  var F: RlF;
  if (S.rnd) {
    let a = S.t.z + (uv.x - S.off.x) / S.t.x; let sn = sin(a); let cs = cos(a);
    F.n = vec3f(sn, 0.0, cs); F.t = vec3f(cs, 0.0, -sn); F.b = vec3f(0.0, 1.0, 0.0);
    F.p = vec3f(S.o.x + sn * S.t.y, uv.y - S.off.y, S.o.z + cs * S.t.y);
  } else {
    F.n = S.n; F.t = S.t; F.b = S.b; F.p = S.o + S.t * uv.x + S.b * uv.y;
  }
  return F;
}
fn rlW(F: RlF, v: vec3f) -> vec3f { return F.t * v.x + F.b * v.y + F.n * v.z; }
fn rlFade(d: f32) -> f32 { let c = rlD(0u); return 1.0 - smoothstep(c.x, c.y, d); }

// Y.d = scale, layer, profBase, kind | Y.e = layoutSize, range(m), statIndex, minDim | Y.g = lod0, lod1, 1/(size*scale), texels per metre
struct RlY { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f, g: vec4f, h: vec4f, st: vec4f };
fn rlStyle(i: u32) -> RlY {
  let a = u32(rlD(2u).y) + i * ${SSTRIDE}u; var Y: RlY;
  Y.a = rlD(a); Y.b = rlD(a + 1u); Y.c = rlD(a + 2u); Y.d = rlD(a + 3u); Y.e = rlD(a + 4u); Y.g = rlD(a + 5u); Y.h = rlD(a + 6u);
  Y.st = rlD(u32(Y.e.z));
  return Y;
}
fn rlTexA(Y: RlY, uv: vec2f, lod: f32) -> vec4f { return textureSampleLevel(cTexA, cSmp, uv * Y.g.z, i32(Y.d.y), lod); }
fn rlMip(Y: RlY, w: f32) -> f32 { return max(0.0, log2(max(w * Y.g.w, 1e-3))); }

// ================================================================ stone
// Y.a = hMin hMax tilt odd | Y.b = joint bevel band para | Y.c = cap warpAmp nk rough01 | Y.h = feather cutW avgH steep
fn rlStoneH(r: vec4f, sz: vec2f, Y: RlY) -> f32 {
  var h = mix(Y.a.x, Y.a.y, r.x);
  if (r.y > 0.92) { h += Y.a.w * (0.6 + 0.8 * fract(r.y * 91.7)); } else if (r.y < 0.06) { h *= 0.65; }
  let small = clamp(min(sz.x, sz.y) / max(Y.e.w, 0.05), 0.4, 1.2);
  return h * mix(0.55, 1.0, smoothstep(0.4, 1.0, small));
}
fn rlGain(h: f32, own: f32, Y: RlY) -> f32 { return h / max(mix(Y.st.x, own, 0.6) * Y.e.y, 1e-3); }
fn rlMask(hb: f32, Y: RlY) -> f32 { return smoothstep(0.1, 0.55, hb / max(Y.st.x, 0.05)); }
// baked height -> relief height (metres); Y.h.w steepens the shoulders of rough blocks
fn rlShape(hb: f32, gain: f32, Y: RlY) -> f32 {
  let lin = hb * Y.e.y * gain;
  let r = hb / max(Y.st.x, 0.05);
  let st = (clamp((r - 0.18) / 0.2, 0.0, 1.0) * 0.85 + 0.15 * r) * Y.st.x * Y.e.y * gain;
  return mix(lin, st, Y.h.w);
}
fn rlChisel(e: f32, bev: f32) -> f32 {
  let x = clamp(e / bev, 0.0, 1.0); let v = 1.0 - x;
  return (1.0 - v * v) * 0.75 + 0.25 * smoothstep(0.0, 0.25, x);
}
fn rlSoftCap(h: f32, cap: f32) -> f32 { let k0 = cap * 0.75; if (h < k0) { return h; } let r = cap - k0; return k0 + r * (1.0 - exp(-(h - k0) / r)); }
fn rlOwnW(e: f32, sz: vec2f, Y: RlY) -> f32 { return smoothstep(0.0, min(Y.h.x, 0.4 * min(sz.x, sz.y)), e); }

// ================================================================ slate
// Y.a = lipMin lipMax tilt jit | Y.b = gap bev rough chip | Y.c = fish joint zEnd heavy | Y.h = ext inset maxLift bakedPitch
// Shared by a slate and the one below it: x thickness, y tilt, z jitter, w skew.
fn rlSlateP(r: vec4f, Y: RlY) -> vec4f {
  return vec4f(mix(Y.a.x, Y.a.y, r.x), (r.y * 2.0 - 1.0) * Y.a.z, (r.z - 0.4) * Y.a.w, (r.w * 2.0 - 1.0) * Y.a.w);
}
fn rlFish(s: f32, w: f32) -> f32 { let cx = s * 2.0 - 1.0; return (1.0 - sqrt(max(0.0, 1.0 - cx * cx))) * w * 0.5; }
// lower edge of a slate without corner breaks
fn rlBody(pb: u32, P: vec4f, Y: RlY, s: f32) -> f32 {
  let L = rlD(pb + 2u) * Y.d.x;
  return mix(L.x, L.y, s) + P.z + P.w * (s - 0.5);
}
fn rlSlateZ(y: f32, H: f32, T: f32, zEnd: f32) -> f32 { return max(zEnd + T * (1.0 - y / H), 0.0015); }
`;
}

// ------------------------------------------------------------------ vertex
function vertexWGSL(E) {
  return /* wgsl */`
struct RlB { o: vec2f, sz: vec2f, px: vec4f, py: vec2f, md: vec4u, flags: u32, hs: f32, aux: u32, seed: u32, pb: u32 };
fn rlLoad(i: u32, S: RlS, Y: RlY) -> RlB {
  let a = u32(rlD(2u).w) + i * 3u;
  let b0 = rlD(a); let b1 = rlD(a + 1u); let b2 = rlD(a + 2u);
  var B: RlB;
  B.pb = u32(Y.d.z) + u32(b2.x) * ${PSTRIDE}u;
  let r = rlD(B.pb);
  B.o = b1.zw; B.sz = (r.zw - r.xy) * Y.d.x;
  B.px = b0 - B.o.xxxx; B.py = b1.xy - B.o.yy;
  B.flags = u32(b2.y); B.md = vec4u(B.flags & 3u, (B.flags >> 2u) & 3u, (B.flags >> 4u) & 3u, (B.flags >> 6u) & 3u);
  B.hs = b2.z; B.aux = u32(b2.w);
  B.seed = rlSeed(B.o, S.seed);
  return B;
}
fn rlSpan(B: RlB, y: f32) -> vec2f {
  let t = clamp((y - B.py.x) / max(B.py.y - B.py.x, 1e-5), 0.0, 1.0);
  return vec2f(mix(B.px.x, B.px.z, t), mix(B.px.y, B.px.w, t));
}
fn rlCutD(B: RlB, c: vec2f) -> f32 {
  let sp = rlSpan(B, c.y);
  let d4 = select(vec4f(1e3), vec4f(c.x - sp.x, sp.y - c.x, c.y - B.py.x, B.py.y - c.y), B.md == vec4u(2u));
  return min(min(d4.x, d4.y), min(d4.z, d4.w));
}
fn rlAxis(m: f32, v: f32, lo: f32, hi: f32, bl: f32, bh: f32) -> f32 {
  if (m < -0.5) { return lo + v * bl; }
  if (m > 0.5) { return hi - v * bh; }
  return mix(lo + bl, hi - bh, v);
}
fn rlEdgeIn(pb: u32, e: u32, t: f32) -> f32 {
  let r = rlD(pb + 2u + e);
  let x = clamp((t - 0.2) / 0.2, 0.0, 3.0); let i = min(u32(x), 2u);
  return mix(r[i], r[i + 1u], x - f32(i));
}
fn rlStop(v: f32, edge: f32, inner: f32) -> f32 {
  if (v <= 0.5) { return edge * v * 2.0; }
  return mix(edge, edge + inner, v * 2.0 - 1.0);
}

fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams;
  let slot = (*v).uv.x; let lod = (*v).uv.y;
  (*v).extra = vec4f(0.0);
  if (slot >= ip.z) { (*v).worldPos = (*v).origin; (*v).worldNormal = vec3f(0.0, 1.0, 0.0); return; }
  let bi = u32(ip.x + slot + 0.5);
  let S = rlSurf(u32(ip.y + 0.5));
  let Y = rlStyle(S.style);
  let B = rlLoad(bi, S, Y);
  let ax = vec2f((*v).localPos.z, (*v).localPos.x);
  let ay = vec2f((*v).localNormal.x, (*v).localPos.y);
  let Fc = rlFrame(S, B.o + B.sz * 0.5);
  let k = rlFade(distance(Fc.p, rlD(1u).xyz));
  if (k <= 0.0005) { (*v).worldPos = Fc.p; (*v).worldNormal = Fc.n; return; }
  let strength = rlD(0u).z;
  let g = k * B.hs * strength;
  let whole = (B.flags & 512u) != 0u;
  let R = rlR4(B.seed);
  var qp: vec2f; var z = 0.0; var lp = vec3f(0.0); var c4 = vec4f(0.0); var e2 = B.sz; var uid = f32(bi);

  if (Y.d.w < 0.5) {
    let own = rlD(B.pb + 1u).x;
    let h = rlStoneH(R, B.sz, Y);
    let gain = rlGain(h, own, Y);
    var tl = (R.zw * 2.0 - 1.0) * Y.a.z;
    tl *= min(1.0, h * 0.55 / max(abs(tl.x) * B.sz.x * 0.5 + abs(tl.y) * B.sz.y * 0.5, 1e-5));
    let band = min(Y.b.z, 0.42 * min(B.sz.x, B.sz.y));
    let cutW = Y.h.y;
    var bw = vec4f(band);
    if (!whole) {
      let pw = max(B.px.y - B.px.x, B.px.w - B.px.z); let ph = B.py.y - B.py.x;
      bw = select(bw, vec4f(cutW), B.md == vec4u(2u));
      bw = select(bw, vec4f(min(band, 0.05)), B.md == vec4u(1u));
      bw = min(bw, vec4f(pw, pw, ph, ph) * 0.45);
      uid = -uid - 1.0;
    }
    var y = rlAxis(ay.x, ay.y, B.py.x, B.py.y, bw.z, bw.w);
    let sp = rlSpan(B, y);
    let lim = (sp.y - sp.x) * 0.45;
    var x = rlAxis(ax.x, ax.y, sp.x, sp.y, min(bw.x, lim), min(bw.y, lim));
    if (whole && Y.b.w < 0.6 && lod < 1.5) {
      // follow the measured outline of this particular stone
      let t0 = vec2f(x, y) / B.sz;
      let ed = vec4f(rlEdgeIn(B.pb, 0u, t0.y), rlEdgeIn(B.pb, 1u, t0.y), rlEdgeIn(B.pb, 2u, t0.x), rlEdgeIn(B.pb, 3u, t0.x)) * Y.d.x;
      let mx = vec4f(B.sz.x, B.sz.x, B.sz.y, B.sz.y);
      let e4 = clamp(ed, vec4f(Y.b.x * 0.5), mx * 0.3);
      let in4 = min(vec4f(Y.b.y * mix(1.1, 0.7, Y.h.w)), mx * 0.46 - e4);
      if (ax.x < -0.5) { x = rlStop(ax.y, e4.x, in4.x); } else if (ax.x > 0.5) { x = B.sz.x - rlStop(ax.y, e4.y, in4.y); } else { x = mix(e4.x + in4.x, B.sz.x - e4.y - in4.y, ax.y); }
      if (ay.x < -0.5) { y = rlStop(ay.y, e4.z, in4.z); } else if (ay.x > 0.5) { y = B.sz.y - rlStop(ay.y, e4.w, in4.w); } else { y = mix(e4.z + in4.z, B.sz.y - e4.w - in4.w, ay.y); }
    }
    var q = vec2f(x, y);
    // small flange under the neighbouring patch hides T-junction cracks
    var fl = 0.0;
    if (Y.b.w < 0.6) {
      let ov = 0.012;
      if (ax.x != 0.0 && ax.y == 0.0 && select(B.md.y, B.md.x, ax.x < 0.0) != 2u) { q.x += sign(ax.x) * ov; fl = 1.0; }
      if (ay.x != 0.0 && ay.y == 0.0 && select(B.md.w, B.md.z, ay.x < 0.0) != 2u) { q.y += sign(ay.x) * ov; fl = 1.0; }
    }
    var cd = 1e3;
    if (!whole) { cd = rlCutD(B, q); }
    qp = q;
    let amp = Y.c.y * Y.st.z;
    if (amp > 0.0) {
      let w = rlw_inv((B.o + q) / Y.d.x, Y.e.x, u32(Y.d.y), amp) * Y.d.x - B.o;
      qp = mix(q, w, smoothstep(0.0, 0.08, cd));
    }
    // filter width ~ vertex spacing of this LOD, widening toward the next LOD to hide the switch
    let rad = length((*v).model[0].xyz);
    let ld = max(distance((*v).origin, view.camPos.xyz) - rad * 0.5, 0.0) * view.camFwd.w / 0.520567;
    let spacing = Y.e.w * 1.6 / select(select(4.0, 6.0, lod < 1.5), 9.0, lod < 0.5);
    let lodEdge = select(Y.g.y, Y.g.x, lod < 0.5);
    let morph = select(smoothstep(lodEdge * 0.6, lodEdge, ld), 0.0, lod > 1.5);
    let hb = rlTexA(Y, B.o + qp, rlMip(Y, max(spacing, Y.b.y * 0.5) * (1.0 + morph * 0.8) * mix(0.7, 0.4, Y.h.w * (1.0 - morph)))).b;
    let d2 = min(q, B.sz - q); let e = min(d2.x, d2.y);
    let hm = hb * Y.e.y;
    let mask = rlMask(hb, Y);
    let tt = dot(tl, q - B.sz * 0.5);
    var zo = rlShape(hb, gain, Y) + tt * mask;
    if (Y.b.w > 0.0) {
      let ch = rlChisel(e - Y.b.x * 0.5, Y.b.y);
      zo = mix(zo, max((h + tt) * ch * mix(0.6, 1.0, mask) + (hm - own * Y.e.y) * 0.5 * ch, 0.0), Y.b.w);
    }
    let zc = rlShape(hb, Y.h.z / max(Y.st.x * Y.e.y, 1e-3), Y) * (1.0 - Y.b.w);
    z = mix(zc, zo, rlOwnW(e, B.sz, Y)) * smoothstep(0.0, cutW, cd);
    z = rlSoftCap(max(z, 0.0), Y.c.x) * g;
    z = max(z - fl * 0.004 * g, 0.0) - fl * 0.0003;
    lp = vec3f(q, smoothstep(0.0, 0.6, k) * min(1.0, B.hs * 3.0));
    c4 = vec4f(tl, gain, h);
  } else {
    let fish = Y.c.x > 0.5;
    let P = rlSlateP(R, Y);
    let T = P.x; let zEnd = Y.c.z;
    let gm = smoothstep(0.0, 0.6, k * B.hs);
    let H = B.sz.y; let W = B.sz.x;
    var ns = select(select(ax.y, 1.0, ax.x > 0.5), 0.0, ax.x < -0.5);
    if ((B.flags & 256u) != 0u) {
      // vacated cell behind a slipped slate
      let t = select(0.0, 1.0, ay.x > 0.5);
      qp = vec2f(ns * W, mix(-0.01, H + 0.03, t)); z = 0.0012;
      lp = vec3f(qp, 1.0);
      c4 = vec4f(0.0, T, 0.0, 0.0);
      uid = -uid - 1.0;
    } else {
      let R2 = rlR4(B.seed ^ 0x51ed27u);
      let gap = Y.b.x * (0.6 + 0.9 * R2.x) * gm;
      let gl = select(gap, 0.0, B.md.x != 0u); let gr = select(gap, 0.0, B.md.y != 0u);
      let skirtX = ax.x != 0.0 && ax.y < 0.5;
      let skirtY = ay.x < -0.5 && ay.y < 0.5;
      let L4 = rlD(B.pb + 2u) * Y.d.x;
      let spM = rlSpan(B, mix(B.py.x, B.py.y, 0.3));
      let wN = max(spM.y - spM.x - gl - gr, 1e-3);
      // corner breaks
      let ch = rlD(B.pb + 3u) * Y.d.x;
      let hv = 1.0 + Y.c.w * 0.6;
      let R3 = rlR4(B.seed ^ 0x2c1b3c6du);
      var cL = vec2f((0.005 + 0.016 * R3.x * R3.x) * hv, 0.0); cL.y = cL.x * (0.6 + 0.7 * R3.z);
      var cR = vec2f((0.005 + 0.016 * R3.y * R3.y) * hv, 0.0); cR.y = cR.x * (0.6 + 0.7 * R3.w);
      if (ch.x > 0.0) { let w = min(ch.x, 0.06) * (0.6 + 0.5 * R3.x); cL = vec2f(w, w * clamp(ch.y / ch.x, 0.5, 1.1)); }
      if (ch.z > 0.0) { let w = min(ch.z, 0.06) * (0.6 + 0.5 * R3.y); cR = vec2f(w, w * clamp(ch.w / ch.z, 0.5, 1.1)); }
      let big = (0.03 + 0.04 * R2.z) * hv;
      let bigc = vec2f(big, big * (0.55 + 0.5 * R2.w));
      if (R2.y < Y.b.w * 0.5) { cL = bigc; } else if (R2.y < Y.b.w) { cR = bigc; }
      let maxL = H * Y.h.z;
      cL = vec2f(min(cL.x, wN * 0.25), min(cL.y, maxL * 0.6)); cR = vec2f(min(cR.x, wN * 0.25), min(cR.y, maxL * 0.6));
      if (B.md.x != 0u) { cL = vec2f(wN * 0.08, 0.0); } if (B.md.y != 0u) { cR = vec2f(wN * 0.08, 0.0); }
      let chips = !fish && lod < 1.5;
      if (chips) {
        let a0 = cL.x / wN; let a1 = 1.0 - cR.x / wN;
        if (ax.x == 0.0) { ns = mix(a0, a1, ax.y); } else if (ax.y > 1.5) { ns = select(a1, a0, ax.x < 0.0); }
      }
      let s = clamp(mix(spM.x + gl, spM.y - gr, ns) / W, 0.0, 1.0);
      var yb: f32; var safe: f32;
      if (fish) { yb = min(rlFish(s, W), H * 0.95); safe = 0.0; }
      else {
        yb = mix(L4.x, L4.y, s) + P.z + P.w * (s - 0.5);
        if (lod < 1.5) {
          let wb = rlD(B.pb + 4u) * Y.d.x;
          let wi = clamp(s * 5.0 - 1.0, 0.0, 3.0); let i0 = min(u32(wi), 2u);
          yb += mix(wb[i0], wb[i0 + 1u], wi - f32(i0)) * (0.6 + 0.4 * Y.c.w);
          yb += rlN1(ns * wN * (14.0 + 4.0 * Y.c.w) + 3.0, B.seed) * (0.011 + 0.010 * Y.c.w);
          let xx = ns * wN;
          yb += max(1.0 - xx / cL.x, 0.0) * cL.y + max(1.0 - (wN - xx) / cR.x, 0.0) * cR.y;
        }
        yb = clamp(yb, -0.008, maxL);
        safe = L4.z + 0.012 + Y.c.w * 0.02;
        let xm = s * W;
        if (ch.x > 0.0 && xm < ch.x * 1.3) { safe += ch.y; }
        if (ch.z > 0.0 && W - xm < ch.z * 1.3) { safe += ch.w; }
        safe = min(safe, H * 0.55);
      }
      yb *= gm;
      let slipped = (B.aux & 1u) != 0u;
      let slip = select(0.0, H * (0.2 + 0.22 * R3.x) * gm, slipped);
      let ext = select(0.0, H * Y.h.x * gm + slip, (B.aux & 2u) != 0u);
      let yTop = B.py.y + ext;
      if (B.md.z != 0u) { yb = B.py.x; }
      yb = min(yb, yTop - 0.003);
      let bev = select(min(Y.b.y, (yTop - yb) * 0.3), 0.0, B.md.z == 1u);
      var y = yTop;
      if (ay.x < -0.5) { y = yb; if (ay.y > 1.5) { y += bev; } else if (ay.y > 0.5 && lod < 0.5) { y += bev * 0.25; } }
      else if (ay.x == 0.0) { y = select(mix(yb + bev, yTop, ay.y), clamp(H, yb + bev, yTop), fish); }
      let sp = rlSpan(B, y);
      var xa = sp.x + gl; var xb = max(sp.y - gr, xa);
      if (ext > 0.0 && ay.x > 0.5) { xa = sp.x - 0.001; xb = sp.y + 0.001; }
      let q = vec2f(mix(xa, xb, ns), y);
      let fy = q.y / H;
      let tiltZ = P.y * (q.x - W * 0.5) * clamp(1.1 - fy, 0.0, 1.1);
      z = rlSlateZ(q.y, H, T, zEnd) + tiltZ;
      if (fish && q.y > H) { z = zEnd * 0.3; }
      if (ay.x == 0.0 && !fish) { z += (rlR(B.seed, 40u) - 0.3) * Y.b.z * 2.0; }
      if (lod < 0.5 && ay.x < -0.5 && ay.y > 0.5 && ay.y < 1.5) { z -= bev * 0.6; }
      qp = q;
      var zRoot = 0.0;
      if (slipped) {
        let an = (R3.y * 2.0 - 1.0) * 0.09 * gm;
        let piv = vec2f(W * (0.3 + 0.4 * R3.z), H);
        let d = q - piv; let ca = cos(an); let sa = sin(an);
        qp = piv + vec2f(d.x * ca - d.y * sa, d.x * sa + d.y * ca) - vec2f(0.0, slip);
        // one straight slab: foot resting on the course below, head passing under the lip of the course above
        let Tm = 0.5 * (Y.a.x + Y.a.y);
        let foot = -slip;
        let zf = rlSlateZ(foot + H, H, Tm, zEnd) + T * 0.8;
        let zh = zEnd + Tm * 0.3;
        let slope = (zf - zh) / (H - foot);
        z = max(zf - slope * (qp.y - foot), 0.002) + tiltZ * 0.3;
        zRoot = select(0.0, max(rlSlateZ(qp.y + H, H, Tm, zEnd) - 0.006, 0.0), qp.y < 0.0);
      }
      var sk = 0.0;
      if ((skirtY && B.md.z != 1u) || (skirtX && select(B.md.y != 1u, B.md.x != 1u, ax.x < 0.0))) {
        z = zRoot; sk = 1.0;
        if (skirtY) { qp.y -= 0.002; } else { qp.x += ax.x * 0.001; }
      }
      z = max(z, 0.001) * g;
      lp = vec3f(q.x, q.y - slip, select(q.y - yb, 9.0, B.md.z == 1u));
      if (fish) { lp.z = rlD(B.pb + 5u).x + select(0.0, 4.0, B.md.z != 0u); }
      c4 = vec4f(sk, T, P.y, select(safe, -safe - 1.0, slipped));
      if ((B.aux & 2u) == 0u) { e2.x = -e2.x; }
      if (B.md.x != 0u || B.md.y != 0u) { e2.y = -e2.y; }
    }
  }

  let F = rlFrame(S, B.o + qp);
  let zz = z + 0.0004 + 0.00002 * distance(F.p, view.camPos.xyz);
  (*v).worldPos = F.p + F.n * zz;
  (*v).worldNormal = F.n; // engine weathering must see the same normal as on the base surface
  (*v).worldTangent = F.t;
  (*v).uv = B.o + qp;
  (*v).color = c4;
  (*v).extra = vec4f(e2, 0.0, 0.0);
  (*v).localPos = lp;
  (*v).user = vec2f(uid, g);
}
`;
}

// ------------------------------------------------------------------ surface
function surfaceWGSL(E) {
  const I = E.info;
  const blk = I.slateBlk ? /* wgsl */`
fn rl_block(p: vec2f, layer: u32) -> CBlk {
  let c = select(p, rlCtr, rlForce);
  var b = c_block(c, layer);
  b.lo += p - c;
  return b;
}` : '';
  const nb = E.hasBlk ? /* wgsl */`
struct RlN { o: vec2f, sz: vec2f, pb: u32 };
fn rlNb(uv: vec2f, Y: RlY) -> RlN {
  var N: RlN;
  let lp = uv / Y.d.x;
  let b = c_block(lp, u32(Y.d.y));
  N.o = (lp - b.lo) * Y.d.x; N.sz = b.sz * Y.d.x; N.pb = u32(Y.d.z) + b.id * ${PSTRIDE}u;
  return N;
}` : '';
  const snow = E.snow ? /* wgsl */`
var<private> rlSnowI: CIn;
var<private> rlSnowOn: bool = false;
var<private> rlSnowRoof: bool = false;
fn rl_snow(I: CIn, si: SurfaceInput, s: ptr<function, Surface>, roof: bool) { rlSnowI = I; rlSnowOn = true; rlSnowRoof = roof; }` : '';

  return blk + nb + snow + /* wgsl */`
fn rl_stoneA(a: vec4f) -> vec4f { rlA = a; return a; }
fn rl_slateA(a: vec4f) -> vec4f { return vec4f(0.5 + (a.xy - 0.5) * (1.0 - rlFlatN), a.z, a.w * rlAo); }
fn rl_slateB(a: vec4f) -> vec4f { return vec4f(a.x, max(a.y * (1.0 - rlClean), rlMortar), a.z, max(a.w, rlWear)); }

fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let S = rlSurf(u32(si.instParams.y + 0.5));
  let Y = rlStyle(S.style);
  let stone = Y.d.w < 0.5;
  let neg = si.user.x < -0.5;
  let bi = u32(select(si.user.x, -si.user.x - 1.0, neg) + 0.5);
  let g = si.user.y;
  let strength = max(rlD(0u).z, 1e-3);
  let kk = select(smoothstep(0.0, 0.6, g / strength), si.localPos.z, stone);
  let q = si.localPos.xy;
  let sz = abs(si.extra.xy);
  let C = si.color;
  let wuv = si.uv; var tuv = si.uv; var org = si.uv - q;
  let F = rlFrame(S, wuv);
  let px = si.dist * 2.0 * view.camFwd.w * view.viewport.w;
  let tune = rlD(4u); let tune2 = rlD(5u);
  rlPom = 1.0 - kk;

  var dl = si.localPos.z;
  var skirt = 0.0; var side = 1.0; var slip = 0.0;
  let fish = Y.c.x > 0.5;
  if (stone) {
    rlNK = mix(1.0, Y.c.z * tune.x, kk);
  } else {
    org = rlD(u32(rlD(2u).w) + bi * 3u + 1u).zw;
    rlForce = kk > 0.3;
    rlCtr = (org + sz * 0.5) / Y.d.x;
    var tq = q;
    if (neg) {
      rlMortar = 0.35 * kk; rlFlatN = 0.7 * kk;
      tq = vec2f(mix(0.2, 0.8, q.x / sz.x), mix(0.45, 0.9, clamp(q.y / sz.y, 0.0, 1.0))) * vec2f(sz.x, sz.y);
    } else {
      skirt = smoothstep(0.0, 0.04, C.x) * kk;
      var safe = C.w;
      if (C.w < -0.5) { safe = -C.w - 1.0; slip = 1.0; }
      if (fish) {
        let fl = rlFish(clamp(q.x / sz.x, 0.0, 1.0), sz.x);
        dl = select(max(q.y - fl * kk, 0.0), 1.0, dl > 2.0);
        safe = min(fl + 0.01, sz.y * 0.85);
      }
      if (si.extra.y > 0.0) { side = min(q.x, sz.x - q.x) - Y.b.x; }
      // keep the baked texture in place; fold back only where the slab leaves the clean area of its cell
      let top = sz.y - 0.008;
      if (slip > 0.0) { tq.y = safe + (top - safe) * clamp(dl / (sz.y * 1.5), 0.0, 1.0); }
      if (tq.y < safe) { tq.y = min(safe + (safe - tq.y), top); }
      if (tq.y > top) { tq.y = max(top - (tq.y - top), safe); }
      let far = smoothstep(0.003, 0.015, px);
      let ins = Y.h.y * max(mix(0.8, 0.3, far), skirt);
      tq.x = clamp(tq.x, ins, max(ins, sz.x - ins));
      rlClean = mix(0.85, tune2.w, far) * kk;
      rlFlatN = skirt * 0.7;
      rlWear = (1.0 - smoothstep(0.0, 0.02 + 0.03 * Y.c.w, dl)) * (0.2 + 0.6 * tnoise(wuv * 6.0).r) * kk;
      // joints between slates stay legible with distance
      let jw = max(Y.c.y * 0.6, px * 0.8);
      let joint = (1.0 - smoothstep(0.0, jw * 1.2, side)) * min(1.0, Y.c.y * 1.4 / jw);
      rlMortar = joint * mix(0.45, 0.8, far) * kk;
      rlAo = 1.0 - joint * mix(0.25, 0.35, far) * kk;
    }
    tuv = mix(wuv, org + tq, select(smoothstep(0.0, 0.5, kk), step(0.3, kk), neg || slip > 0.0));
  }

  var b = si;
  b.worldPos = F.p; b.uv = tuv;
  b.normal = F.n; b.tangent = vec4f(F.t, 1.0);
  b.instParams = vec4f(0.0); b.instOrigin = vec3f(0.0);
  b.footprint = px / sqrt(max(abs(dot(F.n, si.V)), 0.15));
${E.useVert ? /* wgsl */`  var vd: VertexData;
  vd.localPos = F.p; vd.worldPos = F.p; vd.localNormal = F.n; vd.worldNormal = F.n; vd.worldTangent = F.t;
  vd.model = mat4x4f(vec4f(1, 0, 0, 0), vec4f(0, 1, 0, 0), vec4f(0, 0, 1, 0), vec4f(0, 0, 0, 1));
  vd.uv = tuv; vd.color = rlD(S.idx + 4u); vd.extra = rlD(S.idx + 5u); vd.user = vec2f(S.facade, S.u2);
  rl_baseVertex(&vd);
  b.uv = vd.uv; b.color = vd.color; b.extra = vd.extra; b.localPos = vd.localPos; b.user = vd.user;` : /* wgsl */`  let ex0 = rlD(S.idx + 5u);
  b.color = rlD(S.idx + 4u); b.extra = vec4f(ex0.x, 0.0, 0.0, 0.0); b.localPos = ex0.yzw; b.user = vec2f(S.facade, S.u2);`}
  (*s).ao = b.extra.x; (*s).normal = F.n; (*s).albedo = si.mat.baseColor.rgb * b.color.rgb;
  rl_baseSurface(b, s);

  // ---------------- relief response
  let Lw = world.lightDir.xyz;
  let L = vec3f(dot(Lw, F.t), dot(Lw, F.b), dot(Lw, F.n));
  var gn = vec3f(0.0, 0.0, 1.0);
  var ao = 1.0; var shade = 1.0; var vis = 1.0; var bumpK = 1.0;
  let shK = tune.y * kk * (1.0 - smoothstep(12.0, 22.0, si.dist));

  if (stone) {
    ${I.stoneA ? 'let A = rlA;' : 'let A = rlTexA(Y, wuv, rlMip(Y, px * 1.5));'}
    let tl = C.xy; let gain = C.z; let h = C.w;
    let hb = A.b;
    let mask = smoothstep(0.12, 0.6, hb / max(Y.st.x, 0.05));
    let e2 = min(q, sz - q); let e = min(e2.x, e2.y);
    let ow = rlOwnW(e, sz, Y) * mask;
    var grad = tl * ow * 1.5;
    let avgG = Y.h.z / max(Y.st.x * Y.e.y, 1e-3);
    let ex = clamp((mix(avgG, clamp(gain, 0.7, 1.6), ow)) * Y.d.x - 1.0, -0.3, 1.0) * tune2.y * (1.0 - Y.b.w * 0.5);
    let nl = A.xy * 2.0 - 1.0;
    grad -= nl / max(sqrt(max(1.0 - dot(nl, nl), 0.0)), 0.5) * ex;
    if (Y.b.w > 0.0) {
      // chiselled arris for dressed stone
      let bev = max(Y.b.y, px * 2.0);
      if (e < bev * 1.6 + Y.b.x) {
        let cn = (tnoise(wuv * 0.9).rg - 0.5) * 2.4 + (tnoise(wuv * 3.1).g - 0.5) * 1.6;
        let ee = e2 - Y.b.x * 0.5 + cn * bev * 0.3;
        let w2 = (vec2f(1.0) - smoothstep(vec2f(0.0), vec2f(bev), ee)) * smoothstep(vec2f(-bev * 0.3), vec2f(0.0), ee);
        grad += sign(sz * 0.5 - q) * w2 * min(h / bev * 1.3, 1.1) * Y.b.w * tune2.z;
        shade += max(w2.x, w2.y) * 0.06 * Y.b.w * kk;
      }
    }
    if (neg) {
      let a = u32(rlD(2u).w) + bi * 3u;
      let b0 = rlD(a); let b1 = rlD(a + 1u); let fl = u32(rlD(a + 2u).y);
      let p4 = b0 - b1.zzzz; let py = b1.xy - b1.ww;
      let t = clamp((q.y - py.x) / max(py.y - py.x, 1e-5), 0.0, 1.0);
      let md = vec4u(fl & 3u, (fl >> 2u) & 3u, (fl >> 4u) & 3u, (fl >> 6u) & 3u);
      let d4 = select(vec4f(1e3), vec4f(q.x - mix(p4.x, p4.z, t), mix(p4.y, p4.w, t) - q.x, q.y - py.x, py.y - q.y), md == vec4u(2u));
      let f4 = vec4f(1.0) - smoothstep(vec4f(0.0), vec4f(Y.h.y), d4);
      grad += vec2f(f4.x - f4.y, f4.z - f4.w) * 1.2 * mask;
    }
    gn = normalize(vec3f(-grad * g, 1.0));
    let depthK = clamp(h / 0.04, 0.4, 1.5);
    let cav = (1.0 - mask) * depthK * kk;
    ao = 1.0 - cav * 0.15;
    shade *= 1.0 - cav * 0.03;

    // self shadowing: a few taps toward the light through the relief field
    if (L.z > 0.03 && shK > 0.02) {
      let l2 = max(length(L.xy), 1e-3); let dir = L.xy / l2; let rise = max(L.z / l2, 0.12);
      let para = Y.b.w;
      let tt = dot(tl, q - sz * 0.5) * mask;
      let h0 = min(mix(rlShape(hb, gain, Y), h * mask, para) + tt, Y.c.x);
      let reach = min((Y.a.y * 1.05 - h0) / rise, 0.22);
      let tx = select(q.x, sz.x - q.x, dir.x > 0.0) / max(abs(dir.x), 1e-4);
      let ty = select(q.y, sz.y - q.y, dir.y > 0.0) / max(abs(dir.y), 1e-4);
      let te = max(min(tx, ty), 0.0);
      // shadows matter in joints and along the border facing the light; open faces stay clean
      let wgt = max(1.0 - mask, 1.0 - smoothstep(reach * 0.5, reach + 0.02, te - Y.b.y));
      if (reach > 0.004 && wgt > 0.01) {
        var gN = avgG; var hN = Y.h.z;
        ${E.hasBlk ? `if (te < reach) {
          let N = rlNb(wuv + dir * (te + 0.03), Y);
          hN = rlStoneH(rlR4(rlSeed(N.o, S.seed)), N.sz, Y);
          gN = rlGain(hN, rlD(N.pb + 1u).x, Y);
        }` : ''}
        let sm = max(max(rlMip(Y, px * 1.5), rlMip(Y, Y.b.y * 0.35)), 1.0);
        var occ = 0.0;
        let n = i32(rlD(3u).x);
        let bias = 0.002 + h * 0.12 * mask;
        for (var i = 0; i < n; i++) {
          let f = (f32(i) + 0.6) / f32(n); let t = 0.005 + reach * f * f;
          let hs = rlTexA(Y, wuv + dir * t, sm + f).b;
          let far = t > te;
          let hz = min(mix(rlShape(hs, select(gain, gN, far), Y), select(h, hN, far) * rlMask(hs, Y), para) + select(tt, 0.0, far), Y.c.x);
          let d = (hz - h0 - bias) * g - t * rise;
          occ = max(occ, clamp(d / (0.004 + t * 0.15), 0.0, 1.0));
        }
        vis = 1.0 - occ * shK * wgt * mix(1.0, 0.7, Y.h.w);
      }
    }
  } else if (neg) {
    let under = 1.0 - smoothstep(sz.y - 0.12, sz.y, q.y);
    shade = mix(1.0, mix(0.45, 0.7, under), kk); ao = mix(1.0, 0.6, kk);
    vis = 1.0 - 0.5 * shK;
    (*s).roughness = mix((*s).roughness, 0.9, kk); (*s).specular *= 1.0 - 0.5 * kk;
  } else {
    let T = C.y; let tilt = C.z;
    let fy = q.y / sz.y;
    // the baked normal already carries part of the slab pitch
    var grad = vec2f(tilt * clamp(1.1 - fy, 0.0, 1.1), -max(T / sz.y - Y.h.w, 0.0)) * tune.z;
    let bw = max(Y.b.y * 1.8, px * 1.2);
    let near = 1.0 - smoothstep(0.004, 0.02, px);
    grad.y += (1.0 - smoothstep(0.0, bw, dl)) * 0.25 * near;
    gn = normalize(vec3f(-grad * g, 1.0));
    if (skirt > 0.0) {
      let onSide = dl > 0.004 && side < 0.01;
      let sd = select(vec2f(0.0, -1.0), vec2f(sign(q.x - sz.x * 0.5), 0.0), onSide);
      gn = normalize(mix(gn, normalize(vec3f(sd * 0.8, 1.0)), skirt));
      bumpK = 1.0 - skirt * 0.7;
    }
    // occlusion and shadow from the course above
    var cav = 0.0;
    if (si.extra.x > 0.0) {
      var dTop = sz.y - q.y;
      var Tabove = 0.5 * (Y.a.x + Y.a.y);
      var len = 0.0;
      if (L.z > 0.02 && shK > 0.02) { len = clamp(Y.a.y * g * max(L.y, 0.0) / max(L.z + L.y * T / sz.y, 0.06), 0.0, 0.25); }
      let zone = max(len, 0.03 + Y.a.y * 2.0) + 0.01 + px;
      if (dTop < zone) {
        var liftA = 0.012;
        if (fish) { liftA = rlFish(fract(q.x / sz.x - si.localPos.z), sz.x); }
        ${E.hasBlk ? `else if (si.dist < 26.0) {
          let N = rlNb(vec2f(wuv.x, org.y + sz.y + 0.03), Y);
          let P = rlSlateP(rlR4(rlSeed(N.o, S.seed)), Y);
          Tabove = P.x;
          liftA = clamp(rlBody(N.pb, P, Y, clamp((wuv.x - N.o.x) / N.sz.x, 0.0, 1.0)), -0.008, N.sz.y * Y.h.z);
        }` : ''}
        dTop += liftA * kk;
        let occTop = 1.0 - smoothstep(-0.005, 0.03 + Tabove * 2.0 + px, dTop);
        cav = occTop;
        ao = 1.0 - occTop * 0.35 * kk;
        shade = 1.0 - occTop * occTop * 0.3 * kk;
        if (len > 0.0005) {
          let l = len * Tabove / Y.a.y;
          let pen = 0.003 + l * 0.15 + px * 1.2;
          vis = 1.0 - (1.0 - smoothstep(l - pen, l + pen, dTop)) * shK * 0.85 * (1.0 - skirt) * min(1.0, l / (px * 1.5));
        }
      }
    }
    (*s).cavity = max((*s).cavity, cav * 0.6 * kk);
    let root = clamp(C.x, 0.0, 1.0) * kk;
    shade *= 1.0 - (skirt * 0.1 + root * 0.3) * (0.5 + 0.5 * near);
    ao *= 1.0 - skirt * 0.15 - root * 0.35;
  }

  let G = normalize(rlW(F, gn));
  let n0 = (*s).normal;
  let nz = dot(n0, F.n);
  var dn = (n0 - F.n * nz) * mix(1.0, bumpK, kk);
  ${I.stoneN || !E.reliefKind ? '' : 'if (stone) { dn *= mix(1.0, 1.6, kk) * rlNK; }'}
  (*s).normal = normalize(G * max(nz, 0.2) + dn - G * dot(dn, G));
  (*s).albedo *= mix(1.0, shade, tune.w);
  (*s).ao *= mix(1.0, ao, tune.w);
${E.snow ? `  if (rlSnowOn) {
    let a0 = luminance((*s).albedo);
    ${E.snowUV ? 'rlSnowI.uv = wuv;' : ''}
    c_snow(rlSnowI, b, s, rlSnowRoof);
    let cover = saturate1((luminance((*s).albedo) - a0) / max(0.8 - a0, 0.05));
    // snow softens the relief beneath it
    (*s).normal = normalize(mix((*s).normal, normalize(mix(F.n, G, 0.6) + vec3f(0.0, 0.3, 0.0)), cover * 0.25 * kk));
    (*s).ao = mix((*s).ao, 1.0, cover * 0.25 * kk);
    vis = mix(vis, 1.0, cover * 0.4);
  }` : ''}
  rlShadow = vis;
  rlLitN = normalize(mix(F.n, G, tune2.x * kk));

  let dbg = rlD(0u).w;
  if (dbg > 0.5) {
    if (dbg < 1.5) { (*s).albedo = rlR4(bi).xyz * 0.5; }
    else if (dbg < 2.5) { (*s).albedo = vec3f(0.5); (*s).roughness = 0.8; }
    else if (dbg < 3.5) { (*s).albedo = vec3f(0.0); (*s).emissive = vec3f(vis, kk, ao) * 0.5; }
    else if (dbg < 4.5) { let z = dot(si.worldPos - F.p, F.n); (*s).albedo = vec3f(0.0); (*s).emissive = vec3f(z * 10.0, fract(z * 100.0) * 0.3, 0.0); }
  }
}
`;
}

function shadeWGSL(E) {
  return /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  var l = si;
  l.normal = rlLitN;
  var o = defaultShade(l, s);
  let Lw = world.lightDir.xyz;
  let ndl = dot(s.normal, Lw);
  if (rlShadow < 0.98 && ndl > 0.0) {
    let gnl = dot(l.normal, Lw);
    let sh = sunShadow(l.worldPos, l.normal, l.fragCoord) * smoothstep(-0.05, 0.15, gnl);
    if (sh > 0.001) {
      // estimate the direct share of this pixel and remove the occluded part
      let H = normalize(Lw + l.V); let a = max(s.roughness * s.roughness, 0.05); let a2 = a * a;
      let nh = max(dot(s.normal, H), 0.0); let dd = nh * nh * (a2 - 1.0) + 1.0;
      let nv = max(dot(s.normal, l.V), 0.05);
      let f1 = 1.0 - max(dot(l.V, H), 0.0); let f5 = f1 * f1 * f1 * f1 * f1;
      let fr = 0.08 * s.specular + (1.0 - 0.08 * s.specular) * f5;
      let spec = (a2 / (PI * dd * dd)) * fr * 0.5 / max(ndl + nv, 0.2) * ndl;
      let diff = s.albedo / PI;
      let direct = world.lightColor.rgb * (diff * ndl + vec3f(spec)) * sh * mix(1.0, s.ao, 0.35);
      let amb = (diff + vec3f(0.02)) * ambientDiffuse(l.worldPos, s.normal, s.interior) * s.ao + vec3f(1e-4);
      let share = direct / (direct + amb);
      o = vec4f(o.rgb * (1.0 - share * (1.0 - rlShadow)), o.a);
    }
  }
  return o;
}
`;
}
