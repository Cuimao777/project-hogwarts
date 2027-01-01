// The Armour Gallery and the first-years' antechamber.
import { corbel, brazier } from '../../lib.js';
import { PI, HP, TAU, lerp, clamp, curve, opening, shift, offset2, sides, uOf, wallMap, cut, stampAt, HOUSES, CANDLE, TORCH, FIRE, LAMPC, MOON, mul, ringV, circ, band, discZ, annulusY, starRelief, ell, boss, limb, spindle, turned, finial, scroll, leaf, rosette, pinnacle, fbox, panel, frameRect, timber, brace, bar2, chain, fxAt, lines, eased, spriteI, motes, pooled, cloth, swag, tassel, zAxis, xAxis } from './common.js';
import { shell, vaultPlan, even, drawVault, respond, vaultCorbel, timberCeiling, wainscotAll, wainscotRun, arcadeRun, blindArch, doorSurrounds, windowSurrounds, windowLight, floorBorder, medallion, runner, rug, inscription, eachWall, course, skirting, foil, cornice } from './arch.js';
import { girandole, cresset, corona, brassChandelier, banner, tapestry, framed, noticeBoard, candleGroup, candelabrum, torchere, hearth, lectern, hangingLamp } from './fittings.js';
import { swordG, polearmG, helmG, shieldG, benchG, tableG, statue } from './props.js';
import { art, artQuad } from './shader.js';

// ====================================================================== armour gallery
const PITCH = 3.1;
/** Fallback grid matching the suits' layout, used only when no slots are supplied. */
function armourSpots(R) {
  const real = R.slots.filter((s) => s.kind === 'armour');
  if (real.length) return real.map((s) => ({ x: s.x, z: s.z, nx: s.nx, nz: s.nz, w: s.wall, u: s.u, real: true })).filter((s) => s.w);
  const out = [];
  for (const w of R.walls) {
    const k = Math.floor((w.len - 1.6) / PITCH), map = wallMap(R, w);
    for (let i = 0; i < k; i++) {
      const u = (i - (k - 1) / 2) * PITCH;
      if (w.doors.some((d) => Math.abs(d.u - u) < d.o.w / 2 + 1.2) || w.windows.some((q) => Math.abs(q.u - u) < 0.9)) continue;
      const p = w.pt(u, 0.7); out.push({ x: p[0], z: p[1], nx: w.nx, nz: w.nz, w, u, real: false });
      map.items.push({ k: 'armour', u0: u - 0.55, u1: u + 0.55, y0: -1, y1: 2.7, m: 0.15 });
    }
  }
  return out;
}

/** Fan of weapons behind a shield, on the wall. */
function panoply(g, v) {
  stampAt(g, 'panoply' + v, (q) => {
    const n = v % 2 ? 6 : 5;
    for (let i = 0; i < n; i++) {
      const a = lerp(-1.15, 1.15, i / (n - 1));
      q.in(0, -0.1, 0.03, [0, 0, a], () => {
        if (v === 0) q.in(0, 0.95, 0, [0, 0, PI], () => swordG(q, 1.05));
        else if (v === 1) q.in(0, -0.75, 0, () => polearmG(q, i % 2 ? 1 : 3, 1.75));
        else if (v === 2) q.in(0, -0.7, 0, () => polearmG(q, 2, 1.7));
        else q.in(0, 0.9, 0, [0, 0, PI], () => swordG(q, 1.0));
      });
    }
    q.in(0, 0, 0.09, () => {
      if (v % 2) { // round targe
        q.m('minor_steel').c(0.6); zAxis(q, 0, 0, -0.02, () => q.lathe([[0.36, 0], [0.37, 0.02], [0.34, 0.03], [0.2, 0.07], [0.08, 0.09], [0, 0.1]], { seg: 24, crease: 50 }));
        q.c(1).m('minor_brass'); ringV(q, 0, 0, 0.01, 0.35, 0.018, 24, 4); ringV(q, 0, 0, 0.055, 0.2, 0.012, 20, 4); zAxis(q, 0, 0, 0.07, () => q.lathe([[0.08, 0], [0.06, 0.05], [0, 0.16]], { seg: 10 }));
        for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; boss(q, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.03, 0.022, 0.022, 0.02, 6); }
      } else shieldG(q, 'arms' + (v ? 6 : 0), 0.62, 0.78, 'minor_gilt');
    });
  }, 0, 0, 0);
}
function weaponRack(R, w = 1.6) {
  R.solid(0, 0.25, w, 0.45, 2.2, 0, { walk: false });
  R.geo((g) => stampAt(g, 'rack' + w, (q) => {
    q.m('minor_oakd');
    q.bmm(-w / 2, 0, 0.05, w / 2, 0.12, 0.45, 0.015, { skip: 'y' });
    for (const s of [-1, 1]) { q.bb(s * (w / 2 - 0.05), 0.9, 0.12, 0.08, 1.8, 0.08, 0.012); finial(q, s * (w / 2 - 0.05), 1.8, 0.12, 0.16, 0.04, 6); q.bar([s * (w / 2 - 0.05), 0.12, 0.42], [s * (w / 2 - 0.05), 0.7, 0.14], 0.05, 0.05); }
    q.bb(0, 1.5, 0.14, w, 0.1, 0.06, 0.01); q.bb(0, 0.6, 0.14, w, 0.08, 0.05, 0.01);
    const n = Math.floor(w / 0.26);
    for (let i = 0; i < n; i++) { const x = -w / 2 + 0.22 + ((w - 0.44) * i) / (n - 1); q.m('minor_iron'); q.bx(x - 0.04, 1.49, 0.16, x - 0.03, 1.51, 0.3); q.in(x, 0.12, 0.32, [-0.06, (i % 2) * 0.5 - 0.25, 0], () => polearmG(q, i % 4, 2.3 + (i % 3) * 0.08)); }
  }, 0, 0, 0));
}
/** Low rack of swords and helms. */
function swordRack(R, w) {
  R.solid(0, 0.25, w, 0.45, 1.3, 0, { walk: false });
  R.geo((g) => {
    g.m('minor_oakd'); g.bmm(-w / 2, 0, 0.05, w / 2, 0.14, 0.45, 0.02, { skip: 'y' });
    for (const s of [-1, 1]) { g.bb(s * (w / 2 - 0.05), 0.7, 0.15, 0.09, 1.4, 0.09, 0.012); finial(g, s * (w / 2 - 0.05), 1.4, 0.15, 0.16, 0.045, 6); }
    g.bb(0, 0.85, 0.2, w, 0.08, 0.14, 0.01); g.bb(0, 1.36, 0.2, w + 0.1, 0.05, 0.36, 0.012);
    const n = Math.floor((w - 0.2) / 0.3);
    for (let i = 0; i < n; i++) stampAt(g, 'rsword', (q) => swordG(q, 1.1), -w / 2 + 0.1 + ((i + 0.5) * (w - 0.2)) / n, 0.14, 0.32, [-0.08, 0, 0]);
  });
  for (let i = -1; i <= 1; i++) R.prop('minor_helm', i * w * 0.32, 1.385, 0.2, i * 0.3);
}
/** Recumbent effigy on a tomb chest. */
function effigy(R, x, z, yaw) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, 2.9, 1.5, 1.4, 0, { walk: false });
    R.geo((g) => {
      g.m('minor_gtrim'); g.blk(0, 0, 0, 3.0, 0.15, 1.6, 0.025, { skip: 'y' }); g.blk(0, 0.15, 0, 2.8, 0.12, 1.4, 0.03);
      g.m('minor_marbled'); g.blk(0, 0.27, 0, 2.5, 0.7, 1.1, 0.015);
      g.m('minor_marble').c(0.7); g.blk(0, 0.97, 0, 2.66, 0.1, 1.26, 0.025); g.c(1);
      for (const s of [0, PI]) g.in(0, 0, 0, s, () => { for (let i = 0; i < 5; i++) { const cx = (i - 2) * 0.48; g.m('minor_gilt'); g.archMould(shift(opening('lancet', 0.34, 0.54, 4, 0.25), cx, 0.34), 'archivoltS', 0.035, 0.025, 0.55); g.in(cx, 0.58, 0.57, () => shieldG(g, 'arms' + ((i * 3 + (s ? 1 : 0)) % 8), 0.22, 0.28, 'minor_gilt')); } });
      // the knight
      g.in(0, 1.07, 0, () => {
        g.m('minor_sculpt');
        g.soft(-0.85, 0.07, 0, 0.36, 0.14, 0.5, 0.06, 0.02, 1);
        g.m('minor_marble');
        ell(g, -0.82, 0.24, 0, 0.15, 0.13, 0.12, 12); ell(g, -0.8, 0.33, 0, 0.1, 0.06, 0.09, 8);
        ell(g, -0.42, 0.17, 0, 0.3, 0.16, 0.22, 14); ell(g, -0.08, 0.14, 0, 0.2, 0.13, 0.19, 12);
        for (const s of [-1, 1]) {
          ell(g, -0.6, 0.2, s * 0.24, 0.11, 0.1, 0.1, 10);
          limb(g, [[-0.58, 0.18, s * 0.27], [-0.3, 0.14, s * 0.3], [-0.42, 0.36, s * 0.05]], 0.065, 0.05, 8);
          limb(g, [[0.0, 0.13, s * 0.1], [0.45, 0.13, s * 0.11], [0.9, 0.1, s * 0.1]], 0.09, 0.055, 8);
          ell(g, 0.46, 0.17, s * 0.11, 0.07, 0.06, 0.07, 8); ell(g, 0.96, 0.17, s * 0.1, 0.06, 0.13, 0.06, 8);
        }
        spindle(g, [-0.42, 0.36, 0], [-0.5, 0.5, 0], 0.05, 8);
        g.m('minor_gilt'); g.in(0.75, 0.33, 0, [0, 0, HP], () => g.in(0, 0, 0, HP, () => swordG(g, 1.1)));
        g.m('minor_sculpt'); ell(g, 1.12, 0.12, 0, 0.14, 0.13, 0.3, 10); ell(g, 1.1, 0.24, 0.28, 0.11, 0.11, 0.11, 8);
      });
    });
    for (const s of [-1, 1]) for (const t of [-1, 1]) if (s * t > 0) candleGroup(R, s * 1.2, 1.07, t * 0.5, { n: 3, s: 0.8, dish: false, light: s > 0 ? 3 : 0 });
  });
}

function gallery(R) {
  const S = sides(R), T = 'minor_gtrim';
  const spots = armourSpots(R);
  // beams fall midway between the suits
  const bpos = []; for (let k = -5; k < 5; k++) { const x = (k + 0.5) * PITCH; if (Math.abs(x) < R.w / 2 - 1) bpos.push(x); }
  const clearAt = (x, z, y) => { const w = z < 0 ? S.n : S.s; return wallMap(R, w).free(uOf(w, x, z), 0.25, y, R.h, { m: 0.15 }); };
  timberCeiling(R, { axis: 'x', pos: bpos, bw: 0.32, bd: 0.42, mat: 'minor_timber', boards: 'planks_dark', brace: 0.9, canBrace: clearAt, corbel: T, moulded: true, purlins: 3, joist: 0.8 });
  R.geo((g) => { // painted bosses and a frieze of small shields on the beams
    bpos.forEach((x, i) => { for (const z of [-3.1, 0, 3.1]) stampAt(g, 'gboss', (q) => { q.m('minor_gilt').c(0.8); q.in(0, 0, 0, [HP, 0, 0], () => rosette(q, 0, 0, 0, 0.16, 8)); }, x, R.h - 0.49, z); });
  });
  for (const x of bpos) for (const w of [S.n, S.s]) { const u = uOf(w, x, w.z); if (clearAt(x, w.z, R.h - 1.72)) wallMap(R, w).take(u - 0.2, u + 0.2, R.h - 1.8, 9, 'beam'); }

  doorSurrounds(R, { mat: T, mw: 0.3, hood: true, key: true, over: (g, sp, mw) => g.in(0, sp.h + mw + 0.6, 0.06, () => shieldG(g, 'crest', 0.7, 0.88, 'minor_gilt')) });
  windowSurrounds(R, { mat: T, mw: 0.14 });

  // ---- a shallow canopied bay behind every suit
  spots.forEach((s, i) => {
    const map = wallMap(R, s.w);
    let half = 0.68, clash = false;
    for (const it of map.items) if (it.k === 'win' || it.k === 'door') { const gap = Math.max(it.u0 - s.u, s.u - it.u1); if (gap < 0.62) clash = true; half = Math.min(half, gap - 0.3); }
    half = Math.max(0.5, half);
    const lim = map.above(s.u - half - 0.1, s.u + half + 0.1, 2.0, 0.08, ['armour', 'bay']);
    const top = Math.min(3.15, lim - 0.3);
    s.w.at(s.u, () => {
      R.geo((g) => {
        const v = i % 3, key = `abay${half.toFixed(2)}${top.toFixed(2)}${v}${clash}`;
        stampAt(g, key, (q) => {
          if (!clash && top > 2.4) {
            const rise = Math.min(0.75, top * 0.25), pts = opening('tudor', half * 2, top, 8, rise), sp = top - rise;
            art(q, 'dosser' + v); q.fill(pts, 0.012, 1, (p) => [p[0] / (half * 2) + 0.5, p[1] / 3.15]);
            q.m(T); q.archMould(pts, 'archivolt', 0.16, 0.1);
            for (const k of [-1, 1]) {
              const x = k * (half + 0.08);
              fbox(q, x - 0.11, 0, 0, x + 0.11, 0.42, 0.15, 0.02, 'y'); fbox(q, x - 0.11, sp - 0.06, 0, x + 0.11, sp + 0.04, 0.16, 0.015);
              q.lathe([[0.05, 0.42], [0.035, 0.48], [0.035, sp - 0.16], [0.06, sp - 0.06]], { x, z: 0.09, seg: 6, arc: PI, phase: PI });
            }
            q.prism([[-0.09, top - 0.03], [0.09, top - 0.03], [0.13, top + 0.22], [-0.13, top + 0.22]], 0, 0.14, { bevel: 0.015, back: false });
            q.m('minor_gilt').c(0.8); rosette(q, 0, top + 0.1, 0.14, 0.07, 6); q.c(1);
          }
          q.m('minor_marbled'); q.hrect(-0.7, 0, 0.7, 1.25, 0.006);
          q.m('minor_inlay'); q.hrect(-0.7, 1.25, 0.7, 1.29, 0.007); for (const k of [-1, 1]) q.hrect(k * 0.7 - 0.02, 0.1, k * 0.7 + 0.02, 1.25, 0.007); q.c(1);
        }, 0, 0, 0);
      });
      map.take(s.u - half - 0.12, s.u + half + 0.12, 0, top + 0.15, 'bay');
      if (!s.real) { // stand-in when the enchanted suits are absent
        R.post(0, 0.7, 0.4, 2, { walk: false });
        R.geo((g) => stampAt(g, 'standin', (q) => { q.m(T); q.blk(0, 0, 0, 0.8, 0.12, 0.6, 0.02); q.m('minor_oakd'); q.cyl(0, 0.12, 0, 0.04, 0.04, 1.5, 6); q.bb(0, 1.5, 0, 0.6, 0.05, 0.05); q.m('minor_steel'); q.in(0, 1.0, 0, 0, () => q.lathe([[0.17, 0], [0.15, 0.15], [0.2, 0.4], [0.2, 0.5], [0.08, 0.6]], { seg: 12 }), [1, 1, 0.7]); q.in(0, 1.62, 0, () => helmG(q)); q.in(0.38, 0.12, 0, () => polearmG(q, 1)); }, 0, 0, 0.7));
      }
      if (i % 2 === 0) R.light(0, 4.3, 2.8, { i: 20, r: 7.5, color: [1, 0.8, 0.6], dir: [0, -1, -0.8], angle: 40, size: 0.6, flicker: 0, vol: 0.12 });
    });
  });

  // ---- between the suits: panoplies, torches, pennons
  let k = 0, tc = 0;
  const torch = (w, map, u) => { map.take(u - 0.25, u + 0.25, 1.5, 3.2); const lit = tc++ % 2 === 0; w.at(u, () => cresset(R, 0, 2.25, { light: lit ? 11 : 0, r: 9 })); };
  for (const w of R.walls) {
    const map = wallMap(R, w);
    for (const [a, b] of map.spans(0.5, 3.0, { m: 0.05, min: 0.5, edge: 0.5, skip: ['beam'] })) {
      const L = b - a, u = (a + b) / 2;
      if (L > 3.0) { // long free stretch: a great tapestry over a rack of arms, flanked by torches
        const tw = Math.min(3.6, L - 1.3);
        map.take(u - tw / 2, u + tw / 2, 0, 4.6);
        const nm = ['tapestry_war', 'tapestry_hunt', 'tapestry_found'][k++ % 3];
        w.at(u, () => { R.geo((g) => tapestry(g, nm, 0, 4.55, tw)); swordRack(R, Math.min(2.6, tw - 0.4)); });
        torch(w, map, a + 0.3); torch(w, map, b - 0.3);
        continue;
      }
      if (L < 0.55) continue;
      const v = k++, kind = v % 3;
      if (kind === 0 && L >= 1.1) { map.take(u - 0.5, u + 0.5, 0, 2.8); w.at(u, () => weaponRack(R, Math.min(1.5, L - 0.2))); }
      else if (kind === 1 || L < 1.0) torch(w, map, u);
      else if (map.free(u, 0.5, 1.3, 3.1, { m: 0.0, skip: ['bay', 'armour', 'beam'] })) { map.take(u - 0.5, u + 0.5, 1, 3.1); const sc = Math.min(1, (L + 0.15) / 1.7); w.at(u, () => R.geo((g) => g.in(0, 2.1, 0, 0, () => panoply(g, ((v / 3) | 0) % 4), sc))); }
      else torch(w, map, u);
    }
    // heraldry above each suit
    for (const s of spots) if (s.w === w && map.free(s.u, 0.4, 3.65, 4.6, { m: 0.15 })) { const n = 'arms' + (Math.abs(Math.round(s.u * 3) + w.i) % 8), p = w.pt(s.u, 0.06); R.prop('minor_' + n, p[0], 4.1, p[1], w.yaw, { s: 1.1 }); }
  }
  eachWall(R, (g, map) => {
    g.m(T); course(g, map, 0, 'plinth', 0.08, 0.35, { skip: ['armour', 'used', 'portrait'], m: 0.05 });
    course(g, map, 3.5, 'string', 0.07, 0.1, { skip: ['armour', 'bay', 'beam'], m: 0.1 });
  });

  // ---- floor and central aisle (patrol lanes at |z|~3.9 and x~12.9 stay clear)
  R.geo((g) => {
    runner(g, [[-12.6, 0], [-5.8, 0]], 2.0, 'minor_runner2'); runner(g, [[5.8, 0], [11.6, 0]], 2.0, 'minor_runner2');
    medallion(g, -4, 0, 1.5, { gt: [0.5, 0.5, 0.5] }); medallion(g, 4, 0, 1.5, { gt: [0.5, 0.5, 0.5] });
  });
  floorBorder(R, 1.6, 0.2, 'minor_marbled');
  effigy(R, 0, 0, 0);
  // the muster bell
  R.at(-7.0, 0, 1.9, 2.4, () => {
    R.post(0, 0, 0.5, 2.2, { walk: false });
    R.geo((g) => {
      g.m(T); g.lathe([[0.6, 0], [0.6, 0.2], [0.5, 0.25], [0.5, 0.3], [0, 0.3]], { seg: 8, flat: true });
      g.m('minor_iron');
      for (const s of [-1, 1]) { g.cyl(s * 0.42, 0.3, 0, 0.035, 0.03, 1.9, 8); g.ball(s * 0.42, 2.24, 0, 0.06, 8); limb(g, [[s * 0.42, 0.3, 0.3], [s * 0.42, 0.5, 0.1], [s * 0.42, 0.8, 0]], 0.02, 0.02, 5); limb(g, [[s * 0.42, 0.3, -0.3], [s * 0.42, 0.5, -0.1], [s * 0.42, 0.8, 0]], 0.02, 0.02, 5); scroll(g, s * 0.3, 1.95, 0, 0.1, 0.015, s > 0 ? 0 : PI, s, 1.2); }
      g.rod([-0.5, 2.15, 0], [0.5, 2.15, 0], 0.03, 0.03, 6);
      bar2(g, circ(0, 2.15, 0.42, 10, 0, PI, 0.3), 0.03, 0.03);
    });
    const st = R.state('bell', {}), fx = fxAt(R, 0, 1.8, 0);
    R.mover(0, 2.12, 0, 0, (g) => {
      g.m('minor_bronze'); g.lathe([[0.27, -0.62], [0.28, -0.58], [0.22, -0.5], [0.17, -0.3], [0.15, -0.14], [0.08, -0.08], [0, -0.07]], { seg: 20, crease: 50 });
      g.lathe([[0.25, -0.62], [0.15, -0.3], [0, -0.12]], { seg: 16, inward: true });
      g.torus(0, -0.5, 0, 0.225, 0.012, 20, 4); ringV(g, 0, -0.04, 0, 0.05, 0.015, 10, 4);
      g.m('minor_iron'); g.rod([0, -0.1, 0], [0, -0.6, 0], 0.012, 0.012, 4); g.ball(0, -0.62, 0, 0.04, 8);
      g.m('rope'); g.rod([0, -0.64, 0], [0, -1.2, 0], 0.012, 0.012, 4); tassel(g, 0, -1.2, 0, 1.2);
    }, (t, dt, m) => { if (st.kick) { st.kick = false; m.k = 1; } m.k = Math.max(0, m.k - dt * 0.25); return { rx: Math.sin(t * 6) * 0.5 * m.k * m.k }; },
    { id: 'bell', prompt: '敲响集结钟 Ring the muster bell', useY: -0.6, r: 0.6, use: () => { st.kick = true; fx.sound('bell', 0.7, 1.3); let n = 0; try { n = fx.svc('armour')?.salute?.({ room: 'armour_gallery' }) || 0; } catch (e) { n = 0; } if (!n) fx.sound('armour', 0.7); fx.say('钟声回荡，整条长廊的盔甲齐刷刷地行礼。', 'The bell echoes and every suit in the gallery salutes as one.'); } });
  });
  // display table of helms and blades
  R.at(8, 0, 0, 0, () => {
    R.solid(0, 0, 2.6, 1.0, 0.85);
    R.geo((g) => { tableG(g, 2.6, 1.0, 0.85, 'minor_oakd', { lr: 0.06 }); g.m('minor_velvet').c(0.25, 0.03, 0.03); g.bx(-1.0, 0.85, -0.52, 1.0, 0.858, 0.52); for (const s of [-1, 1]) g.vrect(-1.0, 0.55, 1.0, 0.858, s * 0.52, s); g.c(1); g.m('minor_oakd'); for (const x of [-0.7, 0, 0.7]) { g.cyl(x, 0.858, 0, 0.1, 0.08, 0.03, 10); g.cyl(x, 0.88, 0, 0.025, 0.025, 0.3, 6); } });
    for (const x of [-0.7, 0.7]) R.prop('minor_helm', x, 1.15, 0, x, { s: 1.1 });
    R.movable('minor_helm', 0, 1.15, 0, 0.3);
    R.geo(() => { for (const s of [-1, 1]) R.d.in(-0.6 * s, 0.875, s * 0.32, [0, s > 0 ? 0.1 : PI - 0.1, -HP], () => R.d.in(0, 0, 0, HP, () => swordG(R.d, 1.1))); });
    candleGroup(R, 1.15, 0.85, 0.3, { light: 4 });
    R.movable('tome', -1.15, 0.85, -0.25, 0.3, { tint: [0.3, 0.1, 0.08] });
  });
  R.breakable('urn', -5.9, 0, -5.75, 0, { s: 1.0 });
  R.breakable('minor_amphora', -9.2, 0, -5.75, 0, { s: 1.3 });
  for (const x of [-4, 4]) for (const s of [-1, 1]) { if (x < 0 && s > 0) continue; R.at(x, 0, s * 2.0, s > 0 ? 0 : PI, () => { R.solid(0, 0, 2.0, 0.46, 0.46); R.geo((g) => benchG(g, 2.0, 'minor_oakd', { cushion: [0.06, 0.08, 0.18] })); for (const q of [-0.5, 0.5]) R.seat(q, 0, 0, 'bench', { height: 0.5 }); }); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) torchere(R, s * 2.1, t * 1.25, { mat: 'minor_iron', n: 4, light: s * t > 0 ? 7 : 0 });

  // pennons hung from the beams and iron coronas
  R.geo((g) => { bpos.forEach((x, i) => { if (i % 2 || Math.abs(x) > 12) return; for (const s of [-1, 1]) g.in(x, 0, s * 2.6, HP, () => banner(g, 'pennon' + (((i >> 1) + (s > 0 ? 1 : 0)) % 4), 0, R.h - 0.65, 0.62, { z: 0, two: true, hang: R.h - 0.4, hem: 'swallow', rod: 'minor_iron', sway: 0.5 })); }); });
  for (const x of [-7.75, -1.55, 4.65, 10.85]) corona(R, x, 3.7, 0, { r: 0.95, n: 10, light: 22, range: 12, top: R.h - 0.4, trim: 'minor_brass' });
  windowLight(R, { day: 16, moon: 22, r: 11 });
  motes(R, -6, 2.5, 3, [8, 3, 4]); motes(R, 8, 2.5, 3, [8, 3, 4]);

  R.node(-6.5, -1.5);
  R.view([-12.8, 1.8, -0.9], [6, 2.0, 0.6], 68);
  R.view([11.8, 1.7, 2.4], [-4, 1.8, -2.2], 68);
  R.view([4.4, 1.65, -2.6], [7.6, 1.7, -5.8], 65);
}

export const galleryDef = pooled({
  style: shell({ wall: 'minor_gstone', trim: 'minor_gtrim', floor: 'minor_flags', floorTint: [0.85, 0.85, 0.88], ceiling: 'custom', ceilAt: () => 5.0 }),
  look: { min: 0.75, bounce: [0.028, 0.021, 0.016], day: 0.22, base: [0.006, 0.007, 0.011], haze: 0.006, topFall: 0.55, grime: 0.5 },
  reroute: true, fixtures: false, build: gallery,
});

// ====================================================================== antechamber
const anteVault = (r) => vaultPlan(even(r[0], r[2], 4), [r[1], r[3]], 3.2, 2.2, { pointed: 0.4, dome: 0.06 });

function antechamber(R) {
  const S = sides(R), T = 'minor_wtrim';
  const cx = R.cx;
  const V = anteVault(R.S.inner);
  R.geo((g) => drawVault(g, V, { web: 'minor_vault', tint: [1, 0.93, 0.84], rib: T, rw: 0.2, tw: 1.8, td: 1.5, boss: 'minor_gilt', ridge: true, tierceron: true, lierne: true, n: 7, wallRibs: (x) => Math.abs(x - cx) < 8 }));
  for (const w of [S.n, S.s]) for (const u of V.bays(w).div) {
    const map = wallMap(R, w);
    if (!map.free(u, 0.4, 0, 3.2, { m: 0.2 })) continue;
    map.take(u - 0.4, u + 0.4);
    w.at(u, () => { R.geo((g) => respond(g, 0, 0, V.ys, { r: 0.13, mat: T, band: true })); R.solid(0, 0.12, 0.7, 0.25, 3, 0, { shadow: false, walk: false }); });
  }
  doorSurrounds(R, { mat: T, mw: 0.34, hood: true, key: true, colMat: 'minor_marbleg' });

  // hearth in the west end, flanked by settles
  const W0 = wallMap(R, S.w); W0.take(-1.8, 1.8);
  S.w.at(0, () => {
    hearth(R, 0, { w: 3.2, h: 1.9, d: 0.8, top: R.h, mat: T, shape: 'round', breast: 'minor_wstone', light: 30, r: 13, over: (g, w, h, d) => {
      g.in(0, 0, d, () => {
        blindArch(g, 0, h + 0.35, 1.7, 2.2, { mat: T, shape: 'round', back: 'minor_wallred', mw: 0.16, key: true });
        g.in(0, h + 1.35, 0.08, () => shieldG(g, 'crest', 0.95, 1.2, 'minor_gilt'));
      });
    } });
    candelabrum(R, -1.15, 2.0, 0.7, 0, { n: 3, light: 0 }); candelabrum(R, 1.15, 2.0, 0.7, 0, { n: 3, light: 0 });
    R.prop('logs', 2.3, 0, 0.4, 0.1);
    R.geo((g) => rug(g, 0, 3.0, 3.0, 4.0, HP, 'minor_rug'));
    for (const s of [-1, 1]) { R.geo((g) => { blindArch(g, s * 3.2, 1.3, 1.3, 2.3, { mat: T, shape: 'round', back: 'minor_wstone', backTint: [0.65, 0.62, 0.6], mw: 0.14, key: true }); framed(g, s < 0 ? 'stilllife' : 'honours', s * 3.2, 2.3, 0.9, { f: 0.08, z: 0.01, mat: s < 0 ? 'minor_gilt' : 'minor_oakd' }); }); W0.take(s * 3.2 - 0.8, s * 3.2 + 0.8, 1.1, 4); }
    for (const s of [-1, 1]) R.at(s * 1.9, 0, 3.1, -s * HP, () => { R.solid(0, 0, 2.2, 0.5, 0.5); R.geo((g) => benchG(g, 2.2, 'minor_oakd', { back: true, cushion: [0.3, 0.05, 0.04] })); for (const q of [-0.6, 0, 0.6]) R.seat(q, 0.03, 0, 'bench', { height: 0.5 }); });
    R.at(0, 0, 3.1, () => { R.post(0, 0, 0.45, 0.6); R.geo((g) => { g.m('minor_oakd'); g.lathe([[0.3, 0], [0.3, 0.05], [0.08, 0.12], [0.06, 0.4], [0.1, 0.5], [0.5, 0.54], [0.5, 0.6], [0, 0.6]], { seg: 20 }); }); R.prop('teapot', 0.1, 0.6, 0, 0.5); R.prop('teacup', -0.2, 0.6, 0.15, 0); R.prop('teacup', -0.1, 0.6, -0.22, 1); R.movable('book', 0.25, 0.6, 0.2, 0.7, { tint: [0.4, 0.25, 0.1] }); });
  });

  // east end: the four founders' banners around a ceremonial false door to the hall
  const E0 = wallMap(R, S.e); E0.take(-4.2, 4.2);
  S.e.at(0, () => {
    R.solid(0, 0.2, 3.4, 0.4, 3.5, 0, { walk: false });
    R.geo((g) => {
      const pts = opening('round', 2.4, 3.6, 12);
      g.m('minor_oakd'); g.fill(pts, 0.03);
      for (let i = 0; i < 10; i++) { const x = -1.2 + i * 0.24 + 0.12, top = 2.4 + Math.sqrt(Math.max(0, 1.44 - x * x)) - 0.03; g.jit(0.25); fbox(g, x - 0.115, 0, 0.03, x + 0.115, top, 0.07, 0.012, 'y'); } g.c(1);
      g.m('minor_iron');
      for (const s of [-1, 1]) { for (const y of [0.7, 2.2]) { g.bb(s * 0.65, y, 0.08, 1.05, 0.08, 0.02, 0.005); scroll(g, s * 0.3, y + 0.1, 0.085, 0.1, 0.015, -HP, s, 1.1, 4); scroll(g, s * 0.3, y - 0.1, 0.085, 0.1, 0.015, HP, -s, 1.1, 4); } ringV(g, s * 0.2, 1.3, 0.12, 0.1, 0.018, 14, 5); boss(g, s * 0.2, 1.4, 0.07, 0.06, 0.06, 0.04, 8); }
      g.bb(0, 1.8, 0.08, 0.06, 3.58, 0.03, 0.01);
      g.m(T); g.band(pts, offset2(pts, 0.5), 0, 0.3, { back: false }); g.archMould(pts, 'archivolt', 0.3, 0.14, 0.3); g.archMould(offset2(pts, 0.3), 'archivoltS', 0.18, 0.1, 0.3);
      for (const s of [-1, 1]) { g.m('minor_marbleg'); g.cyl(s * 1.36, 0.5, 0.42, 0.08, 0.08, 1.7, 12, 0); g.m(T); fbox(g, s * 1.45 - 0.3, 0, 0, s * 1.45 + 0.3, 0.4, 0.55, 0.03, 'y'); g.lathe([[0.13, 0.4], [0.13, 0.45], [0.085, 0.52]], { x: s * 1.36, z: 0.42, seg: 12 }); g.lathe([[0.085, 2.18], [0.14, 2.36], [0.14, 2.4]], { x: s * 1.36, z: 0.42, seg: 12 }); fbox(g, s * 1.45 - 0.3, 2.4, 0, s * 1.45 + 0.3, 2.52, 0.58, 0.02); }
      inscription(g, 'motto', 0, 4.55, 3.0, { stone: true, mat: T });
      banner(g, 'welcome', 0, 3.3, 2.5, { z: 0.66, hem: 'flat', sway: 0.3 });
      // worn steps before the doors
      g.m(T); g.bmm(-2.0, 0, 0, 2.0, 0.16, 0.75, 0.025, { skip: 'y' }); g.bmm(-2.3, 0, 0, 2.3, 0.08, 1.1, 0.02, { skip: 'y' });
    });
    R.floor(-2.0, 0, 2.0, 0.75, 0.16, { th: 0.16 });
    for (const s of [-1, 1]) {
      torchere(R, s * 2.65, 0.75, { light: 8, mat: 'minor_iron' });
      R.geo((g) => {
        blindArch(g, s * 3.5, 1.0, 1.1, 2.5, { mat: T, shape: 'round', back: 'minor_wallred', backTint: [0.7, 0.7, 0.7], mw: 0.16, key: true });
        g.m(T); g.blk(s * 3.5, 0, 0.4, 0.7, 0.2, 0.7, 0.02, { skip: 'y' }); g.blk(s * 3.5, 0.2, 0.4, 0.56, 0.7, 0.56, 0.02); g.blk(s * 3.5, 0.9, 0.4, 0.68, 0.1, 0.68, 0.02);
        stampAt(g, 'founder' + s, (q) => { q.m('minor_sculpt').c(1, 0.93, 0.85); statue(q, s < 0 ? 0 : 2, s < 0 ? { beard: true } : {}); }, s * 3.5, 1.0, 0.4, -s * 0.25, 0.95);
      });
      R.solid(s * 3.5, 0.4, 0.7, 0.7, 2.8, 0, { walk: false });
    }
  });

  // house banners in the four southern bays, benches beneath
  const sb = V.bays(S.s).mid, nb = V.bays(S.n).mid;
  sb.forEach((b, i) => {
    const H = HOUSES[i % 4]; wallMap(R, S.s).take(b.u - 1.6, b.u + 1.6, 0, 5);
    S.s.at(b.u, () => {
      R.geo((g) => {
        blindArch(g, 0, 1.0, 2.6, 3.7, { mat: T, shape: 'round', rise: 1.3, back: 'minor_wstone', backTint: [0.62, 0.6, 0.58], mw: 0.18, sill: false, key: true });
        banner(g, 'banner_' + H.id, 0, 4.2, 1.35, { z: 0.14 });
        for (const s of [-1, 1]) g.in(s * 1.0, 2.5, 0.05, () => shieldG(g, 'arms_' + H.id, 0.36, 0.45, 'minor_gilt'));
        g.in(0, 0, 0.4, () => benchG(g, 2.6, 'minor_oak', { back: true, cushion: mul(H.cloth, 0.8) }));
      });
      R.solid(0, 0.4, 2.6, 0.5, 0.5);
      for (const q of [-0.8, 0, 0.8]) R.seat(q, 0.43, 0, 'bench', { height: 0.5, house: H.id });
      if (i === 1) R.prop('minor_satchel', 0.4, 0.52, 0.42, 0.3, { tint: [0.25, 0.14, 0.08] });
      if (i === 2) R.movable('book', -0.4, 0.52, 0.42, 1.0, { tint: [0.1, 0.15, 0.4] });
      if (i === 0) R.prop('minor_trunk', 1.75, 0, 0.5, 0.3, { tint: [0.3, 0.12, 0.08], s: 0.8 });
      if (i === 3) { R.prop('cage', -1.7, 0, 0.45, 0); }
      R.light(0, 3.4, 2.2, { i: 7, r: 6, color: LAMPC, flicker: 0.04, size: 0.8, vol: 0 });
    });
  });
  // northern bays
  nb.forEach((b, i) => {
    const p = S.n.pt(b.u), map = wallMap(R, S.n);
    if (Math.abs(p[0]) < 3) { // either side of the entrance
      const u = (p[0] < 0 ? -1 : 1) * 2.9;
      if (!map.free(u, 0.9, 0, 3.5, { m: 0.2 })) return;
      map.take(u - 0.9, u + 0.9);
      S.n.at(u, () => {
        if (u < 0) { R.geo((g) => noticeBoard(g, 0, 1.9, 1.5, 1.0)); R.prop('coat_rack', 0.6, 0, 0.5, 0); R.prop('minor_trunk', -0.4, 0, 0.4, 0.1, { tint: [0.3, 0.16, 0.08] }); }
        else { R.geo((g) => framed(g, 'landscape2', 0, 2.3, 1.6, { f: 0.12, crest: true })); R.solid(0, 0.3, 1.5, 0.5, 0.85); R.geo((g) => g.in(0, 0, 0.3, () => tableG(g, 1.5, 0.5, 0.85, 'minor_oakd', { drawers: 1 }))); candleGroup(R, -0.4, 0.85, 0.3, { light: 4 }); R.breakable('vase', 0.4, 0.85, 0.3, 0, { s: 0.9 }); }
      });
      return;
    }
    map.take(b.u - 1.6, b.u + 1.6);
    S.n.at(b.u, () => {
      if (p[0] > 0) { // luggage of the new arrivals
        R.geo((g) => tapestry(g, 'tapestry_found', 0, 4.1, 3.2));
        const cols = [[0.3, 0.16, 0.08], [0.12, 0.16, 0.12], [0.35, 0.1, 0.07], [0.15, 0.13, 0.12]];
        R.prop('minor_trunk', -0.9, 0, 0.45, 0.08, { tint: cols[0] }); R.prop('minor_trunk', 0.15, 0, 0.42, -0.05, { tint: cols[1] });
        R.prop('minor_trunk', -0.5, 0.5, 0.45, 0.2, { tint: cols[2], s: 0.9, solid: false });
        R.prop('cage', -0.5, 0.95, 0.45, 0); R.prop('owl', 0.3, 0.5, 0.45, 0.4);
        R.prop('minor_trunk', 1.2, 0, 0.6, -0.4, { tint: cols[3] });
        R.movable('minor_satchel', 1.2, 0.5, 0.6, 0.2, { tint: [0.35, 0.2, 0.1] });
        R.prop('minor_trunk', 0.5, 0, 1.25, 0.5, { tint: cols[2], s: 0.9 }); R.prop('basket', -0.7, 0, 1.15, 0); R.prop('broom', 1.75, 0, 0.3, 0, { rot: [-0.15, 0, 0] });
        R.light(0, 3.2, 2.2, { i: 6, r: 6, color: LAMPC, flicker: 0.04, size: 0.8, vol: 0 });
      } else {
        R.geo((g) => { framed(g, 'landscape', 0, 2.6, 2.4, { f: 0.16, crest: true }); g.in(0, 0, 0.35, () => tableG(g, 2.0, 0.55, 0.9, 'minor_oakd', { drawers: 2 })); });
        R.solid(0, 0.35, 2.0, 0.55, 0.9);
        candelabrum(R, 0, 0.9, 0.35, 0, { light: 6 });
        R.breakable('minor_amphora', -0.7, 0.9, 0.35, 0, { s: 0.7 }); R.prop('minor_bust2', 0.7, 0.9, 0.35, -0.2, { s: 0.7 });
      }
    });
  });
  eachWall(R, (g, map) => { for (const [a, b] of map.spans(0, 1.2, { min: 0.5 })) arcadeRun(g, a, b, 1.1, { mat: T, shape: 'round', back: 'minor_wstone', backTint: [0.7, 0.7, 0.7], pitch: 0.6 }); });

  // floor
  R.geo((g) => {
    const fx = 1.2, fr = 2.1;
    art(g, 'housefloor'); g.c(0.8);
    const c = g.vertex(fx, 0.008, R.cz, 0, 1, 0, 0.5, 0.5), P = circ(0, 0, fr, 56).slice(0, 56);
    for (const p of P) g.vertex(fx + p[0], 0.008, R.cz + p[1], 0, 1, 0, p[0] / (fr * 2) + 0.5, 0.5 - p[1] / (fr * 2));
    for (let i = 0; i < 56; i++) g.tri(c, c + 1 + ((i + 1) % 56), c + 1 + i);
    g.c(1).m('minor_inlay'); annulusY(g, fx, 0.01, R.cz, fr, fr + 0.05, 56);
    runner(g, [[fx + fr + 0.25, R.cz], [R.x1 - 1.25, R.cz]], 1.8);
    runner(g, [[fx - fr - 0.25, R.cz], [R.x0 + 5.3, R.cz]], 1.8);
  });
  floorBorder(R, 0.9, 0.18, 'minor_marbled');

  // the register of new students, and the ghosts that drift through
  lectern(R, 5.6, -1.6, -0.5, { mat: 'minor_oakd', cloth: [0.2, 0.08, 0.2] });
  {
    const st = R.state('ghosts', { on: false }), fx = fxAt(R, 5.6, 1.3, -1.6);
    const wisps = [];
    for (let i = 0; i < 6; i++) wisps.push(R.sprite('wisp', -8, 0.6, -2 + (i % 3) * 1.8, 0.45, 1.9, { color: [0.7, 0.85, 1], i: 0, a: 0.6, always: true }));
    const gl = R.light(0, 2.2, 0, { i: 10, r: 10, color: [0.6, 0.8, 1], mode: 'always', flicker: 0.1, vol: 0.6 }); gl.on = 0;
    let t0 = -1;
    R.use(5.6, 1.3, -1.6, '宣读新生名册 Read the new students\' roll', (c, s) => { st.go = true; fx.sound('page', 0.6); fx.sound('ghost', 0.6); lines(fx, s, [['一阵寒意掠过，几个珍珠白的影子穿墙而过，争论着什么。', 'A chill sweeps through as pearly shapes glide out of the wall, deep in argument.'], ['“又一批新生！希望今年分到我们这儿的多几个。”', '"Another crop of first-years! I do hope a few more come our way this time."']]); }, { id: 'roll', r: 0.6 });
    const dir = R.F.wd ? R.F.wd(1, 0) : [1, 0];
    R.update((dt, t, W) => {
      if (st.go) { st.go = false; t0 = t; }
      if (t0 < 0) return;
      const e = (t - t0) / 9;
      if (e > 1) { t0 = -1; gl.on = 0; for (const w of wisps) spriteI(W, w, 0); return; }
      gl.on = Math.sin(e * PI);
      wisps.forEach((w, i) => { const q = clamp(e * 1.3 - i * 0.06, 0, 1), d = q * 16; spriteI(W, w, Math.sin(q * PI) * 0.9); if (w.wx !== undefined) { w.o ||= [w.wx, w.wy, w.wz]; w.wx = w.o[0] + dir[0] * d; w.wz = w.o[2] + dir[1] * d; w.wy = w.o[1] + Math.sin(t * 2 + i) * 0.1; W.R?.moveSprite(w); } });
    });
  }

  for (const [i, c] of V.centres.entries()) if (i >= 1) corona(R, c[0], 3.9, c[1], { r: 0.75, n: 8, light: 18, range: 11, top: 5.15, trim: 'minor_inlay' });
  R.movable('stool', 6.6, 0, 2.6, 0);
  motes(R, cx, 2.5, 0, [10, 3, 5], { rate: 3 });
  R.node(0, -1.5);
  R.view([-4.4, 1.8, -1.4], [6, 2.0, 1.4], 70);
  R.view([5.2, 1.8, 1.8], [-8, 1.8, -0.6], 70);
  R.view([-1.0, 1.6, -1.6], [3.0, 2.2, 4.7], 70);
}

export const anteDef = pooled({
  style: (S) => { const V = anteVault(S.inner); return shell({ wall: 'minor_wstone', trim: 'minor_wtrim', floor: 'minor_wflags', ceiling: 'custom', ceilAt: V.at }); },
  look: { min: 0.8, bounce: [0.03, 0.019, 0.012], day: 0.03, base: [0.006, 0.006, 0.008], haze: 0.006, topFall: 0.6, grime: 0.45 },
  reroute: true, fixtures: false, build: antechamber,
});
