// Great Hall and entrance front.
import * as H from './common.js';
import { screen } from '../orders.js';
const { K, L, W, opening, PROF, TAU, lerp, clamp, hash, face, uOf, deco } = H;

// ------------------------------------------------------------------ Great Hall
const BAYS = Array.from({ length: 10 }, (_, i) => -92.5 + i * 9); // buttress lines in z
const greatHall = {
  ownTurrets: true,
  style: { wall: 'earlyEnglish', trim: 'trim_warm', roof: 'slate_band', pinnacle: 'crocketed' },
  plan(C, B) {
    B.hero = true; B.skirtTop = 65;
    const Wf = face(B, 'w'), N = face(B, 'n'), S = face(B, 's'), E = face(B, 'e');
    // west: triforium blind arcade handled in build; reserve flyer zone
    H.reserve(C, Wf, uOf(Wf, -50, -76), uOf(Wf, -50, -8), 9.5, 60, 110);
    // north front: statue niches and blind lancets flanking the great window
    for (const s of [-1, 1]) {
      deco(N, 17 + s * 11.2, 72, 'lancet', 2.6, 13, { fill: 'blind', tr: 'y', d: 0.5 });
      deco(N, 17 + s * 11.2, 88.5, 'lancet', 2.4, 8, { fill: 'blind', d: 0.9, statue: s < 0 ? 0 : 1 });
      for (const k of [0, 1]) deco(N, 17 + s * (5 + k * 3.4), 65.6, 'lancet', 1.8, 3.2, { fill: 'blind', d: 0.7, statue: (k + (s > 0 ? 2 : 3)) % 6 });
      deco(N, 17 + s * 8.6, 92, 'circle', 3, 3, { fill: 'glass', tr: 'wheel', d: 0.5, group: 'castle:glow1', flags: 66, art: 2, gain: 1.2 });
      deco(S, 17 + s * 12, 80, 'lancet', 2.6, 14, { fill: 'blind', tr: 'y', d: 0.5 });
      deco(S, 17 + s * 12, 68, 'lancet', 2.2, 6, { fill: 'blind', d: 0.8, statue: true });
    }
    // east face (mostly hidden): blind echoes of the west windows where exposed
    for (let i = 0; i < 9; i++) { const z = -88 + i * 9, u = uOf(E, -16, z); if (E.exposedRect(u - 3, 70, u + 3, 98)) deco(E, u, 70, 'gothic', 4.5, 16, { fill: 'blind', tr: 'geometric', lights: 4 }); }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY, Wf = face(B, 'w'), N = face(B, 'n'), S = face(B, 's'), E = face(B, 'e');
    H.blockBody(C, B, { found: { plinth: 0.6, mat: 'footing' } });
    for (const F of B.F) H.emitDeco(C, B, F);

    // courses
    for (const F of B.F) { W.course(C, B, F, 69.4, { s: 0.3, far: true }); W.course(C, B, F, 91.6, { s: 0.25, far: true }); }
    // ---- west flank
    for (let i = 0; i < 9; i++) {
      const z = -88 + i * 9, u = uOf(Wf, -50, z);
      if (!Wf.exposed(u, 80)) continue;
      H.blindArcade(C, B, Wf, u - 3.3, u + 3.3, 66.6, 2.5, { bay: 1.65, kind: 'pointed', shafts: 'shaft' });
      H.blindArcade(C, B, Wf, u - 3.4, u + 3.4, 89.2, 2.0, { bay: 1.36, kind: 'trefoil', base: false, force: true, arch: { maxRise: 1 } });
      for (const s of [-1, 1]) H.blindArcade(C, B, Wf, u + s * 2.75 - 0.8, u + s * 2.75 + 0.8, 93, 4.2, { bay: 1.6, kind: 'lancet', base: false, force: true });
      Wf.at(g, u, 92.5, 0); L.perch(C, 0, 0, -0.1, ['owl']); g.pop();
    }
    BAYS.forEach((z, i) => {
      const u = uOf(Wf, -50, z);
      if (!Wf.exposed(u, 90)) return;
      Wf.at(g, u, 64, 0);
      // wall pier
      g.mat(st.wall).box(-0.8, -3, -0.3, 0.8, 38, 1.1, 'zyY');
      g.mat(st.trim).run([[-0.8, -0.3], [-0.8, 1.1], [0.8, 1.1], [0.8, -0.3]], PROF.cornice(38.4, 0.25, g.lod, -0.3)); g.box(-0.8, 37.9, -0.3, 0.8, 38.4, 1.1, 'zy');
      H.cluster(g, 0, 6, 26, 1.1, 0.35, 'shaft', st.trim);
      L.pin(C, 0, 38.4, 0.4, 9, 'crocketed', { w: 1.4 });
      L.gargoyleAt(C, 0, 37.4, 1.05, 1.0, i);
      const p = g.tp(0, 0, 7);
      if (!C.site.solidAt(p[0], 70, p[2], b, 2.5) && !C.site.kept(p[0], p[2], 1.5, 64, 70)) {
        const t = K.flyingButtress(g, { span: 7, y0: 24, y1: 34, t: 0.9, pierW: 1.9, pierD: 3.0, base: -20, tiers: 2, gap: 11, wall: st.wall, trim: st.trim, pierced: true, crockets: true, rise: 3.5, ground: -0.6, niche: false });
        L.pin(C, 0, t.y, t.z, 12, 'crocketed', { w: 1.7 });
        for (const s of [-1, 1]) L.pin(C, s * 0.7, t.y, t.z + 1.2, 4, 'needle');
        L.nicheAt(C, 0, 16.5, 8.5, 0.95, i);
        L.gargoyleAt(C, 0, 26.6, 8.45, 0.95, i + 1);
        C.solid(-1, -1, 5.5, 1, 20, 9.5);
        C.ice([-0.5, 24.5, 5.5], [-0.5, 33, 1.2], 0.6);
      }
      g.pop();
      W.streak(Wf, u - 0.8, u + 0.8, 101, 10, 0.7);
    });
    // east flank piers where visible
    BAYS.forEach((z) => { const u = uOf(E, -16, z); if (E.exposed(u, 101) && E.exposed(u, 90)) { E.at(g, u, 64, 0); g.mat(st.wall).box(-0.8, 20, -0.3, 0.8, 38.4, 1.1, 'z'); L.pin(C, 0, 38.4, 0.4, 9, 'crocketed', { w: 1.4 }); g.pop(); } });

    // ---- parapets
    for (const F of [Wf, E]) {
      g.mat(st.trim);
      for (const [a, c] of F.spans(0, F.len, top - 1.5, top, { holes: false })) {
        F.mould(g, a, c, PROF.cornice(top, 0.7, g.lod, -1.5));
        F.at(g, 0, top, 0); K.balustrade(g, a, c, 0, 0.5, { trim: st.trim, h: 1.6, t: 0.4 });
        if (C.rec) for (let x = a + 0.5; x < c; x += 1.0) C.put('corbel_s', x, -1.0, 0, { s: 1.6 });
        g.pop(); C.ice(F.P(a, top - 0.5, 0.7), F.P(c, top - 0.5, 0.7), 0.9);
      }
      H.capStrip(C, F, top, 0.5, 3);
    }

    // ---- fronts
    for (const [F, north] of [[N, true], [S, false]]) {
      for (const u of [8.6, 25.4]) {
        const uu = north ? u : u < 17 ? 8.2 : 25.8;
        F.at(g, uu, 64, 0);
        const t = K.buttress(g, { w: 1.8, d: north ? 2.6 : 1.6, h: 38, kind: 'gabled', wall: st.wall, trim: st.trim, drop: 20, top: 'flat', stages: 4 });
        L.pin(C, 0, t.y, t.z, 10, 'crocketed', { w: 1.5 });
        g.pop(); F.take(uu - 1, 64, uu + 1, 102);
      }
      H.blindArcade(C, B, F, 2.5, 31.5, 99.6, 1.8, { bay: 1.45, kind: 'pointed' });
      if (north) {
        // gallery of kings-like band is blocked by the low window; flank with small arcading
        F.at(g, 17, 0, 0);
        // enclosing relieving arch over the rose
        g.mat(st.trim); g.at(0, 90, 0);
        const enc = opening('gothic', 12.4, 11.5, g.L(12, 6, 3), { rise: 7.5 });
        g.sweep(enc.path, [[0, -0.1, 0.6], [0.15, 0.35], [0.45, 0.45], [0.7, 0.2], [0.8, -0.1]]);
        g.pop(); g.pop();
      } else {
        H.blindArcade(C, B, F, 10, 24, 66.5, 8, { bay: 2.8, kind: 'lancet', shafts: true });
      }
    }
    // ---- roof
    H.roofFrame(C, B);
    const span = 31, rh = 25, len = 92;
    H.gableRoof(C, { len, span, h: rh, mat: st.roof, wall: st.wall, trim: st.trim, gable: 'crocketed', eave: 0.1, kick: 0, crest: 1.8,
      gableFn: (e) => {
        const hw = 17, hh = 26.5;
        const holes = [];
        const seg = g.L(8, 4, 3);
        if (e === 1) { // north: rose + lancets
          holes.push({ x: 0, y: 4, op: opening('circle', 7, 7, seg), o: { tr: 'flowing', group: 'castle:glow0', flags: 66, art: 2, gain: 1.3 } });
          for (const s of [-1, 1]) holes.push({ x: s * 6.5, y: 2, op: opening('lancet', 2, 7, seg), o: { tr: 'single', group: 'castle:glow1' } });
          holes.push({ x: 0, y: 14, op: opening('lancet', 1.8, 5, seg), o: { fill: 'blind', back: st.wall } });
        } else {
          for (let k = -2; k <= 2; k++) holes.push({ x: k * 3, y: 2.5, op: opening('lancet', 2, 12 - Math.abs(k) * 3.6, seg), o: { tr: 'single', group: 'castle:glow' + (Math.abs(k) % 3), gain: 1.3 } });
          holes.push({ x: 0, y: 16.5, op: opening('circle', 3, 3, seg), o: { tr: 'wheel', group: 'castle:glow2' } });
        }
        g.mat(st.wall); H.gableWall(g, hw, hh, holes);
        for (const q of holes) { H.recess(C, q.op, q.x, q.y, { trim: st.trim, d: 0.7, glow: 2, ...q.o }); if (q.o.fill === 'blind') L.statueAt(C, q.x, q.y, -0.3, 3.2, 3); }
        K.gable(g, hw, hh, 'crocketed', { wall: st.wall, trim: st.trim, t: 1.2, up: 1.0, noWall: true, finial: false });
        // close the gap between roof and wider gable
        g.mat(st.wall); g.at(0, 0, -1.2, Math.PI); g.triangle([-hw, 0, 0], [hw, 0, 0], [0, hh, 0]); g.pop();
        g.mat(st.trim).mould(-hw, hw, PROF.cornice(0.3, 0.5, g.lod, -0.5));
        L.pin(C, 0, hh, -0.6, 9, 'crocketed', { w: 1.5 });
        for (const s of [-1, 1]) for (const t of [0.35, 0.68]) L.pin(C, s * hw * (1 - t), hh * t + 0.3, -0.6, 5, 'needle', { w: 0.9 });
        L.perch(C, 6, 0.3, 0.2, ['roof']);
      } });
    // lucarnes high on the roof
    for (const s of [-1, 1]) for (let i = -3; i <= 3; i++) { if (i === 0 || (i + 3) % 2) continue; const zz = span / 2 * 0.62; L.xlight(C, 'lucarne_c', i * 11, rh * 0.38 - 0.5, s * zz, { s: 1.7, yaw: s > 0 ? 0 : Math.PI, lit: 1, group: 'castle:glow' + ((i + 3) % 3) }); }
    // great flèche
    g.at(-8, rh - 3, 0);
    g.mat('lead').lathe([[6.5, -8], [4.2, 0], [3.8, 3]], { seg: 8, a0: Math.PI / 8, flat: true, faceUV: true });
    g.move(0, 3, 0);
    H.lanternStage(C, 3.8, 9, { wall: 'leadwork', trim: 'leadwork', open: true, pins: 8, gablets: 1.0, fill: 0.62, base: false });
    H.beacon(C, 1.5, 6, { group: 'castle:glow0', mat: 'lamp' });
    L.lamp(C, 0, 4, 0, { i: 40, r: 25, max: 1200, glow: 3, group: 'castle:glow0' });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; L.statueAt(C, Math.sin(a) * 4.6, -1.5, Math.cos(a) * 4.6, 3, i, a); }
    g.move(0, 9, 0);
    H.lanternStage(C, 2.9, 5, { wall: 'leadwork', trim: 'leadwork', pins: 5, group: 'castle:glow1', base: false });
    g.move(0, 5, 0);
    H.greatSpire(C, 3.2, 30, { mat: 'lead', kind: 'needle', tiers: 1, t0: 0.08, crockets: true, trim: 'leadwork', fs: 2.2 });
    g.pop();
    // secondary flèche over the north end
    H.flecheAt(C, 30, rh - 1.5, 0, 1.6, 18, { mat: 'lead', vane: 3 });
    g.pop();
  },
};
function hallTurrets(C, B) {
  const st = B.st;
  for (const [x, z, h] of [[-51.5, -99.5, 116], [-15.5, -99.8, 112], [-51.5, -4.5, 114], [-15.5, -5, 110]]) {
    const south = z > -50 && x > -20;
    H.addTurret(C, B, { x, z, r: 3.3, y0: south ? 104 : 64, y1: h, roofH: 22, base: south ? 'corbel' : 'ground', sides: 8, kind: 'spire', mat: 'earlyEnglish', crockets: true, pins: 7, tiers: 1, crown: 'lantern', face: Math.atan2(x + 33, z + 52), spread: 3, every: 12, winEvery: 12 });
  }
}
{ const p = greatHall.plan; greatHall.plan = (C, B) => { p(C, B); hallTurrets(C, B); }; }

// ------------------------------------------------------------------ Entrance front
const entrance = {
  ownTurrets: true,
  style: { wall: 'romanesque', trim: 'trim_warm', roof: 'slate_moss', spire: 'slate_moss' },
  dress(w, s) { s.surround = 'norman'; if (w.pos[1] > 93) { s.surround = 'gothic'; } },
  plan(C, B) {
    B.hero = true;
    const N = face(B, 'n'); // u = 16 - x
    const d = N.holes.find((h) => h.great); d.custom = true;
    N.take(16 - 7.4, 60, 16 + 7.4, 83);
    // flanking lights to enrich the sparse grid: paired with each real window
    for (const s of [-1, 1]) {
      for (const y of [65.4, 77.4]) deco(N, 16 + s * 12.3, y, 'round', 1.5, 2.9, { fill: y === 77.4 && s > 0 ? 'infill' : 'glass', d: 0.5, lit: 0.75 });
      deco(N, 16 + s * 12.3, 95.4, 'lancet', 1.5, 3, { fill: 'glass', tr: 'single' });
      // tall niches flanking the axis over the portal
      deco(N, 16 + s * 4.1, 84.2, 'lancet', 1.9, 7.5, { fill: 'blind', d: 0.9, statue: s < 0 ? 3 : 5 });
      deco(N, 16 + s * 4.1, 94.6, 'lancet', 1.6, 4.0, { fill: 'glass', tr: 'single', lit: 1, group: 'castle:glow1' });
    }
    deco(N, 16 + 8.7, 77.35, 'round', 1.6, 2.9, { fill: 'infill', d: 0.3 }); // blocked window
    H.addTurret(C, B, { x: 15, z: -90.5, r: 2.6, y0: 88, y1: 110, roofH: 15, base: 'corbel', kind: 'bell', mat: 'slate_moss', crown: 'battle', face: Math.PI * 0.85, winEvery: 9 });
    H.addTurret(C, B, { x: -13.5, z: -90.5, r: 2.4, y0: 92, y1: 108, roofH: 13, base: 'corbel', sides: 8, kind: 'spire', crown: 'helm', mat: 'slate_blue', wall: 'decorated', face: -Math.PI * 0.8, pins: 5 });
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY, N = face(B, 'n');
    H.blockBody(C, B, { zones: [[B.skirtTop, 94, 'romanesque'], [94, top, 'perpendicular']], found: { plinth: 0.5 } });
    H.emitDeco(C, B, N);
    for (const y of [70, 76, 82, 88]) W.course(C, B, N, y - 0.1, { kind: 'roll', s: 0.18, far: true, cuts: y < 82 ? [[8.6, 23.4]] : [] });
    for (const F of B.F) W.course(C, B, F, 94, { kind: 'band', s: 0.35, h: 0.5, far: true });
    // pilasters dividing the front
    // a later frontispiece carries the portal axis up into the gable
    const front = screen(C, B, N, 9.5, 22.5, 77.5, top, [{ u: 11.9, w: 2.7 }, { u: 16, w: 3.6 }, { u: 20.1, w: 2.7 }], { d: 1.0, crown: 'none', ground: false, noBrackets: true, wall: 'decorated', arch: 'gothic', deco: true });
    for (const x of front ? [-10.6, 10.6] : [-6.6, 6.6, -10.6, 10.6]) {
      const u = 16 - x, y0 = Math.abs(x) < 8 ? 82 : B.skirtTop;
      N.at(g, u, y0, 0); K.buttress(g, { w: 1.1, d: 0.9, h: 99 - y0, kind: 'stepped', stages: 2, wall: st.wall, trim: st.trim, drop: y0 < 70 ? 10 : 0, top: 'flat' });
      if (y0 > 70) { g.mat(st.trim); K.corbelFoot(g, 1.1, 0.9, 1.5); }
      L.pin(C, 0, 99 - y0 + 1, 0.2, 6, 'crocketed'); g.pop();
    }
    // interlaced arcading
    for (const s of [-1, 1]) for (const y of [65.4, 71.4]) H.blindArcade(C, B, N, 16 + s * 13.6 - 0.1, 16 + s * 15.5, y, 3, { bay: 1.8, kind: 'round' });
    portal(C, B, N);
    // crown
    for (const F of B.F) H.eave(C, B, F, 'battlement');
    H.deck(C, B, top, 'lead');
    // central gabled frontispiece rising over the portal axis
    N.at(g, 16, top, 0.3);
    g.at(0, 0, -9, Math.PI / 2);
    H.gableRoof(C, { len: 18, span: 13, h: 13, mat: st.roof, wall: 'perpendicular', trim: st.trim, gable: 'crocketed', eave: 0.2, ends: [true, false], crest: 1.2, kick: 0,
      gableFn: () => {
        const op = opening('circle', 5, 5, g.L(8, 4, 3)), holes = [{ x: 0, y: 1.5, op }];
        g.mat('perpendicular'); H.gableWall(g, 6.5, 13, holes);
        H.recess(C, op, 0, 1.5, { trim: st.trim, tr: 'rayonnant', group: 'castle:glow0', flags: 66, art: 2, gain: 1.4, glow: 2.5 });
        K.gable(g, 6.5, 13, 'crocketed', { wall: 'perpendicular', trim: st.trim, noWall: true, t: 0.8 });
        L.statueAt(C, 0, 15, -0.4, 3, 3);
      } });
    g.pop(); g.pop();
    g.at(0, top, -72);
    H.hipRoof(C, { len: 29, span: 33, h: 15, mat: st.roof, eave: 0.1, hip: 14, finials: false });
    H.flecheAt(C, 0, 13, 4, 2.2, 26, { mat: 'copper_dark', flag: 4 });
    for (const s of [-1, 1]) { L.chimneyAt(C, s * 10, 4, 8, 12, 'octagonal', { s: 1.5, smoke: true }); L.xlight(C, 'dorm_gablet', s * 10.5, 2.5, -13.5, { s: 1.5, yaw: Math.PI, lit: 1 }); }
    g.pop();
    // enclosing arches binding the central lights into one vertical accent
    if (front) { N.at(g, 16, top, 1.0); for (const s of [-1, 1]) L.pin(C, s * 6.1, 0, -0.3, 8, 'crocketed', { w: 1.2 }); g.mat(st.trim).run([[-6.5, -1], [-6.5, 0], [6.5, 0], [6.5, -1]], PROF.cornice(0.3, 0.4, g.lod, -0.5)); g.pop(); }
    for (const y of front ? [] : [88.6]) {
      N.at(g, 16, y, 0); g.mat(st.trim);
      const enc = opening('gothic', 4.6, 5.6, g.L(8, 4, 2), { rise: 2.6 });
      g.sweep(enc.path, g.lod ? [[0, 0, 0.6], [0.15, 0.3], [0.35, 0]] : [[0, 0, 0.6], [0, 0.15, 0.7], [0.1, 0.3], [0.22, 0.3], [0.3, 0.15], [0.38, 0]]);
      g.pop();
    }
    // banners
    for (const [x, hI] of [[-12.3, 0], [12.3, 2]]) W.banner(C, N, 16 - x, 88.5, 2.0, 7.2, hI, 0.6);
    W.ivy(C, N, 0.5, 6, 62, 12);
    steps(C, B);
  },
};

function portal(C, B, N) {
  const g = C.g, st = B.st, d = N.holes.find((h) => h.great), op = d.dop, trim = 'trim_warm';
  N.at(g, 16, 64, 0);
  const P = 2.6, orders = g.L(5, 3, 2), step = 0.62, dz = P / orders;
  // deeply recessed portal built forward of the wall: orders step outward
  g.mat(trim);
  const prof = [[0, -2.2, 0.6], [0, -0.2, 0.65]];
  for (let i = 0; i < orders; i++) {
    const d0 = i * step, z0 = i * dz;
    if (g.lod === 0) prof.push([d0 + 0.05, z0, 0.6], [d0 + 0.12, z0 + dz * 0.5, 0.8], [d0 + 0.2, z0 + dz * 0.85], [d0 + 0.34, z0 + dz], [d0 + 0.46, z0 + dz * 0.85, 0.85], [d0 + 0.5, z0 + dz * 0.7, 0.7], [d0 + step, z0 + dz * 0.75, 0.75], [d0 + step, z0 + dz, 0.8]);
    else prof.push([d0, z0 + dz * 0.8, 0.7], [d0 + step, z0 + dz]);
  }
  const E = orders * step;
  prof.push([E + 0.1, P]);
  g.sweep(op.path, prof);
  g.mat('steps').floor(-3.1, -2.2, 3.1, 0, 0.005);
  if (C.rec) C.leaves.push({ m: g.mat4(), w: op.w, h: op.h, rise: op.rise, room: 'entrance_hall', door: d.door });
  // jamb shafts and carved archivolts
  if (g.lod === 0) for (let i = 0; i < orders; i++) {
    const dd = i * step + 0.3, z = i * dz + dz * 0.75;
    for (const s of [-1, 1]) { g.mat(i % 2 ? 'shaft' : trim); K.shaft(g, s * (3.05 + dd), 0.6, op.spring, z, 0.14, 'leaf', trim); }
    if (i % 2 === 0) { const path = H.offsetPath(op.head, dd); for (let k = 1; k < path.length - 1; k++) g.mat(trim).ball(path[k][0], path[k][1], z + 0.05, 0.11, 5); }
  }
  // porch mass
  const outer = H.grow(op, E), hw = 7.3, ph = 13.5;
  g.pop();
  N.at(g, 16, 64, P);
  g.mat('decorated'); K.wallWithHoles(g, -hw, 0, hw, ph, [{ x: 0, y: 0, op: outer }]);
  for (const s of [-1, 1]) { const q = [[s * hw, -4, 0], [s * hw, -4, -P], [s * hw, ph, -P], [s * hw, ph, 0]]; if (s > 0) g.quad(...q); else g.quad(q[1], q[0], q[3], q[2]); C.solid(s > 0 ? 3.1 : -hw, -3, -P, s > 0 ? hw : -3.1, ph, 0); }
  g.mat('steps').floor(-outer.w / 2, -P, outer.w / 2, 0.2, 0.005);
  // gable over the porch with a traceried roundel and flanking lancets
  g.at(0, ph, 0);
  { const gh = 5.2, gw = 6.4, sg = g.L(8, 4, 3);
    const holes = [{ x: 0, y: 0.5, op: opening('circle', 3.0, 3.0, sg), o: { tr: 'wheel', group: 'castle:glow0', flags: 66, art: 2, gain: 1.3, glow: 1.5 } }];
    for (const s of [-1, 1]) holes.push({ x: s * 2.7, y: 0.4, op: opening('lancet', 0.9, 2.0, sg), o: { fill: 'blind', back: 'decorated' } });
    g.mat('decorated'); H.gableWall(g, gw, gh, holes);
    for (const q of holes) H.recess(C, q.op, q.x, q.y, { trim, d: 0.4, ...q.o });
    K.gable(g, gw, gh, 'crocketed', { wall: 'decorated', trim, noWall: true, t: 0.6, up: 0.3 });
    g.mat('lead'); g.quad([gw, 0, -0.5], [gw, 0, -P], [0, gh, -P], [0, gh, -0.5]); g.quad([-gw, 0, -P], [-gw, 0, -0.5], [0, gh, -0.5], [0, gh, -P]);
    g.floor(-hw, -P, hw, 0, 0.01);
    L.perch(C, gw + 0.4, 0.01, -1.2);
  }
  g.pop();
  // carved roundels in the spandrels and a diapered frieze
  for (const s of [-1, 1]) {
    g.at(s * 4.6, 11.2, 0); g.mat(trim);
    const ring = H.circle(0, 0, 1.05, g.L(20, 12, 8));
    g.ao(0.6).fill(ring, 0.01).ao(1);
    g.sweep(ring, [[0, 0, 0.6], [0.05, 0.15], [0.2, 0.15], [0.25, 0]], { closed: true });
    if (g.lod < 2) H.emitTracery(g, [{ p: H.foil(0, 0, 0.95, 4, 5), w: 1, closed: true }], 0.12, 0.15, 0.14);
    if (L.hasSculpt()) L.grotesqueAt(C, 0, 0, 0.12, 1.5, s < 0 ? 1 : 3);
    g.pop();
  }
  if (g.lod < 2) { g.mat(trim); for (let x = -6; x <= 6.01; x += 0.75) { g.slab([[x, ph - 0.75], [x + 0.25, ph - 0.5], [x, ph - 0.25], [x - 0.25, ph - 0.5]], 0, 0.12); } }
  g.mat(trim).mould(-hw, hw, PROF.string(ph - 0.1, 0.2, g.lod));
  g.sweep(outer.head, H.hoodProfile(0.05, 0.35, g.lod), { caps: true });
  for (const s of [-1, 1]) {
    g.at(s * (hw - 0.3), 0, -0.2);
    g.mat('decorated').box(-0.7, -4, -0.8, 0.7, ph + 0.5, 0.6, 'y');
    L.pin(C, 0, ph + 0.5, -0.1, 6, 'crocketed', { w: 1.1 });
    L.nicheAt(C, 0, 5.5, 0.6, 1.0, s < 0 ? 2 : 4);
    L.gargoyleAt(C, 0, ph - 0.6, 0.6, 1.2, s < 0 ? 0 : 1);
    g.pop();
    g.at(s * (hw - 0.3), 0, 0); L.lanternAt(C, 0, 3.6, 0.6, { s: 1.5, i: 40, r: 22, max: 900 }); g.pop();
  }
  g.pop();
}

function steps(C, B) {
  const g = C.g, S = C.plan.grounds.front_steps, rise = S.to[1] - S.from[1], run = Math.abs(S.to[2] - S.from[2]);
  // landing in front of the portal, then the flight
  const land = 3.2, w = S.width;
  // the lawn lies below the nominal foot of the stair: carry the flight down to meet it
  const extra = clamp(S.from[1] - C.site.ground(0, S.from[2] - 4), 0, 3), ext = extra * 2.6, fl = run - land + ext;
  g.at(0, S.from[1] - extra, S.from[2] - ext, Math.PI); // +Z faces north (downhill)
  return stepsBody(C, g, w, rise + extra, fl, run + ext);
}
function stepsBody(C, g, w, rise, fl, run) {
  const n = Math.round(rise / 0.19);
  K.steps(g, w + 2.8, rise, { riser: rise / n, tread: fl / n, wear: 0.035, sides: false });
  g.mat('flags').box(-w / 2 - 1, -4, -run, w / 2 + 1, rise, -fl, 'yz');
  C.ramp([0, 0, 0.2], [0, rise, -fl], w + 1.5, 'front_steps'); C.solid(-w / 2 - 1, -1, -run - 0.5, w / 2 + 1, rise, -fl, 'front_steps');
  if (C.rec) routeSteps(C, g.tp(0, rise, -fl));
  for (const s of [-1, 1]) {
    const x = s * (w / 2 + 2.6);
    // cheek walls
    g.mat('romanesque').slabX([[1.5, -6], [-run, -6], [-run, rise + 1.0], [-fl, rise + 1.0], [1.5, 1.0]], x - 1.3, x + 1.3);
    g.mat('trim_warm').slabX([[1.5, 1.0], [-fl, rise + 1.0], [-run, rise + 1.0], [-run, rise + 1.2], [-fl, rise + 1.2], [1.5, 1.2]], x - 1.4, x + 1.4);
    g.slabX([[1.5, 1.2], [-fl, rise + 1.2], [-run, rise + 1.2], [-run, rise + 1.3], [-fl, rise + 1.3], [1.5, 1.3]], x - 1.3, x + 1.3);
    if (g.lod < 2) for (const q of [-1, 1]) {
      // string under the coping and blind panels along the outer cheek
      g.slabX([[1.5, 0.75], [-fl, rise + 0.75], [-run, rise + 0.75], [-run, rise + 0.88], [-fl, rise + 0.88], [1.5, 0.88]], x + q * 1.3 - 0.06, x + q * 1.3 + 0.06);
    }
    if (g.lod === 0) for (let z = -2.5; z > -fl + 2; z -= 2.4) {
      const yt = lerp(1.0, rise + 1.0, (1.5 - z) / (fl + 1.5)) - 0.6; if (yt < 1.6) continue;
      g.at(x + s * 1.3, 0.3, z, (s * Math.PI) / 2); K.blindPanel(g, opening('round', 1.3, yt - 0.3, 5), { k: 0.1 }); g.pop();
    }
    for (let i = 0; i < 4; i++) { const t0 = i / 4, t1 = (i + 1) / 4; C.solid(x - 1.3, -2, lerp(1.5, -fl, t1), x + 1.3, lerp(1.0, rise + 1.0, t1), lerp(1.5, -fl, t0)); }
    C.solid(x - 1.3, -2, -run, x + 1.3, rise + 1.2, -fl);
    // pedestals with guardian beasts and braziers
    for (const [z, y, k] of [[1.2, 0, 0], [-fl - 0.5, rise, 1]]) {
      g.mat('romanesque').cbox(x - 1.5, y - 6, z - 1.5, x + 1.5, y + 2.2, z + 1.5, 0.08, 'y');
      const sq = [[x - 1.5, z + 1.5], [x + 1.5, z + 1.5], [x + 1.5, z - 1.5], [x - 1.5, z - 1.5]];
      g.mat('trim_warm').run(sq, PROF.cornice(y + 2.6, 0.28, g.lod, -0.2), { closed: true }); g.floor(x - 1.5, z - 1.5, x + 1.5, z + 1.5, y + 2.6);
      if (g.lod < 2) g.run(sq, PROF.plinth(y - 3, y + 0.5, 0.2, g.lod), { closed: true });
      if (g.lod === 0 && k === 0) for (let i = 0; i < 4; i++) { if (i === 2) continue; g.at(x, y + 0.75, z, (i * Math.PI) / 2).move(0, 0, 1.5); K.blindPanel(g, opening('segmental', 1.8, 0.8, 4, { rise: 0.15 }), { k: 0.08 }); g.pop(); }
      if (k === 0) L.beastAt(C, x, y + 2.6, z, 3.4, 0); else L.brazierAt(C, x, y + 2.6, z, { s: 1.3, i: 60, r: 28, col: false, max: 1500 });
      C.solid(x - 1.5, y - 2, z - 1.5, x + 1.5, y + 2.6, z + 1.5);
    }
  }
  // threshold slab at the foot of the flight
  g.mat('steps').box(-w / 2 - 1.4, -3, -0.2, w / 2 + 1.4, 0.03, 1.6, 'y');
  g.pop();
}

/** Lay the nav edge from the front doors over the landing. */
function routeSteps(C, head) {
  const nav = C.nav, e = nav?.getEdge?.('door:front_doors'); if (!e || !nav.reconnect || !e.points?.length) return;
  const pts = e.points.map((p) => p.slice()), h = head.map((v) => +v.toFixed(2));
  if (pts.some((p) => Math.abs(p[2] - h[2]) < 0.05)) return;
  if (nav.getNode(e.b).pos[2] < nav.getNode(e.a).pos[2]) pts.push(h); else pts.unshift(h);
  nav.reconnect(e.id, { points: pts, enabled: e.enabled });
}

export const HALL = { great_hall: greatHall, entrance_block: entrance };
