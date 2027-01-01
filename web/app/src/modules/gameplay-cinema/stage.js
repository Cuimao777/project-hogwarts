// Defensive adapters over the other teams' services. Every call tolerates a missing service or method,
// records whether it worked, and registers its own cleanup.
import { add, sub, mul, mad, mix, len, dist, norm, flat, rightOf, rel, spline, clamp, lerp, sat, damp, rng, isVec, up } from './curve.js';

const vec = (p) => (!p ? null : typeof p.length === 'number' && p.length >= 3 ? [+p[0], +p[1], +p[2]] : typeof p.x === 'number' ? [p.x, p.y ?? 0, p.z ?? 0] : null);

export function createServices(ctx) {
  const missing = new Set(), failures = new Map();
  const get = (n) => { const s = ctx.services.get(n); return s && !s.fallback ? s : null; };
  const has = (n, m) => { const s = get(n); try { return !!s && (m === undefined || typeof s[m] === 'function'); } catch { return false; } };
  const call = (n, m, ...a) => {
    const s = get(n);
    if (!s) { missing.add(n); return undefined; }
    let f; try { f = s[m]; } catch { f = undefined; }
    if (typeof f !== 'function') { missing.add(n + '.' + m); return undefined; }
    try { return f.apply(s, a); } catch (e) { const k = n + '.' + m; if (!failures.has(k)) { failures.set(k, String(e?.message || e)); console.warn(`[cinema] ${k} failed:`, e?.message || e); } return undefined; }
  };
  const prop = (n, k) => { const s = get(n); try { return s ? s[k] : undefined; } catch { return undefined; } };
  const built = (room) => {
    for (const n of ['halls', 'interiors']) { const s = get(n); if (s && !s.placeholder) { try { if (s.isBuilt?.(room) === true) return true; } catch {} } }
    return false;
  };
  return { get, has, call, prop, built, missing, failures };
}

/**
 * A staging scope. Actors and cleanups registered here live until the scope ends (end of shot, or end of film).
 */
export function createScope(D, parent, label) {
  const { ctx, S, world } = D, cam = ctx.camera, P = ctx.plan, T = ctx.terrain;
  const cleanups = [], tickers = [], actors = new Map();
  const sc = {
    D, ctx, plan: P, S, world, label, parent, data: {}, t: 0, dur: 0, time: 0,
    rand: rng(label || 'scope'),
    get cam() { return cam.position; },
    get fwd() { return cam.forward; },
    get right() { return cam.right; },
    get offline() { return !!D.offline; },
    cleanup(fn) { cleanups.push(fn); return fn; },
    tick(fn) { tickers.push(fn); return fn; },
    _tick(dt) { for (const f of tickers) { try { f(dt, sc); } catch (e) { D.warn(label, e); } } },
    _end() { tickers.length = 0; while (cleanups.length) { const f = cleanups.pop(); try { f(); } catch (e) { D.warn(label, e); } } actors.clear(); },
    /** Register a followable actor: { get() -> {position, forward, velocity, ...} | null, fallback?(t) } */
    actor(name, a) { actors.set(name, a); return a; },
    find(name) { return actors.get(name) || parent?.find(name) || builtin(name); },
    pose(name) {
      const a = sc.find(name); if (!a) return null;
      let p = null; try { p = a.get?.(); } catch {}
      if (p && p.position) { a.last = p; return p; }
      if (a.fallback) { try { const f = a.fallback(sc.t); if (f) return f; } catch {} }
      return a.last || null;
    },
    emit(type, payload = {}) { ctx.events.emit(type, payload); return payload; },
    note(what, ok, info) { D.note(what, ok, info); return ok; },
    sound(name, o) { D.sound.play(name, o); },
    mood(m, o) { D.sound.mood(m, o); },
    ground: (x, z) => T.heightFast(x, z),
    /** Point `h` metres above ground (or water). */
    G: (x, z, h = 1.7) => [x, Math.max(P.waterLevel || 0, T.heightFast(x, z)) + h, z],
    floor(x, z, y) { const g = ctx.collision?.groundHeight(x, z, y + 1.5); return isFinite(g) && Math.abs(g - y) < 4 ? g : y; },
    /** Point in the camera's horizontal frame. */
    rel: (r, u, f) => rel(cam.position, cam.forward, r, u, f),
    /** Where the authored camera will be `dt` seconds from now. */
    ahead: (dt) => D.predict(dt),

    // ------------------------------------------------------------ sky
    strike(o = {}) {
      const A = S.get('atmosphere');
      const opts = { intensity: 1.2, ...o };
      // older engines ignore `seed` and `strokes`
      if (o.seed !== undefined && ctx.math?.rng) ctx.world.rand = ctx.math.rng(o.seed);
      if (A?.strike) S.call('atmosphere', 'strike', opts); else ctx.events.emit('lightning:strike', opts);
      const L = ctx.world.lightning;
      if (o.strokes && L && L.strokes?.[0]?.[1] !== o.strokes[0][1]) { L.strokes = o.strokes; L.hold = false; ctx.world._evalLightning?.(); }
      D.sound.derive('thunder', { position: L.position, volume: clamp(opts.intensity, 0.4, 1.3), delay: o.thunder ?? 1.2 });
      return sc.note('lightning', L.age === 0);
    },
    meteors(o = {}) {
      const opts = { count: 6, dir: cam.forward, ...o };
      const A = S.get('atmosphere');
      if (o.tight && S.has('atmosphere', 'meteor')) {
        // one at a time around the aim point, so that the shower lands inside the frame
        const { tight, count, spread = 2, dir, ...rest } = opts, n = count, d = norm(dir);
        const r = rightOf(d), u = norm([d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]]);
        const one = (i) => { const q = norm(add(d, add(mul(r, sc.rand.range(-tight, tight)), mul(u, sc.rand.range(-tight, tight) * 0.6)))); S.call('atmosphere', 'meteor', { ...rest, count: 1, dir: q }); };
        one(0);
        let left = Array.from({ length: n - 1 }, (_, i) => ((i + 0.5 + sc.rand() * 0.5) / n) * spread), el = 0;
        sc.tick((dt) => { el += dt; while (left.length && left[0] <= el) { left.shift(); one(1); } });
      } else ctx.events.emit('sky:meteor', opts);
      D.sound.derive('magic_chime', { volume: 0.35, rate: 0.8, live: !!o.tight });
      return sc.note('meteors', !!A?.meteor, opts.count);
    },

    // ------------------------------------------------------------ crowds
    crowd(name, o = {}) {
      const h = S.call('npcs', 'stage', name, { seed: label, walkBack: false, ...o });
      const ok = !!h && h.ok !== false;
      if (h) sc.cleanup(() => { try { h.release?.(); } catch {} });
      sc.note('npcs:' + name, ok, h?.count);
      return h || { ids: [], count: 0, ok: false, release() {} };
    },
    react(kind, position, radius = 60, o = {}) {
      const r = S.has('npcs', 'react') ? S.call('npcs', 'react', kind, position, radius, o) : (ctx.events.emit('crowd:react', { kind, position, radius, ...o }), undefined);
      if (S.has('npcs', 'react')) D.sound.derive(kind === 'cheer' ? 'cheer' : 'crowd', { position, volume: 0.7, live: true });
      sc.note('react:' + kind, S.has('npcs'), r);
      return r;
    },
    npc(id) { return S.call('npcs', 'get', id) || null; },
    npcs(pos, r, f) { const l = S.call('npcs', 'query', pos, r, f); return Array.isArray(l) ? l.map((x) => (x && typeof x === 'object' ? x : S.call('npcs', 'get', x))).filter(Boolean) : []; },
    npcActor(name, id, fallback) { return sc.actor(name, { get: () => { const n = sc.npc(id); return n && n.position ? { position: vec(n.position), forward: vec(n.forward) || [0, 0, 1], velocity: vec(n.velocity) || [0, 0, 0], raw: n } : null; }, fallback }); },
    /** Internal staging record behind a public handle, when this build exposes one. */
    _stage(h) { try { const A = S.prop('npcs', 'sim')?.staging?.active; if (A && h) for (const q of A) if (q.id === h.id) return q; } catch {} return null; },
    /** The reader in the window seat, timed so that she turns a page (or looks out) `at` seconds into the shot. */
    reader(at = 5, { gaze = false } = {}) {
      const h = sc.crowd('study');
      const q = sc._stage(h) || h;
      // her clock runs 4.5 s ahead of the stage clock; pages turn from 8.5 s of each 14 s cycle, the look out starts at 34.5 s
      if (q && typeof q.t === 'number') q.t = (gaze ? 34.5 : 22.5) - 4.5 - (at - sc.t) + (at - sc.t > 18 ? 42 : 0);
      return h;
    },
    /**
     * Fill a room with students. There is no public stage for this, so people are sent there with sendTo,
     * or seated directly through the staging internals when those are reachable.
     */
    populate(room, n = 20, o = {}) {
      const acts = o.acts || ['chat', 'read', 'homework', 'chat'];
      const sim = S.prop('npcs', 'sim');
      let k = 0;
      try {
        const st = sim?.staging, pl = st && sim.places?.get?.(room);
        if (pl && typeof st.stage === 'function' && typeof st.put === 'function' && typeof st.pick === 'function') {
          const name = '_cinema_fill';
          st['s_' + name] = function (h) {
            if (o.fresh !== false) this.evict(h, (a) => a.room === room || a.dest?.place === pl);
            const who = this.pick(n, (a) => !a.p.isStaff && (!o.house || a.p.house === o.house));
            let seats = (pl.seats || []).filter((s) => !s.owner && !s.reserved && !s.teacher && !s.bed);
            const F = o.focus, R = h.R;
            // prefer sitters who face the lens, and thin out neighbours on the same sofa
            const facing = (s) => { if (!o.cam) return 0; const dx = o.cam[0] - s.x, dz = o.cam[2] - s.z, l = Math.hypot(dx, dz) || 1; return (Math.sin(s.yaw) * dx + Math.cos(s.yaw) * dz) / l; };
            const score = (s) => (F ? Math.hypot(s.x - F[0], s.z - F[2]) / (o.spread || 4) : 0) + R() * 1.5 - facing(s) * (o.face ?? 0.8) + (s.kind === 'floor' ? 1 : 0);
            seats = seats.filter((s) => !o.avoid || !o.avoid.some(([p, r]) => Math.hypot(s.x - p[0], s.z - p[2]) < r)).map((s) => [s, score(s)]).sort((a, b) => a[1] - b[1]).map((q) => q[0]);
            who.forEach((a, i) => {
              const act = acts[i % acts.length], spot = seats[i];
              if (!spot && o.seatedOnly !== false) return;
              this.put(h, a, { act, place: room, spot, label: 'At leisure', social: act === 'chat' });
            });
          };
          const h = st.stage(name, { seed: o.seed || label, walkBack: false });
          delete st['s_' + name];
          sc.cleanup(() => { try { h.release(); } catch {} });
          k = h.count;
          sc.note('populate:' + room, k > 0, k);
          return h;
        }
      } catch (e) { D.warn('populate', e); }
      if (S.has('npcs', 'sendTo')) {
        const l = S.call('npcs', 'list', { ...(o.house ? { house: o.house } : {}), staff: false, limit: n * 3 }) || [];
        for (const x of l) { if (k >= n) break; const id = x && typeof x === 'object' ? x.id : x; if (S.call('npcs', 'sendTo', id, room, { instant: true, activity: acts[k % acts.length], seconds: 120 })) k++; }
      }
      sc.note('populate:' + room, k > 0, k);
      return { count: k, ids: [] };
    },
    /**
     * A Quidditch match whose play follows `at(t)`. The public `focus` option is read live by the current
     * implementation; internals, when present, let the pack track it without lag.
     */
    match(at, o = {}) {
      const F = at(sc.t).slice();
      const h = sc.crowd('quidditch', { focus: F, crowd: o.crowd ?? 600, teams: o.teams, seed: o.seed || label });
      let g = null; try { g = S.prop('npcs', 'sim')?.flight?.games?.get('quidditch_pitch') || null; if (!g?.f?.F?.l) g = null; } catch { g = null; }
      const drive = (t) => {
        const p = at(t); F[0] = p[0]; F[1] = p[1]; F[2] = p[2];
        if (g) { try { const [u, v] = g.f.F.l(p[0], p[2]); g.focus = F; g.u = g.tu = u; g.v = g.tv = v; g.h = g.th = Math.max(6, p[1] - g.f.y); g.timer = 1; } catch { g = null; } }
      };
      if (g && o.clock !== undefined) { try { S.prop('npcs', 'sim').flight.t = o.clock; g.riders.forEach((a, i) => { if (a.fl) { a.fl.slot = i + 1; a.fl.seed = i * 7.3; a.fl.alt = ((i * 0.37) % 1); } }); } catch {} }
      drive(sc.t);
      if (g) { try { const fl = S.prop('npcs', 'sim').flight; for (const a of g.riders) if (a.fl && a.fl.role !== 'keeper' && a.fl.phase === 'air') { fl._target(a, a.fl, 0); a.x = a.fl.tx; a.y = a.fl.ty; a.z = a.fl.tz; } } catch {} }
      sc.tick(() => drive(sc.t));
      // Choreographed lines for individual riders: lines[i](t) -> position. Without internals the pack just follows `at`.
      const cast = [];
      if (g && o.lines) {
        try {
          const fl = S.prop('npcs', 'sim').flight;
          const rank = { chaser: 0, seeker: 1, beater: 2 };
          const pool = g.riders.filter((a) => a.fl && a.fl.phase === 'air' && a.fl.role in rank).sort((a, b) => rank[a.fl.role] - rank[b.fl.role] || a.id - b.id);
          const A = pool.filter((a) => a.fl.side === (o.side ?? 0)), Bs = pool.filter((a) => a.fl.side !== (o.side ?? 0));
          const order = []; for (let i = 0; i < 8; i++) { if (A[i]) order.push(A[i]); if (Bs[i]) order.push(Bs[i]); }
          const map = new Map();
          o.lines.forEach((fn, i) => { const a = order[i]; if (!a) return; map.set(a, fn); cast.push(a); });
          const vel = (fn, t) => mul(sub(fn(t + 0.1), fn(t - 0.1)), 5);
          for (const [a, fn] of map) { const p = fn(sc.t), v = vel(fn, sc.t); [a.x, a.y, a.z] = p; [a.vx, a.vy, a.vz] = v; a.yaw = Math.atan2(v[0], v[2]); a.speed = Math.hypot(v[0], v[2]); }
          const orig = fl._target;
          fl._target = function (a, f, dt) {
            const fn = map.get(a); if (!fn) return orig.call(this, a, f, dt);
            const t = sc.t, p = fn(t), v = vel(fn, t), sp = len(v) || 1;
            // aim well ahead along the line, correcting drift
            const q = mad(add(p, mul(sub(p, [a.x, a.y, a.z]), 1.5)), v, 12 / sp);
            f.tx = q[0]; f.ty = q[1]; f.tz = q[2]; f.face = null; f.arrive = 2;
            const lag = (p[0] - a.x) * v[0] / sp + (p[1] - a.y) * v[1] / sp + (p[2] - a.z) * v[2] / sp;
            return clamp(sp + lag * 1.5, 2, 40);
          };
          sc.cleanup(() => { delete fl._target; if (fl._target !== orig) fl._target = orig; });
          if (g.ball && cast[0]) { g.poss = cast[0].fl.side; Object.assign(g.ball, { to: cast[0], from: null, shot: null, t: 1, dur: 0.5, hold: 1e3, live: true, x: cast[0].x, y: cast[0].y, z: cast[0].z }); }
        } catch (e) { D.warn('match', e); }
      }
      const pass = (i) => { const B = g?.ball, to = cast[i]; if (!B || !to) return; Object.assign(B, { from: B.to, to, fx: B.x, fy: B.y, fz: B.z, t: 0, dur: 0.7, hold: 1e3 }); };
      const shoot = (p, d = 1) => { const B = g?.ball; if (!B || !B.to) return; Object.assign(B, { shot: p.slice(), aim: null, from: B.to, to: null, fx: B.x, fy: B.y, fz: B.z, t: 0, dur: d }); };
      return { h, game: g, scripted: cast.length > 0, pass, shoot, riders: () => (h.ids || []).slice(0, 16).map((id) => sc.npc(id)).filter((n) => n && n.position && n.position[1] > (o.floor ?? 66)) };
    },
    bell(kind = 'lesson_end', o = {}) {
      ctx.events.emit('bell:ring', { kind, hour: Math.floor(ctx.world.hour), source: 'cinematic', ...o });
      const n = o.strokes ?? 3;
      for (let i = 0; i < n; i++) D.sound.derive('bell', { delay: i * 1.5, rate: kind.startsWith('lesson') ? (i % 2 ? 1.335 : 1.5) : 1, volume: 0.75 });
      sc.note('bell', true);
    },

    // ------------------------------------------------------------ creatures
    spawn(kind, o = {}, name) {
      const id = S.call('creatures', 'spawn', kind, o);
      const ok = id !== null && id !== undefined;
      sc.note('spawn:' + kind, ok);
      if (!ok) { if (name) sc.actor(name, { fallback: () => ({ position: o.position, forward: [Math.sin(o.yaw || 0), 0, Math.cos(o.yaw || 0)], velocity: [0, 0, 0] }) }); return null; }
      sc.cleanup(() => S.call('creatures', 'remove', id));
      if (name) sc.actor(name, { id, get: () => creaturePose(S.call('creatures', 'get', id)) });
      return id;
    },
    /** Internal record of a spawned land animal, when reachable. */
    _beast(id) { try { const L = S.prop('creatures', 'debug')?.land; const a = L?.byId?.get?.(id); return a && a.temp ? { L, a } : null; } catch { return null; } },
    /** Change what a spawned animal is doing mid-shot. Falls back to leaving it as spawned. */
    act(id, act, seconds = 1e9) {
      const b = sc._beast(id); if (!b || typeof b.L.setAct !== 'function') return false;
      try { b.L.setAct(b.a, act, seconds); return true; } catch { return false; }
    },
    /** Keep resident animals of a kind off the set for this shot. */
    clearBeasts(kind, pos, r = 80) {
      sc.calm();
      try {
        const L = S.prop('creatures', 'debug')?.land; if (!Array.isArray(L?.all)) return;
        for (const a of L.all) if (!a.temp && !a.fixed && !a.hidden && (!kind || a.kind === kind) && Math.hypot(a.x - pos[0], a.z - pos[2]) < r) { a.hidden = true; sc.cleanup(() => { a.hidden = false; }); }
      } catch {}
    },
    /** A winged beast flying along `path`. Documented flyby underneath; steered along the path when possible. */
    beastFly(kind, path, o = {}, name = kind) {
      const sp = spline(path), speed = kind === 'thestral' ? 13 : 15, t0 = sc.t - (o.lead || 0) / speed;
      const sAt = (t) => clamp((t - t0) * speed, 0, sp.length);
      const fb = (t) => { const s = sAt(t), d = sp.dirAt(s / sp.length, 0.03); return { position: sp.atS(s), forward: d, velocity: mul(d, speed) }; };
      const p0 = fb(sc.t), mid = sp.atS(Math.min(sp.length - 1, (o.lead || 0) + 40));
      const dir = flat(sub(mid, sp.atS(0)));
      const id = sc.spawn(kind, { position: mad(sp.atS(0), dir, 40), script: 'flyby', dir, lead: 40, variant: o.variant, scale: o.scale, duration: 60 });
      const b = id != null ? sc._beast(id) : null;
      if (b?.a?.fl && b.a.f) {
        try {
          const { a } = b, f = a.f, yaw = Math.atan2(p0.forward[0], p0.forward[2]);
          Object.assign(f, { x: p0.position[0], y: p0.position[1], z: p0.position[2], yaw, vx: Math.sin(yaw) * speed, vz: Math.cos(yaw) * speed, vy: 0 });
          a.x = f.x; a.y = f.y; a.z = f.z; a.yaw = yaw;
          let s = sAt(sc.t);
          const carrot = sp.atS(s + 30).slice();
          a.fl.legs = [carrot, carrot];
          const steer = () => {
            let best = s, bd = 1e9;
            for (let k = -6; k <= 20; k += 2) { const q = clamp(s + k, 0, sp.length), d = dist(sp.atS(q), [f.x, f.y, f.z]); if (d < bd) { bd = d; best = q; } }
            s = best;
            let g = sp.atS(s + 32);
            if (s + 32 > sp.length) g = mad(sp.atS(sp.length), sp.dirAt(1, 0.03), s + 32 - sp.length);
            carrot[0] = g[0]; carrot[1] = g[1]; carrot[2] = g[2];
            if (o.flap !== undefined) { const fl = typeof o.flap === 'function' ? o.flap(sc.t) : o.flap; f.gliding = fl < 0.5; f.cycleT = 1; }
          };
          steer(); sc.tick(steer);
        } catch (e) { D.warn('beastFly', e); }
      }
      return sc.actor(name, { id, path: sp, fallback: fb, get: () => (id != null ? creaturePose(S.call('creatures', 'get', id)) : null) });
    },
    /** Owl fly-by. `near` is the point it passes; it arrives there after about lead/speed seconds. */
    owl(o = {}, name) {
      const opts = { near: cam.position.slice(), ...o };
      let id;
      if (o.spawn) {
        const { near, spawn, ...rest } = opts;
        id = S.call('creatures', 'spawn', 'owl', { position: near, script: 'flyby', ...rest });
        if (id != null) sc.cleanup(() => S.call('creatures', 'remove', id));
        D.sound.derive('wings', { position: near, delay: 0.6, live: true });
      } else {
        const e = { ...opts }; ctx.events.emit('owl:flyby', e); id = e.owl;
        if (id == null && S.has('owls', 'summon') && !S.has('owls', 'flyby')) id = S.call('owls', 'summon', opts);
        D.sound.derive('wings', { position: opts.near, delay: Math.max(0.2, (o.lead ?? 18) / (o.speed || 12) - 0.5) });
      }
      sc.note('owl', id != null);
      if (name) sc.actor(name, { id, get: () => (id != null ? creaturePose(S.call('owls', 'get', id)) : null), fallback: () => ({ position: opts.near, forward: opts.dir || [0, 0, 1], velocity: [0, 0, 0] }) });
      return id;
    },
    /** Fly one owl along an authored path by possessing and steering it. */
    pilot(path, o = {}, name = 'owl') {
      const sp = spline(path), speed = o.speed || 14, lead = o.lead ?? 0;
      const t0 = Math.max(0, sc.t) - lead;
      const sAt = (t) => clamp((t - t0) * speed, 0, sp.length);
      const fb = (t) => { const s = sAt(t); return { position: sp.atS(s), forward: sp.dirAt(s / sp.length, 0.02), velocity: mul(sp.dirAt(s / sp.length, 0.02), speed) }; };
      const p0 = fb(sc.t);
      let id = null;
      if (S.has('owls', 'possess') && S.has('owls', 'steer')) {
        id = S.call('creatures', 'spawn', 'owl', { position: p0.position, dir: p0.forward, script: 'flyby', lead: 0.5, speed, species: o.species || 'snowy', scale: o.scale, carry: o.carry });
        if (id != null && S.call('owls', 'possess', id) === false) { S.call('creatures', 'remove', id); id = null; }
      }
      sc.note('owl:pilot', id != null);
      if (id != null) {
        sc.cleanup(() => { S.call('owls', 'release', id); S.call('creatures', 'remove', id); });
        let s = sAt(sc.t);
        const steer = () => {
          const c = creaturePose(S.call('owls', 'get', id)); if (!c) return;
          // pursue a carrot ahead of the nearest point
          let best = s, bd = 1e9;
          for (let k = -10; k <= 30; k += 2) { const q = clamp(s + k, 0, sp.length), d = dist(sp.atS(q), c.position); if (d < bd) { bd = d; best = q; } }
          s = best;
          const want = sAt(sc.t), goal = sp.atS(Math.min(sp.length, s + (o.look || 14)));
          const err = want - s;
          S.call('owls', 'steer', id, { dir: norm(sub(goal, c.position)), speed: clamp(speed + err * 0.8, speed * 0.6, speed * 1.6), flap: typeof o.flap === 'function' ? o.flap(sc.t) : o.flap });
        };
        steer(); sc.tick(steer);
      }
      return sc.actor(name, { id, get: () => (id != null ? creaturePose(S.call('owls', 'get', id)) : null), fallback: fb, path: sp });
    },
    post(count = 90, o = {}) { ctx.events.emit('owl:deliver', { room: 'great_hall', count, source: 'cinematic', ...o }); for (let i = 0; i < 4; i++) D.sound.derive('wings', { delay: i * 0.4, volume: 1.1 }); sc.note('owl:post', S.has('owls')); },
    squid(o = {}) {
      const opts = { mode: 'shadow', instant: false, side: 1, ...o };
      // `arrive`: start far enough back that the squid crosses `position` after that many seconds
      if (o.arrive !== undefined && opts.position && opts.dir) {
        const sp = opts.speed ?? 2.4;
        opts.position = mad(opts.position, flat(opts.dir), -sp * 0.9 * o.arrive);
        delete opts.arrive;
      }
      let r;
      if (S.has('squid', 'appear')) r = S.call('squid', 'appear', opts); else ctx.events.emit('squid:appear', opts);
      if (S.has('squid')) sc.cleanup(() => S.call('squid', 'hide', true));
      D.sound.derive('squid', { volume: 0.9, delay: 0.6 });
      sc.note('squid', S.has('squid'), r?.mode);
      return r;
    },
    ghost(o = {}, name) {
      let id;
      const opts = { instant: true, ...o };
      if (o.temp !== false && !o.id && S.has('creatures', 'spawn')) {
        id = S.call('creatures', 'spawn', o.who || 'ghost', { script: 'idle', position: o.position || o.path?.[0], ...opts });
        if (id != null) sc.cleanup(() => S.call('creatures', 'remove', id));
      }
      if (id == null) { id = S.call('ghosts', 'summon', opts); if (id != null) sc.cleanup(() => S.call('ghosts', 'dismiss', id)); }
      sc.note('ghost', id != null);
      if (name) sc.actor(name, { id, get: () => (id != null ? creaturePose(S.call('ghosts', 'get', id)) : null), fallback: () => ({ position: o.position || o.path?.[0], forward: [0, 0, 1], velocity: [0, 0, 0] }) });
      return id;
    },
    /** Keep the resident ghosts off the set. */
    noGhosts() { if (S.has('ghosts', 'setEnabled')) { S.call('ghosts', 'setEnabled', false); sc.cleanup(() => S.call('ghosts', 'setEnabled', true)); } },
    /**
     * Under a fast time-lapse a crow can lose its landing spot halfway down, which throws and gets the whole
     * wild-bird system switched off. While this scope lives, send such birds back into the air.
     */
    guardBirds() {
      try {
        const B = S.prop('creatures', 'debug')?.birds;
        if (!B || !Array.isArray(B.birds) || typeof B.update !== 'function' || B._cineGuard) return;
        const orig = B.update;
        const fix = () => { for (const b of B.birds) if (b.mode === 'land' && !b.spot) { b.mode = 'fly'; b.t = 0; b.final = false; } };
        B._cineGuard = true;
        B.update = function (dt) { fix(); try { return orig.call(this, dt); } catch (e) { if (!B.birds.some((b) => b.mode === 'land' && !b.spot)) throw e; fix(); } };
        sc.cleanup(() => { fix(); B.update = orig; delete B._cineGuard; try { B.settle?.(); } catch {} });
      } catch {}
    },
    calm() { if (S.has('creatures', 'setCalm')) { S.call('creatures', 'setCalm', true); sc.cleanup(() => S.call('creatures', 'setCalm', false)); } },

    // ------------------------------------------------------------ boats
    /**
     * Launch a boat along `path`. The boat starts at arc length `s0` (default: far enough in to be under way)
     * and its speed is trimmed so that it keeps station with the authored schedule.
     */
    boat(path, o = {}, name = 'boat') {
      const sp = spline(path.map((p) => [p[0], 0, p[2]]));
      const speed = o.speed ?? 5, s0 = o.s0 ?? 20, t0 = Math.max(0, sc.t);
      const sched = o.schedule || ((t) => s0 + (t - t0) * speed);
      const fb = (t) => { const s = sched(t), f = sp.dirAt(s / sp.length, 0.01), p = sp.atS(s); return { position: p, forward: f, velocity: mul(f, speed), bow: mad(p, f, 2.2), lantern: up(mad(p, f, 3), 2) }; };
      let id = null;
      if (S.has('boats', 'launch')) {
        const pts = []; const n = Math.max(8, Math.ceil(sp.length / 8));
        for (let i = 0; i <= n; i++) pts.push(sp.at(i / n));
        id = S.call('boats', 'launch', pts, { speed, lantern: o.lantern ?? true, startAt: clamp(sched(sc.t) / sp.length, 0.001, 0.99), locked: true, dock: false, linger: 1e6, livery: o.livery, oars: o.oars, cargo: o.cargo });
        if (id && typeof id === 'object') id = id.id ?? null;
      }
      sc.note('boat', id != null);
      if (id != null) {
        sc.cleanup(() => S.call('boats', 'remove', id));
        if (o.sync !== false && S.has('boats', 'setSpeed')) {
          let s = sched(sc.t), acc = 0;
          sc.tick((dt) => {
            acc += dt; if (acc < 0.1) return; acc = 0;
            const b = S.call('boats', 'getPose', id); if (!b) return;
            let best = s, bd = 1e9;
            for (let k = -6; k <= 12; k += 0.5) { const q = sp.atS(s + k), d = Math.hypot(q[0] - b.position[0], q[2] - b.position[2]); if (d < bd) { bd = d; best = s + k; } }
            s = best;
            const want = sched(sc.t), v = (sched(sc.t + 0.5) - sched(sc.t - 0.5));
            S.call('boats', 'setSpeed', id, clamp(v + (want - s) * 0.6, 0.3, 30));
          });
        }
      }
      const a = sc.actor(name, { id, path: sp, sched, fallback: fb, get: () => {
        if (id == null) return null;
        const b = S.call('boats', 'getPose', id); if (!b?.position) return null;
        const f = vec(b.forward) || [Math.sin(b.yaw || 0), 0, Math.cos(b.yaw || 0)];
        return { position: vec(b.position), forward: f, velocity: vec(b.velocity) || [0, 0, 0], bow: vec(b.bow), lantern: vec(b.lantern), seat: vec(b.seat), raw: b };
      } });
      return a;
    },
    fleet(n, route, o = {}) {
      const ids = S.call('boats', 'fleet', n, route, { lantern: true, keep: true, dock: false, ...o });
      const ok = !!ids && ids.length > 0;
      if (ok) sc.cleanup(() => { if (ids.release) ids.release(); else for (const i of ids) S.call('boats', 'remove', i); });
      sc.note('fleet', ok, ids?.length);
      return ids || [];
    },

    // ------------------------------------------------------------ magic
    letter(path, o = {}, name = 'letter') {
      const sp = spline(path), dur = o.duration || clamp(sp.length / 6, 2, 30), t0 = sc.t;
      const fb = (t) => { const u = sat((t - t0) / dur), f = sp.dirAt(u, 0.01); return { position: sp.at(u), forward: f, velocity: mul(f, sp.length / dur), progress: u }; };
      const pts = Array.from({ length: 61 }, (_, i) => sp.at(i / 60));
      const payload = { path: pts, duration: dur, ease: false, id: 'cinema', ...o };
      let h = null;
      ctx.events.emit('magic:letter', payload);
      const L = S.prop('magic', 'letter');
      if (!L?.active && S.has('magic', 'sendLetter')) h = S.call('magic', 'sendLetter', payload);
      const live = () => h || S.prop('magic', 'letter');
      const ok = !!live()?.active;
      sc.note('letter', ok);
      D.sound.derive('magic_chime', { volume: 0.6 });
      if (ok) sc.cleanup(() => { try { const l = live(); if (l?.active) l.stop?.(); } catch {} });
      return sc.actor(name, { path: sp, t0, dur, fallback: fb, get: () => { const l = live(); return l?.active && l.position ? { position: vec(l.position), forward: vec(l.forward) || [0, 0, 1], velocity: vec(l.velocity) || [0, 0, 0], progress: l.progress } : null; } });
    },
    cast(spell, o = {}, name) {
      const h = S.call('magic', 'cast', spell, { source: 'cinematic', ...o });
      sc.note('cast:' + spell, !!h);
      if (h) { D.usedMagic = true; if (o.keep !== true) sc.cleanup(() => { try { (h.dismiss || h.stop || h.cancel)?.call(h); } catch {} }); }
      if (name) sc.actor(name, { h, get: () => (h && h.active !== false && h.position ? { position: vec(h.position), forward: vec(h.forward) || o.dir || [0, 0, 1], velocity: [0, 0, 0] } : null), fallback: () => ({ position: (Array.isArray(o.path) && o.path[0]) || o.target || o.origin, forward: o.dir || [0, 0, 1], velocity: [0, 0, 0] }) });
      return h;
    },
    burst(kind, position, o = {}) { D.usedMagic = true; if (S.has('magic', 'burst')) return S.call('magic', 'burst', kind, position, o); ctx.events.emit('fx:burst', { kind, position, ...o }); },
    /** The silver guardian, flown along an authored path. */
    patronus(path, o = {}, name = 'patronus') {
      const sp = spline(path), speed = o.speed || 8.8, t0 = sc.t + (o.instant === false ? 0.75 : 0);
      const fb = (t) => { const s = clamp((t - t0) * speed, 0, sp.length), d = sp.dirAt(s / sp.length, 0.03); return { position: sp.atS(s), forward: d, velocity: mul(d, speed) }; };
      const p0 = sp.atS(0), d0 = sp.dirAt(0, 0.03);
      let s = 0;
      const follow = (t, st) => {
        const p = st?.pos; if (!p) return sp.atS(Math.min(sp.length, t * speed + 6));
        let best = s, bd = 1e9;
        for (let k = -2; k <= 12; k += 1) { const q = clamp(s + k, 0, sp.length), d = dist(sp.atS(q), p); if (d < bd) { bd = d; best = q; } }
        s = best;
        const la = o.look || 7;
        return s + la > sp.length ? mad(sp.atS(sp.length), sp.dirAt(1, 0.03), s + la - sp.length) : sp.atS(s + la);
      };
      const { look, ...rest } = o;
      const h = sc.cast('patronus', { origin: mad(p0, d0, -2.2), dir: d0, path: follow, instant: true, duration: 30, force: true, turn: 1, ...rest });
      D.sound.derive('magic_chime', { volume: 0.8 }); D.sound.derive('whoosh', { volume: 0.6, delay: 0.1 });
      return sc.actor(name, { h, path: sp, fallback: fb, get: () => {
        if (!h || h.active === false || !h.position) return null;
        const f = vec(h.forward) || d0, v = vec(h.entity?.state?.vel) || mul(f, speed);
        return { position: vec(h.position), forward: f, velocity: v };
      } });
    },
    /** A fill or practical light owned by this scope. */
    light(o) {
      const l = ctx.lights.add({ color: [1, 0.7, 0.4], intensity: 10, radius: 10, ...o, position: o.position.slice() });
      sc.cleanup(() => l.remove());
      if (o.follow) sc.tick(() => { const p = o.follow(sc); if (p) l.position = p; });
      return l;
    },
    /** Scale other teams' lights matching a predicate for the life of this scope. */
    dimLights(pred, k) {
      const L = ctx.lights?.lights; if (!Array.isArray(L)) return;
      for (const l of L) { try { if (!pred(l)) continue; const i = l.intensity; l.intensity = i * k; sc.cleanup(() => { l.intensity = i; }); } catch {} }
    },
    /** Local fog bank; mutate the returned object to animate it. */
    fogbank(o) { const b = D.atmos.set({ ...o }); sc.cleanup(() => { if (D.atmos.bank === b) D.atmos.set(null); }); return b; },
    emitter(o) { try { const e = ctx.particles.createEmitter(o); sc.cleanup(() => e.remove()); return e; } catch { return null; } },

    // ------------------------------------------------------------ castle fabric
    door(id, open = true, instant = false) {
      const owner = ['halls', 'interiors'].find((n) => S.has(n, 'getDoor') && S.call(n, 'getDoor', id)) || (S.has('interiors', 'setDoor') ? 'interiors' : 'halls');
      const before = S.has(owner, 'getDoor') ? S.call(owner, 'getDoor', id) : null;
      const set = (v, inst) => { const r = S.has(owner, 'setDoor') ? S.call(owner, 'setDoor', id, v, inst ? { instant: true, source: 'cinematic' } : { source: 'cinematic' }) : undefined; if (r === undefined || r === false) ctx.events.emit(v ? 'door:open' : 'door:close', { id, source: 'cinematic' }); };
      if (!before || before.open !== open) { set(open, instant); if (!instant) D.sound.derive(open ? 'door_open' : 'door_close', { position: P.door(id)?.pos, rate: 0.7, volume: 1 }); }
      if (before && !sc.data['door:' + id]) { sc.data['door:' + id] = true; const was = before.open; sc.cleanup(() => S.call(owner, 'setDoor', id, was, { instant: true })); }
      return before;
    },
    feast(on = true, meal = 'dinner') {
      if (!S.has('halls', 'setFeast')) return;
      S.call('halls', 'setFeast', on, { meal });
      sc.cleanup(() => S.call('halls', 'setFeast', null));
    },
    hall(candles, sky) {
      if (!S.has('halls', 'setMood')) return;
      if (!sc.data.hall) { sc.data.hall = true; sc.cleanup(() => S.call('halls', 'setMood', { auto: true, fade: 0 })); }
      const o = { fade: 0 }; if (candles !== undefined) o.candles = candles; if (sky !== undefined) o.sky = sky;
      S.call('halls', 'setMood', o);
    },
    movers() {
      const w = S.prop('interiors', 'stairWell');
      let l = null; try { l = w?.movers?.(); } catch {}
      if (!l) l = S.call('stairs', 'list', { moving: true });
      return Array.isArray(l) ? l.filter((m) => m && m.moving !== false) : [];
    },
    /** Move stairs: a list of keys/ids, or {count, position}. */
    stairs(which = { count: 3 }) {
      if (!sc.data.stairs) { sc.data.stairs = true; sc.cleanup(() => { S.call('stairs', 'reset'); S.call('stairs', 'reset'); }); }
      let n = 0;
      if (Array.isArray(which)) { for (const k of which) { if (S.call('stairs', 'move', k)) n++; } if (!n && which.length) { if (S.has('stairs', 'moveMany')) n = S.call('stairs', 'moveMany', which.length) || 0; else ctx.events.emit('stairs:move', { count: which.length }); } }
      else if (S.has('stairs', 'moveMany')) n = S.call('stairs', 'moveMany', which.count || 3, which.position ? { position: which.position } : {}) || 0;
      else ctx.events.emit('stairs:move', which);
      if (n) D.sound.derive('stair_move', { volume: 0.9, delay: 0.2 });
      sc.note('stairs', n > 0, n);
      return n;
    },
    portraits(level = 1, seconds) {
      if (!S.has('portraits', 'agitate')) return sc.note('portraits', false);
      S.call('portraits', 'agitate', level, seconds);
      if (!sc.data.portraits) { sc.data.portraits = true; sc.cleanup(() => { S.call('portraits', 'agitate', 0); S.call('portraits', 'recall'); }); }
      return sc.note('portraits', true);
    },
    /** Send the sitters nearest `pos` visiting their neighbours. */
    visit(pos, n = 4) {
      const l = S.call('portraits', 'list', 'stair_well'); if (!Array.isArray(l)) return 0;
      if (!sc.data.portraits) { sc.data.portraits = true; sc.cleanup(() => { S.call('portraits', 'agitate', 0); S.call('portraits', 'recall'); }); }
      const near = l.filter((p) => p?.position && p.atHome !== false).sort((a, b) => dist(a.position, pos) - dist(b.position, pos)).slice(0, n * 3);
      let k = 0;
      for (let i = 0; i < near.length && k < n; i++) {
        const p = near[i], q = near.find((o, j) => j > i && o.normal && p.normal && o.normal[0] === p.normal[0] && o.normal[2] === p.normal[2]);
        if ((q && S.call('portraits', 'visit', p.id, q.id)) || S.call('portraits', 'visit', p.id)) k++;
      }
      sc.note('portraits:visit', k > 0, k);
      return k;
    },

    // ------------------------------------------------------------ grounds
    train(o = {}) {
      const r = S.call('grounds', 'callTrain', { at: 'viaduct', hold: true, ...o });
      sc.note('train', !!r);
      if (r) sc.cleanup(() => { try { r.release ? r.release() : S.call('grounds', 'releaseTrain'); } catch {} });
      return r;
    },
    control(id, v) { return world.control(id, v); },
  };
  function builtin(name) {
    if (name === 'train') return { get: () => { const t = S.call('grounds', 'getTrain'); return t?.position ? { position: vec(t.position), forward: vec(t.direction) || norm(vec(t.velocity) || [0, 0, 1]), velocity: vec(t.velocity) || [0, 0, 0], raw: t } : null; } };
    if (name === 'squid') return { get: () => { const s = S.prop('squid', 'state'); return s?.position ? { position: vec(s.position), forward: vec(s.forward) || [0, 0, 1], velocity: vec(s.velocity) || [0, 0, 0] } : null; } };
    if (name === 'patronus') return { get: () => { const p = S.prop('magic', 'patronus'); return p?.active ? { position: vec(p.position), forward: vec(p.forward) || [0, 0, 1], velocity: [0, 0, 0] } : null; } };
    if (name === 'letter') return { get: () => { const l = S.prop('magic', 'letter'); return l?.active ? { position: vec(l.position), forward: vec(l.forward) || [0, 0, 1], velocity: vec(l.velocity) || [0, 0, 0] } : null; } };
    return null;
  }
  return sc;
}

function creaturePose(c) {
  if (!c || !c.position) return null;
  return { position: vec(c.position), forward: vec(c.forward) || [0, 0, 1], velocity: vec(c.velocity) || [0, 0, 0], raw: c };
}
