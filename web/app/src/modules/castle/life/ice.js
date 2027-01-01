// Icicles and snow lips along eaves: instanced runs that grow with snow cover.
import { rng, num, okP, clamp, hash, rawGeo, chan, regMat, LIFE_WGSL, f, TAU, noise2 } from './util.js';

const LIP_RISE = 0.12;
const RUN = 2.4;          // nominal metres per instance
const D0 = 28, D1 = 75, D2 = 170;

const CODE = LIFE_WGSL + /* wgsl */`
fn castleLife_vn(x: f32) -> f32 { let i = floor(x); let t = x - i; let u = t * t * (3.0 - 2.0 * t); return mix(castleLife_h(i), castleLife_h(i + 1.0), u); }
`;

// icicle vertex: pos = (along, -t, 0), normal = radial * profile, user = (seed, 0), color = (len, radius, threshold, priority)
// lip vertex: pos = (along, y, z), user.y = 1
const VERT = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; // x run length, y k, z seed, w open ends (1 start, 2 end)
  let M = (*v).model;
  let o = (*v).origin;
  let ax = M[0].xyz;            // full run vector (instance X axis spans the run, centred)
  let side = M[2].xyz;
  let lp = (*v).localPos;
  let ch = (*v).color;
  let snow = world.weather2.y;
  let along = lp.x;             // -0.5..0.5
  let base = o + ax * along;
  let flags = u32(ip.w + 0.5);
  let e0 = (along + 0.5) * ip.x; let e1 = (0.5 - along) * ip.x;
  var ends = 1.0;
  if ((flags & 1u) != 0u) { ends *= smoothstep(0.0, 0.35, e0); }
  if ((flags & 2u) != 0u) { ends *= smoothstep(0.0, 0.35, e1); }
  // world-coherent clustering so neighbouring runs agree
  let wq = dot(base, vec3f(0.71, 0.37, 0.63));
  let clus = smoothstep(0.12, 0.8, castleLife_vn(wq * 0.35) * 0.6 + castleLife_vn(wq * 1.3 + 31.0) * 0.4);
  let k = ip.y;
  let dist = distance(base, view.camPos.xyz);
  let fadeFar = 1.0 - smoothstep(${f(D2 * 0.7)}, ${f(D2)}, dist);
  let dirA = normalize(vec3f(ax.x, 0.0, ax.z) + vec3f(1e-6, 0.0, 0.0));

  if ((*v).user.y > 0.5) {
    // ---- snow lip ----
    let g = smoothstep(0.08, 0.7, snow) * fadeFar;
    let lump = (0.55 + 0.6 * castleLife_vn(wq * 1.9) + 0.35 * castleLife_vn(wq * 6.1 + 7.0)) * (0.75 + 0.5 * clus);
    let s = g * lump * clamp(0.6 + 0.4 * k, 0.5, 1.4) * ends;
    let n = (*v).localNormal;
    // recorded lines usually sit at the drip edge under a fascia, so the bead rides a little above
    (*v).worldPos = base + vec3f(0.0, ${f(LIP_RISE)} * min(g * 2.0, 1.0), 0.0) + (side * lp.z * 0.85 + vec3f(0.0, lp.y * 0.8, 0.0)) * s;
    (*v).worldNormal = normalize(side * n.z + vec3f(0.0, n.y, 0.0));
    (*v).color = vec4f(1.0, ch.g, 0.0, 0.0);
    (*v).extra = vec4f(ch.r, 0.0, 0.0, 0.0);
    (*v).localPos = vec3f(1.0, 0.0, 0.0);
    return;
  }
  // ---- icicle ----
  let r = castleLife_h2(vec2f((*v).user.x * 97.0, ip.z * 613.0));
  let r2 = fract(r * 57.31 + ch.a);
  // density mask: skip icicles beyond the run's share, favour clusters
  let share = clamp(ip.x / ${f(RUN)}, 0.0, 1.5);
  let present = step(ch.a, share * (0.28 + clus * 0.95) * clamp(0.5 + 0.5 * k, 0.3, 1.3));
  let thr = 0.08 + ch.b * 0.35 + (1.0 - clus) * 0.2;
  let grow = smoothstep(thr, thr + 0.35, snow) * present * fadeFar;
  if (grow < 0.02) { (*v).worldPos = base; (*v).extra = vec4f(1.0, 0.0, 0.0, 0.0); return; }
  let len = (0.1 + ch.r * ch.r * 0.9 + ch.r * ch.r * ch.r * ch.r * 0.5) * (0.5 + 0.9 * clus) * (0.6 + 0.8 * r) * clamp(k, 0.3, 2.5) * grow * (0.5 + 0.5 * ends);
  var rad = (0.008 + 0.042 * pow(len, 0.7) * (0.6 + 0.8 * ch.g)) * (0.4 + 0.6 * grow);
  rad = max(rad, castleLife_px(dist) * 0.6);
  let t = -lp.y;
  let n = (*v).localNormal; // x, z radial * profile ; y profile
  let prof = length(n.xz);
  let rd = (dirA * n.x + side * n.z);
  let wob = (vec3f(dirA) * (r - 0.5) + side * (r2 - 0.5)) * 0.06 * len * t * t;
  let jit = dirA * (r2 - 0.5) * 0.14 + side * (r - 0.5) * 0.04;
  let lumpR = 1.0 + 0.18 * sin(t * len * 38.0 + r * 20.0) * (1.0 - t);
  (*v).worldPos = base + jit + rd * rad * lumpR + wob - vec3f(0.0, t * len - 0.03, 0.0);
  (*v).worldNormal = normalize(rd / max(prof, 0.05) + vec3f(0.0, -0.25 - t * 0.3, 0.0) + vec3f(1e-4));
  (*v).uv = vec2f((*v).uv.x + r * 7.0, t * len);
  (*v).color = vec4f(0.0, r, t, r2);
  (*v).extra = vec4f(mix(0.7, 1.0, saturate1(t * 3.0)), 0.0, 0.0, 0.0);
  (*v).localPos = vec3f(0.0, t, len);
}`;

const SURF = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  (*s).alpha = 1.0; (*s).snowMask = 0.0; (*s).wetMask = 0.0;
  let P = si.worldPos;
  if (si.localPos.x > 0.5) {
    let n = c_det(P.xz * 1.7 + P.y, 1, max(0.0, log2(si.footprint * 1700.0)));
    (*s).albedo = vec3f(0.80, 0.83, 0.88) * (0.95 + 0.08 * n.b);
    (*s).roughness = 0.62; (*s).specular = 0.4;
    (*s).normal = normalize(si.normal + vec3f(n.x - 0.5, 0.3, n.y - 0.5) * 0.8);
    (*s).translucency = 0.0; (*s).metallic = 0.0;
    return;
  }
  let t = si.color.z;
  let n = c_det(vec2f(si.uv.x * 0.15, si.uv.y * 1.3), 0, max(0.0, log2(si.footprint * 1300.0)));
  let st = c_det(vec2f(si.uv.x * 0.5, si.uv.y * 0.25), 2, 1.0).r;
  let ring = sin(si.uv.y * 60.0 + n.r * 12.0) * saturate1(1.0 - si.footprint * 80.0);
  // milky, aerated ice near the root; clearer and bluer toward the tip
  let milk = saturate1(0.85 - t * 1.4 + (n.r - 0.5) * 1.4 + (st - 0.5) * 0.8);
  let nv = saturate1(dot(si.normal, si.V));
  var alb = mix(vec3f(0.26, 0.34, 0.40), vec3f(0.64, 0.71, 0.77), milk);
  alb *= 0.7 + 0.4 * nv;
  (*s).albedo = alb;
  (*s).roughness = clamp(mix(0.06, 0.28, milk) + ring * 0.03, 0.05, 1.0);
  (*s).specular = 0.7;
  (*s).translucency = 0.8;
  // light piped down the icicle keeps tips luminous in shade
  (*s).emissive = ambientDiffuse(P, vec3f(0.0, 1.0, 0.0), 0.0) * vec3f(0.10, 0.15, 0.20) * (0.4 + t) * (1.0 - milk * 0.5);
  (*s).normal = normalize(si.normal + vec3f(n.g - 0.5, ring * 0.3, n.a - 0.5) * 0.6);
}`;

function iceMesh(mat, lod) {
  const g = rawGeo(mat, 2048); const R = rng(77 + lod * 0);
  const count = [30, 18, 10][lod], sides = [7, 4, 3][lod];
  const rings = lod === 0 ? [[0, 1.7], [0.05, 1.15], [0.14, 0.95], [0.26, 0.85], [0.4, 0.72], [0.55, 0.58], [0.7, 0.42], [0.85, 0.25], [1, 0.03]]
    : lod === 1 ? [[0, 1.3], [0.15, 0.95], [0.55, 0.55], [1, 0.03]] : [[0, 1.5], [1, 0.1]];
  // shared layout so LODs agree on the prominent icicles
  const L = [];
  for (let i = 0; i < 30; i++) L.push({ x: (i + R()) / 30 - 0.5, len: R(), rad: R(), thr: R(), pri: R(), s: R() });
  L.forEach((c, i) => { c.pri = ((i * 11) % 30) / 30; });
  L.sort((a, b) => b.len - a.len);
  for (let i = 0; i < count; i++) {
    const c = L[i];
    chan(g, c.len, c.rad, c.thr, c.pri);
    g.user(c.s, 0);
    const b = g.nv, ph = R() * TAU;
    for (const [t, p] of rings) for (let s = 0; s <= sides; s++) {
      const a = ph + (s / sides) * TAU;
      g.vraw(c.x, -t, 0, Math.cos(a) * p, 0.001, Math.sin(a) * p, s / sides, t);
    }
    for (let j = 0; j < rings.length - 1; j++) for (let s = 0; s < sides; s++) {
      const a = b + j * (sides + 1) + s, d = a + sides + 1;
      // x->dirA, z->side. side = cross(dirA, up) ... winding fixed below by choosing side consistently
      g.qi(a, a + 1, d + 1, d);
    }
  }
  // snow lip: symmetric rounded bead
  const prof = lod === 0 ? [[0, -0.13], [-0.05, -0.1], [-0.09, -0.03], [-0.09, 0.04], [-0.05, 0.09], [0, 0.105], [0.05, 0.09], [0.09, 0.04], [0.09, -0.03], [0.05, -0.1], [0, -0.13]]
    : lod === 1 ? [[0, -0.12], [-0.09, 0], [-0.05, 0.09], [0.05, 0.09], [0.09, 0], [0, -0.12]] : [[-0.08, -0.08], [0, 0.1], [0.08, -0.08]];
  const segs = [10, 5, 2][lod], b = g.nv, m = prof.length;
  g.user(0, 1);
  for (let i = 0; i <= segs; i++) for (let j = 0; j < m; j++) {
    const [z, y] = prof[j];
    chan(g, y < -0.05 ? 0.7 : 1, 0, 0, 1);
    const l = Math.hypot(z, y) || 1;
    g.vraw(i / segs - 0.5, y, z, 0, y / l, z / l, 0, 0);
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < m - 1; j++) { const a = b + i * m + j; g.qi(a, a + 1, a + m + 1, a + m); }
  return g.build();
}

export async function createIce(C, ctx, M, S) {
  const recs = (Array.isArray(C.icicles) ? C.icicles : []).filter((r) => r && okP(r.a) && okP(r.b));
  const out = { segments: recs.length, runs: 0, length: 0, batch: null, update() {} };
  if (!recs.length) return out;

  // find shared endpoints so chained runs (e.g. round towers) keep a continuous lip
  const key = (p) => `${Math.round(p[0] * 20)},${Math.round(p[1] * 20)},${Math.round(p[2] * 20)}`;
  const deg = new Map();
  for (const r of recs) for (const p of [r.a, r.b]) { const k = key(p); deg.set(k, (deg.get(k) || 0) + 1); }

  let total = 0; const segs = [];
  for (const r of recs) {
    const d = [r.b[0] - r.a[0], r.b[1] - r.a[1], r.b[2] - r.a[2]], L = Math.hypot(...d), H = Math.hypot(d[0], d[2]);
    const k = clamp(num(r.k, 1), 0, 4);
    if (L < 0.15 || H < L * 0.35 || k <= 0.01) continue;
    segs.push({ r, d, L, H, k }); total += L;
  }
  if (!segs.length) return out;
  out.length = total;
  const run = Math.max(RUN, total / 16000); // cap instance count on absurd inputs

  const sh = await M.makeShader({ name: 'castle_life_ice', code: CODE, vertex: VERT, surface: SURF });
  if (sh.failed) return out;
  const mat = regMat(ctx, 'ice', sh, { color: [0.7, 0.78, 0.85], roughness: 0.2, translucency: 0.6, snow: 0, wet: 0, doubleSided: false });

  const data = [];
  for (const { r, d, L, H, k } of segs) {
    const n = Math.max(1, Math.round(L / run));
    const hx = d[0] / H, hz = d[2] / H;
    const openA = deg.get(key(r.a)) < 2, openB = deg.get(key(r.b)) < 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, c = [r.a[0] + d[0] * t, r.a[1] + d[1] * t, r.a[2] + d[2] * t];
      // broad world noise thins some stretches entirely
      const patch = noise2(c[0] * 0.08 + c[1] * 0.05, c[2] * 0.08, 5);
      data.push([c, [d[0] / n, d[1] / n, d[2] / n], [-hz, hx], L / n, k * (0.75 + 0.5 * (patch * 0.5 + 0.5)), hash(c[0], c[1], c[2]), (i === 0 && openA ? 1 : 0) | (i === n - 1 && openB ? 2 : 0)]);
    }
  }
  const lods = [D0, D1, D2].map((distance, i) => ({ mesh: iceMesh(mat, i), distance }));
  // The X axis carries the run vector; bounds are in that scaled space, so give a conservative sphere.
  const b = ctx.scene.addInstances(lods, { name: 'castle.life.ice', material: mat, count: data.length, bounds: [0, -0.3, 0, 0.75], boundsPadding: 0.8, castShadow: true, shadowDistance: 30, shelter: false, visible: false });
  const F = b.data; let o = b.dataOffset;
  for (const [c, a, s, L, k, sd, fl] of data) {
    F[o] = a[0]; F[o + 1] = 0; F[o + 2] = s[0]; F[o + 3] = c[0];
    F[o + 4] = a[1]; F[o + 5] = 1; F[o + 6] = 0; F[o + 7] = c[1];
    F[o + 8] = a[2]; F[o + 9] = 0; F[o + 10] = s[1]; F[o + 11] = c[2];
    F[o + 16] = L; F[o + 17] = k; F[o + 18] = sd; F[o + 19] = fl;
    o += 24;
  }
  b.markDirty(0, data.length);
  out.batch = b; out.runs = data.length;
  out.update = () => { const on = S.ice && ctx.world.effectiveSnow > 0.05; if (b.visible !== on) b.visible = on; };
  out.update();
  return out;
}
