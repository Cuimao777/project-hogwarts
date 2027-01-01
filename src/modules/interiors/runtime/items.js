// Interactable props: flames, levitatable objects, breakables, switches. Registered while their room is resident.
import { m4, clamp, lerp } from '../core/geo.js';

const qYaw = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
const yawOf = (q) => Math.atan2(2 * (q[3] * q[1] + q[0] * q[2]), 1 - 2 * (q[1] * q[1] + q[2] * q[2]));
const UPRIGHT = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];

export function createItems(W, R, ctx) {
  const I = ctx.interact, active = new Set();
  let count = 0;
  const audio = (name, position, volume = 0.6) => ctx.events.emit('audio:play', { name, position, volume });
  const burst = (kind, position, o = {}) => {
    if (ctx.services.get('magic')) ctx.events.emit('fx:burst', { kind, position, ...o });
    else ctx.particles.emit({ position, count: 24, speed: 1.5, life: 1, size: 0.04, sizeEnd: 0, color: o.color || [1, 0.8, 0.5], intensity: 3, gravity: 3, shape: 'spark' });
  };

  function setup(c, it, idx) {
    it.id = `interiors.${c.id}.${idx}`; it.cell = c;
    if (it.type === 'flame') {
      const lit0 = () => (it.manual != null ? it.manual : it.lit != null ? it.lit : Math.max(it.flames[0].min, R.levelOf(c)) > 0.15);
      const apply = () => {
        const f = it.manual != null ? (it.manual ? 1 : 0) : it.lit != null ? (it.lit ? 1 : 0) : null;
        for (const s of it.flames) { s.force = f; R.writeSprite(s); }
        if (it.light) it.light.force = f;
      };
      it.state = { get lit() { return lit0(); }, set lit(v) { it.manual = !!v; apply(); } };
      apply();
      const pos = [it.wx, it.wy, it.wz];
      it.reg = { id: it.id, kind: it.kind, position: pos, radius: it.kind === 'torch' ? 0.45 : 0.3, room: c.S.room?.id || c.id, state: it.state, tags: it.tags,
        actions: { ignite: () => { if (lit0()) return false; it.state.lit = true; audio('ignite', pos, 0.4); }, extinguish: () => { if (!lit0()) return false; it.state.lit = false; ctx.particles.emit({ position: pos, count: 5, speed: 0.1, velocity: [0, 0.4, 0], life: 1.6, size: 0.05, sizeEnd: 0.25, color: [0.4, 0.4, 0.4], alpha: 0.25, alphaEnd: 0, additive: false, shape: 'smoke' }); } } };
      return;
    }
    if (it.type === 'use') {
      const pos = [it.wx, it.wy, it.wz];
      const actions = { use: (cx) => it.fn(cx) };
      for (const [k, f] of Object.entries(it.actions || {})) actions[k] = (cx) => f(cx, it.state, W);
      it.reg = { id: it.id, kind: it.kind, position: pos, radius: it.r, room: c.S.room?.id || c.id, state: it.state, prompt: it.prompt || '使用 Use', tags: it.tags || [], actions };
      return;
    }
    // movable / breakable: position is the centre of the object
    const sz = it.def.size, s = it.s, half = it.def.half ? it.def.half.map((v) => v * s) : [sz[0] * s / 2, sz[1] * s / 2, sz[2] * s / 2];
    it.half = half;
    let q = qYaw(it.wyaw), lift = half[1];
    if (it.upright) { q = qmul(q, UPRIGHT); lift = half[0]; }
    it.home = [it.wx, it.wy + lift, it.wz]; it.q0 = q; it.pos = it.home.slice(); it.q = q.slice(); it.vel = [0, 0, 0]; it.mode = 'rest';
    const inst = { def: it.def, M: new Float32Array(16), tint: it.tint, cell: c, s: [s, s, s] };
    it.inst = [inst];
    const off = m4.compose([0, -half[1], 0]);
    it.sync = (k = 1) => {
      m4.multiply(m4.fromQuat(it.pos, it.q, s * k), m4.compose([0, -half[1] / s, 0]), inst.M); void off;
      if (inst.pool && inst.pool.list[inst.pi] === inst) inst.pool.batch.setMatrix(inst.pi, inst.M);
    };
    it.sync();
    it.state = { held: false };
    const rad = Math.max(0.2, Math.hypot(...half));
    const actions = {
      levitate: () => { if (it.state.broken) return false; it.mode = 'held'; it.state.held = true; active.delete(it); if (it.kind === 'book') audio('book_fly', it.pos, 0.4); },
      move: (e) => { if (!e.position) return false; it.pos[0] = e.position[0]; it.pos[1] = e.position[1]; it.pos[2] = e.position[2]; const r = e.rotation || e.quaternion; if (r && r.length === 4) it.q = [r[0], r[1], r[2], r[3]]; else if (typeof e.yaw === 'number') it.q = qYaw(e.yaw); it.sync(); },
      release: (e) => { it.state.held = false; it.vel = (e.velocity || [0, 0, 0]).slice(0, 3); it.mode = 'fall'; it.pos[1] -= 0.012; active.add(it); it.sync(); },
      repair: () => { if (it.type === 'break' && it.state.broken) { mend(it); return; } goHome(it); },
    };
    if (it.type === 'break') {
      it.state.broken = false;
      actions.break = () => shatter(it);
      actions.use = () => (it.state.broken ? mend(it) : shatter(it));
    }
    it.reg = { id: it.id, kind: it.kind === 'seat' ? 'prop' : it.kind, position: () => it.pos, getRotation: () => it.q, halfExtents: half, home: it.home, radius: rad, room: c.S.room?.id || c.id, state: it.state,
      tags: ['levitatable', it.def.name, ...(it.kind === 'seat' ? ['chair'] : [])], actions, ...(it.type === 'break' ? { prompt: () => (it.state.broken ? '修复 Repair' : '打碎 Break') } : {}) };
  }

  function ground(it, p) { const g = ctx.collision.groundHeight(p[0], p[2], p[1] + 0.05); return isFinite(g) ? Math.max(g, it.cell.S.y - 30) : it.cell.S.y; }
  function goHome(it) { it.from = it.pos.slice(); it.fq = it.q.slice(); it.t = 0; it.mode = 'home'; it.state.held = false; active.add(it); }
  function shatter(it) {
    if (it.state.broken) return false;
    it.state.broken = true; it.state.held = false; it.mode = 'rest'; active.delete(it);
    const gy = ground(it, it.pos), col = it.color || it.tint || [0.7, 0.6, 0.5];
    it.inst[0].hidden = true;
    const sh = W.kit.defs.get('shards');
    it.pos[1] = gy + 0.05;
    if (sh) it.inst[1] = { def: sh, M: m4.compose([it.pos[0], gy, it.pos[2]], Math.random() * 6, clamp(it.half[1] * 5, 0.6, 2)), tint: col, cell: it.cell, s: [1, 1, 1] };
    ctx.particles.emit({ position: [it.pos[0], it.pos[1] + 0.2, it.pos[2]], count: 30, speed: 2.5, life: 0.7, size: 0.025, sizeEnd: 0.01, color: col, intensity: 0.6, additive: 0.2, gravity: 9, shape: 'flake' });
    audio('shatter', it.pos, 0.7); R.dirty = true;
  }
  function mend(it) {
    if (!it.state.broken) return false;
    it.state.broken = false; it.inst.length = 1; it.inst[0].hidden = false;
    it.pos = it.home.slice(); it.q = it.q0.slice(); it.mode = 'grow'; it.t = 0; it.sync(0.05); active.add(it);
    audio('repair', it.pos, 0.6); burst('sparkle', it.pos); R.dirty = true;
  }

  R.hooks.show.push((c, r) => {
    r.rec.items.forEach((it, i) => { if (!it.reg) setup(c, it, i); it.item = I.register(it.reg); count++; });
  });
  R.hooks.hide.push((c, r) => { for (const it of r.rec.items) if (it.item) { if (it.mode === 'held') continue; I.unregister(it.item); it.item = null; count--; } });
  R.hooks.drop.push((c, r) => { for (const it of r.rec.items) { active.delete(it); if (it.item) { I.unregister(it.item); it.item = null; count--; } } });

  function update(dt) {
    if (dt <= 0) return;
    for (const it of active) {
      if (it.mode === 'fall') {
        it.vel[1] -= 9.8 * dt;
        const p = it.pos, nx = p[0] + it.vel[0] * dt, nz = p[2] + it.vel[2] * dt;
        const sp = Math.hypot(it.vel[0], it.vel[2]);
        if (sp > 0.1 && ctx.collision.raycast(p, [it.vel[0] / sp, 0, it.vel[2] / sp], sp * dt + it.half[0], { terrain: false })) { it.vel[0] *= -0.3; it.vel[2] *= -0.3; } else { p[0] = nx; p[2] = nz; }
        const gy = ground(it, p) + it.half[1];
        p[1] += it.vel[1] * dt;
        // settle upright
        const tq = qYaw(yawOf(it.q)); const k = 1 - Math.exp(-8 * dt), sg = tq[1] * it.q[1] + tq[3] * it.q[3] < 0 ? -1 : 1;
        it.q = it.q.map((v, i) => lerp(v, tq[i] * sg, k)); const l = Math.hypot(...it.q) || 1; it.q = it.q.map((v) => v / l);
        if (p[1] <= gy) {
          const hit = -it.vel[1]; p[1] = gy;
          if (it.type === 'break' && hit > 4.5) { shatter(it); continue; }
          if (hit > 2.5) { it.vel = [it.vel[0] * 0.5, hit * 0.25, it.vel[2] * 0.5]; audio(it.kind === 'book' ? 'page' : 'footstep_wood', p, 0.35); }
          else { it.mode = 'rest'; it.q = tq; active.delete(it); }
        }
        it.sync();
      } else if (it.mode === 'home') {
        it.t = Math.min(1, it.t + dt / 1.2); const e = it.t * it.t * (3 - 2 * it.t);
        for (let i = 0; i < 3; i++) it.pos[i] = lerp(it.from[i], it.home[i], e); it.pos[1] += Math.sin(e * Math.PI) * 0.6;
        const sg = it.fq.reduce((a, v, i) => a + v * it.q0[i], 0) < 0 ? -1 : 1; it.q = it.fq.map((v, i) => lerp(v, it.q0[i] * sg, e)); const l = Math.hypot(...it.q) || 1; it.q = it.q.map((v) => v / l);
        if (it.t >= 1) { it.mode = 'rest'; active.delete(it); }
        it.sync();
      } else if (it.mode === 'grow') { it.t = Math.min(1, it.t + dt / 0.6); it.sync(0.05 + 0.95 * (1 - (1 - it.t) ** 3)); if (it.t >= 1) { it.mode = 'rest'; active.delete(it); } }
      else active.delete(it);
    }
  }
  return { update, count: () => count, reset() { for (const c of R.live) for (const it of c.res.rec.items) { if (it.type === 'flame') { it.manual = null; for (const s of it.flames) { s.force = it.lit != null ? +it.lit : null; R.writeSprite(s); } if (it.light) it.light.force = it.lit != null ? +it.lit : null; } } } };
}
