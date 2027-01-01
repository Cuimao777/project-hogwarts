// Secret library: a vaulted nave between three storeys of shelving, rolling ladders and drifting books.
import { entrance, shellCols, walls, flames, place, hangChandelier, standCandelabra, tableCandle, motes, movable, P, floor, onWall, PI, m4, v3 } from '../common.js';
import { glazing, surround, cornice, pier, vault, balustrade, steps, archY } from '../arch.js';
import { rng, clamp } from '../../../../engine/math.js';
const rngFor = (s) => rng('lib' + s);
import { archPts, archRise } from '../../kit/geo.js';

export default {
  id: 'ror_secret_library', short: 'library', name: 'Secret Library', zh: '秘藏书库', desc: 'Three galleried storeys of ancient books beneath a ribbed vault.',
  spill: [1, 0.68, 0.36], ev: -0.4, view: { pos: [2.2, 1.9, 4], at: [-1, 5.2, 40], fov: 72 },
  views: [{ pos: [-6, 7.2, 50], at: [4, 3, 15] }, { pos: [9.5, 1.7, 21], at: [18, 3.2, 30] }, { pos: [-3.5, 2.6, 41], at: [0.5, 5, 60] }],
  build(room) {
    const { R, W, D, H } = room, hw = W / 2;
    const g = room.geo('shell');
    const NX = 8, BAY = 7.5, NB = 8, SPR = 10.5, RISE = 5.3, G1 = 4.6, G2 = 9.0; // nave half width, bays
    const keyDir = v3.norm([-0.22, 0.55, 0.8]);
    room.light = {
      key: { dir: keyDir, col: [5.5, 4.4, 3.0], size: 2048, outside: 0 },
      vol: { min: [-hw + 0.3, 0, 0.3], max: [hw - 0.3, H - 0.5, D - 0.3], density: 0.003, dist: 70 },
      ambTop: [0.016, 0.017, 0.022], ambBot: [0.018, 0.013, 0.009], fill: { dir: [0, 0.6, 0.8], col: [0.025, 0.025, 0.03] },
      fog: { col: [0.016, 0.013, 0.011], density: 0.008, max: 0.5, scatter: 0.3 }, heightFade: [8, 8, 0.6],
      aoRadius: 3, aoStrength: 0.8, cell: 4, envWin: [0.4, 0.36, 0.32], envLamp: [1.2, 0.65, 0.3], contrast: 1.15,
    };
    shellCols(room);

    // ---- floor
    g.m('parquet', 0.8); floor(g, -hw, 0, hw, D, 0, 5);
    g.m('flags', 0.8); for (const s of [-1, 1]) floor(g, s * NX - 0.6, 0, s * NX + 0.6, D, 0.006, 10);
    for (let z = 8; z < 44; z += 8.5) g.at([0, 0, z], 0, () => P.rug(g, 3.0, 6.0, [0.8, 0.75, 0.75], 0.012));

    // ---- walls
    const backWin = { x: 0, y: 5.5, w: 7, h: 9.5, pointed: 0.9, depth: 1.2, splay: 0.1, revealMat: 'trim', fill: (g, q) => { glazing(g, q, [0.45, 0.36, 0.25], { bars: 5, rowH: 1.8, t: 0.14 }); g.m('trim'); surround(g, q, 0.5, { closed: true }); } };
    const side = (x) => ({ x, y: 7, w: 2.6, h: 6, pointed: 1, depth: 1, revealMat: 'trim', fill: (g, q) => { glazing(g, q, [0.22, 0.24, 0.3], { bars: 2 }); g.m('trim'); surround(g, q, 0.3, { closed: true, simple: true }); } });
    walls(room, g, 'stoneWarm', (k) => (k === 'back' ? [backWin, side(-13), side(13)] : []), { h: H, o: { step: 5 } });
    entrance(room, g, { mat: 'stoneWarm', h: H, o: { step: 5 } });
    // light shafts from the great window
    room.lamp([2, 3, D - 16], 30, 22, [1, 0.8, 0.6]);
    motes(room, [-5, 0.5, 36], [10, 12, 59], 500, [1, 0.85, 0.6], 2.5, true, 0.015);

    // ---- vaults & piers
    for (let b = 0; b < NB; b++) {
      const z0 = b * BAY, z1 = z0 + BAY, q = room.at(0, z0 + 1);
      q.m('plaster', [0.55, 0.5, 0.45]);
      vault(q, -NX, z0, NX, z1, SPR, RISE, { ribMat: 'trim', bossMat: 'gilt', rw: 0.32, n: 8 });
      for (const s of [-1, 1]) {
        const xa = s < 0 ? -hw : NX, xb = s < 0 ? -NX : hw;
        q.m('plaster', [0.5, 0.46, 0.42]);
        vault(q, xa, z0, xb, z1, 12.6, 3.0, { ribMat: 'trim', rw: 0.22, n: 5, simple: true });
        // spandrel wall above the arcade
        q.m('stoneWarm');
        onWall(q, s * NX, 0, (z0 + z1) / 2, -s, 0, () => {
          const n = 10;
          for (let i = 0; i < n; i++) {
            const u0 = -BAY / 2 + (BAY * i) / n, u1 = u0 + BAY / n;
            const y0 = SPR + archY(u0, BAY, RISE), y1 = SPR + archY(u1, BAY, RISE);
            q.quad([u0, y0, 0], [u1, y1, 0], [u1, H, 0], [u0, H, 0], [[u0, y0], [u1, y1], [u1, H], [u0, H]]);
            q.quad([u1, y1, -0.6], [u0, y0, -0.6], [u0, H, -0.6], [u1, H, -0.6]);
          }
        });
      }
    }
    for (let b = 0; b <= NB; b++) for (const s of [-1, 1]) {
      const z = clamp(b * BAY, 0.3, D - 0.3), q = room.at(s * NX, z);
      q.m('trim', 0.8); pier(q, s * NX, 0, z, 0.55, SPR, { bands: 2, leaves: true });
      if (b > 0 && b < NB) room.post(s * NX, 0, z, 0.75, SPR);
    }

    // ---- shelving prototypes
    const caseW = 3.4, caseH = 4.0;
    const mkCase = (name, real, h = caseH) => room.proto(name, (q, lod) => {
      const r = rngFor(name);
      q.lod = lod ? 1 : 0;
      P.bookcase(q, r, caseW, h, { real: lod ? 0 : real, d: 0.45, shelf: 0.44, wood: 'woodDark' });
      q.m('woodDark');
      for (const s of [-1, 1]) { q.cbox(s * caseW / 2, h / 2, 0.47, 0.12, h, 0.08, 0.015); if (!lod) { q.m('gilt'); q.box(s * caseW / 2, h - 0.2, 0.515, 0.08, 0.12, 0.02); q.m('woodDark'); } }
    }, { lods: real ? [16, 200] : [200] });
    mkCase('caseA', 1); mkCase('caseB', 1); mkCase('caseC', 0); mkCase('caseD', 0, 3.2);
    const caseAt = (name, x, y, z, yaw) => { const t = R.range(0.8, 1.1); room.put(name, [x, y, z], yaw, 1, [t, t, t, 1]); };

    // perimeter shelving on three levels with galleries
    const GD = 2.6; // gallery depth
    for (const s of [-1, 1]) {
      const x = s * hw, yaw = -s * PI / 2;
      for (let i = 0; i < 17; i++) {
        const z = 2.2 + i * 3.45; if (z > D - 1.8) break;
        caseAt(i % 2 ? 'caseA' : 'caseB', x, 0, z, yaw);
        caseAt('caseC', x, G1, z, yaw);
        caseAt('caseD', x, G2, z, yaw);
      }
      room.solid(x - s * 0.25, 0, D / 2, 0.5, 12, D);
      for (const y of [G1, G2]) {
        const q = room.at(x, 30), cx = x - s * GD / 2;
        q.m('woodDark'); q.box(cx, y - 0.15, D / 2, GD, 0.3, D);
        q.m('planks', 0.8); floor(q, Math.min(x, x - s * GD), 0, Math.max(x, x - s * GD), D, y + 0.005, 8);
        q.m('woodDarkH'); onWall(q, x - s * GD, y - 0.32, D / 2, -s, 0, () => cornice(q, -D / 2, D / 2, 0, 0.3, { simple: true }));
        room.solid(cx, y - 0.3, D / 2, GD, 0.3, D, 0, { noOcc: true });
        const ex = x - s * (GD - 0.08);
        // leave a gap for the stair on the first gallery
        const segs = y === G1 ? [[0.2, 44.5], [47.5, D - 0.2]] : [[0.2, D - 0.2]];
        for (const [a, b] of segs) {
          for (let z = a; z < b - 0.1; z += 10) { const e = Math.min(b, z + 10), qq = room.at(ex, z); qq.m('woodDark'); qq.lod = 1; balustrade(qq, [ex, y, z], [ex, y, e], 1.0, { gap: 0.22, every: 12 }); qq.lod = 0; }
          room.solid(ex, y, (a + b) / 2, 0.15, 1.1, b - a, 0, { noOcc: true });
        }
        for (let z = 3.9; z < D; z += 6.9) { const qq = room.at(x, z); qq.m('woodDark'); qq.bar([x - s * 0.5, y - 1.6, z], [ex + s * 0.2, y - 0.3, z], 0.14, 0.16); if (y === G1) { qq.cbox(ex + s * 0.15, G1 / 2, z, 0.2, G1, 0.2, 0.02); room.post(ex + s * 0.15, 0, z, 0.15, G1); } }
        for (let z = 7; z < D; z += 13.8) { const p = [x - s * 1.6, y + 3.3, z]; place(room.at(x, z), p, 0, (qq) => P.lantern(qq, [0.6, 0.32, 0.12], 1.1)); room.fx.glow([p[0], p[1] + 0.2, p[2]], 0.9, [1, 0.6, 0.3], 0.3); room.lamp([p[0], p[1] - 0.2, p[2]], 9, 11, [1, 0.6, 0.3]); }
      }
      // stair up to the first gallery, rising toward +Z alongside it
      const sx = x - s * (GD + 1.0), run = 9, z0 = 44.5 - run + 1.5;
      const q = room.at(sx, z0);
      q.m('woodDark'); q.at([sx, 0, z0 - 1.5], 0, () => steps(q, 1.8, 23, G1 / 23, run / 23));
      q.box(sx, G1 / 2, 46, 2.0, G1, 3.0);
      room.ramp([sx, 0, z0 - 1.5], [sx, G1, z0 - 1.5 + run], 1.8); room.solid(sx, 0, 46, 2.0, G1, 3.0);
      q.lod = 1; balustrade(q, [sx - s * 0.9, 0, z0 - 1.5], [sx - s * 0.9, G1, 44.5], 1.0, { every: 10 }); balustrade(q, [sx - s * 0.95, G1, 44.5], [sx - s * 0.95, G1, 47.5], 1.0); balustrade(q, [sx - s * 0.95, G1, 47.5], [sx + s * 1.0, G1, 47.5], 1.0); q.lod = 0;
      room.solid(sx - s * 1.0, 0, 46, 0.15, G1 + 1.1, 3, 0, { noOcc: true }); room.solid(sx, G1, 47.5, 2, 1.1, 0.15, 0, { noOcc: true });
    }
    // back & front shelving
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = s * (10.6 + i * 3.45); if (Math.abs(x) > hw - 3) continue;
      caseAt('caseA', x, 0, D, PI); caseAt(i % 2 ? 'caseB' : 'caseA', x, 0, 0, 0); caseAt('caseC', x, G1 + 0.2, 0, 0);
      room.solid(x, 0, D - 0.25, caseW, 4, 0.5); room.solid(x, 0, 0.25, caseW, 4, 0.5);
    }
    for (const s of [-1, 1]) { caseAt('caseB', s * 4.6, 0, 0, 0); room.solid(s * 4.6, 0, 0.25, caseW, 4, 0.5); caseAt('caseC', s * 4.6, 5.2, 0, 0); caseAt('caseD', s * 4.6, 9.8, 0, 0); }

    // ---- perpendicular stacks in the aisles
    room.proto('stackEnd', (q) => {
      q.m('woodDark'); q.cbox(0, 1.7, 0, 1.15, 3.4, 0.14, 0.02);
      q.push(m4.compose([0, 3.4, 0])); q.slab(archPts(1.15, 0.05, 1, 6, 0), -0.07, 0.07, { back: true }); q.pop();
      q.m('gilt'); q.rev([[0.06, 0], [0.08, 0.08], [0, 0.35]], { seg: 8, y: 3.4 + archRise(1.15, 1) });
      for (const f of [0, PI]) q.at([0, 0, 0], f, () => { q.m('bronze'); q.box(0, 2.6, 0.08, 0.36, 0.2, 0.02); q.m('panel'); q.quad([-0.42, 0.4, 0.075], [0.42, 0.4, 0.075], [0.42, 2.3, 0.075], [-0.42, 2.3, 0.075], [[0, 0], [0.8, 0], [0.8, 1.6], [0, 1.6]]); });
    });
    for (const s of [-1, 1]) for (let b = 0; b < NB; b++) {
      const mid = b >= 4 && b <= 6;
      for (const off of mid ? [0] : [-1.6, 1.6]) {
        const z = b * BAY + BAY / 2 + off, x = s * (mid ? 12.2 : 12.8);
        for (const f of [-1, 1]) caseAt((b + f) % 2 ? 'caseA' : 'caseB', x, 0, z + f * 0.01, f > 0 ? 0 : PI);
        room.put('stackEnd', [x - s * 1.78, 0, z], PI / 2, [1, 1.2, 1]); room.put('stackEnd', [x + s * 1.78, 0, z], PI / 2, [1, 1.2, 1]);
        room.solid(x, 0, z, 3.7, 4, 1.0);
      }
      const z = b * BAY;
      if (b > 0 && !mid) {
        const q = room.at(s * 12, z);
        place(q, [s * 12.6, 0, z], 0, () => P.table(q, 2.6, 1.0, 0.78, 'wood'));
        room.solid(s * 12.6, 0, z, 2.6, 0.8, 1.0);
        tableCandle(room, q, [s * 12.6, 0.78, z], { i: 7, r: 9 });
        dressTable(q, R, s * 12.6, 0.78, z, 2.4, 0.9);
        for (const f of [-1, 1]) { place(q, [s * 12.6 + f * 0.6, 0, z + f * 0.85], f > 0 ? PI : 0.2, () => P.chair(q, 'woodDark', [0.2, 0.3, 0.2])); }
      }
    }
    // ladders against the walls
    room.proto('ladder', (q) => P.ladder(q, 4.2, 0.5, 0.2));
    for (const s of [-1, 1]) for (const z of [9, 23, 52]) room.put('ladder', [s * (hw - 1.4), 0, z + R()], s * PI / 2);

    // ---- reading tables down the nave
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const x = s * 4.6, z = 11 + i * 8.5, q = room.at(x, z);
      q.push(m4.compose([x, 0, z], PI / 2)); P.table(q, 4.2, 1.3, 0.8, 'woodDark');
      q.m('woodDark'); q.cbox(0, 1.0, 0, 3.6, 0.04, 0.3, 0.01); for (const e of [-1.7, 0, 1.7]) q.cbox(e, 0.9, 0, 0.05, 0.2, 0.26, 0.01);
      q.pop();
      room.solid(x, 0, z, 1.3, 0.8, 4.2);
      for (const e of [-1.2, 1.2]) {
        // green-shaded reading lamp
        place(q, [x, 1.02, z + e], 0, () => { q.m('brass'); q.rev([[0, 0], [0.08, 0], [0.07, 0.02], [0.015, 0.05], [0.012, 0.36], [0, 0.37]], { seg: 8 }); q.m('glowSoft', [0.04, 0.13, 0.06]); q.surf(8, 1, (u, v) => { const a = u * PI; return [Math.cos(a) * 0.1, 0.33 + Math.sin(a) * 0.09, (v - 0.5) * 0.36]; }, { inside: (p) => [0, 0.3, p[2]] }); q.m('glow', [1, 0.7, 0.4]); q.box(0, 0.335, 0, 0.16, 0.01, 0.32); });
        room.lamp([x, 1.3, z + e], 4, 5, [1, 0.66, 0.36]);
      }
      for (let k = 0; k < 6; k++) {
        const f = k % 2 ? 1 : -1, zz = z - 1.4 + (k >> 1) * 1.4 + R.range(-0.2, 0.2);
        if (R() < 0.75) place(q, [x + f * 0.95, 0, zz], -f * PI / 2 + R.range(-0.4, 0.4), () => P.chair(q, 'woodDark', [0.35, 0.1, 0.08]));
        room.seat(x + f * 0.95, zz, -f * PI / 2);
        const r = R();
        if (r < 0.4) place(q, [x + f * 0.38, 0.8, zz], f * PI / 2 + R.range(-0.3, 0.3), () => P.openBook(q, 1, R.pick(P.BOOKC)));
        else if (r < 0.75) place(q, [x + f * 0.38, 0.8, zz], R() * 3, () => P.bookStack(q, R, R.int(2, 6)));
        else place(q, [x + f * 0.4, 0.8, zz], R() * 3, () => { P.scroll(q, 0.35); q.m('paper'); q.box(0.1, 0.003, 0.12, 0.22, 0.004, 0.3); });
      }
    }

    // ---- chandeliers
    for (let i = 0; i < 3; i++) { const z = 11.25 + i * 15; hangChandelier(room, room.at(0, z), [0, 7.6, z], 1.6, 16, H - 7.6 - 2.2, { i: 40, rad: 18, mat: 'iron' }); }

    // ---- rotunda dais at the far end with a great armillary
    const dz = 51;
    g.m('marble', 0.5);
    for (let i = 0; i < 3; i++) g.rev([[6 - i * 0.5, i * 0.18], [6 - i * 0.5, i * 0.18 + 0.16], [6 - i * 0.5 - 0.03, i * 0.18 + 0.18], [i === 2 ? 0 : 5.5 - i * 0.5, i * 0.18 + 0.18]], { seg: 48, z: dz });
    for (let i = 0; i < 3; i++) room.post(0, 0, dz, 6 - i * 0.5, 0.18 * (i + 1), { noOcc: true });
    g.m('chart'); g.surf(40, 1, (u, v) => [Math.cos(u * 6.283) * 4.6 * v, 0.545, dz + Math.sin(u * 6.283) * 4.6 * v], { dir: [0, 1, 0], uv: (u, v) => [0.5 + Math.cos(u * 6.283) * 0.49 * v, 0.5 + Math.sin(u * 6.283) * 0.49 * v] });
    g.m('bronze'); g.rev([[1.0, 0.54], [1.0, 0.7], [0.6, 0.9], [0.3, 1.3], [0.22, 2.2], [0.35, 2.4], [0.15, 2.7], [0.1, 3.0]], { seg: 20, z: dz });
    room.post(0, 0, dz, 0.9, 3, { noOcc: true });
    const rings = [0, 1, 2, 3].map((k) => room.mover((q) => { q.m(k % 2 ? 'gold' : 'brass'); P.band(q, 2.3 - k * 0.38, 0.14, 0.05, true, 64); if (k) { q.m('gold'); q.ball(2.3 - k * 0.38, 0, 0, 0.13, 10); } }, [0, 5.2, dz]));
    const core = room.mover((q) => { q.m('glow', [0.7, 0.4, 0.15]); q.ball(0, 0, 0, 0.28, 16); }, [0, 5.2, dz]);
    room.fx.glow([0, 5.2, dz], 2.5, [1, 0.65, 0.3], 0.35);
    room.lamp([0, 5.2, dz], 25, 16, [1, 0.7, 0.4]);
    let spin = 0, spinV = 1;
    room.anim((dt, t) => { spinV += (1 - spinV) * dt * 0.5; spin += dt * spinV; rings.forEach((r, k) => r.set([0, 5.2, dz], [0.4 + k * 0.7 + Math.sin(spin * 0.1 + k) * 0.3, spin * (0.15 + k * 0.07) * (k % 2 ? -1 : 1), k * 0.5])); core.set([0, 5.2, dz], 0, 1 + 0.05 * Math.sin(t * 2)); });
    room.item({ id: 'orrery', kind: 'switch', position: [0, 1.6, dz - 1.2], radius: 1.2, reach: 5, prompt: '转动浑天仪 | Spin the orrery', actions: { use: () => { spinV = 12; room.env.S.audio('magic_chime', room.w([0, 5, dz]), 0.6); } } });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2, x = Math.cos(a) * 3.9, z = dz + Math.sin(a) * 3.9;
      if (i % 2) { place(g, [x, 0.54, z], Math.atan2(x, z - dz), () => P.lectern(g)); room.post(x, 0.54, z, 0.3, 1.2); }
      else standCandelabra(room, g, [x, 0.54, z], { i: 8, h: 1.7 });
    }
    // the restricted tome
    place(g, [0, 0.54, dz - 2.6], PI, () => { P.lectern(g, 'ebony'); });
    room.fx.glow([0, 1.9, dz - 2.6], 0.6, [1, 0.8, 0.5], 0.15);
    const lore = [['书页上的星图正缓缓转动。', 'The star charts on the page turn slowly by themselves.'], ['“有求必应，唯食不可得。”', '"Ask, and the room provides all but bread."'], ['一行褪色的批注：第七层，来回三次。', 'A faded margin note: seventh floor, three times past.']];
    let li = 0;
    room.item({ id: 'tome', kind: 'book', position: [0, 1.7, dz - 2.6], radius: 0.6, prompt: '阅读古籍 | Read the ancient tome', actions: { use: () => { const l = lore[li++ % lore.length]; room.env.S.audio('page', room.w([0, 1.7, dz - 2.6])); room.env.S.say(l, 4); } } });

    // globes and piles near the entrance
    for (const s of [-1, 1]) { place(g, [s * 5.5, 0, 5], s, () => P.globe(g, 0.45)); room.post(s * 5.5, 0, 5, 0.55, 1.3); standCandelabra(room, g, [s * 2.6, 0, 1.2], { i: 10, rad: 10, h: 1.8 }); }
    for (let k = 0; k < 4; k++) room.proto('pile' + k, (q) => { const r = rngFor('pile' + k); P.bookStack(q, r, 5 + k * 2, 1.15); q.at([0.36, 0, 0.1], 1, () => P.bookStack(q, r, 3 + k, 1.1)); });
    for (let i = 0; i < 46; i++) {
      const s = R.sign(); let x, z;
      if (i < 20) { z = Math.round(R.range(1, 7)) * BAY + R.range(-1.2, 1.2); x = s * R.range(8.9, 9.6); }
      else { x = s * R.range(15.2, 16.8); z = R.range(2, 58); if (z > 33 && z < 49) continue; }
      room.put('pile' + (i % 4), [x, 0, z], R() * 6.28, R.range(0.9, 1.2));
    }
    // movable tomes
    for (let k = 0; k < 3; k++) room.proto('tome' + k, (q) => P.book(q, 0.26, 0.08, 0.36, P.BOOKC[k * 2]));
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = 11 + (i >> 1) * 8.5 + 1.9; movable(room, 'book' + i, 'tome' + (i % 3), [s * 4.6 + s * 0.35, 0.8, z - 0.2 + (i % 2) * 0.1], { kind: 'book', radius: 0.3, lift: 0.05, yaw: i, prompt: '翻阅 | Browse', use: (o) => { o.toss(2); room.env.S.audio('page', o.h.world(), 0.5); } }); }

    // drifting flock of open books circling the nave
    const flock = room.proto('flybook', (q) => { for (const k of [-1, 1]) q.at([0, 0, 0], [0, 0, k * 0.5], () => { q.m('leather', [0.4, 0.12, 0.08]); q.box(k * 0.14, 0, 0, 0.28, 0.015, 0.36); q.m('pages'); q.box(k * 0.135, 0.02, 0, 0.26, 0.03, 0.34); }); });
    const NF = 18;
    (room.after ||= []).push((common) => {
      const b = room.ctx.scene.addInstances(flock.lods[0].mesh, { ...common, name: 'ench_flybooks', count: NF, dynamic: true, boundsPadding: 1 });
      room.batches.push(b);
      const M = m4.create(), L = m4.create();
      const seeds = Array.from({ length: NF }, (_, i) => [R() * 6.28, R.range(3, 6.5), R.range(4, 9.5), R.range(8, 48), R.range(0.08, 0.16) * (i % 2 ? 1 : -1)]);
      for (let i = 0; i < NF; i++) { const c = P.BOOKC[i % 10]; b.setColor(i, 0.6 + c[0], 0.6 + c[1], 0.6 + c[2]); }
      room.anim((dt, t) => {
        for (let i = 0; i < NF; i++) {
          const [a0, r, y, zc, w] = seeds[i], a = a0 + t * w;
          const p = [Math.cos(a) * r, y + Math.sin(t * 0.7 + i) * 0.5, zc + Math.sin(a) * r * 1.3];
          const yaw = Math.atan2(-Math.sin(a) * w, Math.cos(a) * 1.3 * w);
          m4.compose(p, [0.25 * Math.sin(t * 5 + i), yaw, 0.3 * Math.sign(w)], [0.9 + 0.25 * Math.sin(t * 6 + i * 2), 1.0, 1.0], L);
          b.setMatrix(i, m4.multiply(room.M, L, M));
        }
      });
    });
    // floating candles over the tables
    for (let i = 0; i < 8; i++) for (let k = 0; k < 4; k++) { const p = [(i % 2 ? 4.6 : -4.6) + R.range(-0.8, 0.8), R.range(2.8, 3.8), 11 + (i >> 1) * 8.5 + R.range(-1.8, 1.8)]; const q = room.at(p[0], p[2]); flames(room, [P.candle(q, p[0], p[1], p[2], R.range(0.18, 0.32), 0.025)], { s: 1.1, glow: 0.12 }); }
    for (let i = 0; i < 4; i++) room.lamp([0, 4.0, 11 + i * 8.5], 8, 11, [1, 0.62, 0.32], { flicker: 0.04 });
    // shelving beneath the great window and banners between the piers
    for (const x of [-5.2, -1.75, 1.75, 5.2]) { caseAt(x < 0 ? 'caseA' : 'caseB', x, 0, D, PI); room.solid(x, 0, D - 0.25, caseW, 4, 0.5); }
    for (let b = 1; b < NB; b += 2) for (const s of [-1, 1]) { const q = room.at(s * NX, b * BAY); q.at([s * (NX - 0.75), 9.6, b * BAY], -s * PI / 2, () => { q.m('velvet2', b % 4 === 1 ? [0.4, 0.08, 0.07] : [0.12, 0.16, 0.32]); P.drape(q, 1.1, 4.2, { amp: 0.03, folds: 3, point: 0.5 }); q.m('brass'); q.rod([-0.7, 0, 0], [0.7, 0, 0], 0.025, 0.025, 6); }); }
    motes(room, [-16, 0.5, 2], [16, 10, 58], 120, [1, 0.8, 0.55], 0.6);
  },
};
function dressTable(g, R, x, y, z, w, d) {
  for (let i = 0; i < 4; i++) {
    const px = x + (i < 2 ? -1 : 1) * R.range(0.35, w / 2 - 0.2), pz = z + R.range(-d / 4, d / 4);
    if (i % 2) place(g, [px, y, pz], R() * 3, () => P.bookStack(g, R, R.int(2, 5))); else place(g, [px, y, pz], R() * 3, () => P.openBook(g, 0.9, R.pick(P.BOOKC)));
  }
}
