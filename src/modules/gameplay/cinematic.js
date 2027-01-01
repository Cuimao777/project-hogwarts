// CINEMATIC: hand over to the `cinematics` service when present, otherwise drift between viewpoints.
import { clamp, lerp, v3, smoothstep, makeSpline, call, has, val, toArray, noise2 } from './util.js';

// Each shot: anchor viewpoint, kind of move, amount (metres or radians), duration, mood.
// Moves are expressed in the anchor's frame: [right, up, forward] offsets for start and end.
const SHOTS = [
  { v: 'establishing', from: [0, 0, 0], to: [-70, -14, 90], dur: 26, fov: [0, -4], mood: 'wonder' },
  { v: 'lake_low', from: [-40, 0.6, -30], to: [30, 2.5, 60], dur: 22, mood: 'wonder', glide: false },
  { v: 'gorge', from: [-10, -6, -20], to: [14, 22, 50], dur: 20, mood: 'exploration' },
  { v: 'great_hall', room: 'great_hall', from: [0, 0.6, 0], to: [0, 5, 26], look: [0, 8, 0], dur: 20, mood: 'wonder' },
  { v: 'west', orbit: 0.22, rise: 25, push: 60, dur: 24, mood: 'exploration' },
  { v: 'front', from: [-30, -2, -30], to: [25, 10, 70], dur: 20, mood: 'exploration' },
  { v: 'aerial', orbit: -0.25, rise: -40, push: 80, dur: 26, mood: 'wonder' },
  { v: 'library', room: 'library', from: [0, 0.4, 0], to: [1.5, 1.2, 5], dur: 14, mood: 'exploration' },
  { v: 'cliff', from: [-50, 4, -40], to: [40, 30, -10], dur: 20, mood: 'exploration' },
  { v: 'east', orbit: 0.2, rise: 30, push: 70, dur: 24, mood: 'exploration' },
  { v: 'gryffindor_common', room: 'gryffindor_common', from: [0, 0.2, 0], to: [1.2, 0.3, 2.5], dur: 13, mood: 'exploration' },
  { v: 'pitch', orbit: 0.5, rise: 10, push: 30, dur: 20, mood: 'exploration' },
  { v: 'stair_well', room: 'stair_well', from: [0, 2, 0], to: [0, 30, 0], look: [0, 30, 0], dur: 18, mood: 'wonder' },
  { v: 's5_year', from: [-50, 10, -40], to: [50, -15, 60], dur: 24, mood: 'wonder' },
  { v: 'slytherin_common', room: 'slytherin_common', from: [0, 0.2, 0], to: [0, 0.4, 6], dur: 13, mood: 'night' },
  { v: 'aerial_north', orbit: 0.25, rise: -30, push: 90, dur: 24, mood: 'exploration' },
  { v: 'ravenclaw_common', room: 'ravenclaw_common', from: [0, 0.2, 0], to: [1, 0.8, 2.5], look: [0, 3, 0], dur: 13, mood: 'wonder' },
  { v: 'harbour_mouth', from: [-30, 6, -60], to: [10, 0, 20], dur: 18, mood: 'exploration' },
  { v: 'far_peak', from: [-60, 0, 0], to: [60, 20, 150], dur: 22, fov: [0, -5], mood: 'wonder' },
  { v: 'hufflepuff_common', room: 'hufflepuff_common', from: [0, 0.1, 0], to: [1, 0.2, 2.2], dur: 12, mood: 'exploration' },
  { v: 's1_rise', from: [40, -120, -60], to: [-40, 20, -40], dur: 24, mood: 'reveal' },
];

export function createCinematic(G) {
  const { ctx, svc, fx } = G, cam = ctx.camera, E = ctx.engine, T = ctx.terrain;
  const S = { index: -1, shot: null, t: 0, external: false, extId: null, extT: 0, speed: 1, glide: null, queue: 0 };

  const usable = (s) => {
    if (!E.viewpoints.has(s.v)) return false;
    if (!s.room) return true;
    return [svc.live('halls'), svc.live('interiors')].some((x) => call(x, 'isBuilt', s.room) === true);
  };

  function clearY(p, m = 6) {
    const g = Math.max(T.heightAt(p[0], p[2]), svc.water.level);
    return [p[0], Math.max(p[1], g + (p[1] < 10 ? 1.2 : m)), p[2]];
  }

  function build(def) {
    const own = def.room && E.viewpoints.get('int_' + def.room);
    const vp = own?.target ? own : E.viewpoints.get(def.v), p = vp.position, tg = vp.target;
    if (own?.target) def = { ...def, from: [0, 0, 0], to: [0.6, 0.3, 2.5], look: null };
    const f = v3.norm(v3.sub(tg, p)); let r = v3.cross(f, [0, 1, 0]); r = v3.len(r) < 1e-3 ? [1, 0, 0] : v3.norm(r);
    const fh = v3.norm([f[0], 0, f[2]]);
    const off = (o) => v3.add(v3.add(v3.mad(p, r, o[0]), [0, o[1], 0]), v3.scale(fh, o[2]));
    let pts = [], looks = [];
    const N = 6;
    for (let i = 0; i <= N; i++) {
      const u = i / N; let q, l = tg.slice();
      if (def.orbit !== undefined) {
        const a = def.orbit * (u - 0.5), dx = p[0] - tg[0], dz = p[2] - tg[2], k = 1 - (def.push * u) / Math.hypot(dx, dz);
        q = [tg[0] + (dx * Math.cos(a) - dz * Math.sin(a)) * k, p[1] + def.rise * u, tg[2] + (dx * Math.sin(a) + dz * Math.cos(a)) * k];
      } else {
        const o = v3.lerp(def.from, def.to, u); o[1] += Math.sin(u * Math.PI) * (def.room ? 0.1 : 3);
        q = off(o);
        if (def.look) l = v3.add(tg, v3.scale(def.look, u));
      }
      if (!def.room) q = clearY(q);
      pts.push(q); looks.push(l);
    }
    if (def.room) { // shorten interior moves that would cross geometry
      const d = v3.sub(pts[N], pts[0]), L = v3.len(d);
      const hit = L > 0.1 && ctx.collision.raycast(pts[0], v3.scale(d, 1 / L), L + 0.5, { terrain: false });
      if (hit) { const k = clamp((hit.distance - 0.8) / L, 0.1, 1); pts = pts.map((q) => v3.lerp(pts[0], q, k)); }
    }
    const fov = vp.fov || 55;
    return { def, path: makeSpline(pts), look: makeSpline(looks), fov0: fov + (def.fov?.[0] || 0), fov1: fov + (def.fov?.[1] || 0), dur: def.dur, start: pts[0], end: pts[N], look0: looks[0], look1: looks[N] };
  }

  function nextIndex(from) {
    for (let k = 1; k <= SHOTS.length; k++) { const i = (from + k + SHOTS.length) % SHOTS.length; if (usable(SHOTS[i])) return i; }
    return -1;
  }

  function pose(pos, look, fov) {
    cam.position = pos.slice(); cam.lookAt(look); cam.fov = fov; cam.roll = 0;
  }
  function cutTo(i) {
    S.index = i; S.glide = null; S.t = 0;
    if (i < 0) { // no known viewpoints: hold an orbit around wherever we are
      const p = cam.position.slice(), tg = v3.mad(p, cam.forward, 200);
      const a = [p, v3.mad(p, cam.right, 30)];
      S.shot = { def: { v: 'here' }, path: makeSpline(a), look: makeSpline([tg, tg]), fov0: cam.fov, fov1: cam.fov, dur: 30, start: a[0], end: a[1], look0: tg, look1: tg };
    } else S.shot = build(SHOTS[i]);
    cam.aperture = 0; cam.exposure = 0; cam.near = 0.05;
    pose(S.shot.start, S.shot.look0, S.shot.fov0);
    cam.cut = true;
    ctx.events.emit('camera:cut', { view: S.shot.def.v, source: 'gameplay' });
    announce();
  }
  function announce() {
    svc.audio.set('sceneMood', S.shot.def.mood || null);
    ctx.events.emit('gameplay:shot', { view: S.shot.def.v, index: S.index });
  }

  function canGlide(a, b) {
    if (a.def.room || b.def.room || b.def.glide === false || a.def.v === 'here') return false;
    const d = v3.dist(a.end, b.start);
    if (d > 650 || d < 5) return false;
    if (v3.dot(v3.norm(v3.sub(a.look1, a.end)), v3.norm(v3.sub(b.look0, b.start))) < 0.2) return false;
    return true;
  }
  function advance(force) {
    const i = nextIndex(S.index);
    if (i < 0) { S.t = 0; return; }
    const nb = build(SHOTS[i]);
    if (!force && canGlide(S.shot, nb)) {
      const a = S.shot, d = v3.dist(a.end, nb.start);
      const ta = v3.norm(v3.sub(a.end, a.path.at(0.9))), tb = v3.norm(v3.sub(nb.path.at(0.1), nb.start));
      const lift = Math.min(80, d * 0.15);
      const m1 = clearY(v3.add(v3.mad(a.end, ta, d * 0.2), [0, lift * 0.6, 0]), 30);
      const mid = clearY(v3.add(v3.lerp(a.end, nb.start, 0.5), [0, lift, 0]), 40);
      const m2 = clearY(v3.add(v3.mad(nb.start, tb, -d * 0.2), [0, lift * 0.6, 0]), 30);
      // stay above the castle mass
      for (const q of [m1, mid, m2]) if (Math.hypot(q[0] - 40, q[2] + 40) < 280) q[1] = Math.max(q[1], 270);
      S.glide = { path: makeSpline([a.end, m1, mid, m2, nb.start]), l0: a.look1, l1: nb.look0, f0: a.fov1, f1: nb.fov0, dur: clamp(d / 28, 8, 18), t: 0, next: nb, i };
      return;
    }
    S.pending = true;
    fx.through(() => { S.pending = false; if (G.mode === 'cinematic' || G.resumeMode === 'cinematic') cutTo(i); }, 1.1, 1.4);
  }

  // ---- external cinematics service ----
  function startExternal(id) {
    const c = svc.get('cinematics');
    if (!c || c.fallback || c.placeholder) return false;
    try {
      let r, used = null;
      const list = toArray(val(c, 'list')).map((x) => (x && typeof x === 'object' ? x.id ?? x.name : x)).filter((x) => x !== undefined);
      if (id === undefined) {
        for (const m of ['enter', 'start', 'tour', 'autoplay', 'playTour', 'attract']) if (has(c, m)) { used = m; r = c[m]({ source: 'gameplay', loop: true }); break; }
      }
      if (!used) {
        if (!has(c, 'play')) return false;
        const pickId = id ?? c.default ?? c.defaultId ?? list.find((x) => /tour|attract|ambient|showcase|demo|auto/i.test(String(x))) ?? list[S.queue++ % Math.max(1, list.length)];
        if (pickId === undefined && !list.length && id === undefined) r = c.play();
        else r = c.play(pickId, { source: 'gameplay', loop: true });
        S.extId = pickId ?? null;
      }
      if (r === false) return false;
      if (r && typeof r.catch === 'function') r.catch(() => { if (S.external) fallback(); });
      S.external = true; S.extT = 0; S.handle = r;
      return true;
    } catch (e) { console.warn('[gameplay] cinematics handoff failed:', e?.message || e); return false; }
  }
  function stopExternal() {
    if (!S.external) return;
    S.external = false;
    const c = svc.get('cinematics');
    if (S.handle && has(S.handle, 'stop')) call(S.handle, 'stop');
    else if (has(c, 'exit')) call(c, 'exit');
    else call(c, 'stop');
    S.handle = null;
  }
  function fallback() {
    S.external = false; S.handle = null;
    G.claimController();
    cutTo(nearestIndex());
  }
  ctx.events.on('cinematic:end', (e) => {
    if (!S.external || G.mode !== 'cinematic') return;
    S.ended = 0.25; // give the service a moment to chain its own next shot
  });
  ctx.events.on('cinematic:start', () => { S.ended = 0; });

  function nearestIndex() {
    let best = -1, bd = Infinity;
    SHOTS.forEach((s, i) => { if (!usable(s)) return; const d = v3.dist(E.viewpoints.get(s.v).position, cam.position); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  const ease = (u) => lerp(u, u * u * (3 - 2 * u), 0.55);

  function update(dt) {
    if (S.external) {
      S.extT += dt;
      if (!svc.get('cinematics')) return fallback();
      if (S.ended > 0) {
        S.ended -= dt;
        if (S.ended <= 0) {
          const c = svc.get('cinematics');
          if (val(c, 'playing', 'isPlaying', 'active')) return;
          const list = toArray(val(c, 'list')).map((x) => (x && typeof x === 'object' ? x.id ?? x.name : x));
          const nx = list.length ? list[(list.indexOf(S.extId) + 1) % list.length] : undefined;
          S.external = false;
          if (nx === undefined || !startExternal(nx)) fallback();
        }
      }
      return;
    }
    if (!S.shot) return;
    dt *= S.speed;
    if (S.glide) {
      const g = S.glide; g.t += dt;
      const u = clamp(g.t / g.dur, 0, 1), e = ease(u);
      pose(g.path.at(e), v3.lerp(g.l0, g.l1, smoothstep(0, 1, u)), lerp(g.f0, g.f1, e));
      if (u >= 1) { S.shot = g.next; S.index = g.i; S.t = 0; S.glide = null; announce(); }
      return;
    }
    S.t += dt;
    const sh = S.shot, u = clamp(S.t / sh.dur, 0, 1), e = ease(u);
    const p = sh.path.at(e);
    const sway = sh.def.room ? 0.01 : 0.15;
    p[1] += noise2(ctx.clock.time * 0.15, 4.2) * sway;
    pose(p, sh.look.at(e), lerp(sh.fov0, sh.fov1, e));
    if (u >= 1 && !S.pending) advance(false);
  }

  return Object.assign(S, {
    update,
    enter(opts = {}) {
      if (opts.resume && (S.shot || S.external)) return;
      S.pending = false;
      if (startExternal(opts.id)) return;
      cutTo(opts.initial ? nextIndex(-1) : S.index >= 0 ? nextIndex(S.index) : nearestIndex());
    },
    exit(opts = {}) {
      if (opts.suspend) return;
      stopExternal();
      if (S.pending || fx.state.fade < 1) { S.pending = false; fx.release(0.3); }
      svc.audio.set('sceneMood', null);
    },
    next() {
      if (S.external) {
        const c = svc.get('cinematics');
        if (has(c, 'next') || has(c, 'skip')) { call(c, has(c, 'next') ? 'next' : 'skip'); return; }
        const list = toArray(val(c, 'list')).map((x) => (x && typeof x === 'object' ? x.id ?? x.name : x));
        if (list.length) { const nx = list[(list.indexOf(S.extId) + 1) % list.length]; stopExternal(); if (!startExternal(nx)) fallback(); }
        return;
      }
      if (S.glide) { S.index = S.glide.i; S.shot = S.glide.next; S.glide = null; }
      if (!S.pending) advance(true);
    },
    current: () => (S.external ? S.extId : S.shot?.def.v),
  });
}
