// Apparitions drifting through the castle.
import { GHOSTS, buildGhost } from './model.js';
import { GHOST_VERTEX, GHOST_SURFACE, GHOST_SHADE, WAKE_VERTEX, WAKE_SHADE } from './shader.js';
import { Chain, poseChain } from '../core/chain.js';
import { Pose, qEuler, qMul, qRot, qInv, qFromTo, qAxis, ik2 } from '../core/rig.js';
import { LS } from '../core/shader.js';
import { toV } from '../birds/owls.js';
import { add, sub, mul, mad, norm, mix3, dist, clamp, sat, lerp, smooth, damp, dampAngle, wrapAngle, approach, rng, spline, TAU, PI, inHours } from '../core/util.js';

const NW = 12;
const LINES = {
  aldous: [['Mind the draught, child. I have kept these lamps four hundred years.', '小心穿堂风，孩子。这些灯我守了四百年。'], ['There is always room at the table.', '长桌边总有你的位置。']],
  ysolde: [['The stars were kinder when I charted them.', '我绘制星图的时候，星辰还要温柔些。'], ['Do not look up for too long.', '别仰望太久。']],
  corvane: [['Turn back. These halls remember every broken oath.', '回去吧。这些厅堂记得每一个背弃的誓言。'], ['I keep a watch no one asked of me.', '我守着一场无人托付的夜。']],
  hester: [['Hush. I am one page from the end. I have been for centuries.', '嘘。我只差最后一页，已经差了几百年。'], ['Return your books on time.', '借的书要按时还。']],
  tobin: [['The crossing costs a coin. Or a memory.', '渡河要一枚硬币，或者一段回忆。'], ['Cold tonight. It is always cold.', '今夜很冷。向来都很冷。']],
  wren: [['Did you hear the last verse? I never learned it.', '你听见最后一段了吗？我始终没学会。'], ['The ceiling sings back, if you listen.', '仔细听，天花板会应和。']],
};

// hand targets (right hand, in units relative to the waist) per prop
const HOLD = {
  lantern: { r: [-0.27, 0.3, 0.36], l: [0.25, -0.06, 0.06] },
  orb: { r: [-0.2, 0.16, 0.36], l: [0.24, -0.04, 0.1] },
  sword: { r: [-0.1, 0.06, 0.3], l: [0.08, 0.04, 0.3] },
  book: { r: [-0.12, 0.14, 0.36], l: [0.12, 0.14, 0.4] },
  staff: { r: [-0.32, 0.16, 0.28], l: [0.25, -0.06, 0.08] },
  none: { r: [-0.08, 0.04, 0.24], l: [0.08, 0.06, 0.24] },
};

export async function create(sys, turn) {
  const { ctx, R } = sys, P = ctx.plan, W = ctx.world;
  const rnd = rng('ghosts');
  const [sh, wsh, built] = await Promise.all([
    R.makeShader('creatures_ghost', { vertex: GHOST_VERTEX, surface: GHOST_SURFACE, shade: GHOST_SHADE, alpha: null }),
    ctx.renderer.createShader({ name: 'creatures_ghostwake', vertex: WAKE_VERTEX, surface: GHOST_SURFACE, shade: WAKE_SHADE }),
    Promise.all(GHOSTS.map((D) => sys.prewarm.take('ghost_' + D.id))),
  ]);
  await turn?.();
  const m1 = ctx.materials.register('creatures_ghost', { color: [1, 1, 1], renderClass: 'transparent', shader: sh, castShadow: false, snow: 0, wet: 0 });
  const m2 = ctx.materials.register('creatures_ghost2s', { color: [1, 1, 1], renderClass: 'transparent', shader: sh, castShadow: false, snow: 0, wet: 0, doubleSided: true });
  const mw = ctx.materials.register('creatures_ghostwake', { color: [1, 1, 1], renderClass: 'transparent', shader: wsh, castShadow: false, doubleSided: true });

  const wb = ctx.mesh(64); wb.material('creatures_ghostwake');
  for (let i = 0; i < NW; i++) for (const sd of [-1, 1]) { wb.user(i, 0); wb.vertex(sd * 0.5, 1, -i * 0.3, 0, 1, 0, sd, i / (NW - 1)); }
  for (let i = 0; i < NW - 1; i++) wb.quadIdx(i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  const wake = R.herd('ghostwake', [{ mesh: ctx.scene.createMesh(wb, { name: 'creatures.ghostwake' }) }], { capacity: 12, bones: NW, castShadow: false, bounds: [0, 0, 0, 12], layers: 'fx' });

  // ---- haunts: sets of waypoints; ghosts glide between them, through walls when convenient
  const room = (id) => P.room(id);
  const inRoom = (id, n, h = 0, spread = 0.8) => { const r = room(id); if (!r) return []; return Array.from({ length: n }, () => { const p = P.pointInRoom(r, rnd.sym(spread), rnd.sym(spread)); return [p[0], p[1] + h, p[2]]; }); };
  const along = (id, n = 4) => { const r = room(id); if (!r) return []; const ax = r.size[0] > r.size[1]; return Array.from({ length: n }, (_, i) => { const u = lerp(-0.85, 0.85, i / (n - 1)); return P.pointInRoom(r, ax ? u : 0, ax ? 0 : u); }); };
  const well = room('stair_well');
  const haunts = {
    hall: () => [...inRoom('great_hall', 10, 0.3, 0.75), ...inRoom('great_hall', 4, 5, 0.6), ...inRoom('entrance_hall', 3, 0.5)],
    hall2: () => [...inRoom('great_hall', 8, 1.5, 0.8), ...inRoom('great_hall', 5, 9, 0.6), ...inRoom('entrance_hall', 3, 3)],
    stairs: () => Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = rnd.range(3, 10); return [well.center[0] + Math.cos(a) * r, well.y + 4 + (i / 16) * 60 + rnd() * 5, well.center[1] + Math.sin(a) * r]; }).concat(along('keep.1.corr_n', 2), along('keep.3.corr_e', 2), along('keep.5.corr_s', 2)),
    dungeon: () => [...inRoom('dungeon_hall', 6, 0.2), ...along('dungeon_corridor', 5), ...along('dungeon_corridor_s', 3), ...inRoom('potions_classroom', 2)],
    library: () => [...inRoom('library', 8, 0.3), ...inRoom('library', 3, 5), ...inRoom('restricted_section', 2), ...along('keep.4.corr_s', 3), ...along('keep.4.corr_e', 2)],
    corridors: () => [0, 1, 2, 3].flatMap((f) => ['n', 's', 'e', 'w'].flatMap((d) => along(`keep.${f ? f : 'G'}.corr_${d}`, 2))).concat(along('forbidden_corridor', 2)),
  };

  const ghosts = [], byId = new Map();
  const models = {};
  for (let gi = 0; gi < GHOSTS.length; gi++) {
    const D = GHOSTS[gi], B = built[gi];
    let G, geo;
    if (B) {
      G = B.rig; geo = B.geos[0]; G.D = D;
      const { at, s } = G.H; G.H.skel = G.skel; G.H.W = (x, y, z) => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
    } else { ({ G, geo } = buildGhost(D)); await sys.breathe(); }
    G.herd = R.herd('ghost_' + D.id, [{ geo, distance: 200 }], { capacity: 3, bones: G.skel.count, mats: [m1, m2, m2], castShadow: false, pad: 1.5 });
    G.pose = new Pose(G.skel);
    models[D.id] = G;
    const g = make(G, D.id);
    g.haunt = haunts[D.haunt]().filter(Boolean);
    if (!g.haunt.length) g.haunt = haunts.hall();
  }

  function make(G, id) {
    const D = G.D;
    const g = { id, G, D, p: [0, 0, 0], v: [0, 0, 0], yaw: 0, speed: 0, path: [], wait: 0, fade: 1, fadeT: 1, state: 'drifting', seed: rnd() * 20,
      look: R.allocLook({ g0: [...D.tint, 0.55], g1: [0, 0, 0, 0] }), ch: new Chain(G.skirt.length + 1, G.skirtLen / G.skirt.length), trail: [], trailT: 0,
      headYaw: 0, headPitch: 0, gest: 0, room: null, roomT: 0, cruise: rnd.range(0.7, 1.1), temp: false, lean: 0 };
    ghosts.push(g); byId.set(id, g);
    return g;
  }
  function place(g, p, yaw = rnd() * TAU) {
    g.p = p.slice(); g.v = [0, 0, 0]; g.yaw = yaw; g.path = []; g.speed = 0; g.trail = [];
    skirtTargets(g); g.ch.snap(); g.roomT = 0;
  }
  const hover = (g) => 0.25 + Math.sin(time * 0.9 + g.seed) * 0.07;
  function skirtTargets(g) {
    const T = g.ch.tgt, n = g.ch.n, y0 = g.p[1] + hover(g) + g.G.waist;
    const bx = -Math.sin(g.yaw), bz = -Math.cos(g.yaw);
    for (let i = 0; i < n; i++) { const u = i / (n - 1), b = u * u * (0.15 + g.speed * 0.35); T[i * 3] = g.p[0] + bx * b + Math.sin(time * 0.8 + g.seed + u * 2) * 0.05 * u; T[i * 3 + 1] = y0 - i * g.ch.seg; T[i * 3 + 2] = g.p[2] + bz * b + Math.cos(time * 0.7 + g.seed) * 0.05 * u; }
  }

  function wander(g) {
    // choose a waypoint at a moderate distance, sometimes on another storey
    let best = null, bs = 1e9;
    for (let i = 0; i < 8; i++) {
      const c = g.haunt[(Math.random() * g.haunt.length) | 0], d = dist(c, g.p);
      if (d < 6) continue;
      const s = Math.abs(d - 22) + Math.abs(c[1] - g.p[1]) * (g.D.haunt === 'stairs' ? 0.2 : 2.5) + Math.random() * 10;
      if (s < bs) { bs = s; best = c; }
    }
    best ||= g.haunt[0];
    const mid = mix3(g.p, best, 0.5), d = dist(g.p, best);
    const side = norm([best[2] - g.p[2], 0, -(best[0] - g.p[0])]);
    const bow = (Math.random() - 0.5) * Math.min(8, d * 0.3);
    g.path = smoothPath([g.p, [mid[0] + side[0] * bow, mid[1] + (Math.random() - 0.3), mid[2] + side[2] * bow], best]);
    g.state = 'drifting';
  }
  function smoothPath(pts) {
    if (pts.length < 3) return pts.slice(1).map((p) => p.slice());
    let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]);
    const n = clamp(Math.ceil(L / 1.5), 4, 80), out = [];
    for (let i = 1; i <= n; i++) out.push(spline(pts, i / n));
    return out;
  }

  let time = 0, enabled = true;
  const feast = () => inHours(W.hour, 7.5, 9) || inHours(W.hour, 12, 13.5) || inHours(W.hour, 17.5, 20.5);

  function settle() {
    for (const g of ghosts) {
      if (g.temp || g.summoned) continue;
      // at mealtimes a couple of wanderers join the hall
      const pool = feast() && (g.id === 'hester' || g.id === 'tobin') ? byId.get('aldous').haunt : g.haunt;
      g.active = pool;
      place(g, pool[(Math.random() * Math.min(pool.length, g.D.haunt === 'stairs' ? 8 : pool.length)) | 0]);
      g.wait = Math.random() * 3; g.fade = g.fadeT = 1;
    }
  }

  function tick(g, dt) {
    const cam = ctx.camera.position;
    g.fade = approach(g.fade, enabled || g.temp || g.summoned ? g.fadeT : 0, dt * 0.5);
    if (g.until && time > g.until) { g.fadeT = 0; g.until = 0; g.ending = true; }
    if (g.ending && g.fade <= 0) {
      if (g.temp) { remove(g); return; }
      g.ending = false; g.summoned = false; g.hold = false; place(g, g.haunt[(Math.random() * g.haunt.length) | 0]); g.fadeT = 1; g.wait = 2;
    }
    let want = 0;
    if (g.converse) { g.wait = Math.max(g.wait, 1); if (g.until && g.until < time + 1) g.until = time + 1; }
    if (g.path.length && !g.converse) {
      const tgt = g.path[0];
      let dx = tgt[0] - g.p[0], dy = tgt[1] - g.p[1], dz = tgt[2] - g.p[2]; const d = Math.hypot(dx, dy, dz);
      if (d < 0.6 || (g.path.length === 1 && d < 0.25)) {
        g.path.shift();
        if (!g.path.length) { g.wait = g.hold ? 1e9 : 3 + Math.random() * 8; g.state = 'lingering'; if (g.once) g.until = time + 0.1; }
      } else {
        want = g.cruise * (g.fast || 1) * (g.path.length < 3 ? clamp(d / 2 + 0.3, 0.3, 1) : 1);
        const k = 1 - Math.exp(-dt * 1.8);
        g.v[0] += ((dx / d) * want - g.v[0]) * k; g.v[1] += ((dy / d) * want - g.v[1]) * k; g.v[2] += ((dz / d) * want - g.v[2]) * k;
        if (Math.hypot(dx, dz) > 0.3) g.yaw = dampAngle(g.yaw, Math.atan2(dx, dz), 1.8, dt);
      }
    }
    const dc = dist(cam, g.p);
    if (!g.path.length || g.converse) {
      for (let i = 0; i < 3; i++) g.v[i] = damp(g.v[i], 0, 2, dt);
      if (g.converse) g.yaw = dampAngle(g.yaw, Math.atan2(cam[0] - g.p[0], cam[2] - g.p[2]), 2.5, dt);
      g.wait -= dt;
      if (dc < 8 || g.hold) g.yaw = dampAngle(g.yaw, g.faceYaw ?? Math.atan2(cam[0] - g.p[0], cam[2] - g.p[2]), 1.2, dt);
      if (g.wait <= 0 && !g.ending) {
        if (g.loop) { g.path = g.loop.map((p) => p.slice()); g.state = 'drifting'; }
        else if (g.summoned) g.until = time + 0.1;
        else { const h = g.haunt; g.haunt = g.active || h; wander(g); g.haunt = h; }
      }
    }
    g.p[0] += g.v[0] * dt; g.p[1] += g.v[1] * dt; g.p[2] += g.v[2] * dt;
    g.speed = Math.hypot(g.v[0], g.v[1], g.v[2]);
    g.roomT -= dt;
    if (g.roomT <= 0) {
      g.roomT = 0.5; const r = P.roomAt(g.p[0], g.p[1] + 1, g.p[2]); const id = r?.id || null;
      if (id !== g.room) { if (id && id === W.interiorRoom && dc < 25) sys.sound('ghost', [g.p[0], g.p[1] + 1.5, g.p[2]], 0.5, 25); g.room = id; }
      if (g.path.length) g.state = id ? 'drifting' : 'phasing';
    }
    if (dc < 1.0 && !g.chill) { g.chill = true; ctx.events.emit('ghost:touch', { id: g.id, position: g.p.slice() }); sys.sound('ghost', g.p, 0.7, 10); }
    if (dc > 2) g.chill = false;
    if (dc < 4.5 && !g.spoke && g.fade > 0.5 && time - (sys.sayT ?? -99) > 25 && LINES[g.D.id]) {
      g.spoke = true; sys.sayT = time; const [en, zh] = LINES[g.D.id][(Math.random() * 2) | 0];
      ctx.events.emit('ghost:say', { id: g.id, name: g.D.name, text: en, en, zh, position: g.p.slice() });
    }
    if (dc > 30) g.spoke = false;
    if (dc > 120) { g.stale = true; return; }
    // attention
    let hy = Math.sin(time * 0.23 + g.seed) * 0.5, hp = g.D.prop === 'book' ? 0.35 : 0.05;
    if (dc < 9 && g.D.mood !== 'aloof' || dc < 4 || g.converse) { hy = clamp(wrapAngle(Math.atan2(cam[0] - g.p[0], cam[2] - g.p[2]) - g.yaw), -1.2, 1.2); hp = clamp(-Math.atan2(cam[1] - (g.p[1] + 1.9), dc), -0.5, 0.5); }
    g.headYaw = damp(g.headYaw, hy, 2, dt); g.headPitch = damp(g.headPitch, hp, 2, dt);
    g.gest = damp(g.gest, !g.path.length && Math.sin(time * 0.4 + g.seed) > 0.2 ? 1 : 0, 1.5, dt);
    g.lean = damp(g.lean, g.speed * 0.08, 2, dt);
    skirtTargets(g);
    if (g.stale) { g.ch.snap(); g.stale = false; g.trail = []; }
    g.ch.step(Math.min(dt, 0.05), { drag: 3, k0: 10, k1: 2.5, follow: 0.5, bend: 0.3 });
    g.trailT -= dt;
    if (g.trailT <= 0) { g.trailT = 0.3; g.trail.unshift([g.p[0], g.p[1] + 1.1, g.p[2], sat(g.speed)]); if (g.trail.length > NW) g.trail.pop(); }
  }

  function poseGhost(g) {
    const G = g.G, H = G.H, B = H.B, Pz = G.pose, s = H.s, t = time + g.seed, D = g.D;
    Pz.reset();
    const hunch = D.hunch || 0;
    Pz.rot(B.spine, qEuler(Math.sin(t * 0.5) * 0.05, g.lean + hunch * 0.5, Math.sin(t * 0.6) * 0.02));
    Pz.rot(B.chest, qEuler(g.headYaw * 0.2, hunch * 0.6 + Math.sin(t * 1.1) * 0.015, 0));
    Pz.rot(B.neck, qEuler(g.headYaw * 0.35, g.headPitch * 0.4 - hunch * 0.5, 0));
    Pz.rot(B.head, qEuler(g.headYaw * 0.5, g.headPitch * 0.6 - hunch * 0.5, Math.sin(t * 0.37) * 0.06));
    Pz.evaluate(0, B.arm);
    const hold = HOLD[D.prop] || HOLD.none;
    for (let i = 0; i < 2; i++) {
      const sx = i ? -1 : 1, M = (v) => [v[0] * sx, v[1], v[2]];
      const sh = Pz.xf(B.chest, M(H.J.sh));
      let h = (i ? hold.r : hold.l).slice();
      if (!i && D.prop !== 'book' && D.prop !== 'sword') h = mix3(h, [0.3, 0.16 + Math.sin(t * 1.3) * 0.04, 0.36], g.gest);
      h[1] += Math.sin(t * 0.9 + i) * 0.012;
      const tgt = Pz.xf(B.chest, H.W(h[0], h[1], h[2]));
      const { mid, end } = ik2(sh, tgt, H.l1, H.l2, norm([sx * 0.35, -1, -0.4]));
      const q1 = qFromTo(M(H.armDir), norm(sub(mid, sh))), q2 = qFromTo(M(H.foreDir), norm(sub(end, mid)));
      Pz.place(B.arm + i, sh, q1); Pz.place(B.fore + i, mid, q2); Pz.place(B.hand + i, end, q2);
    }
    const base = [g.p[0], g.p[1] + hover(g), g.p[2]], iq = qInv(qEuler(g.yaw));
    const pts = []; for (let i = 0; i < g.ch.n; i++) pts.push(qRot(iq, sub(g.ch.get(i), base)));
    pts[0] = [0, G.waist, 0];
    poseChain(Pz, G.skirt, (i) => pts[Math.min(i, pts.length - 1)], [0, -1, 0], [0, 0, 1], [0, 0, 1]);
    // keep props upright in the hand
    const hq = Pz.getQ(B.hand + 1), hp = Pz.getP(B.hand + 1);
    const gripNow = add(hp, qRot(hq, sub(G.grip, G.skel.bind[B.hand + 1])));
    let pq = qEuler(0, 0, 0);
    if (D.prop === 'lantern') pq = qEuler(0, Math.sin(t * 1.7) * 0.08 - g.speed * 0.15, Math.sin(t * 1.3) * 0.06);
    if (D.prop === 'sword') pq = qEuler(0, -0.25, 0);
    if (D.prop === 'book') pq = qEuler(0, -0.5, 0);
    if (D.prop === 'orb') pq = qEuler(t * 0.5, 0, 0);
    const off = qRot(pq, sub(G.grip, G.skel.bind[G.prop]));
    Pz.place(G.prop, sub(gripNow, off), pq);
    return Pz;
  }

  const lights = [];
  ctx.lights.addProvider((w) => { for (const l of lights) w.push(l[0], l[1], l[2], l[3], l[4], l[5], l[6], 0.3); });

  function render() {
    for (const k in models) models[k].herd.begin();
    wake.begin(); lights.length = 0;
    const cam = ctx.camera.position, inside = !!W.interiorRoom || W.interior > 0.3;
    for (const g of ghosts) {
      if (g.fade <= 0.01) continue;
      const c = [g.p[0], g.p[1] + 1.2, g.p[2]], d = dist(cam, c);
      if (d > (g.temp || g.summoned ? 150 : inside ? 90 : 60)) continue;
      if (!inside && !g.temp && !g.summoned && d > 30) continue;
      const tint = g.D.tint, I = 2.2 * g.fade * (0.4 + 0.6 * W.night + 0.3);
      if (d < 40) lights.push([c[0], c[1] + 0.3, c[2], 7, tint[0] * I * 0.8, tint[1] * I * 0.9, tint[2] * I * 1.1]);
      if (!sys.frustum(c[0], c[1], c[2], 4)) continue;
      if (g.stale) { skirtTargets(g); g.ch.snap(); g.stale = false; }
      const Pz = poseGhost(g), q = qEuler(g.yaw), base = [g.p[0], g.p[1] + hover(g), g.p[2]];
      const lv = qRot(qInv(q), g.v);
      R.setSlot(g.look, LS.G1, -lv[0] * 0.3, -lv[1] * 0.2, -lv[2] * 0.3, 0);
      R.setSlot(g.look, LS.G0, tint[0], tint[1], tint[2], (sys.ghostGain ?? 0.5) * lerp(1.0, 0.8, W.night));
      const i = g.G.herd.push(base, q, 1, g.look, g.fade, g.seed, g.speed);
      if (i >= 0) g.G.herd.pose(i, Pz);
      if (g.G.lightAt && d < 40) { const lp = add(base, qRot(q, Pz.xf(g.G.prop, g.G.lightAt))); lights.push([lp[0], lp[1], lp[2], 5, 1.5 * g.fade, 2.0 * g.fade, 2.6 * g.fade]); }
      if (g.trail.length > 3 && d < 50) {
        const j = wake.push(c, [0, 0, 0, 1], 1, 0, g.fade, g.seed, 0);
        if (j >= 0) {
          const f = wake.bones.data; let o = wake.bones.offset + j * NW * 12;
          for (let k = 0; k < NW; k++, o += 12) {
            const p = k === 0 ? [c[0], c[1], c[2], sat(g.speed)] : g.trail[Math.min(k, g.trail.length - 1)];
            f.fill(0, o, o + 12); f[o] = k < g.trail.length ? Math.max(p[3], 0.15) : 0; f[o + 5] = 0.9 + k * 0.04; f[o + 3] = p[0]; f[o + 7] = p[1]; f[o + 11] = p[2];
          }
        }
      }
    }
    for (const k in models) models[k].herd.end();
    wake.end();
  }

  function remove(g) { const i = ghosts.indexOf(g); if (i >= 0) ghosts.splice(i, 1); byId.delete(g.id); R.freeLook(g.look); }
  const info = (g) => g && { id: g.id, kind: 'ghost', name: g.D.name, nameZh: g.D.nameZh, title: g.D.title, mood: g.D.mood, position: g.p.slice(), forward: [Math.sin(g.yaw), 0, Math.cos(g.yaw)], velocity: g.v.slice(), state: g.state, room: g.room, visible: g.fade > 0.05, opacity: g.fade };
  const ground = (p) => {
    // accept either a floor point or an eye-height point
    const r = P.roomAt(p[0], p[1], p[2]);
    if (r && p[1] - r.y < 2.6 && r.id !== 'stair_well') return [p[0], r.y, p[2]];
    if (r) return [p[0], p[1] - 1.4, p[2]];
    const gy = ctx.collision.groundHeight?.(p[0], p[2], p[1] + 0.5);
    return [p[0], gy !== undefined && gy !== null && isFinite(gy) && p[1] - gy < 2.6 ? gy : p[1] - 1.4, p[2]];
  };
  let tmpN = 0;
  function summon(o = {}) {
    if (Array.isArray(o)) o = { position: o };
    const cam = ctx.camera;
    let path = (o.path || []).map(toV).filter(Boolean);
    let p = toV(o.position ?? o.pos) || path[0] || mad(cam.position, cam.forward, 6);
    if (o.snap !== false) { p = ground(p); path = path.map(ground); }
    let g = o.id && byId.get(o.id);
    if (!g && o.temp) { const G = models[o.ghost] || models[GHOSTS[tmpN % GHOSTS.length].id]; g = make(G, 'ghost_s' + ++tmpN); g.temp = true; g.haunt = [p]; }
    if (!g) g = ghosts.filter((q) => !q.temp).sort((a, b) => (a.summoned ? 1 : 0) - (b.summoned ? 1 : 0) || dist(b.p, cam.position) - dist(a.p, cam.position))[0];
    const yaw = o.yaw ?? (path.length > 1 || (path[0] && dist(path[0], p) > 0.5) ? (() => { const n = dist(path[0], p) > 0.5 ? path[0] : path[1]; return Math.atan2(n[0] - p[0], n[2] - p[2]); })() : Math.atan2(cam.position[0] - p[0], cam.position[2] - p[2]));
    place(g, p, yaw);
    g.summoned = true; g.ending = false; g.fade = o.instant || ctx.isCapture ? 1 : 0; g.fadeT = 1;
    g.fast = o.speed ? o.speed / g.cruise : 1; g.faceYaw = o.yaw; g.once = !!o.once; g.loop = null;
    const pts = [p, ...path.filter((q) => dist(q, p) > 0.3)];
    if (pts.length > 1) { g.path = smoothPath(pts); g.hold = false; g.state = 'drifting'; if (o.loop) g.loop = smoothPath([pts[pts.length - 1], ...pts]); g.wait = 0; }
    else { g.hold = true; g.wait = 1e9; g.state = 'lingering'; }
    g.until = o.duration ? time + o.duration : g.hold && !g.temp ? time + 30 : 0;
    ctx.events.emit('ghost:summoned', { id: g.id, position: p.slice() });
    sys.sound('ghost', p, 0.6, 40);
    return g.id;
  }
  const dismiss = (id) => { for (const g of ghosts) if ((id === undefined && (g.summoned || g.temp)) || g.id === id) { if (g.summoned || g.temp) g.until = time + 0.001; } return true; };

  const api = {
    list: () => ghosts.map(info), get: (id) => info(byId.get(id)) || null, count: () => ghosts.length,
    summon, dismiss, release: dismiss,
    setEnabled(v) { enabled = !!v; },
    /** Hold a ghost in place, facing the camera, while the voice service runs a conversation. */
    converse(id, on = true) { const g = byId.get(id); if (!g) return false; g.converse = !!on; if (on) g.spoke = true; else if (!g.path.length && !g.hold) g.wait = Math.max(g.wait, 2); return true; },
  };
  ctx.services.provide('ghosts', api);
  ctx.events.on('ghost:summon', (e) => { const id = summon(e || {}); if (e && typeof e === 'object') e.ghost = id; });
  ctx.events.on('ghost:dismiss', (e) => dismiss(e?.id));
  sys.register('ghost', { uncounted: true, list: () => ghosts.map((g) => g.id), count: () => ghosts.length, get: api.get,
    spawn: (o) => {
      const p = toV(o.position) || mad(ctx.camera.position, ctx.camera.forward, 6);
      const moving = o.script === 'cross' || o.script === 'flyby';
      let path = o.path;
      if (moving && !path) { const yaw = o.yaw ?? Math.atan2(ctx.camera.right[0], ctx.camera.right[2]); const d = [Math.sin(yaw), 0, Math.cos(yaw)]; return summon({ ...o, position: mad(p, d, -6), path: [mad(p, d, 8)], temp: true, once: true, ghost: o.kind }); }
      return summon({ ...o, position: p, path, temp: true, ghost: o.kind });
    },
    remove: (id) => { const g = byId.get(id); if (g?.temp) { remove(g); return true; } return false; } }, ['apparition', 'spirit', ...GHOSTS.map((g) => g.id)]);
  ctx.control('ghosts', { type: 'toggle', label: 'Ghosts', get: () => enabled, set: (v) => api.setEnabled(v) });
  ctx.control('ghostSummon', { type: 'button', label: 'Summon a ghost', action: () => summon({}) });

  settle();
  return { ghosts, api, models, update(dt) { time += dt; for (let i = ghosts.length - 1; i >= 0; i--) tick(ghosts[i], Math.min(dt, 0.2)); }, render, settle, stats: () => ({ n: ghosts.length, tris: Object.values(models).map((m) => m.herd.tris[0]) }) };
}
