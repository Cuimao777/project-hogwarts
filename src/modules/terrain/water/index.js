// Streams, waterfalls, plunge pools, spray and mist.
import { Geo, pack4, spack4, sat, sstep, mix, clamp, genMips, mipCount } from '../util.js';
import { rng, n2 } from '../gen/noise.js';
import { fitCourse, fitFall, carveBeds } from './course.js';
import * as S from './shaders.js';
import { buildCascade } from './cascade.js';
import { chutes } from '../gen/chute.js';

/** Called while loading terrain, before heights go to the GPU. */
export function prepareCourses(plan, H, height) {
  const courses = plan.streams.map((st) => fitCourse(st, height, plan.waterfalls.find((f) => f.stream === st.id), (x, z) => H.near.cell < 2 && H.near.inside(x, z, 60)));
  const keep = plan.bridges.filter((b) => b.from);
  const avoid = (x, z) => keep.some((b) => plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width + 14);
  carveBeds(courses, [H.near, H.mid], avoid);
  return courses;
}

async function flowTexture(gpu, background) {
  const N = 512, tex = gpu.createTexture({ label: 'land.flow', size: [N, N], format: 'rgba8unorm', mipLevelCount: mipCount(N), usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const fill = (async () => {
  const p = await gpu.compute('land.flowgen', S.FLOW_GEN);
  const enc = gpu.device.createCommandEncoder(), pass = enc.beginComputePass();
  pass.setPipeline(p); pass.setBindGroup(0, gpu.bindGroup(p, [tex.createView({ mipLevelCount: 1 })])); pass.dispatchWorkgroups(N / 8, N / 8); pass.end();
  gpu.device.queue.submit([enc.finish()]);
  await genMips(gpu, tex);
  })();
  if (background) background(fill); else await fill;
  return tex;
}

/** Outermost rock in front of a fall, per metre of height. */
function rockProfile(f, top, width, chunks) {
  let dx = f.bottom[0] - f.top[0], dz = f.bottom[2] - f.top[2]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  const prof = new Float32Array(256).fill(-1e9), hw = width * 0.55;
  for (const ch of chunks || []) {
    const F = new Float32Array(ch.vertices);
    if (Math.abs(F[0] - top[0]) > 400 || Math.abs(F[2] - top[2]) > 400) continue;
    for (let i = 0; i < ch.vertexCount; i++) {
      const rx = F[i * 16] - top[0], y = F[i * 16 + 1], rz = F[i * 16 + 2] - top[2];
      const a = rx * dx + rz * dz; if (a < -5 || a > 45 || y > top[1] - 1.5 || y < 0) continue;
      if (Math.abs(rx * dz - rz * dx) > hw) continue;
      const k = Math.min(255, y | 0); if (a > prof[k]) prof[k] = a;
    }
  }
  return (y) => { const k = clamp(y | 0, 1, 254); return Math.max(prof[k - 1], prof[k], prof[k + 1]); };
}

export async function createWater(ctx, land, rocks) {
  const { plan } = ctx, R = rng(8080);
  const tex = await flowTexture(ctx.gpu, ctx.background);
  const code = land.adapt(S.WATER_CODE), bindings = [...land.bindings(), { type: 'texture', resource: tex }];
  const mk = (name, vertex, shade) => ctx.renderer.createShader({ name: 'land.' + name, code, bindings, vertex, surface: S.NOSURF, shade });
  const [sS, sX] = await Promise.all([mk('stream', S.STREAM_VERT, S.STREAM_SHADE), ctx.renderer.createShader({ name: 'land.fallfx', code: land.adapt(S.FX_CODE), bindings, vertex: S.FX_VERT, surface: S.NOSURF, shade: S.FX_SHADE })]);
  if (sS.failed || sX.failed) throw new Error('stream shader failed');
  const reg = (n, shader, renderClass) => ctx.materials.register('terrain_' + n, { shader, renderClass, doubleSided: true, castShadow: false, snow: 0, wet: 0 });
  const mS = reg('stream', sS, 'water'), mF = reg('fall', sX, 'transparent');
  const batches = [];

  // ---------------- streams ----------------
  const courses = land.courses;
  const bridges = plan.bridges.filter((b) => b.ground);
  for (const c of courses) {
    const P = c.pts, n = P.length;
    // stones in the channel and their wakes
    const wake = new Float32Array(n), wakeAt = new Float32Array(n);
    for (let i = 8; i < n - 6; i++) {
      const p = P[i], w = p.wl + p.wr;
      const near = Math.hypot(p.x, p.z) < 2200;
      if (!near) continue;
      const pr = (0.08 + sstep(0.03, 0.3, p.grad) * 0.35) * (1 - p.wide * 0.6);
      if (R() < pr) {
        const u = R.range(-0.8, 0.8), o = u < 0 ? u * p.wl : u * p.wr, x = p.x - p.dz * o, z = p.z + p.dx * o;
        if (bridges.some((b) => plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width)) continue;
        const bed = land.height(x, z), size = clamp(R.range(0.35, 1.1) * (0.6 + Math.min(w, 10) * 0.08), 0.3, 1.6);
        const sz = Math.max(size, (p.y - bed) * 1.1);
        rocks.add(x, bed, z, sz, R, { kind: R.int(0, 4), moss: 0.25, y: Math.min(bed + 0.1, p.y - sz * R.range(0.25, 0.6)) });
        for (let k = 0; k < 6 && i + k < n; k++) { const v = 1 - k / 6; if (v > wake[i + k]) { wake[i + k] = v; wakeAt[i + k] = o; } }
      }
      if (p.wide < 0.3 && R() < 0.22) { // cobble bars breaking up the waterline
        const sd = n2(p.s / 25, 3.3) < 0 ? -1 : 1, cnt = R.int(3, 7);
        for (let k = 0; k < cnt; k++) {
          const o = ((sd < 0 ? p.wl : p.wr) * R.range(0.7, 1.15)) * sd, al = R.range(-3, 3), x = p.x - p.dz * o + p.dx * al, z = p.z + p.dx * o + p.dz * al;
          if (land.pathDist(x, z) < 1 || bridges.some((b) => plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width + 2)) continue;
          const size = R.range(0.25, 0.7);
          rocks.add(x, land.height(x, z), z, size, R, { kind: R.pick([1, 3, 0]), moss: 0.3, y: clamp(p.y - size * 0.4, land.height(x, z) - 0.1, land.height(x, z) + size * 0.15) });
        }
      }
      if (R() < 0.2) { // bank boulders
        const sd = R() < 0.5 ? -1 : 1, o = ((sd < 0 ? p.wl : p.wr) + R.range(-0.3, 2.5)) * sd, x = p.x - p.dz * o, z = p.z + p.dx * o;
        if (land.pathDist(x, z) > 1.5 && !bridges.some((b) => plan.geom.segDist(x, z, b.from[0], b.from[2], b.to[0], b.to[2]) < b.width + 2)) rocks.add(x, land.height(x, z), z, R.range(0.3, 1.3), R, { moss: 0.8 });
      }
    }
    const ACROSS = 12, CH = 60;
    for (let i0 = 0; i0 < n - 1; i0 += CH) {
      const i1 = Math.min(n - 1, i0 + CH), g = new Geo((CH + 1) * (ACROSS + 1), CH * ACROSS * 6); g.mat = mS;
      for (let i = i0; i <= i1; i++) {
        const p = P[i], a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
        let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        // normal = side x tangent
        const sx = -p.dz, sz = p.dx; let nx = -sz * ty, ny = sz * tx - sx * tz, nz = sx * ty; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
        if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        g.tan = spack4(tx, ty, tz, 1); g.u0 = p.t; g.u1 = p.speed;
        const riffle = sstep(0.1, 0.45, n2(p.s / 30, c.width)) * 0.3;
        const lg = Math.max(0, (a.y - b.y) / Math.max(1, b.s - a.s)); // local gradient picks out each step
        const turb = sat(sstep(0.08, 0.7, p.grad) * 0.35 + sstep(0.12, 0.6, lg) * 0.45 + riffle * sstep(0.02, 0.08, p.grad) + (c.fall ? sstep(c.length - 25, c.length, p.s) * 0.4 : 0));
        const fade = sstep(0, 40, p.s) * (c.fall ? 1 : sstep(0, 30, c.length - p.s));
        for (let k = 0; k <= ACROSS; k++) {
          const u = (k / ACROSS) * 2 - 1, w = (u < 0 ? p.wl : p.wr) * 1.15 + 1.0, o = u * w;
          const x = p.x + sx * o, z = p.z + sz * o, bed = land.height(x, z);
          // tuck the margins under open banks; ride over bumps in the bed
          let y = p.y;
          if (Math.abs(u) > 0.8 && bed < p.y) y = mix(p.y, Math.max(bed - 0.2, p.y - 0.8), sstep(0.8, 1, Math.abs(u)));
          else if (bed > p.y - 0.05 && Math.abs(u) < 0.5) y = Math.min(bed + 0.1, p.y + 0.4);
          const wk = wake[i] * (1 - sstep(0.4, 1.6 + (1 - wake[i]) * 1.5, Math.abs(o - wakeAt[i])));
          g.col = pack4(u * 0.5 + 0.5, turb, fade, wk);
          g.v(x, y, z, nx, ny, nz, o, p.s);
        }
      }
      const Wd = ACROSS + 1;
      for (let i = 0; i < i1 - i0; i++) for (let k = 0; k < ACROSS; k++) { const q = i * Wd + k; g.quad(q, q + 1, q + Wd + 1, q + Wd); }
      batches.push(ctx.scene.add(g.build(), { name: 'stream_' + c.id, castShadow: false, maxDistance: 3500, layers: 'noReflect' }));
    }
  }

  // ---------------- falls ----------------
  const falls = [], mist = [], CH = chutes(plan);
  const emit = (kind, n, pos, out, rise, side, size) => { for (let i = 0; i < n; i++) mist.push({ pos, out, rise, side, kind, size: size * R.range(0.7, 1.3), seed: R(), ph: R() }); };
  for (const f of plan.waterfalls) {
    const c = courses.find((q) => q.id === f.stream);
    const e = c && c.pts[c.pts.length - 1];
    const top = e ? [e.x, e.y, e.z] : f.top;
    const ch = CH.find((q) => q.id === f.id);
    const F = fitFall(f, c, land.height, ch ? null : rockProfile(f, top, f.width, rocks.cpu));
    falls.push(F);
    const [dx, dz] = F.dir, sx = -dz, sz = dx;
    const low = F.drop < 15;
    const path = F.path.filter((_, i) => low || i % 2 === 0 || i === F.path.length - 1);
    // low, wide falls spill over a curved lip: shift each column to where the bed actually drops away
    const lip = new Float32Array(41);
    if (low) {
      for (let i = 0; i <= 40; i++) {
        const lat = i - 20; let a = -4;
        while (a < 24 && land.height(F.top[0] + sx * lat + dx * a, F.top[2] + sz * lat + dz * a) > F.top[1] - 2.2) a += 0.5;
        lip[i] = a;
      }
      const c0 = lip[20];
      for (let p = 0; p < 3; p++) { const o = lip.slice(); for (let i = 1; i < 40; i++) lip[i] = (o[i - 1] + o[i] * 2 + o[i + 1]) / 4; }
      for (let i = 0; i <= 40; i++) lip[i] = clamp(lip[i] - c0, -4, 14);
    }
    const lipAt = (lat) => { const u = clamp(lat + 20, 0, 39.99), i = u | 0; return mix(lip[i], lip[i + 1], u - i); };
    const g = new Geo(4096, 12000); g.mat = mF;
    const sheet = (off, w0, w1, push, opacity, layer, seed, bulge, from = 0) => {
      const NU = low ? 24 : 10, base = g.n; let rows = 0;
      if (low) { w1 = mix(w0, w1, 0.3); push = push * 0.5 + 0.6; }
      for (let i = 0; i < path.length; i++) {
        const p = path[i], d = sat((F.top[1] - p.y) / F.drop);
        if (d < from && i < path.length - 1) continue;
        const q = path[Math.min(path.length - 1, i + 1)], o = path[Math.max(0, i - 1)];
        const ta = q.a - o.a, ty = q.y - o.y, tl = Math.hypot(ta, ty) || 1;
        const na = -ty / tl, ny = ta / tl; // outward normal in the fall plane
        const w = mix(w0, w1, Math.pow(d, 0.7));
        g.u0 = i === 0 ? -0.05 : low ? Math.min(d, 0.6 + 0.4 * sstep(0.6, 1.15, (F.top[1] - p.y) / F.drop)) : d; g.u1 = seed;
        for (let k = 0; k <= NU; k++) {
          const u = (k / NU) * 2 - 1, lat = off * (1 + d * 0.5) + u * w * 0.5;
          const out = push * (0.3 + d) + bulge * (1 - u * u) * w * (low ? 0.04 : 0.12) + n2(lat * 0.3 + seed * 10, 0.5) * w * (low ? 0.03 : 0.06);
          const sh = low ? lipAt(lat) : 0;
          g.col = pack4(u * 0.5 + 0.5, opacity * (from > 0 ? sstep(from, from + 0.15, d) : 1), layer, 0);
          g.v(p.x + sx * lat + dx * (na * out + sh), p.y + ny * out, p.z + sz * lat + dz * (na * out + sh), dx * na, ny, dz * na, lat, p.t);
        }
        rows++;
      }
      for (let i = 0; i < rows - 1; i++) for (let k = 0; k < NU; k++) { const q = base + i * (NU + 1) + k; g.quad(q, q + 1, q + NU + 2, q + NU + 1); }
    };
    const W = F.width, big = sat(F.drop / 80);
    if (ch) buildCascade(ch, F, g, rocks.cpu, land.height, R, emit);
    else {
    sheet(0, W * 1.05, W * 1.6, 0, 0.95, 0, R(), 1.2);
    sheet(0, W * 0.9, W * 1.7, 0.8 + big * 1.5, 0.7, 0.5, R(), 1.6);
    const ropes = Math.round(2 + W / 3);
    for (let i = 0; i < ropes; i++) sheet(R.range(-0.5, 0.5) * W, W * R.range(0.15, 0.3), W * R.range(0.35, 0.6), R.range(0.5, 2) + big * R.range(0.5, 3.5), 0.75, 0.8, R(), 2.5, i % 2 ? R.range(0.05, 0.3) : 0);
    sheet(0, W, W * 2.1, 2 + big * 4, 0.35, 1, R(), 2, 0.25);
    }

    // plunge pool foam
    const pr = (W * 1.1 + F.drop * 0.3 + 4) * (low ? 0.6 : 0.85);
    const pg = new Geo(200, 600); pg.mat = mF; pg.ext = pack4(1, 0.5, 0, 0); pg.u0 = pr; pg.u1 = R(); pg.col = pack4(low ? 0.55 : 1, 0, 0, 1);
    const cx = F.bottom[0] + dx * pr * 0.15, cz = F.bottom[2] + dz * pr * 0.15, G = 8;
    for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) { const u = (i / G) * 2 - 1, v = (j / G) * 2 - 1; pg.v(cx + u * pr, F.bottom[1] + 0.18, cz + v * pr, 0, 1, 0, u * pr, v * pr); }
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const q = j * (G + 1) + i; pg.quad(q, q + G + 1, q + G + 2, q + 1); }
    batches.push(ctx.scene.add(pg.build(), { name: 'pool_' + f.id, castShadow: false, maxDistance: 3000, sortBias: -50 }));
    batches.push(ctx.scene.add(g.build(), { name: 'fall_' + f.id, castShadow: false, maxDistance: 6000, boundsPadding: 5 }));

    // spray and mist
    const sc = clamp(Math.sqrt(W * F.drop) / 3, 2.5, 14);
    const SW = (F.spread || W) * 1.3, side = [sx * SW, sz * SW];
    emit(0, Math.round(14 + sc * 1.6), [F.bottom[0], F.bottom[1] + sc * 0.2, F.bottom[2]], [dx * sc * 4.5, dz * sc * 4.5], sc * 1.3, [side[0] * 1.3, side[1] * 1.3], sc * 1.25);
    emit(1, Math.round(16 + sc * 3.5), [F.bottom[0], F.bottom[1], F.bottom[2]], [dx * sc * 0.7, dz * sc * 0.7], 3 + sc * 0.7, side, sc * 0.4);
    if (F.drop > 20) {
      for (let k = 1; k <= 4; k++) { const p = F.path[Math.floor((F.path.length * k) / 5)]; emit(2, 4, [p.x, p.y, p.z], [dx * sc * 0.8, dz * sc * 0.8], F.drop * 0.25, [sx * W * 1.2, sz * W * 1.2], sc * 0.7); }
      // low drift creeping out over the water
      emit(3, Math.round(8 + sc), [F.bottom[0], F.bottom[1] + 1, F.bottom[2]], [dx * sc * 7, dz * sc * 7], sc * 0.4, [side[0] * 2, side[1] * 2], sc * 1.5);
    }

    // boulders flanking the plunge
    for (let i = 0; i < 10 + W; i++) {
      const sd = i % 2 ? 1 : -1, lat = sd * ((F.spread || W) * 0.6 + R() * W * 1.2), al = R.range(-4, 10);
      if (low) continue;
      const x = F.bottom[0] + sx * lat + dx * al, z = F.bottom[2] + sz * lat + dz * al, h = land.height(x, z);
      if (h < -8 || ctx.terrain.buildingDistance(x, z) < 4) continue;
      const size = R.range(1, 2.5) * (0.6 + sc * 0.12);
      rocks.add(x, h, z, size, R, { kind: 2, moss: 0.4, scale: [size, Math.max(size, (1 - h) * 0.9), size], y: Math.min(h, 0) - 0.5 });
    }
  }

  // one mist batch per fall for sorting and culling
  let mi = 0;
  const groups = new Map();
  for (const m of mist) { const k = falls.findIndex((F) => Math.hypot(F.bottom[0] - m.pos[0], F.bottom[2] - m.pos[2]) < 80); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); }
  const q = new Geo(4, 6); q.mat = mF; q.ext = pack4(1, 1, 0, 0); q.v(-1, -1, 0, 0, 1, 0); q.v(1, -1, 0, 0, 1, 0); q.v(1, 1, 0, 0, 1, 0); q.v(-1, 1, 0, 0, 1, 0); q.quad(0, 1, 2, 3);
  const quad = ctx.scene.createMesh(q.build(), { name: 'mist' });
  for (const [k, list] of groups) {
    const b = ctx.scene.addInstances(quad, { name: 'mist_' + k, count: list.length, castShadow: false, bounds: [0, 0, 0, 0.01], boundsPadding: 120, maxDistance: 2500, sortBias: 20 });
    list.forEach((m, i) => {
      const o = b.dataOffset + i * 24, D = b.data;
      D[o] = m.out[0]; D[o + 4] = 0; D[o + 8] = m.out[1];
      D[o + 1] = 0; D[o + 5] = m.rise; D[o + 9] = 0;
      D[o + 2] = m.side[0]; D[o + 6] = 0; D[o + 10] = m.side[1];
      D[o + 3] = m.pos[0]; D[o + 7] = m.pos[1]; D[o + 11] = m.pos[2];
      D[o + 16] = m.seed; D[o + 17] = m.kind; D[o + 18] = m.size; D[o + 19] = m.ph;
    });
    b.markDirty(0, list.length); batches.push(b); mi += list.length;
  }

  return {
    courses, falls, particles: mi,
    setVisible(v) { for (const b of batches) b.visible = v; },
    /** Nearest stream surface: { y, distance, dir, speed, id } or null. */
    streamAt(x, z, maxD = 30) {
      let best = null, bd = maxD;
      for (const c of courses) for (let i = 0; i < c.pts.length; i += 2) { const p = c.pts[i], d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = { id: c.id, y: p.y, distance: d, dir: [p.dx, 0, p.dz], speed: p.speed, width: p.wl + p.wr }; } }
      return best;
    },
  };
}
