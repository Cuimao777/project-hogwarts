// Drifting pages, golden motes, spray, the parting fog and the final grade.
// Everything here is a pure function of the timeline, so any moment can be sought.
import { FRAME, LIGHTING, releaseAt } from './common.js';
import { DIS_O } from './layout.js';
import { rng } from './util.js';

const TAG = 'gameplay-letter';

// fx[0] = envelope pos, mote clock (s since motes began; <0 off)
// fx[1] = mote gain, ambient dust, spray clock, starfall
// fx[2] = spray origin, drift of the boat (m travelled)
// fx[3] = fog density, fog parting 0..1, fog clock, near mist
// fx[4] = fog colour, warm glow inside fog
// fx[5] = pen pos, pen glow
// fx[6] = lantern pos, lantern glow
// fx[7] = lake motes, boat-build sparkle, swirl centre x, z

/** Gather the surface of the room into loose buckets from which pages and embers are scattered. */
export function extractCells(geo, xf, fixedGrp, out = new Map()) {
  const F = geo.f, U = new Uint8Array(geo.buf), I = geo.idx;
  const P = (i) => { const o = i * 16; const p = [F[o], F[o + 1], F[o + 2]]; return xf ? xf(p) : p; };
  let seed = 12345 + out.size;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < geo.ni; k += 3) {
    const ia = I[k], a = P(ia), b = P(I[k + 1]), c = P(I[k + 2]);
    const o = ia * 16;
    const n = [F[o + 3], F[o + 4], F[o + 5]];
    const grp = fixedGrp ?? Math.round((U[ia * 64 + 60] / 255) * 8);
    if (grp > 6) continue;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const area = Math.hypot(...cr) / 2; if (area < 1e-6) continue;
    const L = Math.max(Math.hypot(...e1), Math.hypot(...e2), Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]));
    const N = Math.min(60, Math.max(1, Math.ceil(L / 0.12)));
    const colr = [0, 1, 2].map((q) => (U[ia * 64 + 32 + q] / 255) ** 2);
    const an = n.map(Math.abs), ax = an[1] > an[0] && an[1] > an[2] ? 1 : an[0] > an[2] ? 0 : 2;
    const w = area / ((N * (N + 1)) / 2);
    for (let i = 0; i < N; i++) for (let j = 0; j < N - i; j++) {
      let u = (i + rnd()) / N, v = (j + rnd()) / N;
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const p = [a[0] + e1[0] * u + e2[0] * v, a[1] + e1[1] * u + e2[1] * v, a[2] + e1[2] * u + e2[2] * v];
      if (Math.abs(p[0]) > 3.5 || p[1] < -0.5 || p[1] > 4) continue;
      const key = `${Math.floor(p[0] / 0.3)},${Math.floor(p[1] / 0.3)},${Math.floor(p[2] / 0.3)},${ax},${grp}`;
      let e = out.get(key);
      if (!e) out.set(key, (e = { ax, grp, area: 0, c: [0, 0, 0], s: 0, pts: [] }));
      e.area += w; e.s += w * n[ax];
      for (let q = 0; q < 3; q++) e.c[q] += colr[q] * w;
      if (e.pts.length < 6) e.pts.push({ p, n }); else if (rnd() < 0.15) e.pts[Math.floor(rnd() * 6)] = { p, n };
    }
  }
  return out;
}

const MOTION = /* wgsl */`
struct Pg { c: vec4f, n: vec4f, col: vec4f, x: vec4f }; // c.xyz centre, w release ; n.xyz normal, w size ; col.rgb, w seed ; x: strand, aspect, curl, life
@group(2) @binding(0) var<storage, read> pages: array<Pg>;

fn rotA(v: vec3f, k: vec3f, a: f32) -> vec3f { let c = cos(a); let s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }
fn flow(p: vec3f, t: f32) -> vec3f {
  return vec3f(sin(p.y * 1.3 + t * 0.7 + p.z), sin(p.z * 1.1 + t * 0.5 + p.x * 0.7), sin(p.x * 1.2 + t * 0.6 + p.y));
}
const PEEL = 0.9;
// The shared current: a handful of ribbons winding up around the viewer, opening out as the room goes.
// th is the angle travelled along the ribbon.
fn current(strand: f32, th: f32, climb: f32, off: vec3f) -> vec3f {
  let T = F.dis.w;
  let ph = strand * 2.1;
  let open = smoothstep(7.0, 20.0, T);
  let ctr = vec2f(F.fx[7].z, F.fx[7].w - open * 2.5);
  let rad = (1.7 + 0.3 * sin(th * 1.0 + ph) + 0.2 * strand) * (1.0 + open * 1.4 + climb * 0.06) + off.x;
  // each ribbon sweeps up and down once per turn, like a tilted ring
  let h = 1.3 + strand * 0.42 + 0.55 * sin(th + ph) + 0.12 * sin(th * 3.0 + ph) + climb * 0.14 + off.y;
  let a = th + off.z * 0.3;
  return vec3f(ctr.x + cos(a) * rad, max(h, 0.25), ctr.y + sin(a) * rad);
}
fn pageRand(pg: Pg) -> vec3f { return h33(vec3f(pg.col.w * 91.0, pg.c.x, pg.c.z)); }
// Where a released page has drifted 'a' seconds after it let go.
fn pagePos(pg: Pg, a0: f32) -> vec3f {
  let a = max(a0, 0.0);
  let sd = pg.col.w; let r = pageRand(pg);
  let ctr = vec2f(F.fx[7].z, F.fx[7].w);
  let rel = pg.c.xz - ctr;
  let th0 = atan2(rel.y, rel.x);
  // lift clear of the surface
  let peel = (1.0 - exp(-a * 1.4)) * (0.2 + 0.25 * r.x);
  var p = pg.c.xyz + pg.n.xyz * peel;
  // then gather speed into the current
  let g = max(a - 0.15, 0.0);
  let acc = g * g / (g + 1.8);
  let small = 1.0 - saturate(pg.n.w);
  let sp = 0.5 + 0.06 * r.y + 0.06 * small;
  let strand = pg.x.x;
  let loose = step(0.88, r.z);
  let spread = (0.16 + 0.6 * loose) * (0.7 + acc * 0.1);
  let off = (r - 0.5) * vec3f(1.6, 1.3, 1.0) * spread;
  let q = current(strand, th0 + acc * sp, acc, off);
  let join = smoothstep(0.0, 2.4 + r.y * 0.8, a);
  p = mix(p, q, join);
  p += flow(pg.c.xyz * 1.5 + sd * 10.0, a * 1.3) * (0.03 + 0.06 * small) * min(a, 3.0) * 0.5;
  // left behind as the boat moves on
  p.z += F.fx[2].w * smoothstep(0.0, 6.0, a) * 0.7;
  return p;
}
fn pageLife(pg: Pg) -> f32 { return pg.x.w; }
`;

const PAGE = FRAME + LIGHTING + MOTION + /* wgsl */`
struct VO { @builtin(position) @invariant clip: vec4f, @location(0) p: vec3f, @location(1) n: vec3f, @location(2) uv: vec2f, @location(3) @interpolate(flat) id: u32, @location(4) age: vec2f };
const GX = 6u; const GY = 10u;
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var o: VO; o.id = ii; o.clip = vec4f(2.0, 2.0, 2.0, 1.0);
  let pg = pages[ii];
  let a = F.dis.w - pg.c.w; let life = pageLife(pg);
  if (a < -PEEL || a > life) { return o; }
  let q = vi / 6u; let k = vi % 6u;
  var cs = array<vec2f, 6>(vec2f(0, 0), vec2f(1, 0), vec2f(1, 1), vec2f(0, 0), vec2f(1, 1), vec2f(0, 1));
  let uv = (vec2f(f32(q % GX), f32(q / GX)) + cs[k]) / vec2f(f32(GX), f32(GY));
  let sd = pg.col.w; let r = h33(vec3f(sd * 57.0, 3.1, pg.c.y)); let r2 = h33(vec3f(sd * 13.0, pg.c.x, 7.7));
  let n0 = normalize(pg.n.xyz);
  let H = 0.28 * pg.n.w; let W = H * pg.x.y;
  let l = (uv - 0.5) * vec2f(W, H);

  // frame on the surface: the free edge (+B) points along the current
  let ctr = vec2f(F.fx[7].z, F.fx[7].w);
  let rel = normalize(pg.c.xz - ctr + vec2f(1e-3, 0.0));
  var along = vec3f(-rel.y, 0.6, rel.x);
  along = along - n0 * dot(along, n0);
  if (dot(along, along) < 1e-3) { along = cross(n0, vec3f(1, 0, 0)); }
  var B0 = rotA(normalize(along), n0, (r.x - 0.5) * 1.6);
  let T0 = cross(B0, n0);

  // ---- shape: peeling curl, then a living curl in flight
  let pk = smoothstep(-PEEL, 0.0, a);
  let free = smoothstep(-0.1, 1.4, a);
  let curl = pg.x.z;
  // curl axis tilted per page
  let tilt = (r2.x - 0.5) * 1.4;
  let cd = vec2f(sin(tilt), cos(tilt)); let cp = vec2f(-cd.y, cd.x);
  let s = dot(l, cd) / H; let s2 = dot(l, cp) / H;
  // peel: the sheet rolls up from its anchored edge
  let u = max(s + 0.5, 0.0);
  let peelA = pk * (1.6 + 1.2 * r.y);
  var peelP = vec2f(s, 0.0); var peelN = 0.0;
  if (peelA > 1e-3) {
    let kk = peelA;
    let th = kk * u;
    peelP = vec2f(-0.5 + sin(th) / kk, (1.0 - cos(th)) / kk);
    peelN = th;
  }
  // flight: C or S curl that breathes, with a travelling ripple
  let fl = 2.2 + r.z * 2.5;
  let breathe = 0.75 + 0.35 * sin(a * fl * 0.6 + sd * 20.0);
  let kk = curl * breathe;
  var flyP = vec2f(s, 0.0); var flyN = 0.0;
  if (abs(kk) > 1e-3) { let th = kk * s; flyP = vec2f(sin(th) / kk, (1.0 - cos(th)) / kk - kk * 0.03); flyN = th; }
  let rip = sin(s * 7.0 - a * fl * 1.6 + sd * 30.0);
  let ripA = 0.03 + 0.05 * r2.y;
  flyP.y += rip * ripA + s2 * s * sin(a * 2.3 + sd * 40.0) * (0.4 + r2.z);
  flyN -= cos(s * 7.0 - a * fl * 1.6 + sd * 30.0) * ripA * 7.0;
  let sh = mix(peelP, flyP, free); let th = mix(peelN, flyN, free);
  let inpl = (cd * sh.x + cp * s2) * H;
  let lp = vec3f(inpl, sh.y * H + 0.004);
  let ln = vec3f(-cd * sin(th), cos(th));

  // ---- orientation: from lying on the surface to riding the current
  let c = pagePos(pg, a);
  var T = T0; var B = B0; var N = n0;
  if (free > 0.0) {
    let vel = pagePos(pg, a + 0.25) - c;
    let dir = normalize(vel + B0 * 0.02 + vec3f(0.0, 1e-3, 0.0));
    let radial = normalize(vec3f(c.x - ctr.x, 0.0, c.z - ctr.y) + vec3f(1e-3, 0.0, 0.0));
    // most ride banked like leaves on water; some tumble
    let bank = (r.y - 0.5) * 1.1 + sin(a * (1.0 + r2.y) + sd * 10.0) * 0.35;
    var up = normalize(mix(vec3f(0, 1, 0), -radial, 0.45 + 0.3 * r2.z));
    up = rotA(up, dir, bank);
    let tumble = smoothstep(0.78, 1.0, r.z);
    up = rotA(up, dir, tumble * a * (1.5 + 2.0 * r2.x));
    var B1 = rotA(dir, up, (r2.z - 0.5) * 0.8 + tumble * a * 0.8);
    var T1 = normalize(cross(B1, up) + vec3f(1e-4));
    let N1 = cross(T1, B1);
    B = normalize(mix(B0, B1, free) + vec3f(1e-4, 2e-4, 0.0));
    N = normalize(mix(n0, N1, free) + vec3f(0.0, 1e-4, 2e-4));
    T = normalize(cross(B, N) + vec3f(1e-4)); N = cross(T, B);
  }
  let w = T * lp.x + B * lp.y + N * lp.z; let wn = T * ln.x + B * ln.y + N * ln.z;
  // keep clear of the lens
  let dc = distance(c, F.cam.xyz);
  let nearK = select(smoothstep(0.6, 1.3, dc), 1.0, F.misc.y > 0.5);
  o.p = c + w * nearK; o.n = wn; o.uv = uv; o.age = vec2f(a, a / life);
  o.clip = F.vp * vec4f(o.p, 1.0);
  return o;
}
fn burn(i: VO) -> f32 {
  let pg = pages[i.id];
  let e = min(min(i.uv.x, 1.0 - i.uv.x), min(i.uv.y, 1.0 - i.uv.y));
  let n = nz(i.uv * 0.35 + pg.col.w * 7.0).g;
  // softly irregular outline; smaller scraps are torn
  let torn = 1.0 - smoothstep(0.35, 0.8, pg.n.w);
  let rag = (nz(i.uv * 0.9 + pg.col.w * 3.0).b - 0.5);
  var b = (e - 0.01 - torn * 0.12 + rag * (0.04 + torn * 0.3)) * 4.0;
  // emerge from the surface
  let born = smoothstep(-PEEL, -PEEL * 0.4, i.age.x);
  if (born < 1.0) { b = min(b, n * 0.6 + i.uv.y * 0.5 + 0.1 - (1.0 - born) * 1.3); }
  let k = smoothstep(0.6, 1.0, i.age.y);
  if (k > 0.0) { b = min(b, n * 0.7 + e * 0.6 + (1.0 - i.uv.y) * 0.3 + 0.05 - k * 1.3); }
  return b;
}
@fragment fn fsPre(i: VO) -> @location(0) vec4f {
  if (burn(i) < 0.0) { discard; }
  if (F.clip.w != 0.0 && i.p.y < 0.0) { discard; }
  var n = normalize(i.n); if (dot(n, F.cam.xyz - i.p) < 0.0) { n = -n; }
  return vec4f(worldN(n), 0.9);
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let b = burn(i); if (b < 0.0) { discard; }
  if (F.clip.w != 0.0 && i.p.y < 0.0) { discard; }
  let pg = pages[i.id];
  let V = normalize(F.cam.xyz - i.p);
  var n = normalize(i.n); let back = dot(n, V) < 0.0; if (back) { n = -n; }
  let hs = pg.col.w;

  let dc = distance(i.p, F.cam.xyz);
  let sc = mix(0.5, 1.0, saturate(pg.n.w));
  let tuv = (i.uv - 0.5) * sc + 0.5;
  let t = textureSampleLevel(inkT2, sRep, vec2f(tuv.x * 0.25 + floor(hs * 4.0) * 0.25, 1.0 - tuv.y), clamp(log2(dc * 0.8 / max(pg.n.w, 0.4)), 0.0, 4.0));
  let tone = fract(hs * 5.3);
  var paper = mix(vec3f(0.72, 0.65, 0.54), vec3f(0.66, 0.54, 0.38), tone) * (0.85 + 0.25 * t.g);
  let inkA = t.r * select(0.55, 0.18, back);
  paper *= 1.0 - inkA;
  // for a moment the sheet still carries the colour of what it was
  let age = max(i.age.x, 0.0);
  paper = mix(paper, paper * (0.5 + pg.col.rgb * 1.2), 0.45 * exp(-age * 0.8) + 0.08);
  let gold = vec3f(1.0, 0.72, 0.40);
  let irr = irrAt(i.p, n, F.ambUp.w, 0.35);
  var c = paper * irr;
  // a broad warm source below and behind, so that every sheet has a lit and a shaded face
  let src = vec3f(F.fx[7].z, 0.6, F.fx[7].w);
  let toS = src - i.p; let ls = length(toS); let Ls = toS / max(ls, 1e-3);
  let fall = 1.0 / (1.0 + ls * ls * 0.1);
  let ndl = dot(n, Ls);
  let through = saturate(-ndl) * (0.6 + 0.8 * pow(saturate(dot(V, -Ls)), 3.0));
  let fresh = exp(-age * 0.9);
  let glowK = F.dis2.z * (0.6 + 0.8 * fract(hs * 9.1));
  c += paper * gold * (saturate(ndl) * 0.3 + through * 0.4 * vec3f(1.0, 0.85, 0.7)) * fall * glowK;
  // cool sky from above picks out the curl
  c += paper * vec3f(0.5, 0.62, 1.0) * saturate(n.y) * 0.06;
  c += paper * mix(vec3f(0.75, 0.8, 1.0), gold, 0.6) * (0.04 + 0.14 * fresh) * glowK;
  c += gold * t.r * (0.05 + 0.3 * fresh) * glowK * select(1.0, 0.3, back);
  let burning = max(smoothstep(0.6, 0.65, i.age.y), 1.0 - smoothstep(-PEEL * 0.5, -PEEL * 0.4, i.age.x));
  c += gold * (1.0 - smoothstep(0.0, 0.04, b)) * 1.2 * burning;
  return outCol(c);
}`;

// ---------------------------------------------------------------- motes
const N_RISE = 5000, N_PAGE = 7000, N_DUST = 300, N_SPRAY = 500, N_LAKE = 600, N_PEN = 14, N_BUILD = 1800, N_HALO = 4;
const MOTES = FRAME + MOTION + /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;
struct O { @builtin(position) clip: vec4f, @location(0) q: vec2f, @location(1) c: vec3f, @location(2) k: vec3f }; // k: z, bokeh, stretch

fn rnd(i: u32, s: u32) -> vec3f { return vec3f(uf(i * 4u + s * 7919u), uf(i * 4u + 1u + s * 7919u), uf(i * 4u + 2u + s * 7919u)); }
fn goldC(x: f32) -> vec3f { return mix(vec3f(1.0, 0.52, 0.16), vec3f(1.0, 0.80, 0.48), x); }

struct M { p: vec3f, c: vec3f, r: f32, v: vec3f };

fn mote(ii: u32) -> M {
  var m: M; m.r = 0.0; m.c = vec3f(0.0); m.v = vec3f(0.0); m.p = vec3f(0.0);
  let r = rnd(ii, 1u); let r2 = rnd(ii, 2u);
  let amb = F.time.y;
  var i = ii;
  let tw = 0.65 + 0.35 * sin(amb * (1.5 + r2.x * 3.0) + r.x * 100.0);
  if (i < ${N_RISE}u) {
    // rising from the envelope
    let T = F.fx[0].w; if (T < 0.0 || F.fx[1].x <= 0.0) { return m; }
    let u = f32(i) / ${N_RISE}.0;
    // sparse at first, then countless
    let born = 24.0 * pow(u, 0.42) + r.x * 0.5;
    let life = 9.0 + r.y * 9.0;
    let a = T - born; if (a < 0.0 || a > life) { return m; }
    let src = F.dis.xyz;
    let strand = floor(r.z * 7.0);
    let sp = 0.07 + 0.16 * r2.y;
    let spread = 0.02 + a * (0.025 + 0.06 * r2.z) ;
    let ph = strand * 0.9 + a * (0.5 + 0.3 * h1(strand)) + born * 0.15;
    var p = src + (r2 - 0.5) * vec3f(0.14, 0.08, 0.06) * 0.8;
    let lift = a * sp * (1.0 + a * 0.12);
    let wide = smoothstep(2.0, 14.0, a) * (0.6 + 2.6 * r.y * r.y) + smoothstep(8.0, 20.0, born) * a * 0.12;
    let rr = spread + wide;
    p += vec3f(cos(ph) * rr, lift, sin(ph) * rr);
    p += flow(p * 2.0 + r * 3.0, a * 0.8) * (0.02 + a * 0.025);
    p += (rnd(ii, 3u) - 0.5) * a * 0.06;
    p.z += F.fx[2].w * 0.7;
    let f = smoothstep(0.0, 1.0, a) * (1.0 - smoothstep(life * 0.6, life, a));
    let big = pow(r2.x, 6.0);
    m.p = p; m.r = 0.0009 + 0.0013 * r.x + big * 0.002;
    m.c = goldC(r2.y) * (1.2 + 5.0 * r.z * r.z * r.z + big * 3.0) * f * tw * F.fx[1].x;
    return m;
  }
  i -= ${N_RISE}u;
  if (i < ${N_PAGE}u) {
    // embers lifting off the burning front, and starlight shed by the pages
    if (F.dis2.x < 0.5) { return m; }
    let np = arrayLength(&pages);
    let pg = pages[(i * 2654435761u) % np];
    let life = pageLife(pg);
    let flick = 0.55 + 0.45 * sin(amb * (6.0 + r2.x * 9.0) + r.x * 100.0);
    if (r.x < 0.45) {
      let born = pg.c.w + (r2.y - 0.6) * 1.2;
      let a0 = F.dis.w - born; let ml = 3.0 + r.y * 5.5;
      if (a0 < 0.0 || a0 > ml) { return m; }
      let r3 = rnd(ii, 3u) - 0.5;
      var o = pg.c.xyz + (r3 - pg.n.xyz * dot(r3, pg.n.xyz)) * 0.45 + pg.n.xyz * 0.02;
      let ctr = vec2f(F.fx[7].z, F.fx[7].w);
      let rel = o.xz - ctr;
      let acc = a0 * a0 / (a0 + 1.2);
      var p = o + pg.n.xyz * (1.0 - exp(-a0 * 2.0)) * 0.25 + vec3f(0.0, acc * 0.35, 0.0);
      let q = current(pg.x.x, atan2(rel.y, rel.x) + acc * (0.5 + 0.25 * r.z), acc * 1.3, r3 * vec3f(0.6, 0.5, 1.5));
      p = mix(p, q, smoothstep(0.2, 3.0, a0) * (0.7 + 0.3 * r2.x));
      p += flow(o * 3.0 + r * 9.0, a0 * 2.0) * 0.06 * a0;
      p.z += F.fx[2].w * 0.7;
      let f = smoothstep(0.0, 0.25, a0) * (1.0 - smoothstep(ml * 0.3, ml, a0));
      m.p = p; m.r = 0.0022 + 0.0035 * r.y * r.y;
      m.c = mix(vec3f(1.0, 0.42, 0.12), goldC(r.z), smoothstep(0.0, 2.5, a0)) * (2.5 + 9.0 * r2.z * r2.z * r2.z) * f * flick;
      return m;
    }
    let shed = life * (0.05 + 0.9 * (r.x - 0.45) / 0.55);
    let a0 = F.dis.w - pg.c.w - shed; let ml = 2.5 + r.y * 5.0;
    if (a0 < 0.0 || a0 > ml) { return m; }
    // embers trail behind in the same current, lagging and rising
    var p = pagePos(pg, shed + a0 * (0.55 + 0.3 * r.z)) + (r2 - 0.5) * (0.15 + a0 * 0.18) * (0.6 + pg.n.w);
    p += vec3f(0.0, a0 * (0.08 + 0.3 * r.z), 0.0) + flow(p + r * 9.0, a0) * 0.06 * a0;
    let f = smoothstep(0.0, 0.4, a0) * (1.0 - smoothstep(ml * 0.4, ml, a0));
    let star = step(0.75, r2.z);
    m.p = p; m.r = 0.0022 + 0.003 * r.y;
    m.c = mix(goldC(r.z), vec3f(0.85, 0.9, 1.0), star * smoothstep(0.5, 3.0, a0)) * (2.0 + 8.0 * r2.x * r2.x * r2.x) * f * mix(flick, tw, 0.5);
    return m;
  }
  i -= ${N_PAGE}u;
  if (i < ${N_BUILD}u) {
    // motes gathering into the hull
    let b = F.fx[7].y; if (b <= 0.0 || b >= 1.0) { return m; }
    let z = (r.x - 0.55) * 4.4; let wdt = 0.75 * sqrt(max(1.0 - pow(abs(z + 0.2) / 2.4, 2.0), 0.0));
    let s = r.y * 2.0 - 1.0;
    let tgt = vec3f(s * wdt, 0.1 + s * s * 0.5, z) + F.fx[2].xyz * 0.0 + vec3f(F.glow.x, 0.0, F.glow.z);
    let key = saturate(abs(z + 0.2) / 2.6) * 0.5 + saturate((tgt.y + 0.1) / 1.6) * 0.42 + r.z * 0.16;
    let d = (b * 1.35 - key - 0.05);
    let a = d * 6.0; // seconds around arrival
    if (a < -2.5 || a > 2.0) { return m; }
    let from_ = tgt + vec3f((r2.x - 0.5) * 3.0, 0.8 + r2.y * 1.8, (r2.z - 0.5) * 3.0);
    let k = smoothstep(-2.5, 0.0, a);
    var p = mix(from_, tgt, k * k);
    p += vec3f(sin(a * 3.0 + r.x * 9.0), 0.0, cos(a * 3.0 + r.y * 9.0)) * 0.2 * (1.0 - k);
    if (a > 0.0) { p = tgt + vec3f(0.0, a * 0.15, 0.0) + (r2 - 0.5) * a * 0.1; }
    m.p = p; m.r = 0.003;
    m.c = goldC(r2.x) * (1.5 + 4.0 * r.z * r.z) * smoothstep(-2.5, -1.5, a) * (1.0 - smoothstep(0.0, 2.0, a)) * tw;
    return m;
  }
  i -= ${N_BUILD}u;
  if (i < ${N_DUST}u) {
    if (F.fx[1].y <= 0.0) { return m; }
    var p = vec3f(mix(-1.9, 0.6, r.x), mix(0.9, 2.3, r.y), mix(-2.3, -0.4, r.z));
    p += flow(r2 * 20.0, amb * 0.15) * 0.25 + vec3f(0.0, sin(amb * 0.1 + r.x * 9.0) * 0.1, 0.0);
    m.p = p; m.r = 0.0012; m.c = vec3f(0.8, 0.85, 1.0) * 0.5 * F.fx[1].y * tw * tw;
    return m;
  }
  i -= ${N_DUST}u;
  if (i < ${N_SPRAY}u) {
    let T = F.fx[1].z; if (T < 0.0 || T > 2.5) { return m; }
    let a = T - r.x * 0.9; if (a < 0.0 || a > 0.9) { return m; }
    let th = r.y * 6.2832; let sp = 0.6 + r.z * 1.3;
    let v0 = vec3f(cos(th) * sp, 0.3 + r2.x * 1.2, sin(th) * sp);
    let o = F.fx[2].xyz + vec3f(cos(th) * 0.1, (r2.y - 0.4) * 0.3, sin(th) * 0.1);
    m.p = o + v0 * a + vec3f(0.0, -4.9 * a * a, 0.0);
    m.v = (v0 + vec3f(0.0, -9.8 * a, 0.0)) * 0.006;
    m.r = 0.001 + r2.z * 0.001;
    m.c = vec3f(0.7, 0.8, 1.0) * (0.25 + 0.5 * r2.x) * (1.0 - a / 0.9) * step(o.y - 0.25, m.p.y);
    return m;
  }
  i -= ${N_SPRAY}u;
  if (i < ${N_LAKE}u) {
    // a few lingering lights over the water, fixed in the world as the boat glides past
    let k = F.fx[7].x; if (k <= 0.0) { return m; }
    let span = 60.0;
    var p = vec3f((r.x - 0.5) * 40.0, 0.2 + r.y * r.y * 6.0, 0.0);
    p.z = 10.0 - fract(r.z - F.fx[2].w / span) * span;
    p += flow(r2 * 30.0, amb * 0.2) * 0.6;
    let edge = smoothstep(10.0, 4.0, p.z) * smoothstep(10.0 - span, 25.0 - span, p.z);
    let on = step(r2.x, 0.3);
    let pulse = pow(0.5 + 0.5 * sin(amb * (0.4 + r2.y) + r.x * 50.0), 3.0);
    m.p = p; m.r = 0.008 + r2.z * 0.008;
    m.c = goldC(r2.y) * (0.6 + 5.0 * pulse) * k * edge * on;
    // behind a closed bank only the nearer lights show
    m.c *= mix(1.0 - smoothstep(14.0, 30.0, length(p.xz)), 1.0, smoothstep(0.1, 0.6, F.fx[3].y));
    return m;
  }
  i -= ${N_LAKE}u;
  if (i < ${N_PEN}u) {
    let k = F.fx[5].w; if (k <= 0.0) { return m; }
    let life = 0.8 + r.x * 1.2; let a = fract(amb / life + r.y);
    let cyc = floor(amb / life + r.y);
    let q = rnd(ii, u32(cyc) + 10u) - 0.5;
    m.p = F.fx[5].xyz + q * vec3f(0.006, 0.006, 0.006) + vec3f(q.x * 0.03, 0.01 + r.z * 0.03, q.z * 0.03) * a;
    m.r = 0.0004 + r2.x * 0.0005;
    m.c = goldC(r2.y) * 1.6 * k * sin(a * 3.14159) * tw;
    return m;
  }
  i -= ${N_PEN}u;
  // broad soft halos
  if (i == 0u) { m.p = F.fx[6].xyz; m.r = -0.35; m.c = vec3f(1.0, 0.55, 0.2) * 0.10 * F.fx[6].w; }
  if (i == 1u) { m.p = F.fx[6].xyz; m.r = -0.09; m.c = vec3f(1.0, 0.65, 0.3) * 0.5 * F.fx[6].w; }
  if (i == 2u) { m.p = F.fx[0].xyz; m.r = -0.5; m.c = vec3f(1.0, 0.6, 0.25) * 0.06 * F.glow.w; }
  if (i == 3u) { m.p = F.fx[5].xyz; m.r = -0.006; m.c = vec3f(1.0, 0.7, 0.35) * 0.18 * F.fx[5].w; }
  return m;
}

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> O {
  var o: O; o.clip = vec4f(2.0, 2.0, 2.0, 1.0);
  let m = mote(ii);
  if (m.r == 0.0 || max(m.c.r, m.c.g) < 1e-4) { return o; }
  let clip = F.vp * vec4f(m.p, 1.0);
  if (clip.w < 0.05) { return o; }
  var cs = array<vec2f, 6>(vec2f(-1, -1), vec2f(1, -1), vec2f(1, 1), vec2f(-1, -1), vec2f(1, 1), vec2f(-1, 1));
  let q = cs[vi];
  let z = clip.w;
  let pxPerM = F.scr.y * 0.5 / (F.misc.w * z);
  let refl = F.misc.y > 0.5;
  var radPx: f32; var c = m.c; var bok = 0.0;
  if (m.r < 0.0) {
    if (refl) { return o; }
    radPx = min(-m.r * pxPerM, F.scr.y * 0.6); bok = -1.0;
  } else {
    let r0 = m.r * pxPerM;
    let core = max(r0, 1.1);
    var coc = 0.0;
    if (!refl && F.dof.w > 0.0) { coc = min(abs(F.dof.y * (z - F.dof.x) / z), F.dof.z); }
    let halo = core * 3.0;
    radPx = max(halo, coc + core);
    // conserve energy, but let bokeh stay legible
    let e0 = (r0 * r0) / (core * core);
    let spreadE = (core * core) / (coc * coc * 0.8 + core * core);
    c *= clamp(e0, 0.12, 1.0) * max(spreadE, 0.012);
    bok = saturate((coc - core) / 6.0);
    c *= smoothstep(0.08, 0.35, z);
    if (refl) { c *= mix(1.0, 2.2, smoothstep(0.1, 0.6, F.fx[3].y)); radPx = max(radPx, 2.5); }
  }
  var off = q * radPx;
  if (dot(m.v, m.v) > 0.0) {
    let c2 = F.vp * vec4f(m.p + m.v, 1.0);
    let d = (c2.xy / c2.w - clip.xy / clip.w) * F.scr.xy * 0.5;
    let ax = normalize(d + vec2f(1e-4, 0.0));
    off = ax * q.y * (length(d) + radPx * 0.5) + vec2f(-ax.y, ax.x) * q.x * radPx * 0.6;
  }
  o.clip = vec4f(clip.xy + off * F.scr.zw * 2.0 * clip.w, 0.5 * clip.w, clip.w);
  o.q = q; o.c = c; o.k = vec3f(z, bok, radPx);
  return o;
}
@fragment fn fs(i: O) -> @location(0) vec4f {
  let d = textureLoad(depthT, vec2i(i.clip.xy), 0);
  let sz = F.cam.w / max(d, 1e-9);
  let r = length(i.q);
  if (r > 1.0) { discard; }
  var a: f32;
  if (i.k.y < 0.0) {
    a = exp(-r * r * 5.0) * (1.0 - r);
    a *= smoothstep(-0.6, 0.0, sz - i.k.x);
    if (i.k.x < 1.0) { a = exp(-r * r * 5.0) * (1.0 - r) * smoothstep(-0.05, 0.0, sz - i.k.x); }
  } else {
    if (sz < i.k.x) { discard; }
    let sharp = exp(-r * r * 28.0) * 1.6 + exp(-r * r * 6.0) * 0.12;
    let disc = (1.0 - smoothstep(0.7, 1.0, r)) * (0.85 + 0.2 * smoothstep(0.4, 0.9, r));
    a = mix(sharp, disc, i.k.y);
  }
  return vec4f(min(i.c * a, vec3f(60.0)) * F.time.z, 0.0);
}`;

// ---------------------------------------------------------------- fog
const FOG = FRAME + /* wgsl */`
@group(1) @binding(0) var depthT: texture_depth_2d;

fn fogN(w: vec3f, t: f32) -> vec2f {
  let n1 = vol(w * vec3f(0.0032, 0.0065, 0.0032) + vec3f(t * 0.003, 0.0, t * 0.0015)).r;
  let n2 = vol(w * 0.013 + vec3f(-t * 0.008, t * 0.002, 0.0)).g;
  return vec2f(n1, n2);
}
// 1 where the bank still stands, 0 where it has parted
fn fogGate(p: vec3f, n1: f32, n2: f32) -> f32 {
  let part = F.fx[3].y;
  if (part <= 0.0) { return 1.0; }
  let ahead = max(-p.z, 0.0);
  let lateral = abs(p.x - ahead * F.fog.z) / (ahead + 60.0);
  // the seam opens first at the heart of the castle and rolls outward
  let open = part * 2.0 - 0.4;
  let e = lateral + (n1 - 0.5) * 0.9 + (n2 - 0.5) * 0.35 + abs(p.y / (ahead + 60.0) - 0.16) * 0.5;
  var g = smoothstep(open - 0.15, open + 0.45, e);
  if (p.z > 0.0) { g = 1.0 - smoothstep(0.5, 1.0, part); }
  return mix(1.0, g, smoothstep(0.0, 0.12, part));
}
fn fogD(p: vec3f, rd: vec3f) -> vec2f {
  let dens = F.fx[3].x; let part = F.fx[3].y; let t = F.fx[3].z;
  var w = p; w.z -= F.fx[2].w; // anchored to the world
  let dist = length(p.xz);
  var d = 0.0; var sh = 0.5;
  if (dens > 1e-5) {
    let nn = fogN(w, t); let n1 = nn.x; let n2 = nn.y;
    let n = n1 * 0.65 + n2 * 0.35;
    let gate = fogGate(p, n1, n2);
    let top = mix(330.0, 110.0, part) * (0.7 + 0.6 * n1);
    let hgt = 1.0 - smoothstep(top * 0.45, top, p.y);
    let veil = F.fx[1].w;
    let el = rd.y + (n1 - 0.5) * 0.12;
    let hv = mix(1.0, 1.0 - smoothstep(0.5, 0.75, el), veil);
    // while closed the layered banks carry the look and this is only a thin haze between them
    let closed = 1.0 - smoothstep(0.0, 0.25, part);
    let body = mix(mix(0.55 + 1.1 * smoothstep(0.25, 0.75, n), 0.22 + 0.3 * n, closed), 1.9 * smoothstep(0.3, 0.75, n), smoothstep(0.1, 0.6, part));
    let bank = 0.25 * smoothstep(4.0, 40.0, dist) + smoothstep(40.0, 140.0, dist);
    d = dens * hgt * hv * gate * body * bank;
    sh = n;
  }
  // low drifting mist that lingers on the water
  let mist = F.fx[3].w;
  if (mist > 0.0 && p.y < 8.0) {
    let m1 = vol(vec3f(w.x * 0.03 + t * 0.01, w.y * 0.08, w.z * 0.03 + t * 0.004)).r;
    let m2 = vol(vec3f(w.x * 0.11 - t * 0.02, w.y * 0.2, w.z * 0.11)).a;
    d += mist * exp(-max(p.y, 0.0) / 1.6) * smoothstep(0.35, 0.8, m1 * 0.75 + m2 * 0.35) * smoothstep(2.5, 12.0, dist) * 0.04;
    // a low sheet of vapour over the water while the boat gathers itself
    d += F.fog.w * exp(-max(p.y, 0.0) / 0.7) * (0.3 + smoothstep(0.3, 0.75, m1 * 0.7 + m2 * 0.4)) * smoothstep(1.0, 5.0, dist) * 0.2;
  }
  return vec2f(d, sh);
}

// Billow field on a bank. q in units of the bank's distance, so every bank has a similar apparent scale.
fn billow(q: vec2f, s: f32) -> f32 {
  let a = vol(vec3f(q * vec2f(0.32, 0.9), s)).r;
  let b = vol(vec3f(q * vec2f(0.8, 2.0) + 0.37, s + 0.21)).g;
  let c = vol(vec3f(q * vec2f(2.0, 4.5) + 0.71, s + 0.53)).a;
  return a * 0.6 + b * 0.3 + c * 0.1;
}

struct Bank { c: vec3f, a: f32, t: f32 };
// One bank of fog standing at distance D. Successive banks rise higher, so their crests overlap in depth.
fn bank(i: i32, o: vec3f, rd: vec3f, fwd: f32) -> Bank {
  var B: Bank; B.a = 0.0; B.c = vec3f(0.0); B.t = 1e9;
  var Ds = array<f32, 6>(16.0, 32.0, 60.0, 105.0, 180.0, 300.0);
  var Hs = array<f32, 6>(0.04, 0.085, 0.14, 0.22, 0.33, 0.55);
  var As = array<f32, 6>(0.5, 0.62, 0.72, 0.8, 0.88, 1.0);
  let fi = f32(i); let D = Ds[i];
  let hl = length(rd.xz); if (hl < 1e-3) { return B; }
  let dir = rd.xz / hl;
  // banks are fixed in the world ahead; the boat closes on them slowly
  let adv = (F.fx[2].w - 12.0) * 0.35 * saturate(-dir.y + 0.3);
  let Dd = max(D - adv, D * 0.6);
  let t = Dd / hl;
  let p = o + rd * t;
  B.t = t;
  let tm = F.fx[3].z; let part = F.fx[3].y;
  let az = atan2(dir.x, -dir.y);
  let el = p.y / Dd;
  let drift = tm * (0.012 - fi * 0.0016) * select(1.0, -0.7, (i & 1) == 1);
  // the banks slide apart as the seam opens
  let side = sign(az - atan(F.fog.z));
  let q = vec2f(az + drift - side * part * 0.25, el);
  let s = fi * 0.173 + 0.05;
  let crest = vol(vec3f(q.x * 0.35, 0.3, s)).r;
  let crest2 = vol(vec3f(q.x * 1.1, 0.7, s + 0.1)).g;
  let n = billow(q + vec2f(0.0, -tm * 0.002), s);
  var top = Hs[i] * (0.5 + 1.0 * crest) + (crest2 - 0.5) * Hs[i] * 0.5;
  top *= mix(1.0, 0.55, smoothstep(0.2, 0.9, part));
  let soft = 0.014 + Hs[i] * 0.36;
  let depth = top - el + (n - 0.5) * soft * 2.0;
  var a = smoothstep(-soft * 0.6, soft, depth);
  // wisps inside the nearer banks
  let wisp = smoothstep(0.25, 0.7, n);
  a *= mix(0.4 + 0.6 * wisp, 0.75 + 0.25 * wisp, saturate(fi / 4.0));
  a *= As[i];
  if (i == 5) {
    // the last wall: opaque while closed
    let veil = F.fx[1].w;
    a = max(a, 1.0 - veil * smoothstep(0.5, 0.75, rd.y + (n - 0.5) * 0.15));
    a = mix(a, smoothstep(-soft, soft, depth) * (0.5 + 0.5 * wisp), smoothstep(0.1, 0.5, part));
  }
  // parting
  var w = p; w.z -= F.fx[2].w;
  let nn = fogN(w, tm);
  let gate = fogGate(p, nn.x, nn.y * 0.5 + n * 0.5);
  a *= gate * mix(1.0, 0.35 + 0.65 * smoothstep(0.3, 0.7, n), smoothstep(0.2, 0.7, part));
  if (a <= 0.002) { return B; }

  // shading: moonlit crests, shaded bellies, paler with distance
  let base = F.fx[4].rgb;
  let far = fi / 5.0;
  let above = billow(q + vec2f(-0.03, 0.05 + Hs[i] * 0.1), s);
  let relief = saturate(0.5 + (n - above) * 2.0);
  let crown = exp(-max(depth, 0.0) / (soft * 1.5 + 0.01));
  let belly = saturate(el / max(top, 0.01));
  var lit = 0.32 + 0.55 * belly + 1.15 * crown * (0.6 + 0.8 * relief) + (relief - 0.5) * 0.55 + (n - 0.5) * 0.7;
  if (i == 5) { lit = 0.75 + 0.5 * saturate(el / 0.5) + (n - 0.5) * 0.9 + (relief - 0.5) * 0.3; }
  lit = max(lit, 0.2);
  let tint = mix(vec3f(0.82, 0.92, 1.08), vec3f(1.05, 1.02, 1.05), far);
  var c = base * tint * mix(0.6, 1.3, far) * lit;
  // a broad moon glow high on the left
  let mg = pow(saturate(dot(rd, normalize(vec3f(-0.55, 0.45, -0.7)))), 4.0);
  c += base * vec3f(0.9, 1.0, 1.2) * mg * (0.3 + 0.9 * far) * (0.5 + relief);
  // castle light soaking through from behind
  let deep = smoothstep(0.3, 1.0, far);
  c += vec3f(1.0, 0.58, 0.26) * F.fx[4].w * (fwd * 0.85 + 0.15) * deep * exp(-el * 4.0) * (0.4 + 1.2 * (1.0 - n));
  // lantern warmth on the nearest bank
  let ld = p - F.fx[6].xyz;
  c += vec3f(1.0, 0.55, 0.22) * F.fx[6].w * 0.5 / (1.0 + dot(ld, ld) * 0.05);
  B.c = c; B.a = saturate(a);
  return B;
}

@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let dim = vec2f(textureDimensions(depthT));
  let dz = textureLoad(depthT, vec2i(i.uv * dim), 0);
  let ndc = vec2f(i.uv.x * 2.0 - 1.0, 1.0 - i.uv.y * 2.0);
  let b4 = F.ivp * vec4f(ndc, max(dz, 1e-6), 1.0);
  let ro = F.cam.xyz;
  let far = b4.xyz / b4.w;
  var rd = far - ro; var tmax = length(rd); rd /= tmax;
  if (dz <= 0.0) { tmax = 3000.0; }
  let refl = F.misc.y > 0.5;
  var o = ro;
  if (refl) { // start at the water plane
    if (rd.y <= 1e-4) { return vec4f(0.0); }
    let t0 = -ro.y / rd.y; o = ro + rd * t0; tmax -= t0;
  } else if (rd.y < -1e-4) { tmax = min(tmax, -ro.y / rd.y); }
  let veilK = F.fog.x * select(smoothstep(6.0, 20.0, tmax), 1.0, refl);
  let full = tmax;
  tmax = min(tmax, 900.0);
  if (tmax < 2.0) { return vec4f(0.0, 0.0, 0.0, veilK); }
  let N = select(28, 12, refl);
  let j = ign(i.pos.xy + F.time.w * 5.588);
  var T = 1.0; var acc = vec3f(0.0);
  let base = F.fx[4].rgb;
  let toC = normalize(vec3f(F.fog.z, 0.16, -1.0));
  let fwd = pow(saturate(dot(rd, toC)), 5.0);
  let moon = pow(saturate(dot(rd, F.keyDir.xyz)), 6.0);
  let part = F.fx[3].y;
  let bankK = saturate(F.fx[3].x / 0.024);
  var prev = 1.5;
  var lastC = base;
  var bi = 0;
  var nb: Bank; nb.t = 1e9;
  if (bankK > 0.0) { nb = bank(0, o, rd, fwd); }
  for (var k = 0; k < N; k++) {
    let f1 = (f32(k) + 1.0) / f32(N);
    let t1 = 1.5 + (tmax - 1.5) * f1 * f1;
    // composite any banks crossed in this step
    while (bankK > 0.0 && bi < 6 && nb.t <= t1) {
      let al = nb.a * bankK * smoothstep(0.0, 0.25, (tmax - nb.t) / max(nb.t, 1.0) + select(0.0, 1.0, bi == 5));
      if (al > 0.0) { acc += T * al * nb.c; T *= 1.0 - al; lastC = nb.c; }
      bi++;
      if (bi < 6) { nb = bank(bi, o, rd, fwd); }
    }
    if (T < 0.01) { acc += T * lastC; T = 0.0; break; }
    let dt = t1 - prev; let t = prev + dt * j; prev = t1;
    let p = o + rd * t;
    let ds = fogD(p, rd);
    let d = ds.x;
    if (d > 1e-5) {
      let al = 1.0 - exp(-d * dt);
      let up = saturate(p.y / 160.0);
      var w = p; w.z -= F.fx[2].w;
      let above = vol((w + vec3f(10.0, 28.0, -10.0)) * vec3f(0.0032, 0.0065, 0.0032) + vec3f(F.fx[3].z * 0.003, 0.0, F.fx[3].z * 0.0015)).r;
      let lit = saturate(0.55 + (ds.y - above) * 2.2);
      var c = base * (0.5 + 1.0 * up) * (0.3 + 1.6 * lit);
      c += base * moon * 1.2;
      let deep = smoothstep(30.0, 300.0, -p.z);
      c += vec3f(1.0, 0.58, 0.26) * F.fx[4].w * (fwd * 0.85 + 0.15) * deep * exp(-p.y / 180.0) * (0.5 + ds.y);
      lastC = c;
      let ld = p - F.fx[6].xyz;
      c += vec3f(1.0, 0.55, 0.22) * F.fx[6].w * 0.35 / (1.0 + dot(ld, ld) * 0.15);
      // lingering gold of the unmaking
      let gd = p - vec3f(F.glow.x, 1.5, F.glow.z);
      c += vec3f(1.0, 0.62, 0.3) * F.fog.w * 0.12 / (1.0 + dot(gd, gd) * 0.04) + base * F.fog.w * 1.0;
      acc += T * al * c; T *= 1.0 - al;
      if (T < 0.01) { acc += T * c; T = 0.0; break; }
    }
  }
  // while the boat gathers itself, a faint luminous haze lies on the water
  if (F.fog.w > 0.0 && !refl && rd.y < -1e-4 && (ro.y + rd.y * full) < 0.03) {
    let wp = ro + rd * full + vec3f(0.0, 0.0, -F.fx[2].w);
    let hn = vol(vec3f(wp.x * 0.08 + F.fx[3].z * 0.02, 0.4, wp.z * 0.16)).r * 0.7 + vol(vec3f(wp.x * 0.3, 0.1, wp.z * 0.5 - F.fx[3].z * 0.03)).g * 0.3;
    let gd = length(wp.xz - vec2f(F.glow.x, F.glow.z - F.fx[2].w));
    let k = F.fog.w * smoothstep(1.0, 5.0, full) * (0.25 + 0.5 * smoothstep(0.3, 0.75, hn));
    let hc = base * 1.5 + vec3f(1.0, 0.62, 0.3) * 0.05 * exp(-gd * 0.35);
    acc = acc * (1.0 - k) + hc * k; T *= 1.0 - k;
  }
  // guarantee: nothing of the far shore shows through a closed bank
  let seal = F.fog.y * smoothstep(select(90.0, 50.0, refl), select(220.0, 130.0, refl), full) * mix(1.0, 1.0 - smoothstep(0.5, 0.72, rd.y), F.fx[1].w);
  if (seal > 0.0 && T > 0.0) {
    var sc = mix(base * 0.8, lastC, 0.7);
    if (bankK > 0.0) { let wb = bank(5, o, normalize(vec3f(rd.x, max(rd.y, 0.01), rd.z)), fwd); sc = mix(sc, wb.c, step(0.01, wb.a)); }
    let k = T * seal;
    acc += k * sc; T -= k;
  }
  return vec4f(acc * F.time.z * (1.0 - veilK), 1.0 - T * (1.0 - veilK));
}`;
const FOGUP = /* wgsl */`
@group(0) @binding(0) var t: texture_2d<f32>;
@group(0) @binding(1) var s: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(t));
  var c = vec4f(0.0);
  for (var y = -1; y <= 1; y++) { for (var x = -1; x <= 1; x++) { c += textureSampleLevel(t, s, i.uv + vec2f(f32(x), f32(y)) * px * 1.2, 0.0) * (1.0 / (1.0 + f32(x * x + y * y))); } }
  return c / 4.3333;
}`;

// ---------------------------------------------------------------- grade (scene referred)
const GRADE = /* wgsl */`
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> G: array<vec4f, 4>;
// G0 gain rgb, saturation ; G1 shadow tint, vignette ; G2 exposure scale, glow, 0, 0 ; G3 lift
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f {
  var c = textureLoad(src, vec2i(i.pos.xy), 0).rgb * G[2].x;
  c *= G[0].rgb;
  let l = dot(c, vec3f(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3f(l), c, G[0].w), vec3f(0.0));
  c *= mix(G[1].rgb, vec3f(1.0), smoothstep(0.0, 0.25, l));
  let q = (i.uv - 0.5) * vec2f(1.25, 1.0);
  c *= 1.0 - G[1].w * smoothstep(0.25, 0.95, length(q));
  c += G[3].rgb;
  return vec4f(c / G[2].x, 1.0);
}`;

export async function createFx(stage, kit, cells) {
  const ctx = stage.ctx, B = ctx.BLEND;
  // ---- pages buffer
  const R = rng(99);
  const all = [...cells.values()];
  let maxT = 0; for (const e of all) for (const s of e.pts) maxT = Math.max(maxT, releaseAt(s.p, e.grp, DIS_O) + 1);
  const list = [];
  for (const e of all) {
    if (e.area < 0.008) continue;
    const dens = e.grp === 3 ? 2.2 : e.grp === 2 ? 5.5 : e.grp === 4 ? 2 : 5.0;
    const want = Math.min(e.area, 0.2) * dens;
    const cnt = Math.floor(want + R());
    for (let i = 0; i < cnt; i++) list.push(e);
  }
  const data = new Float32Array(Math.max(1, list.length) * 16);
  list.forEach((e, i) => {
    const s = e.pts[Math.floor(R() * e.pts.length)], c = s.p, ax = e.ax;
    // peel toward the inside of the room
    let n = s.n.slice();
    if (e.grp !== 2) { const sg = ax === 1 ? (e.grp === 1 ? -1 : 1) : -Math.sign(c[ax] - (ax === 2 ? -0.1 : 0)) || 1; n = [0, 0, 0]; n[ax] = sg; }
    else if (Math.sign(n[ax]) !== (Math.sign(e.s) || 1) && Math.abs(e.s) > e.area * 0.5) n = n.map((v) => -v);
    const t = releaseAt(c, e.grp, DIS_O) + (R() - 0.5) * 0.5;
    // a few broad folios, many ordinary leaves, a scatter of scraps
    const u = R();
    let size = u < 0.12 ? R.range(1.25, 1.7) : u < 0.6 ? R.range(0.75, 1.15) : R.range(0.35, 0.7);
    if (e.grp === 2) size *= 0.85;
    const aspect = u < 0.6 ? R.range(0.66, 0.8) : R.range(0.45, 1.0);
    const curl = (R() < 0.8 ? 1 : -1) * R.range(0.6, 3.2) * (R() < 0.15 ? 1.5 : 1);
    const life = R.range(6, 11.5) * (size < 0.7 ? 0.85 : 1);
    // neighbours tend to join the same ribbon
    const strand = Math.max(0, Math.min(2, Math.floor(((c[1] - 0.2) / 2.6) * 3 + (R() - 0.5) * 0.7)));
    data.set([c[0], c[1], c[2], t, n[0], n[1], n[2], size, e.c[0] / e.area, e.c[1] / e.area, e.c[2] / e.area, R(), strand, aspect, curl, life], i * 16);
  });
  const nPages = list.length;
  const pb = kit.sbo('pages', data);
  const L2 = kit.layout(['b']), L1 = kit.layout(['d']);
  const g2 = kit.bg(L2, [pb]);
  const upL = kit.layout(['t', 's'], GPUShaderStage.FRAGMENT), grL = kit.layout(['t', 'u'], GPUShaderStage.FRAGMENT);

  const [pm, mm, fogP, upP, grP] = await Promise.all([
    kit.mod('pages', PAGE), kit.mod('motes', MOTES),
    kit.fs('fog', FOG, kit.pl(stage.L0, L1)),
    kit.fs('fogUp', FOGUP, kit.pl(upL), { blend: B.premult }),
    kit.fs('grade', GRADE, kit.pl(grL)),
  ]);
  const PL = kit.pl(stage.L0, stage.L1, L2);
  const vertex = { module: pm, entryPoint: 'vs' };
  const [pPre, pMain, pMote] = await Promise.all([
    kit.pipe({ label: 'pages.pre', layout: PL, vertex, fragment: { module: pm, entryPoint: 'fsPre', targets: [{ format: 'rgba16float' }] }, primitive: { cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'greater' } }),
    kit.pipe({ label: 'pages.main', layout: PL, vertex, fragment: { module: pm, entryPoint: 'fs', targets: [{ format: 'rgba16float' }] }, primitive: { cullMode: 'none' }, depthStencil: { format: 'depth32float', depthWriteEnabled: false, depthCompare: 'greater-equal' } }),
    kit.pipe({ label: 'motes', layout: kit.pl(stage.L0, L1, L2), vertex: { module: mm, entryPoint: 'vs' }, fragment: { module: mm, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: B.additive }] }, primitive: { cullMode: 'none' } }),
  ]);
  const NM = N_RISE + N_PAGE + N_BUILD + N_DUST + N_SPRAY + N_LAKE + N_PEN + N_HALO;

  const fx = { pages: false, nPages, maxT, fog: false, motes: true, count: 0, grade: { gain: [1, 1, 1], sat: 1, shadow: [1, 1, 1], vig: 0.2, lift: [0, 0, 0] } };
  const NV = 6 * 10 * 6;
  stage.extra.push({
    pre(p) { if (!fx.pages) return; p.setPipeline(pPre); p.setBindGroup(1, stage.bgNoAO); p.setBindGroup(2, g2); p.draw(NV, nPages); },
    main(p) { if (!fx.pages) return; p.setPipeline(pMain); p.setBindGroup(2, g2); p.draw(NV, nPages); kit.gpu.countDraw((NV / 3) * nPages); },
  });

  // per-view caches
  const cache = new Map();
  const forView = (view, depth) => {
    let c = cache.get(view);
    if (!c || c.ver !== view.version) {
      c?.tex.destroy();
      const w = Math.max(1, view.width >> 1), h = Math.max(1, view.height >> 1);
      const tex = kit.gpu.createTexture({ label: 'letter.fog', size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING, tag: TAG });
      const v = tex.createView();
      c = { ver: view.version, tex, v, d: kit.bg(L1, [depth]), up: kit.bg(upL, [v, kit.sLin]) };
      cache.set(view, c);
    }
    return c;
  };
  const drawMotes = (p, v, c, first = 0, n = NM) => { p.setPipeline(pMote); p.setBindGroup(0, v.bg); p.setBindGroup(1, c.d); p.setBindGroup(2, g2); p.draw(6, n, 0, first); };

  stage.passes.push(ctx.renderer.addPass({ name: 'letter.fog', stage: 'afterTransparent', order: 100, views: ['main', 'reflection'], owner: TAG, enabled: false, execute(c) {
    const v = stage.viewFor(c); if (!v) return;
    const refl = v !== stage.views.main;
    if (!fx.fog && !(refl && fx.motes)) return;
    const k = forView(c.view, c.depthView);
    if (fx.fog) {
      kit.draw(c.encoder, 'fog', k.v, fogP, [v.bg, k.d]);
      kit.draw(c.encoder, 'fogUp', c.colorView, upP, [k.up], 'load');
    }
    if (refl && fx.motes && fx.reflMotes) {
      const p = c.beginPass('letter.motesR', { depth: null });
      drawMotes(p, v, k, 0, N_RISE + N_PAGE + N_BUILD);
      drawMotes(p, v, k, N_RISE + N_PAGE + N_BUILD + N_DUST + N_SPRAY, N_LAKE);
      p.end();
    }
  } }));

  const gU = kit.ubo('grade', 16);
  let gcache = new Map(), gver = -1;
  fx.effect = ctx.post.addEffect({ name: 'letter.fx', slot: 'custom', order: 350, owner: TAG, enabled: false, execute(c) {
    if (gver !== ctx.post.version) { gcache = new Map(); gver = ctx.post.version; }
    let g = gcache.get(c.input); if (!g) gcache.set(c.input, (g = kit.bg(grL, [c.input, gU.buf])));
    const G = fx.grade, ex = 1 / Math.max(stage.get('time')[2], 1e-4);
    gU.v3(0, G.gain, G.sat); gU.v3(1, G.shadow, G.vig); gU.set(2, ex, 0, 0, 0); gU.v3(3, G.lift, 0); gU.up();
    const p = kit.gpu.beginRenderPass(c.encoder, 'letter.post', { colorAttachments: [{ view: c.output, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] });
    p.setPipeline(grP); p.setBindGroup(0, g); p.draw(3);
    if (fx.motes) drawMotes(p, stage.views.post, forView(c.view, c.depth));
    p.end();
  } });
  fx.destroy = () => { fx.effect.remove(); for (const c of cache.values()) c.tex.destroy(); cache.clear(); };
  return fx;
}
