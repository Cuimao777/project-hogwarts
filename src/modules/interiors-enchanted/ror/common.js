// Pieces shared by the five forms.
import { m4, v3, clamp, damp } from '../../../engine/math.js';
import { buildSurround, DOOR } from './door.js';
import { wall, floor, onWall } from './arch.js';
import * as P from './props.js';
import { WARM, CANDLE } from './room.js';

export const PI = Math.PI;

/** Entrance wall on z = z0 with the doorway, plus the inner face of the door surround. */
export function entrance(room, g, { w = room.W, h = room.H, z = 0, mat = 'stone', holes = [], o = {}, depth = 0.3, col = true, x = 0 } = {}) {
  g.m(mat);
  const door = { x: -x, y: 0, w: DOOR.w, h: DOOR.h, pointed: DOOR.pointed, depth: 0 };
  let hs;
  onWall(g, x, 0, z, 0, 1, () => { hs = wall(g, w, h, [door, ...holes], { seg: 14, ...o }); });
  const s = buildSurround(room.mats, { depth, plain: true, stone: o.stone || 'trim', gem: room.def.spill });
  g.push(m4.compose([0, 0, z])); g.append(s); g.pop();
  if (col) {
    const l = DOOR.w / 2;
    const x0 = x - w / 2, x1 = x + w / 2;
    room.solid((x0 - l) / 2, 0, z - 0.5, -l - x0, h, 1, 0, { noOcc: true });
    room.solid((x1 + l) / 2, 0, z - 0.5, x1 - l, h, 1, 0, { noOcc: true });
    room.solid(0, DOOR.h, z - 0.5, DOOR.w, Math.max(0.5, h - DOOR.h), 1, 0, { noOcc: true });
  }
  return hs;
}

/** Four-sided collision shell and floor. */
export function shellCols(room, x0 = -room.W / 2, x1 = room.W / 2, z0 = 0, z1 = room.D, h = room.H) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, w = x1 - x0, d = z1 - z0, o = { noOcc: true };
  room.solid(cx, -1, cz, w + 2, 1, d + 2, 0, o);
  room.solid(x0 - 0.5, 0, cz, 1, h, d, 0, o); room.solid(x1 + 0.5, 0, cz, 1, h, d, 0, o);
  room.solid(cx, 0, z1 + 0.5, w, h, 1, 0, o);
  room.solid(cx, h, cz, w, 1, d, 0, o);
}

/** The three far walls of a box room. fn(side, width) returns holes. sides: 'left' (x=-W/2), 'right', 'back'. */
export function walls(room, g, mat, fn, { w = room.W, d = room.D, h = room.H, o = {}, z0 = 0, backH = h } = {}) {
  const out = {};
  const sides = { left: [-w / 2, (z0 + d) / 2, 1, 0, d - z0], right: [w / 2, (z0 + d) / 2, -1, 0, d - z0], back: [0, d, 0, -1, w] };
  for (const [k, [x, z, nx, nz, len]] of Object.entries(sides)) {
    g.m(mat);
    const M = m4.compose([x, 0, z], Math.atan2(nx, nz));
    let hs;
    g.push(M); hs = wall(g, len, k === 'back' ? backH : h, fn(k, len) || [], o); if (o.after) o.after(g, k, len, hs); g.pop();
    out[k] = { holes: hs, M, at: (p) => m4.transformPoint(M, p), n: [nx, 0, nz], len };
  }
  return out;
}

export function flames(room, pts, { s = 1, I = 5, glow = 0.14, col = [1, 0.62, 0.3] } = {}) {
  for (const p of pts) {
    room.fx.flame([p[0], p[1] - 0.005, p[2]], 0.022 * s, 0.075 * s, I, col);
    if (glow) room.fx.glow([p[0], p[1] + 0.04 * s, p[2]], 0.35 * s, col, glow);
  }
}
export function fire(room, p, w = 0.5, h = 0.7, I = 5, n = 5) {
  const R = room.R;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283, r = i ? w * 0.28 : 0, k = i ? R.range(0.55, 0.85) : 1;
    room.fx.flame([p[0] + Math.cos(a) * r, p[1] - 0.03, p[2] + Math.sin(a) * r * 0.7], w * 0.42 * k + 0.05, h * k, I * (i ? 0.7 : 1), [1, 0.55, 0.22], 1);
  }
  room.fx.glow([p[0], p[1] + h * 0.4, p[2]], w * 2.2, [1, 0.5, 0.2], 0.22);
  (room.fires ||= []).push(p);
}
/** Place a builder at pos/yaw and return transformed points. */
export function place(g, pos, yaw, fn, s = 1) {
  const M = m4.compose(pos, yaw, s); g.push(M); const r = fn(g); g.pop();
  const T = (p) => m4.transformPoint(M, p);
  return Array.isArray(r) ? (typeof r[0] === 'number' ? T(r) : r.map(T)) : r;
}
export function hangChandelier(room, g, p, r, n, drop, { i = 30, rad = 16, mat = 'iron', c = CANDLE } = {}) {
  const pts = place(g, p, room.R() * 3, () => P.chandelier(g, r, n, drop, mat));
  flames(room, pts, { s: 1.4, glow: 0.10 });
  room.fx.glow([p[0], p[1] + 0.3, p[2]], r * 2.0, [1, 0.55, 0.25], 0.06);
  return room.lamp([p[0], p[1] + 0.2, p[2]], i, rad, c, { flicker: 0.05 });
}
export function torch(room, g, p, yaw, { s = 1.3, i = 14, rad = 11, c = WARM } = {}) {
  const f = place(g, p, yaw, () => P.sconce(g, s));
  fire(room, f, 0.22 * s, 0.42 * s, 5, 3); room.fires.pop();
  return room.lamp([f[0] + Math.sin(yaw) * 0.5, f[1] + 0.3, f[2] + Math.cos(yaw) * 0.5], i, rad, c, { flicker: 0.14 });
}
export function standCandelabra(room, g, p, { i = 8, rad = 8, h = 1.5 } = {}) {
  flames(room, place(g, p, 0.3, () => P.candelabra(g, h)));
  room.post(p[0], p[1], p[2], 0.2, h, { walk: false });
  return room.lamp([p[0], p[1] + h + 0.35, p[2]], i, rad, CANDLE, { flicker: 0.08 });
}
export function tableCandle(room, g, p, o = {}) {
  const f = place(g, p, 0, () => P.candlestick(g, o.h || 0.2)); flames(room, [f]);
  if (o.i !== 0) room.lamp([f[0], f[1] + 0.25, f[2]], o.i || 2.5, o.r || 5, CANDLE, { flicker: 0.08 });
}
export function motes(room, min, max, n, col = [1, 0.85, 0.6], I = 1.5, lit = false, r = 0.012) {
  const R = room.R;
  for (let i = 0; i < n; i++) room.fx.mote([R.range(min[0], max[0]), R.range(min[1], max[1]), R.range(min[2], max[2])], r * R.range(0.6, 1.4), col, I, R.range(0.4, 1.5), lit);
}

/** A prop that magic can levitate and move; falls back to the floor when released. */
export function movable(room, id, proto, pos, { kind = 'prop', radius = 0.4, yaw = 0, lift = 0.2, extra = {}, prompt, use, tags = [] } = {}) {
  const h = room.mover(proto, pos, yaw);
  const S = room.env.S;
  const o = { h, home: pos.slice(), vel: [0, 0, 0], held: false, rest: true, yaw, spin: 0, floorY: pos[1] };
  const it = room.item({
    id, kind, radius, tags: ['levitatable', ...tags], position: () => [h.pos[0], h.pos[1] + lift, h.pos[2]], state: { held: false }, prompt,
    actions: {
      levitate: () => { o.back = null; o.held = true; o.rest = false; it.state.held = true; },
      move: (c) => { if (!c.position) return false; o.back = null; const l = room.l(c.position); h.pos = [l[0], l[1] - lift, l[2]]; if (c.yaw !== undefined) o.yaw = c.yaw - room.yaw; o.held = true; o.rest = false; h.set(h.pos, o.yaw); },
      release: (c) => { o.held = false; it.state.held = false; const v = c?.velocity || [0, 0, 0]; const cs = Math.cos(room.yaw), sn = Math.sin(room.yaw); o.vel = [v[0] * cs - v[2] * sn, v[1], v[0] * sn + v[2] * cs]; o.rest = false; },
      repair: () => { if (o.rest && !o.back && v3.dist(h.pos, o.home) < 0.05) return false; o.held = false; it.state.held = false; o.back = { from: h.pos.slice(), t: 0 }; o.rest = true; },
      ...(use ? { use: (c) => use(o, c) } : {}), ...extra,
    },
  });
  o.item = it; o.hop = 0;
  o.toss = (v = 3) => { if (o.held) return; o.vel = [(Math.random() - 0.5), v, (Math.random() - 0.5)]; o.spin = 6; o.rest = false; };
  room.anim((dt) => {
    if (o.back && dt > 0) { o.back.t = Math.min(1, o.back.t + dt * 1.2); const k = o.back.t * o.back.t * (3 - 2 * o.back.t), p = v3.lerp(o.back.from, o.home, k); p[1] += Math.sin(k * PI) * 0.8; h.set(p, o.yaw); if (k >= 1) o.back = null; return; }
    if (o.held || o.rest || dt <= 0) return;
    o.vel[1] -= 9.8 * dt;
    const p = [h.pos[0] + o.vel[0] * dt, h.pos[1] + o.vel[1] * dt, h.pos[2] + o.vel[2] * dt];
    const w = room.w(p), gy = room.ctx.collision.groundAt(w[0], w[2], w[1] + 0.3, { terrain: false }).y - room.origin[1];
    const fy = isFinite(gy) && gy > -20 ? gy : 0;
    if (p[1] <= fy && o.vel[1] < 0) {
      p[1] = fy;
      if (o.vel[1] < -2.5) { o.vel = [o.vel[0] * 0.5, -o.vel[1] * 0.3, o.vel[2] * 0.5]; S.audio('knock', w, 0.3); } else { o.vel = [0, 0, 0]; o.rest = true; o.spin = 0; }
    }
    o.yaw += o.spin * dt; o.spin *= 0.97;
    h.set(p, o.yaw);
  });
  return o;
}
/** A flame group that spells can light and snuff. build(fx) fills the effect geometry in room space. */
export function flameItem(room, id, p, build, { lit = true, kind = 'torch', light = null, radius = 0.6, prompt } = {}) {
  const h = room.mover((f) => { const save = room.fx; room.fx = f; build(f); room.fx = save; }, [0, 0, 0], 0, { fx: true, pad: 3 });
  const o = { lit, k: lit ? 1 : 0, flare: 0, h };
  const L = light ? { p: room.w(light.p || p), r: light.r || 10, c: light.c || WARM, i: 0 } : null;
  if (L) room.dyn.push(L);
  const set = (on) => { o.lit = on; it.state.lit = on; if (on) o.flare = 0.6; };
  const it = room.item({ id, kind, position: p, radius, state: { lit }, prompt: prompt || (() => (o.lit ? '熄灭 | Snuff the flame' : '点燃 | Light the flame')), actions: { ignite: () => set(true), extinguish: () => set(false), use: () => { set(!o.lit); room.env.S.audio(o.lit ? 'ignite' : 'whoosh', room.w(p), 0.5); } } });
  o.set = set; o.item = it;
  const ph = Math.random() * 10;
  room.anim((dt, t) => {
    o.k = dt > 0 ? damp(o.k, o.lit ? 1 : 0, 5, dt) : o.lit ? 1 : 0; o.flare = Math.max(0, o.flare - dt);
    h.fade(1 - o.k);
    if (L) L.i = (light.i || 10) * o.k * (1 + o.flare) * (0.9 + 0.06 * Math.sin(t * 9 + ph) + 0.04 * Math.sin(t * 14.3 + ph));
  });
  return o;
}
export { P, floor, onWall, WARM, CANDLE, clamp, damp, v3, m4 };
