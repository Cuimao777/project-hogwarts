// Tolerant adapters over services owned by other teams. Every service may be absent or shaped unexpectedly.
import { call, has, prop, val, vec, dir3, toArray, fmtHour, pretty } from './util.js';
import { SPELLS } from './names.js';
import { roomOwner } from '../../world/ownership.js';

const idOf = (o) => (o !== null && typeof o === 'object' ? (o.id ?? o.uid ?? o.key ?? o.index ?? o.name) : o);

function listIds(svc, ...args) {
  let raw = call(svc, 'list', ...args);
  if (raw === undefined) raw = val(svc, 'all', 'items', 'entries');
  if (raw instanceof Map) return [...raw.keys()];
  if (raw && typeof raw === 'object' && !Array.isArray(raw) && !(raw instanceof Set) && typeof raw[Symbol.iterator] !== 'function' && !Array.isArray(raw.items)) {
    return Object.entries(raw).map(([k, v]) => (v && typeof v === 'object' && v.id !== undefined ? v.id : k));
  }
  return toArray(raw).map(idOf).filter((x) => x !== undefined && x !== null);
}

function forwardOf(o) {
  const f = dir3(prop(o, 'forward', 'fwd', 'dir', 'direction', 'facing'));
  if (f) return f;
  const yaw = prop(o, 'yaw', 'heading');
  if (typeof yaw === 'number') return [Math.sin(yaw), 0, Math.cos(yaw)];
  return dir3(prop(o, 'velocity', 'vel'));
}

export function createServices(ctx) {
  const S = (n) => ctx.services.get(n);
  const live = (n) => { const s = S(n); return s && !s.placeholder ? s : undefined; };
  const bus = ctx.engine.events;
  /** Does anyone other than gameplay listen to this event? */
  const listened = (type) => {
    const i = type.indexOf(':');
    for (const k of [type, i > 0 ? type.slice(0, i) + ':*' : null]) {
      const set = k && bus.map?.get(k);
      if (set) for (const h of set) if (!String(h.owner).includes('gameplay')) return true;
    }
    return false;
  };

  // ------------------------------------------------------------------ water
  const level0 = ctx.plan.waterLevel ?? 0;
  const H = ctx.plan.harbour;
  const inHarbour = (x, y, z) => {
    if (!H || y > 20 || y < -12) return false;
    if (Math.abs(x - H.basin.center[0]) > 130 || Math.abs(z - H.basin.center[1]) > 130) return false;
    if (Math.hypot(x - H.basin.center[0], z - H.basin.center[1]) < H.basin.radius + 2) return true;
    return ctx.plan.geom.polylineNearest(x, z, H.tunnel.path).d < H.tunnel.width / 2 + 1.5;
  };
  const water = {
    get level() { const l = val(S('water'), 'level'); return typeof l === 'number' ? l : level0; },
    height(x, z) { const h = call(S('water'), 'heightAt', x, z); return isFinite(h) && h !== null ? h : this.level; },
    depth(x, z) {
      const d = call(S('water'), 'depthAt', x, z);
      return typeof d === 'number' && isFinite(d) ? d : Math.max(0, this.level - ctx.terrain.heightAt(x, z));
    },
    inHarbour,
    /** Water column at a point: {surface, bed} or null when there is no open water. */
    column(x, y, z) {
      const t = ctx.terrain.heightAt(x, z);
      if (inHarbour(x, y, z) && y < t + 1) {
        const w = S('water'), inside = call(w, 'inHarbour', x, z);
        if (inside === false) return null;
        const d = inside ? call(w, 'depthAt', x, z) : null;
        return { surface: this.height(x, z), bed: typeof d === 'number' && d > 0 ? this.level - d : H.basin.floorY ?? -5, harbour: true };
      }
      if (t >= this.level + 0.3) return null;
      const room = ctx.plan.roomAt(x, y, z);
      if (room && !room.outdoor) return null;
      const surface = this.height(x, z);
      if (surface <= t) return null;
      return { surface, bed: t, harbour: false };
    },
    underwater(p) {
      const room = ctx.plan.roomAt(p[0], p[1], p[2]);
      if (room && !room.outdoor) return false;
      const w = S('water');
      if (inHarbour(p[0], p[1], p[2]) && !has(w, 'inHarbour')) return p[1] < this.height(p[0], p[2]);
      const r = call(w, 'isUnderwater', p);
      if (typeof r === 'boolean') return r;
      return p[1] < this.height(p[0], p[2]) && ctx.terrain.heightAt(p[0], p[2]) < this.level;
    },
    disturb(position, radius = 1, strength = 0.5) {
      const w = S('water');
      if (has(w, 'disturb')) call(w, 'disturb', { position, radius, strength });
      else ctx.events.emit('water:disturb', { position, radius, strength });
    },
    /** Visual splash; gameplay voices its own. */
    splash(position, radius = 1.2, strength = 0.6) {
      const w = S('water');
      if (has(w, 'splash')) call(w, 'splash', { position, radius, strength, sound: false, source: 'player' });
      else { this.disturb(position, radius, strength); ctx.events.emit('water:splash', { position, radius, strength, sound: false, source: 'player' }); }
    },
    wake(follow, size = 0.5, strength = 0.5) { const w = call(S('water'), 'addWake', { follow, size, strength }); return w && typeof w === 'object' ? w : null; },
  };

  // ------------------------------------------------------------------ interiors
  const owner = (id) => ({ halls: 'halls', enchanted: 'requirement' })[roomOwner(String(id))] || 'interiors';
  const interiors = {
    svcFor(id) { return [S(owner(id)), S('interiors'), S('halls')].filter(Boolean); },
    isBuilt(id) {
      for (const s of this.svcFor(id)) if (call(s, 'isBuilt', id) === true) return true;
      return false;
    },
    /** True when some team has declared whether this room exists. */
    known(id) { return has(live(owner(id)), 'isBuilt') || has(live('interiors'), 'isBuilt'); },
    view(id) { const v = call(live(owner(id)), 'getView', id); const p = vec(v?.position), t = vec(v?.target); return p && t ? { position: p, target: t, fov: v.fov || 65, interior: true } : null; },
    seats(id) {
      for (const s of this.svcFor(id)) { const l = toArray(call(s, 'getSeats', id)); if (l.length) return l; }
      return [];
    },
    spawns(id) {
      for (const s of this.svcFor(id)) {
        const l = toArray(call(s, 'getSpawnPoints', id)).map((p) => ({ pos: vec(p), yaw: typeof p?.yaw === 'number' ? p.yaw : undefined })).filter((p) => p.pos);
        if (l.length) return l;
      }
      return [];
    },
    setDoor(id, open) {
      for (const s of [S('interiors'), S('halls')]) if (s && !s.placeholder && has(s, 'setDoor') && call(s, 'setDoor', id, open) !== false) return true;
      return false;
    },
  };

  // ------------------------------------------------------------------ npcs
  const normNpc = (o, idHint) => {
    if (o === undefined || o === null) return null;
    if (typeof o !== 'object') { idHint = o; o = call(S('npcs'), 'get', o); if (!o) return null; }
    if (o.npc && typeof o.npc === 'object') o = o.npc;
    else if (o.agent && typeof o.agent === 'object' && !vec(o)) o = o.agent;
    else if (o.item && typeof o.item === 'object' && !vec(o)) o = o.item;
    const position = vec(o);
    if (!position) return null;
    return {
      id: o.id ?? idHint ?? o.index, raw: o, position, forward: forwardOf(o) || [0, 0, 1],
      name: o.name || o.fullName || [o.firstName, o.lastName].filter(Boolean).join(' ') || '',
      nameZh: o.nameZh || o.name_zh || o.zh || '',
      house: typeof o.house === 'string' ? o.house.toLowerCase() : o.house?.id || null,
      year: o.year ?? o.grade, role: o.role || o.archetype || '', state: o.state ?? o.activity ?? o.anim ?? '',
      goal: o.goalZh ? { zh: o.goalZh, en: o.goalEn || (typeof o.goal === 'string' ? o.goal.split(' | ').pop() : '') } : typeof o.goal === 'string' && typeof o.goalEn === 'string' && o.goal.includes(' | ') ? { zh: o.goal.slice(0, o.goal.indexOf(' | ')), en: o.goalEn } : o.goal ?? o.intent ?? o.objective ?? o.destination ?? '',
      room: o.room ?? o.place ?? o.location ?? null, title: typeof o.title === 'string' ? o.title : '', hidden: !!o.hidden,
      path: o.path, height: o.height || o.appearance?.height || 1.65, seated: !!o.seated,
    };
  };
  const npcs = {
    get available() { return !!S('npcs'); },
    count() {
      const s = S('npcs'); if (!s) return null;
      const c = val(s, 'count', 'population');
      return typeof c === 'number' ? c : null;
    },
    get(id) { return normNpc(call(S('npcs'), 'get', id), id); },
    query(pos, r) {
      const s = S('npcs'); if (!s) return [];
      let raw;
      if (has(s, 'query')) raw = call(s, 'query', pos, r);
      else if (has(s, 'list')) raw = call(s, 'list');
      const out = [];
      for (const o of toArray(raw)) {
        const n = normNpc(o); if (!n || n.hidden) continue;
        n.distance = Math.hypot(n.position[0] - pos[0], n.position[1] - pos[1], n.position[2] - pos[2]);
        if (n.distance <= r) out.push(n);
      }
      return out.sort((a, b) => a.distance - b.distance);
    },
    /** Ray pick through the service when it offers one. undefined = unsupported. */
    pick(o, d, max) {
      const s = S('npcs'); if (!has(s, 'pick')) return undefined;
      const r = call(s, 'pick', o, d, max); if (r === undefined) return undefined;
      const n = normNpc(r); if (!n) return null;
      return { npc: n, p: vec(r.point) || [n.position[0], n.position[1] + 1.2, n.position[2]], distance: typeof r.distance === 'number' ? r.distance : Math.hypot(n.position[0] - o[0], n.position[1] - o[1], n.position[2] - o[2]) };
    },
    nearest(pos) {
      const s = S('npcs'); if (!s) return null;
      return normNpc(call(s, 'nearest', pos)) || this.query(pos, 200)[0] || null;
    },
    get canSetPopulation() { return has(S('npcs'), 'setPopulation'); },
    setPopulation(n) { return call(S('npcs'), 'setPopulation', n); },
    schedule(id) {
      const s = S('npcs');
      let raw = call(s, 'getSchedule', id);
      if (raw === undefined || raw === null) raw = prop(call(s, 'get', id), 'schedule', 'timetable');
      return normSchedule(raw, ctx.world.weekday);
    },
    path(n) {
      const p = n?.path; if (!p) return null;
      const pts = toArray(Array.isArray(p) ? p : p.points || p.path || p.waypoints).map((q) => (typeof q === 'string' ? ctx.nav.getNode(q)?.pos : vec(q))).filter(Boolean);
      return pts.length ? pts : null;
    },
  };

  // ------------------------------------------------------------------ owls
  const normOwl = (o, id) => {
    if (!o) return null;
    const position = vec(o); if (!position) return null;
    const velocity = vec(prop(o, 'velocity', 'vel')) || (typeof o.vx === 'number' ? [o.vx, o.vy || 0, o.vz || 0] : [0, 0, 0]);
    return { id: o.id ?? id, raw: o, position, velocity, forward: forwardOf(o) || [0, 0, -1], state: o.state ?? '', carrying: o.carrying, name: o.name || '', nameZh: o.nameZh || '', species: o.species || (o.kind !== 'owl' && o.kind) || o.breed || '', speciesZh: o.speciesZh || '', flying: typeof o.flying === 'boolean' ? o.flying : undefined, size: typeof o.size === 'number' ? o.size : 1, room: o.room || null };
  };
  const owls = {
    get available() { return !!S('owls'); },
    list() { return listIds(S('owls')); },
    get(id) { return normOwl(call(S('owls'), 'get', id), id); },
    get canPossess() { const s = S('owls'); return has(s, 'possess') && has(s, 'steer'); },
    possess(id) { const s = S('owls'); if (!has(s, 'possess')) return false; try { return s.possess(id) !== false; } catch (e) { console.warn('[gameplay] owls.possess failed:', e?.message); return false; } },
    release(id) { call(S('owls'), 'release', id); },
    steer(id, o) { call(S('owls'), 'steer', id, o); },
  };

  // ------------------------------------------------------------------ boats
  const normBoat = (o, id) => {
    if (!o) return null;
    const position = vec(o); if (!position) return null;
    const f = forwardOf(o) || [0, 0, 1];
    const fl = Math.hypot(f[0], f[2]) || 1, forward = [f[0] / fl, 0, f[2] / fl];
    const velocity = vec(prop(o, 'velocity', 'vel')) || (typeof o.speed === 'number' ? [forward[0] * o.speed, 0, forward[2] * o.speed] : [0, 0, 0]);
    return {
      id: o.id ?? id, raw: o, position, forward, yaw: Math.atan2(forward[0], forward[2]), velocity,
      seat: vec(o.seat) || [position[0], position[1] + 0.4, position[2]],
      view: vec(o.view) || vec(o.eye),
      bow: vec(o.bow) || [position[0] + forward[0] * 2, position[1] + 0.5, position[2] + forward[2] * 2],
      up: dir3(o.up), roll: typeof o.roll === 'number' ? o.roll : 0, pitch: typeof o.pitch === 'number' ? o.pitch : 0,
    };
  };
  const boats = {
    get available() { return !!S('boats'); },
    list() { return listIds(S('boats')); },
    get(id) {
      const s = S('boats'); if (!s) return null;
      let o = call(s, 'getPose', id) ?? call(s, 'get', id);
      if (!o) o = toArray(call(s, 'list')).find((b) => b && typeof b === 'object' && idOf(b) === id);
      return normBoat(o, id);
    },
    near(pos, r) {
      const out = [];
      for (const id of this.list()) {
        const b = this.get(id); if (!b) continue;
        b.id = id;
        b.distance = Math.hypot(b.position[0] - pos[0], (b.position[1] - pos[1]) * 0.5, b.position[2] - pos[2]);
        if (b.distance <= r) out.push(b);
      }
      return out.sort((a, b) => a.distance - b.distance);
    },
    get canSteer() { return has(S('boats'), 'steer'); },
    board(id) {
      const s = S('boats'); if (!s) return false;
      if (!has(s, 'board')) return true;
      try { const r = s.board(id); return r !== false; } catch (e) { console.warn('[gameplay] boats.board failed:', e?.message); return false; }
    },
    leave(id) { call(S('boats'), 'leave', id); },
    steer(id, throttle, turn) { call(S('boats'), 'steer', id, { throttle, turn }); },
    launch(route, opts) { const r = call(S('boats'), 'launch', route, opts); return r === undefined || r === null || r === false ? null : idOf(r); },
  };

  // ------------------------------------------------------------------ magic
  let lastSpell = null, magicOn = null, magicSvc = null;
  const spellId = (s) => (s && typeof s === 'object' ? s.id ?? s.key ?? s.spell ?? s.name : s);
  ctx.events.on('magic:*', (e, type) => {
    if (/select|chang|cycl|switch|active|current|:spell$/i.test(type)) { const id = spellId(e?.spell ?? e?.selected ?? e?.id ?? e?.current); if (typeof id === 'string') lastSpell = id; }
  });
  ctx.events.on('magic:effect', (e) => { if (typeof e?.spell === 'string' && (e.source === undefined || e.source === 'player') && !lastSpell) lastSpell = e.spell; });
  const magic = {
    get available() { return !!S('magic'); },
    get enabled() { return !!magicOn; },
    setEnabled(on) {
      const s = S('magic'); if (!s) return;
      if (s === magicSvc && on === magicOn) return;
      magicSvc = s; magicOn = on;
      call(s, 'setEnabled', on);
    },
    spells() {
      const raw = val(S('magic'), 'spells', 'listSpells', 'list');
      if (!raw) return Object.keys(SPELLS);
      if (raw instanceof Map) return [...raw.keys()];
      if (Array.isArray(raw)) return raw.map(spellId).filter((x) => typeof x === 'string');
      if (typeof raw === 'object') return Object.keys(raw);
      return Object.keys(SPELLS);
    },
    selected() {
      const s = S('magic'); if (!s) return null;
      let v = val(s, 'selected', 'current', 'selectedSpell', 'currentSpell', 'activeSpell', 'spell', 'selection', 'active', 'getSelected', 'getCurrent', 'getSpell', 'getActive');
      if (typeof v === 'number') v = this.spells()[v];
      v = spellId(v);
      return typeof v === 'string' ? v : lastSpell;
    },
    info(id) {
      const raw = val(S('magic'), 'spells');
      const d = raw instanceof Map ? raw.get(id) : Array.isArray(raw) ? raw.find((x) => spellId(x) === id) : raw?.[id];
      return d && typeof d === 'object' ? d : null;
    },
    label(id) {
      const d = this.info(id);
      if (d && (d.zh || d.nameZh)) return [d.zh || d.nameZh, d.en || d.nameEn || d.name || pretty(id)];
      if (SPELLS[id]) return SPELLS[id];
      if (d) return [d.label || d.name || pretty(id), ''];
      return [pretty(id), ''];
    },
    key(id) { const d = this.info(id), k = d && (d.hotkey || d.key); return typeof k === 'string' && k !== id ? k.replace(/Key|Digit/, '') : ''; },
    controls() { const c = val(S('magic'), 'controls'); return Array.isArray(c) ? c.filter((x) => x && x.key && (x.zh || x.en)) : []; },
    get carrying() { return !!prop(S('magic'), 'carrying'); },
    get canSelect() { return has(S('magic'), 'select'); },
    select(id) { call(S('magic'), 'select', id); lastSpell = id; },
    cycle(d) {
      const s = S('magic');
      if (has(s, 'cycle')) { const r = call(s, 'cycle', d); if (typeof r === 'string') return (lastSpell = r); }
      const l = this.spells(); if (!l.length || !this.canSelect) return null;
      const i = l.indexOf(this.selected());
      const id = l[(((i < 0 ? 0 : i + d) % l.length) + l.length) % l.length];
      this.select(id); return id;
    },
  };

  // ------------------------------------------------------------------ audio
  const audio = {
    get available() { return !!S('audio'); },
    play(name, o = {}) { const a = S('audio'); if (a) call(a, 'play', name, o); },
    set(k, v) { call(S('audio'), 'setParam', k, v); },
    svc: () => S('audio'),
  };

  return { get: S, live, listened, water, interiors, npcs, owls, boats, magic, audio };
}

// ---------------------------------------------------------------- schedule normalisation
function hourOf(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return v > 36 && v <= 1440 ? v / 60 : v;
  const m = /(\d{1,2}):(\d{2})/.exec(String(v));
  if (m) return +m[1] + m[2] / 60;
  const n = parseFloat(v);
  return isFinite(n) ? n : null;
}
export function textOf(v, depth = 0) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (depth > 2) return '';
  if (Array.isArray(v)) return v.map((x) => textOf(x, depth + 1)).filter(Boolean).join(' ');
  if (typeof v === 'object') {
    if (v.zh || v.en) return v;
    for (const k of ['label', 'text', 'description', 'desc', 'title', 'name', 'summary', 'activity', 'subject', 'action', 'kind', 'type', 'what', 'state', 'goal', 'task', 'id']) {
      const t = textOf(v[k], depth + 1); if (t) return t;
    }
  }
  return '';
}
export function placeOf(v) {
  if (!v || typeof v !== 'object') return null;
  for (const k of ['room', 'place', 'location', 'where', 'target', 'destination', 'dest', 'to', 'at', 'node', 'venue']) {
    const p = v[k];
    if (typeof p === 'string') return p;
    if (p && typeof p === 'object' && typeof (p.room || p.id) === 'string') return p.room || p.id;
  }
  return null;
}

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export function normSchedule(raw, weekday = 0) {
  if (!raw) return [];
  if (typeof raw === 'string') return [{ start: null, end: null, time: '', what: raw, where: null }];
  if (!Array.isArray(raw) && typeof raw === 'object' && !(raw instanceof Map)) {
    const inner = raw.today ?? raw.entries ?? raw.items ?? raw.slots ?? raw.blocks ?? raw.schedule ?? raw.events ?? raw.lessons ?? raw.periods ?? raw.timetable ?? raw.list;
    if (inner) raw = inner;
    else if (raw.days || raw.week) raw = raw.days || raw.week;
    if (!Array.isArray(raw) && typeof raw === 'object') {
      const d = raw[DAYS[weekday]] ?? raw[DAYS[weekday].slice(0, 3)] ?? raw[weekday] ?? (weekday >= 5 ? raw.weekend : raw.weekday ?? raw.weekdays);
      if (d) raw = d;
      else raw = Object.entries(raw).map(([k, v]) => (typeof v === 'object' && v ? { start: k, ...v } : { start: k, what: v }));
    }
  }
  let list = toArray(raw);
  // week-shaped: array of 7 arrays
  if (list.length && (Array.isArray(list[0]) && list[0].length && typeof list[0][0] === 'object' || (list[0] && (list[0].entries || list[0].slots || list[0].blocks)))) {
    const d = list[weekday % list.length];
    list = toArray(Array.isArray(d) ? d : d?.entries || d?.slots || d?.blocks);
  }
  const out = [];
  for (const e of list) {
    if (e === null || e === undefined) continue;
    if (typeof e === 'string') {
      const m = /^(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\s*(.*)$/.exec(e);
      out.push(m ? { start: hourOf(m[1]), end: hourOf(m[2]), what: m[3], where: null } : { start: null, end: null, what: e, where: null });
      continue;
    }
    if (Array.isArray(e)) { out.push({ start: hourOf(e[0]), end: typeof e[1] === 'number' || /^\d/.test(e[1]) ? hourOf(e[1]) : null, what: textOf(e.find((x, i) => i > 0 && typeof x === 'string' && !/^\d/.test(x)) ?? e[e.length - 1]), where: typeof e[3] === 'string' ? e[3] : null }); continue; }
    let start = hourOf(prop(e, 'start', 'from', 'begin', 't0', 'startHour', 'startTime', 'hour', 'at', 'h0', 't', 'time', 'h'));
    let end = hourOf(prop(e, 'end', 'until', 't1', 'endHour', 'endTime', 'stop', 'h1', 'finish'));
    if (end === null && typeof e.to === 'number') end = hourOf(e.to);
    if (end === null && typeof e.to === 'string' && /^\d/.test(e.to)) end = hourOf(e.to);
    if (typeof e.time === 'string') { const m = /(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})/.exec(e.time); if (m) { start = hourOf(m[1]); end = hourOf(m[2]); } }
    if (end === null && start !== null && typeof e.duration === 'number') end = start + e.duration;
    let what = e.zh || e.labelZh ? { zh: e.zh || e.labelZh, en: e.en || textOf(e) } : textOf(e);
    if (e.subject && typeof what === 'string' && what !== e.subject && /^(lesson|class|lecture)$/i.test(what)) what = e.subject;
    let where = placeOf(e);
    if (where && /^\d/.test(where)) where = null;
    const row = { start, end, what, where };
    if (typeof e.placeZh === 'string' && e.placeZh) row.whereZh = e.placeZh;
    if (typeof e.placeName === 'string') row.whereEn = e.placeName;
    if (typeof e.current === 'boolean') row.current = e.current;
    out.push(row);
  }
  if (out.every((e) => e.start !== null)) out.sort((a, b) => a.start - b.start);
  out.forEach((e, i) => {
    if (e.end === null && e.start !== null && out[i + 1]?.start != null) e.end = out[i + 1].start;
    e.time = e.start === null ? '' : fmtHour(e.start);
  });
  return out;
}
