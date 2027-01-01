// Adapts the magic module's spells to a free-flying camera.
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const mad = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const FIRE = [[[1, 0.72, 0.3], [1, 0.32, 0.08]], [[1, 0.55, 0.25], [0.9, 0.2, 0.1]], [[1, 0.35, 0.22], [0.8, 0.1, 0.08]], [[0.6, 0.8, 1], [0.3, 0.45, 1]], [[0.55, 1, 0.65], [0.15, 0.6, 0.4]]];

export function createSpells(engine) {
  const magic = engine.services.get('magic');
  if (!magic) return null;
  const cam = engine.camera, T = engine.terrain;
  const floor = (x, z) => Math.max(0, T.heightFast(x, z));
  const altitude = () => {
    const p = cam.position; let g = floor(p[0], p[2]);
    try { const c = engine.collision.groundAt(p[0], p[2], p[1]); if (c && isFinite(c.y)) g = Math.max(g, c.y); } catch {}
    return Math.max(0, p[1] - g);
  };
  const hit = (o, d, max) => {
    let best = null;
    try { const h = engine.collision.raycast(o, d, max); if (h) best = h.distance; } catch {}
    if (d[1] < -1e-3 && o[1] > 0) { const t = -o[1] / d[1]; if (t < (best ?? max)) best = t; }
    return best;
  };

  /** A circuit laid out in front of the caster so the guardian stays in view. */
  function guardianPath(p, d, k) {
    const f = norm([d[0], 0, d[2]]), r = [-f[2], 0, f[0]], turn = Math.random() < 0.5 ? 1 : -1;
    const R = 7 * k, free = hit(p, f, 40 * k) ?? 40 * k;
    const D = clamp(free - R - 2, 9 * k, 14 * k);
    const home = p.slice();
    let y = p[1] + clamp(d[1], -0.35, 0.3) * D * 0.8 + 0.5 * k;
    const c0 = mad(p, f, D);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; y = Math.max(y, floor(c0[0] + Math.cos(a) * R, c0[2] + Math.sin(a) * R) + 3 * k); }
    const lift = y - p[1];
    const off = [0, 0, 0]; let last = 0;
    return (t, st) => {
      // drift along with the caster
      const dt = clamp(t - last, 0, 0.1); last = t;
      const now = cam.position, far = Math.hypot(now[0] - home[0], now[2] - home[2]);
      if (far < 250) for (let i = 0; i < 3; i++) off[i] += (now[i] - home[i] - off[i]) * (1 - Math.exp(-0.8 * dt));
      const c = [c0[0] + off[0], home[1] + lift + off[1], c0[2] + off[2]];
      const q = st.pos, u = (q[0] - c[0]) * f[0] + (q[2] - c[2]) * f[2], v = (q[0] - c[0]) * r[0] + (q[2] - c[2]) * r[2];
      const at = (uu, vv, yy) => [c[0] + f[0] * uu + r[0] * vv, Math.max(c[1] + yy, floor(c[0] + f[0] * uu + r[0] * vv, c[2] + f[2] * uu + r[2] * vv) + 2.5 * k), c[2] + f[2] * uu + r[2] * vv];
      if (t < 0.8 || (u < -R * 1.3 && t < 3)) return at(-R * 0.2, turn * R * 0.9, 0);
      const a = Math.atan2(v, u) - turn * 0.9, w = R * (1 + 0.15 * Math.sin(t * 0.5));
      return at(Math.cos(a) * w, Math.sin(a) * w, Math.sin(t * 0.7) * 1.4 * k + (t > 14 ? 5 * k : 0));
    };
  }

  let sigil = 0;
  /** Extra options that keep an effect readable from the current vantage. */
  function adapt(id, o = {}) {
    const p = cam.position, d = o.dir || cam.forward, alt = altitude(), air = clamp((alt - 6) / 60, 0, 1);
    const out = { ...o };
    const ahead = (dist, dir = d) => { const h = hit(p, dir, dist + 2); return mad(p, dir, h === null ? dist : Math.max(2, h - 1.5)); };
    switch (id) {
      case 'patronus': {
        const f = norm([d[0], 0.05, d[2]]);
        let up = null; try { up = engine.collision.raycast(p, [0, 1, 0], 14); } catch {}
        const room = engine.plan.roomAt(p[0], p[1], p[2]);
        if (!o.path && !o.center && !up && !(room && !room.outdoor) && (hit(p, f, 16) ?? 99) >= 16) {
          const k = 1.15 + air * 0.9;
          out.scale ??= 1.6 * k; out.path = guardianPath(p, d, k);
        }
        break;
      }
      case 'lumina':
        out.radius ??= 2.4 + air * 0.6;
        if (!o.target) out.target = ahead(5.5 + air * 1.5);
        break;
      case 'runes':
        out.size ??= 1.15 + air * 0.8; out.distance ??= 4.8 + air * 3.5;
        if (!o.sigil && magic.runes?.sigils?.length) out.sigil = magic.runes.sigils[sigil++ % magic.runes.sigils.length];
        break;
      case 'ventus':
        if (!o.target) {
          const f = norm([d[0], 0, d[2]]);
          let h = hit(p, d, 30 + air * 90), q = null;
          if (h !== null && h > 4) q = mad(p, d, h);
          else if (alt < 14) q = mad(p, f, 16 + alt);
          else {
            // from the air, set the whirlwind on the ground below the line of sight when that is still in view
            const down = norm([f[0], Math.min(d[1], 0) - 0.32, f[2]]); h = hit(p, down, 260);
            if (h !== null) q = mad(p, down, h);
          }
          if (q) {
            q[1] = Math.max(q[1], floor(q[0], q[2])) + 0.6;
            const far = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), k = clamp(far / 15, 1, 5);
            out.target = q; out.radius ??= 4.5 * k; out.height ??= 7 * k * (1 + (k - 1) * 0.12); out.strength ??= 1 + Math.min(1.5, (k - 1) * 0.4); out.drift ??= 0.8 * k;
          } else { out.target = mad(p, f, 22); out.target[1] -= 6; out.radius ??= 8; out.height ??= 12; }
        }
        break;
      case 'tempestas': out.transition ??= 6; break;
      case 'incendio':
        if (!o.target && alt > 8 && hit(p, d, 18) === null) out.target = mad(p, d, 30);
        break;
    }
    return out;
  }
  // casts issued by magic's own input handler (rune clicks)
  globalThis.__lite.hooks.cast = (id, o) => (o && o.source === 'player' && !o.lite ? adapt(id, o) : o);

  // ---- fireworks, drawn with engine particles so they carry across the lake
  const queue = [], rockets = [], P = engine.renderer.particles;
  function bloom(q, k, [c0, c1]) {
    const gain = 3.2 + 6 * (1 - engine.world.night);
    const base = { position: q, velocity: [0, 0, 0], color: c0, colorEnd: c1, intensity: gain, intensityEnd: gain * 0.25, alpha: 1, alphaEnd: 0, fadeIn: 0.02, drag: 1.5, gravity: 5 * k, wind: 0.2 };
    P.emit({ ...base, count: 220, radius: 0.5 * k, radial: 30 * k, speed: 2 * k, life: 2.3, lifeJitter: 0.25, size: 0.32 * k, sizeEnd: 0.1 * k, shape: 'streak', stretch: 0.12 });
    P.emit({ ...base, count: 120, radius: 0.5 * k, radial: 17 * k, speed: 5 * k, life: 2.8, lifeJitter: 0.4, size: 0.4 * k, sizeEnd: 0.08 * k, shape: 'spark', color: c0, colorEnd: c1, intensity: gain * 0.8 });
    P.emit({ ...base, count: 1, speed: 0, life: 0.35, size: 5 * k, sizeEnd: 10 * k, shape: 'glow', intensity: gain * 0.08, gravity: 0 });
    try { magic.spawnLight({ position: q, color: c0, intensity: 500 * k, radius: 140 * k, life: 1.4 }); } catch {}
  }
  engine.systems.push({ owner: 'lite', fn: (dt) => {
    for (let i = queue.length - 1; i >= 0; i--) if ((queue[i].t -= dt) <= 0) queue.splice(i, 1)[0].fn();
    for (let i = rockets.length - 1; i >= 0; i--) {
      const R = rockets[i]; R.t += dt; const u = Math.min(1, R.t / R.dur), e = 1 - (1 - u) * (1 - u);
      const q = [R.a[0] + (R.b[0] - R.a[0]) * e, R.a[1] + (R.b[1] - R.a[1]) * e, R.a[2] + (R.b[2] - R.a[2]) * e];
      P.emit({ position: q, count: 3, velocity: [0, -2, 0], speed: 0.8 * R.k, life: 0.5, size: 0.3 * R.k, sizeEnd: 0.05, color: [1, 0.75, 0.4], colorEnd: [1, 0.3, 0.1], intensity: 5, alphaEnd: 0, shape: 'spark', fadeIn: 0 });
      if (u >= 1) { rockets.splice(i, 1); bloom(R.b, R.k, R.c); }
    }
  } });

  function fireworks(dir) {
    const p = cam.position.slice(), d = dir || cam.forward;
    const f = norm([d[0], 0, d[2]]), r = [-f[2], 0, f[0]];
    const h = hit(p, norm([f[0], Math.max(d[1], 0.15), f[2]]), 400), dist = clamp(h === null ? 200 : h * 0.75, 35, 260), k = dist / 140;
    const base = mad(p, f, dist), y0 = Math.max(floor(base[0], base[2]) + dist * 0.28, p[1] + d[1] * dist + dist * 0.24);
    const c = (Math.random() * FIRE.length) | 0;
    for (let i = 0; i < 6; i++) {
      const b = mad(base, r, i ? (Math.random() - 0.5) * dist * 0.8 : 0); b[1] = y0 + (i ? (Math.random() - 0.4) * dist * 0.12 : 0);
      const a = [b[0], Math.max(floor(b[0], b[2]), b[1] - dist * 0.4), b[2]];
      queue.push({ t: i * 0.42 + (i ? Math.random() * 0.2 : 0), fn: () => rockets.push({ a, b, k, t: 0, dur: 0.8 + Math.random() * 0.3, c: FIRE[(c + i) % FIRE.length] }) });
    }
    return { spell: 'fireworks', active: true, position: base };
  }

  const S = {
    magic, selected: 'patronus', last: null,
    has: (id) => id === 'fireworks' || !!magic.canCast(id),
    select(id) {
      S.selected = id;
      magic.select(id === 'fireworks' ? 'lumina' : id);
    },
    cast(id = S.selected, dir) {
      if (engine.clock.frozen) engine.clock.freeze(false);
      S.select(id);
      S.showWand();
      const h = id === 'fireworks' ? fireworks(dir) : magic.cast(id, { ...adapt(id, dir ? { dir } : {}), source: 'player', lite: true });
      S.last = { id, h, t: performance.now() };
      S.onCast?.(id, h);
      return h;
    },
    wandMode: 'auto', wandT: 0,
    showWand() { S.wandT = 6; applyWand(); },
    setWand(mode) { S.wandMode = mode; S.wandT = mode === 'auto' ? 3 : 0; applyWand(); },
    clear() { queue.length = 0; rockets.length = 0; magic.dismiss?.(); if (magic.lumosActive) magic.cast('nox', { source: 'player', lite: true }); },
    active(id) {
      if (id === 'lumos') return !!magic.lumosActive;
      if (id === 'patronus') return !!magic.patronus?.active;
      return false;
    },
  };
  const wandCtl = engine.controls.get('water-magic.wand');
  let shown = null;
  const applyWand = () => {
    const on = S.wandMode === 'on' || (S.wandMode === 'auto' && (S.wandT > 0 || magic.lumosActive || S.selected === 'runes'));
    if (on === shown) return;
    shown = on;
    if (wandCtl?.set) wandCtl.set(on); else magic.showWand(on);
  };
  magic.setEnabled(true);
  S.select('patronus');
  applyWand();
  engine.systems.push({ owner: 'lite', realTime: true, fn: (dt) => { if (S.wandT > 0) S.wandT -= dt; applyWand(); } });

  // A left click casts at the cursor. Rune strokes and right clicks stay with magic's own handler.
  let down = null;
  engine.input.on('mousedown', (e) => {
    if (e.button !== 0) return false;
    if (S.selected === 'runes') { down = null; return false; }
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    return true;
  }, 20, 'lite');
  engine.input.on('mouseup', (e) => {
    if (!down || e.button !== 0) return false;
    const click = Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 600; down = null;
    if (click && !engine.clock.frozen) { const m = engine.input.mouse; S.cast(S.selected, cam.ray(m.x, m.y).dir); }
    return true;
  }, 20, 'lite');
  return S;
}
