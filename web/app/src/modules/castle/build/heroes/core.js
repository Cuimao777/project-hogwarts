// The Great Keep and the Tower of Stairs: the heart of the skyline.
import * as H from './common.js';
import { ivyMass } from '../accrete.js';
const { K, L, W, opening, PROF, TAU, lerp, clamp, hash, face, uOf, deco } = H;

/** A small roof-top hall in the current frame. */
export function roofHall(C, x, z, len, span, h, rh, yaw, o = {}) {
  const g = C.g, wall = o.wall || 'earlyEnglish', trim = o.trim || 'trim', roof = o.roof || 'slate';
  g.at(x, 0, z, yaw);
  const n = Math.max(1, Math.floor(len / 4.5)), op = opening(o.arch || 'lancet', o.ww || 1.5, Math.min(h - 2.5, o.wh || 4), g.L(5, 3, 2));
  for (const s of [1, -1]) {
    g.at(0, 0, (s * span) / 2, s > 0 ? 0 : Math.PI);
    const holes = []; for (let i = 0; i < n; i++) holes.push({ x: -len / 2 + ((i + 0.5) * len) / n, y: 1.5, op });
    g.mat(wall); K.wallWithHoles(g, -len / 2, -0.5, len / 2, h, holes);
    for (const q of holes) H.recess(C, op, q.x, q.y, { trim, d: 0.4, lit: 0.7, tr: o.tr });
    if (o.pins) for (let i = 0; i <= n; i++) { const px = -len / 2 + (i * len) / n; g.mat(wall).box(px - 0.4, 0, -0.2, px + 0.4, h, 0.7, 'z'); L.pin(C, px, h, 0.3, 4, o.pins); }
    g.pop();
  }
  g.mat(wall).box(-len / 2, -0.5, -span / 2, len / 2, h, span / 2, 'yYzZ');
  g.at(0, h, 0);
  H.gableRoof(C, { len, span, h: rh, mat: roof, wall, trim, gable: o.gable || 'coped', eave: 0.5, crest: o.crest });
  L.chimneyAt(C, len * 0.25, rh * 0.5, span * 0.2, rh * 0.5 + 4, o.chimney || 'octagonal', { s: 1.3, smoke: true });
  if (len > 14) L.chimneyAt(C, -len * 0.3, rh * 0.6, -span * 0.15, rh * 0.4 + 3, o.chimney || 'stack', { s: 1.2 });
  for (let i = 0; i < Math.floor(len / 8); i++) L.xlight(C, o.dorm || 'dorm_gablet', -len / 2 + 4 + i * 8 + 2, rh * 0.15, span / 2 - (rh * 0.15 * span) / 2 / rh, { s: 1.1 });
  if (o.fleche) H.flecheAt(C, 0, rh - 1, 0, 1.3, o.fleche, { mat: 'lead', vane: 2 });
  g.pop(); g.pop();
}

const keep = {
  ownTurrets: true,
  style: { wall: 'founders', trim: 'trim_dark', roof: 'slate', spire: 'slate_blue' },
  plan(C, B) {
    B.hero = true;
    const T = (x, z, r, y0, y1, rh, o = {}) => H.addTurret(C, B, { x, z, r, y0, y1, roofH: rh, base: y0 <= 64 ? 'ground' : y0 === 112 ? 'none' : 'corbel', ...o });
    // great corner towers
    T(-17, 19.5, 6.5, 64, 146, 34, { kind: 'bell', mat: 'stoneslate', crown: 'battle', flag: 4, keepFlag: true, face: -2.4, winEvery: 8, wall: 'founders' });
    T(-15, -53, 5.5, 104, 150, 32, { sides: 8, kind: 'spire', mat: 'slate_blue', wall: 'earlyEnglish', trim: 'trim', pins: 8, tiers: 2, base: 'none' });
    T(52, -40, 4.2, 112, 140, 28, { kind: 'witch', mat: 'slate_purple', wall: 'towerhouse', trim: 'trim', crown: 'caphouse', base: 'none', vane: 1 });
    // roof spires cascading around the Tower of Stairs
    const R = [[50, -8, 4.5, 142, 30, 'lantern'], [-8, -30, 4.2, 138, 28, null], [-8, 6, 4.6, 132, 26, 'lantern'], [44, 3, 4, 130, 24, null], [40, -47, 3.6, 146, 30, null], [4, -47, 3.4, 136, 26, null], [6, 10, 3, 126, 20, null], [32, 10, 3, 128, 22, null]];
    const ALT = { 1: { crown: 'helm', mat: 'slate_purple', wall: 'sand' }, 3: { kind: 'bell', mat: 'lead' }, 6: { crown: 'pepper', mat: 'copper_dark' }, 7: { kind: 'flare', mat: 'slate_green' } };
    R.forEach(([x, z, r, y1, rh, crown], i) => T(x, z, r, 112, y1, rh, { sides: 8, kind: i % 3 === 2 ? 'needle' : 'spire', mat: i % 2 ? 'earlyEnglish' : 'slate_blue', wall: i % 2 ? 'earlyEnglish' : 'decorated', trim: 'trim', crown, pins: 6, tiers: r > 4 ? 2 : 1, crockets: i % 2 === 1, winEvery: 7, ...(i === 0 ? { flag: 4 } : i === 3 ? { vane: 0 } : {}), ...(ALT[i] || {}) }));
    // mid-wall turrets
    for (const [x, z, f, cr] of [[60.5, -36, Math.PI / 2, 'hoard'], [60.5, 0, Math.PI / 2, 'pepper'], [8, 18.5, 0, 'helm'], [41, 18.5, 0, 'hoard'], [8, -54.5, Math.PI, 'open'], [-16.5, -9, -Math.PI / 2, 'pepper']]) {
      let y0 = 98; const nb = C.site.blocked(x, z, 3, 60, 140, B.b); if (nb) y0 = Math.max(y0, (nb.topY ?? nb.y1) + 5.5); while (y0 < 110 && C.site.coversWindow(x, z, 3, y0 - 5, 130, { only: (w) => w.seeThrough })) y0 += 3;
      T(x, z, 2.8, y0, 122 + hash(x, z) * 8, 15, { kind: 'cone', crown: cr, mat: cr === 'hoard' ? 'shingle' : cr === 'pepper' ? 'lead' : 'slate_moss', face: f, base: 'corbel', wall: 'romanesque', trim: 'trim' });
    }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY;
    H.blockBody(C, B, { zones: [[B.skirtTop, 76, 'founders'], [76, 100, 'founders', [1.08, 1.06, 1.03]], [100, top, 'earlyEnglish']], found: { plinth: 0.8, mat: 'footing' } });
    for (const F of B.F) {
      W.course(C, B, F, 76, { kind: 'band', s: 0.4, h: 0.7, far: true, mat: 'footing' });
      W.course(C, B, F, 100, { kind: 'band', s: 0.45, h: 0.6, far: true, mat: 'trim' });
      W.course(C, B, F, 88, { kind: 'band', s: 0.2, h: 0.4 });
      // massive raking buttresses on the lower stage
      const lines = W.bayLines(F, 9, 9);
      lines.forEach((u, i) => {
        if (W.frontFree(C, B, F, u, 3.4, 4, B.skirtTop, 84)) W.buttressAt(C, B, F, u, B.skirtTop, 84 - B.skirtTop + (i % 2) * 6, { w: 2.6, d: 4.5, kind: 'raking', wall: 'footing', drop: 20 });
        else if (W.frontFree(C, B, F, u, 2.2, 0.5, B.skirtTop, 99)) W.buttressAt(C, B, F, u, B.skirtTop, 99 - B.skirtTop, { w: 2.2, d: 0.4, kind: 'pilaster' });
        if (i % 2 === 0 && W.frontFree(C, B, F, u, 1.4, 1.2, 100.5, 108)) W.buttressAt(C, B, F, u, 100.5, 8, { w: 1.3, d: 1.2, kind: 'stepped', wall: 'earlyEnglish', stages: 1 });
      });
      // battered talus on the lowest stage
      g.mat('footing');
      for (const [a, c] of F.spans(0, F.len, B.skirtTop, 70, { cuts: [] })) if (c - a > 3) F.mould(g, a, c, [[2.2, 50], [2.2, 63], [0.0, 69.5]]);
      H.eave(C, B, F, 'machicolation');
      if (C.rec) {
        let nb = 0; for (let i = 0; i < 6 && nb < 2; i++) if (W.banner(C, F, 10 + i * 11 + 3, 98.5, 3, 11, [0, 1, 2, 3, 4, 4][(i + F.i) % 6], 0.7)) nb++;
        if (F.side === 'e') { ivyMass(C, F, 18, 22, 63.4, 32); ivyMass(C, F, 50, 14, 63.4, 20); }
      }
      W.scatter(C, B, F, 64, 106, { density: 150 });
    }
    H.deck(C, B, top, 'flags');
    g.at(0, top, 0);
    roofHall(C, 51, -28, 22, 10, 8, 9, Math.PI / 2, { wall: 'decorated', trim: 'trim_warm', roof: 'slate_green', gable: 'crocketed', arch: 'gothic', ww: 2.2, wh: 5, tr: 'y', pins: 'crocketed', crest: 1, fleche: 18 });
    roofHall(C, -8, -12, 16, 9, 7, 8, Math.PI / 2, { wall: 'romanesque', roof: 'stoneslate', arch: 'round', chimney: 'round', dorm: 'dorm_plain' });
    roofHall(C, 22, -47, 20, 8, 6, 7, 0, { wall: 'towerhouse', roof: 'slate_purple', gable: 'crow', arch: 'flat', wh: 2.6, chimney: 'stack', dorm: 'dorm_crow' });
    roofHall(C, 19, 11, 14, 7, 5.5, 6, 0, { wall: 'earlyEnglish', roof: 'lead', chimney: 'cluster' });
    for (const [x, z] of [[57, -40], [57, 12], [-12, -40], [30, 15]]) L.brazierAt(C, x, 0, z, { s: 1.5 });
    g.pop();
  },
};

// ------------------------------------------------------------------ Tower of Stairs
const stairs = {
  ownTurrets: true,
  style: { wall: 'decorated', trim: 'trim_warm', roof: 'slate_blue', spire: 'decorated' },
  plan(C, B) {
    B.hero = true;
    const c = B.b.center;
    [[-1, -1, 182], [1, -1, 188], [1, 1, 178], [-1, 1, 184]].forEach(([sx, sz, y1], i) => {
      const x = c[0] + sx * 19.5, z = c[1] + sz * 19.5;
      H.addTurret(C, B, { x, z, r: 4.6, y0: 112, y1, roofH: 26, base: 'none', sides: 8, kind: 'spire', mat: 'decorated', crockets: true, crown: 'lantern', tiers: 2, face: Math.atan2(sx, sz), spread: 4, every: 12, winEvery: 12, group: 'castle:glow' + (i % 3) });
    });
    for (const F of B.F) {
      // statue niches and blind tracery in the central pier and flanks
      for (const y of [119, 131, 143, 155]) {
        if (F.side === 's' && y > 140) continue;
        deco(F, 18, y + 2, 'ogee', 2.2, 5.5, { fill: 'blind', d: 1.0, statue: true });
      }
      for (const u of [6.2, 29.8]) for (const y of [119, 131, 143, 155.5]) deco(F, u, y, 'lancet', 2.2, 8.5, { fill: (u > 18) === (y === 131) ? 'glass' : 'blind', tr: 'y', d: 0.5, group: 'castle:glow2' });
      if (F.side === 's') for (const u of [11.5, 24.5]) deco(F, u, 143, 'gothic', 3.2, 9.5, { fill: 'blind', tr: 'flowing', lights: 3, d: 0.5 });
      deco(F, 18, 113.5, 'tudor', 6, 3, { fill: 'blind', tr: 'perpendicular', d: 0.3 });
    }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, top = b.topY, [cx, cz] = b.center;
    H.blockBody(C, B);
    for (const F of B.F) {
      H.emitDeco(C, B, F);
      for (const y of [118, 130, 142, 154]) W.course(C, B, F, y - 0.6, { s: 0.35, far: true });
      g.mat(st.wall); F.mould(g, -1.5, F.len + 1.5, [[1.8, 111], [1.8, 112.5], [0, 113.4]]);
      // buttress piers
      for (const u of [8.6, 14.6, 21.4, 27.4]) {
        const inner = u === 14.6 || u === 21.4, south = F.side === 's';
        const h = south && inner ? 38 : 54;
        F.at(g, u, 112, 0);
        const t = K.buttress(g, { w: 1.5, d: 3.2, h, kind: 'gabled', stages: 4, wall: st.wall, trim: st.trim, top: 'flat' });
        L.pin(C, 0, t.y, t.z, h < 50 ? 6 : 12, 'crocketed', { w: 1.5 });
        L.gargoyleAt(C, 0, h - 1, 1.2, 1.4);
        if (!inner || !south) {
          // flyers from outer piers standing on the keep roof
          const span = 8.5, p = g.tp(0, 0, span);
          if (!C.site.extra.some((e) => Math.hypot(e.center[0] - p[0], e.center[1] - p[2]) < (e.radius || 0) + 1.5)) {
            const f = K.flyingButtress(g, { span, y0: 22, y1: 33, t: 1.0, pierW: 2.0, pierD: 3, base: 0, tiers: 2, gap: 10, wall: st.wall, trim: st.trim, pierced: true, crockets: true, rise: 4 });
            L.pin(C, 0, f.y, f.z, 13, 'crocketed', { w: 1.8 });
          }
        }
        g.pop();
      }
      H.blindArcade(C, B, F, 3, 33, 164.2, 1.5, { bay: 1.5, kind: 'pointed', base: false });
      H.eave(C, B, F, 'parapet');
    }
    // frame the exit window with a balcony and flanking figures
    const S = face(B, 's');
    S.at(g, 18, 153.5, 0);
    g.mat(st.trim).box(-5, -0.6, -0.2, 5, 0, 2.2, 'z');
    g.at(0, -0.6, 0); K.corbelFoot(g, 10, 2.2, 3.4, { taper: 0.7 }); g.pop();
    for (const s of [-1, 1]) { L.statueAt(C, s * 4.6, 0, 1.4, 3.4, s < 0 ? 0 : 5); }
    g.pop();
    H.deck(C, B, top, 'lead');

    // ---- crown
    g.at(cx, top, cz);
    // transition: square to octagon with broaches and gabled faces
    const r1 = 15.5, h1 = 14;
    H.lanternStage(C, r1, h1, { wall: st.wall, trim: st.trim, per: 2, fill: 0.62, wh: 0.66, arch: 'gothic', pins: 14, pinKind: 'crocketed', gablets: 0.75, crockets: true, group: 'castle:glow0', gain: 1.5, glow: 2.5 });
    // flyers from the corner turrets to the drum
    for (let i = 0; i < 4; i++) {
      g.at(0, 0, 0, Math.PI / 4 + (i * TAU) / 4);
      g.move(0, 0, r1 * 0.92);
      K.flyer(g, 9, 10, 0, 13, 1.2, { wall: st.wall, trim: st.trim, pierced: true, crockets: true, drop: 5 });
      g.pop();
    }
    g.move(0, h1, 0);
    g.mat('lead').lathe([[r1 + 0.3, 0], [11.5, 5]], { seg: 8, a0: Math.PI / 8, flat: true, faceUV: true });
    g.move(0, 4, 0);
    // buttress ring carrying the upper stage
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i * TAU) / 8;
      g.at(0, 0, 0, a); g.move(0, 0, 10.5);
      g.mat(st.wall).box(-0.7, -4, 3, 0.7, 6, 4.4, 'y');
      K.flyer(g, 3.2, 5, 0, 10, 0.7, { wall: st.wall, trim: st.trim, drop: 3 });
      L.pin(C, 0, 6, 3.7, 8, 'crocketed', { w: 1.2 });
      g.pop();
    }
    H.lanternStage(C, 11, 10, { wall: st.wall, trim: st.trim, per: 2, fill: 0.6, arch: 'lancet', pins: 10, pinKind: 'crocketed', gablets: 0.9, crockets: true, group: 'castle:glow1', gain: 1.6, glow: 2 });
    g.move(0, 10, 0);
    const SH = 38; const f = H.greatSpire(C, 11.3, SH, { mat: 'decorated', trim: st.trim, kind: 'spire', crockets: true, bands: [0.25, 0.5, 0.72], tiers: 3, t0: 0.08, lucarnes: 8, lit: 1, finial: false });
    // gilded crown ring and orb
    g.mat('gilt');
    const rc = f(0.72) + 0.5;
    g.lathe([[rc - 0.3, SH * 0.72], [rc, SH * 0.72 + 0.3], [rc, SH * 0.72 + 1.0], [rc - 0.4, SH * 0.72 + 1.2]], { seg: 16 });
    if (g.lod < 2) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.cone(Math.sin(a) * rc, SH * 0.72 + 1, Math.cos(a) * rc, 0.25, 1.8, 5); }
    K.finial(g, 0, SH - 1.5, 0, 3, 'gilt', 'gilt');
    g.pop();
  },
};

export const CORE = { keep, stair_tower: stairs };
