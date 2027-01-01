// Enchanted suits of armour.
import { m4, v3, rng, clamp, damp, lerp, smoothstep } from '../../../engine/math.js';
import { buildArmour, buildPlinth, VARIANTS, B, NB, JOINT, GRIP } from './model.js';
import { Rig, frameFrom } from './rig.js';
import { probeWall } from '../shared.js';

const PLINTH = 0.12, NEAR = 38;
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const env = (t, d, a = 0.6, b = 0.8) => ease(t / a) * ease((d - t) / b);

// hand frames
const handBind = (s) => { const o = s > 0 ? 0 : 3; return v3.norm(v3.sub(JOINT[B.handL + o], JOINT[B.farmL + o])); };
function rotBetween(d0, f0, d1, f1) {
  const A = frameFrom(d0, f0), Bm = frameFrom(d1, f1), R = m4.create();
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[c * 4 + r] = Bm[r] * A[c] + Bm[4 + r] * A[4 + c] + Bm[8 + r] * A[8 + c];
  return R;
}
const PALM = 0.115; // wrist to grip centre

export function createArmour(ctx, slots, kit, S, api) {
  const R = rng('armour-watch');
  const N = slots.length;
  const bones = ctx.scene.allocBones(N * NB);
  const meshes = VARIANTS.map((_, i) => [0, 1, 2].map((l) => ctx.scene.createMesh(buildArmour(i, kit.ids.w, l), { name: `ench_armour_${i}_${l}` })));
  const rig = new Rig();

  const suits = slots.map((sl, i) => {
    const r = rng(sl.id);
    const v = sl.variant % VARIANTS.length;
    return { i, id: sl.id, slot: sl, v, home: sl.pos.slice(), pos: sl.pos.slice(), yaw: sl.yaw, homeYaw: sl.yaw, scale: r.range(0.98, 1.05),
      patrol: sl.patrol, route: null, mode: 'stand', act: null, actT: 0, actD: 0, next: r.range(3, 25), headYaw: 0, headPitch: 0, lookT: 0, look: null, lookYaw: 0, attentive: r.range(0.25, 0.9),
      stance: r.range(-1, 1), stanceT: 0, weight: 0, phase: r() * 6, walk: 0, gait: 0, wp: 0, wait: 0, lift: 0, visor: 0, salute: 0, dist: 1e9, posed: false, cool: r.range(0, 10), seed: r() * 100, side: r.sign() };
  });
  for (const s of suits) { s.stanceT = s.stance; s.pos[1] = s.home[1] + PLINTH; }

  const batches = VARIANTS.map((V, vi) => {
    const list = suits.filter((s) => s.v === vi); if (!list.length) return null;
    const M = meshes[vi];
    const b = ctx.scene.addInstances([{ mesh: M[0], distance: 8 }, { mesh: M[1], distance: 24 }, { mesh: M[2], distance: 80 }], {
      name: 'ench_armour_' + V.name, count: list.length, dynamic: true, layers: 'interior', castShadow: false, boundsPadding: 0.6 });
    list.forEach((s, k) => { s.batch = b; s.bi = k; b.setBoneBase(k, bones.base + s.i * NB); const t = 0.85 + ((s.seed * 7.13) % 0.15); b.setColor(k, t, t, t * 0.98, 1); });
    return b;
  });
  const plinths = ctx.scene.addInstances(buildPlinth(kit.ids.w), { name: 'ench_plinths', layers: 'interior', castShadow: false, maxDistance: 70, instances: suits.map((s) => ({ position: s.home, rotation: s.homeYaw })) });
  for (const s of suits) s.col = ctx.collision.addCylinder(s.home, 0.36, 2.0, { tag: 'enchanted:armour', layer: 8, walkable: false });

  // ---------------------------------------------------------------- posing
  function pose(s) {
    const t = S.time + s.seed;
    rig.reset();
    const g = s.gait, ph = s.walk;
    const sw = Math.sin(ph), cw = Math.cos(ph);
    let shift = s.stance * 0.022 * (1 - g), drop = 0.012 + Math.abs(s.stance) * 0.006;
    let chestX = 0.01 * Math.sin(t * 0.5), chestY = -s.stance * 0.05, chestZ = -s.stance * 0.025;
    let hy = s.headYaw, hx = s.headPitch, hz = 0, visor = s.visor;
    // weapon grip & shaft direction
    let grip = [-GRIP[0] + 0.03, GRIP[1], GRIP[2] + 0.03], shaft = [0.0, 1, 0.02], blade = [-0.5, 0, 1];
    let handL = null, handLdir = null, reach = 0; // reach: left hand on the shaft
    let lAbd = 0.06 + 0.03 * s.stance, lFwd = 0.05, lBend = 0.25 + 0.1 * Math.max(0, s.stance);
    let stamp = 0;

    // gait
    if (g > 0.001) {
      drop += g * (0.035 + 0.018 * Math.cos(ph * 2));
      shift += g * sw * 0.02;
      chestY += g * sw * 0.10; chestX += g * 0.06;
      lFwd += -sw * 0.35 * g; lBend += 0.2 * g;
      grip = [grip[0] + 0.03 * g, grip[1] + 0.06 * g, grip[2] + 0.08 * g];
      shaft = [0, 1, 0.10 * g + 0.02];
    }
    const k = s.act ? env(s.actT, s.actD, 0.7, 0.9) : 0, u = s.actT;
    switch (s.act) {
      case 'adjust': { // lift the halberd, look at it, regrip with both hands, set it down
        const lift = env(u - 0.3, s.actD - 0.8, 0.6, 0.35);
        grip = [lerp(grip[0], -0.16, k), grip[1] + 0.10 * lift, lerp(grip[2], 0.30, k)];
        shaft = [lerp(0, 0.22, k), 1, lerp(0.02, 0.12, k)];
        blade = [lerp(-0.5, 0.6, k * (0.5 + 0.5 * Math.sin(u * 1.5))), 0, 1];
        reach = env(u - 0.5, s.actD - 1.3, 0.6, 0.5);
        hy = lerp(hy, -0.25, k); hx = lerp(hx, -0.12 + 0.25 * Math.sin(u * 0.9), k);
        stamp = u > s.actD - 0.9 ? Math.exp(-(u - (s.actD - 0.9)) * 8) : 0;
        break;
      }
      case 'shift': {
        const w = Math.sin((u / s.actD) * Math.PI);
        chestX -= 0.07 * w; chestZ += 0.05 * w * s.side; hz = 0.12 * w * s.side; lAbd += 0.12 * w; drop -= 0.01 * w;
        lBend += 0.5 * w;
        break;
      }
      case 'visor': visor = Math.max(visor, k); hx -= 0.08 * k; handL = [0.06, 1.80, 0.24]; handLdir = [-0.5, 0.8, 0.2]; s.lk = env(u + 0.3, s.actD * 0.55, 0.5, 0.5); break;
      case 'scan': hy = Math.sin((u / s.actD) * Math.PI * 2) * 0.9 * k * s.side; chestY += hy * 0.25; break;
      case 'salute': {
        const sk = env(u, s.actD, 0.45, 0.7);
        grip = [lerp(grip[0], -0.06, sk), lerp(grip[1], 1.18, sk), lerp(grip[2], 0.30, sk)];
        shaft = [lerp(shaft[0], 0.0, sk), 1, lerp(shaft[2], 0.0, sk)];
        blade = [lerp(-0.5, 0, sk), 0, 1];
        reach = sk; chestX -= 0.06 * sk; drop -= 0.012 * sk; shift *= 1 - sk; hx = lerp(hx, -0.05, sk); hy *= 1 - sk * 0.7;
        stamp = u > 0.4 ? Math.exp(-(u - 0.4) * 7) : 0;
        visor = Math.max(visor, env(u - 0.8, s.actD - 1.8, 0.3, 0.3) * 0.8);
        break;
      }
      case 'present': { // bar the way / present arms
        grip = [lerp(grip[0], -0.2, k), grip[1] + 0.05 * k, lerp(grip[2], 0.32, k)];
        shaft = [lerp(0, 0.75, k), 1, lerp(0.02, 0.35, k)]; reach = k; chestY -= 0.25 * k; chestX += 0.08 * k; drop += 0.04 * k;
        break;
      }
      case 'laugh': { const j = Math.abs(Math.sin(u * 16)) * k; chestX -= 0.08 * k - j * 0.05; hx -= 0.2 * k; drop += j * 0.012; visor = Math.max(visor, j * 0.5); lBend += 1.2 * k; lFwd += 0.3 * k; break; }
      case 'startle': { const j = Math.exp(-u * 3) ; drop += 0.05 * k; chestX -= 0.12 * j; grip = [grip[0] - 0.05 * k, grip[1] + 0.15 * k, grip[2] + 0.1 * k]; shaft = [-0.1 * k, 1, 0.3 * k]; lAbd += 0.5 * k; lBend += 0.8 * k; visor = Math.max(visor, k * 0.6); hz = Math.sin(u * 30) * 0.05 * j; break; }
      case 'bow': chestX += 0.4 * k; hx += 0.25 * k; handL = [0.02, 1.36, 0.24]; handLdir = [-1, 0.3, 0]; s.lk = k; break;
      default: break;
    }
    if (s.act !== 'visor' && s.act !== 'bow') s.lk = 0;
    chestY += hy * 0.18;

    rig.off[0] = shift; rig.off[1] = -drop - stamp * 0.01; rig.off[2] = 0;
    rig.r(B.pelvis, 0, -sw * 0.08 * g, -shift * 1.2 + sw * 0.03 * g);
    rig.fk(B.pelvis);
    rig.r(B.chest, chestX, chestY, chestZ + shift * 1.2);
    rig.fk(B.chest);
    rig.r(B.head, hx, clamp(hy - chestY * 0.5, -1.25, 1.25), hz); rig.fk(B.head);
    rig.r(B.visor, -visor * 0.9, 0, 0); rig.fk(B.visor);

    // legs
    for (const sd of [1, -1]) {
      const o = sd > 0 ? 0 : 3, A = JOINT[B.footL + o];
      const p = sd > 0 ? ph : ph + Math.PI;
      const stride = 0.30 * g;
      // stance phase: foot moves back linearly; swing: forward with lift
      const c = ((p / (Math.PI * 2)) % 1 + 1) % 1;
      let fz, fy = 0, pitch = 0;
      if (c < 0.5) { fz = lerp(stride, -stride, c * 2); }
      else { const w = (c - 0.5) * 2; fz = lerp(-stride, stride, ease(w)); fy = Math.sin(w * Math.PI) * 0.11 * g; pitch = (w - 0.5) * 0.5 * g * Math.sin(w * Math.PI); }
      const relaxed = Math.max(0, -s.stance * sd) * (1 - g);
      const tgt = [A[0] + sd * (0.02 + relaxed * 0.03) - sd * 0.03 * g, A[1] + fy, A[2] + fz + relaxed * 0.07];
      rig.ref = [0, 0, 1];
      const T = rig.ik(B.thighL + o, B.shinL + o, B.footL + o, tgt, [sd * 0.15, 0, 1]);
      rig.place(B.footL + o, T, m4.compose([0, 0, 0], [pitch, sd * (0.12 + relaxed * 0.15) * (1 - g * 0.7), 0]));
      // tasset follows the thigh partially
      const th = m4.transformDir(rig.W[B.thighL + o], [0, -1, 0]);
      const tb = sd > 0 ? B.tasL : B.tasR;
      rig.r(tb, -Math.max(0, Math.atan2(th[2], -th[1])) * 0.8 - 0.03, 0, sd * 0.03); rig.fk(tb);
    }

    // weapon
    const sd3 = v3.norm(shaft);
    const WR = frameFrom(sd3, blade);
    // keep the butt above the floor
    const minY = GRIP[1] * sd3[1] + 0.005;
    if (grip[1] < minY) grip[1] = minY;
    if (g < 0.01 && (!s.act || s.act === 'shift' || s.act === 'scan' || s.act === 'visor' || s.act === 'laugh' || s.act === 'bow')) grip[1] = minY;
    rig.place(B.weapon, grip, WR);

    // right arm holds the shaft
    {
      const d0 = handBind(-1);
      // fingers point forward/inward around the shaft, thumb up the shaft
      const f0 = [0.8, -0.15, 0.75]; const fwd = v3.norm(v3.mad(f0, sd3, -v3.dot(f0, sd3)));
      const Rh = rotBetween(d0, [0, 0, 1], fwd, sd3);
      // grip centre in bind hand space: PALM along d0 and 0.03 inward (+X)
      const off = m4.transformDir(Rh, v3.add(v3.scale(d0, 0.105), [0.024, 0, 0]));
      const wrist = v3.sub(grip, off);
      rig.ref = [0, 0, -1];
      const T = rig.ik(B.uarmR, B.farmR, B.handR, wrist, [-1, -0.6, -0.5]);
      rig.place(B.handR, T, Rh);
    }
    // left arm
    {
      const o = 0, S0 = m4.transformPoint(rig.W[B.chest], JOINT[B.uarmL]);
      const l1 = v3.dist(JOINT[B.uarmL], JOINT[B.farmL]), l2 = v3.dist(JOINT[B.farmL], JOINT[B.handL]);
      const du = v3.norm(m4.transformDir(rig.W[B.chest], [Math.sin(lAbd) + 0.12, -Math.cos(lAbd), lFwd]));
      const E = v3.mad(S0, du, l1);
      const bendA = lFwd + lBend;
      const df = v3.norm(m4.transformDir(rig.W[B.chest], [0.02 - lBend * 0.25, -Math.cos(bendA), Math.sin(bendA)]));
      let W = v3.mad(E, df, l2), pole = [0.4, -0.2, -1];
      const d0 = handBind(1);
      let hd = df, hf = [0, 0, 1];
      if (reach > 0.001) {
        const at = v3.mad(grip, sd3, s.act === 'salute' ? 0.16 : s.act === 'present' ? 0.38 : 0.24);
        const fwd = v3.norm([-0.6, 0.1, 1]);
        const f2 = v3.norm(v3.mad(fwd, sd3, -v3.dot(fwd, sd3)));
        const Rh = rotBetween(d0, [0, 0, 1], f2, sd3);
        const off = m4.transformDir(Rh, v3.add(v3.scale(d0, PALM), [-0.035, 0, 0]));
        W = v3.lerp(W, v3.sub(at, off), reach); W[2] += Math.sin(reach * Math.PI) * 0.08;
        hd = v3.norm(v3.lerp(hd, f2, reach)); hf = v3.norm(v3.lerp(hf, sd3, reach)); pole = v3.lerp(pole, [0.8, -0.6, -0.3], reach);
      } else if (handL && s.lk > 0.001) {
        const at = m4.transformPoint(rig.W[B.chest], handL);
        W = v3.lerp(W, at, s.lk); W[2] += Math.sin(s.lk * Math.PI) * 0.1;
        hd = v3.norm(v3.lerp(hd, v3.norm(handLdir), s.lk)); hf = v3.norm(v3.lerp(hf, [0, 0.3, -1], s.lk * 0.8)); pole = v3.lerp(pole, [0.8, -0.7, 0], s.lk);
      }
      rig.ref = [0, 0, -1];
      const T = rig.ik(B.uarmL + o, B.farmL, B.handL, W, pole);
      rig.place(B.handL, T, rotBetween(d0, [0, 0, 1], hd, hf));
    }
    // pauldrons take a share of the upper arm swing
    for (const sd of [1, -1]) {
      const o = sd > 0 ? 0 : 3, pb = sd > 0 ? B.paulL : B.paulR;
      const d0 = v3.norm(v3.sub(JOINT[B.farmL + o], JOINT[B.uarmL + o]));
      const d1 = m4.transformDir(rig.W[B.uarmL + o], d0);
      const rest = m4.transformDir(rig.W[B.chest], d0);
      const dm = v3.norm(v3.lerp(rest, d1, 0.4));
      const fw = m4.transformDir(rig.W[B.chest], [0, 0, 1]);
      rig.place(pb, m4.transformPoint(rig.W[B.chest], JOINT[pb]), rotBetween(d0, [0, 0, 1], dm, fw));
    }
    for (let b = 0; b < NB; b++) bones.set(s.i * NB + b, rig.W[b]);
    s.posed = true;
  }
  void batches;
  const place = (s) => s.batch.setTRS(s.bi, s.pos[0], s.pos[1], s.pos[2], s.yaw, s.scale);

  // ---------------------------------------------------------------- patrol routes
  function clearRun(a, dir, max) {
    const o = [a[0], a[1] + 1.0, a[2]];
    const hit = ctx.collision.raycast(o, dir, max + 0.8, { terrain: false, filter: (c) => c.owner !== ctx.id && !(typeof c.tag === 'string' && c.tag.startsWith('shell:')) });
    return hit ? Math.max(0, hit.distance - 0.9) : max;
  }
  function makeRoute(s) {
    const room = ctx.plan.room(s.slot.room); if (!room) return null;
    const n = s.slot.normal, t = [n[2], 0, -n[0]], y = s.home[1];
    const inside = (p) => ctx.plan.geom.shapeSDF(room, p[0], p[2]) < -0.9;
    let out = 1.6; while (out > 0.7 && !inside([s.home[0] + n[0] * out, y, s.home[2] + n[2] * out])) out -= 0.2;
    out = Math.min(out, clearRun(s.home, n, out) + 0.3);
    if (out < 0.6) return null;
    const a = [s.home[0] + n[0] * out, y, s.home[2] + n[2] * out];
    const run = (sg) => { const d = [t[0] * sg, 0, t[2] * sg]; let L = 0; const mx = clearRun(a, d, 14); while (L < mx && inside([a[0] + d[0] * (L + 0.5), y, a[2] + d[2] * (L + 0.5)])) L += 0.5; return L; };
    const l1 = run(1), l2 = run(-1);
    if (l1 + l2 < 4) return null;
    const pts = [a];
    if (l1 > 1.5) pts.push([a[0] + t[0] * l1, y, a[2] + t[2] * l1]);
    if (l2 > 1.5) pts.push([a[0] - t[0] * l2, y, a[2] - t[2] * l2]);
    return pts;
  }

  let forcePatrol = null;
  const patrolTime = () => forcePatrol ?? (ctx.world.hour >= 22 || ctx.world.hour < 5);

  function startAct(s, act, d) {
    s.act = act; s.actT = 0; s.actD = d; s.side = R.sign();
    if (s.dist < 22) S.audio('armour', [s.pos[0], s.pos[1] + 1.3, s.pos[2]], act === 'salute' ? 0.7 : 0.35);
  }
  const ACTS = [['adjust', 5.5, 3], ['shift', 3.2, 4], ['scan', 5, 3], ['visor', 4.5, 1.5], ['laugh', 2.5, 0.4]];
  const pickAct = () => { let r = R() * ACTS.reduce((a, b) => a + b[2], 0); for (const a of ACTS) if ((r -= a[2]) < 0) return a; return ACTS[0]; };

  function setSolid(s, on) { if (s.col) s.col.enabled = on; }

  function goPatrol(s, instant) {
    if (!s.route) return;
    s.mode = 'patrol'; setSolid(s, false); s.act = null;
    if (instant) { const k = R.int(0, s.route.length - 1), a = s.route[k], b = s.route[(k + 1) % s.route.length], f = R(); s.pos = [lerp(a[0], b[0], f), a[1], lerp(a[2], b[2], f)]; s.wp = (k + 1) % s.route.length; s.yaw = Math.atan2(b[0] - a[0], b[2] - a[2]); s.gait = 1; }
    else { s.wp = 0; s.leaving = true; }
    s.wait = 0;
  }
  function goHome(s, instant) {
    if (instant || !s.route) { s.mode = 'stand'; s.pos = [s.home[0], s.home[1] + PLINTH, s.home[2]]; s.yaw = s.homeYaw; s.gait = 0; setSolid(s, true); s.act = null; place(s); pose(s); return; }
    if (s.mode === 'patrol') { s.mode = 'return'; s.wp = 0; s.wait = 0; }
  }

  // voiced by the voice service when present; carries no text of its own
  const speak = (s, act, direct, spell) => ctx.events.emit('armour:say', { id: s.id, act, direct, spell, moving: s.mode !== 'stand', position: [s.pos[0], s.pos[1] + 1.7, s.pos[2]] });
  function walkStep(s, dt) {
    let tgt = s.mode === 'return' ? (s.wp === 0 ? s.route[0] : s.home) : s.route[s.wp];
    const dx = tgt[0] - s.pos[0], dz = tgt[2] - s.pos[2], d = Math.hypot(dx, dz);
    // halt for the player
    const px = S.eye[0] - s.pos[0], pz = S.eye[2] - s.pos[2], pd = Math.hypot(px, pz);
    const blocked = pd < 1.6 && Math.abs(S.eye[1] - s.pos[1] - 1.6) < 1.5 && (px * Math.sin(s.yaw) + pz * Math.cos(s.yaw)) > 0;
    let moving = s.wait <= 0 && !blocked && !(s.act === 'salute');
    if (s.wait > 0) s.wait -= dt;
    if (blocked && !s.act && s.cool <= 0) { startAct(s, R.chance(0.5) ? 'salute' : 'present', 3.5); s.cool = 15; speak(s, 'patrol', false); }
    const want = d > 0.05 ? Math.atan2(dx, dz) : s.mode === 'return' ? s.homeYaw : s.yaw;
    if (moving || d <= 0.05) {
      const diff = wrap((s.mode === 'return' && s.wp === 1 && d < 0.7 ? s.homeYaw : want) - s.yaw);
      const turn = clamp(diff, -2.2 * dt, 2.2 * dt);
      if (moving) { s.yaw = wrap(s.yaw + turn); if (Math.abs(diff) > 0.7) { moving = false; s.walk += dt * 5; s.gait = damp(s.gait, 0.35, 6, dt); return finishWalk(s); } }
    }
    s.gait = damp(s.gait, moving ? 1 : 0, 5, dt);
    if (moving) {
      const sp = 1.05 * s.gait * dt, st = Math.min(d, sp);
      if (d > 1e-4) { s.pos[0] += (dx / d) * st; s.pos[2] += (dz / d) * st; }
      const before = Math.floor(s.walk / Math.PI);
      s.walk += (st / 1.2) * Math.PI * 2 / s.scale * 1.0;
      if (Math.floor(s.walk / Math.PI) !== before && s.dist < 18) S.audio('armour', s.pos, 0.18);
      if (d - st < 0.03) {
        if (s.mode === 'return') { if (s.wp === 0) s.wp = 1; else { s.yaw = s.homeYaw; goHome(s, true); return; } }
        else { s.wp = (s.wp + 1) % s.route.length; if (s.route.length > 2 && s.wp === 0) s.wp = 1; if (!s.leaving) { s.wait = R.range(2, 5); if (R.chance(0.6)) startAct(s, 'scan', 4); s.wait = Math.max(s.wait, s.act ? 4 : 0); } s.leaving = false; }
      }
    }
    finishWalk(s);
  }
  function finishWalk(s) {
    const dh = Math.hypot(s.pos[0] - s.home[0], s.pos[2] - s.home[2]);
    s.pos[1] = s.home[1] + PLINTH * (1 - smoothstep(0.25, 0.5, dh));
    place(s);
  }

  function think(s, dt) {
    s.cool -= dt;
    if (s.act) {
      if (s.delay > 0) s.delay -= dt;
      else { s.actT += dt; if (s.actT >= s.actD) { if (s.act === 'shift') s.stanceT = -s.stanceT * 0.5 + R.range(-0.6, 0.6); s.act = null; s.next = R.range(10, 40); } }
    }
    s.stance = damp(s.stance, clamp(s.stanceT, -1, 1), 1.5, dt);
    // attention
    let ty = 0, tp = 0;
    const near = s.dist < 9;
    let tgt = null;
    if (near) {
      const dx = S.eye[0] - s.pos[0], dz = S.eye[2] - s.pos[2];
      const rel = wrap(Math.atan2(dx, dz) - s.yaw);
      if (Math.abs(rel) < 1.9 && Math.abs(S.eye[1] - s.pos[1] - 1.6) < 3) {
        if (!s.watch && s.cool <= 0 && s.dist < 6) { s.cool = R.range(6, 14); if (R() < s.attentive) { s.watch = R.range(4, 9); if (s.dist < 6) S.audio('armour', [s.pos[0], s.pos[1] + 1.7, s.pos[2]], 0.25); } }
        if (s.watch > 0) tgt = S.eye;
      }
    }
    if (s.watch > 0) s.watch -= dt;
    if (!tgt && S.npcs.length && s.mode === 'stand') {
      if ((s.npcT = (s.npcT || 0) - dt) <= 0) {
        s.npcT = R.range(1, 3); s.npc = null;
        if (R() < s.attentive * 0.6) for (const a of S.npcs) { const d = Math.hypot(a.x - s.pos[0], a.z - s.pos[2]); if (d < 5 && Math.abs(a.y - s.pos[1] - 1.5) < 2) { s.npc = [a.x, a.y, a.z]; break; } }
      }
      tgt = s.npc;
    } else if (!tgt) s.npc = null;
    if (s.stare) tgt = s.stare;
    if (tgt) {
      const dx = tgt[0] - s.pos[0], dz = tgt[2] - s.pos[2];
      ty = clamp(wrap(Math.atan2(dx, dz) - s.yaw), -1.2, 1.2);
      tp = clamp(-Math.atan2(tgt[1] - (s.pos[1] + 1.75), Math.hypot(dx, dz)), -0.4, 0.4);
    }
    // stiff, slightly reluctant motion
    const mv = (cur, to, sp) => cur + clamp((to - cur) * 3, -sp, sp) * dt;
    s.headYaw = mv(s.headYaw, ty, 1.6); s.headPitch = mv(s.headPitch, tp, 1.0);

    if (s.mode === 'stand') {
      if (s.patrol && s.route && patrolTime() && !s.act) { s.wait -= dt; if (s.wait <= 0) goPatrol(s, false); }
      if (!s.act && (s.next -= dt) <= 0) { const a = pickAct(); if (a[0] === 'shift') s.stanceT = R.range(-1, 1); startAct(s, a[0], a[1]); }
    } else {
      if (s.mode === 'patrol' && !patrolTime()) goHome(s, false);
      walkStep(s, dt);
    }
  }

  function settle() {
    for (const s of suits) {
      s.act = null; s.watch = 0; s.headYaw = s.headPitch = 0; s.delay = 0;
      if (s.patrol && s.route && patrolTime()) { goPatrol(s, true); place(s); pose(s); }
      else if (s.mode !== 'stand') goHome(s, true);
      else s.wait = R.range(0, 20);
    }
  }

  // ---------------------------------------------------------------- API
  function salute(o = {}) {
    o = o || {};
    if (typeof o === 'string') o = byId.has(o) ? { id: o } : { room: o }; else if (Array.isArray(o)) o = { position: o }; else if (typeof o === 'number') o = { radius: o };
    const c = o.position || o.pos || S.eye, rad = o.radius ?? (o.all ? 1e9 : 30);
    let list = suits.filter((s) => (o.id ? s.id === o.id : o.room ? s.slot.room === o.room : Math.hypot(s.pos[0] - c[0], (s.pos[1] - c[1]) * 2, s.pos[2] - c[2]) < rad));
    if (!list.length && !o.id && !o.room && o.radius === undefined) list = suits;
    list.sort((a, b) => Math.hypot(a.pos[0] - c[0], a.pos[2] - c[2]) - Math.hypot(b.pos[0] - c[0], b.pos[2] - c[2]));
    list.forEach((s, k) => { s.act = 'salute'; s.actT = 0; s.actD = o.duration || 4; s.delay = Math.min(2, k * 0.08); });
    if (list.length) { S.audio('armour', list[0].pos, 0.9); ctx.events.emit('armour:salute', { count: list.length, position: c }); }
    return list.length;
  }
  const describe = (s) => ({ id: s.id, room: s.slot.room, kind: VARIANTS[s.v].name, weapon: VARIANTS[s.v].weapon, position: s.pos.slice(), pos: s.pos.slice(), home: s.home.slice(), yaw: s.yaw, forward: [Math.sin(s.yaw), 0, Math.cos(s.yaw)],
    state: s.act || (s.mode === 'stand' ? (s.watch > 0 ? 'watch' : 'guard') : s.mode), patrolling: s.mode === 'patrol', canPatrol: !!s.route });
  const byId = new Map(suits.map((s) => [s.id, s]));
  Object.assign(api, {
    list: (f) => suits.filter((s) => !f || (typeof f === 'function' ? f(describe(s)) : typeof f === 'string' ? s.slot.room === f : !f.room || s.slot.room === f.room)).map(describe),
    get: (id) => (byId.has(id) ? describe(byId.get(id)) : null),
    count: () => N,
    salute,
    act: (id, act = 'adjust', d = 5) => { const s = byId.get(id); if (!s) return false; s.delay = 0; startAct(s, act, d); return true; },
    patrol: (on) => { forcePatrol = on === null || on === undefined ? null : !!on; for (const s of suits) if (s.patrol) s.wait = 0; return suits.filter((s) => s.route).length; },
  });
  ctx.stats('armour', () => N);
  ctx.control('salute', { type: 'button', label: '盔甲敬礼 Armour salute', action: () => salute() });
  ctx.control('patrol', { type: 'select', label: '盔甲巡逻 Armour patrol', options: [{ value: 'auto', label: '自动 Auto' }, { value: 'on', label: '开 On' }, { value: 'off', label: '关 Off' }], get: () => (forcePatrol === null ? 'auto' : forcePatrol ? 'on' : 'off'), set: (v) => api.patrol(v === 'auto' ? null : v === 'on') });

  S.onJump(settle);
  S.onSpell((sp) => { if (!sp.player && R() < 0.85) return; for (const s of suits) { if (s.dist > NEAR) continue; const d = Math.hypot(s.pos[0] - sp.pos[0], s.pos[1] + 1 - sp.pos[1], s.pos[2] - sp.pos[2]); if (d < 5 && s.act !== 'salute') { s.delay = d * 0.05; startAct(s, sp.spell === 'patronus' ? 'salute' : d < 2.5 ? 'startle' : 'present', d < 2.5 ? 2.2 : 3.5); if (sp.player) speak(s, 'spell', false, sp.spell); } } });
  ctx.events.on('bell:ring', (e) => { if (e?.kind === 'alarm') for (const s of suits) if (s.dist < NEAR) { startAct(s, 'present', 6); s.delay = R() * 0.8; } });
  for (const s of suits) ctx.interact.register({ id: 'enchanted.' + s.id, kind: 'armour', position: s.patrol ? () => [s.pos[0], s.pos[1] + 1.3, s.pos[2]] : [s.pos[0], s.pos[1] + 1.3, s.pos[2]], radius: 0.5, room: s.slot.room, tags: ['armour'], state: {}, prompt: '向盔甲致意 | Greet the armour',
    actions: { use: () => { s.delay = 0; const a = R.pick(['salute', 'salute', 'bow', 'visor', 'laugh']); startAct(s, a, 3.6); s.watch = 5; speak(s, a, true); return true; } } });

  for (const s of suits) { if (s.patrol) s.route = makeRoute(s); place(s); pose(s); }

  let started = false;
  function conform() { started = true; for (const s of suits) fit(s); settle(); }
  function fit(s) {
    const d = probeWall(ctx, [s.slot.wallPos[0], s.slot.wallPos[1] + 1.2, s.slot.wallPos[2]], s.slot.normal, 1.0, 0.6, s.slot.room);
    let moved = false;
    if (d !== null) s.fitted = true;
    if (d !== null && d > 0.02 && d < 0.7) { s.home = [s.slot.pos[0] + s.slot.normal[0] * d, s.slot.pos[1], s.slot.pos[2] + s.slot.normal[2] * d]; moved = true; }
    const gy = ctx.collision.groundAt(s.home[0], s.home[2], s.home[1] + 0.4, { terrain: false, mask: 1 }).y;
    if (isFinite(gy) && Math.abs(gy - s.home[1]) > 0.01 && Math.abs(gy - s.home[1]) < 0.4) { s.home[1] = gy; moved = true; }
    if (moved) { plinths.setPosition(s.i, ...s.home); ctx.collision.move(s.col, [s.home[0], s.home[1] + 1, s.home[2]]); }
    if (s.patrol) s.route = makeRoute(s);
    if (s.mode === 'stand' || !s.route) { if (moved || s.mode !== 'stand' || !s.posed) goHome(s, true); }
    else if (s.wp >= s.route.length) s.wp = 0;
  }

  let tick = 0, farT = 0;
  function update(dt) {
    if (dt <= 0) return;
    dt = Math.min(dt, 0.1); tick++; farT += dt;
    const c = S.viewOverride || S.eye, doFar = farT > 0.5;
    S.armourNear = false;
    for (const s of suits) {
      s.dist = Math.hypot(s.pos[0] - c[0], s.pos[1] + 1 - c[1], s.pos[2] - c[2]);
      if (s.dist < NEAR) {
        if (s.dist < 25) S.armourNear = S.watchers = true;
        if (started && !s.fitted && doFar && (s.tries = (s.tries || 0) + 1) < 8) fit(s);
        think(s, dt);
        const busy = s.act || s.mode !== 'stand' || s.watch > 0 || s.npc || Math.abs(s.headYaw) > 0.01 || Math.abs(s.stance - s.stanceT) > 0.01;
        if (busy ? (s.dist < 18 || (tick + s.i) % 3 === 0) : (tick + s.i) % 20 === 0) pose(s);
      } else if (doFar && (s.patrol || s.act)) {
        if (s.act) { s.act = null; pose(s); }
        if (s.patrol) { for (let k = 0; k < 5; k++) think(s, 0.1 * Math.min(1, farT / 0.5)); }
      }
    }
    if (doFar) farT = 0;
  }
  return { update, conform, suits, pose, meshes };
}
