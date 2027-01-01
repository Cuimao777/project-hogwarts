// Coarse occlusion culling by room, so crowds behind walls and floors are not submitted for drawing.

export class Visibility {
  constructor(sim) {
    this.sim = sim; this.plan = sim.plan;
    this.out = []; this.n = 0;
    this.adj = new Map(); this.see = new Map(); this.ext = new Set(); this.always = new Set();
    const P = this.plan, root = (id) => { const r = P.roomById[id]; return r ? (r.virtual && r.parent ? r.parent : r.id) : null; };
    this.root = root;
    const link = (a, b) => { a = root(a); b = root(b); if (!a && b) this.ext.add(b); if (!b && a) this.ext.add(a); if (!a || !b || a === b) return; for (const [x, y] of [[a, b], [b, a]]) { let s = this.adj.get(x); if (!s) this.adj.set(x, (s = new Set())); s.add(y); } };
    for (const r of P.rooms) for (const c of r.connections || []) link(r.id, c);
    for (const d of P.doors) link(d.a, d.b);
    for (const s of P.stairs) for (const f of s.flights || []) link(f.a, f.b);
    const R = sim.router;
    for (const e of R.edges) { if (e.dead) continue; const A = R.nodes[e.a].room, B = R.nodes[e.b].room; if (A || B) link(A?.id, B?.id); }
    for (const w of P.windows) {
      if (!w.room || !(w.seeThrough || w.open)) continue;
      const id = root(w.room); if (!id) continue;
      if (w.hero || w.tags?.includes('hero_window')) this.always.add(id);
      let l = this.see.get(id); if (!l) this.see.set(id, (l = [])); l.push(w);
    }
    this.cur = undefined; this.set = new Map(); this.last = [1e9, 0, 0]; this.frame = -100; this.enabled = true;
    this.outside = new Set(); this.gen = 0;
    this.seeL = []; for (const [rid, L] of this.see) { const room = P.roomById[rid]; if (room) this.seeL.push({ rid, L, room, lim: 55 + Math.max(room.size[0], room.size[1]) * 0.5 }); }
    this.extL = []; for (const rid of this.ext) { const room = P.roomById[rid]; if (room) this.extL.push({ rid, room }); }
  }

  _reach(id) {
    const set = (this.set = new Map([[id, 0]]));
    const q = [id];
    while (q.length) {
      const u = q.shift(), d = set.get(u), r = this.plan.roomById[u];
      const circ = (q) => q && (q.kind === 'corridor' || q.kind === 'landing' || q.kind === 'hall' || q.kind === 'gallery' || q.kind === 'stairwell');
      if (d >= 4 || (d >= 2 && !circ(r)) || (d >= 1 && r && Math.hypot(r.center[0] - this.last[0], r.center[1] - this.last[2]) > 90 + r.size[0] * 0.5 && d >= 2)) continue;
      for (const v of this.adj.get(u) || []) if (!set.has(v)) { set.set(v, d + 1); q.push(v); }
    }
  }

  /** Fill and return the list of agents worth drawing. */
  collect(cam, extraViews) {
    const A = this.sim.agents, out = this.out, P = this.plan;
    let n = 0;
    if (!this.enabled || extraViews) { for (let i = 0; i < A.length; i++) if (!A[i].hidden) out[n++] = A[i]; out.length = n; return out; }
    const moved = Math.abs(cam[0] - this.last[0]) + Math.abs(cam[1] - this.last[1]) + Math.abs(cam[2] - this.last[2]);
    this.frame++;
    if (moved > 0.5 || this.frame % 20 === 0 || this.cur === undefined) {
      this.last[0] = cam[0]; this.last[1] = cam[1]; this.last[2] = cam[2];
      let r = P.roomAt(cam[0], cam[1], cam[2]);
      if (r && r.outdoor) r = null;
      let id = r ? r.id : null;
      this.gap = false;
      if (!id) { const I = this.sim.services.get('interiors'); let c = null; try { c = I && !I.placeholder ? I.current : null; } catch { c = null; } if (c && P.roomById[this.root(c)] && !P.roomById[this.root(c)].outdoor) id = this.root(c); else if (c || P.buildingAt(cam[0], cam[1], cam[2])) { this.gap = true; id = this.cur || null; } }
      if (id !== this.cur) { this.cur = id; this.gen++; if (id) this._reach(id); else this.set = new Map(); }
      if (!id || this.gap) {
        const O = this.outside; let sig = 0, cnt = 0; O.clear();
        for (let i = 0; i < this.seeL.length; i++) {
          const { rid, L, room, lim } = this.seeL[i];
          const dx = room.center[0] - cam[0], dz = room.center[1] - cam[2], dy = room.y - cam[1];
          if (dx * dx + dz * dz + dy * dy > lim * lim) continue;
          for (const w of L) { const ex = cam[0] - w.pos[0], ez = cam[2] - w.pos[2]; if (ex * w.normal[0] + ez * w.normal[2] > 0 && ex * ex + ez * ez < 3000) { O.add(rid); sig = (Math.imul(sig, 31) + i + 1) | 0; cnt++; break; } }
        }
        for (let i = 0; i < this.extL.length; i++) { const { rid, room } = this.extL[i]; const dx = room.center[0] - cam[0], dy = room.y - cam[1], dz = room.center[1] - cam[2]; if (dx * dx + dy * dy + dz * dz < 4900) { O.add(rid); sig = (Math.imul(sig, 31) + i + 7919) | 0; cnt++; } }
        if (sig !== this.sig || cnt !== this.cnt) { this.sig = sig; this.cnt = cnt; this.gen++; }
      }
    }
    const inside = this.cur, well = inside === 'stair_well', gap = this.gap, gen = this.gen;
    const cx = cam[0], cy = cam[1], cz = cam[2];
    for (let i = 0; i < A.length; i++) {
      const a = A[i]; if (a.hidden) continue;
      const room = a.room;
      if (a.indoors && room && room !== inside && !a.followed) {
        const dx = a.x - cx, dy = a.y - cy, dz = a.z - cz, d2 = dx * dx + dy * dy + dz * dz;
        if (a.visGen !== gen || a.visRoom !== room) {
          // room lookups are remembered until the viewer or the agent changes room
          a.visGen = gen; a.visRoom = room;
          const h = inside ? this.set.get(room) : undefined;
          a.visHop = h === undefined ? -1 : h;
          a.visFlag = (this.outside.has(room) ? 1 : 0) | (this.always.has(room) ? 2 : 0) | (room === 'stair_well' ? 4 : 0);
        }
        const fl = a.visFlag;
        if (inside) {
          const hop = a.visHop, inWell = (fl & 4) !== 0;
          if (hop > 0 && !inWell && !well && (dy > 9 || dy < -11) && d2 > 400) continue;
          if (hop < 0) { if (d2 > (gap ? 1600 : 225) && !(gap && (fl & 1)) && !(fl & 2)) continue; }
          else if (hop > 1 && d2 > (well || inWell ? 14400 : 8100)) continue;
          else if (d2 > 14400) continue;
        } else if (d2 > 400 && !(fl & 1) && !((fl & 2) && d2 < 160000) && !(gap && d2 < 2500)) continue;
      }
      out[n++] = a;
    }
    if (out.length !== n) out.length = n;
    return out;
  }
}
