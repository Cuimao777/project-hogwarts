// Sculpted cliff shells and procedural boulders.
import { Geo, pack4, sstep, sat, mix } from './util.js';
import { fetchCache } from './cache.js';
import { rockCode, ROCK_VERTEX, ROCK_SURFACE } from './rockShader.js';
import { TERRAIN_SHADE } from './terrainShader.js';
import { chutes } from './gen/chute.js';
import { rng, n3, fbm3, n2 } from './gen/noise.js';

function decode(c, e, mat) {
  const P = c[e.id + 'p'], N = new Int8Array(c[e.id + 'n'].buffer, c[e.id + 'n'].byteOffset, e.nv * 3), A = c[e.id + 'a'], I = c[e.id + 'i'], B = c[e.id + 'b'];
  const g = new Geo(e.nv, I.length); g.mat = mat;
  const sx = (e.mx[0] - e.mn[0]) / 65535, sy = (e.mx[1] - e.mn[1]) / 65535, sz = (e.mx[2] - e.mn[2]) / 65535;
  for (let i = 0; i < e.nv; i++) {
    g.ext = (A[i * 4] | (A[i * 4 + 1] << 8) | (B ? (A[i * 4 + 3] << 16) | (((8 + (B[i * 4] * 0.7 + B[i * 4 + 1] * 0.3) * 0.96) | 0) << 24) : 0)) >>> 0;
    g.col = (A[i * 4 + 2] | (128 << 8) | (255 << 24)) >>> 0;
    g.v(e.mn[0] + P[i * 3] * sx, e.mn[1] + P[i * 3 + 1] * sy, e.mn[2] + P[i * 3 + 2] * sz, N[i * 3] / 127, N[i * 3 + 1] / 127, N[i * 3 + 2] / 127);
  }
  const mask = I instanceof Uint16Array ? 0xffff : 0xffffffff; let prev = 0;
  for (let i = 0; i < I.length; i++) { prev = ((prev + I[i]) & mask) >>> 0; g.idx[i] = prev; }
  g.m = I.length;
  return g.build();
}

// ---- icosphere ----
const icoCache = {};
function ico(sub) {
  if (icoCache[sub]) return icoCache[sub];
  const t = (1 + Math.sqrt(5)) / 2;
  let V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let s = 0; s < sub; s++) {
    const mid = new Map(), nf = [];
    const m = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let i = mid.get(k); if (i === undefined) { i = V.length; V.push(norm([(V[a][0] + V[b][0]) / 2, (V[a][1] + V[b][1]) / 2, (V[a][2] + V[b][2]) / 2])); mid.set(k, i); } return i; };
    for (const [a, b, c] of F) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    F = nf;
  }
  return (icoCache[sub] = { V, F });
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }

/**
 * Angular boulder: a superellipsoid clipped by random fracture planes, with bedding steps.
 * Unit-ish size (radius ~1), base sunk below y=0.
 */
export function boulderGeo(seed, sub, mat, { sx = 1, sy = 0.7, sz = 0.85, cuts = 11, rough = 1, strata = 0.5, moss = 0.5, sharp = 0.7 } = {}) {
  const R = rng(seed), { V, F } = ico(sub);
  const planes = [];
  for (let i = 0; i < cuts; i++) { const n = norm([R.gauss(), R.gauss() * 0.8 + 0.2, R.gauss()]); planes.push([n[0], n[1], n[2], R.range(0.62, 0.95)]); }
  planes.push([0.1, -1, 0.05, 0.55]);
  const o = R() * 100, dipx = R.range(-0.3, 0.3), dipz = R.range(-0.3, 0.3);
  const P = V.map((d) => {
    // ray-cast against the convex fracture hull, softened
    let r = 1.25;
    for (const p of planes) { const dn = d[0] * p[0] + d[1] * p[1] + d[2] * p[2]; if (dn > 0.05) { const t = p[3] / dn; const k = 0.05; const h = sat(0.5 + (0.5 * (r - t)) / k); r = mix(r, t, h) - k * h * (1 - h); } }
    let x = d[0] * r, y = d[1] * r, z = d[2] * r;
    const w = (y + x * dipx + z * dipz) * 5 + o;
    const st = (w - Math.floor(w));
    let disp = fbm3(x * 1.6 + o, y * 1.6, z * 1.6, sub > 2 ? 4 : 2) * 0.07 * rough + (sub > 2 ? (st - 0.5) * 0.07 * strata : 0);
    if (sub > 2) disp -= Math.max(0, 0.08 - Math.abs(n3(x * 2.2 + o, y * 2.2, z * 2.2))) * 0.8 * rough;
    const k = 1 + disp;
    return [x * k * sx, y * k * sy + 0.25 * sy, z * k * sz];
  });
  // split normals on creases for crisp facets
  const fn = F.map(([a, b, c]) => { const u = [P[b][0] - P[a][0], P[b][1] - P[a][1], P[b][2] - P[a][2]], v = [P[c][0] - P[a][0], P[c][1] - P[a][1], P[c][2] - P[a][2]]; return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; });
  const fu = fn.map(norm), adj = V.map(() => []);
  F.forEach((f, i) => f.forEach((v) => adj[v].push(i)));
  const g = new Geo(F.length * 2, F.length * 3); g.mat = mat; g.col = pack4(moss, R(), 0, 1);
  const made = new Map();
  F.forEach((f, i) => {
    const ids = f.map((v) => {
      let n = [0, 0, 0], key = 0;
      for (const j of adj[v]) { const d = fu[i][0] * fu[j][0] + fu[i][1] * fu[j][1] + fu[i][2] * fu[j][2]; if (d > sharp) { n[0] += fn[j][0]; n[1] += fn[j][1]; n[2] += fn[j][2]; key += j; } }
      const k = v * 1e7 + (key % 1e7); let id = made.get(k);
      if (id === undefined) { n = norm(n); const p = P[v]; g.ext = pack4(mix(0.45, 1, sstep(-0.2, 0.5 * sy, p[1])), 0.5, 0, 0); id = g.v(p[0], p[1], p[2], n[0], n[1], n[2]); made.set(k, id); }
      return id;
    });
    g.tri(ids[0], ids[1], ids[2]);
  });
  return g.build();
}

export async function createRocks(ctx, land) {
  const sh = await ctx.renderer.createShader({ name: 'land.rock', code: rockCode(chutes(ctx.plan)), bindings: land.matBindings(), vertex: ROCK_VERTEX, surface: ROCK_SURFACE, shade: TERRAIN_SHADE });
  if (sh.failed) throw new Error('rock shader failed');
  const cliffMat = ctx.materials.register('terrain_cliff', { color: [0.1, 0.1, 0.1], roughness: 0.8, shader: sh, snow: 0, wet: 0, params: [1, 0, 0, 0] });
  const rockMat = ctx.materials.register('terrain_rock', { color: [0.1, 0.1, 0.1], roughness: 0.8, shader: sh, snow: 0, wet: 0, params: [2.2, 1, 0, 0] });
  const api = { shader: sh, cliffMat, rockMat, chunks: [], tris: 0, ledges: [] };

  try {
    const c = await fetchCache(new URL('./cache/cliffs.bin', import.meta.url));
    const R = rng(77);
    for (const ch of c.meta.chunks) {
      const hi = decode(c, ch.hi, cliffMat);
      api.tris += hi.indices.length / 3;
      // collect ledge points for vegetation
      const F = new Float32Array(hi.vertices), U = new Uint32Array(hi.vertices);
      for (let i = 0; i < hi.vertexCount; i += 9) {
        const o = i * 16; if (ch.r !== 'stacks' && F[o + 5] > 0.75 && F[o + 1] > 3 && (U[o + 7] & 255) > 120 && R() < 0.3) api.ledges.push([F[o], F[o + 1], F[o + 2], ch.r]);
      }
      const nearC = ch.r === 'castle' || ch.r === 'gorge', far = nearC ? 450 : 1400;
      const lo = ch.lo ? decode(c, ch.lo, cliffMat) : null;
      const lods = lo ? [{ mesh: hi, distance: far }, { mesh: lo, distance: 9000 }] : hi;
      const b = ctx.scene.add(lods, { name: 'cliff_' + ch.r, shadowDistance: 1500 });
      api.chunks.push(b);
      (api.cpu ||= []).push(hi);
      if (nearC) (api.shells ||= []).push({ region: ch.r, lods: [hi, lo].filter(Boolean).map((geo, i) => ({ geo, mesh: b.lods[i].mesh })) });
    }
  } catch (e) { console.warn('[terrain] cliff cache unavailable:', e.message); }

  // boulder library
  const kinds = [
    { sx: 1, sy: 0.75, sz: 0.85 }, { sx: 1.3, sy: 0.6, sz: 0.9, strata: 1 }, { sx: 0.9, sy: 1.0, sz: 0.8 }, { sx: 1.5, sy: 0.45, sz: 1.0, strata: 1, cuts: 8 },
    { sx: 1.1, sy: 0.8, sz: 1.0, cuts: 14, rough: 1.4 }, { sx: 0.8, sy: 1.3, sz: 0.7, cuts: 9 },
  ];
  api.kinds = kinds.map((k, i) => [
    { mesh: ctx.scene.createMesh(boulderGeo(100 + i * 7, 4, rockMat, k), { name: 'boulder' + i }), distance: 45 },
    { mesh: ctx.scene.createMesh(boulderGeo(100 + i * 7, 3, rockMat, k), { name: 'boulder' + i + 'b' }), distance: 160 },
    { mesh: ctx.scene.createMesh(boulderGeo(100 + i * 7, 1, rockMat, { ...k, sharp: 0.0 }), { name: 'boulder' + i + 'c' }), distance: 1500 },
  ]);
  api.pending = kinds.map(() => []);
  /** Queue a boulder instance. */
  api.add = (x, y, z, size, R, o = {}) => {
    const k = o.kind ?? Math.floor(R() * kinds.length);
    const rot = [R.range(-0.35, 0.35), R() * 6.283, R.range(-0.35, 0.35)];
    const s = [size * R.range(0.8, 1.25), size * R.range(0.8, 1.2), size * R.range(0.8, 1.25)];
    const inst = { position: [x, o.y ?? y - size * 0.15, z], rotation: o.rot || rot, scale: o.scale || s, color: [o.moss ?? 1, R.range(0.6, 1), 1, 1], rec: [x, y, z, size] };
    api.pending[k].push(inst);
    if (size > 1.2) (api.colliders ||= []).push((inst.col = [x, y, z, size * 0.8]));
  };
  api.placed = [];
  /** Hide boulders for which test(x, y, z, size) holds. */
  api.removeWhere = (test) => {
    let n = 0;
    for (const { b, list } of api.placed) list.forEach((it, i) => { if (!it.gone && test(...it.rec)) { it.gone = true; b.setVisible(i, false); if (it.col) it.col[3] = 0; n++; } });
    api.count -= n; return n;
  };
  api.flush = () => {
    api.pending.forEach((list, k) => { if (list.length) api.placed.push({ b: ctx.scene.addInstances(api.kinds[k], { name: 'boulders' + k, instances: list, shadowDistance: 400 }), list }); });
    api.count = (api.count || 0) + api.pending.reduce((a, l) => a + l.length, 0);
    api.pending = kinds.map(() => []);
  };
  return api;
}

/** Fallen blocks along the foot of cliffs. */
export function scatterTalus(ctx, land, rocks) {
  const { plan } = ctx, R = rng(4242);
  const route = plan.boatRoute.path, m = plan.harbour.mouth;
  const nearRoute = (x, z, r) => plan.geom.polylineNearest(x, z, route).d < r;
  const vault = plan.buildingById.slytherin_vault;
  const blocked = (x, z, r) => {
    if (Math.hypot(x - m.pos[0], z - m.pos[2]) < 22 + r) return true;
    if (nearRoute(x, z, 14 + r)) return true;
    if (ctx.terrain.buildingDistance(x, z) < r + 2) return true;
    if (Math.abs(x - vault.center[0]) < vault.size[0] / 2 + 6 && z > vault.center[1] && z < vault.center[1] + 70) return true;
    for (const f of plan.waterfalls) {
      if (Math.hypot(x - f.bottom[0], z - f.bottom[2]) < f.width * 0.5 + r * 0.5) return true;
      if (f.top[1] - f.bottom[1] < 15 && plan.geom.segDist(x, z, f.top[0] - (f.bottom[0] - f.top[0]) * 0.4, f.top[2] - (f.bottom[2] - f.top[2]) * 0.4, f.bottom[0], f.bottom[2]) < f.width + 4 + r) return true;
    }
    for (const b of plan.bridges) if (b.from && plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width + r) return true;
    if (land.pathDist(x, z) < r + 2) return true;
    return false;
  };
  const region = (x0, z0, x1, z1, n, smin, smax, look, push) => {
    for (let i = 0; i < n; i++) {
      let x = R.range(x0, x1), z = R.range(z0, z1); const h = land.height(x, z);
      if (h < -12 || h > 400) continue;
      let best = 0, bx = 0, bz = 0;
      for (let a = 0; a < 8; a++) { const dx = Math.cos(a * 0.785), dz = Math.sin(a * 0.785), d = land.height(x + dx * look, z + dz * look) - h; if (d > best) { best = d; bx = dx; bz = dz; } }
      if (best < look * 1.1) continue;
      if (n2(x / 45, z / 45) < -0.2 && R() < 0.75) continue;
      // walk outward to where the sculpted face meets the water or ground
      const cnt = R.int(2, 6), out = push * R.range(0.6, 1.5);
      for (let c = 0; c < cnt; c++) {
        const size = c === 0 ? mix(smin, smax, 0.3 + 0.7 * Math.pow(R(), 1.5)) : mix(smin * 0.6, smax * 0.5, R());
        const o2 = out + (c ? R() * smax * 1.5 : 0), side = c ? R.gauss() * smax * 1.5 : 0;
        const px = x - bx * o2 - bz * side, pz = z - bz * o2 + bx * side;
        if (blocked(px, pz, size)) continue;
        let ph = land.height(px, pz);
        if (ph < 0) {
          if (ph < -16) continue;
          // seat the block on the bed: stretch it downward so it never floats
          const topY = size * R.range(0.3, 0.9), depth = topY - ph + 1;
          if (depth > size * 3.2) continue;
          const k = R.int(0, 4), sy = [0.75, 0.6, 1.0, 0.45, 0.8][k];
          const vs = Math.max(size, depth / (1.5 * sy));
          rocks.add(px, ph, pz, size, R, { kind: k, moss: 0.3, scale: [size, vs, size], y: topY - vs * sy * 1.15, rot: [R.range(-0.15, 0.15), R() * 6.28, R.range(-0.15, 0.15)] });
          continue;
        }
        // fallen blocks rest at the foot, never perched on the face
        if (ph > h + 3 || land.slope(px, pz, Math.max(2, size)) > 0.6) continue;
        if (land.streamDist(px, pz) < -1 && R() < 0.8) continue;
        rocks.add(px, ph, pz, size, R, { moss: 0.9 });
      }
    }
  };
  region(-240, -200, 160, 130, 6000, 1.0, 5.5, 14, 9);
  region(160, 20, 360, 130, 2500, 1.0, 5.5, 14, 9);
  region(160, -200, 240, 20, 250, 0.6, 2.2, 10, 3);
  region(160, -500, 320, -200, 300, 0.5, 1.8, 10, 2);
  region(420, 540, 1300, 950, 9000, 2.5, 13, 35, 18);
  for (const s of plan.streams) if (s.lip) region(s.lip.x - 250, s.lip.z - 250, s.lip.x + 250, s.lip.z + 250, 2500, 1.5, 8, 25, 10);
}

