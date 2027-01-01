// Material shader for the room, its contents and the boat.
import { FRAME, LIGHTING, VERT_IN } from './common.js';

// kind ids
export const K = { flat: 0, wood: 1, planks: 2, plaster: 3, cloth: 4, knit: 5, concrete: 6, oldwood: 7, parch: 8, leather: 9, rug: 10, card: 11, metal: 12, edges: 13, brick: 14, rope: 15,
  atlas: 16, screen: 17, glow: 18, gloss: 19, paper: 20, leaf: 21, paint: 22, flame: 23, shade: 24, glassDark: 25, keys: 26, coffee: 27, hull: 28, brass: 29, curtain: 30, book: 31 };

// aux: x = emissive channel / 8 (0 none, 1 lamp, 2 screen, 3 misc, 4 lantern, 5 always), y = wetness, z = translucency, w = grime/variation seed
// aux2: x = dissolve group / 8 (when obj group < 0)

export const PROP_VS = FRAME + VERT_IN + /* wgsl */`
struct VO {
  @builtin(position) @invariant clip: vec4f,
  @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) col: vec4f,
  @location(4) @interpolate(flat) mat: vec4u, @location(5) mr: vec3f, @location(6) aux: vec4f,
  @location(7) lp: vec3f, @location(8) ln: vec3f, @location(9) @interpolate(flat) inst: u32, @location(10) @interpolate(flat) grp: f32,
};
@vertex fn vs(v: VIn) -> VO {
  let o = objs[v.inst];
  var lp = v.pos; var ln = v.nrm;
  if (o.a.x >= 0.0) { let m = skinM(v, u32(o.a.x)); lp = (m * vec4f(lp, 1.0)).xyz; ln = (m * vec4f(ln, 0.0)).xyz; }
  let k = v.mat.x;
  if (k == 30u) { // curtain sway
    let w = v.aux2.y; let t = F.time.y;
    lp.z += (sin(t * 0.9 + lp.x * 3.0 + lp.y) * 0.012 + sin(t * 1.7 + lp.y * 2.0) * 0.006) * w * (0.4 + F.extra.z * 3.0) + w * F.extra.z * 0.08;
    lp.x += sin(t * 0.7 + lp.y * 1.5) * 0.006 * w;
  }
  var r: VO;
  let wp = (o.m * vec4f(lp, 1.0)).xyz;
  r.p = wp; r.n = normalize((o.m * vec4f(ln, 0.0)).xyz); r.uv = v.uv; r.col = vec4f(v.col.rgb * v.col.rgb, v.col.a);
  r.mat = v.mat; r.mr = vec3f(f32(v.mat.y), f32(v.mat.z), f32(v.mat.w)) / 255.0; r.aux = v.aux;
  r.lp = select(v.pos, wp, o.b.x > 0.5); r.ln = select(v.nrm, r.n, o.b.x > 0.5);
  r.inst = v.inst; r.grp = select(o.a.z, floor(v.aux2.x * 8.0 + 0.5), o.a.z < 0.0);
  r.clip = F.vp * vec4f(wp, 1.0);
  return r;
}

// returns (alive, edge glow, paperiness, seam)
fn dissolve(i: VO) -> vec4f {
  let o = objs[i.inst];
  if (o.a.y > 0.5 && o.a.y < 1.5) {
    // boat assembly: grows from the keel upward and from midships outward
    let b = o.b.y;
    if (b >= 1.0) { return vec4f(1.0, 0.0, 0.0, 0.0); }
    let q = i.lp;
    let n = nz(q.zx * vec2f(0.5, 1.5) + q.y).g;
    // plank by plank, each running out from amidships
    let plank = floor(q.y * 8.0 + abs(q.x) * 4.0);
    let key = saturate(abs(q.z + 0.2) / 2.6) * 0.5 + saturate((q.y + 0.1) / 1.6) * 0.42 + n * 0.08 + h1(plank) * 0.12;
    let d = b * 1.35 - key - 0.05;
    return vec4f(step(0.0, d), (1.0 - smoothstep(0.0, 0.012, d)) * step(0.0, d), (1.0 - smoothstep(0.0, 0.3, d)) * 0.7, 0.0);
  }
  if (o.a.w < 0.999) { // generic fade
    let n = ign(i.clip.xy + F.time.w * 7.0);
    if (n > o.a.w) { return vec4f(0.0); }
  }
  if (F.dis2.x < 0.5 || i.grp > 6.0) { return vec4f(1.0, 0.0, 0.0, 0.0); }
  // one organic front: the broad tide sets the pace, finer noise frays its edge
  let base = F.dis.w - releaseAt(i.lp, i.grp);
  if (base < -3.5) { return vec4f(1.0, 0.0, 0.0, 0.0); }
  if (base > 1.2) { return vec4f(0.0); }
  let w1 = vol(i.lp * 0.35);
  let q = i.lp + (w1.rgb - 0.5) * 0.6;
  let n1 = vol(q * 0.6).r;
  let n2 = vol(q * 2.2 + 0.3).g;
  let n3 = vol(i.lp * 9.0).a;
  let amp = select(1.0, 0.6, i.grp > 1.5 && i.grp < 2.5);
  let fray = ((n1 - 0.5) * 1.6 + (n2 - 0.5) * 0.35 + (n3 - 0.5) * 0.08) * amp;
  let t = base + fray;
  if (t > 0.0) { return vec4f(0.0); }
  let ember = smoothstep(-0.035, 0.0, t) * (0.5 + 1.0 * n2);
  let warm = smoothstep(-0.45, 0.0, t);
  let pre = smoothstep(-2.2, -0.2, base + fray * 1.2);
  return vec4f(1.0, warm, pre, ember);
}
`;

export const PROP_FS = /* wgsl */`
fn bump(n: vec3f, p: vec3f, uv: vec2f, g: vec2f) -> vec3f {
  let dp1 = dpdx(p); let dp2 = dpdy(p); let du1 = dpdx(uv); let du2 = dpdy(uv);
  let c2 = cross(dp2, n); let c1 = cross(n, dp1);
  let T = c2 * du1.x + c1 * du2.x; let B = c2 * du1.y + c1 * du2.y;
  let inv = inverseSqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
  return normalize(n + (T * g.x + B * g.y) * inv);
}
fn chan(c: f32) -> f32 {
  let k = i32(c * 8.0 + 0.5);
  switch (k) { case 1: { return F.room.x; } case 2: { return F.room.y; } case 3: { return F.dis2.w; } case 4: { return F.extra.w; } case 5: { return 1.0; } case 6: { return F.extra2.x; } default: { return 0.0; } }
}
fn texScale(k: u32) -> f32 {
  switch (k) { case 1u: { return 1.1; } case 2u: { return 0.62; } case 3u: { return 0.45; } case 4u: { return 5.0; } case 5u: { return 4.0; } case 6u: { return 0.8; }
    case 7u: { return 0.7; } case 8u: { return 3.0; } case 9u: { return 4.0; } case 10u: { return 2.5; } case 11u: { return 2.0; } case 12u: { return 3.0; } case 13u: { return 6.0; } case 14u: { return 1.1; } case 15u: { return 8.0; } default: { return 1.0; } }
}
fn bumpK(k: u32) -> f32 {
  switch (k) { case 1u: { return 0.5; } case 2u: { return 0.8; } case 3u: { return 0.12; } case 4u: { return 0.35; } case 5u: { return 0.6; } case 7u: { return 1.0; } case 12u: { return 0.3; } case 14u: { return 1.2; } default: { return 0.8; } }
}

@fragment fn fsPre(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let d = dissolve(i);
  if (d.x < 0.5) { discard; }
  var n = normalize(i.n); if (!ff) { n = -n; }
  return vec4f(worldN(n), max(i.mr.x, 0.62));
}

@fragment fn fs(i: VO, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  let k = i.mat.x;
  var n = normalize(i.n); if (!ff) { n = -n; }
  let o = objs[i.inst];
  // derivatives and samples up front (uniform control flow)
  var layer = i32(k); var tuv = i.uv * texScale(k); var bk = bumpK(k);
  if (k == 28u) { layer = 7; tuv = i.uv * 0.7; bk = 1.0; }
  else if (k == 29u) { layer = 12; tuv = i.uv * 4.0; bk = 0.4; }
  else if (k == 30u) { layer = 4; tuv = i.uv * 4.0; bk = 0.3; }
  else if (k == 31u) { layer = 9; tuv = i.uv * 5.0; bk = 0.5; }
  else if (k == 22u) { layer = 3; tuv = i.uv * 1.3; bk = 0.1; }
  else if (k == 20u) { layer = 8; tuv = i.uv * 2.0; bk = 0.2; }
  else if (k > 15u) { layer = 3; tuv = i.uv * 2.0; bk = 0.0; }
  let ta = textureSample(matA, sRep, tuv, layer);
  let tb = textureSample(matB, sRep, tuv, layer);
  let at = textureSample(atlasT, sClp, i.uv);
  let bn = bump(n, i.p, tuv, (tb.xy * 2.0 - 1.0) * bk);
  let d = dissolve(i);
  if (d.x < 0.5) { discard; }
  if (F.clip.w != 0.0 && dot(F.clip.xyz, i.p) + F.clip.w < 0.0) { discard; }

  let V = normalize(F.cam.xyz - i.p);
  var s = surf0(i.col.rgb, n);
  s.rough = i.mr.x; s.metal = i.mr.y; s.ao = i.mr.z; s.trans = i.aux.z;
  if (o.b.z >= 0.0) { s.outK = o.b.z; }
  let ch = chan(i.aux.x);
  let em = i.col.a;

  if ((k >= 1u && k <= 15u) || k == 28u || k == 29u || k == 30u || k == 31u || k == 22u || k == 20u) {
    var m = ta.rgb * 2.0;
    if (k == 20u) { m = mix(vec3f(1.0), m, 0.35); }
    if (k == 22u) { m = mix(vec3f(1.0), m, 0.6); }
    s.alb *= m; s.N = bn; s.rough = clamp(s.rough + (tb.z - 0.5) * 0.5, 0.05, 1.0); s.ao *= tb.w;
    if (k == 4u || k == 5u || k == 10u || k == 30u) { s.sheen = 0.5; s.spec = 0.25; s.wrap = 0.2; }
    if (k == 3u) {
      // lived-in wall: scuffs low down, faint damp near the ceiling corner
      let y = i.lp.y - FLOOR;
      let g = nz(i.lp.xy * 0.23 + i.lp.z * 0.31);
      s.alb *= 0.9 + 0.2 * g.r;
      s.alb *= mix(0.82, 1.0, smoothstep(0.0, 0.5, y + (g.g - 0.5) * 0.4));
      let damp = smoothstep(0.52, 0.7, nz(i.lp.zy * 0.4 + i.lp.x * 0.2).g) * smoothstep(1.6, 2.7, y) * i.aux.w;
      s.alb *= mix(vec3f(1.0), vec3f(0.78, 0.74, 0.68), damp);
    }
    if (k == 28u) {
      // hull: worn paint over timber, water line
      let g = nz(i.uv * vec2f(0.35, 1.3) + i.aux.w);
      let wear = smoothstep(0.5, 0.62, g.g + (ta.a - 0.5) * 0.5) ;
      let paint = i.aux.y;
      let wood = vec3f(0.20, 0.12, 0.065) * ta.rgb * 2.0;
      s.alb = mix(wood, mix(i.col.rgb * (0.8 + 0.4 * ta.r * 2.0 - 0.4), wood, wear), paint);
      s.trans = 0.0;
    }
    if (k == 29u) { let g = nz(i.uv * 3.0).g; s.alb *= mix(vec3f(0.45, 0.4, 0.3), vec3f(1.0), smoothstep(0.3, 0.6, g)); s.rough += (0.5 - g) * 0.3; }
    if (k == 7u || k == 28u) { // damp sheen on the boat
      let wet = smoothstep(0.45, 0.7, nz(i.lp.xz * 0.8 + i.lp.y).r) * 0.6;
      s.rough = mix(s.rough, 0.28, wet); s.alb *= 1.0 - wet * 0.25;
    }
  }
  switch (k) {
    case 0u: { let g = nz(i.uv * 1.5 + i.lp.xy); s.rough = clamp(s.rough + (g.g - 0.5) * 0.15, 0.05, 1.0); s.alb *= 0.96 + 0.08 * g.r; }
    case 16u: { s.alb = at.rgb * i.col.rgb; s.emis = at.rgb * em * ch * 4.0; }
    case 17u: { // monitor
      let px = i.uv;
      let fl = 0.97 + 0.03 * sin(F.time.y * 50.0);
      s.alb = vec3f(0.01); s.rough = 0.3; s.spec = 0.35;
      s.emis = at.rgb * i.col.rgb * ch * fl * 0.62;
    }
    case 18u: { s.emis = i.col.rgb * em * ch * 16.0; s.alb = i.col.rgb * 0.3; }
    case 19u: { let g = nz(i.uv * 4.0 + i.lp.zy); s.rough = clamp(s.rough + (g.r - 0.5) * 0.12, 0.04, 1.0); }
    case 21u: { s.trans = 0.5; s.wrap = 0.3; let g = nz(i.uv * 6.0); s.alb *= 0.7 + 0.6 * g.g; let vein = 1.0 - smoothstep(0.0, 0.04, abs(i.uv.x - 0.5)); s.alb *= 1.0 + vein * 0.4; }
    case 23u: { // flame / lantern core
      let t = F.time.y; let fl = 0.85 + 0.15 * sin(t * 11.0 + i.lp.x * 9.0) * sin(t * 7.3);
      let fr = pow(saturate(dot(n, V)), 1.5);
      s.emis = mix(vec3f(1.0, 0.35, 0.08), i.col.rgb, fr) * em * ch * 14.0 * fl * (0.3 + fr); s.alb = vec3f(0.0);
    }
    case 24u: { // lamp shade interior / glowing diffuser
      s.emis = i.col.rgb * em * ch * 8.0 * (0.55 + 0.6 * saturate(dot(n, V)));
    }
    case 25u: { s.alb = i.col.rgb * 0.2; s.rough = 0.08; s.emis = i.col.rgb * em * ch * 6.0; }
    case 26u: { s.alb = at.rgb * i.col.rgb; s.emis = at.rgb * em * ch; }
    case 27u: { // cold coffee with a skin
      let r = length(i.uv); let g = nz(i.uv * 0.35 + 0.3);
      let sw = nz(i.uv * 0.22 + vec2f(g.g, g.r) * 0.3);
      let skin = smoothstep(0.5, 0.72, sw.r + r * 0.25);
      s.alb = mix(vec3f(0.022, 0.010, 0.005), vec3f(0.10, 0.062, 0.036), skin * 0.6);
      s.rough = mix(0.05, 0.3, skin); s.spec = 0.7; s.ao = 0.7;
      let ring = smoothstep(0.88, 0.99, r + (g.b - 0.5) * 0.08); s.alb = mix(s.alb, vec3f(0.16, 0.10, 0.06), ring * 0.7);
    }
    default: {}
  }
  if (k != 16u && k != 17u && k != 18u && k != 23u && k != 24u && k != 25u && k != 26u && em > 0.0) { s.emis += i.col.rgb * em * ch * 4.0; }
  // wet exterior surfaces
  if (i.aux.y > 0.0 && k != 28u) {
    let w = i.aux.y * F.room.w;
    let g = nz(i.p.xz * 2.3 + i.p.y);
    let puddle = smoothstep(0.4, 0.6, g.r) * saturate(n.y);
    s.alb *= mix(1.0, 0.55, w); s.rough = mix(s.rough, mix(0.3, 0.06, puddle), w);
    if (puddle > 0.1) {
      // rain rings
      let q = i.p.xz * 9.0; let c = floor(q); let fq = fract(q) - 0.5; let r = h22(c);
      let ph = fract(F.time.y * 1.3 + r.x); let dd = length(fq - (r - 0.5) * 0.4);
      let ring = sin((dd - ph * 0.5) * 60.0) * exp(-abs(dd - ph * 0.5) * 18.0) * (1.0 - ph);
      s.N = normalize(mix(s.N, n, puddle) + vec3f(fq.x, 0.0, fq.y) * ring * 0.6);
    }
  }

  // turning to paper
  if (d.z > 0.0 || d.y > 0.0 || d.w > 0.0) {
    let gold = vec3f(1.0, 0.66, 0.30);
    if (o.a.y > 0.5) {
      let q = fract(i.lp.zy * vec2f(3.0, 4.0));
      let pg = textureSampleLevel(inkT2, sRep, vec2f(q.x * 0.25, 1.0 - q.y), 1.0);
      let cont = nz(i.lp.xy * 1.3 + i.lp.z * 0.7).g;
      let paper = vec3f(0.62, 0.55, 0.44) * (0.85 + 0.25 * cont) * (1.0 - pg.r * 0.5 * max(d.y, d.z * 0.5));
      s.alb = mix(s.alb, paper, d.z * 0.85); s.rough = mix(s.rough, 0.8, d.z); s.metal *= 1.0 - d.z; s.N = normalize(mix(s.N, n, d.z));
      s.trans = max(s.trans, d.z * 0.5);
      s.emis = s.emis * (1.0 - d.z) + gold * (d.y * d.y * 0.9) * F.dis2.z + gold * paper * d.z * 0.12 * F.dis2.z;
    } else {
      // handwriting surfaces through the material, drifting along the coming current
      let an = abs(i.ln);
      var q = select(select(i.lp.xy, i.lp.zy, an.x > an.z), i.lp.xz, an.y > max(an.x, an.z));
      let wob2 = vol(i.lp * 0.7).rg - 0.5;
      q = mat2x2f(0.94, 0.34, -0.34, 0.94) * q * 2.6 + wob2 * 0.5;
      let f = fract(q);
      let inner = vec2f(0.12 + f.x * 0.76, 0.14 + f.y * 0.74);
      let pg = textureSampleLevel(inkT2, sRep, vec2f(inner.x * 0.25 + 0.5 * step(0.5, fract(floor(q.x) * 0.5 + floor(q.y) * 0.25)), 1.0 - inner.y), 1.5);
      let mask = smoothstep(0.0, 0.25, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
      let ink = pg.r * mask;
      let cont = nz(i.lp.xy * 1.3 + i.lp.z * 0.7).g;
      let paper = vec3f(0.64, 0.56, 0.44) * (0.85 + 0.25 * cont) * (1.0 - ink * 0.25);
      let k2 = d.z * 0.7;
      s.alb = mix(s.alb, paper, k2); s.rough = mix(s.rough, 0.8, d.z); s.metal *= 1.0 - d.z; s.N = normalize(mix(s.N, n, d.z));
      s.trans = max(s.trans, d.z * 0.5);
      // the lip of the front darkens to amber just before it burns away
      s.alb *= mix(vec3f(1.0), vec3f(0.75, 0.5, 0.3), d.y * d.y);
      s.emis = s.emis * (1.0 - d.z);
      s.emis += (mix(vec3f(1.0, 0.45, 0.14), vec3f(1.0, 0.78, 0.45), saturate(d.w)) * d.w * 1.3 + gold * d.y * d.y * d.y * 0.14 + gold * paper * d.z * 0.04 + gold * ink * d.z * (0.04 + 0.35 * d.y)) * F.dis2.z;
    }
  }
  return outCol(shade(s, i.p, V, i.clip.xy));
}
`;
