// Warehouse of hidden things: a cathedral-sized hall filled with a city of lost property.
import { entrance, shellCols, walls, fire, place, motes, movable, flameItem, P, floor, onWall, PI, v3 } from '../common.js';
import { glazing, surround, pier, vault, wall } from '../arch.js';
import { defineJunk } from '../junk.js';
import { fbm2, clamp, lerp } from '../../../../engine/math.js';

export default {
  id: 'ror_hidden_warehouse', short: 'warehouse', name: 'Warehouse of Hidden Things', zh: '藏物之库', desc: 'A cathedral-sized city of lost and hidden things, divided by winding alleys.',
  spill: [0.85, 0.8, 0.7], chunk: 50, ev: -0.5, view: { pos: [-1.0, 2.4, 4], at: [1, 9, 80], fov: 76 },
  views: [{ pos: [-6, 24, 4], at: [4, 6, 100] }, { pos: [-27, 1.7, 66], at: [-36, 2.5, 70] }, { pos: [3, 1.8, 124], at: [-2, 2.2, 132] }],
  build(room) {
    const { R, W, D, H } = room, hw = W / 2, S = room.env.S;
    const g = room.geo('shell');
    // basilica section: tall nave, two lower aisles each side
    const NX = 20, AX = 50, BAY = 20, NB = 10;
    const NS = 30, NR = 10, AS = 17, AR = 7; // nave spring/rise, aisle spring/rise
    const keyDir = v3.norm([0.5, 0.82, 0.28]), ld = v3.scale(keyDir, -1);
    room.light = {
      key: { dir: keyDir, col: [8, 7.0, 5.6], size: 4096, outside: 0 }, roof: false,
      vol: { min: [-NX + 0.2, 0, 0.5], max: [NX - 0.2, H - 1, D - 0.5], density: 0.0016, dist: 110 },
      ambTop: [0.040, 0.044, 0.055], ambBot: [0.030, 0.025, 0.020], fill: { dir: [-0.4, 0.8, -0.3], col: [0.05, 0.055, 0.065] },
      fog: { col: [0.030, 0.031, 0.034], density: 0.006, max: 0.8, scatter: 0.6 }, heightFade: [16, 24, 0.6],
      aoRadius: 8, aoStrength: 0.6, cell: 8, envWin: [0.4, 0.4, 0.42], envLamp: [0.5, 0.32, 0.16], contrast: 1.15,
    };
    shellCols(room);
    { const o = room.occluder(); o.box(0, H + 0.5, D / 2, NX * 2 + 4, 1, D + 10); for (const s of [-1, 1]) { o.box(s * (NX + 1 + 35), AS + AR + 0.4, D / 2, 70, 0.8, D + 10); } }
    g.m('flagsBig'); floor(g, -hw, 0, hw, D, 0, 10);

    // ---- shell
    const win = (x, y, w, h, k = 1) => ({ x, y, w, h, pointed: 1, depth: 1.6, revealMat: 'trim', fill: (g, q) => { glazing(g, q, [0.8 * k, 0.78 * k, 0.72 * k], { mat: 'glazingBig', bars: Math.round(w / 1.6), rowH: 3, t: 0.22 }); g.m('trim'); surround(g, q, 0.6, { closed: true, simple: true }); } });
    const sideWins = () => Array.from({ length: NB }, (_, i) => win(-D / 2 + BAY / 2 + i * BAY, 9, 7, 12, 0.8));
    const W4 = walls(room, g, 'stoneBig', (k) => (k === 'back' ? [win(0, 14, 14, 24), win(-35, 8, 8, 13, 0.7), win(35, 8, 8, 13, 0.7), win(-65, 8, 8, 13, 0.7), win(65, 8, 8, 13, 0.7)] : sideWins()), { h: AS + AR + 1, backH: H, o: { step: 10 } });
    entrance(room, g, { mat: 'stoneBig', h: H, o: { step: 10 }, holes: [win(-35, 8, 8, 13, 0.7), win(35, 8, 8, 13, 0.7), { ...win(0, 16, 12, 20) }] });
    for (const q of W4.right.holes) { const c = W4.right.at([q.x, 16, 0]); room.fx.beamFx(c, ld, 22, 3, 5, [1, 0.92, 0.8], 0.02, 3, 1.1); }
    room.lamp([0, 24, D - 8], 250, 70, [0.9, 0.88, 0.85]);

    // clerestory and arcade walls along the nave
    for (const s of [-1, 1]) for (let b = 0; b < NB; b++) {
      const zc = b * BAY + BAY / 2, q = room.at(s * NX, zc);
      onWall(q, s * NX, 0, zc, -s, 0, () => {
        q.m('stoneBig');
        const holes = [{ x: 0, y: 0, w: BAY - 4, h: 17, pointed: 0.8, depth: 1.6, revealMat: 'trim', fill: (g, h) => { g.m('trim'); surround(g, h, 0.8, { simple: true }); } }, win(0, 24.8, 7, 10.5)];
        wall(q, BAY, H, holes, { step: 8 });
        // outer face of the arcade so it reads from the aisle
        q.at([0, 0, -1.6], PI, () => { q.m('stoneBig'); wall(q, BAY, AS + AR, [{ x: 0, y: 0, w: BAY - 4, h: 17, pointed: 0.8, depth: 0 }], { step: 8 }); });
        q.m('trim'); q.box(0, 19, 0.3, BAY, 0.6, 0.6);
        for (let i = 0; i < 6; i++) { q.m('stoneDark'); q.box(-7.5 + i * 3, 21.5, 0.02, 1.8, 3.4, 0.05); q.m('trim'); q.box(-9 + i * 3, 21.5, 0.15, 0.4, 4, 0.3); }
      });
      if (s > 0) {
        const c = [NX, 31, zc];
        const hit = v3.mad(c, ld, 31 / keyDir[1]);
        room.lamp([hit[0], 4, hit[2]], 50, 24, [1, 0.85, 0.68]);
        motes(room, [hit[0] - 4, 1, hit[2] - 5], [hit[0] + 12, 16, hit[2] + 6], 70, [1, 0.95, 0.85], 4, true, 0.03);
      }
      if (b % 2) room.lamp([0, 22, zc], 60, 45, [0.75, 0.8, 0.95]);
    }
    // piers and vaults
    room.proto('wpier', (q, lod) => { q.m('trim', 0.85); pier(q, 0, 0, 0, 1.6, 11, { bands: 1, seg: 14, leaves: !lod }); }, { lods: [60, 400] });
    room.proto('wpier2', (q) => { q.m('trim', 0.85); pier(q, 0, 0, 0, 1.3, AS, { bands: 2, seg: 12 }); }, { lods: [50, 400] });
    for (let b = 0; b <= NB; b++) for (const s of [-1, 1]) {
      const z = clamp(b * BAY, 1, D - 1);
      room.put('wpier', [s * NX, 0, z]); room.post(s * NX, 0, z, 2.1, 12);
      room.put('wpier2', [s * AX, 0, z]); room.post(s * AX, 0, z, 1.7, AS);
      const q = room.at(s * NX, z); q.m('trim', 0.85);
      for (const o of [-0.7, 0, 0.7]) q.cyl(s * (NX - 0.3), 10, z + o, o ? 0.25 : 0.4, o ? 0.25 : 0.4, NS - 10, 8, { caps: false });
    }
    for (let b = 0; b < NB; b++) {
      const z0 = b * BAY, z1 = z0 + BAY, q = room.at(0, z0 + 1);
      q.m('stoneBig', 0.8); vault(q, -NX, z0, NX, z1, NS, NR, { ribMat: 'trim', rw: 0.8, n: 8, simple: true, seg: 8 });
      for (const s of [-1, 1]) for (const [a, c] of [[NX, AX], [AX, hw]]) {
        const x0 = Math.min(s * a, s * c), x1 = Math.max(s * a, s * c), qq = room.at((x0 + x1) / 2, z0 + 1);
        qq.m('stoneBig', 0.75); vault(qq, x0, z0, x1, z1, AS, AR, { ribMat: 'trim', rw: 0.6, n: 6, simple: true, seg: 6 });
        if (b % 2 === 0) room.lamp([(x0 + x1) / 2, 15, z0 + 10], 60, 40, [0.75, 0.78, 0.9]);
      }
    }

    // ---- alleys
    const paths = [];
    const path = (pts, w) => { for (let i = 0; i < pts.length - 1; i++) paths.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w]); };
    const wander = (a, b, n, amp, w) => { const pts = [a]; const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); for (let i = 1; i < n; i++) { const t = i / n, o = R.range(-amp, amp); pts.push([a[0] + dx * t - (dz / L) * o, a[1] + dz * t + (dx / L) * o]); } pts.push(b); path(pts, w); return pts; };
    const main = wander([0, -2], [0, 196], 12, 2.0, 3.4);
    paths.length = 0; main[1] = [0, 14]; path(main, 3.4);
    const cross = [];
    for (const z of [30, 68, 108, 150, 182]) cross.push(wander([-76, z + R.range(-6, 6)], [76, z + R.range(-6, 6)], 10, 5, 2.4));
    for (const x of [-62, -34, 34, 62]) wander([x + R.range(-4, 4), 8], [x + R.range(-4, 4), 192], 10, 5, 2.2);
    for (let i = 0; i < 10; i++) { const c = R.pick(cross), p = R.pick(c.slice(1, -1)); wander(p, [p[0] + R.range(-14, 14), p[1] + R.sign() * R.range(10, 18)], 3, 3, 1.6); }
    const plazas = [[0, 5, 7.5], [0, 129, 7], [-33, 68, 6.5], [40, 108, 7], [-50, 150, 6], [0, 186, 10]];
    const clear = (x, z) => {
      let d = 1e9;
      for (const [ax, az, bx, bz, w] of paths) {
        const vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        const e = Math.hypot(x - ax - vx * t, z - az - vz * t) - w; if (e < d) d = e;
      }
      for (const [px, pz, r] of plazas) d = Math.min(d, Math.hypot(x - px, z - pz) - r);
      return d;
    };
    // height field
    const CS = 1.25, GW = Math.ceil(W / CS) + 1, GD = Math.ceil(D / CS) + 1;
    const HF = new Float32Array(GW * GD), CF = new Float32Array(GW * GD);
    const cap = (x) => (Math.abs(x) < NX - 2 ? 14 : 11);
    for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) {
      const x = -hw + i * CS, z = j * CS, c = clear(x, z); CF[j * GW + i] = c;
      if (c <= 0) continue;
      const n = clamp(fbm2(x * 0.05, z * 0.05, 3, 7) * 1.3 + 0.5, 0, 1);
      HF[j * GW + i] = Math.min(cap(x), 1.8 + c * 1.15) * (0.5 + 0.85 * n) * (0.6 + 0.4 * clamp(z / 40, 0, 1));
    }
    const samp = (F, x, z) => { const fx = clamp((x + hw) / CS, 0, GW - 1.001), fz = clamp(z / CS, 0, GD - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * GW + i; return lerp(lerp(F[k], F[k + 1], u), lerp(F[k + GW], F[k + GW + 1], u), v); };
    const hAt = (x, z) => samp(HF, x, z), cAt = (x, z) => samp(CF, x, z);

    // collision: merged runs of blocked cells
    const K = 2;
    for (let j = 0; j < GD - 1; j += K) {
      let run = -1;
      for (let i = 0; i <= GW; i += K) {
        const on = i < GW - 1 && CF[Math.min(GD - 1, j + 1) * GW + Math.min(GW - 1, i + 1)] > 0.8;
        if (on && run < 0) run = i;
        if (!on && run >= 0) { const x0 = -hw + run * CS, x1 = -hw + i * CS; room.solid((x0 + x1) / 2, 0, (j + 1) * CS, x1 - x0, 4, K * CS, 0, { walk: false }); run = -1; }
      }
    }

    // ---- dressing
    const J = defineJunk(room);
    const tint = () => { const t = R.range(0.72, 1.05); return [t, t * R.range(0.94, 1.02), t * R.range(0.9, 1.02), 1]; };
    const nearPier = (x, z, m = 0) => { const ax = Math.abs(x), dz = Math.abs(((z + 10) % 20) - 10); return (Math.abs(ax - NX) < 2.4 + m || Math.abs(ax - AX) < 2.0 + m) && dz < 2.4 + m; };
    const byH = J.towers.slice().sort((a, b) => a.h - b.h);
    const towerFor = (h) => { let best = byH[0], bd = 1e9; for (const t of byH) { const d = Math.abs(t.h - h) + R() * 1.5; if (d < bd) { bd = d; best = t; } } return best; };
    for (let z = 1.5; z < D; z += 2.9) for (let x = -hw + 1.5; x < hw; x += 2.9) {
      const px = x + R.range(-0.8, 0.8), pz = z + R.range(-0.8, 0.8), c = cAt(px, pz);
      if (c < 1.6 || nearPier(px, pz, 0.6)) continue;
      let h = hAt(px, pz) * R.range(0.7, 1.25);
      if (c > 4 && R() < 0.05) h = cap(px) * R.range(0.9, 1.2);
      if (h < 2.6) { room.put('jc' + R.int(0, J.clusters - 1), [px, 0, pz], R() * 6.28, R.range(1, 1.3), tint()); continue; }
      const t = towerFor(h), s = R.range(0.95, 1.25);
      room.put(t.name, [px, 0, pz], [R.range(-0.05, 0.05), R() * 6.28, R.range(-0.05, 0.05)], [s, clamp(h / t.h, 0.8, 1.25), s], tint());
    }
    // individual pieces lining the alleys
    const grad = (x, z) => { const e = 1; return [cAt(x + e, z) - cAt(x - e, z), cAt(x, z + e) - cAt(x, z - e)]; };
    let placed = 0;
    for (let i = 0; i < 90000 && placed < 7000; i++) {
      const x = R.range(-hw + 0.5, hw - 0.5), z = R.range(0.5, D - 0.5), c = cAt(x, z);
      if (c < -0.7 || c > 1.8 || nearPier(x, z)) continue;
      if (Math.hypot(x, z - 3) < 5) continue;
      const [gx, gz] = grad(x, z), face = Math.atan2(-gx, -gz);
      placed++;
      if (c < 0.2) { if (R() < 0.5) continue; const e = J.pick(R, (e) => e.small); room.put(e.name, [x, 0, z], R() * 6.28, R.range(0.9, 1.2), tint()); continue; }
      const e = J.pick(R, (e) => !e.small && e.key !== 'beam' && e.key !== 'ladder');
      const flat = e.key === 'frame' || e.key === 'mirror' || e.key === 'door' || e.key === 'shield' || e.key === 'wheel';
      room.put(e.name, [x, 0, z], [flat ? -0.25 : R.range(-0.06, 0.06), face + R.range(-0.6, 0.6), R.range(-0.05, 0.05)], R.range(0.95, 1.25), tint());
      if (!flat && /crate|trunk|drawers|table|desk|wardrobe|barrel|shelf/.test(e.key) && R() < 0.75) {
        let yy = e.h * 1.05;
        for (let k = 0, n = R.int(1, 3); k < n; k++) { const f = J.pick(R, (q) => q.f <= e.f + 0.1 && q.h < 1.1 && q.key !== 'papers'); room.put(f.name, [x + R.range(-0.1, 0.1), yy, z + R.range(-0.1, 0.1)], [R.range(-0.06, 0.06), R() * 6.28, R.range(-0.06, 0.06)], 1, tint()); yy += f.h * 0.97; if (!/crate|trunk|books|suitcase/.test(f.key)) break; }
      }
    }
    for (let i = 0; i < 700; i++) { const x = R.range(-hw, hw), z = R.range(8, D); const c = cAt(x, z); if (c < -0.5 && c > -2) room.put('j_papers', [x, 0, z], R() * 6.28, R.range(0.7, 1.2)); }

    // ---- landmarks
    // the bust with the tarnished diadem, in the central clearing
    {
      const x = -2, z = 132, q = room.at(x, z);
      place(q, [x, 0, z], 0.3, () => P.cabinet(q, 1.6, 1.3, 0.8, 'woodOld'));
      place(q, [x, 1.35, z], PI + 0.3, () => { P.bust(q, 'marble'); q.m('cloth', [0.7, 0.68, 0.62]); for (let i = 0; i < 9; i++) { const a = (i / 9) * PI * 1.5 + PI * 0.75; q.ball(Math.sin(a) * 0.1, 0.56 - (i % 2) * 0.07, Math.cos(a) * 0.1 - 0.01, 0.045, 6); } });
      room.solid(x, 0, z, 1.6, 1.35, 0.8, 0.3);
      const dia = room.mover((d) => { d.m('silver', 0.8); d.ring(0, 0, 0, 0.1, 0.008, 20, 4); for (let i = -3; i <= 3; i++) { const a = i * 0.3, hh = 0.07 - Math.abs(i) * 0.015; d.rod([Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1], [Math.sin(a) * 0.11, hh, Math.cos(a) * 0.11], 0.012, 0.002, 4); } d.m('glowSoft', [0.3, 0.45, 0.9]); d.ell(0, 0.03, 0.108, 0.015, 0.022, 0.01, 8); }, [x, 1.97, z], [0.15, PI + 0.3, 0]);
      let sp = 0;
      room.anim((dt, t) => { sp = Math.max(0, sp - dt * 0.5); dia.set([x, 1.97 + Math.sin(sp * PI) * 0.5, z], [0.15, PI + 0.3 + sp * 12.56, 0]); });
      room.fx.glow([x, 2.0, z], 0.5, [0.6, 0.7, 1], 0.25);
      room.lamp([x + 1, 4, z - 2], 8, 10, [0.75, 0.82, 1]);
      room.item({ id: 'diadem', kind: 'prop', position: [x, 2.0, z], radius: 0.5, reach: 4, prompt: '端详褪色的冠冕 | Examine the tarnished diadem', actions: { use: () => { sp = 1; S.audio('magic_chime', room.w([x, 2, z]), 0.5); S.say(['冠冕内侧刻着：“过人的聪明才智是人类最大的财富。”', 'Etched inside: "Wit beyond measure is man\'s greatest treasure."'], 5); } } });
    }
    // the tall black vanishing cabinet
    {
      const x = -36, z = 70, q = room.at(x, z);
      place(q, [x, 0, z], 1.98, () => { P.cabinet(q, 1.5, 2.8, 0.9, 'ebony'); q.m('ebony'); q.slab([[-0.8, 2.85], [0.8, 2.85], [0, 3.6]], -0.4, 0.45, { back: true }); q.m('gilt'); q.slab([[-0.5, 2.95], [0.5, 2.95], [0, 3.4]], 0.45, 0.47); for (const s of [-1, 1]) q.box(s * 0.74, 1.45, 0.46, 0.04, 2.7, 0.04); });
      room.solid(x, 0, z, 1.5, 2.8, 0.9, 1.98);
      room.lamp([x + 4, 5, z - 3], 16, 14, [1, 0.7, 0.45]);
      room.item({ id: 'cabinet', kind: 'container', position: [x + 0.7, 1.4, z - 0.3], radius: 1, reach: 4, state: { open: false, locked: true }, prompt: '敲敲消失柜 | Knock on the vanishing cabinet', actions: { use: () => { S.audio('knock', room.w([x, 1.4, z])); S.say(['柜子深处传来遥远街道的回声。', 'From deep inside comes the echo of a distant street.']); }, unlock: (c) => { c.item.state.locked = false; S.burst('poof', room.w([x, 1.5, z])); }, open: (c) => { c.item.state.open = true; S.burst('poof', room.w([x, 1.5, z])); c.item.actions.use(c); }, close: (c) => { c.item.state.open = false; } } });
    }
    // a stranded rowing boat and a fallen statue
    {
      const x = 42, z = 110, q = room.at(x, z);
      q.at([x, 0.1, z], [0.1, 0.7, 0.25], () => {
        q.m('wood2', [0.8, 0.7, 0.6]);
        q.surf(12, 6, (u, v) => { const t = u * 2 - 1, w = 0.9 * Math.sqrt(Math.max(0.02, 1 - t * t)), a = (v - 0.5) * PI; return [Math.sin(a) * w, 0.8 - Math.cos(a) * 0.75 * (0.4 + 0.6 * w / 0.9) + t * t * 0.3, t * 2.6]; }, { inside: [0, 1, 0] });
        q.m('woodOld'); for (const o of [-1, 0, 1]) q.box(0, 0.6, o, 1.5, 0.05, 0.25);
        q.rod([-1.5, 0.7, -1], [1.2, 0.9, 1.5], 0.03, 0.03, 5);
      });
      room.solid(x, 0, z, 1.8, 1, 5, 0.7);
      room.lamp([x - 2, 4, z - 3], 12, 14, [1, 0.75, 0.5]);
    }
    {
      const x = -4, z = 188, q = room.at(x, z);
      q.at([x, 0, z], [0, 0.6, 1.45], () => q.at([0, 0, 0], 0, () => P.bust(q, 'trim'), 9));
      room.solid(x - 2, 0, z + 1.5, 5, 2, 3, 0.6);
      place(q, [6, 0, 190], -0.5, () => { q.m('bronze'); q.rev([[2.2, 0], [2.3, 0.2], [1.8, 0.6], [1.4, 2.2], [1.2, 3.0], [0.6, 3.4], [0, 3.5]], { seg: 24 }); q.ring(0, 3.7, 0, 0.4, 0.12, 10, 5); });
      room.post(6, 0, 190, 2.3, 3.5);
    }
    // hanging cages and forgotten chandeliers over the main alley
    for (let i = 0; i < 10; i++) {
      const p = main[2 + (i % (main.length - 3))], x = p[0] + R.range(-10, 10), z = p[1] + R.range(-6, 6), y = R.range(17, 24), q = room.at(x, z);
      q.m('iron'); q.rod([x, y, z], [x, H - 2, z], 0.03, 0.03, 3);
      if (i % 2) place(q, [x, y - 2, z], i, () => P.birdcage(q, 0.8, 2.0)); else place(q, [x, y - 2.2, z], i, () => P.chandelier(q, 1.7, 12, 0.2, 'iron'));
    }
    // stray lanterns left burning along the alleys
    room.proto('jlamp', (q) => { q.m('iron'); q.rod([0, 0, 0], [0, 2.6, 0], 0.03, 0.025, 5); q.rod([0, 2.6, 0], [0.4, 2.6, 0], 0.02, 0.02, 4); q.at([0.4, 2.05, 0], 0, () => P.lantern(q, [0.7, 0.36, 0.13], 1.1)); }, { dist: 120, cast: false });
    let nl = 0;
    for (const [ax, az, bx, bz, w] of paths) {
      if (R() < 0.55 || nl > 60) continue;
      const t = R(), dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), s = R.sign(), x = ax + dx * t - (dz / L) * s * (w - 0.2), z = az + dz * t + (dx / L) * s * (w - 0.2);
      if (z < 8 || nearPier(x, z) || plazas.some(([px, pz, r]) => Math.hypot(x - px, z - pz) < r + 1)) continue;
      room.put('jlamp', [x, 0, z], R() * 6); nl++;
      room.fx.glow([x, 2.25, z], 1.2, [1, 0.6, 0.3], 0.2);
      room.lamp([x, 2.6, z], 16, 14, [1, 0.6, 0.3], { flicker: 0.1 });
    }
    // entrance braziers
    for (const s of [-1, 1]) { const f = place(g, [s * 4.5, 0, 3], 0, () => P.brazier(g, 1.1)); room.post(s * 4.5, 0, 3, 0.5, 1.3, { walk: false }); flameItem(room, 'brazier' + s, f, () => { fire(room, f, 0.7, 1.0, 4, 4); }, { light: { p: [s * 4.5, 2.5, 3.5], i: 20, r: 16 } }); }

    // ---- searchable trunks and loose finds
    const finds = [['一叠五十年前的情书。', 'A bundle of love letters fifty years old.'], ['一只再也找不到另一只的袜子。', 'A single sock whose twin is long gone.'], ['半瓶凝固的欢欣剂。', 'Half a bottle of congealed cheering draught.'], ['一张画着密道的旧地图。', 'An old map marked with a secret passage.'], ['生锈的奖杯，名字已被磨去。', 'A tarnished cup, its name worn away.']];
    room.proto('jfind', (q) => { P.chest(q, 1.1, 0.65, 0.65, 'polish'); });
    const spots = [[5.5, 6], [-2.6, 40], [2.6, 84], [4.5, 131], [-35, 63.5], [37, 105], [-50, 152], [2, 180]];
    spots.forEach(([x, z], i) => {
      // nudge into the open
      for (let k = 0; k < 20 && cAt(x, z) > -0.8; k++) { const [gx, gz] = grad(x, z), l = Math.hypot(gx, gz) || 1; x -= gx / l; z -= gz / l; }
      const yaw = R() * 6; room.put('jfind', [x, 0, z], yaw); room.solid(x, 0, z, 1.1, 0.65, 0.65, yaw);
      const open = (c) => { c.item.state.open = true; c.item.state.locked = false; S.audio('door_open', room.w([x, 0.5, z]), 0.4); S.burst('sparkle', room.w([x, 0.8, z])); S.say(finds[i % finds.length]); };
      room.item({ id: 'trunk' + i, kind: 'container', position: [x, 0.6, z], radius: 0.7, state: { open: false, locked: i % 2 === 1 }, prompt: '翻找旧箱子 | Rummage in the old trunk', actions: { use: open, open, unlock: (c) => { c.item.state.locked = false; }, close: (c) => { c.item.state.open = false; } } });
    });
    const loose = ['j_books', 'j_cauldron', 'j_chair', 'j_cage', 'j_helm', 'j_suitcase', 'j_crate', 'j_urn2'];
    for (let i = 0; i < 16; i++) {
      const p = main[1 + (i % 8)], x = p[0] + (i % 2 ? 2.6 : -2.6), z = p[1] + (i >> 3) * 5 + 2;
      if (cAt(x, z) > -0.5) continue;
      movable(room, 'find' + i, loose[i % loose.length], [x, 0, z], { kind: i % 8 === 0 ? 'book' : 'prop', yaw: i, lift: 0.3, radius: 0.5, prompt: '拨弄杂物 | Poke the junk', use: (o) => o.toss(3) });
    }
    motes(room, [-20, 1, 5], [20, 20, 195], 300, [1, 0.95, 0.85], 0.6, false, 0.02);
  },
};
