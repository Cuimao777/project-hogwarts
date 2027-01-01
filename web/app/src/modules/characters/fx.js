// Small effects owned by the crowd: breath, rain canopies, practice sparks, carried lights, stand-in furniture.
import { m4 } from '../../engine/math.js';
import { createBedding } from './bedding.js';

const SPARKS = [[1.0, 0.72, 0.36], [0.72, 0.84, 1.0], [1.0, 0.55, 0.3], [0.62, 0.88, 0.76], [1.0, 0.86, 0.62]];
const _v = [0, 0, 0];

export async function createFx(ctx, sim, getRenderer) {
  const P = ctx.particles;
  const shields = new Map(); // agent -> {open, handle, ext, dying}
  const flashes = [], casts = [];
  let noShieldSpell = false, castId;
  let budget = 0, stepT = 0, sparkT = 0;

  // ---- own rain canopy
  const MAXS = 96;
  let canopy = null;
  try {
    const sh = await ctx.renderer.createShader({
      name: 'npcs_canopy',
      vertex: `fn customVertex(v: ptr<function, VertexData>) { (*v).user = vec2f(length((*v).localPos.xz), atan2((*v).localPos.z, (*v).localPos.x)); }`,
      surface: `fn customSurface(si: SurfaceInput, s: ptr<function, Surface>) {
        let r = si.user.x; let ang = si.user.y; let t = world.time.x; let seed = si.instParams.y;
        let fr = pow(1.0 - abs(dot(si.normal, si.V)), 3.0);
        let rim = smoothstep(0.86, 0.99, r) * (1.0 - smoothstep(0.99, 1.0, r) * 0.5);
        let rib = pow(abs(cos(ang * 4.0)), 60.0) * 0.35;
        let flow = tnoise(vec2f(ang * 0.6 + seed, r * 0.8 - t * 0.35)).r;
        let cell = floor(vec2f(si.localPos.x, si.localPos.z) * 7.0);
        let h = hash12(cell + seed);
        let ph = fract(t * 1.3 + h * 7.0);
        let cc = fract(vec2f(si.localPos.x, si.localPos.z) * 7.0) - 0.5;
        let drop = smoothstep(0.08, 0.0, abs(length(cc) - ph * 0.45)) * (1.0 - ph) * step(0.55, h) * saturate1(world.weather.y * 2.0);
        let k = (0.006 + fr * 0.07 + rim * 0.16 + rib * 0.07 + max(flow - 0.5, 0.0) * 0.06 + drop * 0.2) * si.instParams.x;
        (*s).emissive = si.color.rgb * max(k, 0.0) / max(world.world.y, 0.05);
        (*s).albedo = vec3f(0.0); (*s).alpha = 1.0;
      }`,
    });
    if (sh && !sh.failed) {
      ctx.materials.register('npcs_canopy', { color: [1, 1, 1], renderClass: 'additive', doubleSided: true, castShadow: false, shader: sh });
      const b = ctx.mesh(); b.material('npcs_canopy');
      const prof = []; for (let i = 0; i <= 8; i++) { const a = (1 - i / 8) * 1.25; prof.push([Math.sin(a) / Math.sin(1.25), (Math.cos(a) - Math.cos(1.25)) * 0.75]); }
      b.lathe(prof, { seg: 32, smooth: true });
      canopy = ctx.scene.addInstances(b, { name: 'npcs_canopy', capacity: MAXS, count: 0, dynamic: true, castShadow: false, layers: 'fx', shader: sh });
    }
  } catch (e) { console.warn('[npcs] canopy shader unavailable', e); }

  const magic = () => { const m = ctx.services.get('magic'); return m && typeof m.cast === 'function' ? m : null; };
  const knows = (m, id) => {
    let s = m.spells; if (typeof s === 'function') { try { s = s.call(m); } catch { s = null; } }
    if (!s) return null;
    if (Array.isArray(s)) return s.some((x) => x === id || x?.id === id || x?.name === id);
    if (s instanceof Map || s instanceof Set) return s.has(id);
    return typeof s === 'object' ? id in s : null;
  };
  const head = (a, out) => { const R = getRenderer(); if (R?.getHeadPos && R.getHeadPos(a.index, out)) return out; const h = a.p.appearance.height; out[0] = a.x; out[1] = a.y + (a.seated ? a.seatHeight + h * 0.42 : h * 0.92); out[2] = a.z; return out; };
  const hand = (a, out) => { const R = getRenderer(); if (R?.getHandPos && R.getHandPos(a.index, out)) return out; const h = a.p.appearance.height, c = Math.cos(a.yaw), s = Math.sin(a.yaw); out[0] = a.x - c * 0.22 + s * 0.45; out[1] = a.y + (a.seated ? a.seatHeight + 0.45 : h * 0.68); out[2] = a.z + s * 0.22 + c * 0.45; return out; };

  function openShield(a) {
    let S = shields.get(a);
    if (S && !S.dying) return;
    S = { open: 0, ext: null, dying: false, own: true };
    const m = magic();
    if (m && !noShieldSpell) {
      try {
        const h = a.p.appearance.height;
        const fp = [a.x, a.y, a.z];
        const r = m.cast('shield', { source: 'npc', id: a.id, npc: a.id, origin: [a.x, a.y, a.z], position: [a.x, a.y, a.z], dir: [0, 1, 0], kind: 'rain', height: h + 0.3, radius: 0.8 + a.r1 * 0.2, duration: 600, instant: sim.time - a.shieldT > 1.5,
          follow: () => { if (!a.shield || a.hidden || sim.agents[a.index] !== a) return null; fp[0] = a.x; fp[1] = a.y; fp[2] = a.z; return fp; } });
        casts.push([a.x, a.y + 2, a.z, sim.time]);
        if (r && !(r.ok === false) && !r.failed && !r.error) { S.ext = r; S.own = false; S.t = sim.time; }
        else if (knows(m, 'shield') !== true) noShieldSpell = true;
      } catch { S.own = true; noShieldSpell = true; }
    }
    shields.set(a, S);
  }
  function closeShield(a) {
    const S = shields.get(a); if (!S) return;
    if (S.ext) { try { const f = S.ext.stop || S.ext.cancel || S.ext.release || S.ext.remove || S.ext.end; if (typeof f === 'function') f.call(S.ext); else if (typeof S.ext === 'function') S.ext(); } catch {} shields.delete(a); return; }
    S.dying = true;
  }

  // ---- carried lights
  ctx.lights.addProvider((w) => {
    const t = ctx.clock.time; let n = 0;
    for (const a of sim.near) {
      if (!a.lantern || a.hidden || n > 16) continue;
      if (!a.indoors && ctx.world.night < 0.3) continue;
      hand(a, _v); n++;
      if (a.prop === 'lantern') { const f = 7 * (0.9 + 0.1 * Math.sin(t * 11 + a.r1 * 50) * Math.sin(t * 7.3 + a.r2 * 20)); w.push(_v[0], _v[1] + 0.05, _v[2], 11, f, f * 0.58, f * 0.24, 0.08); }
      else { const f = a.task?.act === 'sneak' ? 1.6 : 4; w.push(_v[0], _v[1] + 0.1, _v[2], a.task?.act === 'sneak' ? 5 : 9, f * 0.8, f * 0.88, f, 0.05); }
    }
    for (const f of flashes) { const k = f.i * Math.max(0, 1 - f.t / f.life); w.push(f.p[0], f.p[1], f.p[2], 6, f.c[0] * k, f.c[1] * k, f.c[2] * k, 0.1); }
    let s = 0;
    for (const [a, S] of shields) if (S.own && a.camD < 25 && s < 5) { s++; const k = 1.2 * S.open; w.push(a.x, a.y + a.p.appearance.height + 0.2, a.z, 4.5, 0.7 * k, 0.82 * k, k, 0.3); }
  });

  // ---- stand-in furniture (only where no interior module furnishes the room)
  const furn = { batches: {}, built: -1, dirty: true };
  function furnMeshes() {
    ctx.materials.register('npcs_fwood', { base: ctx.materials.has('wood_dark') ? 'wood_dark' : undefined, color: '#4a3322', roughness: 0.6, interior: true });
    ctx.materials.register('npcs_fcloth', { color: '#5a2a22', roughness: 0.95, pattern: 'cloth', interior: true });
    ctx.materials.register('npcs_flinen', { color: '#b8ad98', roughness: 0.95, interior: true });
    ctx.materials.register('npcs_fstone', { color: '#6d665c', roughness: 0.85, pattern: 'noise', interior: true });
    const mk = (fn) => { const b = ctx.mesh(); b.material('npcs_fwood'); fn(b); return b; };
    const legs = (b, w, d, h, t = 0.06) => { for (const x of [-1, 1]) for (const z of [-1, 1]) b.block(x * (w / 2 - t), 0, z * (d / 2 - t), t, h, t); };
    // unit-ish meshes; instances are scaled to fit
    return {
      table: { m: mk((b) => { b.block(0, 0.93, 0, 1, 0.07, 1); b.block(0, 0.84, 0, 0.9, 0.09, 0.96); legs(b, 0.96, 0.99, 0.9, 0.05); }), cap: 1500 },
      longtable: { m: mk((b) => { b.block(0, 0.72, 0, 1.3, 0.07, 4); for (const z of [-1.6, 1.6]) { b.block(0, 0, z, 0.9, 0.72, 0.1); b.block(0, 0, z, 1.1, 0.08, 0.3); } b.block(0, 0.25, 0, 0.08, 0.1, 3.2); }), cap: 200 },
      longbench: { m: mk((b) => { b.block(0, 0.4, 0, 0.36, 0.05, 4); for (const z of [-1.6, 0, 1.6]) b.block(0, 0, z, 0.3, 0.4, 0.06); }), cap: 300 },
      chair: { m: mk((b) => { b.block(0, 0.41, 0, 0.44, 0.04, 0.42); legs(b, 0.44, 0.42, 0.41, 0.04); b.block(0, 0.45, -0.2, 0.44, 0.5, 0.04); }), cap: 3000 },
      stool: { m: mk((b) => { b.cylinder(0, 0.41, 0, 0.19, 0.19, 0.04, 10); legs(b, 0.3, 0.3, 0.41, 0.04); }), cap: 3000 },
      sofa: { m: mk((b) => { b.material('npcs_fcloth'); b.block(0, 0.1, 0, 0.85, 0.35, 0.75); b.block(0, 0.1, -0.36, 0.85, 0.85, 0.18); for (const x of [-0.42, 0.42]) b.block(x, 0.1, 0, 0.14, 0.52, 0.75); }), cap: 600 },
      bed: { m: mk((b) => { b.block(0, 0.15, 0, 1.05, 0.2, 2.05); b.block(0, 0, -1.02, 1.05, 1.1, 0.06); b.material('npcs_flinen'); b.block(0, 0.35, 0, 0.98, 0.2, 1.98); b.block(0, 0.55, -0.75, 0.6, 0.1, 0.35); }), cap: 600 },
      slab: { m: mk((b) => { b.material('npcs_fstone'); b.block(0, 0, 0, 1, 1, 1); }), cap: 8 },
    };
  }
  const M4 = m4.create();
  function buildFurniture() {
    const L = sim.places.furniture;
    if (!L.length && !furn.defs) { furn.built = 0; return; }
    if (!furn.defs) { furn.defs = furnMeshes(); for (const k in furn.defs) furn.batches[k] = { b: ctx.scene.addInstances(furn.defs[k].m, { name: 'npcs_furn_' + k, capacity: furn.defs[k].cap, count: 0, dynamic: true, layers: 'interior', castShadow: false, maxDistance: 120 }), n: 0, cap: furn.defs[k].cap }; }
    for (const k in furn.batches) furn.batches[k].n = 0;
    const put = (k, x, y, z, yaw, sx = 1, sy = 1, sz = 1) => { const F = furn.batches[k]; if (F.n >= F.cap) return; F.b.setMatrix(F.n++, m4.compose([x, y, z], yaw, [sx, sy, sz], M4)); };
    const cam = ctx.camera.position;
    // nearest rooms first so capacity goes where it is seen
    const V = sim.visibility, cur = V?.enabled ? V.cur : undefined;
    const list = L.filter((f) => Math.abs(f.x - cam[0]) < 130 && Math.abs(f.z - cam[2]) < 130 && Math.abs(f.y - cam[1]) < 30 && (cur === undefined || (cur ? V.set.has(f.room) || Math.hypot(f.x - cam[0], f.y - cam[1], f.z - cam[2]) < 15 : V.always.has(f.room) || !ctx.services.get('castle'))));
    furn.room = cur;
    for (const f of list) {
      switch (f.type) {
        case 'table': case 'bench':
          if (f.sz > 6 || f.sx > 6) { const alongX = f.sx > f.sz, len = alongX ? f.sx : f.sz, n = Math.ceil(len / 4); for (let i = 0; i < n; i++) { const o = -len / 2 + ((i + 0.5) * len) / n; put(f.type === 'table' ? 'longtable' : 'longbench', f.x + (alongX ? o : 0), f.y, f.z + (alongX ? 0 : o), alongX ? Math.PI / 2 : 0, 1, 1, len / n / 4); } }
          else put('table', f.x, f.y, f.z, f.yaw, f.sx, f.sy, f.sz);
          break;
        case 'desk': case 'lowtable': put('table', f.x, f.y, f.z, f.yaw, f.sx, f.sy, f.sz); break;
        case 'dais': put('slab', f.x, f.y, f.z, 0, f.sx, f.sy, f.sz); break;
        default: if (furn.batches[f.type]) put(f.type, f.x, f.y, f.z, f.yaw);
      }
    }
    for (const k in furn.batches) furn.batches[k].b.setCount(furn.batches[k].n);
    furn.built = L.length; furn.at = cam.slice(); furn.dirty = false;
  }

  // ---- quaffle
  let ball = null;
  function drawBall() {
    const g = sim.flight.games.get('quidditch_pitch'), B = g && g.n > 0 && g.ball && g.ball.live ? g.ball : null;
    if (!B) { if (ball && ball.count !== 0) ball.setCount(0); return; }
    if (!ball) {
      ctx.materials.register('npcs_quaffle', { color: '#a3261a', roughness: 0.5 });
      const b = ctx.mesh(); b.material('npcs_quaffle'); b.sphere(0, 0, 0, 0.14, 12, 8);
      ball = ctx.scene.addInstances(b, { name: 'npcs_quaffle', capacity: 1, count: 0, dynamic: true, layers: 'characters', maxDistance: 300 });
    }
    let x = B.x, y = B.y, z = B.z;
    // in the carrier's hand when close enough to tell
    const a = B.to, R = a && a.camD < 80 ? getRenderer() : null;
    if (R?.getHandPos && B.t > B.dur - 0.5 && R.getHandPos(a.index, _v) && Math.hypot(_v[0] - a.x, _v[1] - a.y, _v[2] - a.z) < 1.6) {
      const k = Math.min(1, (B.t - (B.dur - 0.5)) / 0.5), c = Math.cos(a.yaw), s = Math.sin(a.yaw), o = 0.1 * (1 - (a.throwK || 0)), up = 0.05 + 0.06 * (a.throwK || 0);
      x += (_v[0] + c * o - x) * k; y += (_v[1] + up - y) * k; z += (_v[2] - s * o - z) * k;
    }
    ball.setTRS(0, x, y, z, 0, 1); ball.setCount(1);
  }

  const bedding = createBedding(ctx, sim, getRenderer);

  const fx = {
    recentCast(p) { for (let i = casts.length - 1; i >= 0; i--) { const c = casts[i]; if (sim.time - c[3] < 4 && Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) < 4) return true; } return false; },
    breath(a) {
      if (budget > 40) return; budget++;
      head(a, _v); const fx_ = Math.sin(a.yaw), fz = Math.cos(a.yaw);
      const o = [_v[0] + fx_ * 0.08, _v[1] - 0.05, _v[2] + fz * 0.08], k = a.speed > 2.5 ? 1.2 : 1;
      // a short plume: faster puffs lead, slower ones trail
      for (let i = 0; i < 3; i++) { const sp = (0.35 + i * 0.3) * k; P.emit({ position: o, count: 4, radius: 0.015, velocity: [a.vx * 0.85 + fx_ * sp, -0.08 + i * 0.03, a.vz * 0.85 + fz * sp], speed: 0.1, life: 1.3 + i * 0.2, lifeJitter: 0.35, size: 0.03, sizeEnd: 0.17 + i * 0.04, color: [0.95, 0.97, 1], intensity: 1.4, alpha: 0.22, alphaEnd: 0, additive: 0, shape: 'smoke', drag: 1.8, gravity: -0.12, wind: 0.3, turbulence: 0.2, fadeIn: 0.12 }); }
    },
    spark(a) {
      if (sparkT > 6 || budget > 40) return; sparkT++; budget++;
      hand(a, _v);
      const o = [_v[0], _v[1], _v[2]], d = [Math.sin(a.yaw), a.seated ? -0.25 : 0.05, Math.cos(a.yaw)];
      const c = SPARKS[Math.floor(a.r2 * SPARKS.length) % SPARKS.length];
      const range = a.seated || a.indoors ? 1.2 + Math.random() * 1.5 : 3 + Math.random() * 3;
      const m = magic();
      if (m && sim.opts.magicCasts !== false) {
        const id = castId === undefined ? (castId = ['practice', 'sparks'].find((s) => knows(m, s) || (typeof m.canCast === 'function' && m.canCast(s))) || (m.npcCast || m.supports?.('practice') ? 'practice' : null)) : castId;
        if (id) { try { const tgt = [o[0] + d[0] * range, o[1] + d[1] * range, o[2] + d[2] * range]; casts.push([tgt[0], tgt[1], tgt[2], sim.time], [o[0], o[1], o[2], sim.time]); if (casts.length > 40) casts.splice(0, 20); const loud = a.camD < 15 && sim.time - (fx.lastLoud || -9) > 2.5; if (loud) fx.lastLoud = sim.time;
          const r = m.cast(id, { source: 'npc', id: a.id, follow: a, silent: !loud, origin: o, dir: d, target: tgt, color: c, duration: 1.6 + Math.random(), radius: 0.35, range }); if (r !== false && r !== null && r !== undefined) return; } catch { sim.opts.magicCasts = false; } }
      }
      P.emit({ position: o, count: 14, velocity: [d[0] * range * 1.6, d[1] * range + 0.3, d[2] * range * 1.6], speed: 0.5, life: 0.7, size: 0.035, sizeEnd: 0.005, color: [1, 1, 0.9], colorEnd: c, intensity: 5, intensityEnd: 1.5, shape: 'spark', drag: 1.5, gravity: 0.6, turbulence: 0.6 });
      P.emit({ position: o, count: 1, speed: 0, velocity: [0, 0, 0], life: 0.35, size: 0.16, sizeEnd: 0.02, color: c, intensity: 3, shape: 'glow' });
      if (flashes.length < 6 && a.camD < 25) flashes.push({ p: o, c, i: 4, t: 0, life: 0.5 });
    },
    snowball(a) {
      if (budget > 40 || a.camD > 40) return; budget++;
      hand(a, _v); const d = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
      P.emit({ position: [_v[0], _v[1] + 0.3, _v[2]], count: 1, velocity: [d[0] * 7, 2.6, d[2] * 7], speed: 0.3, life: 0.75, lifeJitter: 0, size: 0.06, color: [0.95, 0.97, 1], alpha: 1, alphaEnd: 1, additive: 0, shape: 'flake', gravity: 9.8, drag: 0 });
      P.emit({ position: [a.x + d[0] * 5, a.y + 0.3, a.z + d[2] * 5], count: 8, speed: 1.2, velocity: [0, 1, 0], life: 0.8, size: 0.08, sizeEnd: 0.3, color: [0.95, 0.97, 1], alpha: 0.4, alphaEnd: 0, additive: 0, shape: 'smoke', gravity: 1, drag: 2, fadeIn: 0.6 });
    },
    step(a, out) {
      if (stepT > 0 || a.camD > 8) return; stepT = 0.3;
      ctx.events.emit('audio:play', { name: out ? (sim.snowy ? 'footstep_snow' : a.place?.kind === 'courtyard' || sim.plan.courtyards.some((c) => Math.hypot(c.center[0] - a.x, c.center[1] - a.z) < c.radius * 1.5) ? 'footstep_stone' : 'footstep_grass') : 'footstep_stone', position: [a.x, a.y, a.z], volume: 0.25, source: 'npc' });
    },
    shield(a, on) { if (on) { if (a.camD < 160) openShield(a); } else closeShield(a); },
    furnitureChanged() { furn.dirty = true; },
    reset() { for (const a of [...shields.keys()]) { closeShield(a); } shields.clear(); flashes.length = 0; canopy?.setCount(0); bedding.reset(); },

    update(dt) {
      budget = Math.max(0, budget - 20); stepT -= dt; sparkT = Math.max(0, sparkT - dt * 8);
      for (let i = flashes.length - 1; i >= 0; i--) { flashes[i].t += dt; if (flashes[i].t > flashes[i].life) flashes.splice(i, 1); }
      if (((sim.frame & 15) === 0 || dt <= 0) && sim.raining) for (const a of sim.near) if (a.shield && !a.hidden && !shields.has(a)) openShield(a);
      let n = 0;
      for (const [a, S] of shields) {
        if (!S.dying && (!a.shield || a.hidden || a.camD > 200)) { closeShield(a); if (!S.own) continue; }
        if (!S.own) { if (sim.time - S.t > 500 || S.ext.active === false) { closeShield(a); } continue; }
        S.open = Math.max(0, Math.min(1, S.open + (S.dying ? -3 : 2.5) * (dt || (S.open === 0 && !S.dying ? 1 : 0))));
        if (S.dying && S.open <= 0) { shields.delete(a); continue; }
        if (!canopy || n >= MAXS) continue;
        const e = 1 - (1 - S.open) ** 3, r = (0.8 + a.r1 * 0.2) * (0.3 + 0.7 * e);
        canopy.setTRS(n, a.x + a.vx * 0.05, a.y + a.p.appearance.height + 0.22, a.z + a.vz * 0.05, a.r2 * 6, r);
        if (a.r3 < 0.08) canopy.setColor(n, 1.0, 0.85, 0.62); else canopy.setColor(n, 0.72, 0.84, 1.0);
        canopy.setParams(n, e, a.r1 * 10, 0, 0); n++;
      }
      canopy?.setCount(n);
      drawBall();
      bedding.update(dt);
      const cam = ctx.camera.position, L = sim.places.furniture;
      if (sim.opts.furniture !== false && (furn.dirty || furn.built !== L.length || (furn.defs && sim.visibility?.enabled && furn.room !== sim.visibility.cur) || (furn.at && Math.hypot(cam[0] - furn.at[0], cam[1] - furn.at[1], cam[2] - furn.at[2]) > 25))) { if (L.length || furn.defs) buildFurniture(); else { furn.dirty = false; furn.built = 0; } }
    },
  };
  return fx;
}
