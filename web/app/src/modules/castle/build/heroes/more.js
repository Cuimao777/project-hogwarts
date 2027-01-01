// Bell tower, library wing, gate towers and the half-buried houses.
import * as H from './common.js';
import { screen } from '../orders.js';
import { bay, stack, ivyMass, brokenCourse, cover } from '../accrete.js';
import { helmRoof } from '../caps.js';
const { K, L, W, opening, PROF, TAU, lerp, clamp, hash, face, uOf, deco } = H;

// ------------------------------------------------------------------ Bell Tower
const bellT = {
  ownTurrets: true,
  style: { wall: 'perpendicular', trim: 'trim_pale', roof: 'slate_blue', spire: 'lead' },
  plan(C, B) {
    B.hero = true;
    for (const F of B.F) for (const u of [3.6, 12.4]) {
      deco(F, u, 121.5, 'gothic', 1.8, 8, { fill: 'blind', tr: 'perpendicular', lights: 2, d: 0.4 });
      deco(F, u, 139.5, 'gothic', 1.8, 8, { fill: 'dark', tr: 'perpendicular', lights: 2, d: 0.8 });
    }
    const c = B.b.center;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, z] = C.plan.toWorld(B.b, sx * 8.6, 0, sz * 8.6).filter((_, i) => i !== 1);
      H.addTurret(C, B, { x, z, r: 1.9, y0: 136, y1: 164, roofH: 16, base: 'corbel', sides: 8, kind: 'needle', mat: 'perpendicular', crockets: true, face: Math.atan2(x - c[0], z - c[1]), wins: false });
    }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY;
    H.blockBody(C, B, { found: { plinth: 0.7 } });
    for (const F of B.F) {
      H.emitDeco(C, B, F);
      for (const y of [118, 130.8, 137.5, 150]) W.course(C, B, F, y, { s: 0.3, far: true });
      for (const y of [82, 94, 106]) W.course(C, B, F, y, { s: 0.2 });
      for (const u of [1.1, 14.9]) {
        let ya = B.skirtTop; while (ya < 120 && !F.exposed(u, ya + 1)) ya += 3;
        const p = F.P(u, 0, 1.5); if (C.site.kept(p[0], p[2], 1, ya, ya + 5)) ya += 8;
        W.buttressAt(C, B, F, u, ya, 134 - ya, { w: 1.8, d: 2.4, kind: 'panelled', drop: ya < 70 ? 20 : 0, top: 'flat', pin: 0, stages: 4 });
      }
      // panelling
      for (let y = 76; y < 116; y += 6) for (const [a, c] of [[2.4, 5.8], [10.2, 13.6]]) H.blindArcade(C, B, F, a, c, y + 1, 4, { bay: 1.7, kind: 'tudor', base: false });
      H.blindArcade(C, B, F, 2.5, 13.5, 150.8, 2.4, { bay: 1.57, kind: 'pointed', base: false });
      H.eave(C, B, F, 'battlement');
    }
    H.deck(C, B, top, 'lead');
    g.at(b.center[0], top, b.center[1], b.yaw);
    // clock stage
    const hw = 6.6, ch = 13;
    g.mat(st.wall).box(-hw, 0, -hw, hw, ch, hw, 'y');
    const sq = [[-hw, hw], [hw, hw], [hw, -hw], [-hw, -hw]];
    g.mat(st.trim).run(sq, PROF.cornice(ch, 0.6, g.lod, -1), { closed: true });
    g.run(sq, PROF.plinth(0, 1, 0.4, g.lod), { closed: true });
    for (let i = 0; i < 4; i++) {
      g.at(0, 0, 0, (i * TAU) / 4); g.move(0, 0, hw);
      g.at(0, 6.6, 0.1); H.clockFace(C, 4.3); g.pop();
      for (const s of [-1, 1]) { g.mat(st.wall).box(s * hw - 0.7, 0, -0.7, s * hw + 0.7, ch + 1, 0.7, 'y'); if (s > 0) L.pin(C, hw, ch + 1, 0, 9, 'crocketed', { w: 1.3 }); }
      // pierced parapet over each dial keeps the bell in view
      K.balustrade(g, -hw + 0.8, hw - 0.8, ch, 0.3, { trim: st.trim, h: 0.9 });
      g.pop();
    }
    // open bell chamber
    g.move(0, ch, 0);
    const bw = 5.4, bh = 12;
    const op = opening('drop', 7.6, 10.6, g.L(10, 5, 3), { rise: 4.2 });
    for (let i = 0; i < 4; i++) {
      g.at(0, 0, 0, (i * TAU) / 4); g.move(0, 0, bw);
      g.mat(st.wall); K.wallWithHoles(g, -bw, 0, bw, bh, [{ x: 0, y: 0.6, op }]);
      g.at(0, 0, -1, Math.PI); K.wallWithHoles(g, -bw, 0, bw, bh, [{ x: 0, y: 0.6, op }]); g.pop();
      H.recess(C, op, 0, 0.6, { trim: st.trim, d: 1, fill: 'none' });
      g.at(0, 0.6, 0); g.mat(st.trim).sweep(op.head, H.hoodProfile(0.3, 0.25, g.lod)); g.pop();
      g.at(0, bh, 0); K.gable(g, bw, 6, 'crocketed', { wall: st.wall, trim: st.trim, t: 0.8 }); g.pop();
      L.pin(C, bw, bh, 0, 8, 'crocketed', { w: 1.1 });
      g.pop();
    }
    // bell frame
    g.mat('oak_h').box(-bw + 0.5, 8.3, -0.4, bw - 0.5, 9.1, 0.4);
    g.mat('oak'); for (const s of [-1, 1]) g.beam([s * 3.9, 8.9, 0], [s * 3.9, bh, 0], 0.4);
    g.mat('timber').floor(-bw, -bw, bw, bw, bh - 0.2, true);
    g.at(0, 7.7, 0); H.bell(C, 2.8); g.pop();
    L.lamp(C, 0, 2, 3, { i: 50, r: 25, max: 1500, glow: 3 });
    C.anchor('great_bell', 0, 6, 0, ['bells', 'audio']);
    g.move(0, bh, 0);
    H.broachSpire(C, bw, 34, { mat: 'lead', trim: st.trim, tiers: 2, t0: 0.25, fs: 2.2, rib: 'leadwork' });
    g.pop();
  },
};

// ------------------------------------------------------------------ Library wing
const library = {
  style: { wall: 'decorated', trim: 'trim_warm', roof: 'slate_band' },
  dress(w, s) {
    // the lower storeys are older work in plainer dress
    if (!w.seeThrough && w.sill < 82) { s.surround = 'gothic'; s.tr = w.width > 2.2 ? 'y' : 'single'; s.gablet = 0; }
    else if (!w.seeThrough && w.sill > 100) { s.tr = 'geometric'; s.lights = 2; }
  },
  plan(C, B) {
    B.hero = true;
    const S = face(B, 's');
    const hero = S.holes.find((h) => h.win?.hero);
    B.heroU = hero.x; B.heroW = hero.win;
    // blind niches in the empty cells of the lower storeys
    deco(S, 14.7, 83.2, 'lancet', 2.0, 4.0, { fill: 'blind', d: 0.8, statue: 4 });
    deco(S, 14.7, 65.4, 'gothic', 2.4, 4.0, { fill: 'infill', d: 0.3 });
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY, S = face(B, 's');
    H.blockBody(C, B, { zones: (F) => (F === S ? [[B.skirtTop, 82, 'romanesque', null, 0, 26.4], [B.skirtTop, 82, 'earlyEnglish', null, 26.4, F.len], [82, top, 'decorated']] : [[B.skirtTop, 82, 'earlyEnglish'], [82, top, 'decorated']]), found: { plinth: 0.6 } });
    H.emitDeco(C, B, S);
    const lines = W.bayLines(S, 7, 3);
    for (const F of B.F) {
      for (const y of [70, 76, 82, 88.6, 100]) W.course(C, B, F, y - 0.2, { s: y > 80 ? 0.3 : 0.2, far: y > 80, kind: y === 82 ? 'band' : undefined, h: 0.5 });
    }
    // hero window dressing: a slender ogee hood following the surround, and a moulded ledge
    S.at(g, B.heroU, 82.7, 0);
    g.mat(st.trim);
    g.run([[-2.7, -0.2], [-2.7, 0.8], [2.7, 0.8], [2.7, -0.2]], g.lod ? [[-0.1, -0.5], [0.05, -0.3], [0.05, -0.05], [-0.1, -0.05]] : [[-0.3, -0.6, 0.6], [-0.1, -0.5, 0.7], [0, -0.4, 0.8], [0.06, -0.32], [0.08, -0.2], [0.06, -0.1], [0, -0.05]]);
    g.floor(-2.7, -0.2, 2.7, 0.8, -0.05);
    for (const s of [-2.1, -0.7, 0.7, 2.1]) { g.at(s, -0.5, 0); K.corbel(g, 0.3, 0.7, 0.8, 3); g.pop(); }
    { const hw = 2.42, y0 = 1.8, y1 = 5.3, left = H.curve([-hw, y0], [-hw, y0 + 2.5], [-0.2, y1 - 1.9], [0, y1], g.L(14, 8, 4));
      const path = [[-hw, y0 - 0.4], ...left, ...left.slice(0, -1).reverse().map((p) => [-p[0], p[1]]), [hw, y0 - 0.4]];
      g.sweep(path, g.lod ? [[0, -0.1, 0.6], [0.08, 0.2], [0.22, -0.1]] : [[0, -0.1, 0.6], [0.02, 0.08, 0.65], [0.06, 0.1, 0.7], [0.07, 0.2], [0.12, 0.23], [0.17, 0.2], [0.19, 0.14], [0.28, -0.1]], { caps: true, crease: 40 });
      for (const s of [-1, 1]) {
        K.boss(g, s * (hw + 0.12), y0 - 0.52, 0, 0.2);
        if (g.lod === 0) for (let i = 4; i < 12; i += 2) { const p = left[i], q = left[i + 1]; const dx = (q[0] - p[0]) * -s, dy = q[1] - p[1], l = Math.hypot(dx, dy); const Y = [dx / l, dy / l, 0], o = [-s * 0 - (dy / l) * -s, Math.abs(dx / l) + 0.5, 0.6]; const dd = o[0] * Y[0] + o[1] * Y[1]; let Z = [o[0] - Y[0] * dd, o[1] - Y[1] * dd, o[2]]; const zl = Math.hypot(...Z); Z = Z.map((v) => v / zl); const X = [Y[1] * Z[2] - Y[2] * Z[1], Y[2] * Z[0] - Y[0] * Z[2], Y[0] * Z[1] - Y[1] * Z[0]]; g.frame([s * (-p[0] + 0.18), p[1] + 0.12, 0.1], X, Y, Z); K.crocket(g, 0.3); g.pop(); }
      }
      K.stoneFinial(g, 0, y1 + 0.1, 0.1, 0.32); }
    g.pop();
    S.take(B.heroU - 3.2, 81, B.heroU + 3.2, 89);

    // centrepiece: one great gabled bay gathering the middle lights above the study floor
    const mid = (lines[3] + lines[4]) / 2;
    const centre = screen(C, B, S, mid - 3.5, mid + 3.5, 88.9, top + 4.5, [{ u: mid, w: 5.2 }], { d: 1.1, crown: 'gable', pitch: 1.2, reach: 5.5, pin: 9, wall: 'decorated', noBrackets: true });
    // older western work gathered under a pair of tall arches
    const w0 = (lines[1] + lines[2]) / 2, w1 = (lines[2] + lines[3]) / 2;
    screen(C, B, S, w0 - 3.2, w1 + 3.2, B.skirtTop, 82.4, [{ u: w0, w: 4.4 }, { u: w1, w: 4.2 }], { d: 1.1, crown: 'flat', ground: true, wall: 'romanesque', arch: 'tudor', deco: true });
    if (W.frontFree(C, B, S, mid, 4, 1.6, 68.6, 76.5, { pad: 0.1 })) H.oriel(C, B, S, mid, 70.8, { w: 4.2, h: 4.4 });

    lines.forEach((u, i) => {
      if (u < 3 || u > S.len - 3) return;
      const nearHero = Math.abs(u - B.heroU) < 6;
      if (nearHero) { // carry the pier above the hero storey only
        S.at(g, u, 89.6, 0); const t = K.buttress(g, { w: 1.2, d: 1.6, h: top - 89.6, kind: 'gabled', wall: st.wall, trim: st.trim, top: 'flat', stages: 2 });
        g.mat(st.trim); K.corbelFoot(g, 1.2, 1.6, 1.4); L.pin(C, 0, t.y, t.z, 8, 'crocketed', { w: 1.1 }); g.pop(); return;
      }
      let ya = B.skirtTop; while (ya < 95 && !S.exposed(u, ya + 1)) ya += 3;
      if (top - ya < 10) return;
      S.at(g, u, ya, 0);
      const p = g.tp(0, 0, 6.5);
      const fly = ya < 70 && i >= 2 && i <= 3 && !C.site.blocked(p[0], p[2], 1.5, 64, 100, b) && !C.site.kept(p[0], p[2], 1.2, 64, 100);
      if (fly) {
        g.mat(st.wall).box(-0.7, -2, -0.3, 0.7, top - ya, 1.5, 'zy');
        L.pin(C, 0, top - ya, 0.7, 9, 'crocketed', { w: 1.3 });
        const t = K.flyingButtress(g, { span: 6.2, y0: 21, y1: 30, t: 1.0, pierW: 2.2, pierD: 3.2, base: -20, tiers: 1, wall: st.wall, trim: st.trim, pierced: true, crockets: true, rise: 3, ground: -1, depth: 1.0, niche: false });
        // the lower storeys are an older, solid raking buttress pierced by a passage arch
        const web = [[0.8, -20], [1.9, -20], [1.9, 3.2]], n = g.L(8, 5, 3);
        for (let k = 1; k < n; k++) { const a = Math.PI - (k / n) * Math.PI; web.push([3.2 + Math.cos(a) * 1.3, 3.2 + Math.sin(a) * 1.6]); }
        web.push([4.5, 3.2], [4.5, -20], [5.2, -20], [5.2, 12], [0.8, 21]);
        g.mat('romanesque').slabX(web, -0.75, 0.75);
        g.mat(st.trim).slabX([[5.2, 11.9], [5.2, 12.25], [0.8, 21.25], [0.8, 20.9]], -0.85, 0.85);
        g.mat('romanesque').box(-1.4, -20, 4.5, 1.4, 8, 9.6, 'yY'); g.mat(st.trim).taper(0, 7.05, 8, 9.2, 2.9, 5.2, 2.1, 3.9, -0.55, 0, '');
        if (g.lod < 2) { g.mat(st.trim); for (const s of [-1, 1]) { g.at(s * 0.75, -0.6, 3.2, (s * Math.PI) / 2); g.sweep(opening('round', 2.6, 5.1, 6, { rise: 1.3 }).path.map((q) => [q[0], q[1] > 3.79 ? 3.8 + (q[1] - 3.8) * 1.23 : q[1]]), [[0, -0.05, 0.7], [0.1, 0.12], [0.35, 0.12], [0.4, 0]]); g.pop(); } }
        L.pin(C, 0, t.y, t.z, 11, 'crocketed', { w: 1.8 });
        L.nicheAt(C, 0, 14.5, 7.8, 1.05, i);
        L.gargoyleAt(C, 0, 23, 7.75, 0.95, i);
        C.solid(-1.4, -1, 4.5, 1.4, 20, 9.6); C.solid(-0.75, -1, 0, 0.75, 10, 1.9);
      } else {
        const t = K.buttress(g, { w: 1.5, d: 2.2, h: top - ya, kind: 'gabled', wall: st.wall, trim: st.trim, drop: ya < 70 ? 20 : 0, top: 'flat', stages: 3 });
        L.pin(C, 0, t.y, t.z, 8, 'crocketed', { w: 1.2 });
        L.gargoyleAt(C, 0, top - ya - 0.8, 0.95, 0.95, i);
        if (ya < 70) C.solid(-0.75, -1, 0, 0.75, 10, 2);
      }
      g.pop(); S.take(u - 0.8, ya, u + 0.8, top);
    });
    // traceried frieze between the library lights and the upper floor is too tight; banners hang on the blank east end instead
    W.banner(C, S, 53.6, 104, 2.4, 8, 2, 0.5);
    for (const F of [S, face(B, 'n')]) H.eave(C, B, F, 'parapet');
    const R = H.roofFrame(C, B);
    const span = R.span - 1.2, rh = 19;
    H.gableRoof(C, { len: R.len, span, h: rh, mat: st.roof, wall: st.wall, trim: st.trim, gable: 'crocketed', eave: 0.1, kick: 0, crest: 1.4,
      gableFn: () => { const op = opening('circle', 6, 6, g.L(8, 4, 3)); g.mat(st.wall); H.gableWall(g, span / 2, rh, [{ x: 0, y: 4, op }]); H.recess(C, op, 0, 4, { trim: st.trim, tr: 'rayonnant', flags: 66, art: 2, group: 'castle:glow1', glow: 2 }); K.gable(g, span / 2, rh, 'crocketed', { wall: st.wall, trim: st.trim, noWall: true, t: 0.8 }); } });
    // wall dormers stepping down from the centrepiece
    for (let i = 0; i < lines.length - 1; i++) {
      const x = (lines[i] + lines[i + 1]) / 2 - S.len / 2, k = Math.abs(i - 3);
      if (!(i === 3 && centre) && i % 2 === 1) L.xlight(C, 'dorms_gablet', x, 0.6, span / 2 - 0.6, { s: k === 2 ? 1.8 : 1.3, lit: 0.85 });
      else if (i !== 3) L.xlight(C, 'lucarne_c', x, rh * 0.5, (span / 2) * 0.5, { s: 1.3 });
      if (i % 2) L.xlight(C, 'dorms_gablet', x, 0.6, -span / 2 + 0.6, { s: 1.5, yaw: Math.PI });
    }
    H.flecheAt(C, 0, rh - 1.5, 0, 2.4, 30, { mat: 'copper_dark', below: 2, vane: 1 });
    H.flecheAt(C, -17, rh - 1.2, 0, 1.4, 16, { mat: 'lead', below: 2 });
    for (const x of [-22, 18, 23]) L.chimneyAt(C, x, rh - 1, 0, 6 + (x > 20 ? 3 : 0), 'cluster', { s: 1.5, smoke: true, shallow: true });
    g.pop();
    W.ivy(C, S, 27, 6, 63.4, 6);
    W.ivy(C, S, 54.5, 5.5, 63.4, 14);
    for (const F of B.F) if (F !== S) W.scatter(C, B, F, 64, 104);
  },
};

// ------------------------------------------------------------------ gate towers
const gate = (far) => ({
  ownTurrets: true,
  style: { wall: far ? 'rubble' : 'romanesque', trim: far ? 'trim' : 'trim_warm', roof: far ? 'slate_moss' : 'slate_purple', merlon: 'plain' },
  plan(C, B) {
    B.hero = true; const b = B.b, s = far ? -1 : 1, x = b.center[0] + s * (b.size[0] / 2);
    // twin drum towers clasping the gorge face
    for (const k of [-1, 1]) H.addTurret(C, B, { x: x + s * 0.5, z: b.center[1] + k * (b.size[1] / 2 + 1.5), r: 3.6, y0: 64, y1: b.topY + 6 + (k > 0 ? 4 : 0), roofH: 16, base: 'ground', gy: 30, kind: far ? 'flare' : 'bell', mat: far ? 'slate_moss' : 'slate_purple', crown: far ? (k > 0 ? 'hoard' : 'open') : (k > 0 ? 'battle' : 'pepper'), fire: true, face: (s * Math.PI) / 2, spread: 3.5, winEvery: 11, winFrom: 70, ...(k > 0 && far ? { flag: 3, keepFlag: true } : {}) });
    const F = face(B, far ? 'w' : 'e');
    deco(F, F.len / 2, 84, 'round', 2, 4.5, { fill: 'blind', d: 0.8, statue: 2 });
    // paired lights and blocked openings loosen the single column on the flanks
    for (const side of ['s', 'n']) {
      const S = face(B, side), m = S.len / 2;
      cover(C, S, m - 1, 76, m + 1, 80);
      deco(S, m - 1.6, 77.4, 'round', 1.3, 2.8, { fill: 'glass', d: 0.6 }); deco(S, m + 1.6, 77.4, 'round', 1.3, 2.8, { fill: 'glass', d: 0.6 });
      deco(S, m, 83.2, 'round', 2.6, 4, { fill: 'infill', d: 0.4 });
      const o = (side === 's') !== far ? 1 : -1; deco(S, m + o * 0.4, 101.6, 'round', 1.2, 2.6, { fill: 'glass', d: 0.6 }); deco(S, m + o * 2.8, 102, 'round', 1.0, 2.0, { fill: 'dark', d: 0.6 });
    }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY;
    H.blockBody(C, B, { found: { plinth: 0.8, mat: 'footing' }, zones: far ? [[B.skirtTop, 88, 'whin'], [88, top, 'rubble']] : [[B.skirtTop, 88, 'romanesque'], [88, top, 'sand']] });
    for (const F of B.F) {
      H.emitDeco(C, B, F);
      W.course(C, B, F, 88, { kind: 'band', s: 0.3, h: 0.5, far: true });
      for (const y of [75.4, 105.4]) brokenCourse(C, B, F, y, F.uoff, { kind: 'band' });
      if (F.side === 's' || F.side === 'n') {
        const m = F.len / 2, inner = (F.side === 's') !== far ? 3.2 : F.len - 3.2;
        bay(C, B, F, m, 2.4, 88.4, 100.2, { d: 1.3, crown: 'shed', tall: true, wall: far ? 'romanesque' : 'rubble', arch: 'round' });
        stack(C, B, F, inner, 70, top + 1, { w: 2.8, d: 1.6, up: 9, wall: far ? 'rubble' : 'romanesque', kind: 'twin' });
        if (F.side === 's') ivyMass(C, F, 1, F.len - 2, 63.4, 26);
      }
      H.eave(C, B, F, 'machicolation');
      for (const h of F.holes) if (h.gate) {
        F.at(g, h.x, h.y, 0);
        // bretèche over the gate
        g.mat(st.wall).box(-3.2, 6.2, 0, 3.2, 9, 1.4, 'z');
        for (let i = -2; i <= 2; i++) { g.at(i * 1.4, 6.2, 0); g.mat(st.trim); K.corbel(g, 0.5, 1.4, 1.3, 3); g.pop(); }
        for (let i = -1; i <= 1; i++) L.merl(C, i * 2.3, 9, 1.4, 1.5);
        L.reliefAt(C, 0, 6.6, 1.4, 2.6, 2);
        if (h.door.bridge === 'gorge_bridge' && h.y < 80) for (const s of [-1, 1]) L.brazierAt(C, s * 3.0, 0, 1.6, { s: 1.0, col: false });
        g.pop();
      }
      W.scatter(C, B, F, 64, top - 3, { density: 260 });
    }
    H.deck(C, B, top);
    g.at(b.center[0], top, b.center[1]);
    if (!far) {
      g.mat(st.wall).box(-5.5, 0, -6, 5.5, 5, 6, 'yY');
      for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); for (const s of [-2.2, 2.2]) L.xlight(C, 'xwin_r', s, 1.3, i % 2 ? 5.5 : 6, { s: 1.3 }); g.pop(); }
      g.at(0, 5, 0); helmRoof(C, 5.6, 21, { mat: 'slate_purple', wall: 'sand', trim: st.trim, win: 'xwin_pr', fs: 2 }); g.pop();
    } else {
      for (const [x, z] of [[-4, -5], [-4, 5], [4, 0]]) L.brazierAt(C, x, 0, z, { s: 1.6 });
      g.at(2, 0, 0); H.lanternStage(C, 3, 6, { wall: st.wall, trim: st.trim, arch: 'round' }); g.move(0, 6, 0); H.greatSpire(C, 3.6, 14, { mat: 'lead', kind: 'bell', sides: 0, vane: 0 }); g.pop();
    }
    g.pop();
  },
});

// ------------------------------------------------------------------ half-buried
const vault = {
  style: { wall: 'footing', trim: 'trim_dark' },
  build(C, B) {
    const g = C.g, b = B.b;
    for (const F of B.F) { W.skin(C, B, F, b.baseY - 20, b.topY, 'footing'); W.openings(C, B, F); }
    const S = face(B, 's');
    g.mat('footing'); S.mould(g, -1, S.len + 1, [[1.0, b.topY - 1.2], [1.2, b.topY - 0.6], [1.2, b.topY + 1], [-3, b.topY + 4]]);
    const xs = S.holes.map((h) => h.x).sort((a, c) => a - c);
    for (let i = 0; i < xs.length - 1; i++) { const u = (xs[i] + xs[i + 1]) / 2; if (xs[i + 1] - xs[i] < 5) continue; S.at(g, u, b.baseY, 0); K.buttress(g, { w: 1.6, d: 3, h: 8, kind: 'raking', wall: 'footing', drop: 20 }); g.pop(); }
    H.deck(C, B, b.topY, 'footing');
    g.at(b.center[0], b.topY, b.center[1]); g.mat('footing').taper(0, -2, 0, 8, b.size[0], b.size[1] - 4, b.size[0] - 6, b.size[1] - 10, -3); g.pop();
  },
};
const sett = {
  style: { wall: 'rubble', trim: 'trim_warm' },
  build(C, B) {
    const g = C.g, b = B.b, F = B.F[0], [x, z] = b.center, r = b.radius;
    W.weather(C, B, F, b.baseY - 20, b.topY);
    W.skin(C, B, F, b.baseY - 25, b.topY, 'rubble'); W.openings(C, B, F);
    g.mat('footing'); F.mould(g, 0, F.len, [[3, b.baseY - 30], [3, b.baseY - 12], [0.6, b.baseY], [0, b.baseY + 1]]);
    g.at(x, b.topY, z);
    g.mat('trim_warm').lathe([[r, -0.4], [r + 0.4, -0.2], [r + 0.4, 0.2], [r, 0.4]], { seg: 40 });
    g.mat('turf').grid(40, 8, (u, v) => { const a = u * TAU, rr = (r + 0.3) * (1 - v), n = Math.sin(a * 5 + v * 7) * 0.25; return [Math.sin(a) * rr, 0.3 + 3.6 * Math.sin(v * 1.57) + n * (1 - v), Math.cos(a) * rr]; }, { wrapU: true });
    L.chimneyAt(C, 3, 2.5, -2, 4, 'round', { smoke: true, shallow: true }); L.chimneyAt(C, -4, 2.5, 1, 3, 'round', { shallow: true });
    g.pop();
    W.ivy(C, F, H.uAt(F, 20), 20, b.topY - 5, 5.3, 'hang');
  },
};

export const MORE = { bell_tower: bellT, library_wing: library, bridge_tower: gate(false), far_gate_tower: gate(true), slytherin_vault: vault, badger_sett: sett };
