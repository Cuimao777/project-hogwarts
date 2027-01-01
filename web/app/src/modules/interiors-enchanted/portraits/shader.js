// Composites backdrop, sitters and props into an aged oil painting.
import { HEAD_WIN, BODY_WIN } from '../paint/baker.js';
import { PROP_WIN } from '../paint/model.js';

export const MAX_OCC = 3;
export const OCC_STRIDE = 8;   // vec4 per occupant
export const FRAME_HEAD = 4;
export const FRAME_STRIDE = FRAME_HEAD + MAX_OCC * OCC_STRIDE;
export const SIT_STRIDE = 6;

const v4 = (a) => `vec4f(${a.map((v) => v.toFixed(4)).join(', ')})`;

export const PORTRAIT_CODE = /* wgsl */`
@group(3) @binding(0) var enAtlas: texture_2d_array<f32>;
@group(3) @binding(1) var enCanvas: texture_2d<f32>;
@group(3) @binding(2) var<storage, read> enP: array<vec4f>;
@group(3) @binding(3) var<uniform> enCfg: vec4f; // x sitter base, y glow, z gain, w crackle

const EN_HEADW = ${v4(HEAD_WIN)};
const EN_BODYW = ${v4(BODY_WIN)};
const EN_PROPW = ${v4(PROP_WIN)};
const EN_FS = ${FRAME_STRIDE}u;
const EN_OS = ${OCC_STRIDE}u;

fn enToLin(c: vec3f) -> vec3f { return pow(max(c, vec3f(0)), vec3f(2.2)); }
fn enToGam(c: vec3f) -> vec3f { return pow(max(c, vec3f(0)), vec3f(1.0 / 2.2)); }
fn enRot(a: f32, p: vec2f) -> vec2f { let c = cos(a); let s = sin(a); return vec2f(c * p.x - s * p.y, s * p.x + c * p.y); }

// px = footprint in sprite-normalised units (fraction of sprite height)
fn enSpr(r: vec4f, layer: f32, uv: vec2f, px: f32) -> vec4f {
  if (any(uv < vec2f(0)) || any(uv > vec2f(1))) { return vec4f(0); }
  let texels = r.w * 2560.0;
  let lod = clamp(log2(max(px * texels, 1e-3)), 0.0, select(3.0, 5.0, texels > 300.0));
  let inset = vec2f(0.5 / 2048.0, 0.5 / 2560.0) * exp2(ceil(lod));
  return textureSampleLevel(enAtlas, linearClamp, clamp(r.xy + uv * r.zw, r.xy + inset, r.xy + r.zw - inset), i32(layer), lod);
}
fn enWin(w: vec4f, p: vec2f) -> vec2f { return vec2f((p.x - w.x) / w.z * 0.5 + 0.5, 0.5 - (p.y - w.y) / w.w * 0.5); }

fn enOver(dst: vec3f, src: vec4f) -> vec3f { return src.rgb + dst * (1.0 - src.a); }

// Returns the composited colour of one occupant over dst. q in canvas metres.
fn enOccupant(dst: vec3f, o: u32, q: vec2f, fp: f32, detail: bool) -> vec3f {
  let A = enP[o];        // x, y, scale, flip
  if (A.z <= 0.0) { return dst; }
  let L = enP[o + 3u];   // body layer, head layer, lean, tilt
  let T = enP[o + 4u];   // turn x, turn y, gaze x, gaze y
  let E = enP[o + 5u];   // lid, mouth, prop, prop amount
  let X = enP[o + 6u];   // sitter, alpha, prop wobble, prop layer
  let Y = enP[o + 7u];   // prop rect
  var p = (q - A.xy) / A.z;
  if (abs(p.x) > 5.0 || p.y > 4.0) { return dst; }
  p.x *= A.w;
  let px = fp / A.z;
  // lean about the hips
  let hip = vec2f(0, -7.0);
  p = enRot(-L.z * A.w, p - hip) + hip;
  var c = dst;
  let sb = u32(enCfg.x) + u32(X.x) * ${SIT_STRIDE}u;
  let S3 = enP[sb + 3u]; // iris, yaw
  let S2 = enP[sb + 2u]; // mouth xy, w, light side

  // body
  let br = enP[o + 1u];
  var bp = p;
  bp.x *= 1.0 - sin(world.time.x * 1.4 + X.x * 1.7) * 0.006 * smoothstep(-6.0, -2.5, p.y);
  let buv = enWin(EN_BODYW, bp);
  var body = enSpr(br, L.x, vec2f(buv.x, min(buv.y, 0.995)), px / (EN_BODYW.w * 2.0));
  if (buv.y > 1.0) { body *= vec4f(vec3f(max(0.3, 1.0 - (buv.y - 1.0) * 3.0)), 1.0); }

  // head
  let hr = enP[o + 2u];
  let neck = vec2f(0, -1.3);
  var hp = enRot(-L.w * A.w, p - neck - vec2f(T.x * A.w * 0.08, T.y * 0.06)) + neck;
  let hpx = px / (EN_HEADW.w * 2.0);
  // pseudo turn: slide the features across the skull
  let fc = (hp - vec2f(S3.w * 0.6, -0.2)) / vec2f(1.05, 1.35);
  let fw = exp(-dot(fc, fc) * 1.6);
  hp -= vec2f(T.x * A.w * 0.16, T.y * 0.12) * fw;

  // jaw drop
  let mo = E.y;
  let mrel = hp - S2.xy;
  var sp = hp;
  if (mo > 0.01 && mrel.y < 0.0) {
    let jw = exp(-mrel.x * mrel.x / 0.35) * smoothstep(-2.2, -0.3, mrel.y);
    sp.y += mo * 0.09 * jw * smoothstep(0.0, -0.05, mrel.y);
  }
  var head = enSpr(hr, L.y, enWin(EN_HEADW, sp), hpx);

  if (detail && head.a > 0.5 && abs(hp.y + 0.3) < 0.7) {
    var col = head.rgb / head.a;
    let aa = max(px * 0.8, 0.006);
    let S4 = enP[sb + 4u]; // eye openness, gaze bias, 0, 0
    for (var e = 0u; e < 2u; e++) {
      let ey = enP[sb + e]; // cx, cy, half w, open
      let sd = select(-1.0, 1.0, e == 1u);
      let d = hp - ey.xy;
      let ex = d.x / ey.z * sd; // +1 outer corner
      if (abs(ex) < 1.25 && abs(d.y) < 0.12) {
        let sh = saturate1(1.0 - ex * ex);
        let up = 0.056 * ey.w * pow(sh, 0.7) + 0.008 * ex;
        let lo = -0.040 * pow(sh, 0.8) + 0.008 * ex;
        let inside = smoothstep(-aa, aa, min(up - d.y, d.y - lo)) * step(abs(ex), 1.0);
        // local illumination estimated from the painted sclera
        let rf = enSpr(hr, L.y, enWin(EN_HEADW, ey.xy + vec2f(0, -0.005)), max(hpx, 0.004)).rgb;
        let lum = luminance(rf);
        let gz = vec2f(clamp(T.z * A.w + S4.y, -1.0, 1.0) * ey.z * 0.48, 0.006 + T.w * 0.018);
        let ic = (d - gz) / vec2f(mix(0.75, 1.0, saturate1(ey.z / 0.125)), 1.0);
        let ir = length(ic);
        let R = 0.056;
        let im = smoothstep(R + aa * 0.5, R - aa, ir);
        let lidSh = 0.45 + 0.55 * smoothstep(0.0, 0.045, up - d.y);
        var iris = enToGam(S3.rgb) * (lum * 1.9) * (0.55 + 0.7 * smoothstep(0.03, -0.045, ic.y)) * lidSh;
        iris *= mix(0.6, 1.0, smoothstep(R, R * 0.7, ir));
        iris = mix(iris, vec3f(0.03, 0.025, 0.02) + lum * 0.05, smoothstep(0.03 + aa * 0.5, 0.022 - aa * 0.5, ir));
        let cl = length(ic - vec2f(S2.w * 0.018, 0.018));
        iris += vec3f(0.9, 0.85, 0.75) * smoothstep(0.014 + aa * 0.5, 0.004, cl) * saturate1(lum * 2.2) * 0.7;
        col = mix(col, iris, im * inside * (1.0 - smoothstep(0.05, 0.12, px)));
        // eyelids
        let lid = E.x;
        if (lid > 0.01) {
          let edge = mix(up + 0.004, lo + 0.012 * sh, lid);
          let cover = smoothstep(-aa, aa, d.y - edge) * smoothstep(up + 0.03, up + 0.005, d.y) * smoothstep(1.2, 0.95, abs(ex));
          let skin = enSpr(hr, L.y, enWin(EN_HEADW, vec2f(hp.x, ey.y - 0.13)), max(hpx, 0.006)).rgb;
          let lidc = skin * (0.78 + 0.25 * smoothstep(edge, up + 0.02, d.y));
          col = mix(col, lidc, cover);
          let lash = exp(-(d.y - edge) * (d.y - edge) / (max(0.011, aa * 0.7) * max(0.011, aa * 0.7))) * smoothstep(1.15, 0.8, abs(ex)) * smoothstep(0.02, 0.2, lid);
          col = mix(col, skin * vec3f(0.32, 0.25, 0.23), lash * 0.85);
        }
      }
    }
    if (mo > 0.01) {
      let mx = mrel.x / (S2.z * 0.8);
      let open = mo * 0.085 * sqrt(saturate1(1.0 - mx * mx));
      let mm = smoothstep(-aa, aa, min(0.008 - mrel.y, mrel.y + open)) * step(abs(mx), 1.0);
      let rf = luminance(enSpr(hr, L.y, enWin(EN_HEADW, S2.xy + vec2f(0, 0.0)), max(hpx, 0.01)).rgb);
      var mc = vec3f(0.16, 0.06, 0.05) * (0.4 + rf * 1.5);
      mc = mix(mc, vec3f(0.75, 0.68, 0.58) * (0.3 + rf * 1.6), smoothstep(-0.03, -0.012, mrel.y) * 0.6 * step(0.3, mo));
      col = mix(col, mc, mm * 0.9);
    }
    head = vec4f(col * head.a, head.a);
  }

  // soft contact shadow of the head on the chest
  if (detail && body.a > 0.1 && head.a < 0.9 && p.y > -3.4) {
    let shd = enSpr(hr, L.y, enWin(EN_HEADW, hp + vec2f(S2.w * 0.25, 0.3)), 0.03).a;
    body = vec4f(body.rgb * (1.0 - 0.45 * shd), body.a);
  }
  c = enOver(c, body);
  c = enOver(c, head);
  if (E.w > 0.01) {
    var pp = p - vec2f(0, (E.w - 1.0) * 3.0);
    if (E.z < 0.0) { pp.x = -pp.x; }
    pp = enRot(X.z, pp - vec2f(2.0, -5.0)) + vec2f(2.0, -5.0);
    var pr = enSpr(Y, X.w, enWin(EN_PROPW, pp), px / (EN_PROPW.w * 2.0));
    c = enOver(c, pr * saturate1(E.w * 2.0));
  }
  return mix(dst, c, X.y);
}

fn enEdge(q: vec2f, h: vec2f, shape: f32) -> f32 { // distance inside the canvas edge (m)
  let a = abs(q);
  if (shape > 0.5 && shape < 1.5) { return (1.0 - length(q / h)) * min(h.x, h.y); }
  var d = min(h.x - a.x, h.y - a.y);
  if (shape > 1.5 && shape < 2.5) { let cy = h.y - h.x; if (q.y > cy) { d = min(d, h.x - length(vec2f(q.x, q.y - cy))); } }
  if (shape > 2.5 && shape < 3.5) { let R = h.x * 1.9; let cx = R - h.x; let cy = h.y - sqrt(R * R - cx * cx); if (q.y > cy) { d = min(d, R - length(vec2f(a.x + cx, q.y - cy))); } }
  if (shape > 3.5) { let c = h.x * 0.54; d = min(d, ((h.x + h.y - c) - (a.x + a.y)) * 0.7071); }
  return d;
}
`;

export const PORTRAIT_SURFACE = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let o = u32(si.user.x + 0.5) * EN_FS;
  let F0 = enP[o];       // half w, half h, seed, shape
  let F1 = enP[o + 1u];  // bg rect
  let F2 = enP[o + 2u];  // bg layer, age, count, varnish
  let F3 = enP[o + 3u];  // tint, glow
  let q = si.uv;
  let fp = si.footprint;
  let uv = vec2f(q.x / F0.x * 0.5 + 0.5, 0.5 - q.y / F0.y * 0.5);
  var c = enSpr(F1, F2.x, clamp(uv, vec2f(0), vec2f(1)), fp / (F0.y * 2.0)).rgb;
  let n = u32(F2.z);
  let detail = fp < 0.012;
  for (var i = 0u; i < n; i++) { c = enOccupant(c, o + ${FRAME_HEAD}u + i * EN_OS, q, fp, detail); }

  // canvas-space surface: brush relief, craquelure, grime
  let cuv = q * 1.1 + vec2f(F0.z * 0.37, F0.z * 0.71);
  let lod = max(log2(max(fp * 1.1 * 1024.0, 1e-3)), 0.0);
  let T = textureSampleLevel(enCanvas, linearRepeat, cuv, lod);
  let T2 = textureSampleLevel(enCanvas, linearRepeat, cuv * 0.43 + 0.31, max(lod - 1.2, 0.0));
  let age = F2.y;
  let lum = luminance(c);
  let crack = max(T.z, T2.z * 0.7) * age * enCfg.w;
  c *= 1.0 - crack * (0.12 + 0.3 * lum);
  let g = (T.xy * 2.0 - 1.0);
  c *= 1.0 + (g.x - g.y) * 0.07 * (0.3 + lum);
  // vignette and frame shadow
  let ed = enEdge(q, F0.xy, F0.w);
  let vg = length(q / F0.xy);
  c *= mix(1.0, 0.62, smoothstep(0.55, 1.45, vg));
  let inner = smoothstep(0.0, 0.07, ed);
  c *= 0.55 + 0.45 * inner;
  var lin = enToLin(c) * F3.rgb * enCfg.z;
  // yellowed varnish and accumulated grime
  let grime = (T2.w - 0.5);
  lin *= mix(vec3f(1.0), vec3f(1.0, 0.86, 0.60), age * 0.55 + grime * 0.3);
  lin = lin * (1.0 - grime * 0.25 * age) + vec3f(0.006, 0.004, 0.002) * age;
  (*s).albedo = lin;
  (*s).normal = perturbNormal(si, g * 0.10 * (0.4 + lum));
  (*s).roughness = clamp(0.42 + F2.w * 0.2 + grime * 0.2 + crack * 0.2, 0.2, 0.9);
  (*s).specular = 0.3;
  (*s).ao = 0.5 + 0.5 * inner;
  (*s).interior = 1.0;
  (*s).emissive = lin * (enCfg.y + F3.w);
}`;

export const PORTRAIT_SHADE = /* wgsl */`
fn customShade(si: SurfaceInput, s: Surface) -> vec4f {
  var c = shadeSurface(si, s);
  // gentle sheen of varnish catching the room
  let R = reflect(-si.V, s.normal);
  let nv = max(dot(s.normal, si.V), 0.0);
  let fr = 0.03 + 0.5 * pow(1.0 - nv, 5.0);
  let amb = ambientDiffuse(si.worldPos, si.normal, 1.0);
  let band = smoothstep(0.1, 0.5, R.y) * (0.6 + 0.4 * sin(R.x * 5.0 + R.z * 4.0));
  c += amb * fr * band * 0.6 * (1.0 - s.roughness);
  return vec4f(applyFog(c, si.worldPos), 1.0);
}`;
