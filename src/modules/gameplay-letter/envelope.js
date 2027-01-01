// The sealed envelope and the folded letter inside it.
import { Geo } from './geo.js';
import { FRAME, LIGHTING, VERT_IN } from './common.js';
import { INK_W, INK_H, R_LETTER, R_ENV, R_SEAL, Ink } from './ink.js';
import { M, PI, TAU, lerp, clamp, sat, smooth, ease, noise2, rng, m4 } from './util.js';

export const EW = 0.17, EH = 0.12;          // envelope
export const LW = 0.30, LH = 0.21;          // letter
const FLAP = 0.050;                          // flap depth from the top edge
const TH = 0.0032;                           // half thickness of the envelope
const SEAL_R = 0.0155;
const f = (x) => x.toFixed(5);
const rect = (r) => `vec4f(${f(r[0] / INK_W)}, ${f(r[1] / INK_H)}, ${f(r[2] / INK_W)}, ${f(r[3] / INK_H)})`;

// kinds: 0 envelope body (front), 1 envelope plain, 2 flap, 3 wax, 4 letter (aux.z = 1 on the back skin that gives it thickness)
// Envelope obj: c = glow, wet, sealGlow, dissolve ; d = selfLight rgb, w
// Letter obj:   c = fold1, fold2, glow, curl ; d = selfLight rgb, lantern flicker
// F.glow is shared; writing progress lives in F.ink (4 lines)
const SHADER = FRAME + VERT_IN + LIGHTING + /* wgsl */`
const RL = ${rect(R_LETTER)};
const RE = ${rect(R_ENV)};
const RS = ${rect(R_SEAL)};
const LW = ${f(LW)}; const LH = ${f(LH)};
struct VO {
  @builtin(position) @invariant clip: vec4f,
  @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec3f,
  @location(4) @interpolate(flat) kind: u32, @location(5) aux: vec4f, @location(6) lp: vec3f,
  @location(7) @interpolate(flat) inst: u32, @location(8) ao: f32,
};


// Bend a strip of length r about a hinge. The free end lags while the fold is moving.
fn hinge(r: f32, len: f32, a: f32, lag: f32) -> vec2f {
  let A = a * 3.14159;
  let mid = sin(saturate(a) * 3.14159);
  let k = lag * mid / len;           // extra curvature along the strip
  let a0 = A - 0.5 * lag * mid * 0.6;
  if (abs(k) < 0.05) { return vec2f(r * cos(A), r * sin(A)); }
  let a1 = a0 + k * r;
  return vec2f((sin(a1) - sin(a0)) / k, (cos(a0) - cos(a1)) / k);
}
// Resting shape of the open sheet. Mirrored in sheetZ() below.
fn sheetZ(q: vec2f, curl: f32, t: f32) -> f32 {
  let x = q.x / (LW * 0.5); let y = q.y / (LH * 0.5);
  let cx = abs(x); let cy = abs(y);
  // held loosely: a broad bow across the width and a softer one down the height
  var z = 0.026 * x * x - 0.009 + 0.010 * y * y;
  // the two halves still remember the fold, each panel bellying a little
  z += 0.0035 * sin(cx * 3.14159) * (0.6 + 0.4 * cos(y * 2.0));
  z -= 0.004 * exp(-cy * 5.0) * (1.0 - 0.5 * cx);
  // a slow diagonal twist and corners that curl on their own
  z += 0.008 * x * y;
  let c1 = max(x + y - 1.1, 0.0); let c2 = max(-x - y - 1.2, 0.0); let c3 = max(x - y - 1.3, 0.0);
  z += 0.03 * c1 * c1 + 0.024 * c2 * c2 - 0.016 * c3 * c3;
  // gentle undulation of old paper, breathing in the air
  z += 0.0022 * sin(q.x * 23.0 + q.y * 17.0 + 1.0) + 0.0014 * sin(q.x * 41.0 - q.y * 29.0);
  z += 0.0018 * sin(q.x * 14.0 + q.y * 11.0 + t * 1.1) * (0.3 + cx);
  return z * curl;
}
// Quarter fold. The top-left quadrant stays; the right half folds over it, then the bottom half.
fn foldP(q: vec2f, a1: f32, a2: f32, curl: f32, t: f32) -> vec3f {
  var p = vec3f(q, 0.0);
  let open = 1.0 - max(a1, a2);
  let cx = abs(q.x) / (LW * 0.5); let cy = abs(q.y) / (LH * 0.5);
  p.z += open * open * sheetZ(q, curl, t);
  p.z += open * (0.0010 * exp(-cx * 9.0) + 0.0016 * exp(-cy * 7.0));
  // fold 1 about x = 0
  if (q.x > 0.0) {
    let bend = smoothstep(0.0, 0.02, q.x);
    let h = hinge(q.x, LW * 0.5, a1, -1.1 + q.y * 3.0);
    let aa = a1 * 3.14159;
    p = vec3f(h.x, p.y, p.z * cos(aa) + h.y + 0.0009 * a1 * bend);
  }
  // fold 2 about y = 0
  if (q.y < 0.0) {
    let a = a2 * 3.14159;
    let r = -p.y;
    let z0 = p.z - 0.0016 * a2;
    let h = hinge(r, LH * 0.5, a2, -1.4 + q.x * 3.0);
    p = vec3f(p.x, -h.x + z0 * sin(a), h.y + z0 * cos(a) + 0.0016 * a2);
  }
  // keep the visible packet centred
  p.x += LW * 0.25 * a1; p.y -= LH * 0.25 * a2;
  return p;
}

// Distance inside the deckled outline, in metres.
fn deckle(q: vec2f, skin: f32) -> f32 {
  let h = vec2f(LW, LH) * 0.5;
  let a = abs(q);
  // rounded, worn corners
  let rc = 0.008;
  let d2 = a - (h - rc);
  let d = -(length(max(d2, vec2f(0.0))) + min(max(d2.x, d2.y), 0.0) - rc);
  if (d > 0.012) { return d; }
  let s = q + skin * 0.0007;
  let n1 = vn2(s * 35.0);
  let n2 = vn2(s * 260.0 + 7.0);
  let n3 = vn2(s * 900.0 + 3.0);
  let n4 = vn2(s * 2400.0);
  return d - (0.0010 + n1 * 0.0018 + n2 * 0.0008 + n3 * 0.00045 + n4 * 0.00035) + skin * 0.00025;
}

@vertex fn vs(v: VIn) -> VO {
  let o = objs[v.inst];
  var lp = v.pos; var ln = v.nrm;
  let k = v.mat.x;
  if (k == 4u) {
    let e = 0.004;
    lp = foldP(v.pos.xy, o.c.x, o.c.y, o.c.w, F.time.y);
    let dy = select(-e, e, v.pos.y > 0.0);
    let px = foldP(v.pos.xy + vec2f(select(e, -e, v.pos.x <= 0.0), 0.0), o.c.x, o.c.y, o.c.w, F.time.y) - lp;
    let py = foldP(v.pos.xy + vec2f(0.0, dy), o.c.x, o.c.y, o.c.w, F.time.y) - lp;
    ln = normalize(cross(px * select(1.0, -1.0, v.pos.x <= 0.0), py * sign(dy)));
    // the back skin sits a little behind, giving the sheet body
    let th = 0.0007 * (0.4 + 0.6 * (1.0 - max(o.c.x, o.c.y)));
    lp -= ln * th * v.aux.z;
  } else if (o.a.x >= 0.0) {
    let m = skinM(v, u32(o.a.x)); lp = (m * vec4f(lp, 1.0)).xyz; ln = (m * vec4f(ln, 0.0)).xyz;
  }
  var r: VO;
  let wp = (o.m * vec4f(lp, 1.0)).xyz;
  r.p = wp; r.n = normalize((o.m * vec4f(ln, 0.0)).xyz); r.uv = v.uv; r.col = v.col.rgb * v.col.rgb; r.kind = k; r.aux = v.aux; r.lp = v.pos; r.inst = v.inst;
  r.ao = f32(v.mat.w) / 255.0;
  r.clip = F.vp * vec4f(wp, 1.0);
  return r;
}

fn gone(i: VO) -> f32 {
  let o = objs[i.inst];
  if (i.kind == 4u && deckle(i.lp.xy, i.aux.z) < 0.0) { return -1.0; }
  if (o.a.w >= 0.999) { return 1.0; }
  return nz(i.lp.xy * 6.0).g * 0.8 + 0.1 - (1.0 - o.a.w);
}
@fragment fn fsCut(i: VO) { if (gone(i) < 0.0) { discard; } }
@fragment fn fsPre(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  if (gone(i) < 0.0) { discard; }
  var n = normalize(i.n); if (!ff) { n = -n; }
  return vec4f(worldN(n), 0.9);
}

fn bumpN(n: vec3f, p: vec3f, uv: vec2f, g: vec2f) -> vec3f {
  let dp1 = dpdx(p); let dp2 = dpdy(p); let du1 = dpdx(uv); let du2 = dpdy(uv);
  let c2 = cross(dp2, n); let c1 = cross(n, dp1);
  let T = c2 * du1.x + c1 * du2.x; let B = c2 * du1.y + c1 * du2.y;
  let inv = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return normalize(n + (T * g.x + B * g.y) * inv);
}
fn lineProg(id: f32) -> f32 {
  let k = i32(id * 255.0 / 50.0 + 0.5);
  if (k == 1) { return F.ink.x; } if (k == 2) { return F.ink.y; } if (k == 3) { return F.ink.z; } if (k == 4) { return F.ink.w; }
  return 2.0;
}

@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let o = objs[i.inst];
  let k = i.kind;
  var n = normalize(i.n); if (!ff) { n = -n; }
  let V = normalize(F.cam.xyz - i.p);
  let tuv = i.lp.xy * 5.0 + f32(k) * 0.37;
  let ta = textureSample(matA, sRep, tuv, 8);
  let tb = textureSample(matB, sRep, tuv, 8);
  let fine = textureSample(matA, sRep, i.lp.xy * 23.0, 0);
  var r = RE; if (k == 4u) { r = RL; } if (k == 3u) { r = RS; }
  var wuv = i.uv;
  if (k == 4u) {
    // the hand is never perfectly steady
    wuv += (vec2f(vn2(i.lp.xy * 90.0), vn2(i.lp.xy * 90.0 + 11.0)) - 0.5) * 0.0022 + (vec2f(vn2(i.lp.xy * 700.0), vn2(i.lp.xy * 700.0 + 5.0)) - 0.5) * 0.0007;
  }
  let iuv = r.xy + clamp(wuv, vec2f(0.001), vec2f(0.999)) * r.zw;
  let ink = textureSample(inkT, sClp, iuv);
  let inkB = textureSampleLevel(inkT, sClp, iuv, 2.5);
  let px = vec2f(1.5 / ${INK_W}.0, 0.0);
  let hx = textureSampleLevel(inkT, sClp, iuv + px.xy, 1.0).a - textureSampleLevel(inkT, sClp, iuv - px.xy, 1.0).a;
  let hy = textureSampleLevel(inkT, sClp, iuv + px.yx, 1.0).a - textureSampleLevel(inkT, sClp, iuv - px.yx, 1.0).a;
  // id and time from the nearest texel to avoid blending ids
  let dim = vec2f(textureDimensions(inkT));
  var raw = textureLoad(inkT, vec2i(iuv * dim), 0);
  if (raw.b < 0.1 && k == 4u) { raw = textureLoad(inkT, vec2i(iuv * dim / 4.0), 2); }
  var bg = (tb.xy * 2.0 - 1.0) * 0.35;
  var dk = 1.0;
  if (k == 4u) {
    dk = deckle(i.lp.xy, i.aux.z);
    // broad cockling of the sheet and a bevel where it thins toward the deckle
    let cq = i.lp.xy * 16.0;
    let c0 = vn2(cq); let gx = vn2(cq + vec2f(0.1, 0.0)) - c0; let gy = vn2(cq + vec2f(0.0, 0.1)) - c0;
    let out2 = normalize(i.lp.xy / vec2f(LW, LH) * pow(abs(i.lp.xy / vec2f(LW, LH)) * 2.0, vec2f(6.0)) + 1e-6);
    let bev = 1.0 - smoothstep(0.0, 0.0025, dk);
    bg = bg * 1.3 - vec2f(gx, gy) * 1.6 + out2 * bev * 0.8;
    // soft shoulders either side of each crease
    bg += vec2f(sign(i.lp.x) * exp(-abs(i.lp.x) * 250.0) * 0.12, sign(i.lp.y) * exp(-abs(i.lp.y) * 200.0) * 0.18);
  }
  let bn = bumpN(n, i.p, tuv, bg);
  let sn = bumpN(n, i.p, i.uv, -vec2f(hx, hy) * 2.5);
  let g0 = gone(i);
  if (g0 < 0.0) { discard; }

  var s = surf0(i.col, n); gHero = true;
  if (o.b.z >= 0.0) { s.outK = o.b.z; }
  s.ao = i.ao;
  let gold = vec3f(1.0, 0.66, 0.28);
  var glow = o.c.x; var wet = o.c.y;
  if (k == 4u) { glow = o.c.z; wet = 0.0; }

  if (k == 3u) {
    // sealing wax
    let relief = select(0.0, ink.a, i.aux.x > 0.5);
    s.alb = i.col * (0.85 + 0.3 * fine.g) * (1.0 + relief * 0.8);
    if (i.aux.x > 0.5) { s.N = sn; }
    s.rough = 0.32 + 0.2 * fine.b - relief * 0.1; s.spec = 0.6; s.wrap = 0.5; s.trans = 0.4;
    s.ao *= 0.75 + 0.25 * saturate(i.aux.y + relief);
    s.emis = gold * relief * o.c.z * 1.5 + vec3f(1.0, 0.3, 0.1) * o.c.z * 0.08;
  } else {
    var alb = i.col * ta.rgb * 2.0;
    alb *= 0.94 + 0.12 * fine.b;
    // age: browned, irregular edges
    var edge = i.aux.x; // 0 at the rim .. 1 inside
    let en = nz(i.lp.xy * 9.0 + 0.3).g;
    let age = 1.0 - smoothstep(0.0, 0.35 + en * 0.5, edge);
    alb = mix(alb, alb * vec3f(0.62, 0.46, 0.30), age * 0.75);
    let stain = smoothstep(0.55, 0.75, nz(i.lp.xy * 3.0 + 1.7).r);
    alb *= mix(vec3f(1.0), vec3f(0.86, 0.78, 0.66), stain * 0.6);
    s.N = bn; s.rough = 0.72; s.spec = 0.3; s.trans = 0.55; s.wrap = 0.25;

    var cov = 0.0; var fresh = 0.0;
    var inkCol = vec3f(0.035, 0.022, 0.016);
    if (k == 0u && ff) {
      cov = ink.r;
      // damp has softened the ink in places
      cov = max(cov, inkB.r * 0.25 * wet);
    }
    if (k == 4u) {
      let q = i.lp.xy;
      // creases
      let cr = exp(-abs(q.y) * 700.0) * 0.5 + exp(-abs(q.x) * 1000.0) * 0.2;
      alb *= 1.0 - cr * 0.22;
      // fibres in the thinned deckle
      let thin = 1.0 - smoothstep(0.0, 0.004, dk + (fine.b - 0.5) * 0.003);
      let fibre = vn2(q * vec2f(1800.0, 500.0)) * 0.5 + vn2(q * vec2f(500.0, 1800.0)) * 0.5;
      alb = mix(alb, alb * (0.85 + 0.35 * fibre), thin);
      s.trans += thin * 0.8;
      if (i.aux.z > 0.5) { alb *= 0.72; }
      if (ff && i.aux.z < 0.5) {
        alb = mix(alb, vec3f(0.42, 0.28, 0.12), ink.a * 0.55);
        if (raw.b > 0.1) {
          let pr = lineProg(raw.b) * 1.06 - 0.02;
          let d = pr - raw.g;
          // a quill runs dry between dips; ink pools where strokes are heavy and feathers at the edges
          let dip = fract(raw.g * 3.1 + 0.15 + raw.b * 0.37);
          let load = mix(1.04, 0.86, smoothstep(0.1, 1.0, dip)) * (0.92 + 0.16 * vn2(q * 45.0));
          let feather = inkB.r * 0.16 * (0.5 + fine.b);
          let body = smoothstep(0.15, 0.85, ink.r + (fine.b - 0.5) * 0.35 * (1.0 - ink.r * 0.5));
          let pool = smoothstep(0.35, 0.8, inkB.r);
          cov = max(body * load * mix(0.93, 1.08, pool), feather) * smoothstep(0.0, 0.012, d);
          inkCol = mix(vec3f(0.075, 0.036, 0.018), vec3f(0.02, 0.012, 0.009), saturate(pool * 0.7 + (load - 0.85) * 3.0));
          fresh = (1.0 - smoothstep(0.0, 0.10, d)) * step(0.0, d) * step(pr, 1.05);
          s.emis += gold * (ink.r * 0.9 + inkB.r * 0.35) * fresh * fresh;
          s.emis += gold * inkB.r * 0.25 * smoothstep(0.0, 0.05, d) * (1.0 - smoothstep(0.05, 0.5, d)) * step(pr, 1.3);
        }
      } else {
        cov = inkB.r * 0.06 * step(0.5, F.ink.x);
      }
    }
    // ink sits unevenly in the fibres
    let grain = 0.82 + 0.25 * fine.g + 0.1 * (ta.a - 0.5);
    cov = saturate(cov * grain * 1.08);
    alb = mix(alb, inkCol * (0.8 + 0.6 * fine.r), cov * 0.94);
    s.rough = mix(s.rough, mix(0.5, 0.2, fresh), cov);
    s.trans *= 1.0 - cov * 0.8;
    // rain spots
    if (wet > 0.0) {
      let q = i.lp.xy * 45.0; let id = floor(q); let rr = h22(id + 3.0);
      let dd = length(fract(q) - 0.5 - (rr - 0.5) * 0.4) + (fine.b - 0.5) * 0.08;
      let rad = 0.08 + 0.2 * rr.x;
      let on = step(0.72, h2(id + 9.0));
      let sp = (1.0 - smoothstep(rad * 0.6, rad, dd)) * on * wet;
      let tide = (1.0 - smoothstep(0.0, 0.03, abs(dd - rad))) * on * wet;
      alb *= mix(vec3f(1.0), vec3f(0.84, 0.79, 0.72), sp) * (1.0 - tide * 0.12);
      s.rough = mix(s.rough, 0.4, sp);
    }
    s.alb = alb;
    // light leaking from within
    s.emis += gold * alb * glow * (0.12 + 0.9 * i.aux.y * i.aux.y) * (0.6 + 0.8 * en) * (1.0 - cov * 0.9);
    s.emis += gold * cov * glow * 0.10;
  }
  if (o.a.w < 0.999) { s.emis += gold * (1.0 - smoothstep(0.0, 0.08, g0)) * 3.0; }
  var c = shade(s, i.p, V, i.clip.xy);
  // a gentle reading light that belongs to the page itself
  if (k == 4u) {
    // lantern light falling from the upper left, warm at its heart and deepening to amber at the far corner
    let X = normalize(o.m[0].xyz); let Y = normalize(o.m[1].xyz); let Z = normalize(o.m[2].xyz);
    let src = o.m[3].xyz - X * 0.13 + Y * 0.10 + Z * 0.13;
    let toL = src - i.p; let dl = length(toL); let L = toL / dl;
    let fall = 1.5 * exp(-max(dl - 0.13, 0.0) * 6.5);
    let ndl = saturate((dot(s.N, L) + 0.35) / 1.35);
    let e = min(fall, 1.6) * (0.3 + 1.0 * ndl) * o.d.w;
    let tint = mix(vec3f(1.0, 0.70, 0.48), vec3f(1.08, 1.02, 0.94), saturate(e * 0.8));
    c = c * 0.6 + s.alb * o.d.rgb * tint * (0.36 + 0.95 * e);
    // cool night on the faces turned away, and light seeping through the thin rim
    c += s.alb * vec3f(0.05, 0.065, 0.10) * saturate(1.0 - ndl) * (0.5 + 0.5 * s.N.y);
    c += s.alb * vec3f(1.0, 0.6, 0.3) * (1.0 - smoothstep(0.0, 0.002, dk)) * 0.06 * e;
  } else {
    let pool = 1.0 - 0.22 * smoothstep(0.2, 0.75, length((i.uv - vec2f(0.42, 0.45)) * vec2f(1.2, 1.0)));
    c += s.alb * o.d.rgb * pool * (0.6 + 0.45 * saturate(dot(s.N, normalize(V + vec3f(-0.4, 0.6, 0.0)))));
  }
  return outCol(c);
}
`;

function flapY(u) { const a = Math.abs(u); const d = FLAP * (1 - a * a * 0.2) * Math.pow(1 - Math.pow(a, 1.6), 0.9); return EH / 2 - Math.max(0.006, d + 0.004); }

function buildEnvelope() {
  const g = new Geo(8000), R = rng(12);
  const PARCH = [0.62, 0.50, 0.33];
  const hw = EW / 2, hh = EH / 2;
  const bulge = (x, y) => 0.0018 * Math.max(0, 1 - (x / hw) ** 2) * Math.max(0, 1 - (y / hh) ** 2);
  const wobble = (x, y) => noise2(x * 40, y * 40, 3) * 0.0006;
  const edgeOf = (x, y) => sat(Math.min(hw - Math.abs(x), hh - Math.abs(y)) / 0.03);
  const uvOf = (x, y) => [x / EW + 0.5, 0.5 - y / EH];
  // slightly worn corners
  const shape = (x, y) => { const cx = Math.abs(x) / hw, cy = Math.abs(y) / hh; const k = Math.max(0, cx + cy - 1.93) * 0.25; const j = noise2(x * 90 + 3, y * 90, 8) * 0.0007 * Math.max(smooth(0.9, 1, cx), smooth(0.9, 1, cy)); return [x * (1 - k) + j, y * (1 - k) + j]; };

  g.bone(0);
  // back
  g.mat(1, PARCH.map((c) => c * 0.92), 0.7);
  g.patch(24, 16, (u, v) => { const [x, y] = shape(lerp(hw, -hw, u), lerp(-hh, hh, v)); return [x, y, -TH - bulge(x, y) + wobble(x, y)]; }, { uv: (u, v, p) => uvOf(p[0], p[1]), attr: (g, u, v, p) => g.aux(edgeOf(p[0], p[1]), 0, 0, 0) });
  // front pocket: top edge dips in the middle
  const pocketTop = (x) => hh - 0.004 - 0.022 * (1 - (x / hw) ** 2);
  g.mat(0, PARCH, 0.7);
  g.patch(32, 20, (u, v) => { let x = lerp(-hw, hw, u); let y = lerp(-hh, pocketTop(x), v); [x, y] = shape(x, y); return [x, y, TH + bulge(x, y) + wobble(x, y)]; },
    { uv: (u, v, p) => uvOf(p[0], p[1]), attr: (g, u, v, p) => g.aux(Math.min(edgeOf(p[0], p[1]), sat((pocketTop(p[0]) - p[1]) / 0.03) + 0.3), smooth(0.8, 1, v) * 0.8, 0, 0) });
  // edges
  g.mat(1, PARCH.map((c) => c * 0.8), 0.7); g.aux(0, 0.3, 0, 0);
  const rim = (pts) => g.patch(pts.length - 1, 1, (u, v) => { const p = pts[Math.round(u * (pts.length - 1))]; return [p[0], p[1], lerp(-TH, TH, v)]; });
  const seg = (a, b, n = 12) => Array.from({ length: n + 1 }, (_, i) => shape(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)));
  rim(seg([-hw, -hh], [hw, -hh])); rim(seg([hw, -hh], [hw, hh])); rim(seg([-hw, hh], [-hw, -hh]));

  // flap, hinged on the top edge; several bones let it curl
  const NFB = 6;
  const sealY = flapY(0) + 0.006;
  const flapZ = (x, y) => TH + 0.0009 + bulge(x, y) + wobble(x, y) * 0.5 + 0.0006 * sat((hh - y) / FLAP);
  g.mat(2, PARCH.map((c) => c * 0.97), 0.7);
  g.patch(40, 12, (u, v) => { const s = u * 2 - 1; const x = s * hw; const y = lerp(flapY(s), hh, v); const [X, Y] = shape(x, y); return [X, Y, lerp(flapZ(x, y), TH * 0.6, smooth(0.85, 1, v))]; }, {
    uv: (u, v, p) => uvOf(p[0], p[1]),
    attr: (g, u, v, p) => {
      const d = sat((hh - p[1]) / (FLAP + 0.004)) * (NFB - 1), i = Math.min(NFB - 2, Math.floor(d));
      g.bone(1 + i, 2 + i, d - i);
      g.aux(sat((p[1] - flapY(p[0] / hw)) / 0.025) * 0.8 + 0.1, 0.5 * (1 - v), 0, 0);
    },
  });
  // fold over the hinge
  g.bone(1); g.mat(1, PARCH, 0.7); g.aux(0.2, 0.5, 0, 0);
  g.patch(12, 4, (u, v) => { const a = v * PI; return [lerp(-hw, hw, u) * 0.99, hh + Math.sin(a) * 0.0015, Math.cos(a) * TH]; });

  // wax seal in two halves split along a jagged crack
  const WAX = [0.36, 0.04, 0.028];
  const crack = (x) => 0.0012 * Math.sin(x * 420) + 0.0006 * Math.sin(x * 1100 + 1) - 0.001;
  const outline = (a) => SEAL_R * (1 + 0.10 * noise2(Math.cos(a) * 1.5 + 5, Math.sin(a) * 1.5, 2) + 0.04 * Math.sin(a * 7));
  const z0 = flapZ(0, sealY) + 0.0002;
  const hgt = (r) => { // r 0..1
    const rimH = 0.0034 * Math.exp(-(((r - 0.80) / 0.13) ** 2));
    return (0.0026 + rimH) * (1 - smooth(0.86, 1.0, r)) + 0.0002;
  };
  for (const half of [1, -1]) {
    g.bone(half > 0 ? NFB : 7);
    g.mat(3, WAX, 0.35);
    // grid over the half: u across angle, v radial
    g.patch(28, 12, (u, v) => {
      const a = (half > 0 ? 0 : PI) + u * PI;
      const rr = outline(a) * v;
      let x = Math.cos(a) * rr, y = Math.sin(a) * rr;
      y += crack(x) * (1 - Math.abs(Math.sin(a)) * 0.8);
      const z = z0 + hgt(v) * (1 + 0.15 * noise2(x * 300, y * 300, 1));
      return [x, sealY + y, z];
    }, { flip: true, uv: (u, v, p) => [0.5 + p[0] / (SEAL_R * 1.75), 0.5 - (p[1] - sealY) / (SEAL_R * 1.75)], attr: (g, u, v) => g.aux(v < 0.72 ? 1 : 0, 1 - v * 0.5, 0, 0) });
    // crack wall
    g.aux(0, 0.3, 0, 0);
    g.patch(16, 1, (u, v) => { const x = lerp(-SEAL_R, SEAL_R, u); const r = Math.abs(x) / SEAL_R; return [x, sealY + crack(x), z0 + hgt(r) * v]; });
  }
  // a couple of stray wax drops
  g.bone(0); g.mat(3, WAX, 0.35); g.aux(0, 0.6, 0, 0);
  g.ball(0.024, sealY - 0.004, TH + 0.0018, 0.0022, 8, 1, 0.4);
  return { g, NFB, sealY };
}

function buildLetter() {
  const g = new Geo(12000);
  g.mat(4, [0.70, 0.59, 0.42], 0.7);
  // four quadrants so that creases stay crisp; a second skin behind gives the sheet thickness
  for (const skin of [0, 1]) for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    g.patch(36, 26, (u, v) => {
      const e = 0.00005;
      const x = sx < 0 ? lerp(-LW / 2, -e, u) : lerp(e, LW / 2, u), y = sy < 0 ? lerp(-LH / 2, -e, v) : lerp(e, LH / 2, v);
      return [x, y, 0];
    }, { uv: (u, v, p) => [p[0] / LW + 0.5, 0.5 - p[1] / LH], attr: (g, u, v, p) => g.aux(sat((Math.min(LW / 2 - Math.abs(p[0]), LH / 2 - Math.abs(p[1])) - 0.003) / 0.04), 0, skin, 0) });
  }
  return g;
}

// CPU mirror of sheetZ() in the shader
function sheetZ(qx, qy, curl, t) {
  const x = qx / (LW * 0.5), y = qy / (LH * 0.5), cx = Math.abs(x), cy = Math.abs(y);
  let z = 0.026 * x * x - 0.009 + 0.010 * y * y;
  z += 0.0035 * Math.sin(cx * PI) * (0.6 + 0.4 * Math.cos(y * 2.0));
  z -= 0.004 * Math.exp(-cy * 5.0) * (1.0 - 0.5 * cx);
  z += 0.008 * x * y;
  const c1 = Math.max(x + y - 1.1, 0), c2 = Math.max(-x - y - 1.2, 0), c3 = Math.max(x - y - 1.3, 0);
  z += 0.03 * c1 * c1 + 0.024 * c2 * c2 - 0.016 * c3 * c3;
  z += 0.0022 * Math.sin(qx * 23.0 + qy * 17.0 + 1.0) + 0.0014 * Math.sin(qx * 41.0 - qy * 29.0);
  z += 0.0018 * Math.sin(qx * 14.0 + qy * 11.0 + t * 1.1) * (0.3 + cx);
  return z * curl;
}

export function createInkTexture(kit) {
  const ink = new Ink();
  const mips = 12;
  const tex = kit.tex('ink', INK_W, INK_H, { format: 'rgba8unorm', mips });
  ink.upload = () => { kit.device.queue.writeTexture({ texture: tex }, ink.data, { bytesPerRow: INK_W * 4 }, [INK_W, INK_H]); kit.genMips(tex); };
  ink.view = tex.createView();
  return ink;
}

export class Envelope {
  static async create(stage, ink) {
    await stage.program('paper', SHADER, { shadowCut: true });
    return new Envelope(stage, ink);
  }
  constructor(stage, ink) {
    this.st = stage; this.ink = ink;
    const E = buildEnvelope(); this.NFB = E.NFB; this.sealY = E.sealY;
    this.base = stage.allocBones(8);
    this.env = stage.add('envelope', E.g, { prog: 'paper', bones: this.base, visible: false, cast: false });
    this.sheet = stage.add('letter', buildLetter(), { prog: 'paper', visible: false, cast: false });
    this.reset();
  }
  reset() {
    this.s = { open: 0, crack: 0, glow: 0, wet: 1, sealGlow: 0, alpha: 1, light: [0, 0, 0], slide: 0, fold1: 1, fold2: 1, sglow: 0, curl: 1, salpha: 1, slight: [0, 0, 0], flick: 1, show: false, sshow: false };
    this.m = m4.create(); this.sm = m4.create();
  }
  /** Where the beak grips, in envelope space. */
  get grip() { return [0.012, EH / 2 - 0.006, 0]; }

  update() {
    const s = this.s, st = this.st;
    this.env.visible = s.show && s.alpha > 0.001; this.sheet.visible = s.sshow && s.salpha > 0.001;
    this.env.m = this.m; this.env.alpha = s.alpha;
    this.env.c = [s.glow, s.wet, s.sealGlow, 0]; this.env.d = [...s.light, 0];
    // flap chain
    const hh = EH / 2, seg = (FLAP + 0.004) / (this.NFB - 1);
    let m = m4.create();
    const o = ease(s.open), mid = Math.sin(sat(s.open) * PI);
    for (let i = 0; i < this.NFB; i++) {
      const piv = [0, hh - i * seg, TH];
      // the tip peels first, then the whole flap swings up
      const a = i === 0 ? -(o * 3.0 + s.crack * 0.03) : -(mid * 0.22 + o * 0.05 + s.crack * 0.012);
      m = M.mul(m, M.about(i === 0 ? [0, hh, 0] : piv, M.rx(a)));
      st.setBone(this.base + 1 + i, m);
    }
    st.setBone(this.base, m4.create());
    st.setBone(this.base + 7, M.about([0, this.sealY, TH], M.mul(M.t(0.0006 * s.crack, -0.0012 * s.crack, 0), M.rz(0.08 * s.crack))));
    this.sheet.m = this.sm; this.sheet.alpha = s.salpha;
    this.sheet.c = [s.fold1, s.fold2, s.sglow, s.curl]; this.sheet.d = [...s.slight, s.flick];
  }
  /** Stage-space position of a point on the open letter (u,v in 0..1, v down). */
  onSheet(u, v, lift = 0.004) { const x = (u - 0.5) * LW, y = (0.5 - v) * LH; return M.pt(this.sm, [x, y, lift + sheetZ(x, y, this.s.curl, this.st.get('time')[1])]); }
}
