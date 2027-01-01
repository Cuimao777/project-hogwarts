// Broom flight: lessons, Quidditch drills and matches, and cross-country commutes.
import { clamp, wrapAngle, damp, TAU } from './util.js';

const MOUNT = 0.95;

export class Flight {
  constructor(sim) { this.sim = sim; this.games = new Map(); this.t = 0; }

  game(place) {
    let g = this.games.get(place.id);
    if (!g) {
      g = { place, f: place.field, u: 0, v: 0, h: 14, tu: 30, tv: 0, th: 14, timer: 0, n: 0, score: [0, 0], poss: 0, riders: [], weave: 0 };
      const f = g.f;
      // goal hoops at each end, in field coordinates: goals[0] at -u, goals[1] at +u
      const H = f.hoops?.length ? f.hoops : [-1, 1].flatMap((s) => [-8, 0, 8].map((v) => { const u = s * f.hl * 0.92, h = (f.hoop || 15) + (v ? -2 : 1.5), [x, z] = f.F.w(u, v); return { u, v, h, r: 2.5, pos: [x, f.y + h, z] }; }));
      g.goals = [-1, 1].map((s) => { const L = H.filter((q) => q.u * s > 0); if (!L.length) return { u: s * f.hl * 0.9, v: 0, h: f.hoop || 15, span: 8, L: H.slice(0, 1) }; const avg = (k) => L.reduce((t, q) => t + q[k], 0) / L.length; return { u: avg('u'), v: avg('v'), h: avg('h'), span: Math.max(3, ...L.map((q) => Math.abs(q.v - avg('v')))), L }; });
      this.games.set(place.id, g);
    }
    return g;
  }

  /** Put an agent on a broom. mode: 'lesson'|'drill'|'match'|'free'|'commute' */
  mount(a, mode, o = {}) {
    const R = this.sim.rand;
    a.fl = { mode, phase: 'up', t: 0, home: [a.x, a.y, a.z], seed: R() * 100, ang: R() * TAU, sp: 0, skill: 0.6 + R() * 0.6, game: null, role: a.p.position || 'chaser', side: 0,
      tx: a.x, ty: a.y, tz: a.z, timer: 0, orbit: 0.6 + R() * 0.5, alt: R(), dirn: R() < 0.5 ? 1 : -1, hover: 2 + R() * 6, laps: 0, ...o };
    a.ball = a.throwK = 0; a.flyRole = 0;
    if (o.place?.field) {
      const g = (a.fl.game = this.game(o.place)); g.n++; g.riders.push(a); a.fl.slot = g.n;
      if (a.fl.role === 'reserve') a.fl.role = 'chaser';
      a.fl.lane = g.riders.filter((q) => q !== a && q.fl.side === a.fl.side && q.fl.role === a.fl.role).length;
      if (a.fl.role === 'keeper' && (mode === 'match' || mode === 'drill')) a.flyRole = 1;
    }
    a.y += MOUNT * (a.p.appearance.height / 1.7);
    a.seated = false; a.anim = 'fly'; a.prop = 'broom'; a.vx = a.vy = a.vz = 0; a.indoors = false; a.slope = 0;
    if (o.airborne) { a.fl.phase = 'air'; this._target(a, a.fl, 0); a.x = a.fl.tx; a.y = a.fl.ty; a.z = a.fl.tz; a.fl.sp = 8; a.yaw = R() * TAU; if (a.fl.face !== undefined && a.fl.face !== null) a.yaw = a.fl.face; }
  }
  dismount(a) {
    const f = a.fl; if (!f) return;
    if (f.game) { f.game.n--; const L = f.game.riders, i = L ? L.indexOf(a) : -1; if (i >= 0) L.splice(i, 1); }
    a.fl = null; a.pitch = a.roll = 0; a.ball = a.throwK = a.flyRole = 0; a.vx = a.vy = a.vz = 0; a.speed = 0;
    a.y = f.home[1]; a.x = f.home[0]; a.z = f.home[2];
    a.anim = 'idle';
  }
  land(a, cb) { if (!a.fl) { cb?.(); return; } a.fl.phase = 'land'; a.fl.cb = cb; a.fl.t = 0; }

  update(dt) {
    this.t += dt;
    const R = this.sim.rand;
    for (const g of this.games.values()) {
      if (g.n <= 0) continue;
      g.timer -= dt;
      const f = g.f;
      if (g.timer <= 0) {
        g.timer = 5 + R() * 6;
        const dir = g.poss ? 1 : -1;
        if (g.focus) { const [u, v] = f.F.l(g.focus[0], g.focus[2]); g.timer = 2.5 + R() * 2; g.swing = -(g.swing || 1); g.tu = u + g.swing * (2 + R() * 3); g.tv = v + (R() - 0.5) * 4; g.th = Math.max(6, g.focus[1] - f.y) + (R() - 0.5) * 2; }
        else if (g.ball?.live) {
          // the attack drives toward the opposing hoops in a weaving line
          g.timer = 2.5 + R() * 2.5;
          const G = g.goals[g.poss ? 1 : 0], lim = Math.abs(G.u) - 9;
          g.tu = clamp(g.u + dir * (24 + R() * 12), -lim, lim);
          // an attack that has hung about the hoops too long breaks up
          g.camp = Math.abs(g.u) > lim - 12 ? (g.camp || 0) + 1 : 0;
          if (g.camp > 5 && g.ball.to && !g.ball.shot) { const o = g.riders.find((q) => q.fl.role === 'chaser' && q.fl.phase === 'air' && q.fl.side !== g.poss); if (o) { g.ball.force = o; g.ball.hold = 0; g.camp = 0; } }
          g.weave = -(g.weave || 1);
          const near = clamp(1 - (lim - g.u * dir) / (f.hl * 0.8), 0, 1);
          g.tv = g.weave * (8 + R() * 10) * (1 - near * 0.5) * (g.tight ? 0.7 : 1);
          g.th = (9 + R() * 11) * (1 - near) + (G.h - 1) * near;
        }
        else {
          if (Math.abs(g.u) > f.hl * 0.6 && R() < 0.6) { g.score[g.poss]++; g.poss ^= 1; this.sim.onGoal?.(g); g.tu = 0; }
          else g.tu = clamp(g.u + dir * (20 + R() * 40), -f.hl * 0.8, f.hl * 0.8);
          if (R() < 0.25) g.poss ^= 1;
          g.tv = (R() * 2 - 1) * f.hw * 0.7; g.th = 8 + R() * 14;
        }
      }
      const k = 1 - Math.exp(-dt * (g.focus ? 0.5 : g.ball?.live ? 0.3 : 0.28));
      if (g.ball?.live && !g.focus) {
        // steady advance up the pitch
        const du = g.tu - g.u, dv = g.tv - g.v, d = Math.hypot(du, dv) || 1, st = Math.min(d, 9 * dt);
        g.u += (du / d) * st; g.v += (dv / d) * st; g.h += (g.th - g.h) * k;
        if (d < 6 && g.timer > 0.3) g.timer = 0.3;
      } else { g.u += (g.tu - g.u) * k; g.v += (g.tv - g.v) * k; g.h += (g.th - g.h) * k; }
      this._ball(g, dt);
      this._separate(g, dt);
    }
  }

  /** Keep riders from flying through one another. */
  _separate(g, dt) {
    const L = (g.riders ||= []);
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.fl.phase !== 'air') continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.fl.phase !== 'air') continue;
        const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d2 = dx * dx + dy * dy * 1.5 + dz * dz;
        if (d2 > 9 || d2 < 1e-6) continue;
        const d = Math.sqrt(d2), k = ((3 - d) * 3 * dt) / d;
        a.vx -= dx * k; a.vy -= dy * k; a.vz -= dz * k; b.vx += dx * k; b.vy += dy * k; b.vz += dz * k;
      }
    }
  }

  /** The quaffle: carried under the arm, passed between chasers, shot at the hoops and saved or conceded. */
  _ball(g, dt) {
    if (g.place.kind !== 'pitch') return;
    const B = (g.ball ||= { x: g.f.x, y: g.f.y + 14, z: g.f.z, to: null, from: null, t: 0, dur: 1, fx: 0, fy: 0, fz: 0, hold: 0, live: false, shot: null, passes: 0 });
    const R = this.sim.rand, f = g.f;
    const up = (a) => a && a.fl && a.fl.game === g && a.fl.phase === 'air';
    const chasers = (side) => g.riders.filter((a) => up(a) && a.fl.role === 'chaser' && (side === undefined || a.fl.side === side));
    const send = (to, from) => {
      B.from = from || null; B.to = to; B.shot = null; B.fx = B.x; B.fy = B.y; B.fz = B.z; B.t = 0;
      B.hold = 1.3 + R() * 1.8;
      const d = Math.hypot(to.x - B.x, to.y - B.y, to.z - B.z);
      B.dur = clamp(d / 20, 0.45, 1.5);
      if (to.fl.side !== g.poss) { g.poss = to.fl.side; g.timer = 0; B.passes = 0; } else B.passes++;
    };
    const nearest = (L, x, y, z) => { let b = null, bd = Infinity; for (const a of L) { const d = Math.hypot(a.x - x, a.y - y, a.z - z) + R() * 8; if (d < bd) { bd = d; b = a; } } return b; };
    B.t += dt;

    if (B.shot) {
      const S = B.shot, u = Math.min(1, B.t / B.dur);
      B.x = B.fx + (S[0] - B.fx) * u; B.z = B.fz + (S[2] - B.fz) * u; B.y = B.fy + (S[1] - B.fy) * u + Math.sin(u * Math.PI) * B.dur * 1.2;
      if (u >= 1) {
        g.score[g.poss]++; this.sim.onGoal?.(g);
        const other = g.poss ^ 1, C = chasers(other), K = g.riders.find((a) => up(a) && a.fl.role === 'keeper' && a.fl.side === other);
        const to = K && R() < 0.5 ? K : nearest(C.length ? C : chasers(), B.x, B.y, B.z);
        B.shot = null; B.passes = 0; g.timer = 0;
        if (to) { send(to, null); B.hold = 0.8; } else { B.to = null; B.live = false; }
      }
    } else if (!up(B.to)) {
      const C = chasers();
      B.live = C.length > 1;
      if (!B.live) { B.to = B.from = null; B.t = 0; }
      else { const same = C.filter((a) => a.fl.side === g.poss), L = same.length ? same : C, to = L[Math.floor(R() * L.length)]; B.x = to.x; B.y = to.y + 0.3; B.z = to.z; send(to, null); }
    } else if (B.t > B.dur + B.hold) {
      const a = B.to, side = a.fl.side, dir = side ? 1 : -1, G = g.goals[side ? 1 : 0];
      const [u] = f.F.l(a.x, a.z);
      const mates = chasers(side).filter((q) => q !== a), foes = chasers(side ^ 1);
      const K = g.riders.find((q) => up(q) && q.fl.role === 'keeper' && q.fl.side !== side);
      if (!g.focus && !B.force && a.fl.role === 'chaser' && Math.abs(G.u - u) < 32 && (B.passes > 1 || Math.abs(G.u - u) < 22)) {
        // a shot at goal
        if (K && R() < 0.4) { send(K, a); B.hold = 1.0; }
        else {
          const q = G.L[Math.floor(R() * G.L.length)], [x, z] = f.F.w(q.u + dir * 3, q.v + (R() - 0.5) * q.r);
          B.shot = [x, q.pos[1] + (R() - 0.5) * q.r, z]; B.aim = q; B.from = a; B.to = null; B.fx = B.x; B.fy = B.y; B.fz = B.z; B.t = 0;
          B.dur = clamp(Math.hypot(x - B.x, q.pos[1] - B.y, z - B.z) / 22, 0.6, 1.4);
        }
      } else {
        const steal = foes.length && a.fl.role === 'chaser' && (R() < 0.12 || B.passes > 8 || !mates.length);
        let L = steal || !mates.length ? foes : mates; if (!L.length) L = mates;
        if (up(B.force)) { const o = B.force; B.force = null; send(o, a); }
        else if (L.length) {
          // prefer a team-mate within a sensible passing distance, ahead of the carrier
          let best = null, bk = Infinity;
          for (const q of L) { const d = Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z), [qu] = f.F.l(q.x, q.z); const k = Math.abs(d - 10) + R() * 8 - (g.focus ? 0 : (qu - u) * dir * 0.4); if (k < bk) { bk = k; best = q; } }
          send(best, a);
        } else B.hold += 2;
      }
    }
    if (B.to && !B.shot) {
      const a = B.to, c = Math.cos(a.yaw), s = Math.sin(a.yaw);
      const tx = a.x - c * 0.28 + s * 0.15, ty = a.y + 0.3, tz = a.z + s * 0.28 + c * 0.15;
      const u = Math.min(1, B.t / B.dur);
      B.x = B.fx + (tx - B.fx) * u; B.z = B.fz + (tz - B.fz) * u; B.y = B.fy + (ty - B.fy) * u + Math.sin(u * Math.PI) * B.dur * 1.5;
    }
    // riders' arms follow the play
    for (const a of g.riders) {
      let ball = 0, thr = 0;
      if (B.live) {
        if (a === B.to) {
          const left = B.dur - B.t;
          if (left > 0) { thr = clamp(1 - left / 0.5, 0, 1); }
          else { ball = 1; const rel = B.dur + B.hold - B.t; thr = Math.max(clamp(1 + left / 0.35, 0, 1), clamp(1 - rel / 0.4, 0, 1)); }
        } else if (a === B.from) thr = clamp(1 - B.t / 0.6, 0, 1);
      }
      a.ball = ball; a.throwK = thr;
    }
  }

  _w(f, u, v, h, fl) { const [x, z] = f.F.w(u, v); fl.tx = x; fl.tz = z; fl.ty = f.y + h; }

  _target(a, fl, dt) {
    const g = fl.game; if (!g) return 6;
    const f = g.f, t = this.t + fl.seed;
    fl.face = null; fl.arrive = 0;
    switch (fl.mode) {
      case 'lesson': {
        // alternate hovering in place and gentle laps
        fl.timer -= dt;
        if (fl.timer <= 0) { fl.lap = !fl.lap && this.sim.rand() < 0.75; fl.timer = fl.lap ? 14 + this.sim.rand() * 14 : 5 + this.sim.rand() * 6; }
        if (!fl.lap) { fl.tx = fl.home[0]; fl.tz = fl.home[2]; fl.ty = fl.home[1] + 2 + fl.alt * 3 + Math.sin(t) * 0.3; return 4; }
        fl.ang += dt * 0.22 * fl.skill;
        this._w(f, Math.cos(fl.ang) * f.hl * fl.orbit, Math.sin(fl.ang) * f.hw * fl.orbit, 5 + fl.alt * 8 + Math.sin(t * 0.7) * 1.5, fl);
        return 7 * fl.skill;
      }
      case 'free': {
        fl.ang += dt * 0.2 * fl.skill * fl.dirn;
        const r = fl.orbit * (1 + 0.3 * Math.sin(t * 0.3));
        this._w(f, Math.cos(fl.ang) * f.hl * r, Math.sin(fl.ang * 2) * f.hw * r, 8 + fl.alt * 16 + Math.sin(t * 0.5) * 4, fl);
        return 11 * fl.skill;
      }
      default: {
        const end = fl.side ? 1 : -1;
        switch (fl.role) {
          case 'keeper': {
            // hover in front of the hoops, facing play, and slide across to cover the ball
            const G = g.goals[end > 0 ? 0 : 1], B = g.ball;
            let v = G.v + Math.sin(t * 0.5) * G.span * 0.5, h = G.h - 0.5 + Math.sin(t * 0.4) * 1.2, sp = 7;
            if (B?.live) {
              const [bu, bv] = f.F.l(B.x, B.z), threat = clamp(1 - Math.abs(G.u - bu) / 60, 0, 1);
              v += (clamp(bv, G.v - G.span, G.v + G.span) - v) * threat; h += (clamp(B.y - f.y, G.h - 4, G.h + 3) - h) * threat;
              if (B.shot && B.aim && Math.sign(B.aim.u) === -end) { v = B.aim.v; h = B.aim.h - 0.4; sp = 16; }
              else sp = 7 + threat * 6;
              if (threat > 0.2) fl.face = Math.atan2(B.x - a.x, B.z - a.z);
            }
            if (fl.face === null) { const [cx, cz] = f.F.w(0, 0); fl.face = Math.atan2(cx - a.x, cz - a.z); }
            fl.arrive = 4;
            this._w(f, G.u + end * 3.5, v, h, fl); return sp;
          }
          case 'seeker': {
            fl.ang += dt * 0.16;
            if (g.ball?.live && !g.focus) {
              // circle above the play, diving through it now and then
              const dive = Math.max(0, Math.sin(t * 0.21)) ** 6, q = this.t * 0.5 + fl.side * 2.6;
              this._w(f, clamp(g.u + Math.cos(q) * 16, -f.hl * 0.85, f.hl * 0.85), clamp(g.v + Math.sin(q) * 11, -f.hw, f.hw), Math.max(4, g.h + 8 - dive * 11 + fl.side * 1.5), fl);
              return 15 + dive * 12;
            }
            if (g.focus) { const q = this.t * 0.9 + fl.side * 2.5; this._w(f, g.u + Math.cos(q) * 11, g.v + Math.sin(q) * 7, g.h + 3 + fl.side * 1.2 + Math.sin(t) * 1, fl); return 18; }
            const dive = Math.max(0, Math.sin(t * 0.21)) ** 6;
            this._w(f, Math.cos(fl.ang) * f.hl * 0.75, Math.sin(fl.ang * 1.3) * f.hw * 0.9, 30 - dive * 24 + Math.sin(t) * 2, fl);
            return 14 + dive * 14;
          }
          case 'beater': {
            fl.ang += dt * 0.5;
            if (g.focus) { const q = -this.t * 0.85 + fl.slot * 2.4; this._w(f, g.u + Math.cos(q) * 10, g.v + Math.sin(q) * 6.5, g.h + 0.5 + (fl.alt - 0.3) * 3.5 + Math.sin(t) * 0.8, fl); return 17; }
            const q = g.ball?.live ? 0.55 : g.tight ? 0.65 : 1; this._w(f, clamp(g.u + Math.cos(fl.ang) * 22 * q, -f.hl, f.hl), clamp(g.v + Math.sin(fl.ang) * 14 * q, -f.hw, f.hw), g.h + 4 * q + Math.sin(t) * 3, fl); return 15; }
          case 'ref': this._w(f, g.u * 0.7, g.v * 0.5 - 10, g.h + 8, fl); return 10;
          default: {
            fl.ang += dt * (0.45 + fl.alt * 0.3) * fl.dirn;
            if (g.focus) {
              // a wheeling pack, each rider on its own line so that they keep their speed up
              const q = this.t * 1.15 + fl.slot * 0.4 + fl.side * 0.2, r = 6 + (fl.slot % 3) * 1.4;
              this._w(f, g.u + Math.cos(q) * r * 1.3, g.v + Math.sin(q) * r * 0.8, Math.max(4, g.h + ((fl.slot % 4) - 1.5) * 1.0 + Math.sin(q * 2) * 0.6), fl); return 17;
            }
            const B = g.ball;
            if (B?.live) {
              // chasers fly in a loose arrowhead up the pitch; defenders mark them from the goal side
              const dir = g.poss ? 1 : -1, att = fl.side === g.poss, ln = fl.lane % 3;
              const lim = Math.abs(g.goals[1].u) - 6;
              // each rider weaves across the line of attack, which keeps everyone moving even in a stalled play
              const adv = Math.min(1, Math.abs(g.tu - g.u) / 10), wv = 1.3 - adv * 0.6;
              const ph = this.t * 1.1 + ln * 2.1 + fl.side * 1.0;
              const lat = [0, 6, -6][ln] * (g.tight ? 0.85 : 1) + Math.sin(ph) * 7 * wv;
              const lead = (ln ? -2 : 4) + Math.cos(ph) * 8 * wv + (B.to === a ? 3 : 0);
              const cu = clamp(g.u + dir * 10 * adv, -lim + 10, lim - 10);
              const u = clamp(cu + dir * (lead + (att ? 0 : 4)), -lim, lim);
              const v = clamp(g.v + lat * (att ? 1 : 0.8) + (att ? 0 : 2.5), -f.hw * 0.9, f.hw * 0.9);
              this._w(f, u, v, Math.max(5, g.h + [0, 2, -2][ln] + (att ? 0 : 1) + Math.sin(t * 0.8) * 1.2), fl);
              fl.arrive = 5;
              return 14 + fl.skill * 5;
            }
            const r = (5 + fl.orbit * 8) * (g.tight ? 0.75 : 1);
            this._w(f, clamp(g.u + Math.cos(fl.ang) * r * 1.4 + end * 3, -f.hl * 0.95, f.hl * 0.95), clamp(g.v + Math.sin(fl.ang) * r, -f.hw, f.hw), Math.max(4, g.h + (fl.alt - 0.5) * 8), fl);
            return 13 + fl.skill * 5;
          }
        }
      }
    }
  }

  step(a, dt) {
    const fl = a.fl; fl.t += dt;
    const mountY = fl.home[1] + MOUNT * (a.p.appearance.height / 1.7);
    let maxSp = 8, arrive = 6;
    if (fl.phase === 'up') {
      fl.tx = a.x + Math.sin(a.yaw) * 2; fl.tz = a.z + Math.cos(a.yaw) * 2; fl.ty = mountY + 4; maxSp = 4; arrive = 2;
      if (fl.t > 1.6 || a.y > mountY + 2.5) { fl.phase = 'air'; fl.t = 0; }
    } else if (fl.phase === 'land') {
      const d = Math.hypot(fl.home[0] - a.x, fl.home[2] - a.z);
      fl.tx = fl.home[0]; fl.tz = fl.home[2]; fl.ty = mountY + Math.min(12, d * 0.25);
      maxSp = fl.mode === 'commute' ? 24 : 14; arrive = 8;
      if ((d < 0.8 && a.y - mountY < 0.5) || fl.t > 60) { const cb = fl.cb; this.dismount(a); cb?.(); return; }
    } else if (fl.mode === 'commute') {
      const d = Math.hypot(fl.dest[0] - a.x, fl.dest[2] - a.z);
      if (d < 30) { fl.home = fl.dest; fl.phase = 'land'; fl.t = 0; return; }
      const ux = (fl.dest[0] - a.x) / d, uz = (fl.dest[2] - a.z) / d;
      const look = Math.min(d, 60);
      fl.tx = a.x + ux * look - uz * fl.lane; fl.tz = a.z + uz * look + ux * fl.lane;
      fl.timer -= dt;
      if (fl.timer <= 0) { fl.timer = 0.5; const T = this.sim.terrain; let m = -1e9; for (let k = 0; k <= 4; k++) m = Math.max(m, T.heightFast(a.x + ux * k * 30, a.z + uz * k * 30)); fl.ground = Math.max(m, 0); }
      fl.ty = Math.max(fl.ground + 18 + fl.alt * 14, Math.min(fl.ground + 60, fl.dest[1] + d * 0.3));
      if (d < 150) fl.ty = Math.max(fl.ground + 8, fl.dest[1] + d * 0.25);
      maxSp = 24 * (fl.boost || 1); arrive = 1;
    } else { maxSp = this._target(a, fl, dt); arrive = fl.arrive || (fl.mode === 'lesson' && !fl.lap ? 3 : fl.game?.focus ? 4 : 10); }

    let dx = fl.tx - a.x, dy = fl.ty - a.y, dz = fl.tz - a.z;
    const d = Math.hypot(dx, dy, dz) || 1e-3;
    const sp = maxSp * Math.min(1, d / arrive + (fl.phase === 'land' ? 0.08 : 0.15));
    const k = 1 - Math.exp(-dt * (fl.phase === 'air' ? 1.6 : 2.5));
    a.vx += ((dx / d) * sp - a.vx) * k; a.vy += ((dy / d) * sp - a.vy) * k; a.vz += ((dz / d) * sp - a.vz) * k;
    a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
    if (a.y < mountY && fl.phase !== 'air') a.y = Math.max(a.y, mountY - 0.2);
    const hs = Math.hypot(a.vx, a.vz);
    a.speed = hs;
    let turn = 0;
    if (fl.face != null && fl.phase === 'air') { const want = wrapAngle(fl.face - a.yaw); a.yaw = wrapAngle(a.yaw + clamp(want, -2.5 * dt, 2.5 * dt)); }
    else if (hs > 0.8) { const want = Math.atan2(a.vx, a.vz); turn = wrapAngle(want - a.yaw); a.yaw = wrapAngle(a.yaw + clamp(turn, -2.5 * dt, 2.5 * dt) * Math.min(1, dt * 6 + 0.02)); }
    // positive yaw change turns toward +X when facing +Z, i.e. to the rider's left => negative roll
    a.roll = damp(a.roll, clamp(-turn * 1.2, -0.8, 0.8) * Math.min(1, hs / 8), 4, dt);
    a.pitch = damp(a.pitch, clamp(Math.atan2(a.vy, Math.max(hs, 3)), -0.7, 0.7), 4, dt);
  }
}
