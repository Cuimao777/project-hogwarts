// Composed secondary skyline: crossing towers on long ranges, clustered spirelets, infill masses.
import * as H from './heroes/common.js';
import { STYLES, isStoneRoof } from './styles.js';
import { toWorld, shapeSDF } from './site.js';
import { helmRoof, squareHoarding, varyTurret, stackCluster } from './caps.js';
const { K, L, opening, PROF, TAU, lerp, clamp, hash } = H;

// Crossing towers straddling range roofs: [building, offset along ridge (-1..1), half width, height above eave, spire height, form]
const CROSS = [
  ['charms_range', 0.3, 6, 24, 34, 'broach'], ['north_range', 0.2, 6, 24, 32, 'helm'], ['cross_range', -0.55, 5.5, 22, 30, 'stage'], ['east_range', 0.45, 6, 18, 28, 'lantern'],
  ['southwest_range', -0.3, 5.5, 20, 24, 'hoard'], ['hospital_range', 0.5, 5, 18, 22, 'cap'], ['east_north_range', 0.1, 5, 22, 28, 'helm'], ['outer_hall', 0.25, 5.5, 22, 26, 'cap'],
  ['northeast_range', -0.55, 4.5, 15, 20, 'cap'], ['east_south_range', -0.2, 5, 20, 24, 'cap'], ['postern_range', 0.1, 4.2, 14, 20, 'hoard'], ['cloister_south', -0.3, 4.5, 15, 24, 'bell'],
  ['outer_south', 0.1, 4.2, 13, 18, 'helm'], ['north_range', -0.45, 4.5, 20, 24, 'stage'],
];
const INFILL_CAP = [null, { crown: 'helm', sides: 8, mat: 'slate_purple' }, { crown: undefined, kind: 'bell', sides: 0, mat: 'copper_dark', k: 0.95 }, { crown: 'pepper', sides: 8, mat: 'lead', k: 1.1 }, { crown: 'hoard', sides: 0, mat: 'shingle', k: 0.9 }];
// Free-standing infill towers in gaps of the fabric: [x, z, r, top, roofH, style]
const INFILL = [
  [44, -66, 4.2, 150, 30, 'earlyEnglish'], [-62, -2, 3.5, 100, 20, 'earlyEnglish'], [-24, 10, 4, 124, 26, 'decorated'],
  [140, -122, 4, 118, 20, 'baronial'], [232, 8, 4.5, 112, 22, 'romanesque'],
  [-112, -76, 4, 136, 26, 'earlyEnglish'], [70, -84, 4, 142, 26, 'earlyEnglish'], [-10, -60, 3.6, 140, 26, 'decorated'],
];

/** Height of the actual roof over an attic-bearing range (mirrors buildRange). */
export function roofHeight(C, b) {
  const attic = C.plan.roomsIn(b.id).find((r) => r.kind === 'attic');
  let h = b.roof.height || 0;
  if (attic) { const span = Math.min(...b.size) - 1.2, half = Math.min(...attic.size) / 2 + 0.3; h = Math.max(h, attic.height + 2.5, 2.6 / (1 - half / (span / 2))); }
  return { h, attic };
}

export function plan(C) {
  const S = C.site; C.cross = [];
  for (const [id, off, hw0, up, sh, form] of CROSS) {
    const B = C.B.get(id); if (!B) continue; const b = B.b;
    const { h: rh, attic } = roofHeight(C, b), hw = Math.min(hw0, b.size[1] / 2 - 2.5);
    let placed = null;
    for (const d of [0, 0.1, -0.1, 0.2, -0.2, 0.3, -0.3]) {
      const lx = (off + d) * b.size[0] / 2; if (Math.abs(lx) > b.size[0] / 2 - hw - 2) continue;
      const [x, z] = toWorld(b, lx, 0);
      if (S.blocked(x, z, hw * 0.9, b.topY, b.topY + up + sh, b)) continue;
      if (S.kept(x, z, hw, b.topY, b.topY + up + sh)) continue;
      if (S.coversWindow(x, z, hw * 1.35, b.topY, b.topY + up + sh * 0.6, { only: (w) => w.seeThrough, reach: 8, pad: 1 })) continue;
      placed = { B, x, z, hw, y0: b.topY, y1: b.topY + Math.max(up, rh + 8), sh, yaw: b.yaw, form, rh: rh || 6, attic: attic ? { half: Math.min(...attic.size) / 2, h: attic.height } : null }; break;
    }
    if (!placed) continue;
    S.occupy({ center: [placed.x, placed.z], size: [hw * 2, hw * 2], yaw: b.yaw, y0: placed.y0, y1: placed.y1 + sh * 0.6 });
    C.cross.push(placed);
    B.deferred.push(() => crossTower(C, placed));
  }
  for (const [x, z, r, top, rh, sid] of INFILL) {
    // must not hide real windows; may rise out of the fabric above roofs
    let y0 = 64; const host = S.solids.filter((b) => !b.underground && shapeSDF(b, x, z) < r);
    for (const b of host) { const { attic } = roofHeight(C, b); y0 = Math.max(y0, attic ? attic.y + attic.height + 0.5 : b.topY - 2); }
    const free0 = y0;
    while (y0 < top - 10 && (S.coversWindow(x, z, r, y0 - r * 1.8, top + rh * 0.5, { only: (w) => w.seeThrough }) || S.kept(x, z, r, y0, top))) y0 += 6;
    if (y0 >= top - 10) continue;
    if (S.extra.some((e) => e.y1 > y0 && e.y0 < top && shapeSDF(e, x, z) < r * 0.7)) continue;
    const st = STYLES[sid], goth = st.gothic;
    const base = y0 <= 64 ? 'ground' : y0 > free0 || host.some((b) => roofHeight(C, b).attic) ? 'corbel' : 'none';
    const t = { x, z, r, y0, y1: top, roofH: rh, st, base, sides: goth ? 8 : 0, kind: goth ? 'spire' : st.scots ? 'witch' : 'cone', crown: goth ? 'lantern' : 'battle', tiers: 2, pins: 6, winFrom: y0 + 6, ...(hash(x, z) < 0.5 ? { flag: Math.floor(hash(z, x) * 4) } : { vane: Math.floor(hash(z, x) * 4) }) };
    const alt = INFILL_CAP[(C.freeTurrets || []).length % INFILL_CAP.length];
    if (alt) Object.assign(t, alt, { roofH: rh * (alt.k || 1) });
    H.addTurret(C, null, t);
  }
  // extra bartizans and spirelets sprinkled over exposed corners and eaves
  for (const B of C.B.values()) {
    const b = B.b, st = B.st; if (B.hero || b.shape !== 'rect' || b.underground) continue;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const [x, z] = toWorld(b, (sx * b.size[0]) / 2, (sz * b.size[1]) / 2), r = 1.8 + hash(x, z) * 0.9;
      if (hash(x, z, 9) > (st.scots ? 0.9 : 0.55)) continue;
      let y0 = b.topY - 7; const y1 = b.topY + 4 + hash(z, x) * 6, rh = r * 5;
      if (S.blocked(x, z, r + 1, b.topY - 2, y1 + rh, b)) continue;
      while (y0 < b.topY && S.coversWindow(x, z, r, y0 - r * 1.8, y1, { only: (w) => w.seeThrough })) y0 += 2;
      if (S.kept(x, z, r, y0, y1)) continue;
      const goth = st.gothic;
      H.addTurret(C, B, varyTurret({ st, x, z, r, y0, y1, roofH: rh, base: 'corbel', sides: goth ? 8 : 0, kind: goth ? (st.turretRoof === 'ogee' ? 'ogee' : 'spire') : st.scots ? 'witch' : 'cone', mat: goth && isStoneRoof(st.spire) && hash(x, 1) < 0.5 ? st.roof : st.spire, face: Math.atan2(x - b.center[0], z - b.center[1]) }, hash(x, z, 21)));
    }
  }
}

function crossTower(C, T) {
  const g = C.g, { B, hw, y0, y1, sh, form } = T, st = B.st, wall = st.wall === 'harl' ? 'towerhouse' : st.wall, trim = st.trim, seed = hash(T.x, T.z);
  const h = y1 - y0, roofH = T.rh;
  g.at(T.x, y0, T.z, T.yaw);
  const sq = [[-hw, hw], [hw, hw], [hw, -hw], [-hw, -hw]];
  const wy = Math.min(roofH * 0.8, h - 7), wh = h - wy - 1.8, per = hw > 5 ? 2 : 1;
  // lowest safe line for masonry over an attic
  const safe = (z) => (T.attic ? Math.max(-0.5, 2.1 + (T.attic.h - 1.6) * (1 - Math.min(1, Math.abs(z) / T.attic.half)) - (Math.abs(z) > T.attic.half + 0.3 ? 9 : 0)) : -0.5);
  const base = T.attic ? T.attic.h + 0.4 : -0.5;
  const op = opening(st.arch === 'flat' ? 'shouldered' : st.arch, per === 2 ? hw * 0.42 : hw * 0.6, st.arch === 'flat' ? Math.min(wh, 4) : wh, g.L(6, 3, 2));
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (i * TAU) / 4); g.move(0, 0, hw);
    const holes = []; for (let k = 0; k < per; k++) holes.push({ x: per === 1 ? 0 : (k ? 1 : -1) * hw * 0.36, y: wy, op });
    g.mat(wall); K.wallWithHoles(g, -hw, base, hw, h, holes);
    if (T.attic) { // skirt following the attic profile down into the roof
      if (i % 2 === 0) g.rect(-hw, safe(hw), hw, base);
      else { const a = Math.min(T.attic.half, hw); for (const s of [1, -1]) { const q = [[0, Math.min(base, safe(0)), 0], [s * a, safe(a), 0], [s * a, base, 0], [0, base, 0]]; if (s > 0) g.quad(...q); else g.quad(q[1], q[0], q[3], q[2]); if (hw > a) g.rect(Math.min(s * a, s * hw), -0.5, Math.max(s * a, s * hw), base); } }
    }
    for (const q of holes) H.recess(C, op, q.x, q.y, { trim, d: 0.6, tr: st.gothic ? (op.w > 2 ? 'y' : 'single') : st.arch === 'round' && op.w > 1.8 ? 'norman' : null, lit: 0.75, glow: 1.5, fill: hash(seed, i) < 0.25 ? 'dark' : 'glass' });
    // corner buttress
    const cb = T.attic ? safe(hw - 1.2) : -0.5;
    g.mat(wall).box(hw - 1.2, cb, -0.2, hw + 0.5, h, 0.5, 'zy');
    g.box(hw - 0.2, cb, -1.2, hw + 0.5, h, -0.2, 'xy');
    if (form === 'hoard' || form === 'helm') { /* the crown oversails the corners */ }
    else if (st.pinnacle && form !== 'cap') L.pin(C, hw - 0.3, h + (form === 'broach' ? 0 : 1), -0.3, 7 + hw * 0.5, st.pinnacle, { w: 1.3 });
    else if (st.scots || form === 'cap') { // bartizan
      g.at(hw, h - 4, 0); g.mat(trim); H.corbelCone(g, 1.6); g.mat(wall).cyl(0, 0, 0, 1.6, 1.6, 6, g.L(12, 8, 6), { top: false });
      g.move(0, 6, 0); H.greatSpire(C, 1.9, seed < 0.5 ? 6 : 8, { mat: seed < 0.5 ? 'lead' : isStoneRoof(st.spire) ? 'slate' : st.spire, kind: seed < 0.5 ? 'dome' : 'bell', sides: 0, tiers: 0 }); g.pop();
    }
    if (st.gothic) L.gargoyleAt(C, 0, h - 0.8, 0.3, 1.1);
    if (i % 2 === 0 && hash(seed, i, 4) < 0.5 && per === 1) C.addBanner(hw * 0.62, h - 1.5, 0.4, 1.6, Math.min(7, wh), Math.floor(seed * 4));
    g.pop();
  }
  g.mat(trim).run(sq, PROF.cornice(h, 0.5, g.lod, -1), { closed: true });
  if (g.lod < 2) g.run(sq, PROF.string(wy - 0.6, 0.25, g.lod), { closed: true });
  g.mat('lead').floor(-hw, -hw, hw, hw, h);
  g.move(0, h, 0);
  const deco = seed < 0.3 ? { flag: Math.floor(seed * 13) % 4 } : seed < 0.6 ? { vane: Math.floor(seed * 17) % 4 } : {};
  const battle = () => { for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); K.battlement(g, -hw, hw, 0, 0.2, { wall, trim, sill: 0.8, put: (x, y, z, w) => L.merl(C, x, y, z, w, st.merlon, 0.9) }); g.pop(); } };
  if (form === 'broach') H.broachSpire(C, hw - 0.3, sh, { mat: st.spire, trim, crockets: st.id === 'decorated', tiers: 2, ...deco });
  else if (form === 'stage') {
    // diminishing square stage with flyers, then an octagonal spire
    battle();
    const w2 = hw * 0.62, h2 = hw * 1.5;
    g.mat(wall).box(-w2, 0, -w2, w2, h2, w2, 'yY');
    for (let i = 0; i < 4; i++) {
      g.at(0, 0, 0, (i * TAU) / 4); L.xlight(C, 'xwin_b', 0, h2 * 0.2, w2, { s: clamp(h2 / 6.5, 0.9, 1.4), lit: 0.9 }); g.pop();
      g.at(0, 0, 0, (i * TAU) / 4 + Math.PI / 4); g.move(0, 0, w2 * 1.38);
      const sp = (hw - w2) * 1.4 - 0.4; K.flyer(g, sp, 1.5, 0, h2 * 0.75, 0.6, { wall, trim, drop: 1.5 });
      g.pop();
    }
    g.mat(trim).run([[-w2, w2], [w2, w2], [w2, -w2], [-w2, -w2]], PROF.cornice(h2, 0.4, g.lod, -1), { closed: true });
    for (const [a, c] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) L.pin(C, a * w2, h2, c * w2, 6, st.pinnacle || 'needle');
    g.move(0, h2, 0); H.broachSpire(C, w2, sh * 0.9, { mat: st.spire, trim, crockets: st.id === 'decorated', tiers: 1, ...deco });
  } else if (form === 'lantern') {
    battle();
    const lr = hw * 0.78, lh = hw * 1.3;
    H.lanternStage(C, lr, lh, { wall, trim, pins: st.pinnacle ? 6 : 0, pinKind: st.pinnacle, gablets: st.gothic, arch: st.gothic ? 'lancet' : 'round', glow: 1.2 });
    g.move(0, lh, 0);
    H.greatSpire(C, lr * 1.08, sh, { mat: st.spire, trim, kind: st.turretRoof === 'ogee' ? 'ogee' : st.gothic ? 'spire' : 'cone', sides: st.gothic ? 8 : 0, crockets: st.id === 'decorated', tiers: 1, ...deco });
  } else if (form === 'cap') {
    H.gableRoof(C, { len: hw * 2, span: hw * 2, h: hw * 1.7, mat: st.roof, wall, trim, gable: 'crow', eave: 0.4 });
    for (const s of [-1, 1]) L.chimneyAt(C, s * (hw - 0.4), hw * 1.7 - 1.5, 0, 5, 'stack', { yaw: Math.PI / 2, s: 1.3, shallow: true });
    for (const s of [1, -1]) for (const k of [-1, 1]) L.xlight(C, 'dorms_crow', k * hw * 0.4, hw * 0.2, s * hw * 0.88, { s: 1.3, yaw: s > 0 ? 0 : Math.PI });
    if (seed < 0.4) { g.move(0, hw, 0); H.greatSpire(C, hw * 0.4, sh * 0.8, { mat: 'slate_scale', kind: 'bell', sides: 0, tiers: 0, ...deco }); }
    else stackCluster(C, 0, hw * 1.5, 0, 7, { wall, trim, s: 1.2, below: 4 });
  } else if (form === 'helm') {
    helmRoof(C, hw, sh * 1.05, { mat: isStoneRoof(st.spire) ? st.roof : st.spire, wall, trim, win: L.pairFor(st), ...deco });
  } else if (form === 'hoard') {
    squareHoarding(C, hw, sh * 0.85, { mat: seed < 0.5 ? 'shingle' : st.roof, out: 1.3, hh: 4.5, ...deco });
  } else if (form === 'bell') {
    battle();
    const lr = hw * 0.75, lh = hw;
    H.lanternStage(C, lr, lh, { wall, trim, arch: 'round', glow: 1.2 });
    g.move(0, lh, 0);
    H.greatSpire(C, lr * 1.1, sh, { mat: 'lead', trim, kind: 'bell', sides: 8, tiers: 0, ...deco });
  } else {
    H.hipRoof(C, { len: hw * 2, span: hw * 2, h: sh * 0.75, mat: st.roof, trim, pyramid: true, eave: 0.7, fs: 1.8 }); C.count('spires');
    for (let i = 0; i < 4; i++) { g.at(0, 0, 0, (i * TAU) / 4); L.xlight(C, 'lucarne', 0, 2, hw * 0.75, { s: 1.4 }); g.pop(); }
  }
  g.pop();
}

export function build(C) {
  // one chunk per infill tower keeps LOD selection local
  (C.freeTurrets || []).forEach((t) => C.each(t.x < -40 ? 'skyline_w' : t.x < 100 ? 'skyline_c' : 'skyline_e', () => H.turret(C, t), { dists: [60, 250] }));
}
