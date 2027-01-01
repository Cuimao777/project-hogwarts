// Branching lightning bolts (3D ribbons, visible through the enchanted ceiling and in reflections) and meteors.
import { v3, rng, clamp, smoothstep, lerp } from './util.js';
import { MAX_METEORS, METEOR_BASE } from './common.js';

const MAXSEG = 3000;
const WGSL = /* wgsl */`
struct Seg { a: vec4f, b: vec4f }; // a.xyz, a.w width ; b.xyz, b.w brightness
@group(1) @binding(0) var<storage, read> segs: array<Seg>;
@group(1) @binding(1) var<uniform> BU: array<vec4f, 2>; // x intensity, y reveal, z glow ; [1] colour
@group(1) @binding(2) var depthT: texture_depth_2d;
@group(1) @binding(3) var normT: texture_2d<f32>;
struct VO { @builtin(position) clip: vec4f, @location(0) uv: vec2f, @location(1) k: vec2f, @location(2) z: f32 };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VO {
  var cs = array<vec2f, 6>(vec2f(-1, 0), vec2f(1, 0), vec2f(1, 1), vec2f(-1, 0), vec2f(1, 1), vec2f(-1, 1));
  let c = cs[vi]; let s = segs[ii];
  var o: VO;
  let p = mix(s.a.xyz, s.b.xyz, c.y);
  let ax = normalize(s.b.xyz - s.a.xyz);
  let tc = view.camPos.xyz - p; let dist = length(tc);
  let side = normalize(cross(ax, tc / dist));
  let pxw = dist * 2.0 * view.camFwd.w * view.viewport.w;
  let core = max(s.a.w, pxw * 0.6);
  let glow = core * 10.0 + pxw * 4.0;
  var wp = p + side * c.x * glow + ax * (c.y * 2.0 - 1.0) * core;
  o.uv = vec2f(c.x * glow / core, c.x);
  let order = fract(s.b.w); let bright = floor(s.b.w) / 100.0;
  o.k = vec2f(bright * BU[0].x * step(order, BU[0].y) * clamp(s.a.w / core, 0.35, 1.0), 0.0);
  if (s.a.w < 0.0) {
    // camera-facing glow where the channel meets the ground
    let q = vec2f(c.x, c.y * 2.0 - 1.0);
    wp = s.a.xyz + (view.camRight.xyz * q.x + view.camUp.xyz * q.y * 0.6) * -s.a.w;
    o.uv = q; o.k = vec2f(bright * BU[0].x * step(order, BU[0].y), 1.0);
  }
  o.clip = view.viewProj * vec4f(wp, 1.0);
  o.z = o.clip.w;
  return o;
}
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let px = vec2i(i.clip.xy);
  let d = textureLoad(depthT, px, 0);
  if (i.k.y > 0.5) {
    if (d > 0.0 && textureLoad(normT, px, 0).w >= 0.0 && linearDepth(d) < i.z - i.z * 0.12) { discard; }
    let r = length(i.uv);
    let g = exp(-r * r * 4.0) * 0.35 + exp(-r * r * 60.0) * 1.0;
    return vec4f(BU[1].rgb * g * (1.0 - smoothstep(0.7, 1.0, r)) * i.k.x * BU[1].w, 0.0);
  }
  if (d > 0.0 && linearDepth(d) < i.z - (8.0 + i.z * 0.02) && textureLoad(normT, px, 0).w >= 0.0) { discard; }
  let x = abs(i.uv.x);
  let core = exp(-x * x * 1.5);
  let g = max(1.0 - abs(i.uv.y), 0.0);
  let halo = g * g * g * 0.06 * BU[0].z;
  return vec4f(BU[1].rgb * (core * 14.0 + halo * 6.0) * i.k.x * BU[1].w, 0.0);
}`;

function generate(top, bottom, seed, ground, floorAt) {
  const R = rng(Math.floor(seed * 1000) + 7);
  const segs = [];
  const path = (a, b, rough, depth) => {
    let pts = [a, b]; let amp = v3.dist(a, b) * rough;
    for (let l = 0; l < depth; l++) {
      const out = [pts[0]];
      for (let i = 0; i + 1 < pts.length; i++) {
        const m = v3.lerp(pts[i], pts[i + 1], R.range(0.4, 0.6));
        out.push([m[0] + R.gauss() * amp, m[1] + R.gauss() * amp * 0.4, m[2] + R.gauss() * amp], pts[i + 1]);
      }
      pts = out; amp *= 0.55;
    }
    return pts;
  };
  const emit = (pts, w0, w1, b0, b1, t0, t1, level) => {
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      if (segs.length >= MAXSEG) return;
      const u = i / n, t = t0 + (t1 - t0) * u;
      segs.push([pts[i], pts[i + 1], w0 + (w1 - w0) * u, b0 + (b1 - b0) * u, Math.min(t, 0.99)]);
      if (level < 3 && i > 2 && !(ground && level === 0 && u > 0.8) && R() < [0.07, 0.08, 0.05][level]) {
        const dir = v3.norm(v3.sub(pts[Math.min(n, i + 4)], pts[i]));
        const len = v3.dist(pts[0], pts[n]) * R.range(0.15, 0.4) * (1 - u * 0.5);
        const nd = v3.norm([dir[0] + R.gauss() * 1.3, dir[1] * 0.8 + R.gauss() * 0.4 - (ground ? 0.2 : 0), dir[2] + R.gauss() * 1.3]);
        const end = v3.mad(pts[i], nd, len);
        if (ground && floorAt) end[1] = Math.max(end[1], floorAt(end[0], end[2]) + 80);
        const sub = path(pts[i], end, 0.22, Math.max(3, 6 - level));
        const w = (w0 + (w1 - w0) * u) * 0.55, b = (b0 + (b1 - b0) * u) * 0.55;
        emit(sub, w, w * 0.3, b, b * 0.15, t, t + 0.25, level + 1);
      }
    }
  };
  const L = v3.dist(top, bottom), w = clamp(L / 900, 0.5, 1.6);
  const main = path(top, bottom, 0.16, 7);
  if (ground && floorAt) {
    // keep the channel above the terrain and settle it onto the strike point
    const n = main.length - 1;
    for (let i = 1; i < n; i++) {
      const u = i / n, q = main[i], line = v3.lerp(top, bottom, u);
      const pull = smoothstep(0.35, 1, u) * 0.9;
      q[0] = lerp(q[0], line[0], pull); q[2] = lerp(q[2], line[2], pull); q[1] = lerp(q[1], line[1], pull * 0.6);
      q[1] = Math.max(q[1], Math.min(floorAt(q[0], q[2]) + (1 - u) * 120, line[1] + 60));
    }
  }
  emit(main, w, w * 0.8, 1, 0.9, 0, 0.8, 0);
  if (ground) {
    // splash of light where the channel lands
    const gw = clamp(L / 500, 1, 3);
    segs.length = Math.min(segs.length, MAXSEG - 10);
    segs.push([[bottom[0], bottom[1] + 6, bottom[2]], [bottom[0], bottom[1] + 7, bottom[2]], -clamp(L * 0.09, 40, 130), 1, 0.8]);
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * 6.283 + R(), len = R.range(10, 26) * gw;
      const ex = bottom[0] + Math.cos(a) * len, ez = bottom[2] + Math.sin(a) * len;
      const e = [ex, Math.max(bottom[1], floorAt ? floorAt(ex, ez) : bottom[1]) + R.range(3, 14) * gw, ez];
      if (segs.length < MAXSEG) segs.push([[bottom[0], bottom[1] + 3 * gw, bottom[2]], e, w * 2, 0.3, 0.8]);
    }
  }
  // crawlers spreading through the cloud base
  for (let k = 0; k < 3; k++) {
    const a = R() * Math.PI * 2, len = R.range(200, 600);
    emit(path(top, [top[0] + Math.cos(a) * len, top[1] + R.range(-80, 150), top[2] + Math.sin(a) * len], 0.2, 6), w * 0.5, w * 0.2, 0.3, 0.05, 0, 0.6, 1);
  }
  return segs;
}

export async function createLightning(kit, params, lib) {
  const { ctx, gpu, r } = kit;
  const pipe = await kit.pipeline('bolt', WGSL, ['b', 'u', 'd', 't'], { lib, blend: ctx.BLEND.additive });
  if (!pipe) return null;
  const data = new Float32Array(MAXSEG * 8);
  const buf = gpu.createBuffer({ label: 'bolt', size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, tag: 'rendering' });
  const U = kit.ubo('boltU', 8);
  const cache = new Map();
  let n = 0, seed = null, top = [0, 0, 0], bot = [0, 0, 0], thunder = [];
  const W = ctx.world;

  // Automatic strikes prefer the half of the sky the viewer faces.
  const orig = W.strike.bind(W);
  const api = {
    strike(o = {}) {
      o = { ...(o || {}) };
      if (!o.position) o.auto = true;
      if (!o.position) {
        const f = ctx.camera.forward, base = Math.atan2(f[2], f[0]);
        const a = base + (Math.random() - 0.5) * 1.8, d = 1300 + Math.random() * 2500;
        o.position = [ctx.camera.position[0] + Math.cos(a) * d, 900, ctx.camera.position[2] + Math.sin(a) * d];
      }
      if (o.hold === true) o.hold = 3;
      api._opts = o;
      return orig(o);
    },
  };
  W.strike = (o) => (W.lightning.hold && W.lightning.flash > 0 && !o?.position && !o?.hold ? W.lightning : api.strike(o));

  function build(L, cloudBase) {
    seed = L.seed;
    const p = L.position, o = api._opts || {};
    const gy = Math.max(ctx.terrain ? ctx.terrain.heightFast(p[0], p[2]) : 0, W.waterLevel);
    const R = rng(Math.floor(L.seed * 977));
    const ground = o.ground ?? (o.auto ? R() < 0.7 : true);
    top = [p[0] + R.range(-150, 150), Math.max(cloudBase + 150, Math.min(p[1], cloudBase + 400)), p[2] + R.range(-150, 150)];
    const floorAt = (x, z) => Math.max(ctx.terrain ? ctx.terrain.heightFast(x, z) : 0, W.waterLevel);
    if (o.target) bot = [...o.target];
    else if (ground) {
      bot = [p[0], gy, p[2]];
      // Land where the viewer can see the strike: walk the line of sight for an exposed crest or open ground.
      const c = ctx.camera.position, dx = p[0] - c[0], dz = p[2] - c[2], D = Math.hypot(dx, dz);
      if (ctx.terrain && D > 300 && c[2] > -5000) {
        const ux = dx / D, uz = dz / D, far = D * 1.35, N = 160;
        let best = null, bs = -1e9, sky = -1e9;
        const prof = [];
        for (let i = 1; i <= N; i++) {
          const s = (far * i) / N, x = c[0] + ux * s, z = c[2] + uz * s, y = floorAt(x, z), e = (y - c[1]) / s;
          prof.push([s, x, y, z, e, sky]); sky = Math.max(sky, e);
        }
        // skyline beyond each sample: a strike on a slope below a higher ridge reads as ending in mid-air
        const behind = new Array(N).fill(-1e9);
        let far2 = -1e9;
        for (let s = far; s < Math.min(far * 2.5, 9000); s += 150) far2 = Math.max(far2, (floorAt(c[0] + ux * s, c[2] + uz * s) - c[1]) / s);
        for (let i = N - 1; i >= 0; i--) { behind[i] = far2; far2 = Math.max(far2, prof[i][4]); }
        for (let i = 1; i < N - 1; i++) {
          const [s, x, y, z, e, prev] = prof[i];
          if (s < D * 0.6 || e < prev - 0.002) continue;
          // prefer crests: ground that falls away behind
          const crest = Math.max(0, y - prof[Math.min(N - 1, i + 6)][2]);
          const under = y > W.waterLevel + 5 ? Math.min(Math.max(0, behind[i] - e), 0.2) : 0;
          // nearer, lower ground stays readable through storm haze
          const sc = -Math.abs(s - D * 0.85) / D * 3 + Math.min(crest, 80) / 80 * 0.6 + Math.min(top[1] - y, 1400) / 700 - under * 8;
          if (sc > bs) { bs = sc; best = [x, y, z]; }
        }
        if (best) {
          // climb to the local summit
          if (best[1] > W.waterLevel + 5) for (let st = 20; st > 8; st *= 0.6) for (let k = 0; k < 2; k++) {
            let nb = best;
            for (let j = 0; j < 8; j++) { const x = best[0] + Math.cos(j * 0.785) * st, z = best[2] + Math.sin(j * 0.785) * st, y = floorAt(x, z); if (y > nb[1] + 0.5) nb = [x, y, z]; }
            if (nb === best) break; best = nb;
          }
          bot = best; top = [bot[0] + R.range(-100, 100), Math.max(top[1], bot[1] + 500), bot[2] + R.range(-100, 100)];
        }
      }
    }
    else { const a = R() * 6.28; bot = [top[0] + Math.cos(a) * 1200, top[1] - R.range(100, 350), top[2] + Math.sin(a) * 1200]; }
    const segs = generate(top, bot, L.seed, ground, o.target ? null : floorAt);
    n = segs.length;
    segs.forEach(([a, b, w, br, t], i) => data.set([a[0], a[1], a[2], w, b[0], b[1], b[2], Math.round(br * 100) + t], i * 8));
    gpu.write(buf, data, 0, n * 32);
    api.ground = ground;
  }
  ctx.events.on('weather:lightning', (e) => {
    const d = v3.dist(e.position, ctx.camera.position);
    thunder.push({ t: Math.min(d / 343, 6) * 0.6, position: e.position, volume: clamp(1.3 - d / 5000, 0.25, 1) * Math.min(1, e.intensity || 1) });
  });

  api.update = (dt) => {
    if (!thunder.length || dt <= 0) return;
    for (const t of thunder) { t.t -= dt; if (t.t <= 0) ctx.events.emit('audio:play', { name: 'thunder', position: t.position, volume: t.volume }); }
    thunder = thunder.filter((t) => t.t > 0);
  };
  api.prepare = (X) => {
    const L = W.lightning;
    if (L.flash > 0 && L.seed !== seed) build(L, X.cloud.base);
    const f = L.flash;
    const c = v3.lerp(top, bot, 0.15);
    const col = [0.72, 0.8, 1.0];
    const scale = 1 / Math.max(W.env.exposure, 0.5);
    params.set3('FLASH', [c[0], Math.max(c[1], X.cloud.base + 200), c[2]], f * 6 * Math.max(scale, 0.35));
    params.set3('FLASH2', col, 1400);
    params.set3('FLASH3', bot, f * lerp(0.5, 0.4, X.day));
    params.set3('FLASH4', v3.norm(v3.sub(c, ctx.camera.position)), 0);
    const reveal = L.hold ? 1 : clamp(L.age / 0.06, 0.15, 1);
    U.data.set([f > 0 ? Math.min(1.5, 0.25 + f) * smoothstep(0, 0.05, f) : 0, reveal, 1, 0, ...col, Math.max(scale, 0.3) * 1.5]);
    if (f > 0) U.upload();
  };
  api.draw = (c) => {
    if (!n || W.lightning.flash <= 0 || r.debugMode) return;
    let e = cache.get(c.view);
    if (!e || e.ver !== c.view.version) { e = { ver: c.view.version, bg: pipe.bind(buf, U.buf, c.depthView, c.normalView) }; cache.set(c.view, e); }
    const pass = c.beginPass('rx.bolt', { depth: null });
    pass.setPipeline(pipe.pipe); pass.setBindGroup(0, c.globalBG); pass.setBindGroup(1, e.bg);
    pass.draw(6, n); pass.end(); gpu.countDraw(n * 2);
  };
  return api;
}

export function createMeteors(ctx, params) {
  const list = []; const R = rng(99);
  let auto = 6;
  const api = {
    auto: true,
    get count() { return list.length; },
    spawn(o = {}) {
      if (typeof o === 'number') o = { count: o };
      const count = clamp(Math.round(o.count ?? 1), 1, MAX_METEORS);
      let base = o.dir;
      if (base && !Array.isArray(base)) base = [base.x, base.y, base.z];
      if (!base) { const f = ctx.camera.forward; base = [f[0], Math.max(f[1], 0.45), f[2]]; }
      base = v3.norm(base);
      const t1 = v3.norm(v3.cross(base, Math.abs(base[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0])), t2 = v3.cross(t1, base);
      const radiant = (R() < 0.5 ? 0 : Math.PI) + R.range(-0.5, 0.5);
      for (let i = 0; i < count; i++) {
        if (list.length >= MAX_METEORS) list.shift();
        const spread = o.scatter ?? (count > 1 ? 0.4 : 0.15); // angular scatter in radians; `spread` is the stagger in seconds
        const s = v3.norm(v3.add(base, v3.add(v3.scale(t1, R.range(-spread, spread) * 1.3), v3.scale(t2, R.range(-spread, spread) * 0.7))));
        const a = radiant + R.range(-0.35, 0.35);
        let mv = v3.add(v3.scale(t1, Math.cos(a)), v3.scale(t2, -(Math.abs(Math.sin(a)) * 0.5 + 0.45)));
        mv = v3.norm(v3.sub(mv, v3.scale(s, v3.dot(mv, s))));
        const dur = o.duration || R.range(0.7, 1.3);
        list.push({ s, mv, len: R.range(0.35, 0.6), dur, age: o.hold ? dur * R.range(0.35, 0.7) : -(i === 0 ? 0 : R() * (o.spread ?? Math.min(3, count * 0.4))), hold: o.hold || 0, b: (o.intensity || 1) * R.range(0.6, 1.4), hue: R() });
      }
      return count;
    },
    update(dt, nightK) {
      if (dt > 0 && api.auto && nightK > 0.5) { auto -= dt * nightK; if (auto <= 0) { auto = R.range(8, 25); const a = R() * 6.28; api.spawn({ count: 1, dir: [Math.cos(a), R.range(0.6, 1.5), Math.sin(a)], intensity: 0.6 }); } }
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        if (m.hold > 0) { m.hold -= dt; continue; }
        m.age += dt; if (m.age > m.dur) list.splice(i, 1);
      }
    },
    clear() { list.length = 0; },
    prepare(gain) {
      let k = 0;
      for (const m of list) {
        if (m.age < 0) continue;
        const u = m.age / m.dur;
        const head = v3.norm(v3.mad(m.s, m.mv, m.len * u));
        const tail = v3.norm(v3.mad(m.s, m.mv, m.len * Math.max(0, u - 0.6)));
        const b = Math.sin(Math.PI * Math.min(1, u)) * m.b * gain;
        params.set(METEOR_BASE + k * 2, ...head, b); params.set(METEOR_BASE + k * 2 + 1, ...tail, m.hue); k++;
      }
      params.set('METEOR_N', k, 0, 0, 0);
    },
  };
  return api;
}
