// What the player is looking at, and what E does with it.
import { v3, vec, call, has } from './util.js';
import { doorOwner, stairOwner } from '../../world/ownership.js';
import { ACTIONS, KIND_ACTIONS, splitBi, roomName } from './names.js';

const MAGIC_ONLY = new Set(['levitate', 'move', 'release', 'break', 'repair']);
const REACH = 3.2;

export function createInteraction(G) {
  const { ctx, svc, phys } = G, cam = ctx.camera, I = ctx.interact, P = ctx.plan;
  const st = { target: null, acc: 1, doorState: new Map() };
  ctx.events.on('door:changed', (e) => { if (e && e.id !== undefined) st.doorState.set(e.id, !!e.open); });

  const promptOf = (it, action) => {
    const s0 = it.state || {}, a0 = it.actions || {};
    if (action === 'use' && typeof it.prompt !== 'function') {
      // fixed prompts go stale on toggles
      if (a0.ignite && a0.extinguish && typeof s0.lit === 'boolean' && (!it.prompt || /点燃|点灯|点亮|熄灭|light|extinguish|snuff/i.test(String(it.prompt)))) {
        const k = KIND_ACTIONS[it.tags?.includes('lantern') ? '' : it.kind] || ACTIONS;
        return s0.lit ? k.extinguish : k.ignite;
      }
      if (s0.broken && a0.repair) return ['修复', 'Mend'];
    }
    let pr = it.prompt ?? it.prompts?.[action] ?? it.state?.prompt;
    try { if (typeof pr === 'function') pr = pr(it, action); } catch { pr = null; }
    if (pr && typeof pr === 'object' && !Array.isArray(pr) && pr[action]) pr = pr[action];
    if (pr && (typeof pr === 'string' || Array.isArray(pr) || pr.zh || pr.en)) {
      const s = splitBi(pr);
      // a fixed "open" prompt on an already open door reads wrong
      if (!(action === 'close' && /开|open/i.test(s.join(' ')) && !/关|close|shut/i.test(s.join(' '))) && !(action === 'open' && /^(关|close|shut)/i.test(s[0]))) return s;
    }
    return KIND_ACTIONS[it.kind]?.[action] || ACTIONS[action] || ['互动', action];
  };

  function actionFor(it) {
    const a = it.actions || {}, s = it.state || {};
    if (it.kind === 'npc') return 'inspect';
    if (a.open || a.close) {
      if (s.locked && !s.open) return a.use ? 'use' : a.unlock && !svc.magic.available ? 'unlock' : 'locked';
      if (s.open) return a.close ? 'close' : a.use ? 'use' : null;
      if (a.open) return 'open';
      if (a.use) return 'use';
      return s.open === undefined && a.close ? 'close' : null;
    }
    if (a.use) return 'use';
    if (it.kind === 'seat' && seatOf(it)) return 'sit';
    if (a.unlock && s.locked && !svc.magic.available) return 'unlock';
    for (const k in a) if (!MAGIC_ONLY.has(k) && k !== 'ignite' && k !== 'extinguish' && k !== 'unlock' && ACTIONS[k]) return k;
    // Without a wand, hands can still tend a flame.
    if (!svc.magic.available && (a.ignite || a.extinguish)) {
      if (s.lit) return a.extinguish ? 'extinguish' : null;
      return a.ignite ? 'ignite' : null;
    }
    return null;
  }
  function seatOf(it) {
    const s = it.state?.seat || it.seat;
    if (s && typeof s === 'object' && vec(s)) return s;
    const p = vec(it.getPosition()); if (!p) return null;
    const room = it.room || P.roomAt(p[0], p[1], p[2])?.id;
    let best = null, bd = 0.8;
    if (room) for (const q of svc.interiors.seats(room)) { const v = vec(q); if (!v) continue; const d = Math.hypot(v[0] - p[0], v[2] - p[2]); if (d < bd && Math.abs(v[1] - p[1]) < 1.5) { bd = d; best = q; } }
    return best;
  }
  const usable = (it) => it.playerUsable !== false && !it.tags?.includes('noplayer') && actionFor(it) !== null;

  function occluded(o, p, slack) {
    const d = v3.sub(p, o), L = v3.len(d);
    if (L < slack + 0.2) return false;
    const hit = phys.raycast(o, v3.scale(d, 1 / L), L - slack, { terrain: false });
    return !!hit;
  }

  function findItem(o, f) {
    let best = null, bs = Infinity;
    const near = I.query(o, REACH + 2.5, (it) => it.kind !== 'npc' || !svc.npcs.available ? usable(it) : false);
    for (const { item, distance } of near) {
      const p = vec(item.getPosition()); if (!p) continue;
      const big = item.kind === 'door' || item.kind === 'secret';
      const reach = (item.reach || REACH) + Math.min(item.radius || 0.5, 2.5) * (big || item.kind === 'boat' ? 0.8 : 0.5);
      if (distance > reach) continue;
      const d = v3.sub(p, o), t = v3.dot(d, f);
      if (t < -0.2) continue;
      let perp = v3.len(v3.mad(d, f, -t));
      if (big) { // doors are tall: forgive vertical error
        const q = [d[0] - f[0] * t, (d[1] - f[1] * t) * 0.45, d[2] - f[2] * t]; perp = v3.len(q);
      }
      const tol = Math.max(item.radius || 0.5, big ? 1.0 : 0.35) + 0.12 * t * 0.5;
      if (perp > tol) continue;
      const score = perp / tol + t * 0.15 + (item.kind === 'candle' || item.kind === 'torch' ? 0.5 : 0) + (item.kind === 'door' && item.state?.open ? 0.6 : 0);
      if (score < bs && !occluded(o, p, Math.max(0.5, (item.radius || 0.5) + 0.3))) { bs = score; best = { item, p, distance }; }
    }
    return best;
  }

  function findNpc(o, f) {
    if (!svc.npcs.available) return null;
    const hit = svc.npcs.pick(o, f, 8);
    if (hit !== undefined) return hit && hit.distance > 0.2 && !occluded(o, hit.p, 0.4) ? hit : null;
    let best = null, bs = Infinity;
    for (const n of svc.npcs.query(o, 9)) {
      const h = n.seated ? 1.2 : n.height;
      // closest approach between the view ray and the body axis
      for (const k of [0.45, 0.7, 0.92]) {
        const c = [n.position[0], n.position[1] + h * k, n.position[2]], d = v3.sub(c, o), t = v3.dot(d, f);
        if (t < 0.2 || t > 8) continue;
        const perp = v3.len(v3.mad(d, f, -t)), tol = 0.38 + t * 0.03;
        if (perp > tol) continue;
        const score = perp / tol + t * 0.12;
        if (score < bs) { bs = score; best = { npc: n, p: c, distance: t }; }
      }
    }
    if (best && occluded(o, best.p, 0.4)) return null;
    return best;
  }

  function findBoat(o) {
    if (!svc.boats.available) return null;
    const b = svc.boats.near(o, 6)[0];
    return b && Math.abs(b.position[1] - o[1]) < 4 ? b : null;
  }

  // Plan doors that have a collider but no interactable.
  const solidDoors = P.doors.filter((d) => !['open', 'arch', 'bridge', 'passage'].includes(d.kind));
  function findPlanDoor(o, f) {
    if (!svc.live('interiors') && !svc.live('halls')) return null;
    for (const d of solidDoors) {
      const dx = d.pos[0] - o[0], dz = d.pos[2] - o[2], dy = d.pos[1] + 1.4 - o[1];
      if (Math.abs(dy) > 2.2 || Math.abs(dx) > 5 || Math.abs(dz) > 5) continue;
      const L = Math.hypot(dx, dz);
      if (L > 2.6 + d.width * 0.4) continue;
      const fl = Math.hypot(f[0], f[2]) || 1;
      if (L > 0.8 && (dx * f[0] + dz * f[2]) / (L * fl) < 0.6) continue;
      if (I.query([d.pos[0], d.pos[1] + 1.2, d.pos[2]], 4 + d.width / 2, (it) => it.kind === 'door' || it.kind === 'secret').length) return null;
      const owner = svc.live(doorOwner(d) === 'halls' ? 'halls' : 'interiors');
      if (!owner) return null;
      if (has(owner, 'getDoor')) { const g = call(owner, 'getDoor', d.id); if (!g || !vec(g)) return null; return { door: d, open: !!g.open }; }
      const blocked = !!phys.raycast(o, v3.norm([dx, dy, dz]), L + 1.0, { terrain: false });
      const open = st.doorState.get(d.id);
      if (open === undefined && !blocked) return null;
      if (d.secret && !open) return null;
      return { door: d, open: open ?? !blocked };
    }
    return null;
  }

  // Stairs the plan describes only as an abstract vertical link.
  const links = [];
  for (const s of P.stairs) {
    if (s.hidden) continue;
    s.flights.forEach((fl, i) => {
      const pts = [fl.from, ...(fl.via || []), fl.to];
      let steep = s.kind === 'spiral' || s.kind === 'escalator' || s.kind === 'swivel' || s.kind === 'ladder';
      for (let k = 1; k < pts.length && !steep; k++) { const r = Math.abs(pts[k][1] - pts[k - 1][1]), d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][2] - pts[k - 1][2]); if (r > 1.5 && r / Math.max(d, 0.01) > 1.1) steep = true; }
      if (steep) links.push({ s, i, pts, edge: `${s.id}.${i}` });
    });
  }
  /** Is there real geometry to climb a little way along this link? */
  function climbable(L) {
    const now = ctx.clock.realTime;
    if (L.checked !== undefined && (L.ver === phys.C.version || now - L.t < 10)) return L.checked;
    const first = L.pts[0], last = L.pts[L.pts.length - 1], a = first[1] < last[1] ? first : last;
    // Look for a run of walkable surfaces at staggered heights around the foot of the stair.
    const levels = new Set(); let tagged = false;
    const R = 8;
    // Analytic surfaces (helical stairs) leave no colliders behind: probe for a rising run.
    if (phys.C.groundProviders.length) {
      const lv = new Set();
      for (let r = 1; r <= 7; r += 1.5) for (let k = 0; k < 12; k++) {
        const an = (k / 12) * 6.2832, y = phys.providedAt(a[0] + Math.cos(an) * r, a[2] + Math.sin(an) * r, a[1] + 4) - a[1];
        if (y > 0.4) lv.add(Math.round(y / 0.5));
      }
      if (lv.size >= 4) tagged = true;
    }
    if (!tagged)
    for (const c of phys.C.query([a[0] - R, a[1] + 0.1, a[2] - R], [a[0] + R, a[1] + 5, a[2] + R], phys.SOLID, [])) {
      if (phys.isShell(c) || !c.walkable) continue;
      const tag = String(c.tag || '') + String(c.stairId || c.userData?.stairId || c.userData?.stair || '');
      if (tag.includes(L.s.id) || (L.s.key && tag.includes(L.s.key))) { tagged = true; break; }
      if (c.type === 'ramp' && c.half[1] > 0.4) { tagged = true; break; }
      if (/stair|step|tread|spiral|ladder/i.test(tag)) { tagged = true; break; }
      const top = c.max[1] - a[1];
      if (top > 0.1 && top < 4.5 && c.max[0] - c.min[0] < 5 && c.max[2] - c.min[2] < 5) levels.add(Math.round(top / 0.2));
    }
    L.checked = tagged || levels.size >= 6; L.ver = phys.C.version; L.t = now;
    return L.checked;
  }
  function built(L) {
    if (L.built === undefined || ctx.clock.realTime - L.builtT > 5) {
      const fl = L.s.flights[L.i], id = (x) => { const r = P.room(x); return r?.virtual && r.parent ? r.parent : x; };
      L.built = [fl.a, fl.b, L.s.a, L.s.b].some((x) => x && svc.interiors.isBuilt(id(x))); L.builtT = ctx.clock.realTime;
    }
    return L.built;
  }
  function findLink(feet) {
    if (!G.settings.stairAssist) return null;
    // A live interior fabric builds real stairs and may have moved them away from the plan's endpoints.
    const core = !!svc.live('interiors'), halls = !!svc.live('halls');
    let best = null, bd = 2.6;
    for (const L of links) for (const end of [0, 1]) {
      if ((stairOwner(L.s) === 'core' ? core : halls) && built(L)) continue;
      const a = end ? L.pts[L.pts.length - 1] : L.pts[0];
      if (Math.abs(a[1] - feet[1]) > 1.5) continue;
      const d = Math.hypot(a[0] - feet[0], a[2] - feet[2]);
      if (d < bd) {
        const e = ctx.nav.getEdge(L.edge);
        if (e && !ctx.nav.passable(e, end ? e.b : e.a, { allowSecret: true })) continue;
        if (climbable(L)) continue;
        bd = d; best = { L, end, e };
      }
    }
    return best;
  }

  // Furniture that only exists as a seat record: offered when looking down at it from close by.
  let seatRoom = null, seatList = [];
  function findSeat(o, f) {
    if (f[1] > -0.3) return null;
    const feet = G.walker.body.position, r = P.roomAt(o[0], o[1], o[2]);
    if (!r) return null;
    if (seatRoom !== r.id) { seatRoom = r.id; seatList = svc.interiors.seats(r.id).filter((s) => s && /^(chair|sofa|armchair|bench|stool|couch|throne)$/.test(s.kind || 'chair')).map((s) => ({ ...s, pos: vec(s) })).filter((s) => s.pos); }
    let best = null, bs = 0.45;
    for (const s of seatList) {
      const dx = s.pos[0] - o[0], dz = s.pos[2] - o[2];
      if (dx * dx + dz * dz > 5 || Math.abs(s.pos[1] - feet[1]) > 0.8) continue;
      const d = [dx, s.pos[1] + (s.height ?? 0.45) - o[1], dz], t = v3.dot(d, f);
      if (t < 0.3 || t > 2.6) continue;
      const perp = v3.len(v3.mad(d, f, -t));
      if (perp < bs) { bs = perp; best = s; }
    }
    if (best && svc.npcs.query(best.pos, 0.6).length) return null;
    return best;
  }

  function scan() {
    const Wk = G.walker, o = cam.position, f = cam.forward;
    if (Wk.state === 'boat') return { type: 'leave', label: ['离船', 'Leave boat'] };
    if (Wk.state === 'follow') return { type: 'unfollow', label: ['停止跟随', 'Stop following'] };
    if (Wk.state === 'ride') return null;
    if (Wk.state === 'sit') return { type: 'stand', label: ['起身', 'Stand up'] };
    const it = findItem(o, f), npc = findNpc(o, f);
    if (npc && (!it || npc.distance < it.distance + 0.3 || it.item.kind === 'npc')) return npcTarget(npc.npc, it?.item.kind === 'npc' ? it.item : null);
    if (it) {
      const action = actionFor(it.item);
      if (action === 'inspect') {
        const id = it.item.npcId ?? it.item.npc ?? it.item.state?.npcId ?? it.item.state?.id;
        const n = (id !== undefined && svc.npcs.get(id)) || svc.npcs.nearest(it.p);
        if (n) return npcTarget(n, it.item);
        if (!it.item.actions.use) return null;
        return { type: 'item', item: it.item, action: 'use', label: promptOf(it.item, 'use'), point: it.p };
      }
      if (it.item.kind === 'boat') { const id = it.item.boatId ?? it.item.state?.boatId; if (id !== undefined && svc.boats.get(id)) return { type: 'boat', id, label: ['上船', 'Board boat'] }; }
      return { type: 'item', item: it.item, action, label: action === 'locked' ? ['锁住了', 'Locked'] : promptOf(it.item, action), point: it.p };
    }
    const b = findBoat(o);
    if (b) return { type: 'boat', id: b.id, label: ['上船', 'Board boat'] };
    if (Wk.state !== 'walk') return null;
    const seat = findSeat(o, f);
    if (seat) return { type: 'sit', seat, label: ACTIONS.sit };
    const d = findPlanDoor(o, f);
    if (d) return { type: 'door', door: d.door, open: d.open, label: d.open ? KIND_ACTIONS.door.close : KIND_ACTIONS.door.open };
    const l = findLink(Wk.body.position);
    if (l) {
      const pts = l.end ? l.L.pts.slice().reverse() : l.L.pts;
      const upw = pts[pts.length - 1][1] > pts[0][1];
      const dest = P.room(l.e ? ctx.nav.getNode(l.end ? l.e.a : l.e.b)?.room : null);
      const dn = dest?.named ? roomName(dest) : null;
      return { type: 'link', pts, link: l, label: [(upw ? '上楼' : '下楼') + (dn ? ' · ' + dn[0] : ''), (upw ? 'Ascend' : 'Descend') + (dn ? ' · ' + (dn[1] || dn[0]) : '')] };
    }
    return null;
  }
  function npcTarget(n, item) {
    const nm = n.nameZh || n.name;
    if (G.inspected !== null && G.inspected === n.id) return { type: 'npc', npc: n, item, label: ['跟随', 'Follow'] };
    return { type: 'npc', npc: n, item, label: [nm ? `攀谈 ${nm}` : '攀谈', n.name || nm ? `Talk to ${n.name || nm}` : 'Talk'] };
  }

  function act(t = st.target) {
    if (!t) return false;
    const Wk = G.walker;
    st.acc = 1;
    switch (t.type) {
      case 'leave': Wk.disembark(); return true;
      case 'unfollow': Wk.unfollow(); return true;
      case 'boat': return Wk.board(t.id);
      case 'stand': Wk.stand(); return true;
      case 'sit': return Wk.sit(t.seat);
      case 'npc':
        if (G.inspected !== null && G.inspected === t.npc.id) return Wk.startFollow(t.npc.id);
        try { if (ctx.services.get('voice')?.talk?.(t.npc.id)) return true; } catch (e) { console.warn('[gameplay] voice', e); }
        G.inspect(t.npc.id);
        if (t.item?.actions.use && !svc.listened('gameplay:inspect')) I.act(t.item, 'use', { source: 'player', position: Wk.body.position.slice() });
        ctx.events.emit('gameplay:inspect', { id: t.npc.id });
        return true;
      case 'door': {
        const open = !t.open;
        st.doorState.delete(t.door.id);
        ctx.events.emit(open ? 'door:open' : 'door:close', { id: t.door.id, source: 'player' });
        if (!st.doorState.has(t.door.id) && !svc.interiors.setDoor(t.door.id, open)) { st.doorState.set(t.door.id, !open); G.toast(['纹丝不动', 'It will not budge']); return false; }
        if (!st.doorState.has(t.door.id)) st.doorState.set(t.door.id, open);
        return true;
      }
      case 'link': {
        let pts = t.pts;
        const e = t.link.e;
        if (e && t.link.L.s.moving) { const n = ctx.nav.getNode(t.link.end ? e.a : e.b); if (n) pts = [pts[0], n.pos]; }
        const end = pts[pts.length - 1];
        const rise = Math.abs(end[1] - pts[0][1]);
        if (rise > 14) { G.fadeThrough(() => Wk.place(end, Wk.yaw, 0)); svc.audio.play('footstep_stone', { volume: 0.6, self: true }); }
        else Wk.startRide(pts, t.link.L.s.kind === 'wooden' ? 'wood' : 'stone');
        return true;
      }
      case 'item': {
        const it = t.item, c = { source: 'player', point: t.point, position: Wk.body.position.slice(), origin: cam.position.slice(), dir: cam.forward, instigator: 'player' };
        if (t.action === 'locked') {
          let ok = false;
          if (it.actions.open) ok = I.act(it, 'open', c);
          if (!ok) { svc.audio.play('door_locked', { position: t.point, derived: true }); G.toast(svc.magic.available ? ['锁得很紧，也许需要一个咒语', 'Locked fast. A spell might help'] : ['锁得很紧', 'Locked fast']); }
          return ok;
        }
        if (it.kind === 'seat' && (t.action === 'use' || t.action === 'sit')) {
          const seat = seatOf(it);
          if (it.actions[t.action] && !I.act(it, t.action, c)) return false;
          if (seat && G.walker.state === 'walk') return Wk.sit({ ...seat, pos: vec(seat) });
          return true;
        }
        const ok = I.act(it, t.action, c);
        if (!ok && (it.kind === 'door' || it.kind === 'secret')) { svc.audio.play('door_locked', { position: t.point, derived: true }); G.toast(['纹丝不动', 'It will not budge']); }
        return ok;
      }
    }
    return false;
  }

  return {
    get target() { return st.target; },
    update(dt) {
      st.acc += dt;
      if (st.acc < 0.08) return;
      st.acc = 0;
      try { st.target = scan(); } catch (e) { st.target = null; if (!st.warned) { st.warned = true; console.warn('[gameplay] interaction scan failed:', e); } }
    },
    refresh() { st.acc = 1; this.update(0); return st.target; },
    clear() { st.target = null; st.acc = 1; },
    act, actionFor,
  };
}
