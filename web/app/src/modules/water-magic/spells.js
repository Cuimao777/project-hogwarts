// Spell implementations. Each receives a cast context and schedules anticipation -> travel -> impact -> afterglow.
import { ST, SP, SW, VO, DI } from './fx.js';
import { Trail, helix, arcPath, makeBolt, drawBolt, boltPath } from './kit.js';
import { itemPos } from './objects.js';
import { makeSpells2 } from './spells2.js';
import { R, rand, v3, Q, clamp, saturate, lerp, smoothstep, damp, easeOut, easeIn, easeInOut, easeOutBack, easeOutExpo, env, pulse, basis, bezier, flat, randDir, randInSphere, coneDir, mixc, wob, Spring3, TAU, PAL, toVec, toLinear } from './util.js';

const UP = [0, 1, 0];

export function makeSpells(M) {
  const { fx, effects: E, kit: K, world: W, ctx, objects: O } = M;
  const S = {};
  const later = (t, fn, tag) => E.add({ dur: t + 0.001, at: [[t, fn]], tag });
  /** Standard opening: gesture + gather, then release. */
  const windup = (c, gesture, dur, color, fn, o = {}) => {
    if (c.opts.instant) dur = 0.01;
    c.gesture(gesture, dur, o.power ?? 1);
    if (dur > 0.05) K.gather(c.tip, color, dur, { r: o.r ?? 0.3, n: o.n ?? 36, power: o.power ?? 1 });
    if (o.sound !== false) M.audio(o.sound || 'magic_cast', c.tip(), o.vol ?? 0.6);
    return later(dur, () => { if (c.cancelled) return; const p = c.tip(); if (o.muzzle !== false) K.muzzle(p, c.aimDir(), color, o.power ?? 1); fn(p); }, 'windup');
  };

  /** Practice targets (dummies, marks) authored by others: anything with a 'hit' action. */
  const isMark = (it) => O.can(it, 'hit') && !it.state?.broken;
  const mark = (c, max = 40) => (c.npc ? null : c.item ? (isMark(c.item) ? c.item : null) : c.target ? O.near(c.target, 1.5, isMark)[0]?.item || null : O.pick(c.eye, c.aimDir(), max, isMark, { assist: 0.03 }));
  /** Nothing to work on: strike a practice target if one is under the wand, otherwise fizzle. */
  const miss = (c, p, col) => {
    const t = mark(c), q = t && itemPos(t);
    if (!q) { K.fizzle(p, c.aimDir(), col); c.effect(p, { count: 0 }); return; }
    K.comet(arcPath(p, q, 0.3, 0.2), { c: col, c2: PAL.paleGold, w: 0.016, speed: 30, strands: 2, onArrive: () => { K.impact(q, null, col, { power: 0.6, light: 8, sparks: 24 }); c.effect(q, { count: 0, target: t.id }); } });
  };

  // ================================================================ LUMOS / NOX
  const LUMOS = [0.86, 0.92, 1.0], LUMOS_L = [1.0, 0.93, 0.84];
  S.lumos = (c) => {
    const key = c.key;
    const ex = M.lights.get(key);
    if (ex && !ex.dying) { if (c.isPlayer && !c.opts.on) return S.nox(c); return ex; }
    const st = { key, level: 0, dying: false, pos: c.tip(), follow: c.follow || c.tip, orbit: [0, 1, 2].map((i) => ({ ax: v3.norm(randDir()), ph: i * 2.1, r: 0.035 + i * 0.014 })) };
    const dur = c.opts.duration ?? (c.isPlayer ? Infinity : 20);
    const handle = { spell: 'lumos', get position() { return st.pos; }, get active() { return !st.dying; }, stop: () => nox(key), cancel: () => nox(key) };
    st.handle = handle; M.lights.set(key, st);
    const go = () => {
      if (st.dying) return;
      M.audio('lumos', c.tip(), c.isPlayer ? 0.6 : 0.3);
      const p = c.tip();
      fx.swarm({ mode: SW.BURST, pos: p, count: c.cheap ? 12 : 50, kind: SP.MIX, color: PAL.white, color2: LUMOS, intensity: 2.5, size: 0.012, p: [0.01, 0, 1, 0.5], speed: 1.3, drag: 3.5, life: 1.1 });
      fx.spawnLight({ position: p, color: LUMOS_L, intensity: 10, radius: 14, size: 0.8, life: 0.6, attack: 0.04, follow: () => st.pos });
      st.motes = c.cheap ? null : fx.swarm({ mode: SW.ORBIT, pos: p, axis: UP, count: 26, kind: SP.MOTE, color: LUMOS, color2: PAL.white, mix: true, intensity: 1.6, size: 0.006, p: [0.07, 1.6, 0.9, 3], life: 2.5, duration: Infinity, fadeIn: 1, follow: () => st.pos });
      c.effect(p);
      st.e = E.add({ dur, tag: 'lumos',
        update(dt, e) {
          const q = toVec(st.follow()); if (q) st.pos = q; else if (!c.isPlayer) st.dying = true;
          st.level = st.dying ? st.level - dt * 5 : Math.min(1, st.level + dt * 3.5);
          if (c.isPlayer) M.wand.idleGlow = 0.25 * saturate(st.level);
          if (st.dying && st.level <= 0) e.kill();
        },
        draw(fx, e) {
          const L = easeOut(saturate(st.level)), p = st.pos, t = e.t, br = 1 + 0.03 * Math.sin(t * 2.1) + 0.015 * Math.sin(t * 7.3);
          const k = (c.opts.intensity ?? 1) * (M.lumosPower ?? 1);
          fx.mote(p, 0.05, PAL.white, (c.cheap ? 9 : 6) * L);
          fx.glow(p, c.cheap ? 0.16 : 0.12, LUMOS, (c.cheap ? 0.55 : 0.4) * L * br);
          fx.halo(p, c.cheap ? 1.2 : 1.0, LUMOS, (c.cheap ? 0.5 : 0.16) * L * br, 0.05);
          if (!c.cheap) {
            fx.glint(p, 0.11, LUMOS, 0.9 * L * br, 0.5 + Math.sin(t * 0.3) * 0.1);
            for (const o of st.orbit) { const a0 = t * (1.5 + o.r * 20) + o.ph; fx.ring(p, o.ax, o.r * 0.7 * (0.6 + 0.4 * L) + (1 - L) * 0.1, 0.0016, LUMOS, 0.9 * L, { seg: 20, from: a0, to: a0 + 2.6, taper: true }); }
            if (t < 0.7) { const u = t / 0.7; fx.ring(p, c.dir, 0.02 + easeOut(u) * 0.5, 0.006, LUMOS, 2 * (1 - u) ** 2, { seg: 40 }); }
          }
          // The light sits a touch ahead of the tip so it clears the wand and nearby walls.
          let lp = p;
          if (c.isPlayer) lp = W.clampTo(ctx.camera.position, v3.mad(p, ctx.camera.forward, 0.12), 0.12);
          if (c.isPlayer && ctx.clock.frozen) lp = st.lp || lp; st.lp = lp;
          fx.light(lp, LUMOS_L, (c.cheap ? 6 : 16) * L * br * k, c.cheap ? 10 : 20, c.cheap ? 0.4 : 1.0);
        },
        end() { st.dying = true; st.motes?.kill(); if (M.lights.get(key) === st) M.lights.delete(key); if (c.isPlayer) M.wand.idleGlow = 0; },
      });
      if (isFinite(dur)) { st.e.dur = dur + 1; st.e.at = [[dur, () => nox(key)]]; }
    };
    if (c.cheap || c.opts.instant) go(); else windup(c, 'tap', 0.22, LUMOS, go, { r: 0.22, sound: false, muzzle: false, power: 0.6 });
    return handle;
  };
  function nox(key) {
    const st = M.lights.get(key); if (!st || st.dying) return false;
    st.dying = true; M.lights.delete(key); st.motes?.stop(0.3);
    if (!st.e) { if (key === 'player') M.wand.idleGlow = 0; return true; }
    const p = st.pos.slice(), f = () => st.pos;
    fx.swarm({ mode: SW.GATHER, pos: p, count: 30, kind: SP.STREAK, color: LUMOS, color2: PAL.white, intensity: 2, size: 0.004, p: [0.3, 4], life: 0.25, stagger: 0.08, stretch: 0.05, follow: f });
    later(0.25, () => {
      const q = st.pos.slice();
      for (let i = 0; i < 7; i++) fx.emit({ p: q, v: [rand(-0.03, 0.03), rand(0.15, 0.3), rand(-0.03, 0.03)], life: rand(1.2, 2), size: 0.012, size1: 0.07, c: [0.6, 0.62, 0.66], a: 0.16, kind: SP.SMOKE, drag: 0.6, turb: 0.25, delay: i * 0.07 });
      fx.burst(q, 10, { c: LUMOS, c1: PAL.moon, a: 2, size: 0.01, size1: 0.002, speed: 0.25, grav: 0.4, life: 1.4, drag: 1.5, turb: 0.5 });
    });
    // a curling thread of extinguished light
    const seed = R() * 9, base = st.pos.slice();
    E.add({ dur: 1.6, draw(fx, e) { const u = e.t / 1.6; fx.curve(24, ST.WISP, seed, LUMOS, (s, o) => { const h = s * 0.5 * easeOut(u * 1.5) ; o.p[0] = base[0] + Math.sin(s * 7 + seed + e.t * 2) * 0.04 * s; o.p[1] = base[1] + h + u * 0.15; o.p[2] = base[2] + Math.cos(s * 5 + seed + e.t * 1.7) * 0.04 * s; o.w = 0.01 + s * 0.04; o.a = 0.8 * Math.sin(Math.PI * s) * (1 - u); }); } });
    M.audio('whoosh', p, 0.2);
    return true;
  }
  S.nox = (c) => {
    c.gesture('tap', 0.08, 0.6);
    const st = M.lights.get(c.key), p = st ? st.pos.slice() : c.tip();
    let ok = nox(c.key);
    // Nox aimed squarely at a lit candle snuffs it; `opts.all` snuffs the surroundings.
    if (c.isPlayer || c.opts.target) {
      const lit = (it) => O.can(it, 'extinguish') && it.state?.lit !== false;
      if (c.opts.all || c.opts.radius) { if (W.room(c.eye)?.id === 'great_hall') { try { ctx.services.get('halls')?.setMood?.({ candles: 0, fade: 2 }); } catch {} } for (const q of O.near(c.origin, c.opts.radius || 15, lit)) later(q.d * 0.06, () => O.act(q.item, 'extinguish', { spell: 'nox', source: c.source })); ok = true; }
      else if (!ok || c.item) { const it = c.item && lit(c.item) ? c.item : O.pick(c.eye, c.aimDir(), 14, lit, { assist: 0.03 }); if (it) { snuff(c, it); ok = true; } }
    }
    if (!ok && c.isPlayer) fx.burst(c.tip(), 8, { c: LUMOS, a: 1.2, size: 0.01, size1: 0, speed: 0.4, life: 0.5, drag: 3 });
    c.effect(p);
    return { spell: 'nox', position: p, active: false, ok };
  };
  function snuff(c, it) {
    const p = itemPos(it);
    K.comet(arcPath(c.tip(), p, 0.2, 0.1), { c: PAL.moon, w: 0.008, power: 0.5, strands: 1, light: 2, speed: 20, onArrive: () => { O.act(it, 'extinguish', { spell: 'nox', source: c.source }); fx.burst(p, 6, { kind: SP.SMOKE, c: [0.5, 0.5, 0.5], a: 0.2, size: 0.04, size1: 0.2, v: [0, 0.4, 0], speed: 0.1, life: 1.8 }); } });
  }

  // ================================================================ INCENDIO
  const FIRE = [1.0, 0.42, 0.1], FIRE2 = [1.0, 0.62, 0.25];
  const igniteFx = (p, big = 1, cheap = false) => {
    fx.swarm({ mode: SW.BURST, pos: p, axis: UP, count: (cheap ? 8 : 26) * big, kind: SP.STREAK, color: FIRE2, color2: PAL.ember, intensity: 4, size: 0.006, p: [0.02, 0.35, 1, 0.8], speed: 1.8 * big, drag: 2.5, gravity: -0.6, life: 0.8, stretch: 0.04 });
    if (cheap) return;
    fx.spawnLight({ position: [p[0], p[1] + 0.35, p[2]], color: FIRE, intensity: 2.2 * big, radius: 6, size: 0.6, life: 0.7, attack: 0.05, flicker: 0.3 });
    const seed = R() * 10;
    E.add({ dur: 1.3, draw(fx, e) {
      const t = e.t, k = pulse(t, 0.06, 0.22);
      fx.halo(p, 0.7 * big, FIRE, 0.6 * k, 0.1);
      if (t < 0.7) fx.volume(VO.FIRE, [p[0], p[1] + 0.12 * big + t * 0.25, p[2]], (0.16 + t * 0.22) * big, [1, 1, 1], 1.0 * (1 - t / 0.7), [0.8, 1.3, 0.8], [9, 2.2, 1.6, seed], [0, 0, 0, t * 0.9]);
      const u = saturate(t / 0.6);
      if (u < 1) for (let i = 0; i < 2; i++) fx.curve(18, ST.FIL, seed + i, FIRE2, (s, o) => { const a = s * 5 + i * 3.14 + t * 6, r = (0.03 + 0.16 * easeOut(u)) * big * (1 - s * 0.5); o.p[0] = p[0] + Math.cos(a) * r; o.p[1] = p[1] + s * 0.35 * big * (0.5 + u); o.p[2] = p[2] + Math.sin(a) * r; o.w = 0.012; o.a = 3 * (1 - u) * Math.sin(Math.PI * s); });
      if (big >= 1) fx.distort(DI.HAZE, [p[0], p[1] + 0.3, p[2]], 0.3 * big, 0.8 * (1 - t / 1.3), 0, seed, 1.5);
    } });
  };
  const fireComet = (a, b, o = {}) => {
    const L = v3.dist(a, b), path = arcPath(a, b, o.lift ?? clamp(L * 0.18, 0.15, 1.5), o.side ?? rand(-0.3, 0.3) * Math.min(L, 4) * 0.4);
    let acc = 0;
    return K.comet(path, { dur: o.dur ?? clamp(L / 9, 0.35, 1.3), c: FIRE, c2: FIRE2, w: o.w ?? 0.032, style: ST.FIRE, strands: o.cheap ? 0 : 1, twist: 0.07, trail: 0.5, light: o.light ?? 4, power: o.power ?? 1, sparks: 0, cheap: o.cheap, ease: (u) => u * u * (3 - 2 * u) * 0.5 + u * 0.5,
      onMove: (p, d, u, dt) => { acc += dt * (o.cheap ? 15 : 70) * fx.density; while (acc > 1) { acc--; fx.emit({ p: v3.add(p, randInSphere(0.04)), v: v3.add(v3.scale(randDir(), 0.5), [d[0] * 0.8, d[1] * 0.8 + 0.5, d[2] * 0.8]), life: rand(0.4, 1.2), size: rand(0.008, 0.02), size1: 0.003, c: FIRE2, c1: PAL.deepEmber, a: 4, drag: 1.8, grav: -0.4, turb: 3, twinkle: 0.5 }); } },
      onArrive: o.onArrive });
  };
  S.incendio = (c) => {
    const radius = c.opts.radius ?? 22;
    const isFire = (it) => O.can(it, 'ignite');
    const unlit = (it) => isFire(it) && !it.state?.lit;
    const room = W.room(c.eye);
    const sameSpace = (q) => { if (q.item.room && room) return q.item.room === room.id || W.visible(c.eye, q.p, 0.6); if (!room && q.item.room && W.room(q.p)) return q.d < 8 && W.visible(c.eye, q.p, 0.6); return Math.abs(q.p[1] - c.eye[1]) < 14; };
    let first = c.item && isFire(c.item) ? c.item : null;
    const center = c.target && !c.item ? c.target : c.eye;
    let cands = O.near(center, radius, unlit).filter(sameSpace);
    if (c.opts.single || (c.npc && !c.opts.radius)) { first ||= O.pick(c.eye, c.dir, radius, unlit) || cands[0]?.item; cands = first ? [{ item: first, p: itemPos(first), d: 0 }] : []; }
    if (!first && cands.length) first = O.pick(c.eye, c.dir, radius, unlit, { assist: 0.25 }) || cands[0].item;
    const handle = { spell: 'incendio', count: 0, active: true, position: c.tip() };
    if (room?.id === 'great_hall' && !c.npc && !c.opts.blast && !c.item && !c.opts.single) {
      let lvl = 1; try { const md = ctx.services.get('halls')?.getMood?.(); lvl = md?.target?.candles ?? md?.candles ?? 1; } catch {}
      const relight = () => { for (const q of cands) later(0.8 + q.d * 0.1, () => O.act(q.item, 'ignite', { spell: 'incendio', source: c.source, point: q.p })); };
      if ((!cands.length || lvl < 0.6) && hallCandles(c, room, handle)) { if (!c.opts.extinguish) relight(); return handle; }
    }

    if (c.opts.extinguish) { // alt: snuff in a wave
      const lits = O.near(center, radius, (it) => O.can(it, 'extinguish') && it.state?.lit !== false).filter(sameSpace);
      windup(c, 'sweep', 0.2, PAL.moon, () => { lits.forEach((q, i) => later(q.d * 0.07, () => { O.act(q.item, 'extinguish', { spell: 'incendio', source: c.source }); if (i < 30) fx.burst(q.p, 4, { kind: SP.SMOKE, c: [0.5, 0.5, 0.5], a: 0.2, size: 0.04, size1: 0.2, v: [0, 0.5, 0], speed: 0.1, life: 1.6 }); })); c.effect(c.eye, { count: lits.length, extinguished: true }); handle.active = false; }, { power: 0.6 });
      handle.count = lits.length; return handle;
    }

    const aimMark = !c.opts.extinguish && !(c.item && isFire(c.item)) ? mark(c) : null;
    if (aimMark) {
      const q = itemPos(aimMark); handle.count = 0; handle.position = q;
      windup(c, 'thrust', 0.28, FIRE, (p) => fireBlast(c, p, handle, { point: q, normal: v3.scale(c.aimDir(), -1), distance: v3.dist(c.eye, q), hit: false, mark: aimMark.id }));
      return handle;
    }
    if (!first) {
      // Nothing left to light: rekindle lit flames in a wave, or loose a gout of fire.
      const lits = c.npc ? [] : O.near(center, radius, isFire).filter(sameSpace);
      windup(c, 'thrust', 0.28, FIRE, (p) => {
        if (lits.length && !c.opts.blast) {
          const tgt = O.pick(c.eye, c.dir, radius, isFire, { assist: 0.3 }) || lits[0].item, tp = itemPos(tgt);
          fireComet(p, tp, { onArrive: () => { wave(tp, lits.map((q) => q), false); c.effect(tp, { count: 0, rekindled: lits.length }); } });
          if (room) M.roomLight(room, 1);
        } else fireBlast(c, p, handle);
      });
      return handle;
    }
    // order as a spreading front: greedy nearest-neighbour chains from the first flame
    const fp = itemPos(first);
    cands = cands.filter((q) => q.item !== first).slice(0, c.opts.max ?? 160);
    handle.count = cands.length + 1; handle.position = fp;
    windup(c, 'sweep', c.cheap ? 0.1 : 0.3, FIRE, (p) => {
      M.audio('fire', p, 0.5);
      fireComet(p, itemPos(first) || fp, { cheap: c.cheap, onArrive: (q) => {
        light(first, q, 0); c.effect(q, { count: handle.count, target: first.id });
        if (room && !c.npc) M.roomLight(room, 1);
        wave(q, cands, true);
      } });
    });
    function light(it, q, i) {
      const ok = O.act(it, 'ignite', { spell: 'incendio', source: c.source, point: q });
      const big = it.kind === 'torch' || /fire|hearth|brazier/.test((it.tags || []).join() + it.kind) ? 1.5 : 1;
      if (i < 40 || i % 4 === 0) igniteFx(q, i < 12 ? big : 0.7, c.cheap || i >= 24);
      if (i < 12 && (it.magicProp || it.owner === ctx.id)) M.audio('ignite', q, 0.5);
      return ok;
    }
    function wave(from, list, ignite) {
      // Prim-like front so flame hops from neighbour to neighbour
      const rem = list.filter((q) => v3.dist(q.p, from) > 0.01 || ignite).map((q) => ({ ...q, best: v3.dist(q.p, from), src: from, t: 0 }));
      const order = []; let n = 0;
      const speed = 6;
      while (rem.length) {
        let bi = 0; for (let i = 1; i < rem.length; i++) if (rem[i].t + rem[i].best / speed < rem[bi].t + rem[bi].best / speed) bi = i;
        const q = rem.splice(bi, 1)[0];
        const hop = clamp(q.best / speed, 0.35, 0.9), t0 = Math.max(q.t * 0.9, n * 0.14);
        q.t0 = t0; q.hop = hop; q.arr = t0 + hop; order.push(q); n++;
        for (const r of rem) { const d = v3.dist(r.p, q.p); if (q.arr + d / speed < r.t + r.best / speed) { r.best = d; r.src = q.p; r.t = q.arr; } }
      }
      const squeeze = order.length ? Math.min(1, 7 / Math.max(0.1, order[order.length - 1].arr)) : 1;
      order.forEach((q, i) => later(q.t0 * squeeze + 0.05, () => {
        const dst = itemPos(q.item) || q.p;
        const done = () => { if (ignite) light(q.item, dst, i + 1); else { if (i < 40) igniteFx(dst, 0.8, i > 16); } };
        if (i < 36) fireComet(q.src, dst, { dur: Math.max(0.25, q.hop * squeeze), w: 0.022, power: 0.6, light: i < 4 ? 1.5 : 0, cheap: i >= 14, lift: clamp(q.best * 0.4, 0.35, 1.4), side: (i % 2 ? 1 : -1) * clamp(q.best * 0.3, 0.25, 1.2), onArrive: done });
        else later(q.hop * squeeze, done);
      }));
      later((order.length ? order[order.length - 1].arr * squeeze : 0) + 0.3, () => { handle.active = false; });
      if (!ignite) igniteFx(from, 0.8);
    }
    return handle;
  };
  /** The Great Hall's floating candles are driven as one field through halls.setMood. */
  function hallCandles(c, room, handle) {
    const H = ctx.services.get('halls'); let mood = null;
    try { mood = H?.getMood?.(); } catch {}
    if (!mood || typeof mood.candles !== 'number' || !H.setMood) return false;
    const out = !!c.opts.extinguish, from = mood.candles, fade = out ? 2.5 : 4;
    const fd = flat(c.dir), side = [-fd[2], 0, fd[0]];
    const field = H.debug?.hall?.candles?.C;
    let pts = [];
    if (Array.isArray(field)) {
      for (const k of field) { const w = k?.w; if (!w || w.length !== 3) continue; const d = Math.hypot(w[0] - c.eye[0], w[2] - c.eye[2]); if (d > 3 && d < 26 && w[1] - room.y < 12 && (w[0] - c.eye[0]) * fd[0] + (w[2] - c.eye[2]) * fd[2] > 0) pts.push({ p: [w[0], w[1] + (k.h || 0.3), w[2]], th: k.th ?? R(), d }); }
      const rising = pts.filter((q) => q.th / 1.1 > from - 0.05);
      if (!out && rising.length > 20) pts = rising.sort((a, b) => a.th - b.th);
      else pts.sort((a, b) => a.d - b.d);
      const step = Math.max(1, Math.floor(pts.length / 40)); pts = pts.filter((_, i) => i % step === 0).slice(0, 40);
    }
    if (!pts.length) for (let i = 0; i < 24; i++) { const q = W.clampTo(c.eye, v3.mad(v3.mad(c.eye, fd, 4 + i), side, rand(-6, 6)), 1); pts.push({ p: [q[0], room.y + rand(5, 9), q[2]] }); }
    handle.position = pts[0].p; handle.count = out ? 0 : 1;
    windup(c, 'sweep', 0.3, out ? PAL.moon : FIRE, (p) => {
      const begin = (q) => {
        try { H.setMood({ candles: out ? 0 : 1, fade }); } catch (e) { ctx.error(e); }
        c.effect(q, { count: out ? 0 : field?.length || 1, ...(out ? { extinguished: true } : {}), hall: true });
        pts.forEach((k, i) => later((i / pts.length) * fade, () => {
          if (out) { if (i % 2 === 0) fx.burst(k.p, 3, { kind: SP.SMOKE, c: [0.5, 0.5, 0.5], a: 0.2, size: 0.06, size1: 0.3, v: [0, 0.6, 0], speed: 0.1, life: 1.8 }); return; }
          const src = i ? pts[Math.max(0, i - 1 - (i % 3))].p : q;
          if (i < 16) fireComet(src, k.p, { dur: 0.5, w: 0.03, power: 0.8, light: i < 4 ? 3 : 0, cheap: i > 8, lift: 1, onArrive: () => igniteFx(k.p, 1.4, i > 8) });
          else igniteFx(k.p, 1.4, true);
        }));
        later(fade + 0.5, () => { handle.active = false; });
      };
      if (out) begin(pts[0].p);
      else { M.audio('fire', p, 0.6); fireComet(p, pts[0].p, { onArrive: (q) => { igniteFx(q, 1.5); begin(q); } }); }
    });
    return true;
  }
  function fireBlast(c, p, handle, forced) {
    const aim = forced || c.aimPoint(18), end = aim.point, L = v3.dist(p, end);
    handle.position = end;
    M.audio('fire', p, 0.8);
    const path = arcPath(p, end, L * 0.04, 0.1);
    // a roaring lance of braided flame
    const seed = R() * 10, dur = clamp(L / 22, 0.2, 0.8);
    let acc = 0;
    E.add({ dur: dur + 0.7, update(dt, e) {
      const h = saturate(e.t / dur); if (e.t > dur + 0.2) return; acc += dt * 160 * fx.density;
      while (acc > 1) { acc--; const u = R() * h, q = path(u); fx.emit({ p: v3.add(q, randInSphere(0.08 + u * 0.25)), v: v3.add(v3.scale(randDir(), 0.8), [0, 0.8, 0]), life: rand(0.5, 1.5), size: rand(0.01, 0.025), size1: 0.004, c: FIRE2, c1: PAL.deepEmber, a: 4, drag: 1.5, grav: -0.5, turb: 3, twinkle: 0.5 }); }
    }, draw(fx, e) {
      const h = saturate(e.t / dur), tl = saturate((e.t - dur * 0.6) / (dur + 0.3)), k = 1 - smoothstep(dur, dur + 0.7, e.t);
      if (h - tl < 0.01) return;
      helix(fx, path, { n: 4, turns: L * 0.35, r: 0.04, r1: 0.4, w: 0.16, c: FIRE, a: 1.5 * k, seg: 36, phase: -e.t * 14, u0: tl, u1: h, style: ST.FIRE, seed });
      helix(fx, path, { n: 2, turns: -L * 0.5, r: 0.02, r1: 0.2, w: 0.02, c: FIRE2, a: 3 * k, seg: 36, phase: e.t * 10, u0: tl, u1: h, seed });
      const hp = path(h);
      fx.beam(path(tl), hp, 1.2, FIRE, 0.8 * k, 0.15, 1.5);
      fx.light(path((h + tl) / 2 + (h - tl) * 0.3), FIRE, 25 * k, 12, 0.4);
      fx.distort(DI.HAZE, path((h + tl) / 2), Math.min(2.5, L * 0.3 + 0.5), 1.0 * k, 0, seed);
    } });
    later(dur, () => {
      handle.active = false;
      const n = aim.hit ? aim.normal : null;
      c.effect(end, aim.mark ? { count: 0, target: aim.mark } : { count: 0 });
      if (aim.water) { M.burst('splash', end, { scale: 1.5 }); steam(end, 1.5); return; }
      K.impact(end, n, FIRE, { c2: FIRE2, power: 1.3, scorch: true, light: 22, grav: 4, sparks: 60, ring: 0 });
      const q = n ? v3.mad(end, n, 0.4) : end;
      E.add({ dur: 1.4, draw(fx, e) { const u = e.t / 1.4; fx.volume(VO.FIRE, [q[0], q[1] + u * 0.9, q[2]], 0.5 + easeOut(u * 1.5) * 0.8, [1, 1, 1], 1.2 * (1 - u) ** 1.5, [1, 1.25, 1], [5, 0.9, 1.2, seed], [0, 0, 0, u * 0.8]); fx.distort(DI.HAZE, [q[0], q[1] + 0.8, q[2]], 1.4, 1.2 * (1 - u), 0, seed); } });
      fx.swarm({ mode: SW.EMBER, pos: q, count: 80, kind: SP.MOTE, color: FIRE2, color2: PAL.deepEmber, intensity: 4, size: 0.016, p: [0.6, 1.0, 0.8], life: 1.8, duration: 3.5, fadeOut: 2 });
      fx.burst(q, 10, { kind: SP.SMOKE, c: [0.12, 0.11, 0.1], a: 0.35, size: 0.4, size1: 1.4, speed: 0.8, v: [0, 0.9, 0], life: 3, drag: 1, delay: 0.2, stagger: 0.6, radius: 0.4 });
      fx.spawnLight({ position: q, color: FIRE, intensity: 8, radius: 8, life: 3.5, attack: 0.3, flicker: 0.35 });
      ctx.services.get('physics')?.explode?.(end, 3, 4);
      // lingering embers may light anything flammable right at the impact
      if (!aim.mark) for (const it of O.near(end, 2.5, (it) => O.can(it, 'ignite'))) O.act(it.item, 'ignite', { spell: 'incendio', source: c.source });
    });
  }
  function steam(p, s = 1) { fx.burst(p, 14 * s, { kind: SP.SMOKE, c: [0.8, 0.8, 0.8], a: 0.25, size: 0.3 * s, size1: 1.3 * s, speed: 0.8, v: [0, 1.2, 0], life: 2.5, drag: 1.2, radius: 0.4 * s, stagger: 0.4 }); }

  // ================================================================ ACCIO
  const GOLD = PAL.gold, GOLD2 = PAL.paleGold;
  M.flock = [];
  /** Orientation for one of our books in flight: covers spread like wings, spine leading along `f`. */
  const flyQ = (h, f, bank, t, i) => {
    if (h.own) {
      // Put the spine on top: local -X (spine) -> up, local Z -> forward. Open covers then spread sideways like wings.
      const z = v3.norm(f); let side = v3.cross(UP, z); side = v3.len(side) < 1e-3 ? [1, 0, 0] : v3.norm(side); let up = v3.cross(z, side);
      const c = Math.cos(bank), s = Math.sin(bank); const s2 = v3.add(v3.scale(side, c), v3.scale(up, s)), u2 = v3.sub(v3.scale(up, c), v3.scale(side, s));
      return Q.fromBasis(v3.scale(u2, -1), s2, z);
    }
    const yaw = Math.atan2(f[0], f[2]);
    // lay the book flatter, like a bird, and rock it with each wingbeat
    return Q.mul(Q.yaw(yaw), Q.mul(Q.axis([0, 0, 1], bank + Math.sin(t * 4.5 + i) * 0.18), Q.axis([1, 0, 0], (h.upright ? 1.15 : 0) + Math.sin(t * 9 + i * 2) * 0.16 - 0.15)));
  };
  S.accio = (c) => {
    const isBook = (it) => O.movable(it) && (it.kind === 'book' || it.tags?.includes('book'));
    const range = c.opts.radius ?? 25;
    let items = [];
    const direct = c.item && O.movable(c.item) ? c.item : null;
    const aimed = direct || O.pick(c.eye, c.dir, range, isBook, { assist: 0.08 });
    const single = c.opts.single || (direct && !isBook(direct)) || c.opts.mode === 'come';
    if (single && (aimed || direct)) items = [aimed || direct];
    else if (!aimed && mark(c)) items = [];
    else {
      const focus = aimed ? itemPos(aimed) : c.target || null;
      let list = O.near(focus || c.eye, focus ? 8 : range, isBook).filter((q) => v3.dist(q.p, c.eye) < range + 5);
      const fd = c.dir;
      list.forEach((q) => { const d = v3.sub(q.p, c.eye), L = v3.len(d) || 1; q.s = (focus ? q.d : L * 0.5 + (1 - v3.dot(d, fd) / L) * 12) + (O.held.has(q.item) ? 6 : 0); });
      list.sort((a, b) => a.s - b.s);
      const max = c.opts.count ?? (c.npc ? 1 : 7);
      for (const q of list) { if (items.length >= max) break; if (W.visible(c.eye, q.p, 0.8) || (focus && q.d < 3)) items.push(q.item); }
      if (items.length < Math.min(max, 6) && !c.npc) { // sparsely shelved rooms: call the rest of the room's books, even past furniture
        const room = W.room(c.eye);
        for (const q of O.near(c.eye, range, isBook)) { if (items.length >= max) break; if (items.includes(q.item)) continue; if ((room && q.item.room === room.id && Math.abs(q.p[1] - c.eye[1]) < 5) || (focus && W.visible(c.eye, q.p, 0.8))) items.push(q.item); }
      }
      if (!items.length) { const any = O.pick(c.eye, c.dir, range, (it) => O.movable(it), { assist: 0.1 }); if (any) items = [any]; }
    }
    const handle = { spell: 'accio', count: items.length, active: true, position: c.tip(), items: items.map((i) => i.id) };
    if (!items.length) {
      windup(c, 'pull', 0.2, GOLD, (p) => { miss(c, p, GOLD); handle.active = false; }, { power: 0.6 });
      return handle;
    }
    const come = single || items.length === 1 && !isBook(items[0]) || c.opts.mode === 'come';
    handle.position = itemPos(items[0]);
    // dismiss the oldest of the flock to keep the air readable
    const mine = M.flock.filter((f) => f.key === c.key);
    while (mine.length + items.length > 12 && mine.length) mine.shift().land();

    windup(c, 'pull', 0.28, GOLD, (p) => {
      c.effect(handle.position, { count: items.length });
      const flockC = come ? null : chooseFlockCenter(c);
      items.forEach((it, i) => later(i * 0.13, () => {
        const tp = itemPos(it); if (!tp) return;
        const L = v3.dist(c.tip(), tp);
        K.comet(arcPath(c.tip(), tp, clamp(L * 0.12, 0.2, 1.2), rand(-1, 1) * L * 0.12), { speed: 24, c: GOLD, c2: GOLD2, w: 0.012, power: 0.7, strands: i < 3 ? 2 : 0, cheap: i >= 3, light: i < 3 ? 2.5 : 0, trail: 0.3, sparks: 15,
          onArrive: () => summon(c, it, i, items.length, flockC, come) });
      }));
      later(items.length * 0.13 + 3, () => (handle.active = false));
    });
    handle.release = handle.stop = () => M.flock.filter((f) => f.cast === handle).forEach((f) => f.land());
    c.handle = handle;
    return handle;
  };
  function chooseFlockCenter(c) {
    const ex = M.flock.find((f) => f.key === c.key && f.center && !f.landing && v3.dist(f.center, c.eye) < 8);
    if (ex) return ex.center;
    let p = c.target && !c.item ? c.target.slice() : v3.mad(c.eye, flat(c.dir), 3.2);
    p = W.clampTo(c.eye, p, 1.0);
    const g = W.surface(p, 1), ceil = W.ceiling(p, 6);
    p[1] = Math.max(g + 1.5, Math.min(p[1] + 0.5, p[1] + ceil - 1.0));
    if (!c.target || c.item) p[1] = Math.min(Math.max(c.eye[1] + 0.35, g + 1.4), p[1] + Math.max(0, ceil - 1.2));
    // keep some elbow room
    let r = 1.5; for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, h = W.ray(p, [Math.cos(a), 0, Math.sin(a)], 2.2); if (h) r = Math.min(r, Math.max(0.5, h.distance - 0.5)); }
    p.r = r; return p;
  }
  function summon(c, it, i, n, center, come) {
    const f = { key: c.key, cast: c.handle, center, i, t: 0, seed: R() * 10, landing: false };
    const h = O.grab(it, 'accio', c.source, { lost: () => f.e?.kill() }); if (!h) return;
    f.h = h;
    // shelved books usually stand on end; lay them down for flight
    if (!h.own) { const sz = toVec(it.size || it.halfExtents || it.half); h.upright = !!it.upright || (sz ? sz[1] > Math.min(sz[0], sz[2]) * 2 : false); }
    const p0 = h.pos.slice(), isBook = it.kind === 'book';
    if (h.own) M.audio(isBook ? 'book_fly' : 'whoosh', p0, i < 4 ? 0.6 : 0.3);
    fx.swarm({ mode: SW.BURST, pos: p0, count: 24, kind: SP.MIX, color: GOLD2, color2: GOLD, intensity: 2.5, size: 0.016, p: [0.1, 0, 1, 0.5], speed: 1.2, drag: 3, life: 1 });
    fx.burst(p0, 3, { kind: SP.SMOKE, c: [0.5, 0.45, 0.38], a: 0.12, size: 0.08, size1: 0.3, speed: 0.3, life: 1.5, drag: 2 });

    // exit direction: away from the shelf, toward open air
    let out = v3.norm(v3.sub(c.eye, p0)); const nrm = toVec(it.normal || it.forward || it.state?.normal);
    if (nrm) out = v3.norm(nrm); else {
      let best = null, bs = -1; const toC = flat(out);
      for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU, d = [Math.cos(a), 0, Math.sin(a)], hit = W.ray(v3.mad(p0, d, 0.05), d, 1.5, { terrain: false }); const s = (hit ? hit.distance : 1.5) + v3.dot(d, toC) * 0.8; if (s > bs) { bs = s; best = d; } }
      out = v3.norm(v3.add(best, [0, 0.25, 0]));
    }
    const slot = M.flock.filter((q) => q.center === center).length;
    const ringA = slot * 2.39996, ringR = center ? (center.r || 1.4) * (0.55 + 0.45 * ((slot * 0.618) % 1)) : 0, ringY = ((slot % 3) - 1) * 0.38 + rand(-0.1, 0.1), ringS = (0.45 + rand(0, 0.2)) * (slot % 4 === 3 ? -0.8 : 1);
    const hoverAt = (t) => {
      if (come || !center) { const [eye, d] = c.view(); const rgt = v3.norm(v3.cross(d, UP)); const k = come ? Math.max(0, M.flock.filter((q) => q.come && q.key === c.key).indexOf(f)) : 0; return v3.add(v3.mad(v3.mad(eye, d, 1.0 + h.radius), rgt, (k % 2 ? -1 : 1) * (0.25 + 0.3 * Math.ceil(k / 2)) * (k ? 1 : 0.6)), [0, -0.15 + Math.sin(t * 1.8 + f.seed) * 0.03, 0]); }
      const a = ringA + t * ringS; return [center[0] + Math.cos(a) * ringR, center[1] + ringY + Math.sin(t * 1.3 + f.seed) * 0.15, center[2] + Math.sin(a) * ringR];
    };
    f.come = come; M.flock.push(f);
    const dest = hoverAt(0), L = v3.dist(p0, dest);
    const side = v3.norm(v3.cross(v3.norm(v3.sub(dest, p0)), UP)), sw = (i % 2 ? 1 : -1) * clamp(L * 0.3, 0.4, 3);
    let c1 = v3.add(v3.mad(p0, out, clamp(L * 0.35, 0.6, 2.5)), [0, 0.4 + L * 0.08, 0]);
    let c2 = v3.add(v3.mad(v3.lerp(p0, dest, 0.7), side, sw), [0, clamp(L * 0.2, 0.4, 2) * rand(0.6, 1.3), 0]);
    c1 = W.clampTo(v3.mad(p0, out, 0.3), c1, 0.3); c2 = W.clampTo(dest, c2, 0.4);
    const T = clamp(0.9 + L / 6, 1.1, 3.2), tug = 0.35;
    const trail = new Trail(0.7, 0.06, 50);
    let phase = 'tug', pos = p0.slice(), vel = [0, 0, 0], q = h.q, pt = 0, landFrom = null, landTo = null;
    const hoverDur = c.opts.duration ?? (come ? 6 : c.npc ? 8 : M.hoverTime ?? 90);
    f.land = (home = false) => {
      if (f.landing || !h.alive) return; f.landing = true; phase = 'land'; pt = 0; landFrom = pos.slice();
      if (home) landTo = h.home.slice();
      else { const g = W.ground([pos[0], pos[1], pos[2]], 0); const off = h.own ? h.half[1] : clamp(h.home[1] - W.ground(h.home, 0.05), 0.02, 0.5); landTo = [pos[0] + vel[0] * 0.3, g + off + 0.25, pos[2] + vel[2] * 0.3]; landTo = W.clampTo(pos, landTo, 0.1); if (W.waterDepth(pos[0], pos[2]) > 0 && g < 0) landTo = h.home.slice(), home = true; }
      f.home = home; f.T = clamp(v3.dist(landFrom, landTo) / 3, 0.8, 2.5);
    };
    f.e = E.add({ dur: Infinity, tag: 'accio',
      update(dt) {
        if (!h.alive) return f.e.kill();
        f.t += dt; pt += dt; const prev = pos;
        let flut = 1;
        if (phase === 'tug') { // shiver, then slide free of the shelf
          const u = pt / tug; pos = v3.add(v3.mad(p0, out, easeIn(u) * 0.25), [Math.sin(pt * 70) * 0.006, Math.sin(pt * 53) * 0.006, 0]);
          q = Q.mul(h.q0, Q.axis([0, 0, 1], Math.sin(pt * 40) * 0.06)); flut = 0;
          if (u >= 1) { phase = 'fly'; pt = 0; f.p1 = pos.slice(); }
        } else if (phase === 'fly') {
          const u = saturate(pt / T), e = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2, d = hoverAt(f.t + (1 - u) * T);
          pos = bezier(f.p1, c1, c2, d, lerp(u, e, 0.7));
          pos = v3.add(pos, [0, Math.sin(f.t * 9) * 0.025 * Math.sin(Math.PI * u), 0]);
          if (u >= 1) { phase = 'hover'; pt = 0; if (come) { M.audio('page', pos, 0.5); fx.swarm({ mode: SW.BURST, pos, count: 20, kind: SP.MOTE, color: GOLD2, color2: GOLD, intensity: 2, size: 0.014, p: [0.15, 0, 1, 0.3], speed: 0.6, drag: 3, life: 1 }); } }
        } else if (phase === 'hover') {
          const tgt = hoverAt(f.t); pos = come ? v3.lerp(pos, tgt, 1 - Math.exp(-6 * dt)) : tgt; flut = come ? 0.25 : 0.75 + 0.25 * Math.sin(f.t * 0.7 + f.seed);
          if (pt > hoverDur) f.land(!!c.opts.returnHome || c.npc);
        } else if (phase === 'land') {
          const u = saturate(pt / f.T), e = easeInOut(u); pos = v3.lerp(landFrom, landTo, e); pos[1] += Math.sin(Math.PI * u) * (f.home ? 0.6 : 0.1); flut = 1 - u;
          if (u >= 1) {
            h.move(pos, f.home ? (h.own ? Q.yaw(Q.toYaw(h.qHome)) : h.qHome) : Q.yaw(Q.toYaw(q)), { flutter: 0, open: 0 }); h.release([0, -0.5, 0]);
            // owners that keep an object's resting pose put shelved books back exactly
            if (f.home && !h.own && O.can(it, 'repair') && !it.state?.broken && !O.repairHere.has(O.ownerKey(it))) O.act(it, 'repair', { spell: 'accio', source: c.source });
            f.e.kill(); return; }
        }
        if (dt > 0) vel = v3.lerp(vel, v3.scale(v3.sub(pos, prev), 1 / dt), 1 - Math.exp(-10 * dt));
        if (phase !== 'tug') {
          const sp = v3.len(vel); let fw = sp > 0.3 ? v3.norm([vel[0], vel[1] * 0.5, vel[2]]) : f.fw || flat(v3.sub(c.eye, pos)); f.fw = fw;
          let tq;
          if (come && phase === 'hover') { const [eye] = c.view(); const to = v3.norm(v3.sub(eye, pos)); if (h.own) { const y = v3.norm(v3.add(to, [0, 0.5, 0])), x = v3.norm(v3.cross(y, UP)); tq = Q.fromBasis(x, y, v3.cross(x, y)); } else tq = Q.look(flat(to)); }
          else if (isBook) tq = flyQ(h, fw, clamp(-ringS * 0.5, -0.5, 0.5) * (phase === 'hover' ? 1 : 0.5), f.t, i);
          else tq = Q.mul(Q.yaw(f.t * 1.5), Q.mul(Q.axis([1, 0, 0], 0.3 * Math.sin(f.t * 2)), h.q0));
          if (phase === 'land') tq = Q.slerp(tq, f.home && !h.own ? h.qHome : Q.yaw(Q.toYaw(q)), easeIn(pt / f.T));
          q = Q.slerp(q, tq, 1 - Math.exp(-(phase === 'fly' ? 7 : 5) * dt));
        }
        h.move(pos, q, { flutter: flut, open: flut, flying: true });
        trail.push(phase === 'fly' ? pos : null, dt);
        if (phase === 'fly' && R() < dt * 30) fx.emit({ p: v3.add(pos, randInSphere(0.1)), v: v3.scale(randDir(), 0.2), life: rand(0.6, 1.4), size: 0.014, size1: 0.002, c: GOLD2, c1: GOLD, a: 2.2, drag: 1, grav: 0.15, twinkle: 0.5 });
        if (phase === 'hover' && R() < dt * (h.own ? 2.5 : 6)) fx.emit({ p: v3.add(pos, randInSphere(0.15)), v: [0, -0.1, 0], life: 1.8, size: 0.011, size1: 0.002, c: GOLD, a: 1.6, drag: 1, grav: 0.1, twinkle: 0.6 });
      },
      draw(fx) {
        trail.draw(fx, ST.FIL, h.own ? 0.014 : 0.02, GOLD2, h.own ? 2.0 : 3.0, { c1: GOLD, seed: f.seed });
        trail.draw(fx, ST.WISP, h.own ? 0.07 : 0.1, GOLD, h.own ? 0.35 : 0.6, { seed: f.seed, grow: 1.5 });
        const k = phase === 'land' ? 1 - pt / f.T : smoothstep(0, 0.3, f.t);
        if (!h.own && phase !== 'tug') { // foreign books cannot open: a loose leaf or two flutters after them
          const fw = f.fw || [0, 0, 1], bq = Q.look(fw), sc = clamp(h.radius / 0.17, 0.7, 1.6);
          for (let j = 0; j < 2; j++) {
            const s = j ? 1 : -1, ph = f.t * 6 + f.seed + j * 2.1;
            const lp = Q.rot(bq, [(s * 0.12 + Math.cos(ph * 0.4) * 0.08) * sc, (Math.sin(ph * 0.5) * 0.1 - 0.05) * sc, (-0.3 - j * 0.22) * sc]);
            fx.sprite(SP.PAPER, v3.add(pos, lp), 0.05 * sc * k, [0.62, 0.55, 0.42], 1, Q.rot(bq, [Math.sin(ph) * 0.9, 1, Math.cos(ph * 0.7) * 0.6]), (f.seed * 0.37 + j * 0.5) % 1);
          }
        }
        fx.glow(pos, h.own ? 0.35 : 0.4, GOLD, (h.own ? 0.10 : 0.22) * k);
        if (!h.own && phase === 'hover') fx.ring([pos[0], pos[1] - 0.1, pos[2]], UP, 0.2 * clamp(h.radius / 0.17, 0.7, 1.6), 0.006, GOLD2, 1.4 * k, { seg: 20, from: f.t * 2 + f.seed, to: f.t * 2 + f.seed + 3.6, taper: true });
        if (phase === 'fly' && i < 4) fx.light([pos[0], pos[1] - 0.25, pos[2]], GOLD, 1.6, 5, 0.9);
        if (center && M.flock.find((g) => g.center === center) === f) { fx.light(center, GOLD, 5 * k, 9, 1.2); fx.halo(center, 2.6, GOLD, 0.12 * k, 0.8); }
        else if (come) fx.light(v3.add(pos, [0, 0.4, 0]), GOLD, 1.4 * k, 4, 0.8);
      },
      end() { const ix = M.flock.indexOf(f); if (ix >= 0) M.flock.splice(ix, 1); if (h.alive) h.release(vel); },
    });
  }

  // ================================================================ LEVIOSO
  const LEV = [1.0, 0.68, 0.34], LEV2 = [1.0, 0.84, 0.6];
  S.levioso = (c) => {
    const cur = M.carry.get(c.key);
    if (cur) { cur.drop(c.opts.throw ? 1 : 0); if (!c.opts.target || c.item === cur.item) return { spell: 'levioso', released: true, position: cur.pos, active: false }; }
    let it = c.item && O.movable(c.item) ? c.item : null;
    const range = c.opts.radius ?? 20;
    if (!it && c.target && !c.item) it = O.near(c.target, 2.5, (i) => O.movable(i))[0]?.item;
    if (!it) it = O.pick(c.eye, c.dir, range, (i) => O.movable(i), { assist: 0.07, score: (i) => (i.kind === 'book' ? 0.25 : 0) + (O.held.has(i) ? 0.5 : 0) });
    if (!it && (c.opts.auto || !c.isPlayer || c.opts.nearest)) it = O.near(v3.mad(c.eye, c.dir, 4), 8, (i) => O.movable(i) && !O.held.has(i))[0]?.item;
    let ghostBody = null;
    if (!it) { // bare physics bodies without an interactable
      const ph = ctx.services.get('physics'), hit = ph?.raycast?.(c.eye, c.dir, range, (b) => !b.kinematic && !b.held);
      if (hit) { if (hit.body.item?.actions && O.movable(hit.body.item)) it = hit.body.item; else ghostBody = hit.body; }
    }
    if (!it && !ghostBody) { windup(c, 'lift', 0.18, LEV, (p) => miss(c, p, LEV), { power: 0.6 }); return { spell: 'levioso', active: false, position: c.tip(), count: 0 }; }
    const handle = { spell: 'levioso', active: true, position: it ? itemPos(it) : ghostBody.position.slice(), item: it?.id };
    let carry = null;
    handle.release = handle.stop = handle.drop = (v) => { if (carry) carry.drop(0, v); else c.cancelled = true; handle.active = false; };
    handle.moveTo = (p) => { if (carry) carry.goal = toVec(p); else handle.pending = toVec(p); };
    windup(c, 'lift', 0.22, LEV, (p) => {
      const tp = it ? itemPos(it) : ghostBody.position;
      K.comet(arcPath(p, tp, 0.25, 0.15), { speed: 30, c: LEV, c2: LEV2, w: 0.014, strands: 3, twist: 0.05, light: 5, onArrive: () => { if (c.cancelled) return; carry = startCarry(c, it, ghostBody, handle); if (!carry) handle.active = false; else { if (handle.pending) carry.goal = handle.pending; c.effect(carry.pos, { target: it?.id, count: 1 }); } } });
    }, { power: 0.8 });
    return handle;
  };
  function startCarry(c, it, body, handle) {
    const ph = ctx.services.get('physics');
    const st = { key: c.key, item: it, t: 0 };
    let h;
    if (it) h = O.grab(it, 'levioso', c.source, { lost: () => st.e?.kill() });
    else { ph.hold(body, body.position); h = { pos: body.position.slice(), q: body.quaternion.slice(), q0: body.quaternion.slice(), half: [body.radius * 0.6, body.radius * 0.6, body.radius * 0.6], radius: body.radius, alive: true, own: false, move(p, q) { h.pos = p.slice(); h.q = q; ph.setTarget(body, p, q); }, release(v) { h.alive = false; ph.release(body, v); } }; }
    if (!h) return null;
    const [eye0, d0] = c.view();
    const p0 = h.pos.slice(), r = clamp(h.radius, 0.15, 1.5);
    const g0 = W.ground(p0, 0.1);
    st.dist = clamp(v3.dist(eye0, p0), 1.6 + r, c.opts.distance ?? 6);
    if (c.opts.distance) st.dist = c.opts.distance;
    st.lift = c.opts.height ?? clamp(0.9 + r * 0.5, 0.9, 1.8);
    // offset between the aim ray and the object so pickup doesn't snap
    const onRay = v3.mad(eye0, d0, v3.dist(eye0, p0)); st.off = v3.sub(p0, onRay); if (v3.len(st.off) > 3) st.off = [0, 0, 0];
    st.anchor = [p0[0], Math.max(p0[1] + st.lift * 0.6, g0 + st.lift + h.half[1] * 0.5), p0[2]];
    st.anchor = W.clampTo(p0, st.anchor, Math.min(0.5, r));
    const spring = new Spring3(p0); spring.v = [0, 1.5, 0];
    const tilt = new Spring3(); const yaw0 = Q.toYaw(h.q0); let yaw = yaw0; const view0 = Math.atan2(d0[0], d0[2]);
    const heavy = clamp(r / 0.5, 0.5, 2);
    const follow = c.opts.hold !== false && (c.isPlayer ? !c.opts.anchor : !!c.follow);
    const dur = c.opts.duration ?? (c.isPlayer && !c.opts.anchor ? Infinity : 6);
    st.pos = p0; st.h = h; st.r = r;
    const seed = R() * 10;
    const orbit = fx.swarm({ mode: SW.ORBIT, pos: p0, axis: UP, count: 50, kind: SP.MIX, color: LEV, color2: LEV2, mix: true, intensity: 1.8, size: 0.014, p: [r * 1.25, 1.8, 0.5, 1], aux: [0.5, 0, 0], life: 1.6, duration: Infinity, follow: () => [st.pos[0], st.pos[1] - r * 0.6, st.pos[2]] });
    fx.swarm({ mode: SW.RING, pos: [p0[0], g0 + 0.05, p0[2]], axis: UP, count: 60, kind: SP.MOTE, color: LEV2, color2: LEV, intensity: 2, size: 0.018, p: [r * 2.5 + 0.5, 0.1, 0.5], life: 0.9 });
    fx.burst([p0[0], g0 + 0.05, p0[2]], 8, { kind: SP.SMOKE, c: [0.45, 0.42, 0.38], a: 0.14, size: 0.15 * heavy + 0.1, size1: 0.6 * heavy + 0.2, speed: 1.0, radius: r, life: 1.6, drag: 2.5, v: [0, 0.1, 0] });
    M.audio('whoosh', p0, 0.5);
    const tether = [0, 1, 2].map(() => ({ ph: R() * 6 }));
    let mid = new Spring3(v3.lerp(c.tip(), p0, 0.5));
    st.drop = (thr = 0, v) => {
      if (!h.alive) return;
      let vel = v ? toVec(v) : spring.v.slice();
      if (thr) { const d = c.view()[1]; vel = v3.add(v3.scale(d, 11 / Math.sqrt(heavy)), [0, 1.5, 0]); M.audio('whoosh', st.pos, 0.8); c.gesture('thrust', 0.05, 1.2); K.impact(st.pos, null, LEV, { power: 0.5, light: 6, sparks: 20 }); }
      const sp = v3.len(vel); if (sp > 16) vel = v3.scale(vel, 16 / sp);
      h.release(vel);
      fx.burst(st.pos, 24, { c: LEV2, c1: LEV, a: 2, size: 0.016, size1: 0.003, speed: 0.8, radius: r, life: 1.2, drag: 2, grav: 0.6 });
      st.e.kill();
    };
    st.e = E.add({ dur: Infinity, tag: 'levioso',
      update(dt) {
        if (!h.alive || (body && body.removed)) return st.e.kill();
        st.t += dt; const t = st.t;
        if (t > dur) return st.drop();
        const [eye, d] = c.view();
        let goal;
        const rise = easeOutBack(saturate(t / 0.9), 1.2);
        if (st.goal) goal = st.goal;
        else if (follow) {
          const decay = Math.exp(-Math.max(0, t - 0.3) * 1.5);
          const g = v3.add(v3.mad(eye, d, st.dist), [st.off[0] * decay, st.off[1] * decay, st.off[2] * decay]);
          // keep the pickup lift as a bias so the object rises even if the aim stays put
          st.bias ??= Math.max(0, st.anchor[1] - g[1]);
          goal = [g[0], g[1] + st.bias, g[2]];
          const blend = smoothstep(0.2, 1.0, t);
          goal = v3.lerp(v3.lerp(p0, st.anchor, rise), goal, blend);
          goal = W.clampTo(eye, goal, Math.min(r, 0.6) + 0.1);
        } else {
          goal = v3.lerp(p0, st.anchor, rise);
          if (c.opts.to) goal = v3.lerp(goal, toVec(c.opts.to), easeInOut((t - 0.8) / Math.max(0.5, (isFinite(dur) ? dur : 5) - 1.6)));
          else if (!c.isPlayer) goal = v3.add(goal, [Math.sin(t * 0.8 + seed) * 0.5, 0, Math.cos(t * 0.6 + seed) * 0.5]);
        }
        const gy = W.ground(goal, 0.3), minY = gy + Math.min(h.half[1], r) + 0.15;
        if (goal[1] < minY && t > 0.3) goal = [goal[0], minY, goal[2]];
        goal = [goal[0] + Math.sin(t * 0.9 + seed) * 0.03, goal[1] + Math.sin(t * 1.7 + seed) * 0.05, goal[2] + Math.cos(t * 0.7 + seed) * 0.03];
        const prev = spring.x.slice();
        spring.step(goal, 38 / heavy, 0.42, dt);
        // collide with the world while carried
        let np = spring.x.slice(); const mv = v3.sub(np, prev), ml = v3.len(mv);
        if (ml > 1e-5) {
          const md = v3.scale(mv, 1 / ml), pad = Math.min(r * 0.7, 0.5);
          const hit = W.ray(prev, md, ml + pad);
          if (hit && !(t < 0.5 && hit.normal[1] > 0.7)) {
            const into = v3.dot(mv, hit.normal); const slide = v3.mad(mv, hit.normal, -into);
            np = v3.add(prev, slide); const vn = v3.dot(spring.v, hit.normal); if (vn < 0) spring.v = v3.mad(spring.v, hit.normal, -vn * 1.3);
            const h2 = W.ray(prev, v3.norm(slide), v3.len(slide) + pad); if (h2 && v3.len(slide) > 1e-5) np = prev;
            spring.x = np.slice();
          }
        }
        if (v3.dist(np, goal) > 8 && follow) { /* snagged: let go */ st.snag = (st.snag || 0) + dt; if (st.snag > 1) return st.drop(); } else st.snag = 0;
        st.pos = np; handle.position = np;
        // lean into the motion
        const acc = [(spring.x[0] - prev[0]) / Math.max(dt, 1e-3), 0, (spring.x[2] - prev[2]) / Math.max(dt, 1e-3)];
        tilt.step([clamp(acc[2] * 0.09, -0.45, 0.45) + Math.sin(t * 1.3 + seed) * 0.05, 0, clamp(-acc[0] * 0.09, -0.45, 0.45) + Math.cos(t * 1.1 + seed) * 0.05], 30, 0.35, dt);
        let vyaw = Math.atan2(d[0], d[2]) - view0; vyaw = Math.atan2(Math.sin(vyaw), Math.cos(vyaw));
        const tyaw = yaw0 + (follow ? vyaw : 0) + (st.spin || 0) + Math.sin(t * 0.5 + seed) * 0.15 + (follow ? 0 : t * 0.3);
        let dyaw = tyaw - yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); yaw += dyaw * (1 - Math.exp(-4 * dt));
        const upright = Q.slerp(h.q0, Q.yaw(yaw0), h.own ? smoothstep(0, 0.8, t) : 0);
        const q = Q.mul(Q.mul(Q.axis([1, 0, 0], tilt.x[0]), Q.axis([0, 0, 1], tilt.x[2])), Q.mul(Q.yaw(yaw - yaw0), upright));
        h.move(np, q, { flutter: 0.15 });
        if (body) st.pos = body.position.slice();
        mid.step(v3.add(v3.lerp(c.tip(), np, 0.5), [0, -0.15, 0]), 60, 0.5, dt);
        st.gy = W.surface(np, 0);
        if (c.isPlayer) { M.wand.hold = 1; M.wand.aim = np; }
      },
      draw(fx) {
        const t = st.t, k = smoothstep(0, 0.4, t), p = st.pos, a = c.tip();
        // tether: three loose, living strands
        const b = v3.mad(p, v3.norm(v3.sub(a, p)), r * 0.6), m = mid.x, L = v3.dist(a, b);
        const ctrl = v3.sub(v3.scale(m, 2), v3.scale(v3.add(a, b), 0.5));
        const path = (u) => { const w = 1 - u; return [a[0] * w * w + ctrl[0] * 2 * w * u + b[0] * u * u, a[1] * w * w + ctrl[1] * 2 * w * u + b[1] * u * u, a[2] * w * w + ctrl[2] * 2 * w * u + b[2] * u * u]; };
        if (follow || t < 1.5) {
          const tk = k * (follow ? 1 : 1 - smoothstep(0.8, 1.5, t));
          helix(fx, path, { n: 3, turns: 0.8 + L * 0.18, r: 0.01, r1: 0.06 + r * 0.3, w: 0.009, c: LEV, a: 2.2 * tk, seg: 40, phase: -t * 3, seed });
          fx.curve(24, ST.WISP, seed, LEV, (u, o) => { o.p = path(u); o.w = 0.02 + u * 0.08; o.a = 0.5 * tk * Math.sin(Math.PI * u); });
          for (let i = 0; i < 3; i++) { const u = (t * 0.8 + i / 3) % 1; fx.mote(path(u), 0.025, LEV2, 3 * tk * Math.sin(Math.PI * u)); }
          fx.mote(a, 0.03, LEV2, 4 * tk);
        }
        // cradle of rising arcs beneath the object
        for (let i = 0; i < 3; i++) {
          const y = p[1] - r * (0.75 - i * 0.45), rr = r * (1.05 + 0.25 * Math.sin(i * 1.3 + 0.5)) + 0.08, a0 = t * (1.2 + i * 0.4) * (i % 2 ? -1 : 1) + i * 2;
          const n = v3.norm([Math.sin(t * 0.7 + i * 2) * 0.25, 1, Math.cos(t * 0.6 + i) * 0.25]);
          fx.ring([p[0], y, p[2]], n, rr, 0.016, i === 1 ? LEV2 : LEV, 2.6 * k, { seg: 36, from: a0, to: a0 + 3.6, taper: true });
          fx.ring([p[0], y, p[2]], n, rr * 1.04, 0.008, LEV, 1.8 * k, { seg: 20, from: a0 + 3.4, to: a0 + 5.2, taper: true });
        }
        for (let i = 0; i < 5; i++) { // updraft filaments
          const an = (i / 5) * TAU + t * 0.6 + seed, u0 = (t * 0.5 + i * 0.37) % 1;
          fx.curve(10, ST.FIL, i, LEV, (s, o) => { const u = u0 + s * 0.3, aa = an + u * 2.5, rr = r * (1.2 - u * 0.3) + 0.05; o.p = [p[0] + Math.cos(aa) * rr, p[1] - r + u * r * 2.2, p[2] + Math.sin(aa) * rr]; o.w = 0.009; o.a = 2.0 * k * Math.sin(Math.PI * s) * Math.sin(Math.PI * saturate(u0)); });
        }
        fx.halo(p, r * 2.5 + 0.6, LEV, 0.35 * k, r * 0.8);
        if (!h.own) fx.shell(1, p, r * 1.25 + 0.05, LEV, 0.22 * k, { seed, open: 1 });
        fx.light([p[0], p[1] - r - 0.2, p[2]], LEV, 4 * k, 6 + r * 3, 0.5);
        const hgt = p[1] - (st.gy ?? g0);
        if (hgt < 5) { const gk = k * (1 - smoothstep(1.5, 5, hgt)); fx.volume(VO.CAUSTIC, [p[0], st.gy ?? g0, p[2]], r * 1.6 + 0.6, LEV, 0.8 * gk, UP, [0, 0, 0.4, seed]);
          const u = (t * 0.6) % 1; fx.volume(VO.RING, [p[0], st.gy ?? g0, p[2]], r * 1.5 + 0.6, LEV, 0.5 * gk * (1 - u), UP, [u, 0.2, 0.4, seed]); }
      },
      end() { orbit.stop(0.5); handle.active = false; if (M.carry.get(c.key) === st) M.carry.delete(c.key); if (c.isPlayer) { M.wand.hold = 0; M.wand.aim = null; } if (h.alive) h.release([0, 0, 0]); },
    });
    M.carry.set(c.key, st);
    return st;
  }

  M.carry = new Map();
  return Object.assign(S, makeSpells2(M, { later, windup }));
}
