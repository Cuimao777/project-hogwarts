// Shields, inexpensive NPC casting, fx:burst kinds and the flying letter.
import { ST, SP, SW, VO, DI } from './fx.js';
import { Trail, arcPath, helix } from './kit.js';
import { buildLetter } from './propmodels.js';
import { R, rand, v3, m4, Q, clamp, saturate, lerp, smoothstep, damp, easeOut, easeIn, easeInOut, easeOutBack, env, basis, bezier, flat, randDir, randInSphere, catmullRom, mixc, TAU, PAL, toVec, toLinear } from './util.js';

const UP = [0, 1, 0];
const NPC_COLS = [[1.0, 0.72, 0.36], [0.72, 0.84, 1.0], [1.0, 0.55, 0.3], [0.62, 0.88, 0.76], [1.0, 0.86, 0.62], [0.95, 0.62, 0.5]];

/** Resolve something that can be followed into () => [x,y,z]|null. */
export function follower(ctx, o) {
  const f = o.follow ?? o.attach ?? o.anchor;
  const fromObj = (a) => () => { if (!a || a.removed || a.dead || a.hidden) return null; if (typeof a.x === 'number') return [a.x, a.y, a.z]; return toVec(a.position ?? a.pos); };
  if (typeof f === 'function') return () => { try { return toVec(f()); } catch { return null; } };
  if (f && typeof f === 'object' && !Array.isArray(f) && !ArrayBuffer.isView(f)) return fromObj(f);
  if (Array.isArray(f) || ArrayBuffer.isView(f)) return () => toVec(f); // live mutable array
  const id = typeof f === 'string' || typeof f === 'number' ? f : o.npc ?? o.npcId ?? o.caster ?? o.owner ?? o.instigator ?? (o.source === 'npc' ? o.id : undefined);
  if (id && typeof id === 'object') return fromObj(id);
  if (id !== undefined && id !== null && id !== 'player') {
    const npcs = ctx.services.get('npcs');
    if (npcs?.get) {
      let live = null; try { live = npcs.sim?.byId?.get?.(id); } catch {}
      if (live && typeof live.x === 'number') return fromObj(live);
      let ok = false; try { ok = !!npcs.get(id); } catch {}
      // poll sparingly: the crowd service reads per-frame polling as a request to follow
      if (ok) { let last = null, at = -1e9; return () => { const now = ctx.clock.time; if (now - at > 0.8 || now < at) { at = now; try { const n = npcs.get(id); last = n ? toVec(n.position ?? n.pos ?? n) : null; } catch { last = null; } } return last; }; }
    }
  }
  return null;
}

// ====================================================================== shields
export function makeShields(M) {
  const { fx, ctx, world: W } = M;
  const list = new Map(); let auto = 0;
  const api = {
    list,
    cast(c) {
      const o = c.opts, key = o.key ?? (c.key !== 'npc' ? c.key : null) ?? 'shield' + auto++;
      const ex = list.get(key);
      if (o.on === false || o.off || o.stop || o.cancel) { if (ex) ex.stop(); return ex?.handle || { spell: 'shield', active: false }; }
      if (ex && !ex.dying) { if (c.isPlayer && !o.on) { ex.stop(); c.gesture('tap', 0.1, 0.5); return ex.handle; } if (o.duration) ex.dur = ex.t + o.duration; return ex.handle; }
      const bubble = o.kind === 'bubble' || o.kind === 'ward' || o.mode === 'ward' || o.shape === 'sphere' || o.variant === 'protego';
      let follow = c.isPlayer && !o.origin ? () => { const p = ctx.camera.position; return [p[0], p[1], p[2]]; } : follower(ctx, o) || c.followObj || null;
      const src = follow ? follow() : null;
      const base = src || toVec(o.position) || (o.origin ? c.origin : c.target) || c.origin;
      // Work out the canopy height. Callers may pass feet, chest or wand-tip positions.
      let off;
      const g = W.ground(base, 0.3), above = base[1] - g;
      if (o.height !== undefined) off = o.height;
      else if (c.isPlayer && follow) off = bubble ? -0.6 : 0.55;
      else if (o.offset !== undefined) off = Array.isArray(o.offset) ? o.offset[1] : o.offset;
      else if (bubble) off = above < 0.5 ? 1.0 : 0;
      else off = above < 0.6 ? 2.05 : above < 1.75 ? 2.05 - above : 0.12;
      const s = { key, t: 0, open: 0, dying: false, base: base.slice(), off, follow, r: o.radius ?? (bubble ? 1.3 : c.isPlayer ? 1.25 : rand(0.8, 1.0)), col: o.color ? toLinear(o.color) : [0.74, 0.85, 1.0].map((v, i) => v * [1, 0.98 + R() * 0.04, 1][i]),
        seed: R() * 10, dur: o.duration ?? o.life ?? (c.isPlayer ? 60 : follow ? Infinity : 20), bubble, vel: [0, 0, 0], hit: 0, hitDir: [0, 0, 1], player: c.isPlayer, cheap: !c.isPlayer };
      if (!o.color && !c.isPlayer && R() < 0.25) s.col = [1.0, 0.86, 0.66];
      s.pos = [base[0], base[1] + off, base[2]];
      s.stop = () => { if (!s.dying) { s.dying = true; if (list.get(key) === s) list.set(key + '#' + auto++, s), list.delete(key); } };
      s.handle = { spell: 'shield', id: key, get position() { return s.pos; }, get active() { return !s.dying; }, stop: s.stop, cancel: s.stop, release: s.stop, remove: s.stop, end: s.stop,
        setPosition: (p) => { const v = toVec(p); if (v) { s.base = v; s.follow = null; } }, move: (p) => s.handle.setPosition(p), hit: (d) => { s.hit = 1; s.hitDir = toVec(d) || randDir(); } };
      if (c.npc && (ctx.clock.frozen || fx.time - (M.jumpT ?? -9) < 1.5 || o.instant)) s.open = 1;
      if (list.size > 200) { const k0 = list.keys().next().value; list.get(k0).stop(); list.delete(k0); }
      list.set(key, s);
      if (c.isPlayer) { c.gesture('raise', 0.2, 0.7); M.audio('magic_chime', s.pos, 0.4); }
      if (v3.dist(s.pos, ctx.camera.position) < 40) fx.swarm({ mode: SW.RING, pos: s.pos, axis: UP, count: c.isPlayer ? 80 : 24, kind: SP.MOTE, color: [1, 1, 1], color2: s.col, intensity: 2, size: 0.016, p: [s.r, 0.05, 1], life: 0.7, cheap: true });
      if (c.isPlayer || !c.npc) c.effect(s.pos);
      M.fx.dirty = true;
      return s.handle;
    },
    stop(key) { const s = list.get(key); if (s) s.stop(); return !!s; },
    clear() { list.clear(); },
    update(dt) {
      for (const [k, s] of list) {
        s.t += dt;
        if (s.follow) { const p = s.follow(); if (!p) s.stop(); else { if (dt > 0) { const v = v3.scale(v3.sub(p, s.base), 1 / dt); if (v3.len(v) < 30) s.vel = v3.lerp(s.vel, v, 1 - Math.exp(-5 * dt)); } s.base = p; } }
        if (s.t > s.dur) s.stop();
        s.open = s.dying ? s.open - dt * 2.5 : Math.min(1, s.open + dt * 2.2);
        s.hit = Math.max(0, s.hit - dt * 1.5);
        s.pos = [s.base[0], s.base[1] + s.off + Math.sin(s.t * 1.5 + s.seed) * 0.015, s.base[2]];
        if (s.dying && s.open <= 0) { list.delete(k); if (s.drip) s.drip.kill(); continue; }
        const rain = Math.max(ctx.world.weather.rain, ctx.world.weather.snowfall * 0.5);
        const near = v3.dist(s.pos, ctx.camera.position) < 30;
        if (!s.bubble && rain > 0.1 && near && !s.drip && !s.dying && api.drips() < 24) s.drip = fx.swarm({ mode: SW.DRIP, pos: s.pos, count: 36, kind: SP.DROP, color: [0.7, 0.75, 0.8], intensity: 0.35, size: 0.004, p: [s.r * 0.93, 2.2], life: 0.65, duration: Infinity, stretch: 0.03, follow: () => s.pos, cheap: true });
        else if (s.drip && (rain <= 0.1 || !near || s.dying)) { s.drip.stop(0.4); s.drip = null; }
      }
    },
    drips() { let n = 0; for (const s of list.values()) if (s.drip) n++; return n; },
    draw(fx) {
      const cam = ctx.camera.position, rain = saturate(Math.max(ctx.world.weather.rain, ctx.world.weather.snowfall) * 1.5);
      let lights = 0;
      for (const s of list.values()) {
        const d = v3.dist(s.pos, cam); if (d > 160) continue;
        const o = saturate(s.open), k = s.dying ? o : easeOut(o), fade = 1 - smoothstep(110, 160, d);
        if (s.bubble) fx.shell(1, s.pos, s.r * (0.6 + 0.4 * easeOutBack(o)), s.col, 0.9 * k * fade, { open: o, seed: s.seed, x: [...s.hitDir, s.hit] });
        else {
          const tilt = [clamp(-s.vel[0] * 0.06, -0.25, 0.25), 0, clamp(-s.vel[2] * 0.06, -0.25, 0.25), 0];
          fx.shell(0, s.pos, s.r, s.col, (s.player ? 0.55 : 0.75) * k * fade * (1 + (1 - o)), { open: s.dying ? 1 : Math.max(0.02, easeOut(o)), seed: s.seed, rain: d < 50 ? rain : 0, ys: 0.75, arc: 1.2, ribs: 8, x: tilt });
          const apex = [s.pos[0] + tilt[0] * s.r * 0.48, s.pos[1] + s.r * 0.75 * (1 - Math.cos(1.2)), s.pos[2] + tilt[2] * s.r * 0.48];
          if (d < 40) fx.mote(apex, 0.05, s.col, 3 * k);
        }
        if ((s.player || (d < 25 && lights < 6))) { lights++; fx.light([s.pos[0], s.pos[1] - 0.1, s.pos[2]], s.col, (s.player ? 2.5 : 1.5) * k, 5, 0.5); }
      }
    },
  };
  return api;
}

// ====================================================================== cheap NPC casts
export function makeNpcCaster(M) {
  const { fx, effects: E, kit: K, world: W, ctx } = M;
  let active = 0, budgetT = 0, budget = 0;
  const COL = { incendio: [1.0, 0.48, 0.15], accio: PAL.gold, levioso: [1, 0.74, 0.42], reparo: [1, 0.7, 0.34], alohomora: [1, 0.76, 0.4], ventus: [0.85, 0.92, 0.95], lumina: [1, 0.75, 0.4], runes: PAL.gold, patronus: PAL.silver, tempestas: PAL.storm };
  return function npcCast(spell, c) {
    const cam = ctx.camera.position, d = v3.dist(c.origin, cam);
    const handle = { spell, active: false, position: c.origin, cheap: true };
    if (fx.time - budgetT > 1) { budgetT = fx.time; budget = 0; }
    if (d > (M.npcRange ?? 90) || active > 60 || budget > 30) { handle.culled = true; return handle; }
    budget++; active++; handle.active = true;
    const col = c.opts.color ? toLinear(c.opts.color) : COL[spell] || NPC_COLS[Math.floor(R() * NPC_COLS.length)], col2 = mixc(col, [1, 1, 1], 0.6);
    const lod = d > 45 ? 0.4 : 1, lit = d < 35 && active < 16;
    const o = c.origin;
    let tgt = c.target, nrm = null;
    const done = (t) => E.add({ dur: t, end: () => { active--; handle.active = false; } });
    // flourish at the wand tip
    fx.swarm({ mode: SW.GATHER, pos: o, count: 14 * lod, kind: SP.MOTE, color: col, color2: col2, intensity: 2.5, size: 0.014, p: [0.3, 3], life: 0.25, stagger: 0.1, cheap: true });
    const practice = spell === 'practice' || spell === 'sparks' || spell === 'spark';
    const kind = spell === 'lumina' || (practice && R() < (tgt ? 0.35 : 0.5)) ? 'motes' : 'bolt';
    if (kind === 'motes') {
      const p = tgt ? tgt.slice() : v3.mad(o, c.dir, 1.2), dur = c.opts.duration ?? 4;
      p[1] = Math.max(p[1], o[1] - 0.5);
      const s = fx.swarm({ mode: SW.SWARM, pos: p, count: (dur < 2.5 ? 70 : 120) * lod, kind: SP.MIX, color: col, color2: col2, mix: true, intensity: 3, size: 0.024, p: [c.opts.radius ?? 0.7, 4, 0.15, 0.08], life: Math.min(2.5, dur), duration: dur, fadeIn: Math.min(0.4, dur * 0.25), fadeOut: Math.min(1.2, dur * 0.5), delay: 0.25, cheap: true });
      if (lit) fx.spawnLight({ position: p, color: col, intensity: 3, radius: 6, life: dur, attack: 0.5 });
      handle.position = p; handle.stop = () => s.stop(0.5); done(Math.min(dur, 3)); c.effect(p);
      return handle;
    }
    if (spell === 'runes') {
      const p = tgt || v3.mad(o, flat(c.dir), 1.0), n = v3.norm(v3.sub(o, p)); const [T, B] = basis(n); const r = 0.3, ph = R() * 6;
      E.add({ dur: 3.5, draw(fx, e) { const k = env(e.t, 3.5, 0.3, 1), rev = saturate(e.t / 1.2);
        fx.ring(p, n, r, 0.01, col, 2 * k, { seg: 32, from: ph, to: ph + TAU * rev });
        if (fx.strand(ST.FIL, ph)) for (let i = 0; i <= Math.floor(5 * rev); i++) { const a = ph + e.t * 0.5 + (i * 2 / 5) * TAU; fx.ptv(v3.mad(v3.mad(p, T, Math.cos(a) * r), B, Math.sin(a) * r), 0.008, col2, 1.6 * k); } } });
      if (lit) fx.spawnLight({ position: p, color: col, intensity: 2.5, radius: 5, life: 3.5, attack: 0.5 });
      handle.position = p; done(3); c.effect(p); return handle;
    }
    if (!tgt) {
      const max = c.opts.range ?? rand(4, 9), h = W.cast(o, c.dir, max);
      if (h) { tgt = h.point; nrm = h.normal; } else tgt = v3.mad(o, c.dir, max);
    }
    else if (c.target && !c.item) { const dd = v3.sub(tgt, o), l = v3.len(dd); if (l > 0.1) { const n = v3.scale(dd, 1 / l), h = W.cast(o, n, l + 0.05); if (h) { tgt = h.point; nrm = h.normal; } } }
    handle.position = tgt;
    const L = v3.dist(o, tgt), dur = clamp(L / 14, 0.25, 1.0), path = arcPath(o, tgt, L * 0.08 + 0.1, rand(-0.1, 0.1) * L), sz = clamp(L / 5, 0.45, 1);
    const tr = new Trail(0.28, 0.08 * sz, 24), fire = spell === 'incendio';
    let arrived = false;
    E.add({ dur: 0.25 + dur + 0.35, end: () => { active--; handle.active = false; },
      update(dt, e) {
        const t = e.t - 0.25; if (t < 0) return;
        if (!arrived) { const u = saturate(t / dur); e.p = path(u); tr.push(e.p, dt);
          if (u >= 1) { arrived = true; e.p = null;
            fx.swarm({ mode: SW.BURST, pos: tgt, axis: nrm || [0, 0, 0], count: 36 * lod, kind: SP.STREAK, color: col2, color2: col, intensity: 3, size: 0.008 * sz, p: [0.03, nrm ? 0.4 : 0, 1, 0.3], speed: 3 * sz, drag: 3, gravity: fire ? -0.5 : 1.5, life: 0.6, stretch: 0.04, cheap: true });
            fx.swarm({ mode: SW.BURST, pos: tgt, count: 16 * lod, kind: SP.MIX, color: col, color2: col2, intensity: 2, size: 0.02, p: [0.1, 0, 1, 0.5], speed: 0.8, drag: 2, life: 1.3, cheap: true });
            if (lit) fx.spawnLight({ position: nrm ? v3.mad(tgt, nrm, 0.3) : tgt, color: col, intensity: 8 * sz, radius: 7, life: 0.5, attack: 0.02 });
            E.add({ dur: 0.4, draw(fx, q) { const k = 1 - q.t / 0.4; fx.glow(tgt, 0.45 * sz, col, 0.9 * k * k); fx.glint(tgt, 0.4 * sz, col2, 2.5 * k); if (lod === 1) fx.ring(tgt, nrm || c.dir, (0.1 + (1 - k) * 0.5) * sz, 0.012 * sz, col, 2 * k * k, { seg: 24 }); } });
            c.onHit?.(tgt); c.effect(tgt);
          } } else tr.push(null, dt);
      },
      draw(fx, e) {
        if (e.t < 0.3) fx.mote(o, 0.06, col2, 4 * Math.sin((Math.PI * e.t) / 0.3));
        tr.draw(fx, fire ? ST.FIRE : ST.FIL, (fire ? 0.07 : 0.03) * sz, col2, 3, { c1: col });
        if (e.p) { fx.mote(e.p, 0.09 * sz, col2, 5); fx.glow(e.p, 0.3 * sz, col, 0.4); if (lit) fx.light(e.p, col, 4, 6, 0.2); }
      } });
    if (d < 20 && !c.opts.silent && R() < 0.3) M.audio('magic_cast', o, 0.2);
    return handle;
  };
}

// ====================================================================== fx:burst
export function makeBursts(M) {
  const { fx, effects: E, kit: K, world: W, ctx } = M;
  let recent = 0, rt = 0;
  const B = {
    sparkle(p, c, s, n) {
      c ||= PAL.gold;
      fx.swarm({ mode: SW.BURST, pos: p, count: 90 * n, kind: SP.MIX, color: mixc(c, [1, 1, 1], 0.4), color2: c, mix: true, intensity: 3, size: 0.03 * s, p: [0.25 * s, 0, 1, 0.6], speed: 2.0 * s, drag: 2.5, gravity: 0.4, life: 1.6, stagger: 0.25 });
      fx.spawnLight({ position: p, color: c, intensity: 6 * s, radius: 6 * s, life: 0.8 });
      E.add({ dur: 0.6, draw(fx, e) { const k = 1 - e.t / 0.6; fx.glint(p, 0.5 * s, c, 3 * k * k); fx.glow(p, 0.5 * s, c, 0.4 * k * k); } });
    },
    dust(p, c, s, n) {
      c ||= [0.42, 0.37, 0.3];
      fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 16 * n, kind: SP.SMOKE, color: c, intensity: 0.28, size: 0.35 * s, p: [0.3 * s, 0.3, 1, 0.3], speed: 1.3 * s, drag: 2.2, gravity: -0.1, life: 2.4, stagger: 0.15 });
      fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 60 * n, kind: SP.FLAKE, color: c.map((v) => v * 1.2), intensity: 0.8, size: 0.012 * s, p: [0.3 * s, 0.4, 1, 0.8], speed: 2 * s, drag: 2, gravity: 0.8, life: 1.8, floor: W.ground(p) });
    },
    splash(p, c, s, n) {
      c ||= [0.75, 0.82, 0.88];
      const y = Math.abs(p[1] - W.waterY(p[0], p[2])) < 1.5 ? W.waterY(p[0], p[2]) : p[1], q = [p[0], y, p[2]];
      fx.swarm({ mode: SW.BURST, pos: q, axis: UP, count: 110 * n, kind: SP.DROP, color: c, intensity: 0.7, size: 0.012 * s, p: [0.25 * s, 0.55, 1, 0], speed: 4.5 * Math.sqrt(s), drag: 0.3, gravity: 9.8, life: 1.1, stretch: 0.035, floor: y - 0.05 });
      fx.swarm({ mode: SW.BURST, pos: q, axis: UP, count: 10 * n, kind: SP.SMOKE, color: c, intensity: 0.22, size: 0.3 * s, p: [0.3 * s, 0.5, 1, 0.2], speed: 1.5 * s, drag: 2.5, gravity: 0.5, life: 1.3 });
      try { ctx.services.get('water')?.disturb?.({ position: q, radius: 1.5 * s, strength: 0.6 * s }); } catch {}
      E.add({ dur: 2.2, draw(fx, e) { for (let i = 0; i < 3; i++) { const u = (e.t - i * 0.25) / 1.7; if (u > 0 && u < 1) fx.ring([q[0], y + 0.03, q[2]], UP, (0.2 + easeOut(u) * 1.8) * s, 0.04 * s, c, 0.5 * (1 - u), { style: ST.WIND, seg: 40, seed: i, wobble: 0.03 }); } } });
    },
    embers(p, c, s, n) {
      fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 90 * n, kind: SP.MOTE, color: c || [1, 0.62, 0.22], color2: c ? c.map((v) => v * 0.4) : PAL.deepEmber, intensity: 4, size: 0.022 * s, p: [0.2 * s, 0.5, 1, 1.6], speed: 2.2 * s, drag: 1.4, gravity: -0.8, life: 2.2, stagger: 0.4 });
      fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 30 * n, kind: SP.STREAK, color: c || [1, 0.7, 0.3], color2: PAL.ember, intensity: 4, size: 0.006 * s, p: [0.1 * s, 0.5, 1, 0.5], speed: 4 * s, drag: 1.5, gravity: 2, life: 0.8, stretch: 0.04 });
      fx.spawnLight({ position: [p[0], p[1] + 0.3, p[2]], color: c || [1, 0.5, 0.18], intensity: 10 * s, radius: 8 * s, life: 1.4, flicker: 0.4 });
    },
    poof(p, c, s, n) {
      const col = c || [0.7, 0.68, 0.66];
      fx.swarm({ mode: SW.BURST, pos: p, count: 22 * n, kind: SP.SMOKE, color: col, intensity: 0.4, size: 0.32 * s, p: [0.2 * s, 0, 0.6, 0.4], speed: 1.8 * s, drag: 3.5, gravity: -0.3, life: 1.5 });
      fx.swarm({ mode: SW.BURST, pos: p, count: 40 * n, kind: SP.MIX, color: [1, 0.95, 0.85], color2: c || PAL.paleGold, intensity: 2.5, size: 0.02 * s, p: [0.2 * s, 0, 1, 0.5], speed: 2.5 * s, drag: 3, life: 1.0 });
      E.add({ dur: 0.5, draw(fx, e) { const u = e.t / 0.5; fx.glow(p, 0.8 * s, c || PAL.paleGold, 0.8 * (1 - u) ** 2); fx.ring(p, UP, (0.2 + easeOut(u)) * s, 0.02, c || PAL.paleGold, 1.5 * (1 - u), { seg: 32 }); } });
    },
    shield(p, c, s) {
      c ||= [0.7, 0.82, 1.0]; const hd = v3.norm(v3.sub(ctx.camera.position, p)), seed = R() * 9;
      fx.spawnLight({ position: p, color: c, intensity: 8 * s, radius: 7, life: 0.8 });
      E.add({ dur: 1.1, draw(fx, e) { const u = e.t / 1.1; fx.shell(1, p, 1.1 * s * (0.7 + 0.3 * easeOutBack(u * 3)), c, 0.9 * (1 - smoothstep(0.4, 1, u)), { open: saturate(u * 4), seed, x: [...hd, 1 - u] }); } });
    },
    smoke(p, c, s, n) { fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 18 * n, kind: SP.SMOKE, color: c || [0.3, 0.3, 0.3], intensity: 0.35, size: 0.4 * s, p: [0.3 * s, 0.6, 1, 0.5], speed: 1.2 * s, drag: 1, gravity: -0.6, life: 3.5, stagger: 0.8 }); },
    fire(p, c, s, n) { B.embers(p, c, s, n); const seed = R() * 9; E.add({ dur: 1.2, draw(fx, e) { const u = e.t / 1.2; fx.volume(VO.FIRE, [p[0], p[1] + 0.4 * s + u * 0.5, p[2]], 0.7 * s * (0.6 + u * 0.6), c || [1, 1, 1], 2.2 * (1 - u), [0.9, 1.2, 0.9], [5, 1.2 / s, 1.4, seed], [0, 0, 0, u * 0.7]); } }); },
    snow(p, c, s, n) { fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 120 * n, kind: SP.FLAKE, color: c || [0.9, 0.92, 0.96], intensity: 0.9, size: 0.018 * s, p: [0.2 * s, 0.4, 1, 0.6], speed: 2.5 * s, drag: 2, gravity: 2.5, life: 1.6, floor: W.ground(p) }); fx.swarm({ mode: SW.BURST, pos: p, count: 8 * n, kind: SP.SMOKE, color: [0.85, 0.88, 0.92], intensity: 0.3, size: 0.3 * s, p: [0.2 * s, 0, 1, 0.2], speed: 1 * s, drag: 3, life: 1.4 }); },
    leaves(p, c, s, n) { fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: 50 * n, kind: SP.LEAF, color: c || [0.45, 0.16, 0.03], color2: c || [0.55, 0.35, 0.05], mix: true, intensity: 1, size: 0.05 * s, p: [0.4 * s, 0.4, 1, 1.5], speed: 3 * s, drag: 2, gravity: 1.5, life: 3, floor: W.ground(p) }); },
    confetti(p, c, s, n) { for (const col of c ? [c] : [[0.5, 0.05, 0.04], [0.7, 0.5, 0.1], [0.05, 0.25, 0.1], [0.08, 0.14, 0.4]]) fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: (c ? 120 : 40) * n, kind: SP.PAPER, color: col, intensity: 1, size: 0.025 * s, p: [0.2 * s, 0.5, 1, 1.5], speed: 6 * s, drag: 2.2, gravity: 2, life: 3.5, floor: W.ground(p) }); },
    steam(p, c, s, n) { B.smoke(p, c || [0.8, 0.8, 0.82], s, n); },
    magic(p, c, s) { K.impact(p, null, c || PAL.gold, { power: s }); },
    shockwave(p, c, s) { c ||= PAL.silver; E.add({ dur: 1, draw(fx, e) { const u = e.t; fx.volume(VO.RING, p, 6 * s, c, 1.5 * (1 - u), UP, [easeOut(u), 0.5, 1.5, 1]); fx.distort(DI.SHOCK, p, 4 * s, 1 - u, easeOut(u)); } }); },
    fireworks(p, c, s, n) { c ||= R.pick(NPC_COLS); fx.swarm({ mode: SW.BURST, pos: p, count: 300 * n, kind: SP.STREAK, color: [1, 1, 1], color2: c, intensity: 5, size: 0.03 * s, p: [0.1, 0, 0.25, 0.2], speed: 14 * s, drag: 1.6, gravity: 2.5, life: 2.2, stretch: 0.08 }); fx.swarm({ mode: SW.BURST, pos: p, count: 150 * n, kind: SP.GLINT, color: c, intensity: 3, size: 0.15 * s, p: [0.1, 0, 0.6, 0.5], speed: 10 * s, drag: 1.6, gravity: 2, life: 2.8, delay: 0.1 }); fx.spawnLight({ position: p, color: c, intensity: 400 * s, radius: 80 * s, life: 1.5 }); },
  };
  const alias = { sparks: 'sparkle', spark: 'sparkle', glitter: 'sparkle', twinkle: 'sparkle', puff: 'poof', teleport: 'poof', apparate: 'poof', vanish: 'poof', ember: 'embers', flame: 'fire', explosion: 'fire', water: 'splash', impact: 'magic', burst: 'magic', flash: 'sparkle', ward: 'shield', bubble: 'shield', dirt: 'dust', debris: 'dust', leaf: 'leaves', petals: 'leaves', firework: 'fireworks' };
  const fn = (kind, p, o = {}) => {
    p = toVec(p); if (!p) return false;
    if (v3.dist(p, ctx.camera.position) > 400 && kind !== 'fireworks') return false;
    if (fx.time - rt > 0.5) { rt = fx.time; recent = 0; } if (++recent > 24) return false;
    const k = String(kind || 'sparkle').toLowerCase(), f = B[k] || B[alias[k]] || B.sparkle;
    let c = null; if (o.color != null) { try { c = typeof o.color === 'string' && !/^#?[0-9a-f]{6}$/i.test(o.color) ? PAL[o.color] || null : toLinear(o.color); } catch {} }
    const s = clamp(+(o.scale ?? o.size ?? o.radius ?? 1) || 1, 0.1, 20), n = clamp(+(o.intensity ?? o.strength ?? 1) || 1, 0.1, 5) * (o.count ? clamp(o.count / 60, 0.2, 5) : 1);
    f(p, c, s, n * (recent > 8 ? 0.5 : 1)); fx.dirty = true;
    return true;
  };
  fn.kinds = Object.keys(B);
  return fn;
}

// ====================================================================== flying letter
export function makeLetter(M) {
  const { fx, ctx, effects: E } = M;
  const batch = ctx.scene.addInstances(buildLetter(ctx), { name: 'magic_letter', capacity: 4, count: 4, dynamic: true, castShadow: false, noCull: false, boundsPadding: 0.3 });
  for (let i = 0; i < 4; i++) batch.setVisible(i, false);
  const state = { position: [0, 0, 0], active: false, forward: [0, 0, 1], velocity: [0, 0, 0], progress: 0 };
  const slots = [null, null, null, null];
  const m = m4.create();

  function fly(o = {}) {
    let pts = (o.path || o.points || []).map(toVec).filter(Boolean);
    if (pts.length < 2) {
      const cam = ctx.camera, f = flat(cam.forward), r = cam.right, p = toVec(o.from) || cam.position;
      if (toVec(o.to)) { const a = toVec(o.from) || v3.mad(p, f, 2), b = toVec(o.to); pts = [a, v3.add(v3.lerp(a, b, 0.5), [0, Math.min(4, v3.dist(a, b) * 0.15), 0]), b]; }
      else pts = [v3.add(v3.mad(v3.mad(p, r, -6), f, 3), [0, 0.5, 0]), v3.add(v3.mad(p, f, 4), [0, 0.2, 0]), v3.add(v3.mad(v3.mad(p, r, 5), f, 12), [0, 2, 0]), v3.add(v3.mad(v3.mad(p, r, -3), f, 24), [0, 4, 0]), v3.add(v3.mad(p, f, 40), [0, 7, 0])];
    }
    // arc-length table over a Catmull-Rom spline
    const N = clamp(pts.length * 24, 64, 1200), tab = [], acc = [0];
    for (let i = 0; i <= N; i++) { tab.push(catmullRom(pts, i / N)); if (i) acc.push(acc[i - 1] + v3.dist(tab[i], tab[i - 1])); }
    const L = acc[N] || 1, dur = Math.max(0.5, +o.duration || clamp(L / (o.speed || 7), 2, 60));
    const at = (s) => { const d = clamp(s, 0, 1) * L; let lo = 0, hi = N; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (acc[mid] < d) lo = mid; else hi = mid; } return v3.lerp(tab[lo], tab[hi], (d - acc[lo]) / Math.max(1e-6, acc[hi] - acc[lo])); };
    let si = slots.indexOf(null); if (si < 0) { slots[0].kill(); si = 0; }
    const scale = o.scale ?? 1.6, col = o.color ? toLinear(o.color) : [1.0, 0.66, 0.28], col2 = [1.0, 0.82, 0.52];
    const trails = [new Trail(1.6, 0.08, 160), new Trail(1.1, 0.06, 120), new Trail(1.1, 0.06, 120), new Trail(2.2, 0.15, 120)];
    const me = { position: at(0), active: true, forward: v3.norm(v3.sub(at(0.01), at(0))), velocity: [0, 0, 0], progress: 0 };
    let bank = 0, q = Q.look(me.forward), emitA = 0;
    const hold = o.hold ?? 0;
    batch.setVisible(si, true);
    const sync = () => { if (state._src === me || !state.active) { state._src = me; state.position = me.position; state.forward = me.forward; state.velocity = me.velocity; state.progress = me.progress; state.active = me.active; } };
    state._src = me; sync();
    M.audio('page', me.position, 0.5);
    const e = E.add({ dur: dur + hold + 2.4, tag: 'letter',
      update(dt, e) {
        const raw = saturate(e.t / dur), u = o.ease === false ? raw : lerp(raw, easeInOut(raw), 0.35);
        if (me.active) {
          const p = at(u), look = Math.max(0.004, 0.6 / L);
          let f = v3.sub(at(Math.min(1, u + look)), at(Math.max(0, u - look))); f = v3.len(f) < 1e-6 ? me.forward : v3.norm(f);
          const f2 = v3.norm(v3.sub(at(Math.min(1, u + look * 4)), p));
          const turn = v3.len(f2) > 0.5 ? f[2] * f2[0] - f[0] * f2[2] : 0;
          bank = damp(bank, clamp(-turn * 2.5, -0.9, 0.9), 4, dt);
          let side = v3.cross(UP, f); side = v3.len(side) < 1e-3 ? [1, 0, 0] : v3.norm(side); const up = v3.cross(f, side);
          const fl = Math.sin(Math.PI * raw) ** 0.5, t = e.t;
          const pos = v3.add(p, v3.add(v3.scale(up, Math.sin(t * 2.3) * 0.08 * fl + Math.sin(t * 11) * 0.012 * fl), v3.scale(side, Math.sin(t * 1.4) * 0.12 * fl)));
          if (dt > 0) me.velocity = v3.scale(v3.sub(pos, me.position), 1 / dt);
          me.position = pos; me.forward = f; me.progress = raw;
          const tq = Q.mul(Q.fromBasis(side, up, f), Q.euler(-0.25 + Math.sin(t * 2.3) * 0.12, 0, bank + Math.sin(t * 1.7) * 0.1));
          q = e.t <= dt ? tq : Q.slerp(q, tq, 1 - Math.exp(-10 * dt));
          const vis = smoothstep(0, 0.25, e.t) * (o.vanish === false ? 1 : 1 - smoothstep(dur + hold - 0.3, dur + hold, e.t));
          batch.setMatrix(si, m4.fromQuat(pos, q, scale * Math.max(0.01, vis), m));
          batch.setParams(si, 0.05, raw < 1 ? 1 : 0.2, 0.15, M.world.room(pos) ? 10 : 0);
          const live = raw < 1;
          const w = 0.11 * scale;
          const tailP = v3.add(pos, Q.rot(q, [0, 0, -0.07 * scale])); trails[0].push(live ? tailP : null, dt); trails[3].push(live ? tailP : null, dt);
          trails[1].push(live ? v3.add(pos, Q.rot(q, [w, 0.03, 0])) : null, dt); trails[2].push(live ? v3.add(pos, Q.rot(q, [-w, 0.03, 0])) : null, dt);
          if (live) { emitA += dt * 70 * fx.density; while (emitA > 1) { emitA--; const g = R() < 0.1; fx.emit({ p: v3.add(pos, randInSphere(0.08 * scale)), v: v3.add(v3.scale(me.velocity, 0.1), v3.scale(randDir(), 0.25)), life: rand(0.8, 2.4), size: (g ? 0.05 : rand(0.01, 0.024)), size1: 0.003, c: col2, c1: col, a: 2.6, kind: g ? SP.GLINT : SP.MOTE, drag: 1.5, grav: 0.25, turb: 0.6, twinkle: 0.6 }); } }
          if (e.t >= dur + hold) { me.active = false; batch.setVisible(si, false); if (o.vanish !== false) M.burst('sparkle', pos, { color: col, scale: 0.8 }); ctx.events.emit('magic:letter:arrived', { position: pos.slice(), id: o.id }); try { o.onArrive?.(pos.slice()); } catch (err) { ctx.error(err); } }
          sync();
        } else trails.forEach((t) => t.push(null, dt));
      },
      draw(fx, e) {
        trails[0].draw(fx, ST.FIL, 0.025 * scale * 0.7, col2, 2.4, { c1: col, seed: 1, fadePow: 1.5 });
        trails[0].draw(fx, ST.SOFT, 0.16, col, 0.35, { seed: 2 });
        trails[3].draw(fx, ST.WISP, 0.12, col, 0.4, { grow: 2.5, seed: 3 });
        for (let i = 1; i < 3; i++) trails[i].draw(fx, ST.FIL, 0.01, col2, 1.8, { c1: col, seed: i, off: (u, tt) => { const a = tt * 9 + i * 3.14, r = 0.02 + u * 0.25; return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(a * 0.7) * r]; } });
        if (me.active) { const k = smoothstep(0, 0.3, e.t); fx.halo(me.position, 1.6, col, 0.35 * k, 0.2); fx.light(v3.add(me.position, [0, -0.5, 0]), col, (o.intensity ?? 6) * k, 10, 1.2); }
      },
      end() { if (me.active) { me.active = false; sync(); } batch.setVisible(si, false); slots[si] = null; } });
    slots[si] = e; me.stop = () => e.kill();
    state.stop = me.stop;
    return me;
  }
  return { state, fly };
}
