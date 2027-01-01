// Occupancy-driven room lighting layered over an ambient schedule, so the castle stays magical at night.
import { scheduledLight } from '../../../world/index.js';
import { hashString, smoothstep, clamp } from '../../../engine/math.js';

export class Lighting {
  constructor(sim) {
    this.sim = sim; this.occ = new Map(); this.awake = new Map(); this.level = new Map(); this.svc = null; this.hash = new Map();
    this.base = scheduledLight; this.t = 0; this.enabled = true;
    this.fn = (group, room, hour, night) => this.level_(group, room, hour, night);
  }
  attach() {
    const s = this.sim.services.get('roomLights');
    if (!s?.schedule || this.svc) return;
    this.svc = s;
    if (typeof s.schedule.fn === 'function' && s.schedule.fn !== this.fn) this.base = s.schedule.fn;
    s.schedule.fn = this.fn;
    s.schedule.refresh?.();
  }
  detach() { if (this.svc && this.svc.schedule.fn === this.fn) { this.svc.schedule.fn = this.base; this.svc.schedule.refresh?.(); } this.svc = null; }

  h(g) { let v = this.hash.get(g); if (v === undefined) { v = (hashString(g) % 1000) / 1000; this.hash.set(g, v); } return v; }

  count() {
    this.occ.clear(); this.awake.clear();
    for (const a of this.sim.agents) {
      if (a.pend) {
        // not placed yet: count them where their plan puts them
        const r = a.pend === 1 && a.pguess?.room, g = r && r.lightGroup;
        if (!g) continue;
        const k = a.plan[a.bi]?.act;
        this.occ.set(g, (this.occ.get(g) || 0) + 1);
        if (k !== 'sleep' && k !== 'sneak') this.awake.set(g, (this.awake.get(g) || 0) + (k === 'patrol' ? 0.5 : 1));
        continue;
      }
      const g = a.lightGroup; if (!g || !a.room) continue;
      this.occ.set(g, (this.occ.get(g) || 0) + 1);
      if (!a.asleep && !(a.task?.act === 'sneak')) this.awake.set(g, (this.awake.get(g) || 0) + (a.task?.act === 'patrol' ? 0.5 : 1));
    }
  }

  update(dt, force) {
    if (!this.svc) { if (this.sim.opts.lights) this.attach(); if (!this.svc) return; }
    this.t -= dt;
    if (!force && this.t > 0) return;
    this.t = 1.5;
    this.count();
    // detect meaningful changes in driven rooms
    let changed = force;
    const W = this.sim.world, night = Math.max(W.night, W.weather.overcast * 0.5);
    const G = this.driven(), rooms = this._rooms, vals = this._vals;
    for (let i = 0; i < G.length; i++) {
      const g = G[i], val = (vals[i] = this.level_(g, rooms[i], W.hour, night));
      const v = Math.round(val * 10);
      if (this.level.get(g) !== v) { this.level.set(g, v); changed = true; }
    }
    if (changed) {
      if (force) this.svc.schedule.refresh?.();
      else this.nudge(vals);
    }
  }
  driven() {
    if (!this._driven || this._drivenN !== this.sim.places.list.length) { this._drivenN = this.sim.places.list.length; this._driven = [...new Set([...this.sim.places.list.filter((p) => p.room && p.room.lightGroup?.startsWith('room:')).map((p) => p.room.lightGroup), ...this.occ.keys()])]; this._rooms = this._driven.map((g) => this.sim.plan.roomById[g.slice(5)]); this._vals = new Float64Array(this._driven.length); }
    return this._driven;
  }
  nudge(vals) {
    // Apply through the light groups directly with a gentle fade, leaving manual overrides alone.
    const L = this.sim.env.lights;
    if (!L?.groupByName) { this.svc.schedule.refresh?.(); return; }
    if (!this.svc.schedule.enabled) return;
    const W = this.sim.world, night = Math.max(W.night, W.weather.overcast * 0.5);
    const G = this.driven();
    for (let i = 0; i < G.length; i++) {
      const g = G[i], rec = L.groupByName.get(g); if (!rec || rec.manual) continue;
      rec.target = vals ? vals[i] : this.fn(g, this._rooms[i] || null, W.hour, night); rec.fade = this.sim.lapse >= 2 ? 0.3 : 2.5;
    }
  }

  /** Ambient share of windows kept lit through the night. */
  ambient(late) {
    // late: 12..36. Generous until midnight (the reveal is at 23:30), thinning toward 3-4 am.
    if (late < 22.5) return 1;
    if (late < 23.75) return 1 - (late - 22.5) * 0.1;     // 0.9 at 23:30
    if (late < 26.5) return 0.875 - (late - 23.75) * 0.22; // ~0.27 at 2:30
    if (late < 29.5) return 0.27;
    return Math.min(0.8, 0.27 + (late - 29.5) * 0.22);
  }

  level_(group, room, hour, night) {
    const base = this.base(group, room, hour, night);
    if (!this.enabled) return base;
    const h = this.h(group), dark = smoothstep(0.15, 0.6, night), dayK = 0.3 + 0.7 * dark;
    const late = hour < 12 ? hour + 24 : hour;
    const awake = this.awake.get(group) || 0, occ = this.occ.get(group) || 0;
    const amb = this.ambient(late);
    if (!room) {
      // facade clusters: nobody lives there, keep a breathing ambient pattern
      const on = h < 0.64 * amb + 0.04 ? (0.55 + 0.45 * ((h * 7.3) % 1)) * (0.6 + 0.4 * amb) : 0;
      return on * dayK;
    }
    if (room.tags.includes('hero_window')) return Math.max(base, awake ? 0.6 + 0.4 * dark : 0);
    if (room.tags.includes('underwater_windows')) return room.kind === 'dorm' && occ && !awake ? 0.35 : 1;
    const kind = room.kind;
    const under = room.underground;
    const fin = (v, floorU = 0.25) => (under ? Math.max(v, floorU) : v * dayK);
    // a slow shimmer so ambient windows change hands over the night
    const slot = (h + Math.floor(late / 1.5) * 0.137) % 1;
    switch (kind) {
      case 'dorm': {
        if (awake >= 1) {
          const full = clamp(0.45 + awake / 8, 0.45, 1);
          // in daytime an occupied dorm is only dimly lit
          return fin(late > 17 || late < 12 ? full : hour < 9 ? full : 0.6, 0.3);
        }
        if (occ > 0) return under ? 0.12 : (h < 0.1 ? 0.3 * dark : 0); // the odd candle left burning
        return fin(late > 19 && late < 23.5 && h < 0.5 ? 0.5 : 0, 0.15);
      }
      case 'common': return fin(awake >= 1 ? 1 : late < 25 ? 0.7 : 0.35, 0.35);
      case 'hall':
        if (room.id === 'great_hall') return (awake > 20 ? 1 : awake > 0 ? 0.7 : late < 23.8 || late > 29.8 ? 0.75 : 0.3) * Math.max(dayK, 0.5);
        return fin(awake > 0 ? 1 : Math.max(0.45, 0.9 * amb), 0.5);
      case 'stairwell': return (0.25 + 0.75 * amb) * dayK;
      case 'corridor': case 'landing': {
        const ambOn = h < 0.9 * amb - 0.05 ? (late < 25 ? 0.9 : 0.5) : under ? 0.06 : 0;
        return fin(awake >= 1 ? 1 : awake > 0 ? Math.max(ambOn, 0.75) : ambOn, 0.7);
      }
      case 'classroom': {
        if (awake >= 1) return under ? 1 : Math.max(0.55, dayK) ;
        // a scattering of lamps left lit in empty classrooms
        return fin(slot < 0.45 * amb ? 0.5 + 0.3 * h : under ? 0.02 : 0);
      }
      case 'library': return room.id === 'restricted_section' ? (awake ? 0.6 : 0.08) : fin(awake >= 1 ? 1 : late < 21 ? 0.8 : 0.2);
      case 'quarters': case 'office': case 'study': case 'staff':
        if (awake >= 1) return fin(1);
        if (occ > 0) return fin(0.04, 0.1);
        return fin(slot < 0.6 * amb ? 0.55 + 0.4 * h : 0);
      case 'hospital': return fin(awake >= 1 ? 0.9 : 0.4);
      case 'kitchen': return Math.max(base, 0.8);
      case 'gallery': case 'tower_room': case 'belfry': case 'owlery': case 'antechamber': case 'bathroom':
        return awake >= 1 ? fin(1) : fin(slot < 0.6 * amb ? 0.5 + 0.4 * h : 0);
      default:
        if (awake >= 1) return fin(0.85);
        return fin(slot < 0.14 * amb ? 0.45 : 0);
    }
  }
}
