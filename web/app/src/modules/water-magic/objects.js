// Adapter between spells and interactables owned by any team.
import { v3, Q, clamp, toVec, saturate } from './util.js';

const asQuat = (r) => {
  if (r == null) return null;
  if (typeof r === 'function') { try { r = r(); } catch { return null; } if (r == null) return null; }
  if (typeof r === 'number') return Q.yaw(r);
  if (r.length === 4) return Q.norm([r[0], r[1], r[2], r[3]]);
  if (r.length === 3) return Q.euler(r[0], r[1], r[2]);
  if (typeof r.w === 'number') return Q.norm([r.x, r.y, r.z, r.w]);
  return null;
};

export const itemPos = (it) => { try { return toVec(it.getPosition ? it.getPosition() : it.position); } catch { return null; } };
const can = (it, a) => !!(it && it.enabled !== false && it.actions && it.actions[a]);

export class Objects {
  constructor(M) { this.M = M; this.I = M.ctx.interact; this.held = new Map(); this.memo = new WeakMap(); this.proxies = new Map(); this.homes = new Map(); this.repairHome = new Set(); this.repairHere = new Set(); this._seen = -1; }
  /** Remember where foreign breakables stood, since some owners restore them there. */
  survey() {
    const reg = this.I.registry || this.I; if (!reg.moving || reg.moving.size === this._seen) return; this._seen = reg.moving.size;
    for (const it of reg.moving) if (it.actions?.repair && !it.magicProp && !this.homes.has(it.id) && !it.state?.broken) { const p = itemPos(it); if (p) this.homes.set(it.id, p.slice()); }
  }
  ownerKey(it) { return it.owner || String(it.id).split('.')[0]; }
  /** Most owners rebuild a broken object where it originally stood; learn the exceptions. */
  mendSpot(it, p) { const given = toVec(it.home || it.state?.home), h = given || this.homes.get(it.id); return h && (given || !this.repairHere.has(this.ownerKey(it))) ? h.slice() : p; }
  mend(it, c) {
    const a = itemPos(it), ok = this.act(it, 'repair', c), b = itemPos(it), h = this.homes.get(it.id), k = this.ownerKey(it);
    if (ok && a && b && h && v3.dist(a, h) > 0.3) { if (v3.dist(b, h) < 0.3) { this.repairHome.add(k); this.repairHere.delete(k); } else if (v3.dist(a, b) < 0.1 && !this.repairHome.has(k)) this.repairHere.add(k); }
    return ok;
  }
  displaced(it, p) { const h = this.homes.get(it.id); return !!h && v3.dist(h, p) > 0.8; }
  get phys() { return this.M.ctx.services.get('physics'); }
  can(it, a) { return can(it, a); }
  act(it, a, c = {}) { return can(it, a) ? this.I.act(it, a, { source: 'player', ...c }) : false; }

  movable(it) { return can(it, 'move') && !it.state?.broken && it.kind !== 'npc' && it.kind !== 'door' && (can(it, 'levitate') || ['book', 'prop', 'breakable', 'container'].includes(it.kind) || it.tags?.includes('levitatable')); }

  /** Best target along a ray with generous aim assist. */
  pick(o, d, max, filter, { assist = 0.12, los = true, score } = {}) {
    let best = null, bs = Infinity;
    const mid = v3.mad(o, d, max / 2);
    for (const { item } of this.I.query(mid, max / 2 + 3, filter)) {
      const p = itemPos(item); if (!p) continue;
      const v = v3.sub(p, o), t = v3.dot(v, d); if (t < 0.1 || t > max) continue;
      const perp = Math.sqrt(Math.max(0, v3.dot(v, v) - t * t)), tol = Math.max(item.radius || 0.5, 0.3) + t * assist;
      if (perp > tol) continue;
      let s = perp / tol + t / max * 0.6 - (perp < (item.radius || 0.5) ? 0.5 : 0);
      if (score) s += score(item, p, t);
      if (s >= bs) continue;
      if (los && !this.M.world.visible(o, p, Math.max(0.5, (item.radius || 0.5) + 0.3))) continue;
      bs = s; best = item;
    }
    return best;
  }
  near(p, r, filter) { return this.I.query(p, r, filter).map((q) => ({ item: q.item, d: q.distance, p: itemPos(q.item) })).filter((q) => q.p); }

  resolve(target) {
    if (!target) return null;
    if (typeof target === 'string') return this.I.get(target) || null;
    if (target.actions) return target;
    if (target.item?.actions) return target.item;
    if (target.magicProp) return target.magicProp.item;
    if (target.id != null && !target.length) return this.I.get(target.id) || null;
    return null;
  }

  bodyOf(it) {
    const ph = this.phys; if (!ph) return null;
    const c = it.body || it.physicsBody || it.rigidBody || it.state?.body || it.userData?.body;
    const b = (c && ph.getBody?.(c)) || ph.findByItem?.(it) || ph.getBody?.(it.id);
    return b || null;
  }
  sizeOf(it) {
    const h = it.halfExtents || it.half || it.shape?.half || it.state?.half || it.state?.halfExtents || this.bodyOf(it)?.shape?.half;
    if (h && h.length === 3) return [h[0], h[1], h[2]];
    const s = it.size || it.state?.size; if (s && s.length === 3) return [s[0] / 2, s[1] / 2, s[2] / 2];
    if (it.kind === 'book') return [0.1, 0.03, 0.13];
    const r = clamp((it.radius || 0.4) * 0.6, 0.08, 1.2); return [r, r, r];
  }
  rotOf(it) {
    const st = it.state || {};
    return asQuat(it.getRotation ?? it.getQuaternion ?? it.quaternion ?? it.rotation ?? st.quaternion ?? st.rotation ?? this.bodyOf(it)?.quaternion ?? it.getYaw ?? it.yaw ?? st.yaw);
  }

  /** Take control of an item. Returns a handle or null. */
  grab(it, spell, source = 'player', owner = null) {
    if (!this.movable(it)) return null;
    const prev = this.held.get(it); if (prev) prev.steal();
    const px = this.proxies.get(it); if (px) { this.phys?.removeBody(px); this.proxies.delete(it); }
    const pos = itemPos(it); if (!pos) return null;
    let q = this.rotOf(it); const known = !!q;
    const body = this.bodyOf(it);
    if (can(it, 'levitate') && !this.act(it, 'levitate', { spell, source })) return null;
    if (body && !it.magicProp && !body.kinematic && !can(it, 'levitate')) this.phys.setKinematic(body, true);
    const memo = this.memo.get(it);
    q ||= memo?.q || Q.id();
    const half = this.sizeOf(it);
    const self = this;
    const sendRot = known || !!memo?.q || it.kind === 'book';
    const h = {
      item: it, pos, q, q0: q, start: pos.slice(), half, radius: Math.max(0.12, Math.hypot(half[0], half[1], half[2])), own: !!it.magicProp, known: known || !!memo?.q, spell, source, owner, alive: true, body, vel: [0, 0, 0], home: memo?.home || pos.slice(), qHome: memo?.qHome || q,
      move(p, rot, extra) {
        if (!h.alive) return;
        if (it.enabled === false || !self.I.get(it.id)) { h.alive = false; self.held.delete(it); owner?.lost?.(h); return; }
        h.pos = [p[0], p[1], p[2]]; if (rot) h.q = rot;
        const c = { position: h.pos.slice(), source, spell, ...extra };
        if (rot) {
          c.tilt = Q.mul(rot, [-h.q0[0], -h.q0[1], -h.q0[2], h.q0[3]]);
          if (sendRot) { c.rotation = rot.slice(); c.quaternion = c.rotation; c.yaw = Q.toYaw(rot); }
        }
        if (h.own) it.actions.move(c); // skip the event bus for per-frame motion of our own props
        else {
          self.act(it, 'move', c);
          if (body && !can(it, 'levitate')) self.phys?.setTransform(body, h.pos, h.q);
        }
      },
      release(vel = [0, 0, 0], { drop = true } = {}) {
        if (!h.alive) return; h.alive = false; self.held.delete(it);
        self.memo.set(it, { q: sendRot ? h.q : null, home: h.home, qHome: h.qHome });
        const had = can(it, 'release');
        if (had) self.act(it, 'release', { velocity: vel.slice(), source, spell });
        if (h.own) return;
        const b = self.bodyOf(it);
        if (b) { if (!had || b.held) self.phys.release(b, vel); else if (b.kinematic && !can(it, 'levitate')) self.phys.release(b, vel); return; }
        if (drop) self._fallbackDrop(h, vel, had);
      },
      steal() { if (!h.alive) return; h.alive = false; self.held.delete(it); self.memo.set(it, { q: sendRot ? h.q : null, home: h.home, qHome: h.qHome }); owner?.lost?.(h); },
    };
    this.held.set(it, h);
    return h;
  }

  /** If an owner neither simulates nor hands the object to physics, drop it ourselves. */
  _fallbackDrop(h, vel, had) {
    const it = h.item, p0 = h.pos.slice(), W = this.M.world;
    const go = () => {
      if (this.held.has(it) || !this.I.get(it.id)) return;
      const p = itemPos(it); if (!p || v3.dist(p, p0) > 0.01 || this.bodyOf(it)) return;
      const gy = W.ground(p, 0.05), rest = clamp(Math.min(h.half[1], h.home[1] - W.ground(h.home, 0.05)), 0.02, 1.5);
      const clearance = isFinite(rest) ? rest : h.half[1];
      if (p[1] - gy < clearance + 0.08) return;
      const ph = this.phys, yaw = Q.toYaw(h.q), sendRot = h.known || it.kind === 'book';
      const put = (q, r) => { const c = { position: q, source: h.source, spell: h.spell }; if (sendRot) { c.rotation = r; c.yaw = Q.toYaw(r); } this.act(it, 'move', c); };
      if (!ph) { put([p[0], gy + clearance, p[2]], Q.yaw(yaw)); return; }
      const half = [Math.min(h.half[0], 0.6), clearance, Math.min(h.half[2], 0.6)];
      const b = ph.addBody({ position: p, rotation: yaw, shape: { type: 'box', half }, velocity: vel, lockRotation: it.kind !== 'book', transient: true, mass: 3,
        onTransform: (q, r) => put(q, r), onSleep: (bb) => { this.proxies.delete(it); if (sendRot) this.memo.set(it, { q: bb.quaternion.slice(), home: h.home, qHome: h.qHome }); ph.removeBody(bb); } });
      this.proxies.set(it, b);
    };
    if (!had) go(); else this.M.effects.add({ dur: 0.3, end: go, tag: 'drop' });
  }
}
