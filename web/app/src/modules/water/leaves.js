// Floating autumn leaves. Placement is generated per world tile around the camera: drifts banked
// along the shore, clumps caught against posts and jetties, and thin wind lines further out.
import { rng, fbm2, clamp, smoothstep } from '../../engine/math.js';

const TILE = 12, REACH = 34, CAP = 14000, STRIDE = 10;

// instParams: x seed, y size, z yaw, w tilt.  color: r hue, g wetness, b rank, a freedom to wander
const LEAF_V = /* wgsl */`
fn customVertex(v: ptr<function, VertexData>) {
  let ip = (*v).instParams; let ic = (*v).color;
  let seed = ip.x; let t = world.time.x;
  let home = (*v).origin.xz;
  let h1 = fract(seed * 17.31); let h2 = fract(seed * 53.17); let h3 = fract(seed * 91.73);
  let free = ic.a;
  let ph = home.x * 0.21 + home.y * 0.17;
  // rafts breathe together; loose leaves wander on their own
  var p = home + vec2f(sin(t * 0.13 + ph), cos(t * 0.11 + ph * 1.3)) * 0.12;
  p += vec2f(sin(t * 0.23 + seed * 50.0), cos(t * 0.19 + seed * 31.0)) * (0.03 + 0.35 * free);
  let dist = distance(p, lkU.cam.xz);
  var s = ip.y * step(ic.b, lkU.env.x * 1.05) * (1.0 - smoothstep(${REACH - 12}.0, ${REACH - 2}.0, dist)) * (1.0 - smoothstep(0.1, 0.5, lkU.env.z));
  if (s <= 0.001) { (*v).worldPos = vec3f(0.0, -1000.0, 0.0); return; }
  if (lkU.counts.z > 0.5 && lkInHullI(vec3f(p.x, lkU.time.z + 0.1, p.y), -0.2)) { (*v).worldPos = vec3f(0.0, -1000.0, 0.0); return; }
  let fd = lkField(p);
  let w = lkHeight(p, fd, 0.0);
  let wet = ic.g;
  // dry leaves curl and ride high; sodden ones lie flat and half sunk
  var lp = (*v).localPos;
  let shape = fract(seed * 29.71);
  lp.x *= mix(0.55, 1.35, shape * shape * 0.6 + shape * 0.4) * (1.0 + 0.25 * (h1 - 0.5) * lp.z * 2.0);
  lp.y *= mix(2.2, 0.35, wet) * (0.6 + 0.8 * h2);
  lp *= s;
  let a = ip.z + sin(t * (0.15 + h3 * 0.2) + seed * 40.0) * (0.15 + 0.6 * free);
  let ca = cos(a); let sa = sin(a);
  let tilt = ip.w + sin(t * 0.9 + seed * 70.0) * 0.06 * (0.3 + free);
  let ta = h2 * 6.2831;
  let tn = normalize(vec3f(cos(ta) * tilt, 1.0, sin(ta) * tilt));
  let n = normalize(vec3f(-w.y, 1.0, -w.z) + vec3f(tn.x, 0.0, tn.z));
  let r = vec3f(lp.x * ca - lp.z * sa, lp.y, lp.x * sa + lp.z * ca);
  let tx = normalize(cross(n, vec3f(0, 0, 1))); let tz = cross(tx, n);
  let lift = mix(0.022, 0.006, wet) + h3 * 0.012 * (1.0 - free) + tilt * s * 0.25 + lkU.sea.y * 0.03;
  (*v).worldPos = vec3f(p.x, lkU.time.z + w.x + lift, p.y) + tx * r.x + n * r.y + tz * r.z;
  let ln = (*v).localNormal; let rn = vec3f(ln.x * ca - ln.z * sa, ln.y, ln.x * sa + ln.z * ca);
  (*v).worldNormal = normalize(tx * rn.x + n * rn.y + tz * rn.z);
  (*v).user = vec2f(seed, ic.r);
  (*v).extra = vec4f(mix(0.8, 1.0, free), 0.0, 0.0, 0.0);
  (*v).color = vec4f(wet, h1, h3, 1.0);
}`;

const LEAF_S = /* wgsl */`
fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
  let seed = si.user.x; let hue = si.user.y;
  let wet = si.color.r; let k = si.color.g; let k2 = si.color.b;
  // palette: olive, ochre, russet, umber, with the odd crimson
  var c = mix(vec3f(0.20, 0.22, 0.05), vec3f(0.50, 0.36, 0.06), smoothstep(0.08, 0.28, hue));
  c = mix(c, vec3f(0.44, 0.17, 0.04), smoothstep(0.36, 0.52, hue));
  c = mix(c, vec3f(0.27, 0.15, 0.06), smoothstep(0.58, 0.74, hue));
  c = mix(c, vec3f(0.13, 0.085, 0.05), smoothstep(0.8, 0.95, hue));
  c = mix(c, vec3f(0.38, 0.06, 0.035), step(0.9, k2) * 0.8);
  c = mix(c, vec3f(0.40, 0.31, 0.17), step(k2, 0.1) * 0.7); // bleached, papery
  c *= 0.7 + 0.6 * k;
  let uv = si.uv; // x across -1..1, y along 0..1
  let vein = 1.0 - smoothstep(0.0, 0.07, abs(uv.x));
  let side = 1.0 - smoothstep(0.0, 0.1, abs(fract(uv.y * 6.0 - abs(uv.x) * 1.5) - 0.5));
  let n = tnoise(uv * 0.35 + seed * 10.0);
  let rot = smoothstep(0.5, 0.75, n.r + wet * 0.2);
  c = mix(c, vec3f(0.09, 0.055, 0.03), rot * 0.5);
  c *= (0.8 + 0.4 * n.g) * (1.0 - 0.25 * vein - 0.12 * side) * (1.0 - 0.35 * smoothstep(0.65, 1.0, abs(uv.x)));
  if (!si.frontFacing) { c = mix(c, vec3f(luminance(c)) * vec3f(1.2, 1.0, 0.7), 0.4); }
  c = mix(vec3f(luminance(c)), c, 0.88) * mix(1.2, 0.68, wet);
  (*s).albedo = c * mix(0.85, 0.4, world.skyHorizon.w);
  (*s).roughness = mix(0.8, 0.35, wet * (0.6 + 0.4 * n.g));
  (*s).specular = mix(0.1, 0.35, wet);
  (*s).translucency = mix(0.3, 0.08, wet);
  (*s).snowMask = 0.0; (*s).wetMask = 0.0;
}`;

function leafMesh(ctx) {
  const b = ctx.mesh(64); b.material('water_leaf');
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const v = i / n, w = Math.sin(Math.PI * Math.pow(v, 0.75)) * 0.3 * (1 + 0.12 * Math.sin(v * 22));
    for (let j = -1; j <= 1; j++) {
      const curl = Math.abs(j) * 0.07 * Math.sin(Math.PI * v) + 0.05 * v * v;
      b.vertex(j * w, curl, v - 0.5, -j * 0.3, 0.95, 0, j, v);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; b.quadIdx(a, a + 3, a + 4, a + 1); }
  return b;
}

export async function createLeaves(ctx, W) {
  const { renderer, terrain, collision } = ctx;
  const lvl = W.level, F = W.field;
  const sh = await renderer.createShader({ name: 'water_leaf', code: W.common.replace(/@group\(1\)/g, '@group(3)'), bindings: W.meshBindings, vertex: LEAF_V, surface: LEAF_S });
  ctx.materials.register('water_leaf', { shader: sh, doubleSided: true, castShadow: false, roughness: 0.6875, color: [0.4, 0.2, 0.05], snow: 0, wet: 0 });
  const batch = ctx.scene.addInstances(leafMesh(ctx), { name: 'water.leaves', capacity: CAP, count: 0, dynamic: true, castShadow: false, layers: 'noReflect', visible: false, boundsPadding: 1.5, maxDistance: REACH + 20, occlusionCull: false });

  const tiles = new Map();
  let windA = W.waves.anchor, key = '', count = 0;
  const depth = (x, z) => lvl - terrain.heightAt(x, z);

  function solids(x0, z0, x1, z1) {
    if (!collision) return [];
    const list = collision.query([x0 - 3, lvl - 0.3, z0 - 3], [x1 + 3, lvl + 0.3, z1 + 3], 1, []);
    return list.filter((c) => c.owner !== ctx.id && !c.dynamic && c.min[1] < lvl + 0.1 && c.max[1] > lvl - 0.1 && (c.type === 'box' || c.type === 'cylinder' || c.type === 'sphere'));
  }
  const inside = (c, x, z, m = 0) => {
    const dx = x - c.center[0], dz = z - c.center[2];
    if (c.type !== 'box') return Math.hypot(dx, dz) < c.radius + m;
    return Math.abs(dx * c.cos - dz * c.sin) < c.half[0] + m && Math.abs(dx * c.sin + dz * c.cos) < c.half[2] + m;
  };

  function gen(ti, tj) {
    const x0 = ti * TILE, z0 = tj * TILE, cx = x0 + TILE / 2, cz = z0 + TILE / 2;
    const out = [];
    const shore = F.shoreAt(cx, cz);
    if (shore < -14 || shore > 90 || W.harbour.shelter(cx, cz) > 0.2) return new Float32Array(0);
    const R = rng((ti * 73856093) ^ (tj * 19349663) ^ 0x5bd1);
    const trees = 0.35 + 0.65 * F.treesAt(cx, cz);
    const wx = Math.cos(windA), wz = Math.sin(windA);
    const S = solids(x0, z0, x0 + TILE, z0 + TILE);
    const inTile = (x, z) => x >= x0 && x < x0 + TILE && z >= z0 && z < z0 + TILE;
    const ok = (x, z) => depth(x, z) > 0.03;

    const leaf = (x, z, o) => {
      if (!ok(x, z)) return;
      const r = R();
      // mostly mid-sized, a few broad ones and many fragments
      const size = r < 0.15 ? R.range(0.05, 0.08) : r > 0.92 ? R.range(0.2, 0.27) : 0.1 + 0.1 * Math.pow(R(), 1.3);
      const wet = clamp(o.wet + R.range(-0.35, 0.35), 0, 1);
      const hue = R() < 0.25 ? R() : clamp(o.hue + R.gauss() * 0.24, 0, 1);
      const tilt = (o.pile * R.range(0.05, 0.45) + (R() < 0.08 ? 0.35 : 0.06) * R()) * (1 - wet * 0.6);
      const yaw = o.align !== undefined && R() < 0.6 ? o.align + R.gauss() * 0.6 : R() * 6.283;
      out.push(x, z, R(), size, yaw, tilt, hue, wet, clamp(o.rank * 0.6 + R() * 0.4, 0, 0.99), o.free);
    };
    // an irregular clump, stretched along (ax, az)
    const clump = (x, z, n, len, wid, ax, az, o) => {
      const sub = []; const ns = 2 + ((R() * 3) | 0);
      for (let i = 0; i < ns; i++) sub.push([R.gauss() * len * 0.6, R.gauss() * wid * 0.5, R.range(0.4, 1)]);
      const ph = R() * 6;
      for (let i = 0; i < n; i++) {
        let a, b;
        if (R() < 0.7) { const q = sub[(R() * ns) | 0]; a = q[0] + R.gauss() * len * 0.45 * q[2]; b = q[1] + R.gauss() * wid * 0.6 * q[2]; }
        else { a = R.gauss() * len * 1.3; b = R.gauss() * wid * 1.6; }
        b += Math.sin(a * 1.3 + ph) * wid * 0.4;
        leaf(x + ax * a - az * b, z + az * a + ax * b, o);
      }
    };
    const hueAt = (x, z) => clamp(0.45 + fbm2(x * 0.08, z * 0.08, 2, 91) * 1.4 + R.range(-0.25, 0.25), 0, 1);

    // ---- shoreline drifts ----
    const G = 1.5, nG = TILE / G;
    const H = new Float32Array((nG + 1) * (nG + 1));
    let anyLand = false, anyWater = false;
    for (let j = 0; j <= nG; j++) for (let i = 0; i <= nG; i++) { const d = depth(x0 + i * G, z0 + j * G); H[j * (nG + 1) + i] = d; if (d > 0) anyWater = true; else anyLand = true; }
    if (!anyWater && !anyLand) return new Float32Array(0);
    if (anyLand && anyWater) {
      for (let j = 0; j <= nG; j++) for (let i = 0; i <= nG; i++) for (const [di, dj] of [[1, 0], [0, 1]]) {
        if (i + di > nG || j + dj > nG || (dj && i === nG) || (di && j === nG)) continue;
        const a = H[j * (nG + 1) + i], b = H[(j + dj) * (nG + 1) + i + di];
        if ((a > 0) === (b > 0)) continue;
        const u = a / (a - b), x = x0 + (i + di * u) * G, z = z0 + (j + dj * u) * G;
        // outward normal
        let nx = depth(x + 1, z) - depth(x - 1, z), nz = depth(x, z + 1) - depth(x, z - 1); const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
        // stretches of bank collect leaves; others stay nearly bare. Onshore wind piles more.
        const bank = 0.12 + 0.88 * smoothstep(-0.15, 0.25, fbm2(x * 0.07, z * 0.07, 3, 17) + 0.35 * fbm2(x * 0.25, z * 0.25, 2, 23));
        const onshore = 0.8 + 0.4 * clamp(-(nx * wx + nz * wz), -0.5, 1);
        const amt = Math.min(1.1, bank * trees * onshore);
        if (amt < 0.08 || R() > 0.9) continue;
        // on a shelving beach the drift rides a little off the waterline, where leaves still float
        let start = 0;
        while (start < 4 && depth(x + nx * start, z + nz * start) < 0.07) start += 0.5;
        start = Math.max(0, start - 0.5 + R.range(-0.2, 0.5));
        const reach = 0.7 + amt * 2.2 * R.range(0.6, 1.4);
        const o = { hue: hueAt(x, z), wet: 0.4, pile: 1, free: 0.1, rank: 0.3 * (1 - amt), align: Math.atan2(nx, -nz) };
        const n = Math.round(amt * amt * 220 + amt * 30);
        const knot = R.range(-0.6, 0.6);
        for (let k = 0; k < n; k++) {
          const along = R() < 0.7 ? knot + R.gauss() * 0.6 : R.range(-1.3, 1.3);
          const off = -Math.log(1 - R() * 0.97) * reach * 0.55;
          o.wet = 0.15 + 0.5 * clamp(off / 2, 0, 1); o.pile = 1 - clamp(off / 2, 0, 0.8);
          const d = start + 0.05 + off;
          leaf(x + nx * d - nz * along, z + nz * d + nx * along, o);
        }
        // stragglers pulled off the bank
        if (R() < 0.25 + amt * 0.6) { const dd = start + reach + R.range(1, 6); clump(x + nx * dd, z + nz * dd, 30, 2.0, 0.4, -nz, nx, { hue: o.hue, wet: 0.6, pile: 0.3, free: 0.5, rank: 0.5 }); }
      }
    }

    // ---- posts, piles and jetty edges ----
    const trap = (x, z, r, nx, nz, k) => {
      if (!inTile(x, z) || depth(x, z) < 0.1) return;
      // leaves lodge on the upwind side and trail a little downwind
      const o = { hue: hueAt(x, z), wet: 0.5, pile: 0.8, free: 0.15, rank: 0.2 };
      const n = Math.round(k * trees * R.range(60, 130));
      const spread = R.range(0.9, 1.8);
      const edge = nx || nz;
      const a0 = edge ? Math.atan2(nz - wz * 0.6, nx - wx * 0.6) : Math.atan2(-wz, -wx);
      for (let i = 0; i < n; i++) {
        const a = a0 + R.gauss() * (edge ? 1.1 : 1.4), d = r + 0.05 + -Math.log(1 - R() * 0.95) * spread * 0.6;
        let px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        if (edge) { const s = (px - x) * nx + (pz - z) * nz; if (s < 0) { px -= nx * s * 1.6; pz -= nz * s * 1.6; } }
        leaf(px, pz, o);
      }
      // a tail drawn off along the edge or downwind
      if (R() < 0.75) {
        let tx = wx, tz = wz;
        if (edge) { const s = wx * nx + wz * nz; tx = wx - nx * s * 0.8 + nx * 0.35; tz = wz - nz * s * 0.8 + nz * 0.35; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; }
        const dd = r + R.range(1.5, 3.5);
        clump(x + tx * dd + nx * 0.8, z + tz * dd + nz * 0.8, 30, 1.8, 0.4, tx, tz, { hue: o.hue, wet: 0.65, pile: 0.2, free: 0.6, rank: 0.5 });
      }
    };
    for (const c of S) {
      const [sx, , sz] = c.center;
      if (c.type !== 'box') { if (c.radius < 6) trap(sx, sz, c.radius, 0, 0, c.radius < 1 ? 1 : 1.5); continue; }
      const hx = c.half[0], hz = c.half[2];
      if (hx < 0.8 && hz < 0.8) { trap(sx, sz, Math.max(hx, hz), 0, 0, 1); continue; }
      if (hx > 80 || hz > 80) continue;
      const toW = (lx, lz) => [sx + lx * c.cos + lz * c.sin, sz - lx * c.sin + lz * c.cos];
      const dirW = (lx, lz) => [lx * c.cos + lz * c.sin, -lx * c.sin + lz * c.cos];
      // walk the perimeter in pile-sized steps with a seed tied to the structure
      const Q = rng(Math.round(sx * 10) * 7919 + Math.round(sz * 10));
      for (const [ax, az, bx, bz, nx, nz] of [[-hx, -hz, hx, -hz, 0, -1], [hx, -hz, hx, hz, 1, 0], [hx, hz, -hx, hz, 0, 1], [-hx, hz, -hx, -hz, -1, 0]]) {
        const L = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.round(L / 2.6));
        const [wnx, wnz] = dirW(nx, nz);
        const face = -(wnx * wx + wnz * wz);
        for (let i = 0; i < steps; i++) {
          const u = i / steps, roll = Q(), kk = Q.range(0.5, 1.3);
          const [px, pz] = toW(ax + (bx - ax) * u, az + (bz - az) * u);
          if (!inTile(px, pz)) continue;
          if (S.some((o) => o !== c && inside(o, px + wnx * 0.4, pz + wnz * 0.4))) continue;
          if (roll > 0.7 + face * 0.2 + (i === 0 ? 0.4 : 0)) continue;
          trap(px + wnx * 0.1, pz + wnz * 0.1, 0.15, wnx, wnz, kk * (0.8 + 0.4 * face));
        }
      }
    }
    for (const m of W.boats?.moor?.spots || []) {
      if (m.stake && m.tie) trap(m.tie[0], m.tie[2], 0.1, 0, 0, 0.8);
      // leaves also fetch up against hulls that have lain at their moorings for weeks
      if (m.place === 'harbour' || !inTile(m.x, m.z)) continue;
      const fx = Math.sin(m.yaw), fz = Math.cos(m.yaw);
      let sx = fz, sz = -fx; if (sx * wx + sz * wz > 0) { sx = -sx; sz = -sz; }
      if (S.some((c) => inside(c, m.x + sx * 1.8, m.z + sz * 1.8))) { sx = -sx; sz = -sz; }
      const o = { hue: hueAt(m.x, m.z), wet: 0.55, pile: 0.5, free: 0.3, rank: 0.3 };
      const at = R.range(-1.2, 1.2);
      clump(m.x + sx * 1.35 + fx * at, m.z + sz * 1.35 + fz * at, 70, 1.3, 0.35, fx, fz, o);
      const e = R.sign() * 3.0;
      clump(m.x + fx * e + sx * 0.6, m.z + fz * e + sz * 0.6, 35, 0.9, 0.5, sx, sz, o);
    }

    // ---- wind lines and strays in open water ----
    const near = 1 - smoothstep(15, 80, shore);
    const lines = R() < (0.25 + 1.1 * near) * trees ? (R() < 0.6 * near ? 2 : 1) : 0;
    for (let i = 0; i < lines; i++) {
      const x = x0 + R() * TILE, z = z0 + R() * TILE, L = R.range(5, 14), bend = R.range(-0.8, 0.8), ph = R() * 6;
      const n = Math.round(L * R.range(5, 11) * (0.5 + trees * 0.5));
      const o = { hue: hueAt(x, z), wet: 0.6, pile: 0.25, free: 0.6, rank: 0.45, align: Math.atan2(-wz, wx) + 1.5708 };
      const knots = [R(), R(), R()];
      for (let k = 0; k < n; k++) {
        const u = clamp(R() < 0.65 ? R.pick(knots) + R.gauss() * 0.08 : R(), 0, 1);
        const a = (u - 0.5) * L, b = Math.sin(u * 3.1 + ph) * bend + R.gauss() * 0.3 * (1 + Math.sin(u * 3.14));
        leaf(x + wx * a - wz * b, z + wz * a + wx * b, o);
      }
    }
    const strays = Math.floor(R() * (2 + 9 * near) * trees);
    for (let i = 0; i < strays; i++) leaf(x0 + R() * TILE, z0 + R() * TILE, { hue: R(), wet: 0.6, pile: 0, free: 1, rank: 0.6 });
    return Float32Array.from(out);
  }

  function refresh(cx, cz, budget) {
    const r = Math.ceil(REACH / TILE), ti = Math.floor(cx / TILE), tj = Math.floor(cz / TILE);
    const want = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot((ti + i + 0.5) * TILE - cx, (tj + j + 0.5) * TILE - cz);
      if (d < REACH + TILE * 0.7) want.push([d, ti + i, tj + j]);
    }
    want.sort((a, b) => a[0] - b[0]);
    let missing = false, made = 0;
    for (const w of want) {
      const k = w[1] + ',' + w[2]; w.push(k);
      if (!tiles.has(k)) { if (made >= budget) { missing = true; continue; } tiles.set(k, gen(w[1], w[2])); made++; }
    }
    const nk = ti + ',' + tj + ':' + tiles.size;
    if (nk === key) return !missing;
    key = nk;
    const f = batch.data, o0 = batch.dataOffset, st = 24;
    let n = 0;
    for (const w of want) {
      const T = tiles.get(w[3]); if (!T) continue;
      for (let i = 0; i < T.length && n < CAP; i += STRIDE, n++) {
        const o = o0 + n * st;
        f[o] = 1; f[o + 1] = 0; f[o + 2] = 0; f[o + 3] = T[i];
        f[o + 4] = 0; f[o + 5] = 1; f[o + 6] = 0; f[o + 7] = lvl;
        f[o + 8] = 0; f[o + 9] = 0; f[o + 10] = 1; f[o + 11] = T[i + 1];
        f[o + 12] = T[i + 6]; f[o + 13] = T[i + 7]; f[o + 14] = T[i + 8]; f[o + 15] = T[i + 9];
        f[o + 16] = T[i + 2]; f[o + 17] = T[i + 3]; f[o + 18] = T[i + 4]; f[o + 19] = T[i + 5];
      }
    }
    batch.setCount(n); if (n) batch.markDirty(0, n);
    count = n;
    if (tiles.size > 400) { const keep = new Set(want.map((w) => w[3])); for (const k of tiles.keys()) if (!keep.has(k)) tiles.delete(k); key = ''; }
    return !missing;
  }

  let last = [1e9, 1e9], done = false, started = false;
  W.hooks.push(() => {
    const cp = ctx.camera.position, S = W.state;
    const on = started && S.leaves > 0.02 && S.ice < 0.5 && Math.abs(cp[1] - lvl) < 40 && F.inside(cp[0], cp[2]) && F.shoreAt(cp[0], cp[2]) > -30 && F.shoreAt(cp[0], cp[2]) < 110 && cp[1] - lvl > -25;
    if (batch.visible !== on) batch.visible = on;
    if (!on) return;
    const jump = Math.hypot(cp[0] - last[0], cp[2] - last[1]);
    if (jump < 3 && done) return;
    const da = Math.abs(Math.atan2(Math.sin(W.waves.anchor - windA), Math.cos(W.waves.anchor - windA)));
    if (da > 0.5 && jump > 60) { windA = W.waves.anchor; tiles.clear(); key = ''; }
    done = refresh(cp[0], cp[2], jump > 40 || ctx.isCapture ? 1e9 : 3);
    if (done) last = [cp[0], cp[2]];
  });
  return { batch, get count() { return batch.visible ? count : 0; }, start() { started = true; windA = W.waves.anchor; }, reset() { tiles.clear(); key = ''; done = false; last = [1e9, 1e9]; } };
}
