// Chamber of stars: an open rotunda adrift beneath its own firmament, ringed by floating brass instruments.
import { entrance, flames, place, tableCandle, motes, movable, P, PI, v3, damp } from '../common.js';
import { pier, rib, balustrade } from '../arch.js';
import { bezier, Geo } from '../../kit/geo.js';
import { rng, noise2 } from '../../../../engine/math.js';

const TAU = PI * 2;

export default {
  id: 'ror_star_chamber', short: 'stars', name: 'Chamber of Stars', zh: '观星室', desc: 'An open rotunda adrift beneath a private firmament, among floating brass instruments.',
  spill: [0.5, 0.62, 1.0], ev: -0.9, view: { pos: [2.5, 2.3, 12.5], at: [-2, 10, 42], fov: 78 },
  views: [{ pos: [-14, 3, 22], at: [4, 8, 36] }, { pos: [10, 7, 46], at: [-2, 5, 26] }, { pos: [0, 3.5, 30], at: [0, 3, 0] }],
  build(room) {
    const { R, ctx } = room, S = room.env.S, sky = room.env.sky;
    const g = room.geo('main');
    const CZ = 32, RAD = 22;
    sky.bake();
    // planet sits ahead and to one side; local -> world
    const pd = v3.norm(room.wdir([-0.75, 0.5, 0.6])); sky.U.set([pd[0], pd[1], pd[2], 0], 4); sky.flush();
    const keyDir = v3.norm([-0.5, 0.75, 0.45]);
    room.light = {
      min: [-30, -6, -2], max: [30, 40, 62],
      key: { dir: keyDir, col: [0.30, 0.38, 0.62], size: 2048, outside: 1 },
      ambTop: [0.018, 0.024, 0.045], ambBot: [0.008, 0.009, 0.016], fill: { dir: [0.6, 0.3, -0.5], col: [0.02, 0.025, 0.04] },
      fog: { col: [0.008, 0.011, 0.024], density: 0.0015, max: 0.3 },
      roof: false, aoRadius: 0.01, aoStrength: 0, cell: 5, envWin: [0.25, 0.32, 0.6], envLamp: [1.2, 0.75, 0.35], refl: 1.4, contrast: 1.05, pivot: 0.02,
    };

    // ---- firmament and mirror floor
    const dome = new Geo({ sky: sky.mat }, 2048); dome.m('sky'); dome.user(0, 0);
    dome.surf(32, 16, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI; return [Math.cos(a) * Math.cos(b) * 180, Math.sin(b) * 180, CZ + Math.sin(a) * Math.cos(b) * 180]; }, { inside: [0, 0, CZ], inward: true });
    const fl = new Geo({ f: sky.floor, c: sky.chart }, 2048); fl.user(1, 0);
    const disc = (r0, r1, y, n = 72, fit) => fl.surf(n, 4, (u, v) => { const a = u * TAU, r = r0 + (r1 - r0) * v; return [Math.cos(a) * r, y, CZ + Math.sin(a) * r]; }, { dir: [0, 1, 0], uv: (u, v) => { const a = u * TAU, r = r0 + (r1 - r0) * v; return fit ? [0.5 + (Math.cos(a) * r) / fit / 2, 0.5 + (Math.sin(a) * r) / fit / 2] : [Math.cos(a) * r, Math.sin(a) * r]; } });
    fl.m('f'); disc(9, RAD, 0);
    fl.quad([-2.5, 0, 0], [-2.5, 0, CZ - RAD + 1], [2.5, 0, CZ - RAD + 1], [2.5, 0, 0]);
    fl.m('c'); disc(0.01, 8, 0.9, 64, 8.1);
    room.after = [(common) => {
      const bindGroup = sky.bind(room.rig);
      room.batches.push(ctx.scene.add(dome, { ...common, bindGroup, name: 'ench_firmament', matrix: room.M, noCull: true }));
      room.batches.push(ctx.scene.add(fl, { ...common, bindGroup, name: 'ench_skyfloor', matrix: room.M }));
    }];

    // ---- gateway
    const gw = 7, gh = 6.5;
    entrance(room, g, { w: gw, h: gh, mat: 'stoneDark', o: { step: 2, stone: 'trimDark' }, col: false });
    g.m('stoneDark');
    for (const s of [-1, 1]) { g.box(s * (gw / 2 - 0.01), gh / 2, -0.6, 0.02, gh, 1.2); room.solid(s * 2.4, 0, -0.5, 2.2, gh, 1, 0, { noOcc: true }); }
    room.solid(0, 4, -0.5, 2.6, 2.5, 1, 0, { noOcc: true });
    g.m('trimDark'); g.slab([[-gw / 2 - 0.3, gh], [gw / 2 + 0.3, gh], [0, gh + 3.2]], -1.3, 0.15, { back: true });
    g.cbox(0, gh, -0.55, gw + 0.6, 0.35, 1.6, 0.05);
    for (const s of [-1, 1]) { pier(g, s * (gw / 2), 0, 0, 0.4, gh, { shafts: 4 }); g.lathe([[0.5, gh], [0.5, gh + 0.6], [0, gh + 3]], { seg: 8, flat: true, x: s * gw / 2 }); }
    g.m('brass'); g.at([0, gh + 1.2, 0.18], [PI / 2, 0, 0], () => { g.ring(0, 0, 0, 0.7, 0.05, 32, 5); }); g.at([0, gh + 3.6, -0.5], [PI / 2, 0, 0], () => g.ring(0, 0, 0, 0.45, 0.05, 24, 5));
    g.rod([0, gh + 3, -0.5], [0, gh + 4.4, -0.5], 0.04, 0.02, 6);

    // ---- bridge
    const bz1 = CZ - RAD + 0.6;
    g.m('trimDark'); g.box(0, -0.4, bz1 / 2 - 0.5, 5.6, 0.78, bz1 + 1.2, 'Y');
    for (const s of [-1, 1]) {
      g.m('trimDark'); g.cbox(s * 2.65, -0.35, bz1 / 2, 0.4, 0.9, bz1, 0.04);
      g.m('marble', 0.4); balustrade(g, [s * 2.65, 0.1, 0.3], [s * 2.65, 0.1, bz1], 0.95);
      room.solid(s * 2.8, 0, bz1 / 2, 0.4, 3, bz1 + 1, 0, { walk: false, noOcc: true });
    }
    room.solid(0, -1, bz1 / 2, 5.6, 1, bz1 + 2, 0, { noOcc: true });

    // ---- platform body: an inverted spire of rock
    g.m('trimDark');
    g.rev([[RAD - 0.5, -1.6], [RAD + 0.2, -1.2], [RAD + 0.5, -0.9], [RAD + 0.5, -0.3], [RAD + 0.7, -0.2], [RAD + 0.7, 0.05], [RAD - 0.05, 0.05], [RAD - 0.05, -0.02]], { seg: 96, fixed: true, z: CZ });
    g.m('rubble', 0.5);
    g.surf(64, 14, (u, v) => { const a = u * TAU; const n = noise2(Math.cos(a) * 3 + v * 4, Math.sin(a) * 3 + v * 2, 4); const r = (RAD - 0.4) * Math.pow(1 - v, 1.3) * (1 + n * 0.25 * Math.min(1, v * 5)); return [Math.cos(a) * r, -1.5 - v * 26, CZ + Math.sin(a) * r]; }, { wrap: true, inside: (p) => [0, p[1] + 5, CZ] });
    room.post(0, -2, CZ, RAD, 2, { noOcc: true });
    // inlaid rings
    g.m('bronze', 0.6);
    for (const r of [10.5, 15, 20.6]) g.rev([[r + 0.06, 0.008], [r - 0.06, 0.008]], { seg: 128, fixed: true, z: CZ });
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; g.at([Math.cos(a) * 15.5, 0.006, CZ + Math.sin(a) * 15.5], -a, () => g.box(0, 0, 0, 10, 0.006, i % 6 === 0 ? 0.07 : 0.025, 'y')); }

    // ---- central dais
    g.m('marble', [0.36, 0.37, 0.4]);
    for (let i = 0; i < 3; i++) { const r = 9.2 - i * 0.6; g.rev([[r, i * 0.3], [r, i * 0.3 + 0.27], [r - 0.04, i * 0.3 + 0.3], [i === 2 ? 7.95 : r - 0.6, i * 0.3 + 0.3]], { seg: 72, fixed: true, z: CZ }); room.post(0, 0, CZ, r, 0.3 * (i + 1), { noOcc: true }); }
    g.m('brass', 0.7); g.ring(0, 0.9, CZ, 7.98, 0.04, 96, 5);

    // ---- colonnade with open ribs
    const NC = 12, CR = 20.8, CH = 9;
    const colA = (i) => -PI / 2 + ((i + 0.5) / NC) * TAU;
    const cp = (i, r = CR, y = 0) => [Math.cos(colA(i)) * r, y, CZ + Math.sin(colA(i)) * r];
    for (let i = 0; i < NC; i++) {
      const p = cp(i), q = cp(i + 1);
      g.m('marble', [0.4, 0.41, 0.45]); pier(g, p[0], 0, p[2], 0.5, CH, { bands: 2, leaves: true });
      room.post(p[0], 0, p[2], 0.7, CH);
      g.m('trimDark'); rib(g, [p[0], CH, p[2]], [q[0], CH, q[2]], 4.5, 0.5, 0.6);
      g.m('brass');
      // rib sweeping up toward an open oculus
      const pts = []; for (let k = 0; k <= 14; k++) { const t = (k / 14) * 1.15; pts.push(cp(i, CR * Math.cos(t) + 0.0, CH + Math.sin(t) * 17)); }
      g.pipe(pts, (t) => 0.22 - t * 0.12, 6);
      g.rev([[0.3, 0], [0.35, 0.3], [0.15, 0.8], [0.2, 1.2], [0, 2.6]], { seg: 8, x: p[0], y: CH, z: p[2] });
      // balustrade between columns except at the bridge
      const isEntry = i === NC - 1;
      const a = cp(i, CR + 0.6), b = cp(i + 1, CR + 0.6);
      if (!isEntry) {
        g.m('marble', 0.4); g.lod = 1;
        const m = cp(i + 0.5, CR + 0.6);
        balustrade(g, a, m, 1.0, { gap: 0.4, r: 0.06, rw: 0.2 }); balustrade(g, m, b, 1.0, { gap: 0.4, r: 0.06, rw: 0.2 }); g.lod = 0;
        for (const [u, v] of [[a, m], [m, b]]) { const L = v3.dist(u, v); room.solid((u[0] + v[0]) / 2, 0, (u[2] + v[2]) / 2, L + 0.3, 3, 0.4, Math.atan2(-(v[2] - u[2]), v[0] - u[0]), { walk: false, noOcc: true }); }
      } else {
        for (const u of [a, b]) { const v = [Math.sign(u[0]) * 2.65, 0, bz1]; g.m('marble', 0.4); balustrade(g, u, v, 1.0); const L = v3.dist(u, v); room.solid((u[0] + v[0]) / 2, 0, (u[2] + v[2]) / 2, L + 0.3, 3, 0.4, Math.atan2(-(v[2] - u[2]), v[0] - u[0]), { walk: false, noOcc: true }); }
      }
      // lamp on each column
      const lp = cp(i, CR - 0.9, 3.2);
      g.m('brass'); g.rod(cp(i, CR - 0.4, 2.8), [lp[0], 2.9, lp[2]], 0.03, 0.03, 5);
      g.m('glowSoft', [1, 0.7, 0.4]); g.ball(lp[0], 3.15, lp[2], 0.14, 10);
      g.m('brass'); g.ring(lp[0], 3.15, lp[2], 0.24, 0.015, 16, 4);
      room.fx.glow([lp[0], 3.15, lp[2]], 1.0, [1, 0.7, 0.4], 0.25);
      if (i % 2 === 0) room.lamp(cp(i, CR - 2.2, 3.6), 8, 14, [1, 0.68, 0.4]);
    }
    g.m('brass');
    const topR = CR * Math.cos(1.15), topY = CH + Math.sin(1.15) * 17;
    g.at([0, topY, CZ], 0, () => P.band(g, topR, 0.8, 0.25, true, 96));
    const t2 = 0.6; g.ring(0, CH + Math.sin(t2) * 17, CZ, CR * Math.cos(t2), 0.1, 96, 5);

    // ---- great orrery
    const OY = 10;
    let speed = 1, clock = 0, boost = 0, shower = 0;
    g.m('bronze'); g.rev([[1.6, 0.9], [1.6, 1.15], [1.0, 1.4], [0.5, 2.0], [0.35, 3.2], [0.55, 3.5], [0.25, 4.0], [0.12, OY - 1.2]], { seg: 24, z: CZ });
    room.post(0, 0.9, CZ, 1.4, 3, { noOcc: true });
    const sun = room.mover((q) => { q.m('glow', [0.5, 0.22, 0.07]); q.ball(0, 0, 0, 1.0, 24); }, [0, OY, CZ]);
    room.fx.glow([0, OY, CZ], 4, [1, 0.6, 0.3], 0.4); room.fx.glow([0, OY, CZ], 14, [1, 0.6, 0.3], 0.05);
    room.lamp([0, OY, CZ], 110, 40, [1, 0.68, 0.4]);
    const planets = [[2.2, 0.18, 'copper'], [3.2, 0.3, 'ceramic', [0.7, 0.6, 0.45]], [4.3, 0.34, 'ceramic', [0.2, 0.35, 0.6]], [5.4, 0.26, 'ceramic', [0.6, 0.25, 0.15]], [7.0, 0.7, 'ceramic', [0.7, 0.55, 0.4]], [8.8, 0.55, 'ceramic', [0.75, 0.68, 0.5], true]];
    const orbs = planets.map(([r, s, mat, col, ring], i) => {
      g.m('brass', 0.7); g.ring(0, OY, CZ, r, 0.015, 96, 3);
      return room.mover((q) => {
        q.m(mat, col); q.ball(r, 0, 0, s, 18);
        q.m('brass'); q.rod([0.2, -1.6 - i * 0.25, 0], [r, -1.6 - i * 0.25, 0], 0.025, 0.025, 4); q.rod([r, -1.6 - i * 0.25, 0], [r, -s, 0], 0.02, 0.02, 4);
        if (ring) q.at([r, 0, 0], [0.4, 0, 0.2], () => P.band(q, s * 1.7, s * 0.6, 0.02, false, 40));
        if (i === 2) { q.m('silver'); q.ball(r + 0.6, 0.2, 0, 0.09, 8); }
      }, [0, OY, CZ], i * 2.1);
    });
    const cage = [0, 1, 2].map((k) => room.mover((q) => { q.m('brass', k === 1 ? 1 : 0.8); const r = [10.2, 11, 11.8][k]; P.band(q, r, k === 1 ? 0.6 : 0.28, 0.1, true, 128); if (k !== 1) for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; q.ball(Math.cos(a) * r, 0, Math.sin(a) * r, 0.28, 10); } }, [0, OY + 1, CZ]));

    // ---- floating instruments
    const makers = [
      (q) => P.armillary(q, 1.0, 5),
      (q) => astrolabe(q, 1.0),
      (q) => sextant(q, 1.2),
      (q) => { q.at([0, 0, 0], [1.2, 0, 0], () => { q.m('brass'); q.rev([[0, -1.4], [0.05, -1.4], [0.05, -1.1], [0.09, -1.05], [0.1, -0.4], [0.13, -0.35], [0.16, 1.1], [0.2, 1.15], [0.2, 1.5], [0.18, 1.5]], { seg: 16 }); q.m('leather', [0.3, 0.12, 0.08]); q.cyl(0, -0.2, 0, 0.14, 0.155, 0.9, 16, { caps: false }); q.m('glassDark'); q.rev([[0.18, 1.46], [0, 1.46]], { seg: 12 }); }); },
      (q) => { q.m('brass'); for (const s of [-1, 1]) { q.cyl(0, s * 0.8 - 0.04, 0, 0.5, 0.5, 0.08, 16, { capBottom: true }); } for (let i = 0; i < 3; i++) q.rod([Math.cos(i * 2.09) * 0.42, -0.8, Math.sin(i * 2.09) * 0.42], [Math.cos(i * 2.09) * 0.42, 0.8, Math.sin(i * 2.09) * 0.42], 0.03, 0.03, 5); q.m('glowSoft', [0.35, 0.24, 0.12]); q.rev([[0, -0.75], [0.3, -0.7], [0.32, -0.45], [0.04, 0], [0.32, 0.45], [0.3, 0.7], [0, 0.75]], { seg: 14, crease: 80 }); },
      (q) => { q.m('ceramic', [0.10, 0.14, 0.30]); q.ball(0, 0, 0, 0.68, 20); q.m('gold'); for (let i = 0; i < 40; i++) { const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 40); q.ball(Math.sin(b) * Math.cos(a) * 0.68, Math.cos(b) * 0.68, Math.sin(b) * Math.sin(a) * 0.68, 0.025 + (i % 3) * 0.01, 4); } q.m('brass'); q.at([0, 0, 0], [PI / 2, 0, 0.4], () => P.band(q, 0.82, 0.08, 0.04, true, 48)); },
      (q) => { q.m('gold'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, l = i % 2 ? 0.6 : 1.1; q.rod([0, 0, 0], [Math.cos(a) * l, Math.sin(a) * l, 0], 0.14, 0, 4); } q.rod([0, 0, -0.4], [0, 0, 0.4], 0.12, 0.12, 6); q.m('brass'); q.at([0, 0, 0], [PI / 2, 0, 0], () => q.ring(0, 0, 0, 0.75, 0.03, 40, 4)); },
    ];
    makers.forEach((mk, k) => room.proto('inst' + k, mk));
    const floaters = [];
    makers.forEach((_, k) => {
      const n = 4, sw = room.swarm('inst' + k, n);
      for (let i = 0; i < n; i++) { const j = k * n + i; floaters.push({ sw, i, a: j * 2.39996, r: R.range(14, 38), y: R.range(5, 26), s: R.range(0.7, 1.6), w: R.range(0.01, 0.03) * (j % 2 ? 1 : -1), ph: R() * 6 }); }
    });
    for (const f of floaters) if (f.r > 19 && f.r < 23) f.r = 26;

    // constellation figures hanging in the air
    const cons = room.mover((f) => {
      const r = rng('cons');
      for (let c = 0; c < 9; c++) {
        const a = (c / 9) * TAU + 0.3, el = r.range(0.25, 0.9), D = 60;
        const ctr = [Math.cos(a) * Math.cos(el) * D, Math.sin(el) * D, Math.sin(a) * Math.cos(el) * D];
        const t1 = v3.norm(v3.cross([0, 1, 0], ctr)), t2 = v3.norm(v3.cross(ctr, t1));
        let p = [0, 0]; const pts = [];
        for (let i = 0; i < 7; i++) { pts.push(v3.add(ctr, v3.add(v3.scale(t1, p[0]), v3.scale(t2, p[1])))); p = [p[0] + r.range(-1, 4), p[1] + r.range(-3.5, 3.5)]; }
        pts.forEach((q, i) => { f.glow(q, 0.8, [0.75, 0.85, 1], 0.6); f.glow(q, 0.3, [1, 1, 1], 3); if (i) { const o = v3.scale(v3.norm(v3.cross(v3.sub(q, pts[i - 1]), ctr)), 0.05); f.color(0.6, 0.7, 1, 1); f._i(0.12); f.user(7, 0); f.quad(v3.sub(pts[i - 1], o), v3.add(pts[i - 1], o), v3.add(q, o), v3.sub(q, o), [[-1, 0], [1, 0], [1, 1], [-1, 1]]); } });
      }
    }, [0, 0, CZ], 0, { fx: true, pad: 5 });

    let showC = 0.5;
    room.anim((dt, t) => {
      speed = damp(speed, 1, 0.4, dt); clock += dt * speed;
      boost = Math.max(0, boost - dt * 0.15); shower = Math.max(0, shower - dt * 0.06);
      sky.U[0] += dt * 0.004 * speed; sky.U[1] = boost; sky.U[3] = shower; sky.flush();
      orbs.forEach((o, i) => o.set([0, OY, CZ], i * 2.1 + clock * 0.5 / Math.pow(planets[i][0] / 2, 1.5)));
      cage.forEach((c, k) => c.set([0, OY + 1 + Math.sin(t * 0.3 + k) * 0.3, CZ], [[0.6, 0.35, -0.55][k] + Math.sin(clock * 0.05 + k) * 0.12, clock * (0.04 + k * 0.02) * (k % 2 ? -1 : 1), 0]));
      sun.set([0, OY, CZ], t * 0.1, 1 + 0.02 * Math.sin(t * 1.3));
      for (const f of floaters) { const a = f.a + clock * f.w; f.sw.set(f.i, [Math.cos(a) * f.r, f.y + Math.sin(t * 0.5 + f.ph) * 0.4, CZ + Math.sin(a) * f.r], [Math.sin(t * 0.2 + f.ph) * 0.4, clock * 0.15 + f.ph, Math.cos(t * 0.17 + f.ph) * 0.3], f.s); }
      cons.set([0, 0, CZ], sky.U[0]); cons.fade(1 - Math.min(1, showC + boost));
    });

    // ---- controls
    place(g, [0, 0.9, CZ - 5.5], PI, () => { g.m('bronze'); g.rev([[0.4, 0], [0.4, 0.1], [0.15, 0.3], [0.12, 0.9], [0.3, 1.05]], { seg: 12 }); g.at([0, 1.1, 0], [0.5, 0, 0], () => { g.m('brass'); g.cyl(0, 0, 0, 0.45, 0.45, 0.05, 24, { capBottom: true }); P.band(g, 0.35, 0.12, 0.12, true, 32); g.m('gold'); g.ball(0, 0.08, 0, 0.08, 8); }); });
    room.post(0, 0.9, CZ - 5.5, 0.4, 1.1);
    room.item({ id: 'orrery', kind: 'switch', position: [0, 2.1, CZ - 5.5], radius: 0.7, reach: 4, prompt: '拨动天球 | Turn the heavens', actions: { use: () => { speed = 25; boost = 0.6; S.audio('magic_chime', room.w([0, 2, CZ - 5]), 0.6); } } });
    room.onSpell((s) => { if (s.spell === 'lumina' || s.spell === 'lumos') boost = 1; if (s.spell === 'tempestas' || s.spell === 'ventus') { shower = 1; speed = 15; } if (s.spell === 'runes') showC = 1; if (s.spell === 'nox') { boost = 0; showC = 0; } });

    // ---- great telescope on the far side
    {
      const x = 0, z = CZ + 15;
      g.m('trimDark'); g.rev([[3, 0], [3, 0.25], [2.6, 0.25], [2.6, 0.5], [0, 0.5]], { seg: 32, z }); room.post(0, 0, z, 3, 0.25, { noOcc: true }); room.post(0, 0, z, 2.6, 0.5, { noOcc: true });
      g.m('iron'); g.rev([[1.0, 0.5], [1.0, 0.8], [0.5, 1.2], [0.35, 3.2], [0.5, 3.4], [0, 3.5]], { seg: 16, z });
      room.post(0, 0.5, z, 0.8, 3);
      const tel = room.mover((q) => {
        q.m('brass'); q.rev([[0, -3.2], [0.08, -3.2], [0.08, -2.8], [0.2, -2.7], [0.28, -1.5], [0.36, -1.4], [0.45, 3.0], [0.55, 3.1], [0.55, 4.2], [0.5, 4.2]], { seg: 24 });
        q.m('woodDark'); q.cyl(0, -1.2, 0, 0.375, 0.44, 3.4, 24, { caps: false });
        q.m('gold'); for (const y of [-1.2, 0, 1.2, 2.2]) { const r = 0.375 + ((y + 1.2) / 3.4) * 0.065 + 0.02; q.cyl(0, y, 0, r, r, 0.12, 24); }
        q.m('glassDark'); q.rev([[0.5, 4.1], [0, 4.1]], { seg: 20 });
        q.m('brass'); q.rod([0.6, -1, 0], [0.65, 1.2, 0], 0.08, 0.1, 10, true); q.rod([-0.7, 0, 0], [0.7, 0, 0], 0.12, 0.12, 10, true);
      }, [x, 4.0, z], [0.8, -0.6, 0]);
      let aim = -0.6, aimT = -0.6;
      room.anim((dt, t) => { aim = damp(aim, aimT, 1, dt); tel.set([x, 4.0, z], [0.85 + Math.sin(t * 0.1) * 0.08, aim, 0]); });
      room.item({ id: 'telescope', kind: 'switch', position: [x, 2, z - 1.5], radius: 1.2, reach: 5, prompt: '转动望远镜 | Swing the great telescope', actions: { use: () => { aimT += 1.3; shower = 1; S.audio('stair_move', room.w([x, 3, z]), 0.3); S.say(['流星划过陌生的星空。', 'Meteors cross an unfamiliar sky.']); } } });
      room.lamp([2, 5, z - 3], 14, 12, [1, 0.75, 0.5]);
    }

    // ---- study stations around the rim
    for (let i = 0; i < NC; i++) {
      if (i === NC - 1 || i === 5) continue;
      const a = colA(i + 0.5), p = cp(i + 0.5, 17.5), out = Math.atan2(Math.cos(a), Math.sin(a));
      if (i % 3 === 0) { place(g, p, out + R.range(-0.4, 0.4), () => P.telescope(g, 1.3)); room.post(p[0], 0, p[2], 0.5, 1.5); }
      else if (i % 3 === 1) {
        place(g, p, out, () => { P.table(g, 2.0, 0.9, 0.8, 'woodDark'); g.at([-0.3, 0.8, 0], 0.2, () => P.openBook(g, 1.1)); g.at([0.5, 0.8, 0.1], 1, () => P.scroll(g, 0.4)); g.at([0.6, 0.8, -0.2], 0.3, () => P.bookStack(g, R, 3)); g.at([-0.75, 1.1, -0.1], 0, () => P.armillary(g, 0.22, 3)); });
        room.solid(p[0], 0, p[2], 2, 0.8, 0.9, out);
        tableCandle(room, g, [p[0] + Math.cos(out) * 0.1, 0.8, p[2] - Math.sin(out) * 0.1], { i: 4, r: 6 });
        const c = cp(i + 0.5, 16.5); place(g, c, out, () => P.chair(g, 'woodDark', [0.15, 0.2, 0.4])); room.seat(c[0], c[2], out);
      } else {
        place(g, p, out + PI, () => { g.m('marble', 0.6); g.cbox(0, 0.5, 0, 0.6, 1.0, 0.6, 0.03); g.cbox(0, 1.03, 0, 0.75, 0.08, 0.75, 0.02); });
        room.post(p[0], 0, p[2], 0.45, 1.1);
        const k = i % 2 ? 1 : 0;
        const m = room.mover('inst' + k, [p[0], 1.6, p[2]], 0, { scale: 0.4 });
        room.anim((dt, t) => m.set([p[0], 1.65 + Math.sin(t + i) * 0.05, p[2]], t * 0.4 + i, 0.4));
      }
    }
    // reclining couches for stargazing
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i * PI) / 2, x = Math.cos(a) * 12.5, z = CZ + Math.sin(a) * 12.5, yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
      place(g, [x, 0, z], yaw, () => { g.m('woodDark'); g.cbox(0, 0.25, 0, 0.9, 0.1, 2.0, 0.02); for (const s of [-1, 1]) for (const e of [-1, 1]) P.legTurned(g, s * 0.38, e * 0.9, 0.22, 0.04); g.m('velvet', [0.16, 0.2, 0.42]); P.soft(g, 0, 0.38, 0.2, 0.86, 0.16, 1.6, 0.3); g.at([0, 0.6, -0.75], [0.7, 0, 0], () => P.soft(g, 0, 0, 0, 0.86, 0.16, 0.8, 0.3)); });
      room.solid(x, 0, z, 0.9, 0.5, 2.0, yaw, { walk: false }); room.seat(x, z, yaw, 'sofa', 0.45);
    }
    room.proto('sglobe', (q) => { q.m('glowSoft', [0.25, 0.32, 0.55]); q.ball(0, 0.15, 0, 0.13, 12); q.m('brass'); q.ring(0, 0.15, 0, 0.17, 0.012, 20, 4); q.cyl(0, 0, 0, 0.1, 0.08, 0.03, 10); });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3; movable(room, 'orb' + i, 'sglobe', [Math.cos(a) * 6.5, 0.9, CZ + Math.sin(a) * 6.5], { lift: 0.15, radius: 0.35, prompt: '触碰星仪 | Touch the star globe', use: (o) => { o.toss(3); boost = 1; showC = 1; } }); }

    // drifting star motes and floating candles
    motes(room, [-20, 0.5, CZ - 20], [20, 16, CZ + 20], 120, [1, 0.85, 0.6], 0.8, false, 0.02);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2, p = [Math.cos(a) * 12.5, 3.2 + (i % 2) * 0.8, CZ + Math.sin(a) * 12.5]; flames(room, [P.candle(g, p[0], p[1], p[2], 0.25, 0.03)], { s: 1.2, glow: 0.12 }); }
    for (const s of [-1, 1]) for (const z of [1.5]) { g.m('brass'); g.cyl(s * 2.65, 1.1, z, 0.05, 0.04, 0.6, 8); g.m('glowSoft', [1, 0.7, 0.4]); g.ball(s * 2.65, 1.85, z, 0.12, 10); room.fx.glow([s * 2.65, 1.85, z], 0.8, [1, 0.7, 0.4], 0.25); }
    room.lamp([0, 3, 4], 10, 12, [1, 0.7, 0.45]);
    room.lamp([0, 24, CZ], 40, 50, [0.5, 0.6, 1]);
  },
};

function astrolabe(g, r) {
  g.at([0, 0, 0], [PI / 2, 0, 0], () => {
    g.m('brass'); P.band(g, r, r * 0.16, r * 0.06, true, 64);
    g.cyl(0, -r * 0.04, 0, r * 0.93, r * 0.93, r * 0.02, 40, { capBottom: true });
    g.m('gold'); g.at([0, r * 0.02, r * 0.25], 0, () => P.band(g, r * 0.62, r * 0.07, r * 0.02, true, 48));
    for (let i = 0; i < 7; i++) { const a = i * 0.9; g.pipe(bezier([[0, r * 0.02, 0], [Math.cos(a) * r * 0.5, r * 0.02, Math.sin(a + 0.6) * r * 0.5], [Math.cos(a + 0.3) * r * 0.9, r * 0.02, Math.sin(a + 0.3) * r * 0.9]], 5), r * 0.015, 4); }
    g.m('bronze'); g.at([0, r * 0.05, 0], 0.7, () => g.box(0, 0, 0, r * 2.0, r * 0.02, r * 0.07));
    g.ball(0, r * 0.06, 0, r * 0.06, 8);
  });
  g.m('brass'); g.at([0, r * 1.2, 0], [PI / 2, 0, 0], () => g.ring(0, 0, 0, r * 0.14, r * 0.03, 16, 5));
}
function sextant(g, r) {
  g.m('brass');
  const A = 1.05, o = [0, r * 0.6, 0], pt = (a, k = 1) => [o[0] + Math.sin(a) * r * 1.3 * k, o[1] - Math.cos(a) * r * 1.3 * k, 0];
  for (const k of [1, 0.88]) g.pipe(Array.from({ length: 13 }, (_, i) => pt(-A / 2 + (A * i) / 12, k)), r * 0.035, 5);
  for (const a of [-A / 2, 0, A / 2]) g.rod(o, pt(a), r * 0.03, r * 0.03, 5);
  g.rod(pt(-A / 2, 0.5), pt(A / 2, 0.5), r * 0.025, r * 0.025, 5);
  g.m('gold'); g.rod(o, pt(0.2, 1.08), r * 0.025, r * 0.02, 5);
  g.m('bronze'); g.rod([-r * 0.6, o[1] - r * 0.45, r * 0.08], [r * 0.2, o[1] - r * 0.45, r * 0.08], r * 0.05, r * 0.06, 10, true);
  g.m('silver'); g.box(0, o[1], 0.05, r * 0.15, r * 0.2, r * 0.02);
}
