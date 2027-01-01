// reparo, alohomora, patronus, ventus, tempestas, lumina, runes, shield
import { ST, SP, SW, VO, DI } from './fx.js';
import { Trail, helix, arcPath, makeBolt, drawBolt, boltPath } from './kit.js';
import { itemPos } from './objects.js';
import { gothicArch } from '../../engine/geometry.js';
import { R, rand, rng, v3, Q, clamp, saturate, lerp, smoothstep, damp, easeOut, easeIn, easeInOut, easeOutBack, easeOutExpo, env, pulse, basis, bezier, flat, randDir, randInSphere, coneDir, mixc, wob, TAU, PAL, toVec, toLinear } from './util.js';

const UP = [0, 1, 0];

export function makeSpells2(M, { later, windup }) {
  const { fx, effects: E, kit: K, world: W, ctx, objects: O } = M;
  const S = {};

  // ================================================================ REPARO
  const REP = [1.0, 0.66, 0.3], REP2 = [1.0, 0.84, 0.58];
  S.reparo = (c) => {
    const fixable = (it) => O.can(it, 'repair');
    const broken = (it) => fixable(it) && (it.state?.broken === undefined ? it.kind === 'breakable' || it.state?.damaged : !!it.state.broken);
    const range = c.opts.radius ?? 18;
    let items = [];
    const first = (c.item && fixable(c.item) ? c.item : null) || (c.target && !c.item ? O.near(c.target, 3, broken)[0]?.item : null) || O.pick(c.eye, c.dir, range, broken, { assist: 0.15 });
    if (first) { items = [first]; if (!c.opts.single && !c.npc) for (const q of O.near(itemPos(first), 5, broken)) if (q.item !== first && items.length < 5) items.push(q.item); }
    else items = O.near(c.eye, range * 0.7, broken).filter((q) => W.visible(c.eye, q.p, 1)).slice(0, c.npc ? 1 : 4).map((q) => q.item);
    const handle = { spell: 'reparo', count: items.length, active: true, position: items[0] ? itemPos(items[0]) : c.tip() };
    windup(c, 'circle', 0.3, REP, (p) => {
      if (!items.length) {
        // nothing broken: a brief mending flourish over the aimed spot (and our own scattered props drift home if asked)
        const aim = c.aimPoint(8), q = aim.hit ? v3.mad(aim.point, aim.normal, 0.3) : v3.mad(c.eye, c.aimDir(), 3);
        const moved = c.opts.all || c.isPlayer ? M.props.list.filter((P) => !P.held && !P.frag && v3.dist(P.pos, q) < 6 && v3.dist(P.pos, P.home.pos) > 0.6).slice(0, 6) : [];
        const astray = c.opts.all || c.isPlayer ? O.near(q, 6, (it) => !it.magicProp && fixable(it) && O.can(it, 'move') && !it.state?.broken && !O.held.has(it)).filter((k) => O.displaced(k.item, k.p)).slice(0, 8) : [];
        K.comet(arcPath(p, q, 0.3, 0.3), { c: REP, c2: REP2, w: 0.012, speed: 18, onArrive: () => {
          if (moved.length || astray.length) { moved.forEach((P, i) => later(i * 0.15, () => sendHome(c, P)));
            astray.forEach((k, i) => later(i * 0.15, () => { fx.swarm({ mode: SW.BURST, pos: k.p, count: 30, kind: SP.MIX, color: REP2, color2: REP, intensity: 2.5, size: 0.018, p: [0.2, 0, 1, 0.5], speed: 1.2, drag: 3, life: 1.2 }); O.act(k.item, 'repair', { spell: 'reparo', source: c.source }); const np = itemPos(k.item); if (np && v3.dist(np, k.p) > 0.5) K.impact(np, null, REP, { power: 0.35, sparks: 14, light: 4 }); }));
            mendFx(q, 0.5, 1.4, false); handle.count = moved.length + astray.length; }
          else mendFx(q, 0.3, 1.1, true, 0.6);
          c.effect(q, { count: moved.length + astray.length }); later(1.5, () => (handle.active = false));
        } });
        return;
      }
      items.forEach((it, i) => later(i * 0.25, () => {
        let tp = itemPos(it); if (!tp) return; if (!it.magicProp) tp = O.mendSpot(it, tp);
        K.comet(arcPath(c.tip(), tp, 0.4, rand(-0.4, 0.4)), { c: REP, c2: REP2, w: 0.014, speed: 18, strands: 3, cheap: i > 1, onArrive: () => {
          const dur = 1.8, r = clamp((it.radius || 0.4) * 0.8, 0.2, 1.2);
          if (i === 0) c.effect(tp, { count: items.length, target: it.id });
          if (it.magicProp) { O.act(it, 'repair', { spell: 'reparo', source: c.source, duration: dur }); mendFx(tp, r, dur, false); }
          else {
            // Foreign object: our shards of light rewind into its silhouette, then the owner restores it.
            const self = it.animatedRepair || it.tags?.includes('animated_repair') || it.state?.repairDuration;
            M.audio('repair', tp, 0.6);
            if (self) { O.act(it, 'repair', { spell: 'reparo', source: c.source, duration: dur }); mendFx(tp, r, +it.state?.repairDuration || dur, false); }
            else { mendFx(tp, r, dur, true); later(dur * 0.92, () => { O.mend(it, { spell: 'reparo', source: c.source, duration: dur }); const np = itemPos(it); if (np && v3.dist(np, tp) > 0.5) K.impact(np, null, REP, { power: 0.5, sparks: 20 }); }); }
          }
          later(dur, () => (handle.active = false));
        } });
      }));
    });
    return handle;
  };
  function sendHome(c, P) {
    const h = O.grab(P.item, 'reparo', c.source); if (!h) return;
    const a = h.pos.slice(), b = P.home.pos, q0 = h.q, T = clamp(v3.dist(a, b) / 4, 0.8, 2), tr = new Trail(0.5);
    E.add({ dur: T + 0.6, update(dt, e) { const u = easeInOut(e.t / T); if (h.alive) { const p = v3.lerp(a, b, u); p[1] += Math.sin(Math.PI * u) * 0.8; h.move(p, Q.slerp(q0, P.home.q, u)); tr.push(p, dt); if (e.t >= T) { h.move(b, P.home.q); h.release([0, 0, 0]); } } else tr.push(null, dt); },
      draw(fx) { tr.draw(fx, ST.FIL, 0.015, REP, 1.8); }, end() { if (h.alive) h.release([0, 0, 0]); } });
  }
  /** Reassembly effect: a reversing clock-ring, inward spirals and (optionally) phantom shards. */
  function mendFx(p, r, dur, shards, power = 1) {
    const g = W.ground(p, 0.2), gy = p[1] - g < 3 ? g : p[1] - r, seed = R() * 10;
    // where loose fragments would have come to rest
    let fy = gy; { const side = W.ground([p[0] + 0.7, p[1], p[2]], 0.2); if (side < gy - 0.3 && p[1] - side < 3) fy = side; }
    const N = shards ? Math.round(46 * power) + 10 : 0;
    const sh = [...Array(N)].map((_, i) => {
      // target on an urn-like / rounded silhouette
      const v = R(), a = R() * TAU, prof = 0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.1));
      const to = [Math.cos(a) * r * 0.7 * prof, (v - 0.5) * r * 1.7, Math.sin(a) * r * 0.7 * prof];
      const fa = a + rand(-1, 1), fd = rand(0.5, 1.8) * (0.6 + r * 1.5);
      return { to, from: [Math.cos(fa) * fd, fy - p[1] + 0.02, Math.sin(fa) * fd], d: v * 0.35 + R() * 0.15, lift: rand(0.3, 0.9), sw: rand(1.5, 3.5), s: rand(0.04, 0.08) * (0.6 + r), seed: R(), n: randDir() };
    });
    const at = (s, u) => { const e = easeInOut(u), arc = Math.sin(Math.PI * e); const x = lerp(s.from[0], s.to[0], e), y = lerp(s.from[1], s.to[1], e) + arc * s.lift, z = lerp(s.from[2], s.to[2], e); const an = (1 - e) * s.sw * 0.6 + arc * 0.8, cs = Math.cos(an), sn = Math.sin(an); return [p[0] + x * cs - z * sn, p[1] + y, p[2] + x * sn + z * cs]; };
    fx.swarm({ mode: SW.GATHER, pos: p, axis: UP, count: 70 * power, kind: SP.STREAK, color: REP, color2: REP2, intensity: 2.5, size: 0.005, p: [r * 2.5 + 0.6, -5], life: dur * 0.5, stagger: dur * 0.5, stretch: 0.035 });
    E.add({ dur: dur + 1.6, at: [[dur, () => {
      K.impact(p, null, REP, { c2: REP2, power: 0.55 + r * 0.5, light: 16, sparks: 30, grav: 0.5 });
      K.afterglow(p, r + 0.4, REP, { n: 40, dur: 2.5 });
      M.audio('magic_chime', p, 0.5);
    }]], draw(fx, e) {
      const t = e.t, u = saturate(t / dur), k = env(t, dur + 0.8, 0.25, 0.9) * power * (shards ? 1.5 : 1), post = Math.max(0, t - dur);
      // counter-rotating dial: time running backward
      const dial = [p[0], gy + 0.03, p[2]], DR = r * 1.3 + 0.3, spin = -t * (2 + 4 * u) ;
      if (fy === gy) fx.volume(VO.SIGIL, [p[0], gy, p[2]], DR * 1.15, REP, 0.9 * k, UP, [saturate(t / 0.5), 0, 0.2, seed]);
      else fx.ring([p[0], p[1] - r, p[2]], UP, DR, 0.01, REP, 1.6 * k, { seg: 48, to: TAU * saturate(t / 0.5) });
      for (let i = 0; i < 12; i++) { const a = spin * 0.5 + (i / 12) * TAU, l = i % 3 ? 0.08 : 0.18; if (fx.strand(ST.FIL, i)) { const y = p[1] + (u - 0.5) * r * 1.6; const rr = r + 0.25; fx.pt(p[0] + Math.cos(a) * rr, y, p[2] + Math.sin(a) * rr, 0.008, REP2, 2 * k); fx.pt(p[0] + Math.cos(a) * (rr + l), y, p[2] + Math.sin(a) * (rr + l), 0.006, REP, 1.5 * k); } }
      const sy = p[1] + (easeInOut(u) - 0.5) * r * 1.8;
      if (t < dur + 0.1) { fx.ring([p[0], sy, p[2]], UP, r + 0.25, 0.012, REP2, 2.2 * k, { seg: 48 }); fx.ring([p[0], sy, p[2]], UP, (r + 0.25) * 0.93, 0.005, REP, 1.5 * k, { seg: 48 }); }
      // inward helices
      if (t < dur) for (let i = 0; i < 5; i++) fx.curve(28, ST.FIL, seed + i, REP, (s, o) => {
        const w = saturate(u * 1.25 - 0.25 + s * 0.25 + (i % 2) * 0.05), rr = lerp(r * 3 + 0.9, r * 0.5, easeIn(w) * 0.6 + w * 0.4), a = (i / 5) * TAU - w * 7 + seed;
        o.p = [p[0] + Math.cos(a) * rr, lerp(fy + 0.05, p[1] + (i / 4 - 0.5) * r, w) + Math.sin(w * Math.PI) * 0.4, p[2] + Math.sin(a) * rr]; o.w = 0.014; o.a = 2.8 * k * s * (1 - smoothstep(0.85, 1, u));
      });
      for (const s of sh) {
        const lu = saturate((u - s.d) / 0.5), q = at(s, lu), fade = (1 - smoothstep(0, 0.5, post)) * smoothstep(0, 0.2, t);
        const tumble = (1 - easeInOut(lu)) * 6, n = v3.norm(v3.lerp(v3.norm([s.to[0], 0.2, s.to[2]]), v3.norm([s.n[0] + Math.sin(tumble + s.seed * 9), s.n[1], s.n[2] + Math.cos(tumble)]), 1 - lu));
        fx.sprite(SP.SHARD, q, s.s * (1 + post), lu >= 1 ? REP2 : REP, (lu >= 1 ? 2.4 : 3.6) * fade, lu <= 0 ? UP : n, s.seed);
        if (lu > 0.02 && lu < 1 && s.seed < 0.5) fx.curve(8, ST.FIL, s.seed, REP, (w, o) => { o.p = at(s, Math.max(0, lu - (1 - w) * 0.18)); o.w = 0.006; o.a = 1.6 * w; });
      }
      fx.halo(p, r * 3 + 1, REP, (0.25 + 0.5 * u * u) * k, r * 0.6 + 0.1);
      fx.light([p[0], p[1] + r + 0.5, p[2]], REP, (3 + 5 * u) * k, 8, 0.7);
      if (t < dur) fx.distort(DI.LENS, p, r * 1.8 + 0.4, 0.5 * Math.sin(Math.PI * u), -1.5 * u);
    } });
  }

  // ================================================================ ALOHOMORA
  const KEY = [1.0, 0.66, 0.28], KEY2 = [1.0, 0.78, 0.45];
  const OPENABLE = new Set(['door', 'secret', 'container', 'switch', 'gate', 'chest', 'lock', 'portal', 'passage', 'window']);
  S.alohomora = (c) => {
    const range = c.opts.radius ?? 16;
    const openable = (it) => {
      if (it.kind === 'npc' || it.state?.open === true && !it.state?.locked) return false;
      if (O.can(it, 'unlock')) return true;
      if (O.can(it, 'open')) return OPENABLE.has(it.kind) || !['book', 'seat'].includes(it.kind);
      if (!O.can(it, 'use')) return false;
      if (it.kind === 'secret') return true;
      // generic 'use' toggles only count when they plainly describe something shut
      return (it.kind === 'container' || it.kind === 'switch' || it.kind === 'chest') && (it.state?.open === false || it.state?.locked === true);
    };
    const pri = (it) => (it.state?.locked ? -0.5 : 0) + (it.kind === 'secret' ? -0.4 : 0);
    let it = (c.item && (openable(c.item) || O.can(c.item, 'open') || O.can(c.item, 'use')) ? c.item : null) || (c.target && !c.item ? O.near(c.target, 3, openable)[0]?.item : null) || O.pick(c.eye, c.dir, range, openable, { assist: 0.14, score: pri, los: false });
    if (it && !c.item) { const p = itemPos(it); if (!W.visible(c.eye, p, Math.max(1.6, (it.radius || 1) + 0.8))) it = null; }
    if (!it) { // secrets answer even a searching wand
      const l = O.near(c.eye, range * 0.75, (i) => openable(i) && (i.kind === 'secret' || i.state?.locked)).filter((q) => v3.dot(v3.norm(v3.sub(q.p, c.eye)), c.dir) > 0.5 && W.visible(c.eye, [q.p[0], q.p[1] + 0.5, q.p[2]], 2));
      it = l[0]?.item || null;
    }
    // plan door fallback
    let door = null;
    const findDoor = (p, rad, needAim) => { let best = null, bs = 1e9; for (const d of ctx.plan.doors) { if (['open', 'arch', 'bridge', 'passage'].includes(d.kind) && !d.secret) continue; const q = [d.pos[0], d.pos[1] + Math.min(1.3, d.height / 2), d.pos[2]], L = v3.dist(q, p); if (L > rad) continue; let s = L; if (needAim) { const cs = v3.dot(v3.norm(v3.sub(q, p)), c.dir); if (cs < 0.8 && L > 2.5) continue; s = L * (2 - cs) - (d.secret ? 3 : 0); } if (s < bs) { bs = s; best = d; } } return best; };
    if (it) { const id = it.door || it.doorId || it.state?.door; door = (typeof id === 'string' && ctx.plan.door(id)) || (typeof id === 'object' && id) || ((it.kind === 'door' || it.kind === 'secret') ? ctx.plan.door(String(it.id).replace(/^.*door[:.]/, '')) || findDoor(itemPos(it), 2.5, false) : null); }
    else if (typeof c.opts.target === 'string' && ctx.plan.door(c.opts.target)) door = ctx.plan.door(c.opts.target);
    else door = c.target ? findDoor(c.target, 4, false) : findDoor(c.eye, range, true);

    const handle = { spell: 'alohomora', active: true, position: c.tip(), count: it || door ? 1 : 0 };
    // where to draw the mechanism
    let p, n, secret = it ? it.kind === 'secret' || !!door?.secret || it.tags?.includes('secret') : !!door?.secret;
    let frame = null;
    if (it || door) {
      p = it ? itemPos(it) : [door.pos[0], door.pos[1] + 1.25, door.pos[2]];
      if (door) {
        const dn = door.normal.length === 2 ? [door.normal[0], 0, door.normal[1]] : door.normal;
        n = v3.dot(dn, v3.sub(c.eye, door.pos)) < 0 ? v3.scale(dn, -1) : dn.slice();
        if (Math.abs(p[1] - door.pos[1]) < 0.4) p = [p[0], door.pos[1] + Math.min(1.3, door.height * 0.5), p[2]];
        frame = { base: door.pos, w: door.width, h: door.height };
      } else {
        n = toVec(it.normal || it.state?.normal || it.forward);
        const g = W.ground(p, 0.2);
        if ((it.kind === 'door' || it.kind === 'secret') && p[1] - g < 0.4) p = [p[0], g + 1.25, p[2]];
        const toP = v3.norm(v3.sub(p, c.eye)), hit = W.ray(c.eye, toP, v3.dist(p, c.eye) + 1.0, { terrain: false });
        if (!n) n = hit && Math.abs(hit.normal[1]) < 0.5 ? hit.normal : v3.scale(flat(toP), -1);
        if (hit && (it.kind === 'door' || it.kind === 'secret')) p = hit.point;
        const w = it.width || it.state?.width, h = it.height || it.state?.height;
        if (w && h) frame = { base: [p[0], g, p[2]], w, h }; else if (secret) frame = { base: [p[0], g, p[2]], w: 1.6, h: 2.6 };
      }
      n = v3.norm(n); if (v3.dot(n, v3.sub(c.eye, p)) < 0) n = v3.scale(n, -1);
      if (door) { const hit = W.ray(v3.mad(p, n, 1.5), v3.scale(n, -1), 2.0, { terrain: false }); if (hit) p = hit.point; }
    } else { const a = c.aimPoint(6); p = a.hit ? a.point : v3.mad(c.eye, c.aimDir(), 2.5); n = a.hit ? a.normal : v3.scale(c.aimDir(), -1); }
    const small = it && !['door', 'secret'].includes(it.kind);
    const C = v3.mad(p, n, small ? 0.25 : 0.12), size = small ? 0.22 : it || door ? 0.55 : 0.3;
    handle.position = C;
    windup(c, 'tap', 0.25, KEY, (tip) => {
      K.comet(arcPath(tip, C, 0.2, 0.25), { c: KEY, c2: KEY2, w: 0.012, speed: 16, strands: 2, onArrive: () => mechanism(C, n, size, frame, secret, !!(it || door), () => {
        let ok = false; const cc = { spell: 'alohomora', source: c.source, point: p };
        if (it) {
          const wasLocked = !!it.state?.locked;
          if (O.can(it, 'unlock') && (wasLocked || it.state?.locked === undefined)) ok = O.act(it, 'unlock', cc);
          if (O.can(it, 'open') && !it.state?.open) ok = O.act(it, 'open', cc) || ok;
          else if (!O.can(it, 'open') && !ok && O.can(it, 'use')) ok = O.act(it, 'use', cc);
          if (!ok && O.can(it, 'open') && O.can(it, 'use') && !it.state?.open) ok = O.act(it, 'use', cc);
        } else if (door) {
          if (door.id === ctx.plan.requirement?.door?.id || /ror/.test(door.id)) { try { const rq = ctx.services.get('requirement'); if (rq?.open) ok = !!rq.open(c.opts.form); } catch {} }
          if (!ok) {
            ctx.events.emit('door:open', { id: door.id, source: c.source, spell: 'alohomora', unlock: true });
            // with builders present, only a door somebody actually opened counts
            const owners = ['halls', 'interiors'].map((n) => ctx.services.get(n)).filter((s) => s && !s.placeholder && s.getDoor);
            ok = !owners.length || owners.some((s) => { try { return !!s.getDoor(door.id)?.open; } catch { return false; } });
          }
        }
        handle.ok = ok; handle.active = false;
        if (ok) M.audio(secret ? 'secret_open' : 'door_open', C, 0.7); else M.audio('door_locked', C, 0.5);
        c.effect(C, { target: it?.id || door?.id, success: ok, secret });
        return ok;
      }) });
    }, { power: 0.7 });
    return handle;
  };
  function mechanism(C, n, R0, frame, secret, real, onOpen) {
    let [T, B] = basis(n); if (Math.abs(n[1]) < 0.9) { T = v3.norm(v3.cross(UP, n)); B = v3.cross(n, T); }
    const P = (x, y, z = 0) => [C[0] + (T[0] * x + B[0] * y) * R0 + n[0] * z * R0, C[1] + (T[1] * x + B[1] * y) * R0 + n[1] * z * R0, C[2] + (T[2] * x + B[2] * y) * R0 + n[2] * z * R0];
    const seed = R() * 10, tOpen = real ? 1.5 : 0.9;
    const clicks = [0.45, 0.7, 0.9, 1.08, 1.22, 1.34];
    // stepped rotation like tumblers falling into place
    const stepped = (t, k) => { let a = 0; clicks.forEach((ct, i) => { if ((i + k) % 2 === 0 || i > 3) a += easeOutBack(saturate((t - ct - k * 0.03) / 0.12), 2.5); }); return a; };
    const gear = (cx, cy, z, r, teeth, rot, a, w = 0.008) => {
      fx.curve(teeth * 4, ST.FIL, seed, KEY, (u, o, i) => { const k = i % 4, an = rot + ((Math.floor(i / 4) + [0, 0.15, 0.5, 0.65][k]) / teeth) * TAU, rr = r * (k === 1 || k === 2 ? 1.13 : 1); o.p = P(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr, z); o.w = w; o.a = a; });
      fx.curve(24, ST.FIL, seed, KEY, (u, o) => { const an = u * TAU; o.p = P(cx + Math.cos(an) * r * 0.72, cy + Math.sin(an) * r * 0.72, z); o.w = w * 0.7; o.a = a * 0.8; });
      for (let s = 0; s < 4; s++) { const an = rot + (s / 4) * TAU; if (fx.strand(ST.FIL, s)) { fx.ptv(P(cx + Math.cos(an) * r * 0.15, cy + Math.sin(an) * r * 0.15, z), w * 0.7, KEY, a * 0.8); fx.ptv(P(cx + Math.cos(an) * r * 0.72, cy + Math.sin(an) * r * 0.72, z), w * 0.7, KEY, a * 0.8); } }
    };
    const circ = (r, z, a, w = 0.008, f0 = 0, f1 = TAU, col = KEY) => fx.curve(Math.max(8, Math.ceil(((f1 - f0) / TAU) * 64)), ST.FIL, seed, col, (u, o) => { const an = lerp(f0, f1, u); o.p = P(Math.cos(an) * r, Math.sin(an) * r, z); o.w = w; o.a = a; });
    let outline = null;
    if (frame && (secret || frame.w < 8)) { const base = v3.mad(frame.base, n, v3.dot(v3.sub(C, frame.base), n) - 0.06); outline = gothicArch(frame.w, frame.h, { pointed: 0.8, seg: 10 }).map(([x, y]) => [base[0] + T[0] * x, base[1] + y, base[2] + T[2] * x]); }
    let ok = true;
    const w = 0.005 + R0 * 0.018;
    E.add({ dur: tOpen + (secret ? 3.2 : 1.8), at: [...clicks.filter((t) => t < tOpen).map((t, i) => [t, () => { const an = i * 2.4; fx.burst(P(Math.cos(an) * 0.8, Math.sin(an) * 0.8, 0.1), 6, { kind: SP.STREAK, c: KEY2, c1: KEY, a: 4, size: 0.004, speed: 1.5, grav: 5, life: 0.4, stretch: 0.03 }); if (i % 2 === 0) M.audio('knock', C, 0.15); }]),
      [tOpen, () => { ok = onOpen(); if (ok) { K.impact(C, null, KEY, { c2: KEY2, power: 0.4 + R0, light: 14, sparks: 36, grav: 2 }); M.audio('magic_chime', C, 0.45);
        if (outline) for (let i = 0; i < (secret ? 120 : 40); i++) { const j = Math.floor(R() * (outline.length - 1)), q = v3.lerp(outline[j], outline[j + 1], R()); fx.emit({ p: q, v: v3.add(v3.scale(n, rand(0.1, 0.8)), randInSphere(0.3)), life: rand(1, 2.8), size: rand(0.01, 0.025), size1: 0.003, c: KEY2, c1: KEY, a: 2.5, drag: 1, grav: -0.1, turb: 0.6, delay: R() * 0.8, twinkle: 0.5 }); }
        if (secret && outline) fx.burst(v3.add(frame.base, [0, 0.2, 0]), 14, { kind: SP.SMOKE, c: [0.5, 0.46, 0.4], a: 0.2, size: 0.3, size1: 1.0, speed: 0.8, radius: frame.w * 0.5, v: v3.scale(n, 0.6), life: 2.5, drag: 1.5 });
      } else fx.burst(C, 30, { c: KEY, c1: PAL.ember, a: 2, size: 0.014, size1: 0.003, speed: 0.6, radius: R0, grav: 3, life: 0.9 }); }]],
      draw(fx, e) {
        const t = e.t, inn = easeOut(t / 0.4), post = Math.max(0, t - tOpen), k = inn * (1 - smoothstep(0, ok ? 0.7 : 0.35, post));
        if (outline) { // trace the doorway
          const rev = easeInOut(t / tOpen), oa = (secret ? 2.4 : 1.0) * smoothstep(0, 0.3, t) * (1 - smoothstep(0.3, secret ? 3 : 1.4, post)) * (ok ? 1 : 0.3);
          const half = (outline.length - 1) / 2;
          for (const s of [0, 1]) for (const [sty, ww, aa] of [[ST.RUNE, 0.035, 1], [ST.WISP, 0.14, 0.3]]) {
            const m = 30; fx.curve(m, sty, s + seed, KEY, (u, o) => { const f = u * rev * half, idx = s ? outline.length - 1 - f : f, i0 = Math.min(outline.length - 2, Math.floor(idx)); o.p = v3.lerp(outline[i0], outline[i0 + 1], idx - i0); o.w = ww; o.a = oa * aa; });
            if (rev < 1 && sty === ST.RUNE) { const f = rev * half, idx = s ? outline.length - 1 - f : f, i0 = Math.min(outline.length - 2, Math.floor(idx)); fx.glint(v3.lerp(outline[i0], outline[i0 + 1], idx - i0), 0.15, KEY2, 3, u01(t)); }
          }
          if (secret && post > 0) { const mid = [frame.base[0], frame.base[1] + frame.h * 0.45, frame.base[2]], g = Math.exp(-post * 1.2); fx.light(v3.mad(mid, n, 1.2), KEY, 10 * g, 9, 1.4); fx.halo(v3.mad(mid, n, 0.2), frame.h * 0.8, KEY, 0.5 * g, frame.w * 0.4); }
        }
        if (k <= 0.003) return;
        const ex = 1 + easeOut(post / 0.7) * 0.5, A = 2.6 * k, shake = !ok && post > 0 ? Math.sin(post * 80) * 0.05 : 0;
        const s1 = stepped(t, 0) * 0.5, s2 = -stepped(t, 1) * 0.7, s3 = stepped(t, 0) * 0.26 + stepped(t, 1) * 0.4;
        const zz = (z) => z * (1 + post * 3) * inn;
        circ(1.0 * ex, zz(0), A, w * 1.2, Math.PI / 2, Math.PI / 2 + TAU * inn);
        circ(0.93 * ex, zz(0.02), A * 0.7, w * 0.7, -Math.PI / 2, -Math.PI / 2 + TAU * inn);
        for (let i = 0; i < 36; i++) { const an = s3 * 0.5 + (i / 36) * TAU; if (i / 36 > inn) break; const l = i % 3 ? 0.05 : 0.11; if (fx.strand(ST.FIL, i)) { fx.ptv(P(Math.cos(an) * 0.93 * ex, Math.sin(an) * 0.93 * ex, zz(0.02)), w * 0.7, KEY, A * 0.8); fx.ptv(P(Math.cos(an) * (0.93 - l) * ex, Math.sin(an) * (0.93 - l) * ex, zz(0.02)), w * 0.7, KEY2, A * 0.8); } }
        // three arcs that close into a ring as the lock yields
        const close = easeInOut(t / tOpen);
        for (let i = 0; i < 3; i++) { const a0 = s1 + (i / 3) * TAU; circ(0.74 * ex, zz(0.12), A, w * 1.3, a0, a0 + lerp(0.9, TAU / 3, close), KEY2); }
        gear(shake, 0, zz(0.2), 0.36 * ex, 12, s2, A * 0.9, w);
        for (let i = 0; i < 3; i++) { const an = (i / 3) * TAU + Math.PI / 2 + s1 * 0.3; gear(Math.cos(an) * 0.56 * ex, Math.sin(an) * 0.56 * ex, zz(0.26), 0.15 * ex, 7, -s2 * 2.4 + an, A * 0.8, w * 0.8); }
        // bolts withdrawing
        for (let i = 0; i < 4; i++) { const an = (i / 4) * TAU + Math.PI / 4, d = 0.55 + 0.5 * (1 - saturate(stepped(t, i % 2) / 4)) ; const cs = Math.cos(an), sn = Math.sin(an);
          if (fx.strand(ST.RUNE, i)) { fx.ptv(P(cs * (1.55 - d + 0.45) * 0.9 * ex, sn * (1.55 - d + 0.45) * 0.9 * ex, zz(0.06)), w * 2.2, KEY, A * 0.7); fx.ptv(P(cs * (1.55 - d + 0.8) * 0.9 * ex, sn * (1.55 - d + 0.8) * 0.9 * ex, zz(0.06)), w * 2.2, KEY, A * 0.7); } }
        // keyhole
        const kz = zz(0.34), kr = easeInOut((t - tOpen + 0.25) / 0.25) * Math.PI / 2, kc = Math.cos(kr), ks = Math.sin(kr), KP = (x, y) => P((x * kc - y * ks) * ex + shake, (x * ks + y * kc) * ex, kz);
        if (fx.strand(ST.FIL, 3)) { for (let i = 0; i <= 20; i++) { const an = lerp(-Math.PI / 2 + 0.6, Math.PI * 1.5 - 0.6, i / 20); fx.ptv(KP(Math.cos(an) * 0.09, 0.05 + Math.sin(an) * 0.09), w * 1.2, KEY2, A * 1.4); } fx.ptv(KP(-0.08, -0.17), w * 1.2, KEY2, A * 1.4); fx.ptv(KP(0.08, -0.17), w * 1.2, KEY2, A * 1.4); fx.ptv(KP(Math.cos(-Math.PI / 2 + 0.6) * 0.09, 0.05 + Math.sin(-Math.PI / 2 + 0.6) * 0.09), w * 1.2, KEY2, A * 1.4); }
        // the key of light sliding in
        if (t < tOpen + 0.1) { const ins = easeOut((t - 0.1) / 0.4), z0 = lerp(2.5, 0.36, ins); if (fx.strand(ST.RUNE, 5)) { fx.ptv(P(0, 0, z0), w * 2.5, KEY2, A); fx.ptv(P(0, 0, z0 + 0.7), w * 2.5, KEY2, A); }
          fx.curve(20, ST.FIL, 2, KEY2, (u, o) => { const an = u * TAU, x = Math.cos(an) * 0.13; o.p = P(x * kc, x * ks, z0 + 0.83 + Math.sin(an) * 0.13); o.w = w * 1.2; o.a = A; }); }
        // glints racing round the rim
        for (let i = 0; i < 3; i++) { const an = t * 3 + i * 2.1 + s1; const tw = Math.max(0, Math.sin(t * 9 + i * 2)); fx.glint(P(Math.cos(an) * ex, Math.sin(an) * ex, 0.05), R0 * 0.45, KEY2, 3.5 * tw * k, i * 0.3); }
        clicks.forEach((ct, i) => { const d = t - ct; if (d > 0 && d < 0.25) fx.glint(P(Math.cos(i * 2.4) * 0.74, Math.sin(i * 2.4) * 0.74, 0.15), R0 * 0.6, KEY2, 5 * (1 - d / 0.25), 0.5); });
        fx.halo(C, R0 * 2.5, KEY, 0.18 * k, R0 * 0.5);
        fx.light(v3.mad(C, n, 1.3), KEY, 3.5 * k, 7, 1.4);
      } });
  }
  const u01 = (t) => (t * 0.5) % 1;

  // ================================================================ PATRONUS
  const SIL = [0.70, 0.83, 1.0], SIL2 = [0.95, 0.98, 1.0];
  S.patronus = (c) => {
    const prev = M.patroni.get(c.key);
    if (prev && !prev.dead && prev.t > 1.0 && c.isPlayer && !c.opts.force) { prev.dismiss(); c.gesture('lift', 0.15, 0.6); M.patroni.delete(c.key); return { spell: 'patronus', dismissed: true, position: prev.pos, active: false }; }
    const handle = { spell: 'patronus', active: true, position: c.tip(), forward: c.dir };
    let ent = null; handle.stop = handle.dismiss = handle.release = () => { if (ent) ent.dismiss(); else { c.cancelled = true; handle.active = false; } };
    const wind = c.opts.instant ? 0.01 : 0.75;
    // a longer gathering: silver vapour drawn in from all around
    if (wind > 0.1) {
      fx.swarm({ mode: SW.GATHER, pos: c.tip(), axis: c.dir, count: 160, kind: SP.STREAK, color: SIL, color2: SIL2, intensity: 2.0, size: 0.005, p: [1.3, 5], life: 0.55, stagger: 0.3, stretch: 0.07, follow: c.tip });
      const g = W.surface(c.eye);
      E.add({ dur: wind + 0.1, draw(fx, e) { const u = saturate(e.t / wind), p = c.tip();
        for (let i = 0; i < 6; i++) fx.curve(24, i % 2 ? ST.WISP : ST.FIL, i, SIL, (s, o) => { const w = saturate(u * 1.4 - (1 - s) * 0.4), a = i * 1.047 + w * 5, r = (1 - w) * 1.3 + 0.02; const [T, B] = basis(c.dir); o.p = v3.mad(v3.mad(v3.mad(p, c.dir, (1 - w) * 0.8 + 0.1), T, Math.cos(a) * r), B, Math.sin(a) * r); o.w = i % 2 ? 0.08 : 0.008; o.a = (i % 2 ? 0.5 : 1.8) * Math.sin(Math.PI * s) * u; });
        fx.halo(p, 2.5, SIL, 0.8 * u * u, 0.1); fx.light(p, SIL, 14 * u * u, 12, 0.3);
        fx.volume(VO.SIGIL, [c.eye[0], g, c.eye[2]], 1.8, SIL, 0.7 * u, UP, [u, 0, 0.6, 3]);
      } });
    }
    windup(c, 'thrust', wind, SIL, (p) => {
      const d = c.aimDir();
      M.audio('magic_chime', p, 0.9); M.audio('whoosh', p, 0.8);
      if (prev && !prev.dead) prev.dismiss();
      const start = W.clampTo(c.eye, v3.mad(p, d, 1.6), 0.5);
      ent = M.patronus.spawn({ origin: c.opts.hold && c.target ? c.target : start, dir: d, home: c.eye, duration: c.opts.duration, scale: c.opts.scale, speed: c.opts.speed, path: c.opts.path, center: toVec(c.opts.center), hold: c.opts.hold, flap: c.opts.flap, bank: c.opts.bank, turn: c.opts.turn, follow: c.isPlayer ? () => ctx.camera.position : null });

      M.patroni.set(c.key, ent);
      Object.defineProperty(handle, 'position', { get: () => ent.pos, enumerable: true });
      Object.defineProperty(handle, 'forward', { get: () => ent.forward, enumerable: true });
      Object.defineProperty(handle, 'active', { get: () => !ent.dead, enumerable: true });
      handle.entity = ent;
      if (c.opts.hold && c.opts.quiet) return;
      // eruption
      const g = W.surface(c.eye);
      K.impact(start, null, SIL, { c2: SIL2, power: 1.1, light: 40, sparks: 40, grav: 0, dur: 1.2, ring: 0.6 });
      fx.swarm({ mode: SW.BURST, pos: start, axis: d, count: 320, kind: SP.MIX, color: SIL2, color2: [0.45, 0.62, 1.0], intensity: 2.2, size: 0.018, p: [0.2, 0.7, 1, 1.0], speed: 7, drag: 2.2, gravity: -0.2, life: 2.0 });
      fx.swarm({ mode: SW.RING, pos: [c.eye[0], g + 0.1, c.eye[2]], axis: UP, count: 240, kind: SP.MOTE, color: SIL2, color2: SIL, intensity: 2, size: 0.025, p: [9, 0.4, 0.6], life: 1.6 });
      const seed = R() * 9;
      E.add({ dur: 2.2, draw(fx, e) { const u = e.t / 2.2, k = (1 - u) ** 2;
        fx.volume(VO.RING, [c.eye[0], g, c.eye[2]], 12, SIL, 0.8 * k, UP, [easeOut(u * 1.3), 0.5, 2.5, seed]);
        fx.volume(VO.MIST, v3.mad(start, d, 1 + u * 3), 1.2 + easeOut(u) * 2.5, SIL, 0.3 * k, [1, 0.8, 1], [1.0, 0.35, 1.5, seed], [0, -0.2, 0, u * 0.4], [0, 0.6, 0, 0]);
        if (e.t < 0.8) fx.distort(DI.SHOCK, start, 4, 1.2 * (1 - e.t / 0.8), easeOut(e.t / 0.8));
        for (let i = 0; i < 8; i++) { const [T, B] = basis(d); fx.curve(20, ST.WISP, i + seed, SIL, (s, o) => { const w = easeOut(u * 1.8) * 0.7 + s * 0.3, a = i * 0.785 + w * 4, r = 0.1 + w * 1.6; o.p = v3.mad(v3.mad(v3.mad(start, d, w * 5), T, Math.cos(a) * r), B, Math.sin(a) * r); o.w = 0.1 + w * 0.3; o.a = 0.7 * k * Math.sin(Math.PI * s); }); }
      } });
      ctx.events.emit('crowd:react', { kind: 'lookup', position: start, radius: 30 });
      c.effect(start, { guardian: 'heron' });
    }, { power: 1.4, r: 0.5, n: 80 });
    return handle;
  };
  M.patroni = new Map();

  // ================================================================ VENTUS
  const AIR = [0.86, 0.92, 0.95];
  S.ventus = (c) => {
    const handle = { spell: 'ventus', active: true, position: c.tip() };
    windup(c, 'sweep', 0.3, AIR, (p) => {
      const d = c.aimDir(), fd = flat(d);
      let tgt = c.target ? c.target.slice() : null;
      if (!tgt) { const a = c.aimPoint(14); tgt = a.hit && a.distance > 3 ? v3.mad(a.point, a.normal, 0.8) : W.clampTo(c.eye, v3.mad(c.eye, fd, 7), 1.5); if (a.hit && a.distance <= 3) tgt = W.clampTo(c.eye, v3.mad(c.eye, fd, 3), 0.8); }
      const room = W.room(c.eye), gy = W.surface(tgt, 1.0);
      const indoor = !!room;
      let rad = c.opts.radius ?? (indoor ? 2.6 : 4.5), H = c.opts.height ?? (indoor ? 3.6 : 7);
      if (indoor) { H = Math.min(H, Math.max(1.5, room.y + room.height - gy - 0.4)); rad = Math.min(rad, Math.max(1.2, Math.min(room.size?.[0] || 6, room.size?.[1] || 6) * 0.35)); }
      const ceil = W.ceiling([tgt[0], gy + 0.5, tgt[2]], H + 1); if (ceil < H) H = Math.max(1.2, ceil);
      const base = [tgt[0], tgt[1] - gy > 12 ? tgt[1] - 2 : gy, tgt[2]];
      const dur = c.opts.duration ?? 7, str = c.opts.strength ?? 1;
      handle.position = base;
      M.audio('whoosh', p, 1.0);
      // the gust front: a corkscrew of air racing out from the wand
      const end = [base[0], base[1] + 1.0, base[2]], L = v3.dist(p, end), path = arcPath(p, end, 0.2, 0.4), tt = clamp(L / 20, 0.2, 0.7);
      ctx.events.emit('wind:gust', { position: v3.lerp(p, end, 0.5), radius: Math.max(8, L), strength: 14 * str, direction: fd, life: 1.5, source: 'magic' });
      const ph = ctx.services.get('physics');
      const push = ph?.addField?.({ type: 'directional', position: v3.lerp(p, end, 0.5), radius: L * 0.6 + 2, direction: v3.norm(v3.add(fd, [0, 0.25, 0])), strength: 10 * str, life: 0.6 });
      E.add({ dur: tt + 0.6, draw(fx, e) { const h = saturate(e.t / tt), tl = saturate((e.t - 0.15) / (tt + 0.4));
        helix(fx, path, { n: 7, turns: 1.5 + L * 0.12, r: 0.05, r1: 1.3, w: 0.03, c: [0.9, 0.9, 0.9], a: 0.5, seg: 30, phase: e.t * 16, u0: tl, u1: h, style: ST.WIND });
        helix(fx, path, { n: 3, turns: 1.2 + L * 0.1, r: 0.03, r1: 0.9, w: 0.008, c: AIR, a: 0.9, seg: 30, phase: e.t * 16, u0: tl, u1: h });
        if (e.t < tt + 0.2) fx.distort(DI.SHOCK, path(h), 0.6 + h * 1.2, 0.8, 0.7);
      } });
      later(tt * 0.8, () => vortex(c, base, rad, H, dur, str, indoor, fd, handle));
    }, { power: 1.1 });
    return handle;
  };
  function vortex(c, base, rad, H, dur, str, indoor, fd, handle) {
    const Wd = ctx.world, seed = R() * 10, ph = ctx.services.get('physics');
    const onWater = !indoor && W.waterDepth(base[0], base[2]) > 0.2 && base[1] < 1;
    c.effect(base, { radius: rad });
    M.audio('whoosh', base, 0.9);
    // world wind: a ring of tangential sources approximates rotation in the shared field
    const srcs = [];
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; srcs.push({ a, s: Wd.addWindSource({ position: base.slice(), radius: rad * 1.5, strength: 16 * str, direction: [0, 0, 1], life: dur + 0.5 }) }); }
    srcs.push({ a: -1, s: Wd.addWindSource({ position: [base[0], base[1] - 1, base[2]], radius: rad * 2.6, strength: 7 * str, direction: null, life: dur + 0.5 }) });
    const place = () => { for (const o of srcs) { if (o.a < 0) { o.s.position = [base[0], base[1] - 1, base[2]]; continue; } const cs = Math.cos(o.a), sn = Math.sin(o.a); o.s.position = [base[0] + cs * rad * 0.6, base[1] + 1, base[2] + sn * rad * 0.6]; o.s.direction = [-sn, 0.15, cs]; } };
    place();
    const field = ph?.addField?.({ type: 'vortex', position: base, radius: rad * 1.5, height: H * 0.75, strength: 11 * str, lift: 16 * str, swirl: 0.8, inward: 0.9, life: dur });
    // debris appropriate to place and season
    const sw = Wd.seasonW, snow = Wd.effectiveSnow > 0.4;
    let kind = SP.LEAF, c0 = [0.42, 0.14, 0.03], c1 = [0.55, 0.32, 0.05], n = 600, size = 0.06, dust = [0.42, 0.36, 0.28];
    if (indoor) { kind = SP.PAPER; c0 = [0.78, 0.7, 0.55]; c1 = [0.66, 0.56, 0.4]; n = 110 * clamp(rad / 2.6, 0.7, 1.6); size = 0.085; dust = [0.62, 0.58, 0.52]; }
    else if (onWater) { kind = SP.DROP; c0 = c1 = [0.8, 0.85, 0.9]; n = 500; size = 0.012; dust = [0.75, 0.8, 0.85]; }
    else if (snow) { kind = SP.FLAKE; c0 = c1 = [0.9, 0.92, 0.95]; n = 900; size = 0.022; dust = [0.85, 0.88, 0.92]; }
    else if (sw[1] > 0.5) { c0 = [0.12, 0.2, 0.04]; c1 = [0.25, 0.28, 0.06]; n = 260; }
    else if (sw[0] > 0.5) { c0 = [0.75, 0.6, 0.6]; c1 = [0.3, 0.4, 0.12]; n = 320; size = 0.035; }
    else if (sw[3] > 0.5) { c0 = [0.2, 0.13, 0.07]; c1 = [0.3, 0.22, 0.12]; n = 200; }
    const common = { mode: SW.VORTEX, pos: base, duration: dur, fadeIn: 0.5, fadeOut: 1.5, follow: () => base };
    const sws = [
      fx.swarm({ ...common, kind, count: n, color: c0, color2: c1, mix: true, intensity: kind === SP.DROP ? 0.6 : 1, size, p: [rad * 0.3, rad * 0.95, H, 4.2], life: 3.2, stretch: 0.05 }),
      fx.swarm({ ...common, kind: SP.FLAKE, count: indoor ? 300 : 500, color: dust.map((v) => v * 1.3), intensity: 0.7, size: 0.012, p: [rad * 0.3, rad * 1.2, H * 1.1, 5], life: 2.6 }),
      fx.swarm({ ...common, kind: SP.SMOKE, count: indoor ? 20 : 50, color: dust, intensity: indoor ? 0.12 : 0.13, size: rad * 0.25, p: [rad * 0.45, rad * 1.0, H * 0.25, 2.6], life: 2.8 }),
      fx.swarm({ ...common, kind: SP.SMOKE, count: indoor ? 8 : 30, color: dust, intensity: indoor ? 0.08 : 0.07, size: rad * 0.16, p: [rad * 0.15, rad * 0.7, H * 0.9, 3.4], life: 3 }),
    ];
    sws.push(fx.swarm({ ...common, kind: indoor ? SP.STREAK : SP.MOTE, count: indoor ? 160 : 90, color: indoor ? PAL.paleGold : AIR, intensity: indoor ? 2.2 : 1.2, size: indoor ? 0.008 : 0.02, p: [rad * 0.3, rad, H, 4], life: 3, stretch: 0.06 }));
    const rr = rng(Math.floor(seed * 1000));
    const bands = [...Array(indoor ? 34 : 40)].map((_, i) => ({ h: rr() ** 1.4, len: rr.range(1.0, 2.8), sp: rr.range(3, 6), ph: rr() * TAU, r: rr.range(0.65, 1.2), rise: rr.range(0.15, 0.5), w: rr.range(0.03, 0.11), tilt: rr.range(-0.1, 0.1), life: rr.range(1.2, 2.6), off: rr(), glow: i % (indoor ? 4 : 7) === 0 }));
    let wt = 0, gt = 1.5;
    const drift = c.opts.drift ?? (indoor || c.target ? 0 : 0.8);
    handle.stop = handle.release = () => { if (e.t < dur - 1.2) { e.dur = e.t + 1.2; sws.forEach((s) => s.stop(1.2)); } };
    const e = E.add({ dur, tag: 'ventus',
      update(dt, e) {
        if (drift && e.t > 1) { const nx = [base[0] + fd[0] * drift * dt + Math.sin(e.t * 0.7 + seed) * 0.5 * dt, base[1] + 1, base[2] + fd[2] * drift * dt]; if (!W.ray([base[0], base[1] + 1, base[2]], fd, rad * 0.6)) { base[0] = nx[0]; base[2] = nx[2]; base[1] = damp(base[1], W.surface(nx, 1.5), 5, dt); } }
        place(); const k = env(e.t, e.dur, 0.6, 1.5); for (const o of srcs) o.s.strength = (o.a < 0 ? 7 : 16) * str * k;
        if (field && e.dur < dur) field.life = Math.min(field.life, field.age + (e.dur - e.t));
        if ((gt -= dt) < 0 && e.t < e.dur - 1.5) { gt = 2; ctx.events.emit('wind:gust', { position: [base[0], base[1] + 1, base[2]], radius: rad * 2.5, strength: 8 * str, life: 2, source: 'magic', vortex: true }); }
        if (onWater && (wt -= dt) < 0) { wt = 0.2; try { ctx.services.get('water')?.disturb?.({ position: base.slice(), radius: rad, strength: 0.6 * k }); } catch {} }
      },
      draw(fx, e) {
        const t = e.t, k = env(t, e.dur, 0.5, 1.5), grow = easeOut(t / 1.0);
        const sway = (h) => [Math.sin(h * 0.7 + t * 1.3) * 0.12 * h, Math.cos(h * 0.6 + t * 1.1) * 0.12 * h];
        for (const b of bands) {
          const cyc = (t / b.life + b.off), u = cyc % 1, vis = Math.sin(Math.PI * u) * k; if (vis < 0.02) continue;
          const gen = Math.floor(cyc), h0 = ((b.h + gen * 0.37) % 1) * 0.9;
          fx.curve(22, b.glow ? ST.FIL : ST.WIND, b.ph, b.glow ? AIR : [0.85, 0.85, 0.85], (s, o) => {
            const hh = Math.min(1.1, h0 * 0.8 + (u + s * 0.3) * b.rise) * H * grow, an = b.ph + gen + t * b.sp * (1.25 - h0 * 0.5) + s * b.len;
            const r = lerp(rad * 0.22, rad * 0.95, (hh / H) ** 1.2) * b.r * (0.6 + 0.4 * grow) + 0.1, sv = sway(hh), tp = Math.sin(Math.PI * s);
            o.p = [base[0] + sv[0] + Math.cos(an) * r, base[1] + 0.08 + hh + Math.sin(an) * b.tilt * r, base[2] + sv[1] + Math.sin(an) * r];
            o.w = (b.glow ? (indoor ? 0.016 : 0.01) : b.w * (indoor ? 0.9 : 1.2)) * (0.3 + tp); o.a = (b.glow ? (indoor ? 1.3 : 0.6) : (indoor ? 0.6 : 0.45)) * vis * tp * (1 - smoothstep(0.7, 1.05, hh / H));
          });
        }
        // ground skirt
        for (let i = 0; i < 5; i++) { const a0 = t * 3 + i * 1.3; fx.curve(18, ST.WIND, i, [0.85, 0.83, 0.8], (s, o) => { const an = a0 + s * 1.8, r = rad * (1.15 - s * 0.6) * grow; o.p = [base[0] + Math.cos(an) * r, base[1] + 0.1 + s * 0.3, base[2] + Math.sin(an) * r]; o.w = 0.1; o.a = 0.25 * k * Math.sin(Math.PI * s); }); }
        fx.light([base[0], base[1] + H * 0.35, base[2]], AIR, (indoor ? 5 : 10) * k, rad * 3, rad * 0.5);
        fx.volume(VO.MIST, [base[0], base[1] + H * 0.5 * grow, base[2]], Math.max(rad, H * 0.5), dust, 0, [ (rad / Math.max(rad, H * 0.5)) * 0.9, (H * 0.55 * Math.max(0.1, grow)) / Math.max(rad, H * 0.5), (rad / Math.max(rad, H * 0.5)) * 0.9], [(indoor ? 0.45 : 0.55) * k, 0.5 / Math.max(1, rad * 0.5), -3.0, seed], [0, -0.5, 0, 0.08], [0.8, 0, 0, 1]);
        if (t < 1.2) fx.volume(VO.RING, base, rad * 2.2, AIR, 0.35 * (1 - t / 1.2), UP, [easeOut(t / 1.2), 0.6, 1.5, seed]);
        fx.distort(DI.SHIMMER, [base[0], base[1] + H * 0.4, base[2]], rad * 0.9, 0.9 * k, 0, seed, (H * 0.5) / rad);
      },
      end() { srcs.forEach((o) => o.s.remove()); field?.remove(); sws.forEach((s) => s.stop(0.8)); handle.active = false; },
    });
  }

  // ================================================================ TEMPESTAS
  const NEXT = { clear: 'rain', partlycloudy: 'thunderstorm', cloudy: 'rain', overcast: 'rain', rain: 'thunderstorm', storm: 'afterrain', thunderstorm: 'afterrain', afterrain: 'clear', fog: 'clear', snow: 'blizzard', blizzard: 'aftersnow', aftersnow: 'snow', starry: 'thunderstorm', moonlit: 'fog' };
  const pickWeather = () => {
    const Wd = ctx.world, cur = Wd.weatherName; let n = NEXT[cur] || 'rain';
    const winter = Wd.seasonW[3] > 0.5, night = Wd.night > 0.5;
    if (winter) n = { rain: 'snow', thunderstorm: 'blizzard', storm: 'blizzard', afterrain: 'aftersnow' }[n] || n;
    else if (n === 'snow' || n === 'blizzard') n = n === 'snow' ? 'rain' : 'thunderstorm';
    if (night && (n === 'clear' || n === 'afterrain')) n = cur === 'thunderstorm' || cur === 'storm' ? 'moonlit' : 'starry';
    if (!night && n === 'clear' && cur === 'fog') n = 'partlycloudy';
    return n;
  };
  S.tempestas = (c) => {
    const Wd = ctx.world;
    let target = c.opts.weather ?? c.opts.params ?? M.nextWeather ?? pickWeather();
    if (typeof target === 'string') { const k = Wd.resolveWeather ? Wd.resolveWeather(target) : target; if (!Wd.presets[k]) target = pickWeather(); else target = k; }
    const preset = typeof target === 'string' ? Wd.presets[target] : target;
    const stormy = (preset.rain || 0) > 0.2 || (preset.storm || 0) > 0.2 || (preset.overcast || 0) > 0.6, snowy = (preset.snowfall || 0) > 0.1;
    const col = snowy ? [0.8, 0.9, 1.0] : stormy ? [0.66, 0.76, 1.0] : [1.0, 0.78, 0.45], col2 = [1, 0.98, 0.95];
    const handle = { spell: 'tempestas', weather: target, active: true, position: c.tip() };
    const room = W.room(c.eye);
    windup(c, 'skyward', 0.6, col, (p) => {
      const fd = flat(c.aimDir());
      const ceil = W.ceiling(p, 400);
      const enchanted = room && (room.id === 'great_hall' || room.tags?.includes('enchanted_ceiling') || room.ceiling?.enchanted);
      let top, blocked = false, sky = false;
      if (isFinite(ceil) && !enchanted) {
        top = [p[0], p[1] + ceil - 0.1, p[2]]; blocked = true;
        // lean the strike forward so that it stays in view
        const sd = v3.norm([fd[0] * 0.7, 1, fd[2] * 0.7]), sh = W.ray(p, sd, ceil * 1.6, { terrain: false });
        if (sh && sh.normal[1] < -0.5 && sh.distance > 1.5) top = v3.mad(sh.point, sd, -0.1);
      }
      else if (enchanted) { const up = room.y + room.height - 3 - p[1]; top = W.clampTo(c.eye, [p[0] + fd[0] * up * 0.9, p[1] + up, p[2] + fd[2] * up * 0.9], 1); }
      // Outdoors the channel is laid out in angles about the caster: it leaves the wand, swings a little wide and
      // climbs steadily into the heavens, so that it reads as one rising column. Towers and hills push it higher or aside.
      const eye = c.eye, rt = [-fd[2], 0, fd[0]], side0 = v3.dot(v3.sub(p, eye), rt) < -0.02 ? -1 : 1;
      let chan = null, skyR = blocked ? 1.5 : 9;
      if (!top) {
        sky = true;
        const yaw0 = Math.atan2(fd[2], fd[0]), D = 680;
        const rel = v3.sub(p, eye), d0 = Math.max(0.5, v3.len(rel));
        let az0 = Math.atan2(rel[2], rel[0]) - yaw0; az0 = Math.atan2(Math.sin(az0), Math.cos(az0));
        const el0 = Math.asin(clamp(rel[1] / d0, -1, 1));
        const g0 = Math.min(W.surface(eye), eye[1] - 1.2);
        const build = (az1, el1, bow, sgn) => (u) => {
          if (u <= 0) return p.slice();
          // most of the distance is covered early, so the visible column stands well out in the world
          const d = d0 * (D / d0) ** (1 - (1 - u) ** 1.7);
          const e = u * u * (3 - 2 * u) * 0.35 + u * 0.65;
          const el = lerp(el0, el1, e), az = yaw0 + lerp(az0, az1, smoothstep(0, 1, u)) + sgn * bow * Math.sin(Math.PI * u) ** 1.5;
          const q = [eye[0] + Math.cos(az) * Math.cos(el) * d, eye[1] + Math.sin(el) * d, eye[2] + Math.sin(az) * Math.cos(el) * d];
          q[1] = Math.max(q[1], g0 + 0.6);
          return q;
        };
        const clearTo = (q) => { const dd = v3.sub(q, eye), l = v3.len(dd); if (W.ray(eye, v3.scale(dd, 1 / l), l, { terrain: false })) return false; for (const k of [0.15, 0.3, 0.45, 0.6, 0.8, 1]) if (ctx.terrain.heightFast(eye[0] + dd[0] * k, eye[2] + dd[2] * k) > eye[1] + dd[1] * k) return false; return true; };
        const sgn0 = c.isPlayer ? side0 : R() < 0.5 ? 1 : -1;
        outer: for (const [yaw, el] of [[0, 0.48], [0, 0.6], [0.3, 0.54], [-0.3, 0.54], [0, 0.74], [0.45, 0.68], [-0.45, 0.68], [0, 0.9], [0, 1.1]]) for (const sgn of el > 0.7 ? [sgn0] : [sgn0, -sgn0]) {
          chan = build(yaw * sgn0 - sgn * 0.08, Math.min(1.35, Math.max(el, el0 + 0.3)), 0.1, sgn); top = chan(1);
          let ok = true, prev = p;
          for (const u of [0.1, 0.2, 0.35, 0.5, 0.7, 1]) { const q = chan(u), dd = v3.sub(q, prev), l = v3.len(dd); if (W.ray(prev, v3.scale(dd, 1 / l), l, { terrain: false }) || ctx.terrain.heightFast(q[0], q[2]) > q[1] - 0.3) { ok = false; break; } prev = q; }
          if (ok) for (const o2 of [[0, -90, 0], [-fd[2] * 110, 0, fd[0] * 110], [fd[2] * 110, 0, -fd[0] * 110]]) if (!clearTo(v3.add(top, o2))) { ok = false; break; }
          if (ok) break outer;
        }
        skyR = 125;
      }
      handle.position = top;
      const H = v3.dist(p, top), tt = blocked ? 0.15 : 0.6;
      chan ||= (u) => v3.lerp(p, top, u);
      const mid = chan(sky ? 0.3 : Math.min(1, 30 / H));

      // One continuous fractal wander about the channel, scaled with distance so every stretch is equally fine.
      const NB = 96, spine = [];
      if (sky) for (let i = 0; i <= NB; i++) spine.push(chan(i / NB));
      const wander = (n, amp, oct = 5) => {
        const out = new Float32Array((n + 1) * 2);
        let cells = 6, a = amp;
        for (let o = 0; o < oct; o++, cells *= 2, a *= 0.62) {
          const lat = [...Array(cells + 2)].map(() => [R() * 2 - 1, R() * 2 - 1]);
          for (let i = 0; i <= n; i++) { const f = (i / n) * cells, k = Math.floor(f), w = f - k; out[i * 2] += lerp(lat[k][0], lat[k + 1][0], w) * a; out[i * 2 + 1] += lerp(lat[k][1], lat[k + 1][1], w) * a; }
        }
        return out;
      };
      const frames = [];
      for (let i = 0; i <= NB && sky; i++) { const T = v3.norm(v3.sub(spine[Math.min(NB, i + 1)], spine[Math.max(0, i - 1)])), V = v3.norm(v3.sub(spine[i], eye)); let S1 = v3.cross(T, V); S1 = v3.len(S1) < 1e-3 ? rt : v3.norm(S1); frames.push([T, S1, v3.norm(v3.cross(S1, T)), v3.dist(spine[i], eye)]); }
      const fork = (out, main, k, len, w, depth = 0) => {
        const a = main[k], [T, S1, S2] = frames[k], an = R() * TAU;
        const d = v3.norm(v3.add(v3.scale(T, 0.9), v3.add(v3.scale(S1, (k % 2 ? 1 : -1) * (0.6 + 0.4 * Math.abs(Math.cos(an)))), v3.scale(S2, Math.sin(an) * 0.5))));
        const pts = boltPath(a, v3.mad(a, d, len), 0.16, depth ? 3 : 5), t0 = k / NB, t1 = t0 + 0.12;
        out.push({ pts, w, t0, t1 });
        if (!depth) for (let j = 0; j < 2; j++) { const m = Math.floor(pts.length * rand(0.25, 0.7)), d2 = v3.norm(v3.add(d, v3.scale(randDir(), 0.8))); out.push({ pts: boltPath(pts[m], v3.mad(pts[m], d2, len * 0.4), 0.18, 3), w: w * 0.55, t0: t0 + 0.05, t1: t1 + 0.03 }); }
      };
      const mkB = (rough, levels, branches) => {
        if (!sky) return makeBolt(p, top, { rough, levels, branches });
        const nz = wander(NB, 0.045), main = [];
        for (let i = 0; i <= NB; i++) { const u = i / NB, [, S1, S2, d] = frames[i], e = d * smoothstep(0, 0.15, u) * (1 - smoothstep(0.9, 1, u)); main.push(v3.mad(v3.mad(spine[i], S1, nz[i * 2] * e), S2, nz[i * 2 + 1] * e * 1.8)); }
        const out = [{ pts: main, w: 1, t0: 0, t1: 1 }];
        for (let i = 0; i < branches; i++) { const k = Math.floor(NB * (0.3 + (0.6 * (i + R())) / branches)); fork(out, main, k, frames[k][3] * rand(0.1, 0.2), 0.5); }
        return out;
      };
      let bolt = mkB(blocked ? 0.12 : 0.1, 6, blocked ? 5 : 9);
      // the return stroke reuses the same channel with fresh forks
      const again = () => { if (!sky) return mkB(0.1, 6, 6); const main = bolt[0].pts, out = [{ ...bolt[0], w: 0.7 }];
        for (let i = 0; i < 6; i++) { const k = Math.floor(NB * rand(0.3, 0.9)); fork(out, main, k, frames[k][3] * rand(0.08, 0.18), 0.4, i % 2); }
        return out; };
      let bolt2 = again();
      const g = W.surface(c.eye), seed = R() * 10;
      const skyC = top;
      M.audio('thunder', p, blocked ? 0.4 : 1.0); M.audio('magic_cast', p, 1);
      if (sky) { fx.swarm({ mode: SW.BURST, pos: p, axis: v3.norm(v3.sub(chan(0.15), p)), count: 40, kind: SP.STREAK, color: col2, color2: col, intensity: 3, size: 0.005, p: [0.02, 0.5, 1, 0.3], speed: 9, drag: 3, gravity: 1, life: 0.6, stretch: 0.03 }); fx.spawnLight({ position: chan(0.12), color: col, intensity: 20, radius: 14, life: 0.8, attack: 0.03 }); }
      else K.impact(p, null, col, { c2: col2, power: 0.5, light: 20, sparks: 30 });
      const apply = () => {
        ctx.events.emit('weather:set', { weather: typeof target === 'string' ? target : undefined, params: typeof target === 'string' ? undefined : target, transition: c.opts.transition ?? 8, source: 'magic' });
        if (sky && (stormy || preset.lightning)) later(2.2, () => { const o = { position: [p[0] + fd[0] * 1800 + rand(-600, 600), 900, p[2] + fd[2] * 1800 + rand(-600, 600)], intensity: 0.8 }; const at = ctx.services.get('atmosphere'); try { if (at?.strike) at.strike(o); else ctx.events.emit('lightning:strike', o); } catch { ctx.events.emit('lightning:strike', o); } });
        ctx.events.emit('wind:gust', { position: c.eye, radius: 60, strength: 12, life: 4, source: 'magic' });
        c.effect(top, { weather: target });
      };
      const flick = (t) => (t < tt ? 1 : Math.max(0, 1 - (t - tt) / 1.6) * (0.55 + 0.45 * Math.sin(t * 60) * Math.sin(t * 23)));
      const bw = (dd) => (sky ? 0.006 + dd * 0.0105 : 0.008 + dd * 0.011);
      const sheath = sky ? 0.16 : Math.min(1, 30 / H);
      // the root of the channel stays with the wand while it recoils
      const root = (q, u, off) => (off && u < 0.3 ? v3.mad(q, off, 1 - smoothstep(0, 0.3, u)) : q);
      E.add({ dur: 6, tag: 'tempestas', at: [[tt, apply], [tt + 0.25, () => { bolt2 = again(); }], [3, () => (handle.active = false)]],
        draw(fx, e) {
          const t = e.t, rev = (sky ? saturate(t / tt) ** 1.1 : easeOut(t / tt)) * 1.15, f = c.opts.freezeBolt ? 1 : Math.max(flick(t), 0.12 * (1 - smoothstep(1, 3.5, t)));
          let off = null; if (sky && c.follow) { const q = c.tip(); off = q && v3.dist(q, p) < 1.5 ? v3.sub(q, p) : null; }
          if (f > 0.01) {
            // draw with distance-scaled width so the far end stays legible
            for (const [bi, B] of [bolt, bolt2].entries()) { if (bi && t < tt + 0.2) continue; if (bi && t > tt + 0.9 && !c.opts.freezeBolt) continue; for (const b of B) {
              if (rev <= b.t0) continue; const fr = saturate((rev - b.t0) / (b.t1 - b.t0)), n = Math.max(1, Math.floor(fr * (b.pts.length - 1)));
              if (!fx.strand(ST.BOLT, b.t0)) break;
              for (let i = 0; i <= n; i++) { const u = i / (b.pts.length - 1), isMain = b.t1 - b.t0 >= 1, q = isMain ? root(b.pts[i], u, off) : b.pts[i], dd = v3.dist(q, p), k = isMain ? 1 : 1 - u * 0.8; fx.ptv(q, bw(dd) * b.w * k + 0.003, bi ? col : col2, (bi ? 2.2 : 5) * f * (0.4 + 0.6 * b.w) * (k < 1 ? 0.4 + 0.6 * k : 1)); }
            } }
            const main = bolt[0].pts, nG = Math.max(1, Math.floor(saturate(rev) * (main.length - 1)));
            if (fx.strand(ST.SOFT, 1)) for (let i = 0; i <= nG; i += 2) { const q = root(main[i], i / (main.length - 1), off), dd = v3.dist(q, p); fx.ptv(q, bw(dd) * 3 + 0.01, col, 0.4 * f * smoothstep(0, sky ? 30 : 4, dd)); }
            // broad glow in the air around the channel
            if (sky) { const cuts = [0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1]; for (let i = 0; i < cuts.length - 1; i++) { if (rev < cuts[i]) break; const a = main[Math.floor(cuts[i] * NB)], b = main[Math.floor(Math.min(cuts[i + 1], rev) * NB)], dd = v3.dist(a, p); fx.beam(a, b, dd * 0.14 + 0.3, col, 0.18 * f, dd * 0.025 + 0.05, 1); } }
            else if (fx.strand(ST.SOFT, 1)) for (let i = 0; i <= nG; i += 2) { const q = main[i], dd = v3.dist(q, p); fx.ptv(q, bw(dd) * 10 + 0.03, col, 0.14 * f * smoothstep(0, 8, i)); }
            if (t < tt && sky) { const hp = main[nG], dd = v3.dist(hp, p); fx.halo(hp, dd * 0.3 + 1, col, 1.5, dd * 0.03 + 0.1); }
            fx.light(v3.lerp(p, mid, 0.4), col, 60 * f, 40, 1.5);
            if (!blocked) fx.light(chan(sky ? 0.7 : 0.25), col, enchanted ? 300 * f : 6000 * f, enchanted ? 60 : 400, 10);
          }
          // spiral sheath climbing the first stretch
          const sk = 1 - smoothstep(0.4, 1.4, t);
          if (sk > 0 && sky) for (let j = 0; j < 3; j++) { // fine filaments braided loosely about the channel
            const u0 = saturate((t - 0.2) / 1.2) * 0.5, u1 = Math.min(0.6, t / 0.5);
            if (u1 - u0 > 0.01) fx.curve(48, ST.FIL, seed + j, col, (w, o) => { const u = lerp(u0, u1, w), k = Math.min(NB, Math.round(u * NB)), [, S1, S2, d] = frames[k], an = u * 60 - t * 10 + j * 2.094, r = d * 0.012 * (0.5 + Math.sin(Math.PI * w)); o.p = v3.mad(v3.mad(root(chan(u), u, off), S1, Math.cos(an) * r), S2, Math.sin(an) * r); o.w = d * 0.0016 + 0.001; o.a = 1.4 * sk * Math.sin(Math.PI * w); });
          }
          else if (sk > 0) helix(fx, (u) => root(chan(u * sheath), u * sheath, off), { n: 3, turns: 2.5, r: 0.02, r1: blocked ? 0.4 : sky ? 0.5 : 1.4, w: 0.01, c: col, a: 1.3 * sk, seg: 60, phase: -t * 8, u0: saturate((t - 0.3) / 1.1), u1: Math.max(0.02, saturate(t / 0.25)), seed });
          if (t < 2 && !sky) { fx.volume(VO.RING, [c.eye[0], g, c.eye[2]], blocked ? 6 : 18, col, 0.4 * (1 - t / 2) ** 1.5, UP, [easeOut(t / 2), 0.5, 4, seed]); }
          fx.volume(VO.SIGIL, [c.eye[0], g, c.eye[2]], 2.4, col, 1.0 * env(t, 4, 0.2, 2), UP, [1, 0, 1, seed]);
          // the answering wheel in the heavens
          if (t > tt * 0.8) {
            const u = t - tt * 0.8, k = env(u, 5.4, 0.3, 3), R1 = skyR * (0.3 + 0.7 * easeOut(u / 1.5)), lw = skyR * 0.012;
            const nrm = sky ? v3.norm(v3.add(v3.scale(v3.norm(v3.sub(eye, top)), 0.55), [0, -0.6, 0])) : [0, -1, 0];
            const [T, B] = basis(nrm), at = (r, a) => v3.mad(v3.mad(skyC, T, Math.cos(a) * r), B, Math.sin(a) * r);
            if (blocked) { fx.volume(VO.SIGIL, top, 2.2, col, 1.5 * k, [0, -1, 0], [saturate(u), 0, 1, seed]); fx.volume(VO.SCORCH, top, 1.2, col, 2 * k, [0, -1, 0], [u / 4, 0.3, 0.6, seed]); }
            else {
              fx.ring(skyC, nrm, R1, lw * 1.5, col, 2.5 * k, { seg: 96 }); fx.ring(skyC, nrm, R1 * 0.86, lw, col, 2 * k, { seg: 96 }); fx.ring(skyC, nrm, R1 * 0.45, lw, col2, 2 * k, { seg: 64 });
              for (let i = 0; i < 3; i++) fx.ring(skyC, nrm, R1 * (1.15 + i * 0.12), lw, col, 1.5 * k, { seg: 40, from: u * (0.3 - i * 0.25) + i * 2, to: u * (0.3 - i * 0.25) + i * 2 + 2.2, taper: true });
              for (let j = 0; j < 2; j++) if (fx.strand(ST.FIL, j)) for (let i = 0; i <= 8; i++) fx.ptv(at(R1 * 0.86, ((i * 3) / 8) * TAU + j * (TAU / 16) - u * 0.15 * (j ? -1 : 1)), lw * 0.8, col, 1.6 * k);
              for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU + u * 0.08; if (fx.strand(ST.FIL, i)) { fx.ptv(at(R1 * 0.88, a), lw * 0.7, col, 1.6 * k); fx.ptv(at(R1 * (i % 4 ? 0.93 : 0.99), a), lw * 0.7, col, 1.6 * k); } }
              for (let i = 0; i < 2; i++) { const w = saturate((u - i * 0.4) / 3); if (w > 0 && w < 1) fx.ring(skyC, nrm, skyR * (0.5 + easeOut(w) * 2.5), lw * 5 * (1 - w) + lw, col, 0.5 * (1 - w) ** 1.5, { seg: 96, style: ST.SOFT }); }
              fx.halo(skyC, skyR * 2.2, col, (0.4 + 2.0 * Math.exp(-u * 3)) * k, skyR * 0.35);
            }
          }
        } });
      // motes of the coming weather sift down around the caster
      const mp = [c.eye[0], c.eye[1] + 3, c.eye[2]];
      if (sky) fx.swarm({ mode: SW.DRIFT, pos: v3.mad(mp, fd, 11), axis: [9, 4, 9], count: 220, kind: snowy ? SP.FLAKE : stormy ? SP.DROP : SP.MIX, color: snowy || stormy ? [0.8, 0.85, 0.95] : col, color2: col2, intensity: snowy ? 0.9 : stormy ? 0.5 : 1.8, size: stormy && !snowy ? 0.006 : 0.018, p: [0.3, stormy ? -9 : 1.5], life: stormy && !snowy ? 0.8 : 3, duration: 6, delay: 1, fadeIn: 1.5, fadeOut: 2.5, stretch: 0.05, floor: g });
    }, { power: 1.1, r: 0.5, n: 90 });
    return handle;
  };

  // ================================================================ LUMINA
  M.luminas = [];
  S.lumina = (c) => {
    const handle = { spell: 'lumina', active: true, position: c.tip() };
    const col = c.opts.color ? toLinear(c.opts.color) : [1.0, 0.64, 0.26], col2 = c.opts.color2 ? toLinear(c.opts.color2) : c.opts.color ? mixc(col, [1, 1, 1], 0.4) : [1.0, 0.8, 0.5];
    const cool = [0.72, 0.84, 1.0];
    windup(c, 'circle', 0.35, col, (p) => {
      let ctr = c.target ? c.target.slice() : null;
      const d = c.aimDir();
      if (!ctr) { const a = c.aimPoint(9); ctr = a.hit ? v3.mad(a.point, a.normal, Math.min(1.5, a.distance * 0.5)) : v3.mad(c.eye, d, 5); if (!a.hit) ctr = W.clampTo(c.eye, ctr, 1); }
      const g = W.surface(ctr, 0.5); let rad = c.opts.radius ?? 2.2;
      const ceil = W.ceiling(ctr, 5); if (ceil < rad) rad = Math.max(0.8, Math.min(rad, (ctr[1] - g + ceil) * 0.45));
      for (let i = 0; i < 4; i++) { const h = W.ray(ctr, [Math.cos(i * 1.57), 0, Math.sin(i * 1.57)], rad); if (h) rad = Math.max(0.8, Math.min(rad, h.distance + 0.6)); }
      if (ctr[1] - g < rad * 0.6) ctr = [ctr[0], g + Math.min(rad * 0.7, 1.6), ctr[2]];
      handle.position = ctr;
      const dur = c.opts.duration ?? 24;
      while (M.luminas.length >= 4) M.luminas.shift().stop();
      K.comet(arcPath(p, ctr, 0.5, 0.5), { c: col, c2: col2, w: 0.016, speed: 12, strands: 4, twist: 0.08, onArrive: () => {
        c.effect(ctr, { radius: rad }); M.audio('magic_chime', ctr, 0.6);
        const zs = clamp(rad / 2.2, 0.8, 1.8), n = (c.opts.count ?? 1400 * zs) * (c.cheap ? 0.2 : 1), ms = Math.sqrt(zs) * (W.room(ctr) ? 1.25 : 1);
        const common = { pos: ctr, duration: dur, fadeIn: 0.8, fadeOut: 4, floor: g };
        const sws = [
          fx.swarm({ ...common, mode: SW.SWARM, count: n * 0.6, kind: SP.MIX, color: col, color2: col2, mix: true, intensity: 3.6, size: 0.03 * ms, p: [rad, 6, 0.07, rad * 0.09], life: 5 }),
          fx.swarm({ ...common, mode: SW.SWARM, count: n * 0.25, kind: SP.STREAK, color: col2, color2: col, intensity: 2.4, size: 0.006 * ms, p: [rad * 0.8, 5, 0.11, rad * 0.05], life: 4, stretch: 0.12 }),
          fx.swarm({ ...common, mode: SW.SWARM, count: n * 0.15, kind: SP.MIX, color: cool, color2: [1, 1, 1], mix: true, intensity: 2.2, size: 0.018 * ms, p: [rad * 1.25, 4, 0.05, rad * 0.2], life: 6 }),
          fx.swarm({ ...common, mode: SW.DRIFT, count: n * 0.12, kind: SP.MOTE, color: col, color2: col2, mix: true, intensity: 1.8, size: 0.016, axis: [rad * 1.5, rad * 0.9, rad * 1.5], p: [0.4, 1.0], life: 5, fadeIn: 3 }),
        ];
        fx.swarm({ mode: SW.BURST, pos: ctr, count: 200, kind: SP.MIX, color: col2, color2: col, intensity: 3, size: 0.022, p: [0.1, 0, 1, 0.8], speed: rad * 2.5, drag: 2.5, life: 1.6 });
        const rr = rng(Math.floor(R() * 1e5));
        const streams = [...Array(7)].map((_, i) => { const nrm = v3.norm([rr.range(-0.8, 0.8), 1, rr.range(-0.8, 0.8)]); const [T, B] = basis(nrm); return { nrm, T, B, r: rad * rr.range(0.4, 1.05), sp: rr.range(0.35, 0.7) * (i % 3 ? 1 : -1), ph: rr() * TAU, y: rr.range(-0.4, 0.4) * rad, ecc: rr.range(0.7, 1), c: i === 5 ? cool : i % 2 ? col : col2 }; });
        const flies = [...Array(5)].map((_, i) => ({ tr: new Trail(1.4, 0.04, 60), a: rr() * 9, b: rr() * 9, s: rr.range(0.5, 0.9), p: ctr.slice() }));
        const L = { stop: () => { if (e.t < e.dur - 2) { sws.forEach((s) => s.stop(2)); e.dur = e.t + 2; } } };
        handle.stop = handle.release = L.stop; M.luminas.push(L);
        const e = E.add({ dur, tag: 'lumina',
          update(dt, e) { const t = e.t; for (const f of flies) { const k = easeOut(t / 2) * rad * 1.1; f.p = [ctr[0] + (Math.sin(t * f.s + f.a) + 0.4 * Math.sin(t * 1.7 * f.s + f.b)) * k * 0.75, ctr[1] + Math.sin(t * 0.8 * f.s + f.b) * k * 0.45, ctr[2] + (Math.cos(t * 0.9 * f.s + f.a * 2) + 0.4 * Math.cos(t * 1.3 + f.b)) * k * 0.75]; f.tr.push(f.p, dt); } },
          draw(fx, e) {
            const t = e.t, k = env(t, e.dur, 0.6, Math.min(4, e.dur < dur ? 2 : 4)), grow = 1 - Math.exp(-t * 1.6);
            for (const s of streams) for (let j = 0; j < 2; j++) {
              const head = s.ph + j * Math.PI + t * s.sp * 1.6;
              fx.curve(36, j ? ST.FIL : ST.WISP, s.ph + j, s.c, (u, o) => {
                const an = head - (1 - u) * 1.5 * Math.sign(s.sp), r = s.r * grow * (1 + 0.15 * Math.sin(an * 3 + s.ph + t * 0.7)), wob2 = Math.sin(an * 2 + s.ph) * 0.22 * r + s.y * grow;
                const x = Math.cos(an) * r, y = Math.sin(an) * r * s.ecc;
                o.p = [ctr[0] + s.T[0] * x + s.B[0] * y + s.nrm[0] * wob2, ctr[1] + s.T[1] * x + s.B[1] * y + s.nrm[1] * wob2, ctr[2] + s.T[2] * x + s.B[2] * y + s.nrm[2] * wob2];
                const tp = Math.sin(Math.PI * u); o.w = j ? 0.01 * (0.3 + tp) : 0.12 * rad * 0.5 * (0.4 + tp); o.a = (j ? 0.9 : 0.4) * k * tp * u;
              });
            }
            flies.forEach((f, i) => { const cc = i === 4 ? cool : col2; f.tr.draw(fx, ST.FIL, 0.012, cc, 1.8 * k, { c1: col, seed: i, fadePow: 3 }); fx.mote(f.p, 0.05, cc, 5 * k); fx.glow(f.p, 0.3, col, 0.3 * k); if (i < 3) fx.light(f.p, i === 4 ? cool : col, 3.5 * k, 7, 0.3); });
            fx.halo(ctr, rad * 2.2, col, 0.15 * k + 1.5 * Math.exp(-t * 4), rad * 0.5);
            fx.light(ctr, col, 5.5 * k, rad * 5 + 4, rad * 0.7);
            if (t < 1.2) { const u = t / 1.2; for (let i = 0; i < 3; i++) fx.ring(ctr, streams[i].nrm, rad * 1.3 * easeOut(u), 0.015, col2, 2.5 * (1 - u) ** 2, { seg: 56 }); }
            if (ctr[1] - g < 6) fx.volume(VO.CAUSTIC, [ctr[0], g, ctr[2]], rad * 1.8, col, 0.3 * k, UP, [0, 0, 1.2, 1.7]);
          },
          end() { handle.active = false; sws.forEach((s) => s.stop(0.5)); const i = M.luminas.indexOf(L); if (i >= 0) M.luminas.splice(i, 1); } });
      } });
    });
    return handle;
  };

  // ================================================================ RUNES
  S.runes = (c) => {
    const handle = { spell: 'runes', active: true, position: c.tip() };
    const col = c.opts.color ? toLinear(c.opts.color) : undefined;
    if (c.opts.points || c.opts.strokes) {
      const list = c.opts.strokes || [c.opts.points];
      list.forEach((pts, i) => later(i * 0.4, () => { const g = M.runes.stroke(pts.map(toVec).filter(Boolean), { color: col, life: c.opts.duration, normal: toVec(c.opts.normal) }); if (g && i === 0) { handle.position = g.center; c.effect(g.center); } }));
      later(list.length * 0.4 + 1.2, () => (handle.active = false));
      return handle;
    }
    windup(c, 'circle', 0.25, col || PAL.gold, (p) => {
      const d = c.aimDir(); let size = c.opts.size ?? 0.85, ctr, n = toVec(c.opts.normal);
      if (c.target) { ctr = c.target.slice(); n ||= v3.norm(v3.sub(c.eye, ctr)); }
      else {
        const dist = c.opts.distance ?? 3.0, h = W.ray(c.eye, d, dist + 1.2);
        if (h) { if (c.opts.onSurface || h.distance < 1.6) { n = h.normal; ctr = v3.mad(h.point, n, 0.25); size = Math.min(size, Math.max(0.35, h.distance * 0.4)); } else { ctr = v3.mad(c.eye, d, Math.max(1.2, h.distance - size - 0.2)); } }
        else ctr = v3.mad(c.eye, d, dist);
        n ||= v3.norm([-d[0], -d[1] * 0.6, -d[2]]);
        const g = W.surface(ctr, 0.2); if (Math.abs(n[1]) < 0.7 && ctr[1] - g < size * 1.15) ctr = [ctr[0], g + size * 1.15 + 0.1, ctr[2]];
      }
      const g = M.runes.inscribe(ctr, n, { name: c.opts.sigil, size, color: col, life: c.opts.duration, duration: c.opts.drawTime ?? (c.opts.instant ? 0.05 : 2.6) });
      handle.position = ctr; handle.sigil = g.sigil; handle.stop = handle.release = () => (g.dying = true);
      g.onDone = () => { handle.active = false; c.effect(ctr, { sigil: g.sigil }); if (c.isPlayer && M.wand.aimLock === g) { M.wand.aimLock = null; M.wand.aim = null; M.wand.hold = 0; } };
      // thread from wand to the writing head
      E.add({ dur: 10, update(dt, e) { if (!g.queue || g.fx.dead) { e.kill(); return; } if (c.isPlayer && g.head) { M.wand.aimLock = g; M.wand.aim = g.head; M.wand.hold = 0.6; } },
        draw(fx, e) { if (!g.head) return; const a = c.tip(), b = g.head; const path = arcPath(a, b, 0.1, 0.15 * Math.sin(e.t * 3)); fx.curve(20, ST.FIL, 1, g.color2, (u, o) => { o.p = path(u); o.w = 0.006; o.a = 1.4 * (0.3 + 0.7 * u); }); fx.mote(a, 0.03, g.color2, 4); },
        end() { if (M.wand.aimLock === g) { M.wand.aimLock = null; M.wand.aim = null; M.wand.hold = 0; } } });
    }, { power: 0.7 });
    return handle;
  };

  return S;
}
