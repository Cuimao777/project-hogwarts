// Magic's own interactable props: pooled instanced models backed by the physics service.
import { v3, m4, Q, R, rand, rng, clamp, saturate, lerp, smoothstep, easeInOut, easeOut, damp, TAU, PAL, randDir } from './util.js';
import { MODELS, urnShards, buildTable, lampPost, LAMP_FLAME, buildBench, buildPlinth, buildCandle } from './propmodels.js';
import { SP, SW, ST } from './fx.js';

const CAP = { crate: 40, barrel: 24, book: 96, stool: 16, lantern: 32, trunk: 12, cauldron: 10, urn: 16 };
const BOOK_COLS = [[0.24, 0.05, 0.04], [0.06, 0.12, 0.07], [0.06, 0.08, 0.16], [0.22, 0.12, 0.055], [0.28, 0.19, 0.08], [0.12, 0.07, 0.05], [0.2, 0.08, 0.1], [0.1, 0.17, 0.17]];
const URN_COLS = [[0.07, 0.11, 0.13], [0.09, 0.13, 0.09], [0.22, 0.13, 0.06], [0.2, 0.08, 0.05], [0.1, 0.1, 0.16]];
const _m = m4.create();

export class Props {
  constructor(M) {
    this.M = M; this.ctx = M.ctx; this.pools = {}; this.list = []; this.flames = []; this.n = 0; this.statics = {}; this.urns = [];
    this.ctx.materials.register('magic_glass', { color: [0.05, 0.045, 0.04], opacity: 0.12, roughness: 0.08, specular: 0.6, renderClass: 'transparent', doubleSided: false, snow: 0, wet: 0 });
    this.r = rng(77);
  }
  get phys() { return this.ctx.services.get('physics'); }

  pool(type) {
    let p = this.pools[type];
    if (p) return p;
    const def = MODELS[type] || this.extraDefs?.[type];
    const cap = def.cap || CAP[type] || 16;
    const batch = this.ctx.scene.addInstances(def.build(this.ctx), { name: 'magic_' + type, layers: ['default', 'noReflect'], capacity: cap, count: 0, dynamic: true, maxDistance: def.maxDistance || 220, shadowDistance: 60, boundsPadding: type === 'book' ? 0.2 : 0 });
    return (this.pools[type] = { def, batch, used: 0, cap });
  }
  defineStatic(type, build, cap = 16, o = {}) { (this.extraDefs ||= {})[type] = { build, cap, ...o }; }
  prewarm() {
    for (const t in MODELS) this.pool(t);
    this.defineStatic('table', buildTable, 12); this.defineStatic('lamp', lampPost, 24, { maxDistance: 400 }); this.defineStatic('bench', buildBench, 12);
    this.defineStatic('plinth', buildPlinth, 16); this.defineStatic('candle', (c) => buildCandle(c, 0.16, 0.022, 1), 64, { maxDistance: 80 }); this.defineStatic('candle2', (c) => buildCandle(c, 0.1, 0.03, 2), 64, { maxDistance: 80 });
    for (const t in this.extraDefs) this.pool(t);
    // shard sets: one fractured urn pattern, instanced per shard for a few simultaneously broken urns
    this.shardSets = 4;
    this.shards = urnShards(this.ctx).map((s, i) => ({ ...s, batch: this.ctx.scene.addInstances(s.b, { name: 'magic_shard' + i, layers: ['default', 'noReflect'], capacity: this.shardSets, count: this.shardSets, dynamic: true, maxDistance: 80, shadowDistance: 30 }) }));
    for (const s of this.shards) for (let i = 0; i < this.shardSets; i++) s.batch.setVisible(i, false);
    this.freeSets = [...Array(this.shardSets).keys()];
  }
  _slot(type) { const p = this.pool(type); if (p.used >= p.cap) return null; const i = p.used++; p.batch.setCount(p.used); return { p, i }; }

  /** Static dressing piece. */
  fixture(type, pos, yaw = 0, { scale = 1, collide = null, interior = false, tint = [1, 1, 1] } = {}) {
    const s = this._slot(type); if (!s) return null;
    s.p.batch.setTransform(s.i, pos, yaw, scale); s.p.batch.setColor(s.i, ...tint); s.p.batch.setParams(s.i, 0, 0, 0, interior ? 10 : 0);
    const C = this.ctx.collision, c = Math.cos(yaw), sn = Math.sin(yaw);
    const W = (l) => [pos[0] + (l[0] * c + l[2] * sn) * scale, pos[1] + l[1] * scale, pos[2] + (-l[0] * sn + l[2] * c) * scale];
    const auto = { table: [[0, 0.39, 0], [0.8, 0.39, 0.4]], bench: [[0, 0.23, 0], [0.85, 0.235, 0.2]], plinth: [[0, 0.4, 0], [0.2, 0.4, 0.2]], lamp: [[0, 1.2, 0], [0.08, 1.2, 0.08]] }[type];
    const col = collide === false ? null : collide || auto;
    if (col) C.addBox(W(col[0]), col[1].map((v) => v * scale), { yaw, tag: 'magic:fixture' });
    return { ...s, W, pos, yaw };
  }

  // ------------------------------------------------------------ flames
  addFlame({ pos, getPos, size = 1, lit = false, kind = 'candle', power = 1, onChange, room, radius = 0.3, register = true, id }) {
    const f = { pos: pos ? pos.slice() : [0, 0, 0], getPos, size, lit, level: lit ? 1 : 0, seed: R() * 10, power, kind, onChange, state: { lit } };
    f.set = (on, instant) => { if (f.lit === on && !instant) return; f.lit = on; f.state.lit = on; if (instant) f.level = on ? 1 : 0; else if (!on) this.M.fx.burst(f.get(), 5, { kind: SP.SMOKE, c: [0.5, 0.5, 0.5], a: 0.25, size: 0.03, size1: 0.14, v: [0, 0.4, 0], speed: 0.1, life: 1.8, drag: 0.5, stagger: 0.6 }); onChange?.(on, f); this.M.fx.dirty = true; };
    f.get = () => (f.getPos ? f.getPos() : f.pos);
    if (register) f.item = this.ctx.interact.register({ id: id || `magic.${kind}.${this.n++}`, kind, position: getPos ? () => f.get() : f.pos, radius, room, tags: ['magic', 'light'], state: f.state, prompt: '点燃 Light',
      actions: { ignite: () => { if (f.lit) return false; f.set(true); }, extinguish: () => { if (!f.lit) return false; f.set(false); }, use: () => { f.set(!f.lit); this.M.audio(f.lit ? 'ignite' : 'whoosh', f.get(), 0.4); } } });
    this.flames.push(f);
    return f;
  }
  candle(pos, o = {}) {
    const tall = o.short ? false : o.tall ?? this.r() < 0.6, s = o.scale || 1;
    const fx = this.fixture(tall ? 'candle' : 'candle2', pos, this.r() * TAU, { scale: s, interior: o.interior });
    if (!fx) return null;
    return this.addFlame({ pos: [pos[0], pos[1] + ((tall ? 0.16 : 0.1) + 0.018) * s, pos[2]], size: s, lit: !!o.lit, room: o.room, power: o.power ?? 1, onChange: (on) => fx.p.batch.setParams(fx.i, 0, 0, on ? 1 : 0, o.interior ? 10 : 0) });
  }
  lamp(pos, yaw, o = {}) {
    const fx = this.fixture('lamp', pos, yaw, o); if (!fx) return null;
    const f = this.addFlame({ pos: fx.W(LAMP_FLAME), size: 1.9, lit: !!o.lit, kind: 'torch', power: 3, radius: 0.5, room: o.room, onChange: (on) => fx.p.batch.setParams(fx.i, 0, 0, on ? 1 : 0, 0) });
    f.auto = o.auto !== false; f.item.tags.push('lantern');
    if (o.lit) fx.p.batch.setParams(fx.i, 0, 0, 1, 0);
    return f;
  }

  // ------------------------------------------------------------ dynamic props
  /** add(type, pos, {yaw, rot, tint, asleep, interior, room}) — pos is the centre. Use place() for resting on a surface. */
  place(type, ground, o = {}) { const d = MODELS[type]; const s = o.scale || 1; return this.add(type, [ground[0], ground[1] + d.half[1] * s + 0.002, ground[2]], o); }
  add(type, pos, o = {}) {
    const s = this._slot(type); if (!s) return null;
    const def = s.p.def, sc = o.scale || 1;
    const tint = o.tint || (type === 'book' ? this.r.pick(BOOK_COLS) : type === 'urn' ? this.r.pick(URN_COLS) : type === 'trunk' ? this.r.pick([[0.13, 0.065, 0.032], [0.07, 0.075, 0.05], [0.11, 0.04, 0.03], [0.09, 0.06, 0.04]]) : [1, 1, 1]);
    const P = { type, def, i: s.i, batch: s.p.batch, pos: pos.slice(), q: o.rot || Q.yaw(o.yaw || 0), scale: sc, half: def.half.map((h) => h * sc), tint, glow: 0, glowT: 0, hue: 0, open: 0, openT: 0, lit: 0, interior: !!o.interior, home: { pos: pos.slice(), q: o.rot || Q.yaw(o.yaw || 0) }, state: {}, held: false };
    P.batch.setColor(P.i, tint[0], tint[1], tint[2]);
    this._write(P); this._params(P);
    const id = o.id || `magic.${type}.${this.n++}`; P.id = id;
    const phys = this.phys;
    const shape = def.shape && !o.scale ? def.shape : { type: 'box', half: P.half };
    if (phys) {
      P.body = phys.addBody({ id, position: P.pos, quaternion: P.q, shape, mass: (o.mass || def.mass) * sc ** 3, asleep: o.asleep !== false, restitution: type === 'book' ? 0.15 : 0.2, friction: 0.65,
        buoyancy: type === 'cauldron' ? 0.6 : type === 'urn' ? 0.7 : type === 'lantern' ? 1.3 : 1.7, tag: 'magic', userData: P,
        onTransform: (p, q) => { P.pos = p; P.q = q; this._write(P); },
        onCollide: (e) => this._hit(P, e) });
    }
    const actions = {
      levitate: (c) => { if (P.state.broken) return false; P.held = true; P.glowT = 1; P.hue = c.spell === 'accio' ? 0 : 0.15; if (P.body) phys.setKinematic(P.body, true); this.active.add(P); },
      move: (c) => { if (!c.position) return false; P.pos = [c.position[0], c.position[1], c.position[2]]; if (c.rotation) P.q = Q.norm(c.rotation); else if (c.yaw !== undefined) P.q = Q.yaw(c.yaw); if (c.flutter !== undefined) P.openT = c.flutter; this._write(P); if (P.body) { if (!P.body.kinematic) phys.setKinematic(P.body, true); P.body.position[0] = P.pos[0]; P.body.position[1] = P.pos[1]; P.body.position[2] = P.pos[2]; for (let k = 0; k < 4; k++) P.body.quaternion[k] = P.q[k]; P.body._sync?.(); } },
      release: (c) => { P.held = false; P.glowT = 0; P.openT = 0; this.active.add(P); if (P.body) { phys.setTransform(P.body, P.pos, P.q); phys.release(P.body, c.velocity || [0, 0, 0]); } else { P.pos[1] = this.M.world.ground(P.pos) + P.half[1]; P.q = Q.yaw(Q.toYaw(P.q)); this._write(P); } },
    };
    let kind = type === 'book' ? 'book' : 'prop';
    const tags = ['magic', 'levitatable', type];
    if (type === 'lantern') {
      kind = 'candle'; tags.push('lantern');
      P.flame = this.addFlame({ getPos: () => v3.add(P.pos, Q.rot(P.q, v3.scale(def.flame, sc))), size: 1.25 * sc, lit: !!o.lit, power: 1.3, register: false, onChange: (on) => { P.state.lit = on; P.lit = on ? 1 : 0; this._params(P); } });
      P.state.lit = !!o.lit; P.lit = o.lit ? 1 : 0; this._params(P);
      Object.assign(actions, { ignite: () => { if (P.flame.lit) return false; P.flame.set(true); }, extinguish: () => { if (!P.flame.lit) return false; P.flame.set(false); }, use: () => { P.flame.set(!P.flame.lit); this.M.audio('ignite', P.pos, 0.4); } });
    }
    if (type === 'urn') {
      kind = 'breakable'; P.state.broken = false;
      Object.assign(actions, { break: (c) => this.shatter(P, c), repair: (c) => this.repair(P, c) });
      this.urns.push(P);
    }
    if (type === 'book') actions.use = (c) => { this.M.cast('accio', { target: P.item, source: 'player' }); };
    P.item = this.ctx.interact.register({ id, kind, position: () => P.pos, radius: Math.max(0.2, Math.hypot(...P.half) * 0.9), room: o.room, tags, state: P.state, actions,
      prompt: { book: '召唤书本 Summon', lantern: '点灯 Light', urn: '打碎 Break' }[type], body: P.body, shape, halfExtents: P.half, getRotation: () => P.q, magicProp: P });
    if (type === 'urn') { P.item.actions.use = (c) => (P.state.broken ? this.M.cast('reparo', { target: P.item }) : this.shatter(P, c)); }
    if (P.body) P.body.item = P.item;
    this.list.push(P);
    return P;
  }
  active = new Set();
  _write(P) { P.batch.setMatrix(P.i, m4.fromQuat(P.pos, P.q, P.scale, _m)); }
  _params(P) { P.batch.setParams(P.i, P.glow, P.open, P.lit, P.hue + (P.interior ? 10 : 0)); }
  _hit(P, e) {
    if (P.type === 'urn' && e.speed > 4.2 && !P.state.broken && !P.held) { this.ctx.interact.act(P.item, 'break', { source: 'physics', velocity: e.body.velocity }); return; }
    if (e.speed > 2.5) {
      const now = this.M.fx.time; if (now - (this._lastSnd || 0) < 0.08) return; this._lastSnd = now;
      this.M.audio(P.type === 'book' ? 'page' : P.type === 'cauldron' || P.type === 'lantern' ? 'armour' : 'knock', e.point, clamp(e.speed / 10, 0.15, 0.8));
      if (e.speed > 4 && e.normal[1] > 0.6) this.M.fx.burst(e.point, 6, { kind: SP.SMOKE, c: [0.4, 0.36, 0.3], a: 0.18, size: 0.12, size1: 0.4, speed: 0.8, dir: [0, 1, 0], cone: 0.3, life: 1.4, drag: 2 });
    }
  }

  // ------------------------------------------------------------ breaking & mending
  shatter(P, c = {}) {
    if (P.state.broken) return false;
    if (!this.freeSets.length) { const old = this.urns.filter((u) => u.frag).sort((a, b) => a.frag.t - b.frag.t)[0]; if (old) this._restore(old); else return false; }
    const set = this.freeSets.pop(), phys = this.phys;
    P.state.broken = true; P.batch.setVisible(P.i, false);
    const vel = c.velocity ? v3.scale(c.velocity, 0.3) : [0, 0, 0];
    // rest pose for reassembly: upright on the ground below (or home if it fell somewhere odd)
    let rest = { pos: P.pos.slice(), q: Q.yaw(Q.toYaw(P.q)) };
    const gy = this.M.world.ground(P.pos, 0.1);
    if (v3.dist(P.pos, P.home.pos) < 0.4 || !isFinite(gy) || P.pos[1] - gy > 3) rest = { pos: P.home.pos.slice(), q: P.home.q };
    else rest.pos[1] = gy + P.half[1];
    if (P.body) { phys.setKinematic(P.body, true); P.body.collideBodies = false; }
    P.held = false; P.glow = P.glowT = 0;
    const frag = (P.frag = { set, t: this.M.fx.time, rest, pieces: [], rec: 0, mode: 'fall', rt: 0 });
    const push = c.dir ? v3.scale(c.dir, 1.5) : [0, 0, 0];
    for (const s of this.shards) {
      const off = v3.scale(s.center, P.scale), wp = v3.add(P.pos, Q.rot(P.q, off));
      const out = v3.norm([off[0], off[1] * 0.5 + 0.05, off[2]]);
      const pc = { s, pos: wp, q: P.q.slice(), hist: [], off };
      s.batch.setVisible(set, true); s.batch.setColor(set, ...P.tint); s.batch.setParams(set, 0, 0, 0, P.interior ? 10 : 0);
      s.batch.setMatrix(set, m4.fromQuat(wp, P.q, P.scale, _m));
      const v = v3.add(v3.add(v3.scale(Q.rot(P.q, out), rand(0.8, 2.2)), [0, rand(0.5, 1.8), 0]), v3.add(vel, push));
      if (phys) pc.body = phys.addBody({ position: wp, quaternion: P.q, shape: { type: 'sphere', r: 0.028 * P.scale }, mass: 0.15, velocity: v, angularVelocity: v3.scale(randDir(), 8), restitution: 0.3, friction: 0.7, rollingFriction: 6, linearDamping: 0.4, group: 900 + set, transient: true, buoyancy: 0.3,
        onTransform: (p, q) => { if (frag.mode !== 'fall') return; pc.pos = p; pc.q = q; s.batch.setMatrix(set, m4.fromQuat(p, q, P.scale, _m)); } });
      else { pc.pos = [wp[0] + v[0] * 0.3, this.M.world.ground(wp) + 0.03, wp[2] + v[2] * 0.3]; pc.q = Q.norm([R(), R(), R(), R()]); s.batch.setMatrix(set, m4.fromQuat(pc.pos, pc.q, P.scale, _m)); }
      frag.pieces.push(pc);
    }
    P.pos = rest.pos.slice(); P.q = rest.q;
    const fx = this.M.fx, at = frag.pieces[5].pos;
    fx.burst(at, 26, { kind: SP.SHARD, c: [0.8, 0.7, 0.6], a: 0.5, size: 0.012, size1: 0.008, speed: 2.5, grav: 9, drag: 0.5, life: 0.8, floor: gy });
    fx.burst(at, 8, { kind: SP.SMOKE, c: [0.5, 0.45, 0.4], a: 0.2, size: 0.1, size1: 0.45, speed: 0.7, life: 1.6, drag: 2.5 });
    this.M.audio('shatter', at, 0.8);
    return true;
  }
  repair(P, c = {}) {
    const frag = P.frag; if (!P.state.broken || !frag || frag.mode === 'mend') return false;
    frag.mode = 'mend'; frag.rt = 0; frag.dur = c.duration || 1.8;
    frag.pieces.forEach((pc, i) => {
      if (pc.body) { this.phys.removeBody(pc.body); pc.body = null; }
      pc.from = pc.pos.slice(); pc.fq = pc.q.slice();
      pc.to = v3.add(frag.rest.pos, Q.rot(frag.rest.q, pc.off));
      pc.delay = saturate((pc.off[1] / P.scale + 0.2) / 0.4) * 0.35 + R() * 0.1; // bottom first
      pc.swirl = rand(0.6, 1.4) * (i % 2 ? 1 : 1); pc.lift = rand(0.3, 0.7);
      pc.hist.reverse();
    });
    this.M.audio('repair', frag.rest.pos, 0.8);
    return true;
  }
  _restore(P) {
    const frag = P.frag; if (!frag) return;
    for (const pc of frag.pieces) { if (pc.body) this.phys.removeBody(pc.body); pc.s.batch.setVisible(frag.set, false); }
    this.freeSets.push(frag.set);
    P.frag = null; P.state.broken = false; P.pos = frag.rest.pos.slice(); P.q = frag.rest.q;
    P.batch.setVisible(P.i, true); this._write(P);
    if (P.body) { P.body.collideBodies = true; this.phys.setTransform(P.body, P.pos, P.q); this.phys.setKinematic(P.body, false); this.phys.setVelocity(P.body, [0, 0, 0], [0, 0, 0]); }
    P.glow = 1.2; P.glowT = 0; P.hue = 0; this._params(P); this.active.add(P);
  }
  _updateUrns(dt) {
    for (const P of this.urns) {
      const F = P.frag; if (!F) continue;
      if (F.mode === 'fall') {
        F.rec += dt;
        if (F.rec > 1 / 30) { F.rec = 0; for (const pc of F.pieces) if (pc.body && !pc.body.asleep && pc.hist.length < 150) pc.hist.push([pc.pos, pc.q]); }
        continue;
      }
      F.rt += dt; let done = true;
      const C = F.rest.pos;
      for (const pc of F.pieces) {
        const u = saturate((F.rt / F.dur - pc.delay) / 0.55); if (u < 1) done = false;
        const e = easeInOut(u);
        // rewind along the recorded fall, blended with a rising spiral about the axis
        let p, q;
        const H = pc.hist;
        if (H.length > 3) { const f = e * (H.length - 1), i = Math.min(H.length - 2, Math.floor(f)); p = v3.lerp(H[i][0], H[i + 1][0], f - i); q = Q.slerp(H[i][1], H[i + 1][1], f - i); p = v3.lerp(p, pc.to, smoothstep(0.6, 1, e)); if (u === 0) p = pc.from; else p = v3.lerp(pc.from, p, smoothstep(0, 0.15, e)); }
        else { p = v3.lerp(pc.from, pc.to, e); q = pc.fq; }
        const arc = Math.sin(Math.PI * e), rel = v3.sub(p, C), an = arc * pc.swirl * 1.6, cs = Math.cos(an), sn = Math.sin(an), ex = 1 + arc * 0.5;
        p = [C[0] + (rel[0] * cs - rel[2] * sn) * ex, p[1] + arc * pc.lift, C[2] + (rel[0] * sn + rel[2] * cs) * ex];
        q = Q.slerp(Q.mul(Q.yaw(an), q), F.rest.q, smoothstep(0.5, 1, e));
        pc.pos = p;
        pc.s.batch.setMatrix(F.set, m4.fromQuat(p, q, P.scale, _m));
        pc.s.batch.setParams(F.set, 0.25 + arc * 0.9, 0, 0, P.interior ? 10 : 0);
        if (u > 0 && u < 1 && R() < 0.25) this.M.fx.emit({ p, v: v3.scale(randDir(), 0.15), life: rand(0.3, 0.7), size: 0.014, size1: 0.002, c: PAL.paleGold, c1: PAL.gold, a: 2.5, drag: 2 });
      }
      if (done) this._restore(P);
    }
  }

  reset() {
    for (const P of this.list) {
      if (P.frag) this._restore(P);
      P.held = false; P.glow = P.glowT = P.open = P.openT = 0; P.pos = P.home.pos.slice(); P.q = P.home.q;
      if (P.body) { this.phys.setKinematic(P.body, false); this.phys.release(P.body); this.phys.setTransform(P.body, P.pos, P.q); this.phys.setVelocity(P.body, [0, 0, 0], [0, 0, 0]); }
      this._write(P); this._params(P);
    }
    for (const P of this.list) if (P.body) this.phys.sleep(P.body);
  }

  /** Lamps follow the clock unless the player touched them recently. */
  settleClock(force) {
    const W = this.ctx.world, dark = W.night > 0.35 || (W.weather.storm > 0.6 && W.daylight < 0.8);
    if (dark === this._dark && !force) return; this._dark = dark;
    for (const f of this.flames) if (f.auto) f.set(dark, true);
    for (const P of this.list) if (P.auto && P.flame) P.flame.set(dark, true);
  }

  update(dt) {
    for (const P of this.active) {
      P.glow = damp(P.glow, P.glowT, P.glowT > P.glow ? 8 : 2.2, dt); P.open = damp(P.open, P.openT, 7, dt);
      if (Math.abs(P.glow - P.glowT) < 0.003 && Math.abs(P.open - P.openT) < 0.003) { P.glow = P.glowT; P.open = P.openT; this.active.delete(P); }
      this._params(P);
    }
    this._updateUrns(dt);
    for (const f of this.flames) if (f.level !== (f.lit ? 1 : 0)) { f.level = f.lit ? Math.min(1, f.level + dt * 3) : Math.max(0, f.level - dt * 6); }
    this._clk = (this._clk || 0) - dt; if (this._clk <= 0) { this._clk = 2; this.settleClock(false); }
  }
  draw(fx) {
    const cam = this.ctx.camera.position, t = fx.time, W = this.ctx.world;
    for (const f of this.flames) {
      if (f.level <= 0.001) continue;
      const p = f.get(), d = Math.hypot(p[0] - cam[0], p[1] - cam[1], p[2] - cam[2]);
      if (d > 260) continue;
      const fl = 0.86 + 0.08 * Math.sin(t * 11 + f.seed * 7) + 0.06 * Math.sin(t * 23.7 + f.seed * 3) + 0.05 * Math.sin(t * 5.3 + f.seed);
      const L = f.level, s = f.size * (0.4 + 0.6 * easeOut(L)) * (1 + 0.5 * Math.sin(Math.PI * L));
      if (d < 70) {
        let lean = [0, 0, 0];
        if (W.wind.sources.length) { const w = W.windAt(p); lean = [clamp(w[0] * 0.004, -0.04, 0.04), 0, clamp(w[2] * 0.004, -0.04, 0.04)]; }
        const h = 0.055 * s * (0.92 + 0.12 * fl);
        fx.sprite(SP.FLAME, [p[0], p[1] - 0.004, p[2]], 0.016 * s, [1.0, 0.62, 0.26], 5 * L, [lean[0] * s + Math.sin(t * 3 + f.seed) * 0.002, h, lean[2] * s], (f.seed % 1), 0, f.kind === 'torch' && f.size > 2 ? 1.2 : 0.35);
        fx.glow([p[0], p[1] + h * 0.4, p[2]], 0.16 * s, [1.0, 0.55, 0.2], 0.3 * L * fl);
        if (f.power > 1.2) fx.glow([p[0], p[1] + h * 0.4, p[2]], 0.6 * s, [1.0, 0.55, 0.2], 0.12 * L * fl);
      } else fx.mote(p, 0.25 * s, [1.0, 0.6, 0.25], 3 * L * fl);
      if (d < 120) fx.light([p[0], p[1] + 0.06 * s, p[2]], [1.0, 0.56, 0.24], (f.power > 1.2 && f.power < 2 ? 2.2 : 3.4) * f.power * L * fl * (f.lightK || 1), 5 + 2.6 * f.power, f.power > 1.2 ? 0.5 : 0.08);
    }
  }
}
