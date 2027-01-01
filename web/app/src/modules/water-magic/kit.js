// Reusable effect building blocks: trails, bolts, comets, impacts, world queries.
import { ST, SP, SW, VO, DI } from './fx.js';
import { R, rand, v3, clamp, saturate, lerp, smoothstep, easeOut, easeIn, easeInOut, basis, bezier, randDir, randInSphere, wob, TAU, PAL, mixc, pulse } from './util.js';

/** World-space history trail. */
export class Trail {
  constructor(life = 0.6, spacing = 0.04, max = 80) { this.life = life; this.sp = spacing; this.max = max; this.pts = []; this.t = 0; this.drift = null; }
  push(p, dt) {
    this.t += dt;
    const P = this.pts;
    if (this.drift) for (const q of P) { q[0] += this.drift[0] * dt; q[1] += this.drift[1] * dt; q[2] += this.drift[2] * dt; }
    while (P.length && this.t - P[0][3] > this.life) P.shift();
    if (!p) { this.head = null; return; }
    const l = P[P.length - 1];
    if (!l || Math.hypot(p[0] - l[0], p[1] - l[1], p[2] - l[2]) > this.sp) { P.push([p[0], p[1], p[2], this.t]); if (P.length > this.max) P.shift(); }
    this.head = [p[0], p[1], p[2], this.t];
  }
  get alive() { return this.pts.length > 0; }
  draw(fx, style, w, c, a, { seed = 0, c1 = null, grow = 0, off = null, fadePow = 2, fadeIn = 0 } = {}) {
    const P = this.pts, n = P.length; if (n < 1 || a <= 0.002) return;
    if (n + (this.head ? 1 : 0) < 2 || !fx.strand(style, seed)) return;
    const col = [0, 0, 0];
    const one = (q, i) => {
      const u = saturate((this.t - q[3]) / this.life), k = 1 - u, ka = a * (fadePow === 2 ? k * k : k ** fadePow) * (fadeIn ? smoothstep(0, fadeIn, u) : 1);
      let cc = c; if (c1) { col[0] = c[0] + (c1[0] - c[0]) * u; col[1] = c[1] + (c1[1] - c[1]) * u; col[2] = c[2] + (c1[2] - c[2]) * u; cc = col; }
      const ww = grow ? w * (0.4 + grow * u) : w * (0.15 + 0.85 * k);
      if (off) { const o = off(u, q[3]); fx.pt(q[0] + o[0], q[1] + o[1], q[2] + o[2], ww, cc, ka); }
      else fx.pt(q[0], q[1], q[2], ww, cc, ka);
    };
    const step = n > 70 ? 2 : 1;
    for (let i = 0; i < n; i += step) one(P[i], i);
    if (this.head) { const l = P[n - 1]; if (Math.hypot(this.head[0] - l[0], this.head[1] - l[1], this.head[2] - l[2]) > 1e-4) one(this.head, n); }
  }
}

/** Jagged lightning path by midpoint displacement. */
export function boltPath(a, b, rough = 0.18, levels = 5, rng = R) {
  let pts = [a.slice(), b.slice()];
  let amp = v3.dist(a, b) * rough;
  for (let l = 0; l < levels; l++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const m = v3.lerp(pts[i], pts[i + 1], 0.5), d = v3.norm(v3.sub(pts[i + 1], pts[i]));
      let o = [rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1]; o = v3.mad(o, d, -v3.dot(o, d));
      out.push(v3.mad(m, o, amp), pts[i + 1]);
    }
    pts = out; amp *= 0.55;
  }
  return pts;
}
export function makeBolt(a, b, { rough = 0.16, levels = 6, branches = 6, rng = R } = {}) {
  const main = boltPath(a, b, rough, levels, rng), len = v3.dist(a, b), dir = v3.norm(v3.sub(b, a));
  const list = [{ pts: main, w: 1, t0: 0, t1: 1 }];
  for (let i = 0; i < branches; i++) {
    const k = Math.floor((0.1 + 0.75 * rng()) * (main.length - 1)), s = main[k];
    const d = v3.norm(v3.add(dir, v3.scale([rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1], 1.1)));
    const L = len * (0.12 + 0.25 * rng());
    const br = boltPath(s, v3.mad(s, d, L), rough * 1.3, Math.max(3, levels - 2), rng);
    const t0 = k / (main.length - 1);
    list.push({ pts: br, w: 0.45, t0, t1: Math.min(1.2, t0 + L / len) });
    if (rng() < 0.6) {
      const j = Math.floor(br.length * (0.3 + 0.4 * rng())), d2 = v3.norm(v3.add(d, [rng() - 0.5, rng() - 0.5, rng() - 0.5]));
      list.push({ pts: boltPath(br[j], v3.mad(br[j], d2, L * 0.5), rough * 1.3, 3, rng), w: 0.25, t0: t0 + (L / len) * 0.5, t1: t0 + L / len });
    }
  }
  return list;
}
export function drawBolt(fx, bolt, w, c, a, reveal = 1.3, style = ST.BOLT) {
  for (const b of bolt) {
    if (reveal <= b.t0) continue;
    const f = saturate((reveal - b.t0) / (b.t1 - b.t0)), n = Math.max(1, Math.floor(f * (b.pts.length - 1)));
    if (!fx.strand(style, b.t0 * 7)) return;
    for (let i = 0; i <= n; i++) { const u = i / (b.pts.length - 1), k = b.w === 1 ? 1 : 1 - u * 0.85; fx.ptv(b.pts[i], w * b.w * k, c, a * (b.w === 1 ? 1 : 0.4 + 0.6 * k) * (0.5 + 0.5 * b.w)); }
  }
}

/** Helical filaments wrapped around a path function f(u)->p. */
export function helix(fx, f, { n = 3, turns = 3, r = 0.1, w = 0.01, c = PAL.gold, a = 1, seg = 32, phase = 0, u0 = 0, u1 = 1, style = ST.FIL, r1 = r, taper = true, seed = 0 } = {}) {
  if (u1 - u0 < 1e-3) return;
  // stable frame along the path
  const P = [], T = [], N = [];
  for (let i = 0; i <= seg; i++) P.push(f(u0 + (u1 - u0) * (i / seg)));
  let prevN = null;
  for (let i = 0; i <= seg; i++) {
    const t = v3.norm(v3.sub(P[Math.min(seg, i + 1)], P[Math.max(0, i - 1)]));
    let nn = prevN ? v3.mad(prevN, t, -v3.dot(prevN, t)) : basis(t)[0];
    if (v3.len(nn) < 1e-4) nn = basis(t)[0];
    prevN = v3.norm(nn); T.push(t); N.push(prevN);
  }
  for (let k = 0; k < n; k++) {
    fx.curve(seg, style, seed + k * 0.37, c, (s, o, i) => {
      const u = u0 + (u1 - u0) * s, an = phase + (k / n) * TAU + u * turns * TAU;
      const env = taper ? Math.max(0, Math.sin(Math.PI * s)) : 1;
      const rr = lerp(r, r1, u) * (taper ? 0.25 + 0.75 * Math.sqrt(Math.max(env, 0)) : 1);
      const B = v3.cross(T[i], N[i]), cs = Math.cos(an) * rr, sn = Math.sin(an) * rr;
      o.p[0] = P[i][0] + N[i][0] * cs + B[0] * sn; o.p[1] = P[i][1] + N[i][1] * cs + B[1] * sn; o.p[2] = P[i][2] + N[i][2] * cs + B[2] * sn;
      o.w = w * (0.4 + 0.6 * env); o.a = a * env;
    });
  }
}

/** A curved path between two points. */
export function arcPath(a, b, lift = 0.5, side = 0) {
  const d = v3.sub(b, a), L = v3.len(d) || 1, dir = v3.scale(d, 1 / L);
  let s = v3.cross(dir, [0, 1, 0]); s = v3.len(s) < 1e-3 ? [1, 0, 0] : v3.norm(s);
  const up = v3.cross(s, dir);
  const c1 = v3.mad(v3.mad(v3.mad(a, d, 0.3), up, lift), s, side), c2 = v3.mad(v3.mad(v3.mad(a, d, 0.7), up, lift * 0.8), s, side * 0.6);
  const f = (u) => bezier(a, c1, c2, b, u); f.len = L; f.ctrl = [a, c1, c2, b];
  return f;
}

// ------------------------------------------------------------------ effect manager
export class Effects {
  constructor(M) { this.M = M; this.list = []; }
  /** add({dur, update(dt,e), draw(fx,e), end(e), at:[[t,fn],...]}) */
  add(e) {
    e.t = 0; e.dur ??= 1; e.dead = false;
    if (e.at) e.at = e.at.slice().sort((x, y) => x[0] - y[0]);
    e.kill = () => { if (!e.dead) { e.dead = true; try { e.end?.(e); } catch (err) { this.M.ctx.error(err); } } };
    e.after = (t, fn) => { (e.at ||= []).push([e.t + t, fn]); e.at.sort((x, y) => x[0] - y[0]); };
    this.list.push(e); this.M.fx.dirty = true;
    return e;
  }
  update(dt) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const e = L[i]; if (e.dead) continue;
      e.t += dt;
      try {
        while (e.at && e.at.length && e.at[0][0] <= e.t && !e.dead) e.at.shift()[1](e);
        if (!e.dead) e.update?.(dt, e);
      } catch (err) { this.M.ctx.error(err); e.kill(); }
      if (e.t >= e.dur) e.kill();
    }
    if (L.some((e) => e.dead)) this.list = L.filter((e) => !e.dead);
  }
  draw(fx) { for (const e of this.list) if (!e.dead && e.draw) { try { e.draw(fx, e); } catch (err) { this.M.ctx.error(err); e.kill(); } } }
  clear(filter) { for (const e of this.list) if (!filter || filter(e)) e.kill(); this.list = this.list.filter((e) => !e.dead); }
}

// ------------------------------------------------------------------ world queries
export function makeWorld(ctx) {
  const C = ctx.collision, T = ctx.terrain, P = ctx.plan;
  const W = {
    ray(o, d, max = 60, opts) {
      try {
        const h = C.raycast(o, d, max, opts);
        // the heightfield may cut through cellars and dungeons; built floors win there
        if (h && !h.collider && W.indoors(o)) return C.raycast(o, d, max, { ...opts, terrain: false });
        return h;
      } catch { return null; }
    },
    indoors(p) {
      const r = W.room(p); if (r) return !/harbou?r|cave|grotto/.test(r.id + (r.kind || ''));
      const I = ctx.services.get('interiors'); try { return !!(I?.roomAt && I.roomAt(p)); } catch { return false; }
    },
    /** Ray that also stops at the water surface. */
    cast(o, d, max = 60) {
      let h = W.ray(o, d, max);
      const wat = ctx.services.get('water'), lvl = wat?.level ?? P.waterLevel ?? 0;
      if (d[1] < -1e-4 && o[1] > lvl) {
        const t = (lvl - o[1]) / d[1];
        if (t < (h ? h.distance : max)) {
          const p = v3.mad(o, d, t);
          if (W.waterDepth(p[0], p[2]) > 0 && !W.room(p)) h = { distance: t, point: p, normal: [0, 1, 0], collider: null, water: true };
        }
      }
      return h;
    },
    waterDepth(x, z) { try { const w = ctx.services.get('water'); return w?.depthAt ? w.depthAt(x, z) : T.waterDepthAt(x, z); } catch { return 0; } },
    waterY(x, z) { try { return ctx.services.get('water')?.heightAt(x, z) ?? 0; } catch { return 0; } },
    ground(p, up = 0.5) {
      const g = C.groundAt(p[0], p[2], p[1] + up); let y = g.y;
      if (!g.collider && isFinite(y) && y > p[1] - 6 && Math.abs(y - T.heightAt(p[0], p[2])) < 0.05 && W.indoors(p)) { const f = C.groundAt(p[0], p[2], p[1] + up, { terrain: false }).y; if (isFinite(f) && p[1] - f < 12) y = f; }
      if (!isFinite(y)) { const r = W.room(p); y = r ? r.y : (T.heightAt(p[0], p[2]) < p[1] + up ? T.heightAt(p[0], p[2]) : p[1] - 1.6); }
      return y;
    },
    /** Ground or water surface. */
    surface(p, up = 0.5) {
      const y = W.ground(p, up);
      if (y < 0.5 && p[1] > -1 && !W.room(p) && W.waterDepth(p[0], p[2]) > 0) return Math.max(y, W.waterY(p[0], p[2]));
      return y;
    },
    room(p) { const r = P.roomAt(p[0], p[1], p[2]); return r && !r.outdoor ? r : null; },
    /** Clamp a point so it stays on the near side of any wall between `from` and `to`. */
    clampTo(from, to, pad = 0.3) {
      const d = v3.sub(to, from), L = v3.len(d); if (L < 1e-4) return to.slice();
      const n = v3.scale(d, 1 / L), h = W.ray(from, n, L + pad);
      return h ? v3.mad(from, n, Math.max(0, Math.min(L, h.distance - pad))) : to.slice();
    },
    visible(a, b, slack = 0.4) {
      const d = v3.sub(b, a), L = v3.len(d); if (L < slack) return true;
      const h = W.ray(a, v3.scale(d, 1 / L), L - slack, { terrain: true });
      return !h;
    },
    ceiling(p, max = 30) { const h = W.ray(p, [0, 1, 0], max, { terrain: false }); return h ? h.distance : Infinity; },
  };
  return W;
}

// ------------------------------------------------------------------ stock moments
export function makeKit(M) {
  const fx = M.fx, E = M.effects, W = M.world;
  const K = {};

  /** Anticipation: motes and filaments spiral into the wand tip. */
  K.gather = (getPos, c, dur = 0.3, { r = 0.35, n = 40, power = 1, c2 = PAL.white } = {}) => {
    const p0 = getPos();
    const s = fx.swarm({ mode: SW.GATHER, pos: p0, count: n, kind: SP.STREAK, color: c, color2: c2, intensity: 2.5 * power, size: 0.006, p: [r, 3.5], life: dur * 0.8, stagger: dur * 0.35, stretch: 0.06, follow: getPos });
    const seed = R() * 10, dirs = [0, 1, 2, 3].map(() => randDir());
    return E.add({ dur: dur + 0.12, tag: 'gather', draw(fx, e) {
      const p = getPos(), u = saturate(e.t / dur), k = easeIn(u), out = 1 - smoothstep(dur, dur + 0.12, e.t);
      fx.mote(p, 0.02 + 0.05 * k * power, c2, (1 + 5 * k) * out);
      fx.glow(p, 0.08 + 0.12 * k, c, 0.5 * k * out * power);
      for (let i = 0; i < 4; i++) {
        const [T, B] = basis(dirs[i]);
        fx.curve(14, ST.FIL, seed + i, c, (s, o) => {
          const q = saturate(u * 1.3 - s * 0.3), rr = r * (1 - easeIn(q)) + 0.005, an = q * 5 + i * 1.7 + seed;
          const cs = Math.cos(an) * rr, sn = Math.sin(an) * rr;
          o.p[0] = p[0] + T[0] * cs + B[0] * sn; o.p[1] = p[1] + T[1] * cs + B[1] * sn; o.p[2] = p[2] + T[2] * cs + B[2] * sn;
          o.w = 0.006; o.a = 2.2 * Math.sin(Math.PI * s) * out * smoothstep(0, 0.2, u);
        });
      }
      fx.light(p, c, 3 * k * out * power, 5, 0.1);
    } });
  };

  /** Release flash at the tip. */
  K.muzzle = (p, dir, c, power = 1) => {
    fx.swarm({ mode: SW.BURST, pos: p, axis: dir, count: 18 * power, kind: SP.STREAK, color: PAL.white, color2: c, intensity: 3, size: 0.005, p: [0.01, 0.55, 1, 0.3], speed: 2.5 * power, drag: 4, life: 0.35, stretch: 0.04 });
    fx.spawnLight({ position: p, color: c, intensity: 6 * power, radius: 7, life: 0.35, attack: 0.02 });
    E.add({ dur: 0.4, draw(fx, e) {
      const u = e.t / 0.4, k = (1 - u) ** 2;
      fx.glint(p, 0.12 * power * (0.6 + u), c, 3 * k, 0.3);
      fx.ring(v3.mad(p, dir, 0.05 + u * 0.25), dir, 0.03 + easeOut(u) * 0.14 * power, 0.006, c, 2.5 * k, { seg: 28 });
    } });
  };

  /**
   * A comet travelling along path(u). Calls onArrive(p) at the end.
   */
  K.comet = (path, { dur, speed = 16, c = PAL.gold, c2 = PAL.white, w = 0.02, power = 1, style = ST.FIL, strands = 3, twist = 0.06, trail = 0.35, light = 8, onArrive, onMove, ease = (u) => u, sparks = 30, sparkKind = SP.MOTE, grav = 0.3, cheap = false } = {}) => {
    const len = path.len || v3.dist(path(0), path(1));
    dur ??= clamp(len / speed, 0.15, 2.5);
    const core = new Trail(trail, Math.max(0.03, len / 60), 60);
    const side = cheap ? [] : [...Array(strands)].map(() => new Trail(trail * 1.5, Math.max(0.03, len / 70), 70));
    const seed = R() * 10; let pos = path(0), arrived = false, acc = 0;
    const e = E.add({ dur: dur + trail * 1.6, pos,
      update(dt, e) {
        const u = saturate(e.t / dur);
        if (!arrived) {
          const prev = pos; pos = path(ease(u)); e.pos = pos;
          const d = v3.sub(pos, prev), L = v3.len(d), dir = L > 1e-5 ? v3.scale(d, 1 / L) : [0, 0, 1];
          // subdivide long steps so trails stay smooth
          const steps = clamp(Math.ceil(L / 0.15), 1, 8), u0 = saturate((e.t - dt) / dur);
          const [T, B] = basis(dir);
          for (let s = 1; s <= steps; s++) {
            const uu = lerp(u0, u, s / steps), q = path(ease(uu)), h = dt / steps;
            core.push(q, h);
            side.forEach((tr, i) => { const an = uu * len * 2.2 + (i / strands) * TAU + seed, rr = twist * (0.6 + 0.4 * Math.sin(uu * 9 + i)); tr.push(v3.mad(v3.mad(q, T, Math.cos(an) * rr), B, Math.sin(an) * rr), h); });
          }
          acc += sparks * dt * (cheap ? 0.3 : 1) * fx.density;
          while (acc > 1) { acc--; fx.emit({ p: v3.lerp(prev, pos, R()), v: v3.add(v3.scale(randDir(), 0.5), v3.scale(dir, 0.8)), life: rand(0.4, 1.1), size: 0.018 * power + 0.006, size1: 0.004, c: c2, c1: c, a: 2.5, kind: sparkKind, drag: 2, grav, turb: 1.5 }); }
          onMove?.(pos, dir, u, dt);
          if (u >= 1) { arrived = true; onArrive?.(pos, dir); }
        } else { core.push(null, dt); side.forEach((t) => t.push(null, dt)); }
      },
      draw(fx, e) {
        core.draw(fx, style, w * 2.2, c2, 3.2 * power, { c1: c, seed });
        if (!cheap) core.draw(fx, ST.SOFT, w * 7, c, 0.35 * power, { seed });
        side.forEach((t, i) => t.draw(fx, ST.FIL, w * 0.9, c, 2.2 * power, { seed: seed + i }));
        if (!arrived) {
          fx.mote(pos, w * 5, c2, 5 * power);
          fx.glow(pos, w * 14, c, 0.5 * power);
          if (!cheap) fx.glint(pos, w * 9, c, 1.2 * power, (e.t * 0.7) % 1);
          if (light) fx.light(pos, c, light * power, 8, 0.2);
        }
      } });
    e.travel = dur;
    return e;
  };

  /** Impact burst. n = surface normal or null for mid-air. */
  K.impact = (p, n, c, { power = 1, c2 = PAL.white, sparks = 40, decal = true, light = 14, dur = 1.2, ring = 1, grav = 3, cheap = false, scorch = false } = {}) => {
    const nn = n || [0, 1, 0], q = n ? v3.mad(p, n, 0.04) : p;
    const floor = n && n[1] > 0.7 ? p[1] : W.ground(q);
    fx.swarm({ mode: SW.BURST, pos: q, axis: n || [0, 0, 0], count: sparks * power, kind: SP.STREAK, color: c2, color2: c, intensity: 3.5, size: 0.007, p: [0.03, n ? 0.45 : 0, 1, 0.2], speed: 4.5 * Math.sqrt(power), drag: 2.2, gravity: grav, life: 0.7, stretch: 0.035, floor });
    fx.swarm({ mode: SW.BURST, pos: q, axis: n || [0, 0, 0], count: sparks * 0.8 * power, kind: SP.MIX, color: c, color2: c2, intensity: 2.2, size: 0.022, p: [0.1, n ? 0.4 : 0, 1, 0.8], speed: 1.4 * power, drag: 2.5, gravity: -0.15, life: 1.6 * dur, floor, mix: true });
    fx.spawnLight({ position: v3.mad(q, nn, n ? 0.35 : 0), color: c, intensity: light * power, radius: 9 + 4 * power, life: 0.9 * dur, attack: 0.03 });
    if (cheap) { E.add({ dur: 0.35, draw(fx, e) { const k = 1 - e.t / 0.35; fx.glow(q, 0.5 * power, c, 1.5 * k * k); fx.glint(q, 0.5 * power, c2, 3 * k); } }); return; }
    const seed = R() * 10, axes = [randDir(), randDir(), randDir()];
    const [T, B] = basis(nn);
    const rays = [...Array(7)].map((_, i) => { const a = (i / 7) * TAU + rand(-0.3, 0.3); return { d: v3.norm(v3.add(v3.add(v3.scale(T, Math.cos(a)), v3.scale(B, Math.sin(a))), v3.scale(nn, n ? rand(0.05, 0.6) : rand(-0.8, 0.8)))), l: rand(0.4, 1.0) * power }; });
    E.add({ dur: (scorch ? 4 : 1.6) * dur, draw(fx, e) {
      const t = e.t, k = Math.exp(-t * 7), u = saturate(t / 0.6);
      if (t < 0.8) {
        fx.halo(q, 1.8 * power, c, 3 * k, 0.12 * power);
        fx.glint(q, 0.7 * power, c2, 4 * k, seed % 1);
        fx.mote(q, 0.25 * power, c2, 6 * k);
        const fade = (1 - u) ** 2;
        if (ring) {
          if (n) fx.ring(q, nn, 0.1 + easeOut(u) * 1.1 * power * ring, 0.02, c, 3 * fade, { seg: 48, wobble: 0.02, seed });
          else axes.forEach((ax, i) => fx.ring(q, ax, 0.1 + easeOut(saturate(u * (1 + i * 0.2))) * (0.6 + i * 0.2) * power * ring, 0.014, c, 2.5 * fade, { seg: 40, from: i, to: i + 4.5, taper: true }));
        }
        for (const r of rays) {
          const h = easeOut(u * 1.6) * r.l, tl = easeIn(u) * r.l;
          if (h - tl > 0.01 && fx.strand(ST.FIL, seed)) { fx.ptv(v3.mad(q, r.d, tl), 0.004, c, 0); fx.ptv(v3.mad(q, r.d, (h + tl) / 2), 0.014, c, 3 * fade); fx.ptv(v3.mad(q, r.d, h), 0.006, c2, 3 * fade); }
        }
        if (t < 0.4) fx.distort(DI.SHOCK, q, 1.2 * power, 1.0 * (1 - t / 0.4), easeOut(t / 0.4));
      }
      if (n && decal) {
        if (t < 0.9 && ring) fx.volume(VO.RING, p, 1.8 * power, c, 1.6 * (1 - t / 0.9), nn, [easeOut(t / 0.9), 0.3, 0.5, seed]);
        const after = Math.exp(-t * 1.8) * (1 - smoothstep(1.0 * dur, 1.6 * dur, t));
        if (scorch) fx.volume(VO.SCORCH, p, 0.9 * power, c, 2, nn, [saturate(t / (3.5 * dur)), 0.8 * (1 - smoothstep(3 * dur, 4 * dur, t)), 0.4, seed]);
        else fx.volume(VO.CAUSTIC, p, 1.1 * power, c, 0.9 * after, nn, [0, 0, 0.4, seed]);
      } else if (t < 1.6 * dur) fx.halo(q, 1.2 * power, c, 0.5 * Math.exp(-t * 2.5), 0.2);
    } });
  };

  /** Lingering motes. */
  K.afterglow = (p, ext, c, { n = 40, dur = 3, c2 = PAL.white, size = 0.02, rise = 0.5, a = 1.8 } = {}) =>
    fx.swarm({ mode: SW.DRIFT, pos: p, axis: typeof ext === 'number' ? [ext, ext, ext] : ext, count: n, kind: SP.MIX, color: c, color2: c2, mix: true, intensity: a, size, p: [0.15, rise], life: 2.2, duration: dur, fadeIn: 0.3, fadeOut: dur * 0.7 });

  /** Fizzle when a spell finds nothing. */
  K.fizzle = (p, dir, c) => {
    const end = W.clampTo(p, v3.mad(p, dir, 2.5), 0.2);
    K.comet(arcPath(p, end, 0.15, 0.1), { dur: 0.35, c, w: 0.012, power: 0.6, strands: 2, light: 3, onArrive: (q) => {
      fx.swarm({ mode: SW.BURST, pos: q, count: 30, kind: SP.MOTE, color: c, color2: PAL.white, intensity: 2, size: 0.018, p: [0.05, 0, 1, 0.6], speed: 1.2, drag: 3, gravity: 1.2, life: 1.0 });
      fx.spawnLight({ position: q, color: c, intensity: 4, radius: 5, life: 0.5 });
    } });
  };
  return K;
}
