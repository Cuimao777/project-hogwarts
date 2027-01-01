// Shared runtime services: who is walking about, recent magic, time jumps.

export const vec = (v) => {
  if (!v) return null;
  if (typeof v.length === 'number' && v.length >= 3 && typeof v[0] === 'number') return v;
  if (typeof v.x === 'number' && typeof v.y === 'number') return [v.x, v.y, v.z];
  return v.position || v.pos ? vec(v.position || v.pos) : null;
};

export function createShared(ctx) {
  const S = {
    ctx, eye: [0, 0, 0], feet: [0, 0, 0], fwd: [0, 0, -1], speed: 0, vel: [0, 0, 0], onFoot: false, hasPlayer: false,
    npcs: [], spells: [], time: 0, jumped: true, listeners: [], cut: true, particles: 0,
  };
  const prev = [0, 0, 0];
  let lastHour = ctx.world.hour, npcT = 0, first = true;

  S.gameplay = () => { const g = ctx.services.get('gameplay'); return g && !g.placeholder ? g : null; };
  S.toast = (zh, en) => { if (ctx.isCapture) return; try { S.gameplay()?.toast?.([zh, en]); } catch { /* optional */ } };
  S.say = (text, sec = 3.5, who) => { if (ctx.isCapture) return; try { const g = S.gameplay(); if (g?.subtitle) g.subtitle(who && Array.isArray(text) ? { text: text[1], zh: text[0], en: text[1], name: who, seconds: sec } : text, sec); else g?.toast?.(text); } catch { /* optional */ } };
  S.audio = (name, position, volume = 0.6) => ctx.events.emit('audio:play', { name, position: position ? [position[0], position[1], position[2]] : undefined, volume });
  S.burst = (kind, position, color) => { if (ctx.services.has('magic')) ctx.events.emit('fx:burst', { kind, position, color }); };
  S.onJump = (fn) => S.listeners.push(fn);
  S.markJump = () => { S.pendingJump = true; };
  S.resetMotion = () => { first = true; };

  // time-lapses and scrubbing set the clock every frame; only real discontinuities resettle
  ctx.events.on('time:set', () => { S.timeSet = true; });
  ctx.events.on('season:changed', S.markJump);
  ctx.events.on('camera:cut', () => { S.cut = true; });
  const onSpell = (e, type) => {
    if (!e || !e.spell) return;
    const p = vec(e.position) || vec(e.target) || vec(e.origin);
    const src = typeof e.source === 'string' ? e.source : e.source?.id || 'player';
    const rec = { spell: String(e.spell), pos: p ? [p[0], p[1], p[2]] : S.eye.slice(), origin: vec(e.origin), t: ctx.clock.time, player: !/npc|student|staff|^ai$/i.test(src) && e.npcId === undefined && e.caster === undefined, type };
    if (type === 'magic:cast') { S.lastCast = rec; return; }
    S.spells.push(rec); if (S.spells.length > 40) S.spells.shift();
    for (const fn of S.spellFns) fn(rec, e);
  };
  S.spellFns = [];
  S.onSpell = (fn) => S.spellFns.push(fn);
  ctx.events.on('magic:effect', onSpell);
  ctx.events.on('magic:cast', (e) => { onSpell(e, 'magic:cast'); if (!ctx.services.has('magic')) onSpell(e, 'magic:effect'); });

  S.update = (dt) => {
    S.time = ctx.clock.time;
    const cam = ctx.camera;
    let eye = cam.position, feet = null, fwd = cam.forward;
    S.onFoot = false; S.hasPlayer = false;
    const g = S.gameplay();
    const pl = g?.player;
    if (pl && pl.active !== false) {
      const p = vec(pl.position);
      if (p && isFinite(p[0])) {
        S.hasPlayer = true;
        const e = vec(pl.eye);
        if (e) { eye = e; feet = p; S.onFoot = Math.abs(e[1] - p[1]) > 0.5; }
        else if (Math.hypot(p[0] - cam.position[0], p[1] - cam.position[1], p[2] - cam.position[2]) < 0.3) { eye = p; }
        else { feet = p; eye = [p[0], p[1] + 1.6, p[2]]; S.onFoot = true; }
        const f = vec(pl.forward); if (f) fwd = f;
      }
    }
    S.eye[0] = eye[0]; S.eye[1] = eye[1]; S.eye[2] = eye[2];
    if (feet) { S.feet[0] = feet[0]; S.feet[1] = feet[1]; S.feet[2] = feet[2]; } else { S.feet[0] = eye[0]; S.feet[1] = eye[1] - 1.6; S.feet[2] = eye[2]; }
    S.fwd = fwd;
    if (dt > 0) {
      const dx = eye[0] - prev[0], dy = eye[1] - prev[1], dz = eye[2] - prev[2], d = Math.hypot(dx, dy, dz);
      if (first || d > 8) { S.vel[0] = S.vel[1] = S.vel[2] = 0; S.speed = 0; if (d > 8) S.cut = true; }
      else { const k = Math.min(1, dt * 8); S.vel[0] += (dx / dt - S.vel[0]) * k; S.vel[1] += (dy / dt - S.vel[1]) * k; S.vel[2] += (dz / dt - S.vel[2]) * k; S.speed = Math.hypot(S.vel[0], S.vel[2]); }
      prev[0] = eye[0]; prev[1] = eye[1]; prev[2] = eye[2]; first = false;
    }
    const h = ctx.world.hour; let dh = Math.abs(h - lastHour); dh = Math.min(dh, 24 - dh);
    lastHour = h;
    if (S.timeSet) {
      S.timeSet = false;
      const now = ctx.clock.time, streaming = now - (S.lastSet ?? -9) < 0.25 && dh < 0.5;
      S.lastSet = now;
      if (streaming) { S.drift = (S.drift || 0) + dh; if (S.drift > 3) { S.drift = 0; S.pendingJump = true; } }
      else if (dh > 0.01) { S.drift = 0; S.pendingJump = true; }
    } else if (dh > 0.75) S.pendingJump = true;
    if (S.pendingJump || S.jumped) { S.pendingJump = false; S.jumped = false; for (const fn of S.listeners) fn(); }

    npcT -= dt;
    if (npcT <= 0 && dt > 0) {
      npcT = 0.5; S.npcs.length = 0;
      const N = ctx.services.get('npcs');
      if (N?.query && S.watchers && S.eye[2] > -5000) {
        try {
          const l = N.query(S.eye, 18, { visible: true }) || [];
          for (let i = 0; i < l.length && i < 24; i++) {
            let a = l[i]; if (a && typeof a !== 'object') a = N.get?.(a);
            const p = vec(a?.position || a?.pos || a); if (!p || a.hidden) continue;
            S.npcs.push({ x: p[0], y: p[1] + 1.5, z: p[2], id: a.id });
          }
        } catch { /* optional */ }
      }
    }
  };
  S.isNight = () => { const h = ctx.world.hour; return h >= 22 || h < 6; };
  return S;
}

const foreign = (ctx, c) => c.owner !== ctx.id && !c.dynamic && c.type === 'box' && !(typeof c.tag === 'string' && (c.tag.startsWith('shell:') || /door/.test(c.tag)));
/** Is this collider tagged as belonging to `room` (e.g. 'int:keep.G.corr_n', 'halls:entrance_hall')? */
export function ownsTag(c, room) {
  const t = c.tag; if (typeof t !== 'string') return false;
  const k = t.indexOf(':'); if (k < 0 || !t.startsWith(room, k + 1)) return false;
  const e = t[k + 1 + room.length]; return e === undefined || e === '~';
}

/**
 * Find how far the built wall surface lies in front of the plan wall. Returns offset along the normal or null.
 * Neighbouring rooms often extrude their wall colliders through a shared boundary, so the room's own walls win.
 */
export function probeWall(ctx, pos, n, reach = 1.2, back = 0.8, room = null, ownOnly = false) {
  const o = [pos[0] + n[0] * reach, pos[1], pos[2] + n[2] * reach], dir = [-n[0], 0, -n[2]];
  let hit = null;
  if (room) hit = ctx.collision.raycast(o, dir, reach + back, { terrain: false, mask: 1, filter: (c) => ownsTag(c, room) && foreign(ctx, c) && c.max[1] - c.min[1] > 0.6 });
  if (!hit && ownOnly) return null;
  if (!hit) {
    hit = ctx.collision.raycast(o, dir, reach + back, { terrain: false, mask: 1, filter: (c) => foreign(ctx, c) && c.max[1] - c.min[1] > 0.6 });
    // the back of a neighbour's thin wall slab is not our surface
    if (hit && room && typeof hit.collider.tag === 'string' && hit.collider.tag.includes(':') && reach - hit.distance > 0.02 && Math.min(hit.collider.half[0], hit.collider.half[2]) < 0.3) {
      const th = Math.min(hit.collider.half[0], hit.collider.half[2]) * 2, d = reach - hit.distance - th;
      return Math.abs(d) < 0.05 ? 0 : d;
    }
  }
  if (!hit) return null;
  if (hit.normal[0] * n[0] + hit.normal[2] * n[2] < 0.7) return null;
  return reach - hit.distance;
}
