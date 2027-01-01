// Bespoke great towers.
import * as H from './common.js';
import { gryffindorStage, ravenclawStage } from './houses.js';
import { ivyMass, brokenCourse } from '../accrete.js';
const { K, L, W, opening, PROF, TAU, lerp, clamp, hash, uAt, polar, yawAt, deco, ringProf } = H;
const see = (w) => w.seeThrough;

/** Find an angle near `deg` where a turret of radius r at distance d clears real windows. */
function slot(C, c, deg, d, r, y0, y1, range = 40) {
  for (let k = 0; k <= range; k += 3) for (const s of [1, -1]) {
    const a = deg + s * k, [x, z] = polar(c, a, d);
    if (C.site.coversWindow(x, z, r, y0, y1, { only: see, reach: 3, pad: 0.3 })) continue;
    if (C.plan.insideInterior(x, y0 + 2, z, r * 0.5) || C.plan.insideInterior(x, (y0 + y1) / 2, z, r * 0.5)) continue;
    if (C.site.extra.some((e) => e.radius && y0 < e.y1 && y1 > e.y0 && Math.hypot(e.center[0] - x, e.center[1] - z) < e.radius + r)) continue;
    return a;
  }
  return null;
}
function sub(C, B, deg, d, r, y0, y1, o = {}) {
  const c = B.b.center, lo = o.base === 'ground' || o.base === 'none' ? y0 : y0 - r * 1.8, rh = o.roofH ?? r * 5;
  const a = o.force ? deg : slot(C, c, deg, d, r, lo, y1 + rh * 0.6, o.range ?? 40); if (a === null) return null;
  const [x, z] = polar(c, a, d);
  return H.addTurret(C, B, { x, z, r, y0, y1, roofH: rh, base: 'corbel', face: yawAt(a), spread: 3.2, ...o });
}
const lathe = (g, r, prof, o = {}) => g.lathe(prof, { seg: g.L(clamp(Math.round(r * 4), 16, 56), clamp(Math.round(r * 2), 12, 28), clamp(Math.round(r), 8, 16)), ...o });

// ------------------------------------------------------------------ Astronomy Tower
const astro = {
  ownTurrets: true,
  style: { wall: 'earlyEnglish', trim: 'trim', roof: 'lead', spire: 'lead' },
  plan(C, B) {
    B.hero = true; const r = B.b.radius, F = B.F[0];
    // the crowning needle: a slender stair spire on the south-east, clear of the classroom windows and the summit view
    { const [x, z] = polar(B.b.center, 36, r + 5.6); B.needle = [x, z]; C.site.occupy({ center: [x, z], radius: 6, y0: 130, y1: 290 }); }
    // companion needles of descending height
    sub(C, B, 144, r + 3.4, 3.2, 184, 240, { force: true, sides: 8, kind: 'spire', mat: 'earlyEnglish', roofH: 32, pins: 8, corbelH: 12, crown: 'lantern', tiers: 2, crockets: true });
    sub(C, B, 252, r + 2.6, 2.3, 200, 231, { force: true, sides: 8, kind: 'needle', mat: 'lead', roofH: 22, pins: 6, corbelH: 8 });
    // cascade of sub-spires down the shaft
    const ring1 = [[-6, 150, 196, 3.0], [103, 156, 204, 3.2], [206, 150, 190, 2.8], [309, 160, 200, 2.6], [76, 160, 200, 2.6]];
    for (const [a, y0, y1, rr] of ring1) sub(C, B, a, r + 2.2, rr, y0, y1, { sides: 8, kind: 'spire', mat: 'earlyEnglish', roofH: rr * 7, pins: 6, tiers: 1, corbelH: 9, force: true });
    const ring2 = [[70, 104, 146, 3.6], [154, 100, 138, 3.6], [257, 96, 150, 4.0], [330, 108, 136, 3.4], [200, 112, 132, 3.0]];
    ring2.forEach(([a, y0, y1, rr], i) => sub(C, B, a, r + 3, rr, y0, y1, { sides: 8, kind: i === 1 ? 'bell' : i === 3 ? 'flare' : 'spire', mat: i % 2 ? 'lead' : i === 4 ? 'slate_blue' : 'earlyEnglish', roofH: rr * 6.5, pins: 7, tiers: 2, corbelH: 11, crown: i === 2 ? 'lantern' : undefined, force: true, winEvery: 8 }));
    // grounded bastion turrets at the foot
    for (const [a, y1, cr] of [[-60, 112, 'helm'], [-120, 104, 'hoard'], [10, 118, undefined]]) { const [x, z] = polar(B.b.center, a, r + 2.5); if (!C.site.blocked(x, z, 2, 64, 100, B.b)) sub(C, B, a, r + 2.5, 4, 64, y1, { force: true, base: 'ground', sides: 8, kind: 'spire', crown: cr, mat: cr ? 'slate_moss' : 'earlyEnglish', roofH: 22, pins: 6, wall: 'romanesque' }); }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, r = b.radius, top = b.topY, [x, z] = b.center;
    const F = H.towerBody(C, B, { zones: [[B.skirtTop, 100, 'romanesque'], [100, 160, 'earlyEnglish'], [160, top, 'earlyEnglish', [1.06, 1.05, 1.03]]], found: { plinth: 1.0, mat: 'footing' } });
    // stages of diminishing buttressing give the shaft a tapering read
    H.ribs(C, B, F, B.skirtTop, 104, { w: 2.6, d: 4.5, max: 7, every: 11, stages: 4, pin: 9, wall: 'romanesque' });
    H.ribs(C, B, F, 104, 158, { w: 1.8, d: 2.6, max: 7, every: 11, stages: 3, pin: 8 });
    H.ribs(C, B, F, 160, 206, { w: 1.2, d: 1.5, max: 7, every: 11, stages: 2, pin: 6 });
    for (let y = 76; y < 220; y += 12) W.course(C, B, F, y - 0.2, { s: 0.25, far: true });
    // girdle galleries
    for (const [y, out] of [[112, 2.6], [160, 2.2], [208, 1.8]]) {
      // galleries sit in the 2.2 m band between window rows; keep corbels between columns
      g.mat(st.trim);
      F.mould(g, 0, F.len, [[-0.05, y - 1.3, 0.6], [out * 0.5, y - 0.9, 0.7], [out, y - 0.5], [out + 0.15, y - 0.3], [out + 0.15, y]]);
      g.mat('flags'); F.mould(g, 0, F.len, [[out + 0.15, y], [-0.05, y]]);
      H.roundRail(C, B, x, y, z, r + out, { rail: y === 112 ? undefined : 'iron', rh: 1.2 });
      if (C.rec) for (const [a, c] of H.gaps(F, y - 6, y, 1)) {
        const u = (a + c) / 2; F.at(g, u, y - 0.6, 0); C.put('corbel', 0, 0, 0, { s: [2, 3, out / 0.8] });
        L.pin(C, 0, 0.6, out - 0.3, 4.5, 'needle'); g.pop();
      }
      if (C.rec) for (let i = 0; i < 6; i++) { F.at(g, (i / 6) * F.len + 3, y, out - 0.2); C.put('lhead', 0, 1.7, 0, { group: 'castle:lamps' }); L.lamp(C, 0, 2, 0.5, { light: i % 3 === 0, i: 30, r: 22, max: 1200, glow: 1.6 }); g.pop(); }
      W.streak(F, 0, F.len, y - 1.3, 8, 0.6);
    }
    // tall blind lancets binding storeys together
    for (const [a, c] of H.gaps(F, 160, 218, 3)) { const u = (a + c) / 2; for (let y = 162; y < 205; y += 12) if (F.clear(u - 1, y, u + 1, y + 9, 0.1)) { F.at(g, u, y, 0); C.put('blind', 0, 0, 0, { s: [1.3, 2.2, 1.5] }); g.pop(); } }
    // crown: deep machicolation and open battlements
    g.mat(st.wall);
    const out = 2.0;
    // corbel brackets between the classroom windows
    for (let i = 0; i < 10; i++) {
      F.at(g, uAt(F, i * 36), 218, 0);
      g.mat(st.wall).slabX([[-0.3, 0], [0.3, 0], [0.8, 3], [out, 6.6], [out, 8], [-0.3, 8]], -0.6, 0.6);
      L.gargoyleAt(C, 0, 6.8, out, 1.5, i);
      g.pop();
    }
    g.mat(st.trim); F.mould(g, 0, F.len, [[-0.05, top - 1.6, 0.5], [out * 0.6, top - 1.2, 0.6], [out, top - 0.8], [out + 0.2, top - 0.5], [out + 0.2, top]]);
    W.parapet(C, B, F, top, { out: out + 0.2, spans: [[0, F.len]], mw: 2.0, mh: 1.3, t: 0.7, kind: 'plain' });
    g.at(x, top, z);
    // deck, leaving the stair well open (filled by a fallback cap when no interior is present)
    const sx = 6, sz = 5, sr = 2.3;
    g.mat('flags');
    { const n = g.L(48, 24, 16), R = r + out - 0.4;
      for (let i = 0; i < n; i++) {
        const P = (k) => { const a = (k / n) * TAU, dx = Math.sin(a), dz = Math.cos(a); const bq = sx * dx + sz * dz, t = -bq + Math.sqrt(bq * bq - (sx * sx + sz * sz - R * R)); return [[sx + dx * sr, 0, sz + dz * sr], [sx + dx * t, 0, sz + dz * t]]; };
        const [i0, o0] = P(i), [i1, o1] = P(i + 1); g.quad(i0, o0, o1, i1);
      } }
    if (C.rec) {
      const cap = new H.Geo(4096, 0); cap.mat('flags').lathe([[sr + 0.05, 0], [0, 0]], { x: x + sx, y: top, z: z + sz, seg: 16 });
      cap.at(x, top, z); deckDressing(cap, r); cap.pop();
      C.caps.push({ geo: cap, room: 'astronomy_deck', col: { t: 'cyl', c: [x + sx, top - 1, z + sz], r: sr + 0.2, h: 1, tag: 'shell:astronomy_tower' } });
    }
    // pinnacles on the parapet between merlons, outside the deck
    for (let i = 0; i < 10; i++) { const a = (i * 36 * Math.PI) / 180, px = Math.cos(a) * (r + out - 0.2), pz = Math.sin(a) * (r + out - 0.2); if (i === 1 || i === 4 || i === 7) continue; g.mat(st.wall).block(px, -0.5, pz, 1.3, 3, 1.3); L.pin(C, px, 2.5, pz, i % 2 ? 8 : 11, 'needle', { w: 1.3 }); }
    C.pillar(0, -1, 0, r + out, 1, 'shell:astronomy_tower');
    g.pop();
    needle(C, B);
    for (let i = 0; i < 4; i++) W.banner(C, F, uAt(F, 51 + i * 103), 206, 3, 14, 4, 0.8);
  },
};
/** Stand-in instruments on the summit deck, shown only while no interior furnishes it. */
function deckDressing(g, r) {
    const st = { trim: 'trim' };
    g.mat('brass'); lathe(g, r, [[4.6, 0.02], [4.35, 0.02]]); lathe(g, r, [[2.4, 0.02], [2.25, 0.02]]);
    for (let i = 0; i < 16; i++) { g.at(0, 0.02, 0, (i / 16) * TAU); g.triangle([0.25, 0, 2.4], [-0.25, 0, 2.4], [0, 0, i % 4 ? 3.6 : 4.3]); g.pop(); }
    for (const a of [110, 170, 290, 340]) { const [px, pz] = polar([0, 0], a, 9.5); g.at(px, 0, pz, yawAt(a)); telescope(g); g.pop(); }
    g.at(-5.5, 0, 5);
    g.mat(st.trim).lathe([[1.2, 0], [1.2, 0.4], [0.6, 0.8], [0.4, 2.2], [0.7, 2.5], [0, 2.6]], { seg: 8 });
    g.mat('brass');
    for (let k = 0; k < 4; k++) { g.at(0, 4.6, 0, k * 0.8).rotX(k === 3 ? 1.57 : 0.4 * k); const pts = []; for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU; pts.push([Math.cos(a) * 2, Math.sin(a) * 2, 0]); } g.tube(pts, 0.07, g.L(6, 4, 3)); g.pop(); }
    g.mat('gilt').ball(0, 4.6, 0, 0.4, 10); g.pop();
}
/** The crowning stair spire of the Astronomy Tower: diminishing octagonal stages clasped by buttresses. */
function needle(C, B) {
  const g = C.g, st = B.st, [x, z] = B.needle, wall = 'earlyEnglish', trim = 'trim', y0 = 146;
  const oct = { seg: 8, a0: Math.PI / 8, flat: true, uv: 'y' };
  const prev = C.pal; C.pal = B.pal;
  // ties back to the shaft
  g.at(B.b.center[0], 0, B.b.center[1], yawAt(36));
  const r = B.b.radius;
  for (const y of [160, 184, 208]) { g.mat(wall).box(-1.3, y - 1, r - 0.5, 1.3, y + 3.5, r + 4, 'zZ'); g.taper(0, r + 1.7, y - 5, y - 1, 1.2, 4.5, 2.6, 4.5, 0, 0, ''); }
  g.pop();
  g.at(x, y0, z, yawAt(36));
  g.mat(wall); H.corbelCone(g, 6.2, { sides: 8, h: 18 });
  const stages = [[6.2, 0, 40], [5.2, 40, 70], [4.4, 70, 94]];
  stages.forEach(([R, a, b], k) => {
    const apo = R * Math.cos(Math.PI / 8), fw = 2 * R * Math.sin(Math.PI / 8);
    g.mat(wall).lathe([[R, a], [R, b]], oct);
    g.mat(trim).lathe(ringProf(R, PROF.cornice(b, 0.45, g.lod, -1.4)), oct);
    g.lathe(ringProf(R, PROF.string(a + 0.4, 0.3, g.lod)), oct);
    if (b - a > 30) g.lathe(ringProf(R, PROF.string((a + b) / 2, 0.25, g.lod)), oct);
    for (let i = 0; i < 8; i++) {
      const an = Math.PI / 8 + (i / 8) * TAU, fa = an + Math.PI / 8;
      // angle buttress ending in a pinnacle
      g.at(Math.sin(an) * R, a, Math.cos(an) * R, an);
      const bw = 1.3 - k * 0.2, bd = 1.8 - k * 0.4;
      if (k === 2 && Math.cos(an) < -0.3) { g.pop(); } else {
      g.mat(wall).box(-bw / 2, 0, -0.6, bw / 2, (b - a) * 0.55, bd, 'zyY');
      g.mat(trim).taper(0, bd / 2 - 0.3, (b - a) * 0.55, (b - a) * 0.55 + 1.2, bw, bd + 0.6, bw * 0.9, bd * 0.6 + 0.6, -bd * 0.2, 0, '');
      g.mat(wall).box(-bw * 0.45, (b - a) * 0.55 + 1.2, -0.6, bw * 0.45, b - a, bd * 0.6, 'zy');
      L.pin(C, 0, b - a, bd * 0.2, 9 - k, 'crocketed', { w: bw * 1.05 });
      g.pop(); }
      if (Math.cos(fa) < -0.5) continue; // faces the shaft
      g.at(Math.sin(fa) * apo, a, Math.cos(fa) * apo, fa);
      const rows = Math.max(1, Math.round((b - a) / 16));
      for (let j = 0; j < rows; j++) {
        const yy = 3 + (j * (b - a)) / rows;
        if ((i + j + k) % 2) L.xlight(C, 'xwin_b', 0, yy, 0, { s: [1.25, 1.9, 1.2], lit: 0.8, group: k === 2 ? 'castle:glow' + (i % 3) : undefined });
        else C.put('blind', 0, yy, 0, { s: [1.5 - k * 0.15, 2.4 - k * 0.2, 1.6] });
      }
      g.pop();
    }
  });
  // open lantern and spire
  g.move(0, 94, 0);
  H.lanternStage(C, 4.0, 11, { wall, trim, arch: 'lancet', fill: 0.6, pins: 10, pinKind: 'crocketed', gablets: 1.1, crockets: true, group: 'castle:glow0', gain: 1.8, glow: 2.5 });
  for (let i = 0; i < 4; i++) { g.at(0, 0, 0, Math.PI / 8 + (i * TAU) / 4); g.move(0, 0, 3.8); g.mat(wall).box(-0.4, -1, 1.6, 0.4, 3, 2.4); g.taper(0, 1.0, -5, -1, 0.5, 0.6, 0.8, 2.6, 0.9, 0, ''); K.flyer(g, 1.8, 2.5, 0, 7, 0.5, { wall, trim, drop: 1.5 }); L.pin(C, 0, 3, 2, 7, 'needle', { w: 0.9 }); g.pop(); }
  g.move(0, 11, 0);
  const SH = 50, f = H.greatSpire(C, 4.4, SH, { mat: 'earlyEnglish', trim, kind: 'spire', crockets: true, bands: [0.3, 0.55], tiers: 2, t0: 0.1, lit: 1, finial: false });
  // armillary crown
  const rc = f(0.62) + 0.9;
  g.mat('gilt');
  for (let k = 0; k < 2; k++) { g.at(0, SH * 0.62, 0, k * 1.6).rotX(k ? 1.2 : 1.57); const pts = []; const n = g.L(32, 16, 10); for (let i = 0; i <= n; i++) { const a = (i / n) * TAU; pts.push([Math.cos(a) * rc, Math.sin(a) * rc, 0]); } g.tube(pts, 0.16, g.L(6, 4, 3)); g.pop(); }
  K.finial(g, 0, SH - 2, 0, 3.4, 'gilt', 'gilt');
  g.mat('beacon').group('castle:beacon').ball(0, SH + 3.8, 0, 0.8, 8); g.group(null);
  L.glowAt(C, 0, SH + 3.8, 0, 4, 'castle:beacon', [1, 0.8, 0.55]);
  g.pop();
  C.pal = prev; C.count('turrets');
}
function telescope(g) {
  g.mat('oak'); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; g.beam([Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6], [0, 1.4, 0], 0.06); }
  g.mat('brass'); g.tube([[0, 1.1, -0.8], [0, 1.6, 0.2], [0, 2.2, 1.4]], (t) => 0.08 + t * 0.1, g.L(10, 6, 4), { cap: true });
}

// ------------------------------------------------------------------ Gryffindor
const gryff = {
  ownTurrets: true,
  style: { wall: 'towerhouse', trim: 'trim_warm', roof: 'slate_warm', spire: 'slate_warm' },
  dress(w, s) {
    if (w.shape !== 'mullion' || w.sill < 112 || w.sill > 154) return;
    // each pair of floors and each quarter of the tower was dressed by a different mason
    const k = Math.floor(hash(Math.floor((w.floor - 8) / 2), Math.floor(((Math.atan2(w.normal[0], w.normal[2]) + 3.2) / 6.3) * 3), 7) * 4);
    Object.assign(s, [{ tr: 'lights', lights: 3, surround: 'scots', hood: true }, { tr: 'mullion', lights: 3, surround: 'plain', splay: 0.26, hood: false }, { tr: 'cross', lights: 2, surround: 'scots', hood: true }, { tr: 'mullion', lights: 2, surround: 'heavy', splay: 0.26, hood: false }][k]);
  },
  plan(C, B) {
    B.hero = true; const r = B.b.radius;
    // bartizans above the dormitory floors
    [20, 110, 200, 290].forEach((a, i) => sub(C, B, a + 10, r + 0.6, 3.3, 160, 178 + (i % 2) * 3, { force: true, kind: i % 2 ? 'bell' : 'witch', roofH: i % 2 ? 13 : 15, corbelH: 5.5 }));
    // a stair turret climbing the lower shaft
    sub(C, B, 160, r + 2, 3.6, 64, 104, { base: 'ground', kind: 'flare', roofH: 9, range: 60 });
    const F = B.F[0];
    // shot holes and extra lights on the bare upper and lower stages
    for (let i = 0; i < 9; i++) for (const y of [156, 162]) { const u = uAt(F, i * 40 + (hash(i, y, 3) - 0.5) * 12), q = hash(i, y, 9); if (q < 0.4) continue; if (F.clear(u - 1.4, y, u + 1.4, y + 2.5, 0.8)) deco(F, u, y + q * 1.5, 'flat', q > 0.75 ? 2.0 : 1.1, q > 0.75 ? 2.2 : 1.8, { fill: hash(i, y) < 0.6 ? 'glass' : 'infill', d: 0.6, tr: q > 0.75 ? 'mullion' : undefined }); }
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, r = b.radius, top = b.topY, [x, z] = b.center;
    const F = H.towerBody(C, B, { zones: [[B.skirtTop, 106, 'rubble'], [106, 154, 'towerhouse'], [154, top, 'baronial']], found: { plinth: 1.0, mat: 'footing' } });
    H.emitDeco(C, B, F);
    // massive lower buttresses
    H.ribs(C, B, F, B.skirtTop, 100, { w: 3, d: 4, max: 5, every: 14, kind: 'raking', wall: 'footing', corbel: false });
    // oversailing at the common room and at the later cap
    for (const [y, o] of [[106, 0.7], [154, 0.9]]) {
      g.mat(st.trim); F.mould(g, 0, F.len, [...PROF.corbelCourses(y - 0.2, o, 4, g.lod), [o, y + 0.5], [-0.05, y + 1.0]]);
      W.streak(F, 0, F.len, y - 1.5, 7, 0.6);
    }
    gryffindorStage(C, B, F);
    ivyMass(C, F, uAt(F, 100), 14, 63.4, 30);
    // crown
    H.roundCrown(C, B, F, top, { out: 1.3, courses: 6, mw: 2.2, mh: 1.4 });
    g.at(x, top, z);
    const ir = 10, ih = 9;
    g.mat('baronial'); lathe(g, ir, [[ir, 0], [ir, ih]], { uv: 'y' });
    g.mat(st.trim); lathe(g, ir, ringProf(ir, PROF.cornice(ih, 0.5, g.lod)));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; g.at(Math.sin(a) * (ir - 0.1), 2.5, Math.cos(a) * (ir - 0.1), a); L.xlight(C, 'xwin_f', 0, 0, 0, { s: 2.2, lit: 0.8, temp: 0.3 }); g.pop(); }
    // square cap house breaking out of the drum
    g.at(0, 0, 0, 0.6); g.move(0, 0, 7);
    g.mat('baronial').box(-4, 0, -4, 4, 13, 4, 'yY');
    g.at(0, 0, 4); L.xlight(C, 'xwin_b', 0, 6, 0, { s: 1.2, group: 'castle:glow0', temp: 0.3 }); L.reliefAt(C, 0, 2.5, 0, 3, 0); g.pop();
    g.at(0, 13, 0, Math.PI / 2); H.gableRoof(C, { len: 8, span: 8, h: 8, mat: st.roof, wall: 'baronial', trim: st.trim, gable: 'crow', eave: 0.4 }); L.chimneyAt(C, -3.6, 6.5, 0, 5, 'stack', { yaw: Math.PI / 2, s: 1.4, smoke: true }); g.pop();
    g.pop();
    g.move(0, ih, 0);
    const f = H.greatSpire(C, ir + 1, 40, { mat: st.spire, kind: 'witch', sides: 0, tiers: 0, flag: 0, keepFlag: true, fs: 3 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; if (i === 1) continue; const rr = f(0.06) - 1.2; L.xlight(C, 'dorm_crow', Math.sin(a) * rr, 2.4, Math.cos(a) * rr, { s: 1.6, yaw: a, lit: 0.8, temp: 0.3 }); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.6, rr = f(0.36) - 0.6; L.xlight(C, 'lucarne', Math.sin(a) * rr, 14.4, Math.cos(a) * rr, { s: 1.5, yaw: a, temp: 0.3 }); }
    g.mat('leadwork'); lathe(g, 5, [[f(0.6) + 0.1, 24], [f(0.62) + 0.1, 24.8]]);
    g.pop();
  },
};

// ------------------------------------------------------------------ Ravenclaw
const raven = {
  ownTurrets: true,
  style: { wall: 'perpendicular', trim: 'trim_pale', roof: 'copper', spire: 'copper' },
  dress(w, s) {
    if (w.sill < 130) return;
    const k = Math.floor(hash(Math.floor((w.floor - 11) / 2), Math.floor(((Math.atan2(w.normal[0], w.normal[2]) + 3.2) / 6.3) * 3), 11) * 3);
    Object.assign(s, [{ tr: 'flowing', surround: 'rich', hood: true }, { tr: 'y', surround: 'plain', hood: false }, { tr: 'geometric', surround: 'gothic', hood: true }][k]);
  },
  plan(C, B) {
    B.hero = true; const r = B.b.radius;
    // slender sub-spires held off the shaft on flying arches, below the dormitory stage
    [[200, 64, 100, 4], [290, 64, 98, 3.6], [110, 80, 100, 3.2], [20, 84, 99, 3]].forEach(([a, y0, y1, rr], i) => {
      const [x, z] = polar(B.b.center, a, r + 3);
      const grounded = y0 === 64 && !C.site.blocked(x, z, rr, 64, 100, B.b);
      const nb = C.site.blocked(x, z, rr, 64, 130, B.b); if (nb && (nb.topY ?? 0) + (nb.roof?.height || 0) * 0.6 > 96) return;
      sub(C, B, a, r + 3, rr, grounded ? 64 : Math.max(y0, 84), y1, { base: grounded ? 'ground' : 'corbel', sides: 8, kind: 'needle', mat: 'copper', roofH: 16, pins: 5, force: true, crown: i === 0 ? 'lantern' : undefined });
    });
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, r = b.radius, top = b.topY, [x, z] = b.center;
    const F = H.towerBody(C, B, { found: { plinth: 0.8 }, zones: [[B.skirtTop, 100, 'earlyEnglish'], [100, 130, 'perpendicular'], [130, top, 'perpendicular', [1.04, 1.02, 0.98]]] });
    H.ribs(C, B, F, B.skirtTop, 108, { w: 1.6, d: 2.6, max: 8, every: 10, kind: 'gabled', pin: 7 });
    W.course(C, B, F, 99.8, { s: 0.3, far: true, kind: 'band' }); for (const y of [76, 88]) brokenCourse(C, B, F, y - 0.2, 5);
    // balcony under the common room
    const balcony = (y, out, lamps) => {
      g.mat(st.trim); F.mould(g, 0, F.len, [[-0.05, y - 1.6, 0.6], [out * 0.4, y - 1.1, 0.7], [out, y - 0.5], [out + 0.15, y - 0.3], [out + 0.15, y]]);
      g.mat('flags'); F.mould(g, 0, F.len, [[out + 0.15, y], [-0.05, y]]);
      H.roundRail(C, B, x, y, z, r + out, { rh: 1.2, rk: 'classic' });
      if (C.rec && lamps) for (let i = 0; i < 11; i++) { F.at(g, uAt(F, i * (360 / 11)), y, out - 0.15); C.put('lhead', 0, 1.7, 0, { group: 'castle:lamps' }); L.lamp(C, 0, 2, 0.4, { light: i % 4 === 0, i: 25, r: 18, max: 1000 }); g.pop(); }
    };
    balcony(118.3, 2.4, true);
    // colonnade around the common room
    for (let i = 0; i < 11; i++) {
      F.at(g, uAt(F, i * (360 / 11)), 118.3, 0);
      H.cluster(g, 0, 0, 11, 0.5, 0.45, st.trim, st.trim);
      g.mat(st.trim).box(-0.8, 10.8, -0.3, 0.8, 11.6, 1.4, 'z');
      if (i % 2 === 0) L.statueAt(C, 0, 11.6, 0.8, 2.6, i);
      else L.pin(C, 0, 11.6, 0.8, 4, 'crocketed');
      g.pop();
    }
    W.course(C, B, F, 129.6, { prof: PROF.cornice(130.2, 0.7, g.lod), far: true, holes: false });
    ravenclawStage(C, B, F);
    ivyMass(C, F, uAt(F, 250), 16, 63.4, 30);
    // crown: balustrade, peristyle drum, ribbed dome, lantern and needle
    H.roundCrown(C, B, F, top, { out: 1.2, h: 1.6, rail: 'balustrade', rk: 'classic', rh: 1.5 });
    g.at(x, top, z);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; const px = Math.sin(a) * (r + 1), pz = Math.cos(a) * (r + 1); if (i % 3 === 0) { g.mat(st.trim).block(px, 0, pz, 1.2, 1.8, 1.2); L.beastAt(C, px, 1.8, pz, 2.6, 2, a); } else L.pin(C, px, 1.2, pz, 6, 'crocketed'); }
    const dr = 10.5, dh = 8;
    H.lanternStage(C, dr, dh, { sides: 16, wall: st.wall, trim: st.trim, arch: 'round', fill: 0.55, group: 'castle:glow1', gain: 1.3, glow: 1.2, pins: 0 });
    for (let i = 0; i < 16; i++) { const a = Math.PI / 16 + (i / 16) * TAU; g.mat(st.trim); K.shaft(g, Math.sin(a) * (dr + 0.9), 0, dh - 0.6, Math.cos(a) * (dr + 0.9), 0.3, 'leaf'); if (g.lod >= 2) g.block(Math.sin(a) * (dr + 0.9), 0, Math.cos(a) * (dr + 0.9), 0.6, dh, 0.6, 'yY'); }
    g.mat(st.trim); lathe(g, dr, [[dr, dh - 0.7], [dr + 1.5, dh - 0.7], [dr + 1.6, dh], [dr - 0.5, dh + 0.3]]);
    g.move(0, dh, 0);
    const prof = [], n = g.L(14, 8, 5), domeH = 15;
    for (let i = 0; i <= n; i++) { const t = i / n, a = t * 1.32; prof.push([dr * Math.cos(a) * (1 + 0.04 * Math.sin(t * 3)), domeH * Math.sin(a) / Math.sin(1.32)]); }
    g.mat('copper'); lathe(g, dr, prof, { crease: 60 });
    g.mat('bronze');
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; g.tube(prof.map((p) => [Math.sin(a) * (p[0] + 0.1), p[1], Math.cos(a) * (p[0] + 0.1)]), (t) => 0.28 - t * 0.12, g.L(6, 4, 3)); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + Math.PI / 16, p = prof[Math.round(n * 0.3)]; L.xlight(C, 'xwin_o', Math.sin(a) * (p[0] - 0.1), p[1] - 1, Math.cos(a) * (p[0] - 0.1), { s: 1.6, yaw: a, lit: 1, temp: 0.9 }); }
    g.move(0, domeH - 0.5, 0);
    H.lanternStage(C, 3.2, 7, { wall: st.wall, trim: st.trim, arch: 'round', open: true, pins: 5, pinKind: 'crocketed' });
    H.beacon(C, 1.2, 4.6);
    L.lamp(C, 0, 3.2, 0, { i: 60, r: 35, max: 2000, glow: 4, color: [1, 0.75, 0.5] });
    g.move(0, 7, 0);
    H.greatSpire(C, 3.8, 26, { mat: 'copper', kind: 'ogee', sides: 8, rib: 'bronze', fs: 2.2, tiers: 0 });
    g.pop();
  },
};

// ------------------------------------------------------------------ West Tower (owlery)
const west = {
  ownTurrets: true,
  style: { wall: 'rubble', trim: 'trim', roof: 'stoneslate', spire: 'stoneslate' },
  dress(w, s) { if (w.room === 'owlery') { s.surround = 'norman'; s.splay = 0.35; } },
  plan(C, B) {
    B.hero = true; const F = B.F[0];
    // extra owl holes above the real openings
    for (let i = 0; i < 12; i++) for (let k = 0; k < 2; k++) if (hash(i, k, 4) < 0.7) deco(F, uAt(F, i * 30 + k * 15 + 15), 134.5 + k * 2.6 + hash(i, k, 2), 'round', 1.0, 1.6, { fill: hash(i, k) < 0.25 ? 'glow' : 'dark', d: 0.8, margin: 0.1 });
    sub(C, B, 250, B.b.radius + 1.5, 2.8, 64, 118, { base: 'ground', kind: 'flare', mat: 'slate_moss', roofH: 10, range: 80 });
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, r = b.radius, top = b.topY, [x, z] = b.center;
    const F = H.towerBody(C, B, { zones: [[B.skirtTop, 124, 'rubble'], [124, top, 'romanesque']], found: { plinth: 1.0, mat: 'footing' } });
    H.emitDeco(C, B, F);
    H.ribs(C, B, F, B.skirtTop, 122, { w: 2.4, d: 3.5, max: 6, every: 10, kind: 'raking', wall: 'footing', corbel: false });
    for (const y of [82, 100, 112]) brokenCourse(C, B, F, y, 9, { kind: 'band' });
    // ledge walk below the owlery
    g.mat(st.trim); F.mould(g, 0, F.len, [...PROF.corbelCourses(124.5, 1.4, 5, g.lod), [1.4, 125.2], [-0.05, 125.2]]);
    // timber perches and alighting boards
    for (const h of F.holes) {
      if (h.win?.room !== 'owlery') continue;
      F.at(g, h.x, h.y, 0);
      g.mat('timber_h').box(-1.3, -0.25, -0.3, 1.3, -0.05, 1.6);
      g.mat('timber'); for (const s of [-1, 1]) g.beam([s * 0.9, -1.4, -0.1], [s * 0.9, -0.25, 1.3], 0.14);
      g.beam([-1.6, 0.5, 1.5], [1.6, 0.5, 1.5], 0.1); for (const s of [-1, 1]) g.beam([s * 1.2, -0.1, 1.5], [s * 1.2, 0.5, 1.5], 0.1);
      L.perch(C, 0.4, 0.55, 1.5, ['owl']);
      g.pop();
    }
    if (C.rec) F.holes.forEach((h, i) => { if (h.deco && i % 4 === 0) { F.at(g, h.x, h.y, 0); L.perch(C, 0, 0, -0.1, ['owl']); g.pop(); } });
    for (let i = 0; i < 12; i++) { F.at(g, uAt(F, i * 30), 126, 0); g.mat('timber').beam([0, 3, -0.2], [0, 3.3, 2.6], 0.16); if (i % 2) L.perch(C, 0, 3.34, 2.2, ['owl']); g.pop(); }
    H.roundCrown(C, B, F, top, { out: 0.9, h: 2.2, kind: 'rough' });
    g.at(x, top, z);
    const ir = r - 2.6;
    H.lanternStage(C, ir, 6, { sides: 12, wall: 'timber', trim: 'timber', arch: 'round', open: true, fill: 0.6, base: false });
    g.mat('dark').cyl(0, 0, 0, ir * 0.5, ir * 0.5, 6, 10);
    g.move(0, 6, 0);
    H.greatSpire(C, ir + 1.2, 21, { mat: 'stoneslate', kind: 'flare', sides: 0, tiers: 1, lucarnes: 5, vane: 3, lit: 0.3 });
    g.pop();
    ivyMass(C, F, uAt(F, 160), 20, 63.4, 34); ivyMass(C, F, uAt(F, 40), 14, 63.4, 24);
  },
};

// ------------------------------------------------------------------ Headmaster
const head = {
  ownTurrets: true,
  style: { wall: 'decorated', trim: 'trim_warm', roof: 'copper', spire: 'copper' },
  plan(C, B) {
    B.hero = true; const r = B.b.radius;
    [[0, 100, 138], [154, 104, 146], [257, 108, 150], [103, 136, 156]].forEach(([a, y0, y1], i) => sub(C, B, a, r + (i === 3 ? 1.2 : 3.4), i === 3 ? 2 : 2.8, y0, y1, { sides: 8, kind: i % 2 ? 'ogee' : 'spire', mat: 'copper', roofH: 16, pins: 5, force: true, crown: i === 1 ? 'lantern' : undefined, corbelH: 7 }));
  },
  build(C, B) {
    const g = C.g, b = B.b, st = B.st, r = b.radius, top = b.topY, [x, z] = b.center;
    const F = H.towerBody(C, B, { found: { plinth: 0.7 } });
    H.ribs(C, B, F, B.skirtTop, 118, { w: 1.5, d: 2.4, max: 6, every: 10, kind: 'gabled', pin: 6 });
    for (const y of [82, 100, 112, 148]) W.course(C, B, F, y - 0.2, { s: 0.25, far: true });
    H.gallery(C, B, F, 124.2, { out: 2.0, drop: 1.6, lamps: 7 });
    W.course(C, B, F, 135.6, { prof: PROF.cornice(136, 0.6, g.lod), far: true, holes: false });
    for (let i = 0; i < 7; i++) { F.at(g, uAt(F, (i * 360) / 7), 124.2, 0); H.cluster(g, 0, 0, 11, 0.4, 0.35, st.trim, st.trim); L.pin(C, 0, 11.8, 0.4, 5, 'crocketed'); g.pop(); }
    // ties for the detached sub-turrets
    for (const t of B.turrets) { const a = Math.atan2(t.x - x, t.z - z), d = Math.hypot(t.x - x, t.z - z); if (d < r + 2) continue; g.at(x, 0, z, a); for (const y of [t.y0 + 4, t.y1 - 6]) { g.at(0, y, r - 0.3); K.flyer(g, d - r, 0, 0, 3, 0.8, { wall: st.wall, trim: st.trim, drop: 2 }); g.pop(); } g.pop(); }
    H.roundCrown(C, B, F, top, { out: 1.0, h: 1.5, rail: 'balustrade' });
    g.at(x, top, z);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; L.pin(C, Math.sin(a) * (r + 0.7), 1, Math.cos(a) * (r + 0.7), 7, 'crocketed'); }
    H.lanternStage(C, 7.5, 11, { wall: st.wall, trim: st.trim, arch: 'ogee', fill: 0.5, pins: 9, pinKind: 'crocketed', gablets: true, crockets: true, group: 'castle:glow2', gain: 1.4, glow: 1.5 });
    g.move(0, 11, 0);
    const f = H.greatSpire(C, 7.8, 44, { mat: 'copper', kind: 'spire', rib: 'bronze', bands: [0.45], tiers: 2, crockets: false, trim: st.trim, fs: 2.6 });
    
    g.pop();
  },
};

export const TOWERS = { astronomy_tower: astro, gryffindor_tower: gryff, ravenclaw_tower: raven, west_tower: west, headmaster_tower: head };
