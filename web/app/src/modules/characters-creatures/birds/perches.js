// Perch registry: owlery roosts, anchors tagged `perch`, and rooftop spots derived from the plan.
import { rng, TAU, PI, lerp } from '../core/util.js';

export function makeGate(w) {
  const n = [w.normal[0], 0, w.normal[2]], d = w.depth || 1.5;
  // pass through the lower-middle of the opening where it is widest
  const y = (w.sill ?? w.pos[1] - w.height / 2) + Math.min(w.height * 0.42, Math.max(1.2, w.height - w.width));
  const at = (k, dy = 0) => [w.pos[0] + n[0] * k, y + dy, w.pos[2] + n[2] * k];
  return { id: w.id, w, n, room: w.room, width: w.width, mid: at(-d / 2), out: at(1.5), far: at(14, 1.5), in: at(-d - 1.6), deep: at(-d - 5, -0.5), busy: 0 };
}

export class Perches {
  constructor(ctx, air) {
    this.ctx = ctx; this.air = air; this.list = []; this.roosts = []; this.outdoor = [];
    const P = ctx.plan, R = (this.R = rng('perches'));
    this.gates = {};
    for (const w of P.windows) {
      if (!w.room) continue;
      if (w.tags.includes('owl_entrance') || (w.open && w.tags.includes('flythrough'))) (this.gates[w.room] ||= []).push(makeGate(w));
    }
    // drop gates whose approach is blocked by another building
    for (const k in this.gates) {
      const ok = this.gates[k].filter((g) => air.dist(g.far[0], g.far[1], g.far[2]) > 1.5);
      for (const g of this.gates[k]) if (!ok.includes(g)) {
        for (const d of [10, 7, 5]) { const p = [g.mid[0] + g.n[0] * d, g.mid[1] + 1, g.mid[2] + g.n[2] * d]; if (air.dist(...p) > 0.5) { g.far = p; ok.push(g); break; } }
      }
      if (ok.length) this.gates[k] = ok;
    }
  }
  add(p) {
    const o = { id: this.list.length, taken: null, room: null, kind: 'roof', ...p };
    o.fx = Math.sin(o.yaw); o.fz = Math.cos(o.yaw);
    this.list.push(o);
    (o.room === 'owlery' ? this.roosts : o.room ? (this.indoor ||= []) : this.outdoor).push(o);
    return o;
  }

  build(need) {
    const { ctx, R } = this, P = ctx.plan;
    const room = P.room('owlery');
    // 1. anchors from the plan and other teams
    const ext = [], seen = new Set();
    for (const a of [...P.findAnchors('perch'), ...P.findAnchors('roost')]) {
      if (seen.has(a.id) || a.id === 'owlery') continue; seen.add(a.id);
      const r = a.room || (a.runtime ? P.roomAt(a.pos[0], a.pos[1] + 0.2, a.pos[2])?.id : null) || null;
      if (r === 'owlery') { ext.push(a); continue; }
      this.addAnchor(a, r);
    }
    this.seen = seen;
    for (const a of ext) this.addRoost(a);

    // 2. fallback roost frame
    const inter = ctx.services.get('interiors');
    if (room && ext.length < 60 && !inter?.owleryFurnished) this.buildFrame(room, need);
    // window sills of the owlery
    for (const g of this.gates.owlery || []) {
      const w = g.w, t = [g.n[2], -g.n[0]];
      for (const s of [-0.45, 0.45]) this.add({ pos: [w.pos[0] - g.n[0] * 0.5 + t[0] * s, w.sill, w.pos[2] - g.n[2] * 0.5 + t[1] * s], yaw: Math.atan2(g.n[0], g.n[2]) + R.sym(0.3), room: 'owlery', kind: 'sill' });
    }
    // overflow: if still short, reuse spots with offsets is ugly; extra owls live on nearby roofs instead.

    // 3. rooftops
    const exact = this.outdoor.filter((p) => p.exact).length;
    if (exact < 80) this.deriveRoofs(exact ? 60 : 220);
  }

  addAnchor(a, r) {
    const { R, P } = { R: this.R, P: this.ctx.plan };
    if (a.tags.includes('harbour') && /perch_(bastion|gate)/.test(a.id)) return null; // loosely placed markers
    const top = a.tags.includes('tower_top'), indoor = r && !P.room(r)?.outdoor;
    let yaw = a.yaw || 0, kind = top ? 'spire' : 'anchor';
    if (top) yaw = R() * TAU;
    else if (!indoor && !a.tags.includes('facing')) {
      // face out into open air
      const q = this.air.query(a.pos[0], a.pos[1] - 1, a.pos[2]);
      if (q.v && Math.hypot(q.nx, q.nz) > 0.3) yaw = Math.atan2(q.nx, q.nz) + R.sym(0.5); else yaw = R() * TAU;
      kind = 'roof';
    }
    return this.add({ pos: a.pos.slice(), yaw, room: indoor ? r : null, kind, anchor: a.id, tags: a.tags, exact: !!a.runtime });
  }
  addRoost(a) {
    const room = this.ctx.plan.room('owlery');
    const yaw = a.yaw || Math.atan2(room.center[0] - a.pos[0], room.center[1] - a.pos[2]);
    return this.add({ pos: a.pos.slice(), yaw, room: 'owlery', kind: 'roost', anchor: a.id });
  }
  /** Pick up anchors published after start. Returns replacement roosts when the fallback frame is retired. */
  poll() {
    const P = this.ctx.plan, n = Object.keys(P.anchors).length;
    if (n === this.nAnch) return null;
    this.nAnch = n;
    const ext = [];
    for (const a of [...P.findAnchors('perch'), ...P.findAnchors('roost')]) {
      if (this.seen.has(a.id) || a.id === 'owlery') continue; this.seen.add(a.id);
      const r = a.room || P.roomAt(a.pos[0], a.pos[1] + 0.2, a.pos[2])?.id || null;
      if (r === 'owlery') ext.push(a); else this.addAnchor(a, r);
    }
    if (!ext.length) return null;
    const fresh = ext.map((a) => this.addRoost(a));
    if (this.frame && this.roosts.filter((p) => p.anchor).length >= 60) {
      this.frame.remove(); this.frame = null;
      for (const p of this.roosts) if (p.kind === 'roost' && !p.anchor) p.dead = true;
      this.roosts = this.roosts.filter((p) => !p.dead);
      return this.roosts.filter((p) => p.anchor);
    }
    return null;
  }

  deriveRoofs(max) {
    const { R, air } = this; let n = 0;
    const vols = air.vols.filter((v) => v.b && !v.minor);
    const free = (x, y, z, self) => { for (const v of air.cell(x, z) || []) if (v !== self && air.volDist(v, x, y + 0.6, z) < 0.3) return false; return true; };
    const W = (v, lx, lz) => [v.x + lx * v.c + lz * v.s, -lx * v.s + lz * v.c + v.z];
    for (let pass = 0; pass < 6 && n < max; pass++) for (const v of vols) {
      if (n >= max) break;
      const form = v.b.roof?.form;
      let lx, lz, y, yaw, kind = 'roof';
      if (v.kind === 2 || v.kind === 3) {
        const along = (v.alongX ? v.hx : v.hz) - (v.kind === 3 ? Math.min(v.hx, v.hz) : 3);
        if (along < 2) continue;
        const a = R.sym(along * 0.9); lx = v.alongX ? a : 0; lz = v.alongX ? 0 : a;
        y = air.roofAt(v, lx, lz); kind = 'ridge';
        const s = R.sign(); const ox = v.alongX ? 0 : s, oz = v.alongX ? s : 0;
        yaw = Math.atan2(ox * v.c + oz * v.s, -ox * v.s + oz * v.c) + R.sym(0.5);
      } else if (form === 'battlement' || v.inset > 0) {
        const a = R() * TAU;
        if (v.round) { lx = Math.cos(a) * (v.hx - 0.5); lz = Math.sin(a) * (v.hx - 0.5); }
        else { const e = R.int(0, 3), u = R.sym(0.85); lx = e < 2 ? (e ? 1 : -1) * (v.hx - 0.5) : u * v.hx; lz = e < 2 ? u * v.hz : (e === 3 ? 1 : -1) * (v.hz - 0.5); }
        y = v.b.topY + 1.2; kind = 'parapet';
        yaw = Math.atan2(lx * v.c + lz * v.s, -lx * v.s + lz * v.c);
      } else continue;
      const [x, z] = W(v, lx, lz);
      if (!free(x, y, z, v)) continue;
      this.add({ pos: [x, y, z], yaw, kind, building: v.id }); n++;
    }
  }

  buildFrame(room, need) {
    const { ctx, R } = this, [cx, cz] = room.center, y0 = room.y, rad = room.radius || room.size[0] / 2, H = room.height;
    const b = ctx.mesh(30000);
    ctx.materials.register('creatures_roostwood', { base: 'wood_weathered', color: '#6a5a48', color2: '#40362c', moss: 0, snow: 0, wet: 0, params: [0.3, 0, 0.4, 0] });
    ctx.materials.register('creatures_roostbeam', { base: 'wood_dark', color: '#4a3c30', color2: '#2e261f', moss: 0, snow: 0, wet: 0 });
    const G = (this.gates.owlery || []).slice().sort((p, q) => Math.atan2(p.n[0], p.n[2]) - Math.atan2(q.n[0], q.n[2]));
    const nW = G.length || 12, a0 = G.length ? Math.atan2(G[0].n[0], G[0].n[2]) : 0, step = TAU / nW;
    const wTop = G.length ? G[0].w.sill + G[0].w.height : y0 + 8, wBot = G.length ? G[0].w.sill : y0 + 3;
    const stair = ctx.plan.stairs.find((s) => s.b === 'owlery');
    const nearStair = (p, m = 3) => stair && p[1] < y0 + 4.5 && Math.hypot(p[0] - stair.to[0], p[2] - stair.to[2]) < m;
    const P3 = (a, r, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    const tint = (k = 1) => { const v = R.range(0.7, 1.05) * k; b.color(v, v * R.range(0.95, 1.02), v * R.range(0.9, 1)); };
    const spots = [];
    const rail = (A, B, face, o = {}) => {
      b.material('creatures_roostwood'); tint();
      const L = Math.hypot(B[0] - A[0], B[2] - A[2]), sag = o.sag ?? 0.025, ph = R() * 9, r0 = o.r || 0.032;
      const at = (u) => [lerp(A[0], B[0], u), lerp(A[1], B[1], u) - Math.sin(u * PI) * sag, lerp(A[2], B[2], u)];
      b.tube([0, 0.25, 0.5, 0.75, 1].map(at), (t) => r0 * (1 + 0.12 * Math.sin(t * 11 + ph)), { seg: 6 });
      const n = Math.max(1, Math.floor((L - 0.2) / (o.gap || 0.58)));
      for (let i = 0; i < n; i++) {
        const u = 0.08 + ((i + 0.5 + R.sym(0.18)) / n) * 0.84, p = at(u); p[1] += r0 * 0.9;
        spots.push({ pos: p, yaw: face + (o.both && R() < 0.5 ? PI : 0) + R.sym(0.4), pri: o.pri || 0 });
      }
    };
    const beam = (A, B, w = 0.14, h = w) => { b.material('creatures_roostbeam'); tint(); b.beam(A, B, w, h); };

    // 1. a stand of perches on each pier between the windows
    for (let k = 0; k < nW; k++) {
      const a = a0 + (k + 0.5) * step, t = a + PI / 2;
      const off = (r, y, s) => { const p = P3(a, r, y); return [p[0] + Math.sin(t) * s, y, p[2] + Math.cos(t) * s]; };
      if (nearStair(P3(a, rad - 1, y0))) continue;
      beam(off(rad - 0.08, y0, 0), off(rad - 0.08, wTop + 0.6, 0), 0.16);
      for (let y = y0 + 1.5 + R() * 0.3; y < wTop - 0.3; y += 0.95 + R() * 0.3) {
        const reach = R.range(0.7, 1.3), half = y > wBot - 0.5 ? R.range(0.55, 0.8) : R.range(0.9, 1.3);
        beam(off(rad, y - 0.07, 0), off(rad - reach - 0.1, y - 0.07, 0), 0.07, 0.09);
        beam(off(rad, y - 0.6, 0), off(rad - reach * 0.75, y - 0.1, 0), 0.05);
        rail(off(rad - reach, y, -half), off(rad - reach, y + R.sym(0.04), half), a + PI, { pri: y < y0 + 4 ? 1.2 : 0.8 });
      }
    }
    // 2. galleries of rails above the windows, hung from radial joists
    let tier = 0;
    for (let y = wTop + 0.7; y < y0 + H - 1.2; y += 1.3, tier++) {
      const r = rad - (tier % 2 ? 1.7 : 0.9);
      for (let k = 0; k < nW; k++) {
        const a = a0 + k * step, yy = y + (k % 2) * 0.18;
        beam(P3(a, rad + 0.1, y - 0.1), P3(a, r - 0.15, y - 0.1), 0.1, 0.13);
        beam(P3(a, rad + 0.1, y - 1.0), P3(a, lerp(rad, r, 0.7), y - 0.15), 0.07);
        rail(P3(a, r, yy), P3(a + step, r, yy), a + step / 2 + PI, { pri: 0.5 - tier * 0.05, gap: 0.62 });
      }
    }
    // 3. tie beams and a king post across the void
    const yb = wTop + 2.2;
    for (let i = 0; i < 4; i++) {
      const a = a0 + step / 2 + (i * PI) / 4, y = yb + i * 1.9 + (i > 1 ? 0.6 : 0), L = rad;
      const A = P3(a, L, y), B = P3(a + PI, L, y);
      beam(A, B, 0.24, 0.3);
      for (let s = -L + 2.8; s < L - 2.8; s += 0.66) {
        if (Math.abs(s) < 1) continue;
        spots.push({ pos: P3(a, s + R.sym(0.1), y + 0.15), yaw: a + PI / 2 + (R() < 0.5 ? PI : 0) + R.sym(0.3), pri: 0.9 - i * 0.15 });
      }
    }
    b.material('creatures_roostbeam'); b.color(0.9, 0.9, 0.9);
    b.cylinder(cx, yb - 0.4, cz, 0.2, 0.16, y0 + H - yb + 0.6, 8, { capBottom: true });
    // hanging lantern ring of perches under the lowest beam
    const yr = yb - 1.3;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, A = P3(a, 2.2, yr), B = P3(a + TAU / 8, 2.2, yr);
      rail(A, B, a + TAU / 16, { both: true, pri: 1.1 });
      if (k % 2 === 0) { beam(A, [cx, yb, cz], 0.05); }
    }
    for (const s of spots) s.key = s.pri + R() * 1.3;
    spots.sort((p, q) => q.key - p.key);
    for (const s of spots) this.add({ pos: s.pos, yaw: s.yaw, room: 'owlery', kind: 'roost' });
    this.frame = ctx.scene.add(b, { name: 'creatures.roostframe', layers: 'interior', maxDistance: 160 });

    const inter = ctx.services.get('interiors');
    if (!inter || inter.placeholder) this.buildShell(room, G);
  }

  /** Stand-in masonry so the owlery reads as a room when no interiors module is present. */
  buildShell(room, G) {
    const ctx = this.ctx, [cx, cz] = room.center, y0 = room.y, rad = room.radius, H = room.height;
    const b = ctx.mesh(8000);
    ctx.materials.register('creatures_owlstone', { base: 'stone_rubble', interior: true, doubleSided: true, snow: 0, wet: 0, moss: 0 });
    ctx.materials.register('creatures_owlfloor', { base: 'flagstone', interior: true, snow: 0, wet: 0, color: '#6b645a', color2: '#4c463e' });
    ctx.materials.register('creatures_owlroof', { base: 'wood_dark', interior: true, snow: 0, wet: 0, doubleSided: true });
    const P3 = (a, r, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r];
    const nW = G.length || 12, step = TAU / nW;
    const wall = (aA, aB, ya, yb, r = rad) => { const n = Math.max(1, Math.ceil((aB - aA) / 0.1)); for (let i = 0; i < n; i++) { const p = lerp(aA, aB, i / n), q = lerp(aA, aB, (i + 1) / n); b.quad(P3(q, r, ya), P3(p, r, ya), P3(p, r, yb), P3(q, r, yb), [[q * r, ya], [p * r, ya], [p * r, yb], [q * r, yb]]); } };
    b.material('creatures_owlstone');
    for (const g of G) {
      const a = Math.atan2(g.n[0], g.n[2]), w = g.w, hw = w.width / 2 / rad, s0 = w.sill, s1 = w.sill + w.height - w.width * 0.6, s2 = w.sill + w.height;
      wall(a - step / 2, a + step / 2, y0, s0); wall(a - step / 2, a + step / 2, s2, y0 + H);
      wall(a - step / 2, a - hw, s0, s2); wall(a + hw, a + step / 2, s0, s2);
      const N = 8, arch = (u) => { const x = u * 2 - 1; return [a + x * hw, s1 + (s2 - s1) * Math.sqrt(Math.max(0, 1 - x * x))]; };
      for (let i = 0; i < N; i++) {
        const [p, yp] = arch(i / N), [q, yq] = arch((i + 1) / N);
        b.quad(P3(q, rad, yq), P3(p, rad, yp), P3(p, rad, s2 + 0.01), P3(q, rad, s2 + 0.01));
        b.quad(P3(p, rad, yp), P3(q, rad, yq), P3(q, rad + 1.5, yq), P3(p, rad + 1.5, yp));
      }
      const d = rad + 1.5;
      b.quad(P3(a - hw, rad, s0), P3(a - hw, d, s0), P3(a - hw, d, s1), P3(a - hw, rad, s1));
      b.quad(P3(a + hw, d, s0), P3(a + hw, rad, s0), P3(a + hw, rad, s1), P3(a + hw, d, s1));
      b.quad(P3(a - hw, rad, s0), P3(a + hw, rad, s0), P3(a + hw, d, s0), P3(a - hw, d, s0));
    }
    b.material('creatures_owlfloor');
    b.extrude(Array.from({ length: 48 }, (_, i) => { const p = P3((i / 48) * TAU, rad + 0.2, 0); return [p[0], p[2]]; }), y0 - 0.3, y0);
    b.material('creatures_owlroof');
    b.lathe([[rad + 0.2, 0], [6.5, 1.5], [0.2, 16]], { x: cx, y: y0 + H, z: cz, seg: 24, inward: true });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.beam(P3(a, rad, y0 + H - 0.1), P3(a, 6.3, y0 + H + 1.4), 0.2, 0.25); b.beam(P3(a, 6.3, y0 + H + 1.4), P3(a, 0.3, y0 + H + 15), 0.18, 0.22); }
    this.shell = ctx.scene.add(b, { name: 'creatures.owleryshell', layers: 'interior', maxDistance: 200 });
    for (let i = 0; i < 3; i++) { const p = P3(i * 2.1, 3, y0 + 5 + i * 3); ctx.lights.add({ position: p, color: [0.85, 0.9, 1], intensity: 14, radius: 16 }); }
    ctx.lights.add({ position: [cx, y0 + 7.5, cz], color: [1, 0.62, 0.32], intensity: 22, radius: 16, flicker: 0.1 });
  }

  claim(p, who) { if (p) p.taken = who; return p; }
  release(p, who) { if (p && p.taken === who) p.taken = null; }
  freeNear(list, x, y, z, maxD = 1e9, filter) {
    let best = null, bs = 1e18;
    for (let i = 0, n = Math.min(list.length, 24); i < n; i++) {
      const p = list[(Math.random() * list.length) | 0];
      if (p.taken || (filter && !filter(p))) continue;
      const d = Math.hypot(p.pos[0] - x, p.pos[1] - y, p.pos[2] - z);
      if (d < maxD && d < bs) { bs = d; best = p; }
    }
    return best;
  }
}
