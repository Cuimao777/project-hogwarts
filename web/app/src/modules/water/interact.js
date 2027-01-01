// Disturbances, wakes and large submerged movers (the squid).
import { clamp, smoothstep, damp, lerp, rng } from '../../engine/math.js';
import { toVec, NWAKES } from './util.js';

export function createInteraction(ctx, W) {
  const { waves, sim } = W;
  const wakes = new Set();
  let nextId = 1;
  const I = { wakes };
  const R = rng('splashes');
  const later = []; // delayed secondary impacts

  const resolve = (f) => {
    if (!f) return null;
    if (typeof f === 'function') return toVec(f());
    if (typeof f.getPosition === 'function') return toVec(f.getPosition(0));
    return toVec(f);
  };

  I.splashFx = (p, radius, strength) => {
    const cam = ctx.camera.position;
    if (Math.hypot(p[0] - cam[0], p[2] - cam[2]) > 250) return;
    const s = clamp(strength, 0.1, 4), r = clamp(radius, 0.1, 8);
    const y = W.level + waves.height(p[0], p[2]);
    const pos = [p[0], y + 0.05, p[2]];
    const n = Math.floor(clamp(30 + 60 * s * Math.sqrt(r), 20, 500));
    const up = 2.2 + 2.2 * Math.sqrt(s) * (0.7 + 0.3 * Math.sqrt(r));
    ctx.particles.emit({ position: pos, count: n, radius: r * 0.4, velocity: [0, up, 0], speed: up * 0.45, radial: up * 0.35, life: 0.5 + up * 0.16, size: 0.018 + 0.012 * Math.min(r, 3), sizeEnd: 0.012,
      color: [0.8, 0.85, 0.88], alpha: 0.75, alphaEnd: 0.3, additive: false, shape: 'streak', stretch: 0.025, gravity: 9.8, drag: 0.4, fadeIn: 0.02 });
    ctx.particles.emit({ position: pos, count: Math.floor(6 + n / 12), radius: r * 0.5, velocity: [0, up * 0.4, 0], speed: 0.8, radial: 1.0, life: 1.1, size: 0.15 + r * 0.2, sizeEnd: 0.5 + r * 0.5,
      color: [0.75, 0.8, 0.82], alpha: 0.12, alphaEnd: 0, additive: false, shape: 'smoke', gravity: 1.5, drag: 2 });
  };

  I.disturb = (o = {}, splash = false) => {
    const p = toVec(o.position ?? o.pos ?? o);
    if (!p || !isFinite(p[0]) || !isFinite(p[2])) return null;
    const radius = clamp(+(o.radius ?? o.size ?? 1) || 1, 0.05, 60);
    let strength = +(o.strength ?? o.intensity ?? 1); if (!isFinite(strength)) strength = 1;
    strength = clamp(strength, 0, 5);
    if (strength <= 0) return null;
    const [x, y, z] = p;
    const below = W.level - y;
    // deep disturbances arrive weakened and broadened
    const att = below > radius + 2 ? Math.exp(-(below - radius - 2) / 8) : 1;
    const s = strength * att;
    if (s < 0.02) return null;
    const foam = clamp((splash ? 0.8 : 0.35) * s * (radius > 0.3 ? 1 : 0.5), 0, 1) * (o.foam ?? 1);
    // continuous callers (every frame) get a gentler per-call impulse
    const now = ctx.clock.time;
    const L = I._last, gap = L ? now - L.t : 1e9, moved = L ? Math.hypot(L.x - x, L.z - z) : 1e9;
    const rep = !splash && gap >= 0 && gap < 0.1 && moved < Math.max(1, radius);
    // a fast mover streaming disturbances (skimming flight) draws a trail
    const stream = !splash && !rep && gap >= 0 && gap < 0.4 && moved < 25;
    I._last = { t: now, x, z };
    const rag = rep || stream ? 0 : 0.05 + R() * 0.95;
    // wide impulses carry far more energy into the grid, so ease them off
    const amp = 0.03 * s * (0.6 + Math.min(radius, 4) * 0.5) * (rep ? 0.15 : stream ? 0.35 : 1) * (rag ? 1 / (1 + Math.max(0, radius - 0.4) * 2.2) : 1);
    const inA = sim.impulse(x, z, clamp(radius, 0.25, 6), amp, foam * (stream ? 0.4 : 1), x, z, rag);
    if (radius > 1.5 || splash) sim.trail(stream ? L.x : x, stream ? L.z : z, x, z, Math.max(radius, 0.8), clamp((rag ? 0.3 : 0.5) * s, 0, rag ? 0.5 : 1), foam * (stream ? 0.3 : 0.8), rag);
    // an impact throws water unevenly: satellite hits and falling spray break up the rings
    if (rag && inA && (splash || s > 0.8) && radius >= 0.3 && later.length < 40) {
      const rr = clamp(radius, 0.4, 5), bias = R() * 6.283;
      for (let i = 0; i < 3; i++) {
        const a = bias + R.range(-1.6, 1.6), d = rr * R.range(0.5, 1.0);
        sim.impulse(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.max(0.3, rr * R.range(0.35, 0.6)), amp * R.range(0.3, 0.6), foam * 0.8, undefined, undefined, 0.05 + R() * 0.95);
      }
      if (splash) for (let i = 0; i < 7; i++) {
        const a = R() * 6.283, d = rr * R.range(0.8, 2.2);
        later.push({ t: now + R.range(0.25, 1.1), x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, r: Math.max(0.25, rr * R.range(0.15, 0.3)), a: amp * R.range(0.12, 0.3), f: foam * 0.35 });
      }
    }
    if (radius >= 0.5 || !inA || s > 1.5) {
      const recent = !splash && waves.rings.some((r) => (waves.time - r.t0 < 1.5 && Math.hypot(r.x - x, r.z - z) < Math.max(2, radius)) || (stream && waves.time - r.t0 < 0.8));
      if (!recent && (radius >= 0.4 || splash)) { const r = waves.addRing(x, z, radius, s * (inA && radius < 3 ? 0.8 : 1) * (stream ? 0.6 : 1)); r.strength = s;
        if (splash && radius >= 0.6 && waves.rings.length < 9) {
          const a = R() * 6.283, d = radius * 0.6;
          const r2 = waves.addRing(x + Math.cos(a) * d, z + Math.sin(a) * d, radius * 0.6, s * 0.45); r2.strength = s * 0.5; r2.t0 += 0.18;
        } }
    }
    if (radius >= 5 && !splash && o.swell !== false) I.pulse(x, z, radius, s);
    if (splash) {
      if (o.fx !== false) I.splashFx(p, radius, strength);
      if (o.sound !== false && ctx.clock.time - (I._snd || -1) > 0.15) { I._snd = ctx.clock.time; ctx.events.emit('audio:play', { name: 'splash', position: [x, W.level, z], volume: clamp(0.3 + 0.4 * strength * Math.sqrt(radius), 0.1, 1) }); }
    }
    return true;
  };

  // transient bulge
  I.pulse = (x, z, radius, s) => {
    let sw = waves.swells.find((w) => w.pulse && Math.hypot(w.x - x, w.z - z) < radius);
    if (!sw) {
      if (waves.swells.length >= 4) { const k = waves.swells.findIndex((w) => w.pulse); if (k < 0) return; waves.swells.splice(k, 1); }
      const a = Math.random() * 6.283;
      sw = { x, z, dx: Math.cos(a), dz: Math.sin(a), len: radius * 1.1, wid: radius * 0.8, amp: 0, phase: 0, pulse: true, age: 0, peak: 0 };
      waves.swells.push(sw);
    }
    sw.peak = Math.max(sw.peak * 0.8, clamp(0.04 * radius * s, 0.05, 0.6)); sw.age = Math.min(sw.age, 1.5);
  };

  /** Persistent swell following a large body. */
  I.addSwell = (o = {}) => {
    const sw = { x: 0, z: 0, dx: 1, dz: 0, len: o.length || 14, wid: o.width || 7, amp: 0, target: o.strength ?? 0.35, phase: 0, follow: o.follow, life: o.duration ?? Infinity, age: 0, y: -8, shadow: o.shadow };
    const p = toVec(o.position) || resolve(o.follow);
    if (p) { sw.x = p[0]; sw.y = p[1]; sw.z = p[2]; }
    if (o.dir) { const d = toVec(o.dir), l = Math.hypot(d[0], d[2]) || 1; sw.dx = d[0] / l; sw.dz = d[2] / l; }
    if (waves.swells.length >= 4) waves.swells.shift();
    waves.swells.push(sw);
    sw.remove = () => { sw.dying = true; };
    return sw;
  };

  I.addWake = (o = {}) => {
    const w = { id: o.id ?? 'wake' + nextId++, follow: o.follow ?? o.target ?? o.object, size: clamp(+(o.size ?? o.radius ?? 1) || 1, 0.1, 40), strength: o.strength ?? 1, foam: o.foam ?? 1,
      pos: null, vel: [0, 0], speed: 0, dir: [0, 1], trail: 0, life: o.duration ?? o.life ?? Infinity, age: 0, internal: !!o.internal, enabled: true };
    w.pos = resolve(w.follow) || toVec(o.position ?? o.pos);
    if (!w.pos && !w.follow) { w.pos = [0, 0, 0]; w.enabled = false; }
    if (o.velocity) { const v = toVec(o.velocity); w.fixedVel = v; }
    if (w.id && !w.internal) for (const e of wakes) if (e.id === w.id) wakes.delete(e);
    w.remove = w.stop = w.dispose = () => { wakes.delete(w); };
    w.set = w.update = (p) => { const q = toVec(p); if (q) { w.next = q; w.enabled = true; if (!w.pos) w.pos = q; } };
    w.setPosition = w.set;
    wakes.add(w);
    if (w.size >= 8 && o.swell !== false) {
      const q = /squid/.test(String(w.id)) ? squidPos() : null;
      const L = q?.len ? q.len * 0.36 : w.size * 1.2;
      if (q && !squid?.local) I.squidHide();
      w.swell = I.addSwell({ follow: () => w.pos, dir: q?.fwd, length: L, width: L * 0.45, strength: 0.55 * w.strength, shadow: o.shadow });
      w.swell.squid = !!q; w.swell.owned = true; w.bow = L * 0.8;
    }
    const rm = w.remove; w.remove = w.stop = w.dispose = () => { rm(); w.swell?.remove(); };
    return w;
  };

  // ---- squid tracking ----
  let squid = null;
  const squidPos = () => {
    const S = ctx.services.get('squid'); if (!S) return null;
    let st = S.state; if (typeof st === 'function') { try { st = st.call(S); } catch { st = null; } }
    const cand = [S.position, st && typeof st === 'object' ? (st.position ?? st.pos) : null, S.pos, typeof S.getPose === 'function' ? S.getPose : null, typeof S.get === 'function' ? S.get : null];
    for (const c of cand) {
      let v = c; if (typeof v === 'function') { try { v = v.call(S); } catch { v = null; } }
      const p = toVec(v); if (p && isFinite(p[0]) && isFinite(p[1])) {
        const hidden = st && typeof st === 'object' ? (st.visible === false || st.active === false || st.hidden === true || /hidden|idle|gone|away|none|dormant/i.test(String(st.mode ?? st.state ?? st.phase ?? ''))) : /hidden|idle|gone|away|none|dormant/i.test(String(st ?? ''));
        const ob = st && typeof st === 'object' ? st : {};
        return { p, hidden, ext: !!ob.handlesWater, len: +ob.length || 0, fwd: toVec(ob.forward), mode: String(ob.mode ?? '') };
      }
    }
    return null;
  };
  I.squidAppear = (e = {}) => {
    // a live squid drives its own wake; we follow that
    const live = squidPos();
    if (live && live.len && !e.local) { pollT = 0; return; }
    const p = toVec(e.position) || squidPos()?.p || ctx.plan.anchor('squid_reveal')?.pos;
    if (!p) return;
    I.squidHide();
    const cam = ctx.camera.position;
    // drift across the viewer's line of sight
    let dx = -(p[2] - cam[2]), dz = p[0] - cam[0]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const mode = e.mode || 'shadow';
    const y = mode === 'shadow' ? Math.max(p[1], -12) : -3;
    squid = I.addSwell({ position: [p[0], y, p[2]], dir: [dx, 0, dz], length: 16, width: 7.5, strength: mode === 'shadow' ? 0.4 : 0.6, duration: e.duration || 40 });
    squid.auto = [dx * 2.2, dz * 2.2]; squid.squid = true; squid.local = !!e.local;
    waves.addRing(p[0], p[2], 10, 0.8);
  };
  I.squidHide = () => { if (squid) { squid.remove(); squid = null; } };

  let pollT = 0, ext = null;
  I.squidLive = () => !!ext && ext.p[1] > W.level - 40;
  I.update = (dt) => {
    if (dt <= 0) return;
    const cam = ctx.camera.position;
    for (let i = later.length - 1; i >= 0; i--) {
      const q = later[i]; if (ctx.clock.time < q.t) continue;
      sim.impulse(q.x, q.z, q.r, q.a, q.f, q.x, q.z, 0.05 + R() * 0.95); later.splice(i, 1);
    }
    // wakes
    for (const w of wakes) {
      w.age += dt;
      if (w.age > w.life) { w.remove(); continue; }
      let p = w.next || null; w.next = null;
      if (!p && w.follow) { try { p = resolve(w.follow); } catch { p = null; } if (!p) { if (++w.miss > 120) w.remove(); continue; } w.miss = 0; }
      if (!p && w.fixedVel && w.pos) p = [w.pos[0] + w.fixedVel[0] * dt, w.pos[1], w.pos[2] + w.fixedVel[2] * dt];
      if (!p) { w.speed = damp(w.speed, 0, 3, dt); if (!w.internal && !w.follow && w.age > (w.idle ?? 20)) w.remove(); continue; }
      if (!w.pos) w.pos = p;
      w.miss = w.miss || 0;
      const mx = p[0] - w.pos[0], mz = p[2] - w.pos[2], md = Math.hypot(mx, mz);
      if (md > 30 + 50 * dt) { w.pos = p; w.speed = 0; w.trail = 0; continue; }
      const k = 1 - Math.exp(-dt * 6);
      w.vel[0] += (mx / dt - w.vel[0]) * k; w.vel[1] += (mz / dt - w.vel[1]) * k;
      w.speed = Math.hypot(w.vel[0], w.vel[1]);
      const depthAtt = 1 - smoothstep(w.size + 1, w.size * 3 + 6, Math.abs(p[1] - W.level));
      w.k = w.enabled ? smoothstep(0.15, 2.5, w.speed) * w.strength * depthAtt * (w.swell ? 1 - smoothstep(2, 9, W.level - p[1]) * 0.7 : 1) : 0;
      if (w.speed > 0.2) { w.dir = [w.vel[0] / w.speed, w.vel[1] / w.speed]; w.trail = Math.min(w.trail + md, 20 + w.speed * 10); }
      else w.trail = Math.max(0, w.trail - dt * 4);
      if (w.k > 0.02 && md > 1e-4) {
        const r = w.size * 0.5;
        const foam = (clamp((w.speed - 1.5) * 0.09, 0, 0.5) + 0.05) * w.k * w.foam;
        sim.trail(w.pos[0], w.pos[2], p[0], p[2], Math.max(0.8, r * 1.1), clamp(w.k, 0, 1), foam);
        // bow pressure pushes water aside
        const bx = p[0] + w.dir[0] * w.size * 0.9, bz = p[2] + w.dir[1] * w.size * 0.9;
        sim.impulse(bx - mx, bz - mz, Math.max(0.45, r), 0.018 * w.k * Math.min(md, 0.5) * (0.4 + 1.2 * Math.max(0, Math.sin(ctx.clock.time * 5.3 + w.pos[0] * 0.7) * Math.sin(ctx.clock.time * 2.1))) * (0.5 + r * 0.5), foam * 0.5, bx, bz);
      }
      w.pos = p;
    }

    // squid
    pollT -= dt;
    if (pollT <= 0) {
      pollT = 0.25;
      const q = squidPos();
      ext = q;
      if (squid?.local) { /* staged locally */ }
      else if (q && !q.hidden && q.p[1] > W.level - 22 && q.p[1] < W.level + 6) {
        const claimed = [...wakes].some((w) => w.swell);
        if (claimed && squid?.track) I.squidHide();
        if (!squid && !claimed) { const L = q.len ? q.len * 0.3 : 16; squid = I.addSwell({ position: q.p, dir: q.fwd, length: L, width: L * 0.5, strength: q.mode === 'tentacle' ? 0.18 : 0.3 }); squid.squid = true; }
        if (squid) { squid.track = true; squid.life = Infinity; squid.age = Math.min(squid.age, 5); }
      } else if (squid?.track) I.squidHide();
    }
    for (const s of waves.swells) {
      s.age += dt; s.phase += dt * 1.1;
      if (s.pulse) {
        const e = smoothstep(0, 1.5, s.age) * (1 - smoothstep(2, 9, s.age));
        s.amp = s.peak * e; if (s.age > 9) s.dead = true; continue;
      }
      let p = null;
      if (s.track) { const q = squidPos(); p = q?.p; }
      else if (s.follow) p = resolve(s.follow);
      else if (s.auto) p = [s.x + s.auto[0] * dt, s.y, s.z + s.auto[1] * dt];
      if (p) {
        const mx = p[0] - s.x, mz = p[2] - s.z, md = Math.hypot(mx, mz);
        if (md > 1e-3 && md < 20) { const k = 1 - Math.exp(-dt * 1.5); let nx = s.dx + (mx / md - s.dx) * k, nz = s.dz + (mz / md - s.dz) * k; const l = Math.hypot(nx, nz) || 1; s.dx = nx / l; s.dz = nz / l; }
        if (s.amp > 0.05 && md > 1e-3 && md < 20 && !s.owned) sim.trail(s.x, s.z, p[0], p[2], s.wid, 0.5, 0.05);
        s.x = p[0]; s.y = p[1]; s.z = p[2];
      }
      if (s.age > s.life) s.dying = true;
      const dep = 1 - smoothstep(6, 26, W.level - s.y);
      // don't swamp a camera skimming the surface
      const ch = cam[1] - W.level, cd = Math.hypot(cam[0] - s.x, cam[2] - s.z);
      const guard = ch > 0 && ch < 1.5 ? lerp(0.25, 1, smoothstep(s.len * 0.8, s.len * 2.5, cd)) : 1;
      const tgt = s.dying ? 0 : s.target * dep * guard;
      s.amp = damp(s.amp, tgt, s.dying ? 0.6 : 0.5, dt);
      if (s.dying && s.amp < 0.004) { s.dead = true; if (s === squid) squid = null; }
    }
    if (waves.swells.some((s) => s.dead)) waves.swells = waves.swells.filter((s) => !s.dead);
  };

  I.write = (U) => {
    const cam = ctx.camera.position;
    const list = [];
    for (const w of wakes) if (w.pos && w.k > 0.03 && w.trail > 1) { const d = Math.hypot(w.pos[0] - cam[0], w.pos[2] - cam[2]); if (d < 900) list.push([d, w]); }
    list.sort((a, b) => a[0] - b[0]);
    const n = Math.min(NWAKES, list.length);
    for (let i = 0; i < n; i++) {
      const w = list[i][1], bow = w.bow ?? w.size;
      U.setAt('wakes', i * 2, w.pos[0] + w.dir[0] * bow, w.pos[2] + w.dir[1] * bow, w.dir[0], w.dir[1]);
      U.setAt('wakes', i * 2 + 1, w.speed, w.size, Math.min(w.k, 1.5), w.trail + bow);
    }
    return n;
  };
  return I;
}
