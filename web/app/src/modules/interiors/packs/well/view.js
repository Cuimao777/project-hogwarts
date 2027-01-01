// GPU side of the well: batches, visibility, lighting, mover effects.
import * as M from './geom.js';
import { Geo, m4, clamp } from '../../core/geo.js';
import { buildAll } from './build.js';
import { BANDS } from './shell.js';
import { W_CASTLE } from '../../fabric/shell.js';

// One continuous look for the whole shaft: lamplight gathers low down, daylight pours in from the clerestory.
export const LOOK = { shaft: 1, engine: 0.22, bounce: [0.2, 0.115, 0.06], topFall: 0.35, day: 0.62, dayFloor: 0.2, base: [0.012, 0.014, 0.02], fill: [0.012, 0.008, 0.005], haze: 0.006, min: 0.75, sun: 1, grime: 0.5 };
// share of lamplight kept in full daylight, at the foot and at the head of the shaft
export const DAY_LAMPS = [0.5, 0.15];

/**
 * The renderer spreads the bounce of every light in a room evenly through it. With a hundred lamps stacked
 * through seventeen storeys that flattens the shaft, so widen the absorbing area it assumes for this one room
 * and let its daylight fall from above. Purely cosmetic; skipped when the renderer does not expose it.
 */
const RUNE_IDLE = 0.05;
export const ROOM_TUNE = { surf: 3.5, day: 1.0, dirK: 0.8 };
function tameRoomBounce(ctx) {
  try {
    const e = ctx.services.get('atmosphere')?._debug?.rooms?.byId?.get('stair_well');
    if (!e || !(e.surf > 0) || e.wellTuned) return;
    e.wellTuned = true;
    e.surf *= ROOM_TUNE.surf;
    if (typeof e.dayF === 'number') { e.dayF *= ROOM_TUNE.day; e.dirK = ROOM_TUNE.dirK; e.wdir = [0, 1, 0]; }
  } catch (err) { /* optional */ }
}

export function initView(W, ctx) {
  const well = W.well; if (!well) return;
  const R = W.R, cell = well.cell, { ox, oy, oz } = well;
  const t0 = performance.now();

  // ---- look slots
  cell.look = { ...LOOK };
  R.initCell(cell);
  const slots = BANDS.slice(1).map(() => cell.slot);
  let dayK = -1;
  const writeLooks = () => {
    Object.assign(cell.look, LOOK);
    const dim = 1 - 0.6 * Math.max(0, dayK);
    W.mats.setRoom(cell.slot, { ...LOOK, bounce: LOOK.bounce.map((v) => v * dim), fill: LOOK.fill.map((v) => v * dim), center: [ox, oz], y: oy, h: M.TOP, half: [15, 15], yaw: 0, winDir: [0, 0], group: cell.gid || cell.zg, zone: cell.zone, min: R.force ?? LOOK.min, gain: R.force != null ? 0 : 1 });
    W.mats.flush();
  };
  well.look = LOOK; well.writeLooks = writeLooks;
  let forced = R.force;
  tameRoomBounce(ctx);

  const B = buildAll(well, slots);
  const buildMs = performance.now() - t0;
  const batches = [];
  let tris = 0, loTris = 0;
  const add = (g, o) => { const b = ctx.scene.add(g, { layers: 'interior', visible: false, castShadow: false, shelter: false, ...o }); batches.push(b); return b; };
  const chunks = B.chunks.map((c) => {
    tris += (c.shell.icount + c.hi.icount) / 3; loTris += (c.shell.icount + c.lo.icount) / 3;
    const sun = c.y1 > 40;
    return { ...c, shell: add(c.shell, { name: 'well.shell' + c.band }),
      det: add([{ mesh: c.hi, distance: 40 }, { mesh: c.lo, distance: 400 }], { name: 'well.det' + c.band, castShadow: sun, shadowDistance: 90 }), hi: null, lo: null };
  });
  const occ = add(B.occ, { name: 'well.occ', shadowOnly: true, doubleSided: true, castShadow: true, shadowDistance: 160 });
  const fx = B.fx.icount ? add(B.fx, { name: 'well.fx' }) : null;

  // ---- lights & sprites
  let on = false;
  cell.gate = () => on;
  cell.level = 1;
  for (const l of B.lights) { l.cell = cell; W.extraLights.push(l); }
  for (const s of B.sprites) { s.cell = cell; s.on0 = 1; s.on = 0; W.extraSprites.push(s); }
  R.dirty = true;
  // lamps burn low while daylight fills the shaft
  const keep = (y) => DAY_LAMPS[0] + (DAY_LAMPS[1] - DAY_LAMPS[0]) * clamp((y - oy - 6) / 60, 0, 1);
  const lamps = B.lights.filter((l) => l.mode === 'room');
  for (const l of lamps) l.keepDay = keep(l.wy);
  for (const s of B.sprites) { s.i0 = s.i; s.keepDay = 0.3 + 0.7 * keep(s.wy); }
  const setDay = (d) => {
    dayK = d;
    const k = R.force != null ? 0 : d;
    for (const l of lamps) l.on = 1 + (l.keepDay - 1) * k;
    for (const s of B.sprites) { s.i = s.i0 * (1 + (s.keepDay - 1) * k); R.writeSprite(s); }
    writeLooks();
  };
  const daylight = () => clamp(ctx.world.daylight ?? 0, 0, 1);

  // ---- movers
  const movers = B.movers.map((mv) => {
    const m = mv.f.mover; if (!m) return null;
    tris += mv.gs[0].icount / 3; loTris += mv.gs[1].icount / 3;
    mv.m = m;
    mv.batch = add([{ mesh: mv.gs[0], distance: 45 }, { mesh: mv.gs[1], distance: 400 }], { name: 'well.mover.' + m.key, dynamic: true, params: [cell.slot, 1, RUNE_IDLE, 0], castShadow: mv.f.a >= 6, shadowDistance: 80, boundsPadding: 1 });
    mv.gs = null; mv.dust = 0; m.view = mv;
    return mv;
  }).filter(Boolean);

  // ---- gates: iron railings that rise out of the floor when a stair is away
  const gates = [];
  for (const Lv of well.model.levels) for (const g of Lv.gates) { g.y = Lv.y; gates.push(g); }
  const gg = new Geo(512);
  gg.m('iron');
  gg.bx(-0.5, 0.95, -0.03, 0.5, 1.02, 0.03); gg.bx(-0.5, 0.1, -0.02, 0.5, 0.15, 0.02);
  for (let i = 0; i < 8; i++) { const x = -0.5 + (i + 0.5) / 8; gg.bx(x - 0.008, 0, -0.015, x + 0.008, 1.1, 0.015, 'yY'); }
  gg.m('bronze'); for (let i = 0; i < 8; i++) { const x = -0.5 + (i + 0.5) / 8; gg.bx(x - 0.014, 1.1, -0.02, x + 0.014, 1.16, 0.02, 'y'); }
  const gb = ctx.scene.addInstances(gg, { name: 'well.gates', capacity: Math.max(1, gates.length), count: gates.length, dynamic: true, layers: 'interior', visible: false, castShadow: false });
  batches.push(gb);
  const _m = new Float32Array(16);
  gates.forEach((g, i) => {
    g.i = i; g.k = g.closed ? 1 : 0;
    g.cx = (g.a[0] + g.b[0]) / 2 + g.n[0] * 0.12; g.cz = (g.a[1] + g.b[1]) / 2 + g.n[1] * 0.12;
    g.len = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]); g.yaw = Math.atan2(-(g.b[1] - g.a[1]), g.b[0] - g.a[0]);
    gb.setParams(i, cell.slot, 0, 0, 0);
  });
  const putGate = (g) => { gb.setMatrix(g.i, m4.compose([ox + g.cx, oy + g.y - 0.02, oz + g.cz], g.yaw, [g.len, Math.max(0.001, g.k), 1], _m)); gb.setVisible(g.i, g.k > 0.02); };
  gates.forEach(putGate);

  // ---- effects
  const P = ctx.particles;
  const wp = (m, s, off = 0, dy = 0) => { const q = m.f.sh.at(clamp(s, 0, m.f.sh.len)); return well.toW(M.xf3(m.pose, [q[0] + q[4] * off, q[1] + dy, q[2] - q[3] * off])); };
  const near = (p, d = 70) => { const c = ctx.camera.position; return Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < d; };
  const DUST = [0.5, 0.44, 0.36];
  const puff = (p, k = 1) => {
    if (!P) return;
    P.emit({ position: p, count: Math.round(10 * k), radius: 0.8, box: [1.2, 0.2, 1.2], velocity: [0, 0.25, 0], speed: 0.9, radial: 0.8, life: 3.2, size: 0.6, sizeEnd: 2.2, color: DUST, alpha: 0.28, alphaEnd: 0, additive: 0.15, intensity: 0.5, shape: 'smoke', drag: 1.6, gravity: -0.05, turbulence: 0.4, fadeIn: 0.15 });
    P.emit({ position: p, count: Math.round(40 * k), radius: 1.2, velocity: [0, -0.3, 0], speed: 1.4, life: 2.6, size: 0.025, sizeEnd: 0.015, color: [0.9, 0.75, 0.55], alpha: 0.9, alphaEnd: 0, additive: 0.6, intensity: 0.8, shape: 'flake', drag: 1.2, gravity: 1.6, turbulence: 0.5 });
  };
  const trickle = (m) => {
    if (!P) return;
    const sh = m.f.sh, s = ((m.view.dustN = (m.view.dustN || 0) + 1) * 0.618 % 1) * sh.len, side = m.view.dustN % 2 ? 1 : -1;
    const p = wp(m, s, side * sh.hw, -0.5);
    P.emit({ position: p, count: 3, radius: 0.4, velocity: [0, -0.4, 0], speed: 0.3, life: 3.0, size: 0.45, sizeEnd: 1.7, color: DUST, alpha: 0.2, alphaEnd: 0, additive: 0.15, intensity: 0.5, shape: 'smoke', drag: 1, gravity: 0.25, turbulence: 0.5, fadeIn: 0.2 });
    P.emit({ position: p, count: 18, radius: 0.6, velocity: [0, -0.5, 0], speed: 0.5, life: 2.4, size: 0.03, sizeEnd: 0.015, color: [1, 0.8, 0.55], alpha: 1, alphaEnd: 0, additive: 0.7, intensity: 1, shape: 'flake', drag: 0.8, gravity: 2.2, turbulence: 0.6 });
  };
  const place = (mv) => {
    const p = mv.m.pose, j = mv.m.shake * 0.012, t = mv.m.t;
    mv.batch.setTRS(0, ox + p.x + Math.sin(t * 71) * j, oy + p.y + Math.sin(t * 53 + 1) * j, oz + p.z + Math.cos(t * 61) * j, p.yaw);
    for (const L of mv.lamps) { const w = M.xf3(p, L.p); L.s.wx = ox + w[0]; L.s.wy = oy + w[1]; L.s.wz = oz + w[2]; R.moveSprite(L.s); }
    for (const L of [mv.light, mv.glow]) { const w = M.xf3(p, L.p); L.l.wx = ox + w[0]; L.l.wy = oy + w[1]; L.l.wz = oz + w[2]; }
  };
  movers.forEach(place);
  for (const mv of movers) { mv.light.l.keepDay = Math.max(0.45, keep(mv.light.l.wy)); for (const L of mv.lamps) L.s.keepDay = 0.6; }
  setDay(daylight());
  const rune = (mv, k) => { if (Math.abs((mv.rk ?? 0) - k) < 0.02 && k !== 0) return; mv.rk = k; mv.batch.setParams(0, cell.slot, 1, RUNE_IDLE + (1.4 - RUNE_IDLE) * k, 0); };
  const ends = (m, fn) => { fn(wp(m, 0, 0, 0.1)); fn(wp(m, m.f.sh.len, 0, 0.1)); };
  const sound = (name, p, volume, rate = 1) => ctx.events.emit('audio:play', { name, position: p.slice(), volume, rate });
  well.onMover = (m, ev, dt) => {
    const mv = m.view; if (!mv) return;
    place(mv);
    if (ev === 'rest') { mv.glow.l.on = 0; rune(mv, 0); syncCalls(mv, true); if (!on || (ctx.isCapture && !m.held)) for (const g of m.gates) { g.k = g.closed ? 1 : 0; putGate(g); } return; }
    if (ev === 'start') {
      syncCalls(mv, false);
      sound('stair_grind', m.position, 0.8, 0.9);
      mv.snd = Math.max(0.05, m.duration - 0.55 - 4.5 / 0.85);
      if (on && near(m.position)) { ends(m, (p) => { puff(p, 1.2); ctx.events.emit('fx:burst', { kind: 'dust', position: p, scale: 1.6, intensity: 0.8 }); }); }
    } else if (ev === 'land') {
      if (on && near(m.position)) ends(m, (p) => { puff(p, 1.5); ctx.events.emit('fx:burst', { kind: 'dust', position: p, scale: 2, intensity: 1 }); });
    } else if (ev === 'tick') {
      mv.glow.l.on = Math.sin(Math.PI * clamp(m.progress, 0, 1)); rune(mv, Math.min(1, mv.glow.l.on * 2.5));
      if (mv.snd > 0 && (mv.snd -= dt) <= 0) sound('stair_move', m.position, 1, 0.85);
      if (on && (mv.dust -= dt) <= 0 && near(m.position, 80)) { mv.dust = 0.07; trickle(m); }
    }
  };

  // ---- summon a stair from its empty landing
  const syncCalls = (mv, idle = mv.m.state !== 'moving') => { for (const c of mv.calls || []) c.it.enabled = idle && mv.m.k !== c.k; };
  if (ctx.interact) for (const mv of movers) {
    const m = mv.m; mv.calls = [];
    m.f.poses.forEach((pose, k) => pose.docks.forEach((d) => {
      if (d.mode === 'p') return;
      const q = d.mouth, pos = well.toW([q.p[0] + q.o[0] * 0.3, q.y + 1.1, q.p[1] + q.o[1] * 0.3]);
      try {
        const it = ctx.interact.register({ id: `interiors.well.${m.key}.${k}.${d.end}`, kind: 'switch', position: pos, radius: 1.4, room: 'stair_well', state: {}, tags: ['stairs', 'moving_stair'],
          prompt: '召唤楼梯 Summon staircase', actions: { use: () => W.hub.move(m.id, m.targets[k]) } });
        if (it) mv.calls.push({ it, k });
      } catch (e) { /* optional */ }
    }));
    syncCalls(mv);
  }

  // ---- castle handshake
  const link = (c) => { try { c.releaseShellCollision?.('stair_tower'); } catch (e) { /* ignore */ } };
  const castle = ctx.services.get('castle');
  if (castle) link(castle); else ctx.services.use?.('castle', link);

  // ---- visibility
  const custom = W.custom.stair_well;
  const setOn = (v) => {
    if (v === on) return; on = v; custom.visible = v;
    for (const b of batches) b.visible = v;
    for (const s of B.sprites) { s.on = v ? 1 : 0; R.writeSprite(s); }
  };
  custom.visible = false;
  const doors = well.doors.map((d) => ({ c: W.bySpace.get(d.l.B), d }));
  // spaces lying in the line of sight straight through each doorway
  const beyond = (e) => {
    if (e.beyond) return e.beyond;
    const out = (e.beyond = []), { c, d } = e, seen = new Set([c]);
    const x0 = ox + d.x, z0 = oz + d.z, dx = -d.n[0], dz = -d.n[1];
    const inLine = (S) => {
      const b = S.bb; if (!b) return false;
      for (let t = 2; t <= 22; t += 1.5) for (const o of [-1.5, 1.5]) {
        const x = x0 + dx * t - dz * o * (0.5 + t / 30), z = z0 + dz * t + dx * o * (0.5 + t / 30);
        if (x > b[0] && x < b[2] && z > b[1] && z < b[3] && (!S.has || S.has(x, z))) return true;
      }
      return false;
    };
    let front = [c];
    for (let hop = 0; hop < 2 && front.length; hop++) {
      const next = [];
      for (const q of front) for (const n of q.nb || []) {
        if (seen.has(n) || n.ext) continue; seen.add(n);
        if (Math.abs(n.S.y - c.S.y) > 3 && !n.core) continue;
        if (!inLine(n.S)) continue;
        if (out.length < 3) { out.push(n); next.push(n); }
      }
      front = next;
    }
    return out;
  };
  const want = (p, cur) => {
    if (well.forceOn != null) return well.forceOn;
    if (cur === cell) return true;
    const x = p[0] - ox, y = p[1] - oy, z = p[2] - oz, out = Math.max(Math.abs(x), Math.abs(z)) - M.HALF;
    if (out < 4 && y > -2 && y < M.TOP + 2) return true;
    if (cur && !cur.S.outdoor) {
      if (cell.nb.has(cur)) return true;
      if (out < 30) for (const n of cur.nb || []) if (cell.nb.has(n) && Math.abs(n.S.y - cur.S.y) < 3) return true;
      return false;
    }
    // outside: seen through the tower windows
    if (!W_CASTLE.on && W_CASTLE.any) return false;
    return Math.hypot(Math.max(0, out), Math.max(0, 50 - y, y - M.TOP)) < 140;
  };
  // a dim recess stands in for corridors that are not streamed in
  const bg = new Geo(64);
  bg.m('well_wall').c(0.35).ao(0.4);
  bg.vrect(-3.4, -0.2, 3.4, 5, -1.6);
  bg.face([-3.4, -0.2, 0], [-3.4, -0.2, -1.6], [-3.4, 5, -1.6], [-3.4, 5, 0], [1, 0, 0]);
  bg.face([3.4, -0.2, 0], [3.4, -0.2, -1.6], [3.4, 5, -1.6], [3.4, 5, 0], [-1, 0, 0]);
  bg.hrect(-3.4, -1.6, 3.4, 0, -0.05); bg.hrect(-3.4, -1.6, 3.4, 0, 4.9, false);
  const back = ctx.scene.addInstances(bg, { name: 'well.recess', capacity: Math.max(1, doors.length), count: doors.length, dynamic: true, layers: 'interior', visible: false, castShadow: false });
  batches.push(back);
  doors.forEach((e, i) => { const d = e.d; back.setTRS(i, ox + d.x, oy + d.y, oz + d.z, Math.atan2(d.n[0], d.n[1])); back.setParams(i, cell.slot, 0, 0, 0); e.shut = null; });
  const syncRecess = () => doors.forEach((e, i) => { const s = !(e.c && e.c.res && e.c.res.on); if (s !== e.shut) { e.shut = s; back.setVisible(i, s); } });

  (R.selectors ||= []).push((p, cur, addCell, wanted) => {
    setOn(want(p, cur));
    if (cur === cell) {
      // only what shows through the doorways around the viewer's storey is worth streaming
      const keep = [...wanted].filter(([c]) => R.pinned?.has?.(c));
      wanted.clear();
      for (const [c, v] of keep) wanted.set(c, v);
      for (const e of doors) {
        const { c, d } = e; if (!c) continue;
        const dy = Math.abs(d.y + 2 - (p[1] - oy));
        if (dy > 16) continue;
        addCell(c, 2 + dy);
        if (dy < 10) beyond(e).forEach((n, i) => addCell(n, 6 + dy + i));
        // standing at a threshold: bring in the rooms around that corridor too
        if (dy < 4 && Math.hypot(d.x - (p[0] - ox), d.z - (p[2] - oz)) < 9) for (const n of c.nb || []) addCell(n, 12);
      }
    }
  });

  W.frameFns.push((dt) => {
    if (forced !== R.force) { forced = R.force; setDay(daylight()); }
    else if (Math.abs(daylight() - dayK) > 0.03) setDay(daylight());
    if (!on) { if (well.forceOn !== false && (R.cur === cell || (R.tick % 30 === 0 && want(R.focus(), R.cur)))) setOn(true); else return; }
    cell.level = R.levelOf(cell);
    syncRecess();
    for (const g of gates) { const t = g.closed ? 1 : 0; if (g.k !== t) { g.k = t > g.k ? Math.min(1, g.k + dt * 2.2) : Math.max(0, g.k - dt * 2.2); putGate(g); } }
  });
  W.settleFns.push(() => { for (const g of gates) { g.k = g.closed ? 1 : 0; putGate(g); } });

  well.renderStats = { tris: Math.round(tris), loTris: Math.round(loTris), lights: B.lights.length, sprites: B.sprites.length, lanterns: B.nLanterns, arcades: well.decor.arcades.length, buildMs: Math.round(buildMs), batches: batches.length };
  well.view = { chunks, movers, setOn, batches, occ, fx, B };
  setOn(want(ctx.camera.position, R.locate(ctx.camera.position)));
}
