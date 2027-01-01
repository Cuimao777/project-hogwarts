// Fireside refuge: panelled walls, a great stone hearth, deep armchairs, rain on the windows.
import { entrance, shellCols, walls, fire, place, hangChandelier, standCandelabra, tableCandle, motes, movable, P, floor, onWall, PI, m4 } from '../common.js';
import { glazing, surround, cornice, panel, wall } from '../arch.js';

export default {
  id: 'ror_fireside_lounge', short: 'lounge', name: 'Fireside Refuge', zh: '炉边避风处', desc: 'A warm panelled refuge around a great hearth.',
  spill: [1, 0.55, 0.25], ev: -0.7, view: { pos: [3.6, 1.6, 4.2], at: [-0.8, 1.3, 12.5], fov: 70 },
  views: [{ pos: [0.5, 1.7, 1.2], at: [-0.3, 1.6, 12] }, { pos: [3, 1.7, 10], at: [-0.5, 1.8, 0] }, { pos: [0.8, 1.3, 10.6], at: [0, 1.0, 14] }],
  build(room) {
    const { R, W, D, H } = room, g = room.g, hw = W / 2;
    const CH = 5.2; // ceiling
    room.light = { min: [-hw, 0, 0], max: [hw, CH, D], ambTop: [0.016, 0.012, 0.010], ambBot: [0.022, 0.014, 0.009], fog: { col: [0.02, 0.012, 0.008], density: 0.01, max: 0.4 }, contrast: 1.15, pivot: 0.02,
      aoRadius: 1.6, aoStrength: 0.8, cell: 1.5, envWin: [0.10, 0.13, 0.2], envLamp: [1.2, 0.6, 0.25], fill: { dir: [0.2, 0.5, 0.8], col: [0.05, 0.03, 0.015] }, gain: 1.0 };
    shellCols(room, -hw, hw, 0, D, CH);

    // ---- shell
    g.m('planks'); floor(g, -hw, 0, hw, D, 0, 2);
    const win = (x) => ({ x, y: 1.1, w: 1.5, h: 2.9, pointed: 0.7, depth: 0.5, splay: 0.12, revealMat: 'trim', fill: (g, q) => { glazing(g, q, [0.018, 0.026, 0.05], { bars: 2, barMat: 'iron', t: 0.04, rowH: 0.8 }); g.m('trim'); surround(g, q, 0.16, { closed: true }); } });
    const dado = (g, len, holes) => {
      // wainscot between openings
      const cuts = holes.filter((q) => q.y < 1.3).map((q) => [q.x - q.w / 2 - 0.2, q.x + q.w / 2 + 0.2]).sort((a, b) => a[0] - b[0]);
      let x = -len / 2;
      for (const [a, b] of [...cuts, [len / 2, len / 2]]) {
        if (a - x > 0.2) {
          g.m('panel'); const n = Math.max(1, Math.round((a - x) / 0.8));
          g.quad([x, 0, 0.03], [a, 0, 0.03], [a, 1.0, 0.03], [x, 1.0, 0.03], [[0, 0], [n * 0.8, 0], [n * 0.8, 0.8], [0, 0.8]]);
          g.m('woodDarkH'); g.cbox((x + a) / 2, 1.02, 0.05, a - x, 0.06, 0.1, 0.015); g.cbox((x + a) / 2, 0.07, 0.05, a - x, 0.14, 0.08, 0.01);
        }
        x = Math.max(x, b);
      }
      g.m('woodDarkH'); cornice(g, -len / 2, len / 2, CH - 0.35, 0.3);
    };
    const W4 = walls(room, g, 'damask', (k) => (k === 'back' ? [] : [win(-3.2), win(3.2)]), { h: CH, o: { step: 2, after: (g, k, len, hs) => dado(g, len, hs) } });
    g.m('damask');
    entrance(room, g, { h: CH, mat: 'damask', o: { step: 2 }, depth: 0.22 });
    onWall(g, 0, 0, 0, 0, 1, () => dado(g, W, [{ x: 0, y: 0, w: 3.4 }]));
    recolor(g, room.mats.damask, [0.40, 0.17, 0.13]);

    // ceiling with beams
    g.m('planks', 0.45); floor(g, -hw, 0, hw, D, CH, 3, true);
    g.m('woodDark');
    for (let i = 0; i <= 7; i++) { const z = 1 + i * 2; if (z < D) g.cbox(0, CH - 0.16, z, W, 0.32, 0.26, 0.03, { grain: true }); }
    for (const x of [-4, 0, 4]) g.cbox(x, CH - 0.3, D / 2, 0.34, 0.4, D, 0.04);
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = 1 + i * 2; if (i === 1 || i === 2 || i > 3 && i < 6) continue; g.m('woodDark'); g.bar([s * hw, CH - 1.2, z], [s * (hw - 0.9), CH - 0.3, z], 0.16, 0.18, 0.02); }

    // ---- hearth on the back wall
    const hz = D;
    g.push(m4.compose([0, 0, hz], PI));
    hearth(g, CH);
    g.pop();
    room.solid(-1.75, 0, hz - 0.6, 1.1, 3, 1.2); room.solid(1.75, 0, hz - 0.6, 1.1, 3, 1.2); room.solid(0, 0, hz - 0.3, 2.6, 2, 0.9);
    const fp = [0, 0.25, hz - 0.62];
    // logs
    for (let i = 0; i < 6; i++) { g.m('woodOld', [0.2, 0.16, 0.14]); const a = (i - 2.5) * 0.3, y = 0.25 + (i >> 1) * 0.1, l = 0.55 - (i >> 1) * 0.08; g.rod([fp[0] - l, y, fp[2] + a * 0.35], [fp[0] + l, y + 0.04, fp[2] - a * 0.3], 0.07, 0.06, 8, true); }
    g.m('rubble', 0.25); g.ell(0, 0.11, fp[2], 0.85, 0.08, 0.36, 16);
    for (let i = 0; i < 90; i++) { const a = R() * 6.28, r = Math.sqrt(R()); g.m(R() < 0.7 ? 'ember' : 'black', [R.range(0.25, 0.8) * (1.2 - r * 0.7), R.range(0.05, 0.16), 0.01]); g.ell(Math.cos(a) * r * 0.7, 0.17 + (1 - r) * 0.04, fp[2] + Math.sin(a) * r * 0.28, 0.04, 0.025, 0.035, 5); }
    g.m('iron'); for (const s of [-1, 1]) { g.box(s * 0.55, 0.4, fp[2] - 0.3, 0.05, 0.5, 0.05); g.m('brass'); g.ball(s * 0.55, 0.68, fp[2] - 0.3, 0.06, 8); g.m('iron'); }
    const fireFx = room.mover((f) => { const save = room.fx; room.fx = f; fire(room, [0, 0, 0], 1.3, 1.35, 2.4, 6); fire(room, [0.4, 0, 0.05], 0.8, 1.0, 2.0, 3); fire(room, [-0.4, 0, 0], 0.8, 1.05, 2.0, 3); for (let i = 0; i < 14; i++) f.mote([R.range(-0.5, 0.5), R.range(0.6, 1.5), 0], 0.012, [1, 0.5, 0.15], 8, 0.25); room.fx = save; }, [0, 0.22, fp[2]], 0, { fx: true, pad: 3 });
    room.fires = [fp];
    const fl = { p: room.w([0, 1.0, hz - 1.9]), r: 16, c: [1, 0.48, 0.18], i: 26 };
    const fl2 = { p: room.w([0, 0.8, hz - 0.7]), r: 3.5, c: [1, 0.42, 0.14], i: 4 };
    room.dyn.push(fl, fl2);
    let heat = 1, heatT = 1, flare = 0;
    room.anim((dt, t) => {
      heat = dt ? heat + (heatT - heat) * Math.min(1, dt * 2) : heat; flare = Math.max(0, flare - dt * 0.8);
      const n = 0.86 + 0.08 * Math.sin(t * 7.1) + 0.06 * Math.sin(t * 12.7 + 1) + 0.05 * Math.sin(t * 3.3);
      const k = heat * (1 + flare);
      fl.i = 26 * n * k; fl2.i = 4 * n * k;
      fl.p[0] = room.w([Math.sin(t * 5) * 0.08, 0, 0])[0];
      fireFx.set([0, 0.22, fp[2]], 0, [0.6 + 0.4 * Math.min(1.3, k) + 0.001, Math.max(0.01, k), 1]);
    });
    room.lamp([0, 2.5, hz - 5], 2.5, 14, [1, 0.55, 0.28]); // bounce
    room.item({ id: 'hearth', kind: 'torch', position: [0, 0.8, hz - 1.0], radius: 1.0, state: { lit: true }, tags: ['fire', 'hearth'], prompt: (it) => (it.state.lit ? '拨旺炉火 | Stoke the fire' : '点燃炉火 | Light the fire'),
      actions: { use: (c) => { heatT = 1; c.item.state.lit = true; flare = 0.8; room.env.S.audio('fire', room.w(fp), 0.8); room.env.S.burst('embers', room.w(fp)); }, ignite: (c) => { heatT = 1; flare = 0.6; c.item.state.lit = true; }, extinguish: (c) => { heatT = 0.08; c.item.state.lit = false; } } });

    // mantel dressing
    const my = 2.62, mz = hz - 1.25;
    for (const s of [-1, 1]) { tableCandle(room, g, [s * 1.7, my, mz], { i: 2, h: 0.3 }); tableCandle(room, g, [s * 1.45, my, mz + 0.05], { i: 0, h: 0.2 }); }
    place(g, [-0.9, my, mz], 0.4, () => P.vase(g, 0.36, [0.25, 0.35, 0.5]));
    place(g, [0.95, my, mz], 0, () => P.goblet(g, 'gold', 1.6));
    place(g, [0, my, mz], PI, () => { g.m('polish'); g.cbox(0, 0.2, 0, 0.4, 0.4, 0.18, 0.02); g.at([0, 0.4, 0], [PI / 2, 0, 0], () => g.cyl(0, -0.09, 0, 0.2, 0.2, 0.18, 16, { capBottom: true })); g.m('ceramic', [0.8, 0.75, 0.6]); g.at([0, 0.36, 0.09], [PI / 2, 0, 0], () => g.cyl(0, 0, 0, 0.13, 0.13, 0.01, 16)); });
    // overmantel tapestry
    g.push(m4.compose([0, 4.75, hz - 0.72], PI));
    g.m('rug'); g.surf(12, 6, (u, v) => [(u - 0.5) * 2.6, -v * 1.7, 0.03 + 0.01 * Math.sin(u * 30)], { dir: [0, 0, 1], uv: (u, v) => [v * 0.99 + 0.005, u * 0.99 + 0.005] });
    g.m('brass'); g.rod([-1.45, 0.02, 0.05], [1.45, 0.02, 0.05], 0.02, 0.02, 6, true);
    g.pop();
    // log basket
    place(g, [2.9, 0, hz - 0.6], 0.3, () => { for (let i = 0; i < 9; i++) { const r = i < 4 ? 0 : i < 7 ? 1 : 2, c = i < 4 ? i - 1.5 : i < 7 ? i - 5 : i - 7.5; g.m('woodOld', [0.8, 0.7, 0.6]); g.rod([c * 0.17, 0.09 + r * 0.15, -0.35], [c * 0.17, 0.09 + r * 0.15, 0.35], 0.085, 0.08, 7, true); } });
    room.post(2.9, 0, hz - 0.6, 0.4, 0.6, { walk: false });

    // ---- seating circle
    const cz = hz - 4.6;
    g.at([0, 0, cz], PI / 2, () => P.rug(g, 5.2, 6.4));
    const sofa = (x, z, yaw, col, w, kind = 'sofa') => {
      place(g, [x, 0, z], yaw, () => P.armchair(g, col, w, 'velvet', w < 1.2));
      room.solid(x, 0, z, w, 0.8, 0.85, yaw, { walk: false });
      const n = w > 1.2 ? 2 : 1; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.8; room.seat(x + Math.cos(yaw) * o, z - Math.sin(yaw) * o, yaw, kind); }
    };
    const face = (x, z, tx = 0, tz = cz + 0.6) => Math.atan2(tx - x, tz - z);
    sofa(-2.5, cz + 0.2, face(-2.5, cz + 0.2), [0.50, 0.13, 0.10], 2.1);
    sofa(2.5, cz + 0.2, face(2.5, cz + 0.2), [0.50, 0.13, 0.10], 2.1);
    sofa(-1.5, cz - 2.2, face(-1.5, cz - 2.2, -0.3, hz), [0.20, 0.30, 0.22], 1.0, 'chair');
    sofa(1.6, cz - 2.1, face(1.6, cz - 2.1, 0.3, hz), [0.55, 0.40, 0.22], 1.0, 'chair');
    // scatter cushions & throw
    for (const [x, z, c] of [[-2.75, cz + 0.9, 3], [-2.6, cz - 0.5, 5], [2.7, cz + 0.8, 2], [2.65, cz - 0.4, 3]]) place(g, [x, 0.68, z], [1.2, face(x, z), 0.2], () => { g.m('damask', P.CLOTHC[c].map((v) => Math.min(1, v * 1.5))); P.cushion(g, 0, -0.08, 0, 0.45, 0.16, 0.45, 1); });
    // low table with tea
    place(g, [0, 0, cz + 0.3], 0, () => P.table(g, 1.3, 0.8, 0.45, 'polish'));
    room.solid(0, 0, cz + 0.3, 1.3, 0.45, 0.8, 0, { walk: false });
    const ty = 0.45, tz = cz + 0.3;
    g.m('brass'); g.cyl(0.1, ty, tz, 0.26, 0.28, 0.015, 20);
    place(g, [0.1, ty + 0.015, tz], 0.5, () => teapot(g));
    for (const [x, z] of [[-0.08, 0.14], [0.3, -0.1], [0.28, 0.15]]) { g.m('ceramic', [0.85, 0.82, 0.75]); g.rev([[0, 0], [0.06, 0.005], [0.065, 0.012], [0.03, 0.012], [0.04, 0.06], [0.036, 0.06], [0, 0.02]], { seg: 12, x, y: ty + 0.015, z: tz + z }); }
    place(g, [-0.42, ty, tz - 0.1], 0.3, () => P.bookStack(g, R, 3));
    place(g, [-0.4, ty, tz + 0.22], 0, () => { g.m('ceramic', [0.7, 0.7, 0.65]); g.rev([[0, 0], [0.1, 0], [0.14, 0.02], [0, 0.01]], { seg: 14 }); g.m('paint', [0.6, 0.35, 0.15]); for (let i = 0; i < 5; i++) g.ell(Math.cos(i * 1.3) * 0.06, 0.035 + (i === 4 ? 0.03 : 0), Math.sin(i * 1.3) * 0.06, 0.04, 0.025, 0.04, 8); });
    room.item({ id: 'tea', kind: 'prop', position: [0.1, 0.6, tz], radius: 0.4, prompt: '斟一杯热茶 | Pour a cup of tea', actions: { use: () => { room.env.S.toast('一杯热气腾腾的红茶', 'A steaming cup of tea'); room.env.S.audio('magic_chime', room.w([0, 0.6, tz]), 0.3); } } });
    for (let i = 0; i < 6; i++) room.fx.mote([0.1 + R.range(-0.03, 0.03), ty + 0.3 + i * 0.05, tz], 0.05, [0.8, 0.75, 0.7], 0.25, 0.06);

    // floor cushions (movable)
    for (let k = 0; k < 3; k++) room.proto('lcush' + k, (q) => { q.m('velvet', P.CLOTHC[[3, 6, 4][k]]); P.cushion(q, 0, 0, 0, 0.7, 0.2, 0.7, 1); });
    [[-1.5, cz + 1.8], [1.5, cz + 1.8], [-3.6, cz + 2.2]].forEach(([x, z], k) => movable(room, 'cushion' + k, 'lcush' + k, [x, 0.01, z], { yaw: k, lift: 0.1, prompt: '拍松靠垫 | Fluff cushion', use: (o) => o.toss(2.5) }));

    // ---- bookcases flanking the hearth and along walls
    for (const s of [-1, 1]) {
      place(g, [s * 5.4, 0, D - 0.02], PI, () => P.bookcase(g, R, 3.6, 3.1, { real: 2, d: 0.38 }));
      room.solid(s * 5.4, 0, D - 0.2, 3.6, 3.1, 0.4);
      place(g, [s * 5.0, 3.24, D - 0.2], 0, () => P.vase(g, 0.45, s > 0 ? [0.6, 0.5, 0.35] : [0.3, 0.4, 0.45], 'ceramic', s > 0 ? 1 : 0));
      place(g, [s * 6.2, 3.24, D - 0.2], 0.2, () => P.bookStack(g, R, 3));
      place(g, [s * (hw - 0.02), 0, D / 2], -s * PI / 2, () => P.bookcase(g, R, 3.0, 2.6, { real: 2, d: 0.38 }));
      room.solid(s * (hw - 0.2), 0, D / 2, 0.4, 2.6, 3.0);
    }
    place(g, [-6.6, 0, 11.6], 0.5, () => P.globe(g, 0.32)); room.post(-6.6, 0, 11.6, 0.4, 1.2);
    place(g, [6.9, 0, 12.6], -PI / 2 - 0.5, () => P.grandfatherClock(g)); room.post(6.9, 0, 12.6, 0.35, 2.2);

    // ---- window seats, curtains, moonlight
    for (const k of ['left', 'right']) for (const q of W4[k].holes) {
      const S = W4[k];
      g.push(S.M);
      g.m('woodDark'); g.cbox(q.x, 0.22, 0.3, 2.0, 0.44, 0.6, 0.02); g.m('velvet', [0.5, 0.12, 0.1]); P.soft(g, q.x, 0.5, 0.3, 1.95, 0.14, 0.58, 0.3);
      for (const s of [-1, 1]) { g.at([q.x + s * 0.7, 0.75, 0.2], [1.3, 0, s * 0.3], () => { g.m('velvet', P.CLOTHC[R.int(1, 6)]); P.cushion(g, 0, -0.07, 0, 0.42, 0.14, 0.42, 1); }); }
      for (const s of [-1, 1]) { g.push(m4.compose([q.x + s * 1.05, 4.35, 0.22])); g.m('velvet2', [0.42, 0.07, 0.06]); P.drape(g, 0.75, 4.3, { tie: 0.68, side: s, amp: 0.06, folds: 5, nv: 12 }); g.pop(); }
      g.push(m4.compose([q.x, 4.5, 0.3])); g.m('velvet2', [0.42, 0.07, 0.06]); P.drape(g, 3.0, 0.4, { amp: 0.04, folds: 12, nv: 2 }); g.pop();
      g.m('brass'); g.rod([q.x - 1.6, 4.52, 0.3], [q.x + 1.6, 4.52, 0.3], 0.025, 0.025, 6, true);
      g.pop();
      const c = S.at([q.x, 0, 0.3]); room.solid(c[0], 0, c[2], 0.6, 0.55, 2.0, 0, { walk: false }); room.seat(c[0], c[2], Math.atan2(S.n[0], S.n[2]), 'bench', 0.55);
      room.lamp(S.at([q.x, 2.6, 0.8]), 3, 7, [0.45, 0.58, 1.0]);
      const a = S.at([q.x - 0.6, 3.6, 0]), b = S.at([q.x + 0.6, 3.6, 0]), dir = [S.n[0] * 3.2, -3.4, 0.8];
      room.fx.shaft(a, b, [a[0] + dir[0], 0.1, a[2] + dir[2]], [b[0] + dir[0], 0.1, b[2] + dir[2]], [0.4, 0.55, 1], 0.025);
      const a2 = S.at([q.x, 3.8, 0]), b2 = S.at([q.x, 1.4, 0]);
      room.fx.shaft(a2, b2, [a2[0] + dir[0], 0.3, a2[2] + dir[2]], [b2[0] + dir[0] * 0.4, 0.05, b2[2] + 0.3], [0.4, 0.55, 1], 0.02);
    }

    // ---- near the door: writing desk and chess table
    place(g, [-5.2, 0, 0.5], 0, () => P.table(g, 1.8, 0.8, 0.78, 'woodDark')); room.solid(-5.2, 0, 0.5, 1.8, 0.8, 0.8);
    place(g, [-5.2, 0, 1.25], PI + 0.2, () => P.chair(g, 'woodDark', [0.5, 0.1, 0.08])); room.seat(-5.2, 1.25, PI);
    place(g, [-5.1, 0.78, 0.55], 0.1, () => P.openBook(g, 1)); place(g, [-5.8, 0.78, 0.4], 0.5, () => P.bookStack(g, R, 4)); place(g, [-4.6, 0.78, 0.7], 1.2, () => P.scroll(g));
    tableCandle(room, g, [-4.55, 0.78, 0.3], { i: 4, r: 6 });
    place(g, [5.3, 0, 2.6], 0, () => { P.roundTable(g, 0.5, 0.7); chess(g, 0.7); });
    room.post(5.3, 0, 2.6, 0.5, 0.75);
    for (const s of [-1, 1]) { place(g, [5.3 + s * 0.85, 0, 2.6], -s * PI / 2, () => P.chair(g, 'wood', [0.15, 0.2, 0.4])); room.seat(5.3 + s * 0.85, 2.6, -s * PI / 2); }
    standCandelabra(room, g, [6.9, 0, 0.9], { i: 7 }); standCandelabra(room, g, [-3.2, 0, 0.6], { i: 6 });
    standCandelabra(room, g, [-3.3, 0, hz - 1.0], { i: 5 });
    place(g, [3.6, 0, 0.45], 0, () => P.chest(g, 1.1, 0.6, 0.55)); room.solid(3.6, 0, 0.45, 1.1, 0.6, 0.55, 0, { walk: false });
    // side tables by the sofas
    for (const s of [-1, 1]) { place(g, [s * 2.9, 0, cz - 1.6], 0, () => P.roundTable(g, 0.3, 0.6)); tableCandle(room, g, [s * 2.9, 0.6, cz - 1.6], { i: 3 }); place(g, [s * 2.9 + 0.1, 0.6, cz - 1.5], 1, () => P.book(g, 0.14, 0.04, 0.2, P.BOOKC[2])); room.post(s * 2.9, 0, cz - 1.6, 0.3, 0.6, { walk: false }); }
    g.at([0, 0, 2.6], 0, () => P.rug(g, 2.2, 3.6, [0.8, 0.85, 1.0]));

    hangChandelier(room, g, [0, 3.7, cz - 0.5], 0.8, 10, CH - 3.7 - 1.0, { i: 6, rad: 10, mat: 'brass' });
    hangChandelier(room, g, [0, 3.9, 3.6], 0.55, 6, 0.6, { i: 5, rad: 8, mat: 'brass' });

    // small lanterns along the beams
    for (let i = 0; i < 16; i += 1) { if (i % 4 > 1) continue; const x = -7 + i * 0.93, z = i % 2 ? 5 : 11, y = CH - 0.9 - 0.3 * Math.sin(i * 1.7); if (Math.abs(x) < 1.5) continue; g.m('iron'); g.rod([x, y + 0.4, z], [x, CH - 0.3, z], 0.006, 0.006, 3); place(g, [x, y, z], i, () => P.lantern(g, [0.5, 0.26, 0.1], 0.8)); room.fx.glow([x, y + 0.15, z], 0.5, [1, 0.55, 0.25], 0.25); }
    // a second, quieter nook by the west window and a reading corner opposite
    g.at([-5.6, 0, 4.2], 0, () => P.rug(g, 2.6, 3.4, [0.7, 0.8, 0.9]));
    sofa(-5.4, 5.6, face(-5.4, 5.6, -3, 8), [0.22, 0.26, 0.42], 1.0, 'chair');
    place(g, [-4.5, 0, 6.3], 0, () => P.roundTable(g, 0.32, 0.62)); tableCandle(room, g, [-4.5, 0.62, 6.3], { i: 3 }); room.post(-4.5, 0, 6.3, 0.3, 0.6, { walk: false });
    place(g, [5.6, 0, 7.2], -PI / 2, () => { P.table(g, 1.6, 0.8, 0.76, 'wood'); g.at([0.2, 0.76, 0], 0.3, () => P.openBook(g, 1)); g.at([-0.5, 0.76, 0.1], 1, () => P.bookStack(g, R, 5)); });
    room.solid(5.6, 0, 7.2, 0.8, 0.78, 1.6); tableCandle(room, g, [5.7, 0.76, 6.7], { i: 3.5 });
    place(g, [4.8, 0, 7.3], PI / 2 + 0.3, () => P.chair(g, 'wood', [0.5, 0.12, 0.1])); room.seat(4.8, 7.3, PI / 2);
    motes(room, [-6, 0.5, 2], [6, 4, 13], 50, [1, 0.7, 0.4], 0.6);
    room.spawns.push({ pos: room.w([0, 0, 2.2]), yaw: room.yaw });
  },
};

export function recolor(g, mat, c) {
  const v = ((c[0] * 255) | (c[1] * 255) << 8 | (c[2] * 255) << 16 | 255 << 24) >>> 0;
  for (let i = 0; i < g.vcount; i++) if (g.vmat[i] === mat && g.u32[i * 16 + 10] === 0xffffffff) g.u32[i * 16 + 10] = v;
}

function hearth(g, CH) {
  // built facing +Z, back on z=0
  const ow = 2.5, oh = 1.9, d = 1.2;
  g.m('stoneWarm', 0.6);
  g.push(m4.compose([0, 0, d]));
  const [q] = wall(g, 4.6, 2.4, [{ x: 0, y: 0, w: ow, h: oh, pointed: 0, depth: d - 0.08, revealMat: 'soot' }], { step: 1, seg: 16 });
  g.m('trim', 0.6); surround(g, q, 0.28);
  g.pop();
  g.m('stoneWarm', 0.6);
  for (const s of [-1, 1]) g.box(s * 2.29, 1.2, d / 2, 0.02, 2.4, d);
  // chimney breast
  g.box(0, (2.4 + CH) / 2, 0.35, 3.6, CH - 2.4, 0.7);
  g.m('trim', 0.6);
  g.cbox(0, 2.42, d / 2 + 0.08, 4.9, 0.14, d + 0.2, 0.03); g.cbox(0, 2.55, d / 2 + 0.12, 5.1, 0.14, d + 0.3, 0.03);
  g.cbox(0, 0.06, d / 2 + 0.4, 5.0, 0.12, d + 0.8, 0.02);
  for (const s of [-1, 1]) { g.m('trim', 0.6); g.rev([[0.16, 0.12], [0.16, 0.3], [0.11, 0.4], [0.1, 2.0], [0.15, 2.2], [0.17, 2.35]], { seg: 12, x: s * 1.95, z: d + 0.08 }); }
  // sooty back
  g.m('soot'); g.push(m4.compose([0, 0, 0.08])); panel(g, -ow / 2, 0, ow / 2, oh + 0.2, 0); g.pop();
}
function teapot(g) {
  g.m('ceramic', [0.8, 0.78, 0.72]);
  g.rev([[0, 0], [0.05, 0], [0.09, 0.04], [0.095, 0.08], [0.07, 0.13], [0.04, 0.14], [0.045, 0.145], [0.02, 0.165], [0.012, 0.18], [0, 0.185]], { seg: 16, crease: 60 });
  g.pipe([[0.08, 0.06, 0], [0.12, 0.08, 0], [0.14, 0.13, 0]], (t) => 0.02 - t * 0.01, 6);
  g.pipe([[-0.08, 0.11, 0], [-0.13, 0.11, 0], [-0.135, 0.07, 0], [-0.085, 0.04, 0]], 0.008, 6);
  g.m('ceramic', [0.2, 0.3, 0.55]); g.rev([[0.0955, 0.07], [0.0955, 0.085]], { seg: 16 });
}
function chess(g, y) {
  g.m('ebony'); g.cbox(0, y + 0.015, 0, 0.5, 0.03, 0.5, 0.005);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.m('paint', (i + j) % 2 ? [0.75, 0.68, 0.55] : [0.12, 0.08, 0.06]); const s = 0.055, x = (i - 4) * s, z = (j - 4) * s; g.quad([x, y + 0.031, z + s], [x + s, y + 0.031, z + s], [x + s, y + 0.031, z], [x, y + 0.031, z]); }
  for (let i = 0; i < 20; i++) { const w = i < 10, a = (i * 7) % 8, b = w ? (i * 3) % 4 : 4 + ((i * 5) % 4); g.m('ceramic', w ? [0.85, 0.8, 0.7] : [0.08, 0.07, 0.07]); const h = 0.04 + (i % 4) * 0.012; g.lathe([[0.016, 0], [0.008, h * 0.5], [0.012, h * 0.8], [0, h]], { seg: 6, x: (a - 3.5) * 0.055, y: y + 0.03, z: (b - 3.5) * 0.055 }); }
}
