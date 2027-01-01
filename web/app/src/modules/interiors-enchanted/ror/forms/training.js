// Hall of practice: a vast torch-lit hall under hammerbeam trusses, with a duelling stage, dummies, targets and cushions.
import { entrance, shellCols, walls, fire, place, hangChandelier, torch, motes, movable, flameItem, P, floor, PI, m4, v3, damp } from '../common.js';
import { glazing, surround, pier, rib, steps } from '../arch.js';
import { bezier } from '../../kit/geo.js';
import { rng } from '../../../../engine/math.js';

const HOUSE = [[0.55, 0.10, 0.08], [0.12, 0.30, 0.18], [0.14, 0.20, 0.42], [0.62, 0.44, 0.12]];

export default {
  id: 'ror_training_room', short: 'training', name: 'Hall of Practice', zh: '训练大厅', desc: 'A vast torch-lit hall for spell practice, with dummies, targets and silk cushions.',
  spill: [1, 0.62, 0.32], ev: -0.4, view: { pos: [-5.5, 2.8, 12], at: [5, 3.5, 45], fov: 74 },
  views: [{ pos: [-6, 1.8, 22], at: [-17, 1.6, 32] }, { pos: [8, 2.0, 44], at: [16, 2.2, 70] }, { pos: [6, 6.5, 76], at: [-4, 2, 30] }],
  build(room) {
    const { R, W, D, H } = room, hw = W / 2, S = room.env.S;
    const g = room.geo('shell');
    const EAVE = 12, BAY = 10, NB = 8, NX = 19; // nave half width inside arcades
    const keyDir = v3.norm([0.8, 0.52, 0.3]);
    room.light = {
      key: { dir: keyDir, col: [8, 6.6, 4.8], size: 2048, outside: 0 },
      vol: { min: [-hw + 0.3, 0, 0.3], max: [hw - 0.3, 13, D - 0.3], density: 0.0026, dist: 80 }, roof: H,
      ambTop: [0.016, 0.017, 0.022], ambBot: [0.018, 0.014, 0.010], fill: { dir: [-0.5, 0.7, -0.4], col: [0.025, 0.026, 0.03] },
      fog: { col: [0.018, 0.015, 0.013], density: 0.007, max: 0.5, scatter: 0.3 }, heightFade: [10, 8, 0.6],
      aoRadius: 3, aoStrength: 0.8, cell: 5, envWin: [0.4, 0.38, 0.36], envLamp: [1.3, 0.7, 0.3], contrast: 1.15,
    };
    shellCols(room);
    const roofY = (x) => EAVE + (H - EAVE) * (1 - Math.abs(x) / hw);

    // ---- floor
    g.m('flags'); floor(g, -hw, 0, hw, D, 0, 6);
    // sanded practice grounds
    g.m('sand', 0.6); floor(g, -17.5, 20, -7.5, 46, 0.01, 5); floor(g, 7, 44, 18, 77, 0.01, 5);
    g.m('woodDark'); for (const [x0, z0, x1, z1] of [[-17.5, 20, -7.5, 46], [7, 44, 18, 77]]) { for (const x of [x0, x1]) g.cbox(x, 0.04, (z0 + z1) / 2, 0.2, 0.08, z1 - z0, 0.02); for (const z of [z0, z1]) g.cbox((x0 + x1) / 2, 0.04, z, x1 - x0, 0.08, 0.2, 0.02); }
    for (let z = 5; z < 16; z += 6) g.at([0, 0, z], 0, () => P.rug(g, 3.4, 5.6, [0.8, 0.75, 0.75]));

    // ---- walls with tall windows
    const win = (x, y = 4.4) => ({ x, y, w: 3.6, h: 7.0, pointed: 1, depth: 0.8, splay: 0.1, revealMat: 'trim', fill: (g, q) => { glazing(g, q, [0.42, 0.38, 0.32], { bars: 3, rowH: 1.8 }); g.m('trim'); surround(g, q, 0.3, { closed: true, simple: true }); } });
    const xs = Array.from({ length: NB }, (_, i) => -D / 2 + BAY / 2 + i * BAY);
    const W4 = walls(room, g, 'stone', (k) => (k === 'back' ? [-12, -6, 0, 6, 12].map((x) => ({ ...win(x, 6), w: x ? 2.6 : 4.5, h: x ? 5.5 : 9 })) : xs.map((x) => win(x))), { h: EAVE, backH: H, o: { step: 5 } });
    entrance(room, g, { mat: 'stone', h: H, o: { step: 5 } });
    for (const k of ['left', 'right']) for (const q of W4[k].holes) {
      const c = W4[k].at([q.x, q.y + 3.4, 0.3]);
      if (k === 'right') { room.lamp([c[0] - 12, 2.5, c[2] - 4.5], 22, 16, [1, 0.82, 0.6]); motes(room, [c[0] - 16, 0.5, c[2] - 8], [c[0] - 1, 10, c[2] + 1], 90, [1, 0.9, 0.7], 2.5, true, 0.016); }
      else room.lamp(W4[k].at([q.x, q.y + 3, 2]), 8, 14, [0.7, 0.78, 0.95]);
    }
    room.lamp([0, 10, D - 3], 30, 24, [0.9, 0.85, 0.8]);

    // ---- roof and hammerbeam trusses
    g.m('planksOld', 0.55);
    for (const s of [-1, 1]) g.surf(6, 16, (u, v) => [s * hw * u, roofY(hw * u), v * D], { dir: [0, -1, 0] });
    g.m('woodDark');
    for (const s of [-1, 1]) for (const f of [0.25, 0.5, 0.75]) g.beam([s * hw * f, roofY(hw * f) - 0.25, 0], [s * hw * f, roofY(hw * f) - 0.25, D], 0.3, 0.35);
    g.beam([0, H - 0.3, 0], [0, H - 0.3, D], 0.4, 0.4);
    g.lod = 1;
    for (let z = 1.25; z < D; z += 2.5) for (const s of [-1, 1]) g.beam([s * hw, EAVE - 0.12, z], [0, H - 0.12, z], 0.16, 0.22);
    g.lod = 0;
    room.proto('truss', (q) => {
      q.m('woodDark');
      const hb = 8.6, hx = NX - 4.5;
      for (const s of [-1, 1]) {
        q.bar([s * hw, EAVE - 0.4, 0], [0, H - 0.4, 0], 0.45, 0.6, 0.04);
        q.bar([s * NX, hb, 0], [s * hx, hb, 0], 0.45, 0.55, 0.04);
        q.bar([s * hx, hb, 0], [s * hx, roofY(hx) - 0.4, 0], 0.4, 0.45, 0.04);
        q.bar([s * NX, hb - 2.5, 0], [s * NX, roofY(NX) - 0.3, 0], 0.5, 0.5, 0.04);
        q.bar([s * hw, hb, 0], [s * NX, hb, 0], 0.4, 0.5, 0.04);
        // curved braces
        const br = (pts) => { for (let i = 0; i < pts.length - 1; i++) q.bar(pts[i], pts[i + 1], 0.32, 0.36, 0.03); };
        br(bezier([[s * (NX - 0.6), hb - 3.2, 0], [s * (NX - 0.8), hb - 0.3, 0], [s * (hx + 0.3), hb - 0.2, 0]], 6));
        br(bezier([[s * (hx - 0.2), hb + 0.6, 0], [s * (hx - 1), 15.2, 0], [s * 6, 15.3, 0]], 7));
        q.bar([s * (NX - 0.2), hb, 0], [s * hx, roofY(hx) - 0.6, 0], 0.25, 0.3, 0.03);
        q.m('gilt'); q.rev([[0, -0.9], [0.15, -0.6], [0.25, -0.3], [0.2, 0]], { seg: 8, x: s * hx, y: hb - 0.25 }); q.m('woodDark');
      }
      q.bar([-9.5, 15.5, 0], [9.5, 15.5, 0], 0.4, 0.45, 0.04);
      q.bar([0, 15.5, 0], [0, H - 0.3, 0], 0.35, 0.35, 0.03);
      for (const s of [-1, 1]) q.bar([s * 0.2, 15.7, 0], [s * 4, roofY(4) - 0.5, 0], 0.22, 0.25, 0.02);
    });
    for (let b = 1; b < NB; b++) room.put('truss', [0, 0, b * BAY]);

    // ---- arcades
    for (const s of [-1, 1]) for (let b = 0; b <= NB; b++) {
      const z = Math.min(D - 0.4, Math.max(0.4, b * BAY)), q = room.at(s * NX, z);
      q.m('trim', 0.8); pier(q, s * NX, 0, z, 0.6, 6.2, { bands: 1, leaves: true });
      q.cbox(s * NX, 7.3, z, 1.1, 2.2, 1.1, 0.05);
      if (b > 0 && b < NB) {
        room.post(s * NX, 0, z, 0.8, 8);
        torch(room, q, [s * (NX - 0.68), 3.0, z], -s * PI / 2, { s: 1.8, i: 22, rad: 13 });
      }
      if (b < NB) {
        q.m('trim', 0.8); rib(q, [s * NX, 5.4, b * BAY + 0.5], [s * NX, 5.4, b * BAY + BAY - 0.5], 2.6, 0.6, 0.5);
        rib(q, [s * NX, 6.0, z], [s * hw, 6.0, z], 2.2, 0.4, 0.4, { simple: true });
        // banners hung from the hammerbeams
        if (b > 0) {
          const c = HOUSE[(b + (s > 0 ? 1 : 0)) % 4].map((v) => v * 0.8);
          q.at([s * (NX - 2.4), 8.3, z], 0, () => { q.m('cloth2', c); P.drape(q, 1.8, 3.6, { amp: 0.05, folds: 3, point: 0.7, seed: b }); q.m('cloth2', [0.7, 0.55, 0.25]); q.at([0, -0.5, 0], 0, () => P.drape(q, 1.82, 0.18, { amp: 0.075, folds: 3, nv: 1, seed: b })); });
        }
      }
    }

    // ---- chandeliers
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = s * 11, z = 10 + i * 20; hangChandelier(room, room.at(x, z), [x, 7.0, z], 1.5, 14, 15 - 7 - 2 + 0.3, { i: 32, rad: 18 }); }

    // ---- duelling stage
    const sz0 = 18, sz1 = 52, sh = 0.6, sw = 4.4;
    g.m('woodDark'); g.cbox(0, sh / 2 - 0.03, (sz0 + sz1) / 2, sw, sh - 0.06, sz1 - sz0, 0.03);
    g.m('polish'); g.cbox(0, sh - 0.04, (sz0 + sz1) / 2, sw + 0.2, 0.08, sz1 - sz0 + 0.2, 0.02);
    g.m('gilt'); for (const s of [-1, 1]) g.box(s * (sw / 2 + 0.01), sh * 0.5, (sz0 + sz1) / 2, 0.03, 0.08, sz1 - sz0);
    g.at([0, sh, (sz0 + sz1) / 2], 0, () => { for (let k = 0; k < 4; k++) g.at([0, 0, -12.6 + k * 8.4], 0, () => P.rug(g, 2.6, 8.2, [0.75, 0.7, 0.8], 0.008)); });
    room.solid(0, 0, (sz0 + sz1) / 2, sw, sh, sz1 - sz0);
    for (const [z, yaw] of [[sz0 - 1.2, 0], [sz1 + 1.2, PI]]) { g.m('woodDark'); g.at([0, 0, z], yaw, () => steps(g, 2.4, 3, 0.2, 0.4)); room.ramp([0, 0, z], [0, sh, yaw ? sz1 : sz0], 2.4); }
    for (const z of [sz0 + 4, sz1 - 4]) room.fx.disc(5, [0, sh + 0.02, z], 1.6, [1, 0.7, 0.35], 0.35);
    for (let z = sz0 + 1; z < sz1; z += 8) for (const s of [-1, 1]) {
      const q = room.at(s * 3.2, z);
      q.m('iron'); q.rev([[0.25, 0], [0.25, 0.06], [0.06, 0.2], [0.04, 1.6], [0.2, 1.75], [0.28, 1.95], [0.25, 1.95], [0.15, 1.8]], { seg: 10, x: s * 3.1, z });
      fire(room, [s * 3.1, 1.85, z], 0.4, 0.6, 5, 3); room.fires.pop();
      room.post(s * 3.1, 0, z, 0.25, 2, { walk: false });
      if (s > 0 || z < 30) room.lamp([s * 3.1, 2.6, z], 12, 10, [1, 0.56, 0.25], { flicker: 0.12 });
    }

    // ---- score keeping
    let score = 0;
    const scoreHit = (what, p, pts = 1) => {
      score += pts; room.ctx.events.emit('ror:practice', { target: what, score, position: room.w(p) });
      S.toast(`命中！得分 ${score}`, `Hit! Score ${score}`);
    };
    const targets = []; // {pos(), r, hit(dir, power, spell)}
    const hitAll = (fn) => { for (const t of targets) fn(t, t.pos()); };

    // ---- training dummies (west side)
    room.proto('dummyBase', (q) => { q.m('woodDark'); q.rev([[0, 0], [0.4, 0], [0.4, 0.06], [0.3, 0.12], [0.1, 0.16], [0, 0.16]], { seg: 14 }); q.m('iron'); for (let i = 0; i < 4; i++) q.ring(0, 0.18 + i * 0.05, 0, 0.09, 0.015, 10, 4); });
    for (let k = 0; k < 3; k++) room.proto('dummy' + k, (q) => dummy(q, k));
    const mkDummy = (i, x, y, z, yaw) => {
      room.put('dummyBase', [x, y, z]);
      const h = room.mover('dummy' + (i % 3), [x, y + 0.3, z], yaw);
      const d = { tx: 0, tz: 0, vx: 0, vz: 0, down: 0, spin: 0, sv: 0, hits: 0, ux: 0, uz: 1 };
      const pos = () => [x, y + 1.5, z];
      const hit = (dir, pw = 1, spell) => {
        const l = Math.hypot(dir[0], dir[2]) || 1;
        d.vx += (dir[0] / l) * 5 * pw; d.vz += (dir[2] / l) * 5 * pw; d.sv += (Math.random() - 0.5) * 8; d.hits++; it.state.hits = d.hits;
        d.ux = dir[0] / l; d.uz = dir[2] / l; if (pw > 1.2) { d.down = 1; it.state.broken = true; }
        S.audio('knock', room.w(pos()), 0.7); S.burst(spell === 'incendio' ? 'embers' : 'dust', room.w(pos()));
        if (spell !== 'use') scoreHit('dummy', pos());
      };
      const fromEye = () => v3.sub([x, 0, z], room.l(S.eye));
      const it = room.item({ id: 'dummy' + i, kind: 'prop', position: pos(), radius: 0.7, reach: 4, tags: ['target', 'dummy', 'practice', 'training'], state: { broken: false, hits: 0 }, prompt: '击打训练假人 | Strike the dummy',
        actions: { use: () => hit(fromEye(), 1, 'use'), hit: (c) => hit(fromEye(), c.power || 1, c.spell || 'hit'), break: (c) => hit(fromEye(), 1.6, c.spell || 'break'), repair: () => { d.down = 0; it.state.broken = false; d.vx += 2; } } });
      targets.push({ pos, r: 1.6, hit, it });
      room.post(x, y, z, 0.35, 1.9, { walk: false });
      let timer = 0;
      room.anim((dt) => {
        if (dt <= 0) return;
        if (d.down) { timer += dt; if (timer > 8) { timer = 0; d.down = 0; it.state.broken = false; } }
        if (!d.down && Math.abs(d.tx) + Math.abs(d.tz) + Math.abs(d.vx) + Math.abs(d.vz) + Math.abs(d.sv) < 0.002) return;
        const st = Math.min(dt, 0.033);
        if (d.down) { d.tx = damp(d.tx, d.ux * 1.35, 6, st); d.tz = damp(d.tz, d.uz * 1.35, 6, st); d.vx = d.vz = 0; }
        else { d.vx += (-d.tx * 60 - d.vx * 3.5) * st; d.vz += (-d.tz * 60 - d.vz * 3.5) * st; d.tx += d.vx * st; d.tz += d.vz * st; }
        d.sv += (-d.spin * 20 - d.sv * 3) * st; d.spin += d.sv * st;
        // tilt in world, then yaw
        const T = m4.compose([x, y + 0.3, z], [d.tz, 0, -d.tx]);
        h.apply(m4.multiply(T, m4.compose([0, 0, 0], yaw + d.spin)));
      });
    };
    let di = 0;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) mkDummy(di++, -10 - r * 3 + R.range(-0.3, 0.3), 0, 23 + c * 4.8 + (r % 2) * 2.2, PI / 2 + R.range(-0.3, 0.3));
    mkDummy(di++, 0, sh, sz1 - 4, PI);
    for (let c = 0; c < 6; c++) { const a = (c / 6) * PI * 1.3 + 0.3; mkDummy(di++, -12.5 + Math.cos(a) * 3.6, 0, 64 + Math.sin(a) * 3.6, Math.atan2(-Math.cos(a), -Math.sin(a))); }
    room.fx.disc(5, [-12.5, 0.02, 64], 2.2, [1, 0.7, 0.4], 0.25);
    // practice marks
    for (let c = 0; c < 5; c++) { g.m('paint', [0.4, 0.37, 0.3]); g.box(-6.2, 0.004, 23 + c * 4.8, 0.08, 0.006, 1.2); }

    // ---- target range (east side)
    for (let k = 0; k < 2; k++) room.proto('target' + k, (q) => targetDisc(q, k ? 0.75 : 0.85));
    room.proto('targetStand', (q) => { q.m('wood'); for (const s of [-1, 1]) q.bar([s * 0.6, 0, 0.1], [s * 0.1, 2.3, -0.1], 0.07); q.bar([0, 0, -1.0], [0, 2.2, -0.12], 0.07); q.bar([-0.5, 0.75, 0.08], [0.5, 0.75, 0.08], 0.06); });
    const mkTarget = (i, base, moving) => {
      const h = room.mover('target' + (moving ? 1 : 0), base, PI);
      const t = { a: 0, v: 0, off: i * 1.7, hits: 0, flash: 0 };
      const cur = base.slice();
      const fl = room.mover((f) => { f.disc(5, [0, 0, 0.1], 1.1, [1, 0.75, 0.4], 1.5, [0, 0, 1]); f.glow([0, 0, 0.3], 1.6, [1, 0.7, 0.35], 0.8); }, base, PI, { fx: true, pad: 2 });
      fl.fade(1);
      const hit = (dir, pw = 1, spell) => { t.v += 14 * pw; t.flash = 1; t.hits++; it.state.hits = t.hits; S.audio('magic_chime', room.w(cur), 0.5); S.burst('sparkle', room.w(cur), [1, 0.75, 0.4]); scoreHit('target', cur, moving ? 2 : 1); };
      const it = room.item({ id: 'target' + i, kind: 'prop', position: moving ? () => cur : base, radius: 0.9, reach: 40, tags: ['target', 'practice', 'training'], state: { hits: 0, broken: false }, prompt: '试靶 | Test the target',
        actions: { use: () => hit([0, 0, 1], 1, 'use'), hit: (c) => hit([0, 0, 1], 1, c.spell), break: (c) => hit([0, 0, 1], 1.4, c.spell || 'break') } });
      targets.push({ pos: () => cur, r: 1.5, hit, it });
      if (!moving) { room.put('targetStand', [base[0], 0, base[2] + 0.15], PI); room.post(base[0], 0, base[2], 0.5, 2.2, { walk: false }); }
      room.anim((dt, time) => {
        if (moving) { cur[0] = base[0] + Math.sin(time * moving + t.off) * 4.5; cur[1] = base[1] + Math.sin(time * moving * 1.7 + t.off) * 1.2; }
        if (dt > 0) { t.a += t.v * dt; t.v *= Math.exp(-dt * 2.2); if (t.v < 3) { const goal = Math.round(t.a / (2 * PI)) * 2 * PI; t.a = damp(t.a, goal, 4, dt); } t.flash = Math.max(0, t.flash - dt * 1.5); }
        h.set(cur, PI + t.a);
        if (t.flash > 0 || t.shown) { fl.set(cur, PI); fl.fade(1 - t.flash); t.shown = t.flash > 0; }
      });
    };
    for (let i = 0; i < 5; i++) mkTarget(i, [8.5 + i * 2.2, 1.5, 56 + (i % 2) * 6], 0);
    for (let i = 0; i < 4; i++) mkTarget(5 + i, [12.5, 3.5 + i * 1.3, 68 + i * 2.2], 0.5 + i * 0.17);
    g.m('paint', [0.4, 0.37, 0.3]); g.box(12.5, 0.004, 42.5, 11, 0.006, 0.12);
    // straw backstop
    room.proto('bale', (q) => { q.m('burlap', [1, 0.95, 0.8]); P.soft(q, 0, 0.3, 0, 1.2, 0.6, 0.7, 0.3); q.m('cloth', [0.3, 0.22, 0.15]); for (const s of [-0.3, 0.3]) q.box(s, 0.3, 0, 0.03, 0.62, 0.72); }, { lod: 1 });
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3 - (i % 4 === 3 ? 1 : 0); j++) room.put('bale', [6.8 + i * 1.22 + (j % 2) * 0.5, j * 0.6, 77.5], R.range(-0.06, 0.06));
    room.solid(12.5, 0, 77.5, 12.5, 1.8, 0.8);

    // ---- spells landing near targets
    room.onSpell((s) => {
      if (['lumos', 'nox', 'lumina', 'tempestas', 'reparo', 'runes', 'patronus', 'alohomora'].includes(s.spell)) return;
      const e = s.e || {};
      if (e.extinguished || e.rekindled) return;
      const pw = s.spell === 'incendio' ? 1.5 : s.spell === 'ventus' ? 1.4 : 0.8;
      const from = (p) => s.dir || (s.origin ? v3.sub(p, s.origin) : [0, 0, 1]);
      if (s.spell === 'ventus') { hitAll((t, p) => { if (Math.hypot(p[0] - s.pos[0], p[2] - s.pos[2]) < 5 && p[1] - s.pos[1] < 8) t.hit(from(p), pw, s.spell); }); return; }
      if (e.target) { const t = targets.find((q) => q.it.id === e.target); if (t) t.hit(from(t.pos()), pw, s.spell); return; }
      if (e.count > 0) return; // the spell worked on something else
      let best = null, bd = 1e9;
      const fizzle = e.count === 0 && s.spell !== 'incendio' && s.origin && v3.dist(s.origin, s.pos) < 1.5;
      hitAll((t, p) => {
        const d = v3.dist(p, s.pos);
        let m = !fizzle && d < t.r + 1.0 ? d : 1e9;
        if (e.count === undefined && s.origin && s.dir) { const v = v3.sub(p, s.origin), a = v3.dot(v, s.dir); if (a > 0 && a < 45) { const perp = Math.sqrt(Math.max(0, v3.dot(v, v) - a * a)); if (perp < t.r) m = Math.min(m, perp + a * 0.02); } }
        if (m < bd) { bd = m; best = t; }
      });
      if (best) best.hit(from(best.pos()), pw, s.spell);
    });

    // ---- cushions
    for (let k = 0; k < 6; k++) room.proto('cush' + k, (q) => { q.m(k % 3 === 2 ? 'damask' : 'velvet', P.CLOTHC[k].map((v) => Math.min(1, v * 1.3))); if (k === 5) q.rev([[0, 0], [0.35, 0.02], [0.42, 0.12], [0.36, 0.22], [0, 0.25]], { seg: 14, crease: 80 }); else { P.cushion(q, 0, 0, 0, 0.8, 0.24, 0.8, 1); q.m('cloth', [0.7, 0.55, 0.25]); for (const a of [-1, 1]) for (const b of [-1, 1]) q.ball(a * 0.4, 0.12, b * 0.4, 0.03, 5); } });
    const heap = (cx, cz, n, r = 2) => {
      // concentric layers, each resting on the one below
      let left = n, layer = 0, rr = r;
      while (left > 0 && rr > 0.3) {
        const m = Math.max(1, Math.min(left, Math.round((rr * 6.28) / 0.85)));
        for (let i = 0; i < m; i++) {
          const a = (i / m) * 6.28 + layer + R.range(-0.1, 0.1), d = m === 1 ? 0 : rr * R.range(0.85, 1.05), tl = layer ? 0.35 : 0.08;
          room.put('cush' + R.int(0, 5), [cx + Math.cos(a) * d, layer * 0.17, cz + Math.sin(a) * d], [tl * R.range(0.5, 1.2), Math.atan2(Math.cos(a), Math.sin(a)) + R.range(-0.5, 0.5), R.range(-0.1, 0.1)], R.range(0.95, 1.2));
        }
        left -= m; layer++; rr -= 0.6;
      }
      for (; left > 0; left--) { const a = R() * 6.28, d = r + R.range(0.7, 1.6); room.put('cush' + R.int(0, 5), [cx + Math.cos(a) * d, 0, cz + Math.sin(a) * d], R() * 6.28); }
      room.shade(cx, cz, r * 0.8, r * 0.8, 0.5);
    };
    heap(-12, 13, 30, 2.0); heap(-12, 50.5, 24, 1.8); heap(12, 9, 24, 1.8); heap(16.5, 38.5, 12, 1.2); heap(-15, 76, 20, 1.6); heap(-9.5, 55, 10, 1.0);
    for (let i = 0; i < 14; i++) movable(room, 'cushion' + i, 'cush' + (i % 6), [8 + (i % 5) * 1.8 + R.range(-0.4, 0.4), 0, 16 + Math.floor(i / 5) * 2.2 + R.range(-0.4, 0.4)], { yaw: R() * 6, lift: 0.12, radius: 0.5, tags: ['practice'], prompt: '抛起软垫 | Toss cushion', use: (o) => o.toss(4) });
    for (let i = 0; i < 6; i++) room.seat(-12 + Math.cos(i) * 2.8, 12 + Math.sin(i) * 2.8, Math.atan2(-Math.cos(i), -Math.sin(i)), 'floor', 0.2);
    // levitation circle
    room.fx.disc(5, [11.6, 0.02, 18.2], 6, [0.9, 0.75, 0.5], 0.12);

    // ---- breakable urns on plinths
    room.proto('urn', (q) => P.vase(q, 0.7, [0.55, 0.32, 0.2], 'ceramic', 1));
    room.proto('shards', (q) => { const r = rng(7); q.m('ceramic', [0.55, 0.32, 0.2]); for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = r.range(0.05, 0.4); q.at([Math.cos(a) * d, 0.02, Math.sin(a) * d], [r() * 0.6, r() * 6, r() * 0.5], () => q.box(0, 0, 0, r.range(0.06, 0.14), 0.02, r.range(0.05, 0.12))); } });
    room.proto('plinth', (q) => { q.m('trim'); q.cbox(0, 0.08, 0, 0.8, 0.16, 0.8, 0.02); q.cbox(0, 0.5, 0, 0.55, 0.7, 0.55, 0.02); q.cbox(0, 0.92, 0, 0.75, 0.14, 0.75, 0.02); });
    for (let i = 0; i < 8; i++) {
      const x = 8.5 + (i % 4) * 2.6, z = 28 + (i >> 2) * 5 + (i % 2);
      room.put('plinth', [x, 0, z]); room.post(x, 0, z, 0.4, 1.0);
      const u = room.mover('urn', [x, 1.0, z], i), shd = room.mover('shards', [x, 1.0, z], i); shd.vis(false);
      let grow = 1, auto = 0;
      const brk = (c) => { if (it.state.broken) return false; it.state.broken = true; u.vis(false); shd.vis(true); auto = 0; S.audio('shatter', room.w([x, 1.3, z]), 0.7); S.burst('dust', room.w([x, 1.3, z])); if (c?.spell !== 'use') scoreHit('urn', [x, 1.3, z]); };
      const rep = () => { if (!it.state.broken) return false; it.state.broken = false; u.vis(true); shd.vis(false); grow = 0.05; S.audio('repair', room.w([x, 1.3, z]), 0.6); };
      const it = room.item({ id: 'urn' + i, kind: 'breakable', position: [x, 1.35, z], radius: 0.45, reach: 6, tags: ['practice', 'target'], state: { broken: false }, prompt: (q) => (q.state.broken ? '复原陶瓮 | Mend the urn' : '打碎陶瓮 | Break the urn'), actions: { break: brk, repair: rep, hit: brk, use: () => (it.state.broken ? rep() : brk({ spell: 'use' })) } });
      room.onSpell((s) => {
        if (s.e?.target === it.id) { brk(s); return; }
        if (s.e?.extinguished || s.e?.rekindled || s.e?.count > 0) return;
        if ((s.spell === 'incendio' || s.spell === 'ventus') && Math.hypot(s.pos[0] - x, s.pos[2] - z) < 2.5 && Math.abs(s.pos[1] - 1.3) < 2.5) brk(s);
      });
      room.anim((dt) => { if (grow < 1) { grow = Math.min(1, grow + dt * 2.5); u.set([x, 1.0, z], i + (1 - grow) * 3, grow); } if (it.state.broken && (auto += dt) > 40) rep(); });
    }

    // ---- crates for levitation practice
    room.proto('tcrate', (q) => P.crate(q, 0.7, 'wood'));
    for (let i = 0; i < 6; i++) movable(room, 'crate' + i, 'tcrate', [5.5 + (i % 3) * 0.95, 0, 6.2 + (i > 2 ? 1.1 : 0)], { yaw: i * 0.4, lift: 0.35, radius: 0.5, tags: ['practice'], prompt: '推一下木箱 | Nudge crate', use: (o) => o.toss(3) });

    // ---- summoning circle at the far end with braziers to light
    const cz = 67;
    g.m('marbleDark'); g.rev([[6.5, 0], [6.5, 0.12], [6.3, 0.15], [0, 0.15]], { seg: 48, z: cz });
    g.m('brass'); g.ring(0, 0.15, cz, 6.0, 0.04, 64, 4); g.ring(0, 0.15, cz, 3.2, 0.03, 48, 4);
    room.post(0, 0, cz, 6.4, 0.15, { noOcc: true });
    const circ = room.mover((f) => { f.disc(5, [0, 0, 0], 5.6, [1, 0.78, 0.45], 0.5); f.disc(3, [0, 0.01, 0], 5, [1, 0.7, 0.4], 0.08); }, [0, 0.17, cz], 0, { fx: true });
    const col = room.mover((f) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * PI, c = Math.cos(a) * 1.2, s = Math.sin(a) * 1.2; f.shaft([-c, 0, -s], [c, 0, s], [-c, 9, -s], [c, 9, s], [0.8, 0.85, 1], 0.8, 6); } f.glow([0, 2, 0], 4, [0.7, 0.8, 1], 0.5); }, [0, 0.15, cz], 0, { fx: true, pad: 4 });
    const cl = { p: room.w([0, 2.5, cz]), r: 20, c: [0.8, 0.85, 1], i: 0 }; room.dyn.push(cl);
    let charge = 0;
    room.anim((dt, t) => { charge = Math.max(0, charge - dt * 0.25); circ.set([0, 0.17, cz], t * 0.05); circ.fade(0.6 - charge * 0.6); col.fade(1 - charge); col.set([0, 0.15, cz], t * 0.6); cl.i = charge * 60; });
    room.item({ id: 'circle', kind: 'switch', position: [0, 0.8, cz], radius: 2.5, reach: 6, tags: ['practice'], prompt: '唤醒法阵 | Awaken the circle', actions: { use: () => { charge = 1; S.audio('magic_cast', room.w([0, 1, cz]), 0.8); S.burst('shield', room.w([0, 1.5, cz])); } } });
    room.onSpell((s) => { if (Math.hypot(s.pos[0], s.pos[2] - cz) < 8 || s.spell === 'patronus' || s.spell === 'runes') charge = 1; });
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 7.2, z = cz + Math.sin(a) * 7.2, q = room.at(x, z);
      const f = place(q, [x, 0, z], i, () => P.brazier(q, 1.2)); room.post(x, 0, z, 0.5, 1.3, { walk: false });
      flameItem(room, 'brazier' + i, f, () => { fire(room, f, 0.8, 1.1, 5, 4); room.fires.pop(); }, { lit: i === 0, light: { p: [x, 2.4, z], i: 30, r: 16 } });
    }
    room.lamp([0, 6, cz], 20, 16, [1, 0.75, 0.5]);

    // ---- aisles: bookcases, detector shelves, benches
    for (let k = 0; k < 2; k++) room.proto('tcase' + k, (q, lod) => P.bookcase(q, rng('tc' + k), 3.6, 3.4, { real: lod ? 0 : 1, wood: 'wood' }), { lods: [14, 200] });
    room.proto('tshelf', (q) => detectorShelf(q));
    room.proto('rack', (q) => { q.m('woodDark'); for (const s of [-1, 1]) q.cbox(s * 0.8, 0.9, 0, 0.08, 1.8, 0.3, 0.01); for (const y of [0.2, 1.4]) q.cbox(0, y, 0, 1.7, 0.07, 0.2, 0.01); for (let i = 0; i < 6; i++) { const x = -0.6 + i * 0.24; q.m('wood'); q.rod([x, 0.05, 0.12], [x, 2.1, 0.02], 0.02, 0.018, 6); q.m(i % 2 ? 'brass' : 'steel'); q.ball(x, 2.12, 0.02, 0.045, 6); } });
    room.proto('tbench', (q) => P.bench(q, 3, 'woodDark'));
    for (const s of [-1, 1]) for (let b = 0; b < NB; b++) {
      const z = b * BAY + BAY / 2, x = s * (hw - 0.02), yaw = -s * PI / 2;
      if (b % 3 === 1) { room.put('tshelf', [x, 0, z], yaw); room.solid(x - s * 0.3, 0, z, 0.6, 3, 4); for (const o of [-3.3, 3.3]) room.put('rack', [x - s * 0.3, 0, z + o], yaw); }
      else if (b % 3 === 0 || b % 3 === 2 && b > 5) { for (const o of [-2, 2]) room.put('tcase' + ((b + (o > 0)) % 2), [x, 0, z + o], yaw); room.solid(x - s * 0.22, 0, z, 0.45, 3.4, 7.8); }
      else { const q = room.at(x, z); place(q, [x - s * 0.6, 0, z], PI / 2, () => P.bench(q, 4)); room.seat(x - s * 0.6, z, yaw, 'bench'); place(q, [x - s * 0.6, 0, z + 3.2], yaw, () => P.chest(q, 1.2, 0.7, 0.6)); }
      if (b % 2 === 0) room.lamp([s * 22, 3.5, z], 10, 10, [1, 0.6, 0.3], { flicker: 0.1 });
    }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = s * (5 + i * 4.2); room.put(i === 1 ? 'tshelf' : 'tcase' + (i % 2), [x, 0, 0.02], 0); room.solid(x, 0, 0.25, 3.8, 3.4, 0.5); }
    for (let k = 0; k < 2; k++) room.proto('tbook' + k, (q) => P.book(q, 0.24, 0.07, 0.32, P.BOOKC[k * 3]));
    for (const s of [-1, 1]) {
      const q = room.at(s * 8, 4); place(q, [s * 9, 0, 3.2], 0, () => P.table(q, 2.6, 1.0)); room.solid(s * 9, 0, 3.2, 2.6, 0.78, 1.0);
      for (let i = 0; i < 4; i++) movable(room, `book${s}${i}`, 'tbook' + (i % 2), [s * 9 - 0.9 + i * 0.6, 0.78, 3.2 + R.range(-0.2, 0.2)], { kind: 'book', yaw: R() * 3, lift: 0.04, radius: 0.3, prompt: '翻阅防御术手册 | Read the defence manual', use: () => { S.audio('page', room.w([s * 9, 1, 3.2])); S.say(R.pick([['“先稳住手腕，再念咒。”', '"Steady the wrist before the word."'], ['“击倒的假人，用恢复如初扶起。”', '"A felled dummy rises again to Reparo."'], ['“飘浮的靶子算两分。”', '"Floating targets count double."']])); } });
    }
    // spectators' benches along the stage, shields and drapes on the end wall
    for (const s of [-1, 1]) for (const z of [55.5]) { room.put('tbench', [s * 4.6, 0, z], PI / 2); room.seat(s * 4.6, z, -s * PI / 2, 'bench'); }
    for (const s of [-1, 1]) { room.put('tcase0', [s * 22, 0, D - 0.02], PI); room.solid(s * 22, 0, D - 0.25, 3.6, 3.4, 0.5); }
    for (const x of [-15.5, -9, -3.6, 3.6, 9, 15.5]) g.at([x, 11, D - 0.15], PI, () => { g.m('cloth2', HOUSE[Math.abs(Math.round(x)) % 4].map((v) => v * 0.8)); P.drape(g, 1.5, 6, { amp: 0.05, folds: 3, point: 0.8 }); g.m('brass'); g.rod([-0.9, 0, 0], [0.9, 0, 0], 0.03, 0.03, 6); });
    // foe-glass on the back wall
    g.at([0, 3.0, D - 0.05], PI, () => { P.frameEmpty(g, 4.0, 3.6, 'gilt', 'glassDark'); });
    room.fx.disc(3, [0, 3.0, D - 0.12], 1.8, [0.5, 0.6, 0.7], 0.08, [0, 0, -1]);
    // entrance torches
    for (const s of [-1, 1]) torch(room, g, [s * 2.6, 2.8, 0.05], 0, { s: 1.6, i: 18, rad: 13 });
    motes(room, [-18, 0.5, 2], [18, 10, 78], 120, [1, 0.8, 0.55], 0.6, false, 0.016);
  },
};

function dummy(g, k) {
  g.m('wood'); g.cyl(0, 0, 0, 0.045, 0.04, 1.5, 8);
  g.bar([-0.55, 1.12, 0], [0.55, 1.12, 0], 0.06, 0.06);
  g.m('burlap', [0.75, 0.68, 0.58]);
  g.surf(14, 8, (u, v) => { const a = u * PI * 2; const r = 0.15 + 0.07 * Math.sin(Math.min(1, v * 1.1) * PI * 0.75) * (0.6 + v * 0.6) - (v > 0.85 ? (v - 0.85) * 0.8 : 0); return [Math.cos(a) * r * 1.2, 0.5 + v * 0.78, Math.sin(a) * r * 0.8]; }, { wrap: true, inside: (p) => [0, p[1], 0] });
  g.ell(0, 1.45, 0, 0.12, 0.15, 0.13, 12); g.cyl(0, 1.25, 0, 0.06, 0.06, 0.1, 8);
  for (const s of [-1, 1]) g.rod([s * 0.2, 1.12, 0], [s * 0.5, 1.12, 0], 0.08, 0.06, 8, true);
  g.m('cloth', [0.35, 0.25, 0.15]); g.ring(0, 1.29, 0, 0.07, 0.02, 10, 4); g.at([0, 0.72, 0], 0, () => g.ring(0, 0, 0, 0.24, 0.02, 14, 4), [1.08, 1, 0.78]);
  if (k === 0) { // painted target on the chest
    for (let i = 0; i < 3; i++) { g.m('cloth', i % 2 ? [0.7, 0.65, 0.55] : [0.55, 0.1, 0.08]); g.at([0, 1.0, 0.185 + i * 0.005], [PI / 2, 0, 0], () => g.cyl(0, -0.03, 0, 0.12 - i * 0.04, 0.12 - i * 0.04, 0.03, 14)); }
  } else if (k === 1) {
    g.m('steelDark'); g.rev([[0.17, 1.47], [0.16, 1.55], [0.1, 1.63], [0, 1.66]], { seg: 12 }); g.rev([[0.24, 1.45], [0.17, 1.48]], { seg: 12 });
    g.m('leather', [0.35, 0.22, 0.14]); g.surf(10, 4, (u, v) => { const a = (u - 0.5) * 2.4; const r = 0.255; return [Math.sin(a) * r * 1.2, 0.8 + v * 0.36, Math.cos(a) * r * 0.85]; }, { inside: [0, 1, 0] });
    g.at([-0.5, 1.0, 0.12], [PI / 2, 0, 0], () => { g.m('woodOld'); g.cyl(0, 0, 0, 0.3, 0.3, 0.04, 16, { capBottom: true }); g.m('iron'); g.ring(0, 0.02, 0, 0.3, 0.02, 16, 4); g.ball(0, 0.04, 0, 0.07, 8); });
  } else {
    g.m('cloth2', [0.2, 0.18, 0.22]); g.surf(14, 5, (u, v) => { const a = (u - 0.5) * 4.6 + PI; const r = 0.26 + v * 0.14; return [Math.sin(a) * r * 1.2, 1.2 - v * 0.95, Math.cos(a) * r * (0.85 + v * 0.2) + Math.sin(u * 40) * 0.02]; }, { inside: [0, 0.8, 0] });
    g.rev([[0.17, 1.5], [0.3, 1.52], [0.15, 1.56], [0.08, 1.75], [0, 1.95]], { seg: 12 });
  }
  g.m('leather', [0.25, 0.16, 0.1]); g.at([0, 1.45, 0], 0, () => g.ring(0, 0.02, 0, 0.125, 0.015, 12, 4), [1, 1, 1.08]);
}

function targetDisc(g, r) {
  g.at([0, 0, 0], [PI / 2, 0, 0], () => {
    g.m('burlap'); g.cyl(0, -0.06, 0, r, r, 0.12, 28, { capBottom: true });
    const cols = [[0.6, 0.55, 0.46], [0.12, 0.1, 0.1], [0.2, 0.26, 0.38], [0.5, 0.12, 0.09], [0.85, 0.65, 0.2]];
    cols.forEach((c, i) => { g.m(i === 4 ? 'gold' : 'paint', i === 4 ? undefined : c); const rr = r * (0.95 - i * 0.19); g.cyl(0, 0.06 + i * 0.004, 0, rr, rr, 0.006, 28); });
    g.m('brass'); g.ring(0, 0, 0, r, 0.035, 28, 5);
  });
}

function detectorShelf(g) {
  const R = rng('det');
  g.m('woodDark');
  for (const s of [-1, 1]) g.cbox(s * 1.9, 1.5, 0.25, 0.08, 3, 0.5, 0.01);
  g.box(0, 1.5, 0.02, 3.8, 3, 0.04);
  for (let j = 0; j < 4; j++) {
    const y = 0.3 + j * 0.8; g.m('woodDark'); g.cbox(0, y, 0.25, 3.9, 0.05, 0.52, 0.01);
    for (let i = 0; i < 6; i++) {
      const x = -1.5 + i * 0.6, t = R.int(0, 4);
      g.at([x, y + 0.025, 0.27], R() * 3, () => {
        if (t === 0) { g.m('brass'); g.cyl(0, 0, 0, 0.08, 0.05, 0.06, 8); g.m('glowSoft', [0.5, 0.45, 0.35]); g.rev([[0, 0.06], [0.1, 0.2], [0.06, 0.3], [0, 0.36]], { seg: 10 }); }
        else if (t === 1) { g.m('silver'); g.rod([0, 0, 0], [0, 0.4, 0], 0.01); g.at([0, 0.4, 0], [1.2, 0, 0], () => g.ring(0, 0, 0, 0.1, 0.012, 12, 4)); g.cyl(0, 0, 0, 0.07, 0.06, 0.03, 8); }
        else if (t === 2) P.bottle(g, R.pick([[0.1, 0.25, 0.15], [0.3, 0.1, 0.08], [0.15, 0.15, 0.3]]), 1.3, i);
        else if (t === 3) { g.m('bronze'); g.cyl(0, 0, 0, 0.07, 0.05, 0.05, 8); g.m('glassDark'); g.ball(0, 0.16, 0, 0.12, 12); }
        else P.bookStack(g, R, 4, 1, true);
      });
    }
  }
}
