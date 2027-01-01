// The `stairs` service. Moving staircases register controllers here.
//
// Controller contract: { id, key, targets:[nodeId...], target, state:'idle'|'moving', move(target)->bool, update(dt), settle?(), position:[x,y,z], busy?() }
// The hub emits stairs:moving / stairs:settled through hub.started()/hub.settled().

export function createStairHub(W, ctx) {
  const ctl = new Map(), alias = new Map();
  // Callers may name the plan's own endpoints; map those onto the landings the flight really serves.
  const fromPlan = (c, target) => {
    const st = W.L?.stairs?.find((s) => s.id === c.id); if (!st || typeof target !== 'string') return undefined;
    const base = target.split('#')[0], alts = st.alternates || st.plan?.alternates || [];
    const i = alts.indexOf(base);
    if (i >= 0) return c.targets[Math.min(i + 1, c.targets.length - 1)];
    return base === st.plan?.b ? c.targets[0] : undefined;
  };
  const hub = {
    frozen: false, auto: !ctx?.isCapture, interval: 14, timer: 6, ctl, seed: 1,
    register(c) { c.state ||= 'idle'; ctl.set(c.id, c); alias.set(c.id, c); if (c.key) alias.set(c.key, c); return c; },
    find(id) { return alias.get(id) || alias.get(String(id).replace(/\.\d+$/, '')); },
    started(c, from, to, duration) { c.state = 'moving'; c.from = from; c.target = to; ctx?.events.emit('stairs:moving', { id: c.id, key: c.key, from, to, duration }); },
    settled(c, to) { c.state = 'idle'; c.target = to; ctx?.events.emit('stairs:settled', { id: c.id, key: c.key, from: c.from, to, duration: 0 }); },
    rnd() { hub.seed = (hub.seed * 16807) % 2147483647; return hub.seed / 2147483647; },
    move(id, target) {
      if (id && typeof id === 'object') return hub.moveMany(id);
      if (id === undefined || id === null) return hub.moveMany({ count: 1 }) > 0;
      const c = hub.find(id); if (!c || c.state === 'moving') return false;
      if (target !== undefined && target !== null) {
        const t = c.targets.find((q) => q === target) ?? c.targets.find((q) => q === String(target).split('#')[0]) ?? (typeof target === 'number' ? c.targets[target] : undefined) ?? fromPlan(c, target);
        if (t === undefined) return false; if (t === c.target) return true; target = t;
      } else { const o = c.targets.filter((q) => q !== c.target); if (!o.length) return false; target = o[Math.floor(hub.rnd() * o.length) % o.length]; }
      try { return c.move(target) !== false; } catch (e) { W.fail('stairs.move ' + c.id, e); return false; }
    },
    moveMany(e = {}) {
      if (e.id) return hub.move(e.id, e.target) ? 1 : 0;
      if (Array.isArray(e.ids)) return e.ids.filter((i) => hub.move(i)).length;
      const n = e.count || 3, cam = e.position || ctx?.camera.position || [0, 0, 0];
      const d = (c) => (c.position ? Math.hypot(c.position[0] - cam[0], c.position[1] - cam[1], c.position[2] - cam[2]) : 1e3) + hub.rnd() * 25;
      const list = [...ctl.values()].filter((c) => c.state !== 'moving' && !c.manualOnly).map((c) => [d(c), c]).sort((a, b) => a[0] - b[0]);
      let k = 0; for (const [, c] of list) { if (k >= n) break; if (hub.move(c.id)) k++; }
      return k;
    },
    update(dt) {
      if (dt <= 0 || hub.frozen) return;
      for (const c of ctl.values()) if (c.update) { try { c.update(dt); } catch (e) { W.fail('stairs ' + c.id, e); c.update = null; } }
      if (hub.auto && (hub.timer -= dt) <= 0) {
        hub.timer = hub.interval * (0.6 + hub.rnd() * 0.8);
        const idle = [...ctl.values()].filter((c) => c.state !== 'moving' && !c.manualOnly && !(c.busy && c.busy()));
        if (idle.length && [...ctl.values()].filter((c) => c.state === 'moving').length < 3) hub.move(idle[Math.floor(hub.rnd() * idle.length)].id);
      }
    },
    settleAll() { for (const c of ctl.values()) try { c.settle?.(); } catch (e) { W.fail('settle', e); } },
  };
  const info = (st) => {
    const c = ctl.get(st.id), f = st.flights[0];
    return { id: st.id, key: st.key || null, name: st.name, kind: st.kind, moving: !!c, state: c ? c.state : st.gateState || 'fixed', target: c ? c.target : st.gateTarget || st.plan.b, from: st.plan.a, targets: c ? c.targets.slice() : st.gateTarget ? [st.plan.b, ...(st.alternates || [])] : [st.plan.b], hidden: st.hidden, trick: st.trick || null, conditional: st.conditional || null, built: st.flights.length > 0, type: st.well ? 'well' : f?.type, position: c?.position || (f?.path ? f.path[f.path.length >> 1] : st.plan.from) };
  };
  const byKey = { get(id) { if (!this.m) { this.m = new Map(); for (const s of W.L.stairs) { this.m.set(s.id, s); if (s.key) this.m.set(s.key, s); } } return this.m.get(id); } };
  hub.service = {
    /** All staircases. list({moving:true}) filters. */
    list(f) { let l = W.L.stairs.filter((s) => !s.foreign && !s.extra); if (f === true || f === 'moving' || f?.moving) l = l.filter((s) => ctl.has(s.id)); if (f?.kind) l = l.filter((s) => s.kind === f.kind); if (f?.hidden) l = l.filter((s) => s.hidden); return l.map(info); },
    get(id) { const s = byKey.get(id) || byKey.get(hub.find(id)?.id); return s ? info(s) : null; },
    move: (id, target) => hub.move(id, target),
    moveMany: (count = 3, o = {}) => hub.moveMany({ count, ...o }),
    freezeAll(b = true) { hub.frozen = !!b; return hub.frozen; },
    get frozen() { return hub.frozen; },
    setAuto(b) { hub.auto = !!b; },
    reset() { hub.settleAll(); },
    count: () => W.L.stairs.filter((s) => !s.foreign && !s.extra && s.flights.length).length,
  };
  if (ctx) {
    ctx.events.on('stairs:move', (e) => hub.moveMany(e || {}));
    ctx.events.on('stairs:freeze', (e) => hub.service.freezeAll(e?.frozen ?? e?.on ?? true));
  }
  return hub;
}

/**
 * Kinematic colliders must move before the player controller runs, or their delta is cleared unseen.
 * pre(fn) runs fn(dt) at the start of each frame with that frame's simulation dt.
 */
export function createPreStep(ctx) {
  const fns = []; let ran = false;
  const run = (dt) => { if (dt > 0) for (const f of fns) f(dt); };
  ctx.addSystem(() => { ran = true; run(ctx.clock.dt); }, { realTime: true });
  return { add: (f) => fns.push(f), fallback(dt) { if (!ran) run(dt); ran = false; } };
}
