// Galleries, corridors, landings and tower chambers.
import { TAU, clamp } from '../../lib.js';
import { PI, HP, TOP, yawTo } from './space.js';
import { rug, rugIn, candles, candlesIn, standLight, glowAt, side, banner, tapestry, picture, ornament, ornaments, curtains, hearth, canHang, hangTop, litter, grime, webs, wood } from './decor.js';
import { spot, tableSet, roundSet, lounge, pair, nook, deskSet, stacks, exhibit, centre, musicSet, cluster, bedSet, infill, IN, lineWalls, accents, underWindows } from './groups.js';
import { roost, grove, lines, upperWalls, wallLounge, vignette, E, SC, inward, focus, B, BR, lattice, bench, one, heap, brazier, stove, cauldronSet, scopes, perch, wallExhibit, hangs, crossBanners, medallion, rugFill } from './common.js';
import { G, place } from './living.js';
import { both, cached } from './model.js';
import { BREWS } from './mats.js';

const STATUES = ['f_statue', 'f_statue_b', 'f_statue_c', 'f_statue_d'];

// ------------------------------------------------------------------ galleries
/** Freestanding display wall with pictures on both faces. */
function displayWall(C, x, z, yaw, o = {}) {
  const w = o.w || 3.2, F = spot(C, x, z, w, 0.5, yaw, { h: 3, gap: 1.6, ...o }); if (!F) return null;
  C.solid(F.x, F.z, w, 0.3, 3, F.yaw);
  const mat = C.pal.damask;
  C.geo(F, (g) => { g.m(mat).c(1); g.bx(-w / 2, 0.2, -0.12, w / 2, 2.9, 0.12, 'yY'); wood(g, C); g.bmm(-w / 2 - 0.06, 0, -0.2, w / 2 + 0.06, 0.25, 0.2, 0.02); g.bmm(-w / 2 - 0.08, 2.9, -0.2, w / 2 + 0.08, 3.05, 0.2, 0.02); both((s) => g.bmm(s * w / 2 - 0.06, 0.2, -0.16, s * w / 2 + 0.06, 2.9, 0.16, 0.015)); }, 250);
  for (const r of [0, PI]) { const S = F.sub(0, r ? -0.12 : 0.12, r); if (C.chance(0.5)) picture(C, S, 1.75, 1.6, 1.1, { z: 0 }); else { picture(C, S, 1.75, 0.8, 1.0, { x: -0.7, z: 0 }); picture(C, S, 1.75, 0.8, 1.0, { x: 0.7, z: 0 }); } }
  return F;
}
/** Roped-off centrepiece. */
function showpiece(C, x, z, yaw, name, o = {}) {
  const [w, h, d] = C.size(name);
  const F = spot(C, x, z, Math.max(w, 1) + 0.4, Math.max(d, 1) + 0.4, yaw, { h, gap: 1.2, ...o }); if (!F) return null;
  C.put(F, name, 0, 0, 0);
  if (o.rope !== false) for (const s of [-1, 1]) C.tryIn(F, 'f_rope', 0, s * (d / 2 + 0.8), 0, { gap: 0.1 });
  glowAt(C, F.X(1.5, 1.8), 3.0, F.Z(1.5, 1.8), [1, 0.8, 0.6], { i: 8, r: 7, pri: 2, mode: 'room', fl: 0 });
  return F;
}
const GAL = {
  sculpture: { heart: STATUES, items: STATUES, ex: ['bust', 'f_bust', 'bust', 'f_abstract'], walls: ['f_statue', 'f_statue_b', 'f_stonebench', 'f_stonebench'], airy: true, orn: ['tapestry', 'damask'] },
  paintings: { heart: ['f_borne'], items: [], ex: ['bust', 'f_amphora'], walls: ['f_ottoman', ['f_console', 'home']], orn: ['salon', 'picture', 'salon', 'picture'] },
  curiosities: { heart: ['f_armil', 'f_globe', 'f_skeleton'], items: ['f_case', 'f_case', 'f_armil', 'f_clock'], ex: ['f_abstract', 'f_orrery', 'crystal_ball', 'f_amphora'], walls: ['f_vit_curio', 'f_vit_curio', 'f_case', 'f_vit_china'], orn: ['chart', 'picture', 'stars'] },
  tapestries: { heart: ['f_borne', 'f_harp'], items: ['f_loom'], ex: ['f_amphora', 'bust'], walls: ['f_settle', 'f_coffer', ['f_console', 'home']], orn: ['tapestry', 'tapestry', 'damask', 'banner'] },
  heraldry: { heart: ['f_sarcoph', 'f_statue'], items: ['f_armour', 'f_case', 'f_statue_c', 'f_armour'], ex: ['f_bust', 'trophy'], walls: ['f_armour', 'f_weapons', 'f_armour', 'f_master'], orn: ['banner', 'arms', 'banner'] },
  antiquities: { heart: ['f_sarcoph', 'f_obelisk'], items: ['f_rune', 'f_obelisk', 'f_column', 'f_case', 'f_statue_d'], ex: ['f_amphora', 'f_amphora', 'bust', 'urn'], walls: ['f_statue_d', 'f_rune', 'f_case', 'f_pots'], orn: ['chart', 'land'] },
  naturalia: { heart: ['f_skeleton'], items: ['f_skeleton', 'f_cage', 'f_tank', 'f_case'], ex: ['f_amphora', 'skull', 'f_abstract'], walls: ['f_vit_spec', 'f_vit_spec', 'f_tank', 'f_jars'], orn: ['antlers', 'botanic', 'chart'] },
  trophies: { heart: ['f_statue_c', 'f_borne'], items: ['f_case'], ex: ['trophy', 'trophy_silver', 'trophy'], walls: ['f_vit_trophy', 'f_vit_trophy', 'f_vit_trophy', 'f_brooms'], orn: ['banner', 'arms'] },
};
export function gallery(C) {
  const A = GAL[C.arch] || GAL.sculpture, arch = C.arch, F = inward(C);
  const narrow = C.D < 7;
  // runner or medallion
  if (narrow || C.chance(0.6)) rugIn(C, F, 0, 0, clamp(C.D * 0.3, 1.4, 2.6), C.L * 0.75);
  else medallion(C, C.cx, C.cz, clamp(C.D * 0.25, 1.5, 3.5));

  const heart = C.pick(A.heart);
  let H = null;
  if (!narrow) {
    const p = F.p(0, F.hl * 0.35);
    H = heart === 'f_borne' ? centre(C, p[0], p[1], heart, { rug: false, gap: 1.2 }) : showpiece(C, p[0], p[1], F.yaw + PI + (C.size(heart)[2] > 2 && C.chance(0.5) ? HP : 0), heart, { score: SC.mid(C) });
    focus(C, H, 1.5); if (H) C.viewDir = F.yaw + PI + C.jit(0.4);
  } else { const S = C.wprop(C.pick(STATUES), { far: E(C), front: 1 }); focus(C, S, 1.6); }

  // rhythmic wall arrangement
  const rhythm = (list, pitch) => {
    let k = 0;
    for (const W of C.walls) {
      const n = Math.floor(W.len / pitch);
      for (let i = 0; i < n; i++) {
        if (!C.rich(1500)) return;
        const u = (i - (n - 1) / 2) * pitch, e = list[k++ % list.length];
        if (e === 'ex' || e === 'ex!') { const pl = C.plan.plinth, S = C.wallAt(W, u, 0.8, 0.8, { h: 1.9, front: 0.6, off: 0.2 }); if (S) exhibit(C, S.X(0, 0.6), S.Z(0, 0.6), S.yaw, { force: true, plinth: pl, set: A.ex, what: C.nBreak < 1 && C.chance(0.3) ? 'vase!' : undefined }); continue; }
        const [w, h, d] = C.size(e), S = C.wallAt(W, u, w, d, { h, front: 0.7, off: 0.12 });
        if (S) C.put(S, e, 0, d / 2 + 0.12, 0);
      }
    }
  };
  const seat = C.pick(['f_ottoman', 'f_bench', 'f_stonebench']);
  if (arch === 'paintings' || arch === 'tapestries') {
    if (arch === 'paintings') { for (let i = 0; i < 3; i++) ornament(C, 'picture', { w: 2.2, h: 1.5, y0: 1.3 }); ornaments(C, A.orn, C.n(12, 4, 12), { pad: 0.3 }); }
    else { for (let i = 0; i < C.n(20, 3, 8); i++) ornament(C, i % 3 === 2 ? 'damask' : 'tapestry', { w: C.range(2.4, 3.6), h: 2.8, y0: 1.0 }); crossBanners(C, F, C.n(50, 2, 4), banner); }
    lineWalls(C, [seat, ...A.walls], C.n(30, 2, 6), { pad: 0.8 });
    if (!narrow && arch === 'paintings') lattice(C, F, 5, 5.5, (x, z, y) => displayWall(C, x, z, y, { max: 1, anywhere: false }), { rot: C.chance(0.5) ? HP : 0, max: C.n(70, 1, 3), shuffle: true });
    if (!narrow) infill(C, [B(one, { n: 'f_ottoman', pad: 1 }), (C, x, z, y) => exhibit(C, x, z, y, { set: A.ex, gap: 1.2 }), ...(arch === 'tapestries' ? [G.harp, B(one, { n: 'f_loom', pad: 0.8 }), B(one, { n: ['f_case', 'f_statue_c', 'f_master'], pad: 0.8, rug: false }), (C, x, z, y) => heap(C, x, z, y, { ...IN, names: ['f_mannequin', 'f_rolls', 'f_mannequin'], size: 2.2, k: 2, h: 1.7 })] : [G.easels, B(one, { n: STATUES, pad: 0.6 })])], { max: C.n(30, 2, 6), minR: 1.9 });
  } else {
    const solidW = A.walls.filter((w) => typeof w === 'string');
    if (C.chance(0.7)) rhythm(arch === 'trophies' || arch === 'curiosities' || arch === 'naturalia' ? [solidW[0], solidW[0], 'ex', solidW[1] || solidW[0]] : [solidW[0], 'ex', seat, 'ex', solidW[1]], arch === 'heraldry' ? 2.2 : A.airy ? 3.4 : 2.8);
    lineWalls(C, A.walls, A.airy ? C.n(40, 2, 6) : C.n(20, 3, 12), { pad: A.airy ? 1.0 : 0.4 });
    if (!narrow) {
      const item = (x, z, y, i) => {
        if (A.items.length && (i % 3 !== 2)) { const n = C.pick(A.items); if (n === 'f_armour') { const S = spot(C, x, z, 1.8, 1.2, y, { max: 0.8, anywhere: false, gap: 1.0, h: 2 }); if (S) { C.put(S, n, -0.5, 0, 0); C.put(S, n, 0.5, 0, 0, { t: C.cb }); } return S; } return one(C, x, z, y, { n, max: 0.8, anywhere: false, gap: A.airy ? 1.8 : 1.1 }); }
        return exhibit(C, x, z, y, { set: A.ex, gap: A.airy ? 1.5 : 1.0, max: 0.8 });
      };
      const mode = C.r.int(0, 2);
      if (mode === 0) lattice(C, F, A.airy ? 4.2 : 3.3, A.airy ? 4.2 : 3.4, (x, z, y, i, j) => item(x, z, y + (i % 2 ? HP : -HP), i + j), { max: A.airy ? C.n(30, 2, 7) : C.n(18, 3, 10), mx: 1.8, mz: 1.5, plus: 1 });
      else if (mode === 1) { const c = H || F; const n = A.airy ? 6 : 8, r = clamp(C.D * 0.32, 3.2, 5); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.5; item(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, a, i); } }
      else for (const s of [-1, 1]) for (let z = -F.hl + 2.5; z < F.hl - 2; z += A.airy ? 4 : 2.9) { const p = F.p(s * Math.max(2.2, F.hw * 0.45), z); item(p[0], p[1], F.yaw - s * HP, Math.round(z)); }
      infill(C, [(C, x, z, y) => (A.items.length ? one(C, x, z, y, { ...IN, n: A.items, gap: A.airy ? 1.8 : 1.1 }) : null), (C, x, z, y) => exhibit(C, x, z, y, { set: A.ex, gap: A.airy ? 1.5 : 1.1 }), B(one, { n: seat, pad: 0.8 })], { max: A.airy ? C.n(60, 1, 3) : C.n(40, 2, 5), minR: A.airy ? 2.6 : 2.0 });
    }
    if (arch === 'heraldry' || arch === 'trophies') crossBanners(C, F, C.n(45, 2, 5), banner);
    ornaments(C, A.orn, C.n(16, 3, 12));
    upperWalls(C, arch === 'heraldry' ? 'shields' : arch === 'trophies' ? 'pennants' : C.pick(['rail', 'pictures', 'none']));
  }
  for (let i = 0; i < 2; i++) wallExhibit(C, { set: A.ex, what: i === 0 && !C.nBreak ? 'vase!' : undefined });
  accents(C, ['f_topiary', 'f_palm'], C.n(70, 1, 3), { wallP: 1 });
  if (C.chance(0.4)) curtains(C, { max: 4 });
  const p = C.any(0.5, 0.5, 0, { h: 1.8, gap: 0.8 }); if (p) standLight(C, p[0], p[1], { kind: 'f_torchere', pri: 1 });
}

// ------------------------------------------------------------------ corridors
const CORR = {
  heraldic: { floor: ['f_bench', 'f_coffer', 'f_settle', 'ex'], orn: ['banner', 'banner', 'arms', 'tapestry'], cross: true, runner: 0.7 },
  statuary: { floor: ['ex', 'ex', 'f_statue_d', 'f_stonebench', 'f_statue'], orn: ['tapestry', 'picture', 'niche'], runner: 0.5, cross: true },
  scholarly: { floor: [['f_books_l', 'study'], 'f_books_n', ['f_console', 'study'], 'f_bench_s', 'f_clock'], orn: ['chart', 'notices', 'picture', 'land', 'salon'], runner: 0.8 },
  service: { floor: ['f_barrel', 'f_crate', 'f_sacks', 'f_coffer', 'f_bench_s', 'f_pots', 'f_trunk'], orn: ['pegs', 'shelf', 'notices', 'niche'], runner: 0 },
  austere: { floor: ['f_stonebench', 'ex', 'urn', 'f_stonebench', 'f_coffer', 'f_statue_d'], orn: ['banner', 'niche', 'tapestry', 'arms'], runner: 0.5, cross: true, sparse: 1.15 },
  martial: { floor: ['f_armour', 'f_weapons', 'f_coffer', 'f_armour'], orn: ['arms', 'banner', 'arms', 'niche'], cross: true, runner: 0.5 },
  verdant: { floor: ['f_fern', 'f_topiary', 'f_planter', 'f_bench', 'f_palm'], orn: ['ivy', 'botanic', 'tapestry'], runner: 0.4 },
};
/** Shallow arched niche with a votive candle or a small bust. */
function niche(C, o) {
  const w = 1.0, y0 = 1.15, h = 1.5;
  if (C.h < 3.6 || (C.ceil.rise && C.ceil.ys < y0 + h && C.ceil.type === 'barrel')) return null;
  const F = C.wall(w + 0.3, 0.1, { flat: true, y0: y0 - 0.3, h: y0 + h + 0.1, near: o.near, max: o.max, pad: o.pad ?? 0.6, tries: 5, check: (G) => { const p = G.p(0, 0.4); return (!C.obs.length || C.obsD(...p) > 0.6) && C.occD(...p) > 0.6; } });
  if (!F) return null;
  const votive = C.chance(0.6);
  C.geo(F, (g) => g.in(0, y0, 0, 0, () => g.stamp(cached('niche', (m) => {
    const r = 0.36, sp = 0.95, arc = (rr, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * PI; return [Math.cos(a) * rr, sp + Math.sin(a) * rr]; });
    m.m('filler_stone').c(0.22); m.fill([[-r, 0], [r, 0], ...arc(r)], 0.012);
    m.c(0.75);
    for (const s of [-1, 1]) { m.bx(s * r - (s < 0 ? 0.12 : 0), 0, 0, s * r + (s > 0 ? 0.12 : 0), sp, 0.16, 'yz'); m.bx(s * (r + 0.06) - 0.09, sp - 0.06, 0, s * (r + 0.06) + 0.09, sp + 0.02, 0.19, 'z'); }
    const A = arc(r), B = arc(r + 0.12);
    for (let i = 0; i < 8; i++) {
      m.face([A[i][0], A[i][1], 0.16], [B[i][0], B[i][1], 0.16], [B[i + 1][0], B[i + 1][1], 0.16], [A[i + 1][0], A[i + 1][1], 0.16], [0, 0, 1]);
      const a = ((i + 0.5) / 8) * PI, nx = Math.cos(a), ny = Math.sin(a);
      m.face([B[i][0], B[i][1], 0], [B[i + 1][0], B[i + 1][1], 0], [B[i + 1][0], B[i + 1][1], 0.16], [B[i][0], B[i][1], 0.16], [nx, ny, 0]);
      m.face([A[i][0], A[i][1], 0], [A[i + 1][0], A[i + 1][1], 0], [A[i + 1][0], A[i + 1][1], 0.16], [A[i][0], A[i][1], 0.16], [-nx, -ny, 0]);
    }
    m.bx(-0.54, -0.1, 0, 0.54, 0, 0.3, 'z'); m.bx(-0.4, -0.2, 0, 0.4, -0.1, 0.18, 'Yz'); m.bx(-0.22, -0.3, 0, 0.22, -0.2, 0.1, 'Yz');
    m.bx(-0.07, sp + r - 0.02, 0.1, 0.07, sp + r + 0.16, 0.2, 'z');
  }))), 160);
  if (votive) { candlesIn(C, F, 0, y0, 0.16, { kind: 'three', light: false }); if (!C.dry) C.R.glow(F.X(0, 0.03), y0 + 0.6, F.Z(0, 0.03), 0.55, [F.s, 0, F.c], [1, 0.6, 0.3], 0.25); }
  else C.on(F, C.pick(['f_bust', 'f_amphora', 'vase']), 0, y0, 0.17, 0, { s: 0.75 });
  return F;
}

export function corridor(C) {
  const A = CORR[C.arch] || CORR.austere;
  const F = C.axis(C.w >= C.dp ? HP : 0), L = F.hl * 2, D = F.hw * 2;
  const hasSlots = C.slots.length > 0;
  const wo = { front: 0, clear: 0.8, pad: 1.1, tries: 8 };
  if (C.chance(A.runner) && L > 8 && D > 3.4 && C.rect) {
    const n = Math.max(1, Math.round(L / 14));
    for (let i = 0; i < n; i++) rugIn(C, F, 0, -F.hl + ((i + 0.5) * L) / n, 1.5, (L / n) * 0.8, { style: C.pal.red ? 'persian' : 'carpet' });
  }
  if (D >= 3.5) {
    const n = clamp(Math.round((L / 7) * C.dens / (A.sparse || 1)), 1, 10);
    for (let i = 0; i < n; i++) {
      const near = F.p((i % 2 ? 1 : -1) * F.hw, -F.hl + ((i + 0.5 + C.jit(0.3)) / n) * L), e = C.pick(A.floor), o = { ...wo, near, max: 7 };
      if (e === 'ex') wallExhibit(C, { ...o, set: ['bust', 'f_bust', 'f_amphora'] });
      else if (e === 'urn') { const S = C.wall(0.6, 0.6, { ...o, h: 1 }); if (S) { C.R.breakable('urn', S.X(0, 0.4), 0, S.Z(0, 0.4), 0, { s: 1.3 }); C.occupy(S.X(0, 0.4), S.Z(0, 0.4), 0.6, 0.6); C.nBreak++; } }
      else if (Array.isArray(e)) side(C, e[0], e[1], o);
      else {
        if (C.size(e)[2] > (D < 4.2 ? 0.7 : 1.05)) continue;
        const S = C.wprop(e, o); if (!S) continue;
        if (TOP.get(e) && TOP.get(e) < 1.5) C.top(S.x, TOP.get(e), S.z);
        // a little company for benches and chests
        if (/bench|coffer|settle/.test(e) && C.chance(0.6)) {
          const s = C.r.sign() * (S.w / 2 + 0.5), p = S.p(s, 0);
          if (C.arch === 'service') C.try('f_barrel', p[0], p[1], 0, { max: 0.2, gap: 0.05, clear: 0.8 });
          else if (C.chance(0.5)) C.try(C.R.under ? 'f_trunk' : 'f_topiary', p[0], p[1], S.yaw, { max: 0.2, gap: 0.05, clear: 0.8 });
          else if (C.fits(p[0], p[1], 0.45, 0.45, 0, { h: 1.7, gap: 0.05, clear: 0.8 })) standLight(C, p[0], p[1], { kind: 'f_torchere', force: true, pri: 1 });
        }
        if (/bench/.test(e) && C.chance(0.35)) C.on(S, C.pick(['f_c_books', 'f_c_scrolls']), C.jit(0.4), S.h, 0);
      }
    }
    if (D > 7) infill(C, [(C, x, z, y) => one(C, x, z, y, { ...IN, gap: 1.5, n: ['f_statue_d', 'f_borne', 'f_topiary'] })], { max: 2, minR: 3 });
  }
  const no = clamp(Math.round((L / (hasSlots ? 11 : 6.5)) / (A.sparse || 1)), 2, 11);
  for (let i = 0; i < no && C.rich(); i++) {
    const near = F.p((i % 2 ? -1 : 1) * F.hw, -F.hl + ((i + 0.3 + C.r() * 0.4) / no) * L), k = C.pick(A.orn), o = { near, max: 8, pad: 0.6 };
    if (k === 'niche') { if (!niche(C, o)) ornament(C, 'banner', o); } else ornament(C, k, o);
  }
  if (A.cross && !C.R.under && C.chance(0.75) && D < 7 && L > 12) {
    const y = Math.min(C.ceilAt(C.cx, C.cz), C.h) - 0.5;
    if (y > 4.3) for (let z = -F.hl + 6; z < F.hl - 4; z += C.range(9, 14)) {
      const S = F.sub(0, z, 0); if (!canHang(C, S.x, S.z, 0.8)) continue;
      C.hangs.push([S.x, S.z, 0.8]);
      const top = hangTop(C, S.x, S.z), h = Math.min(1.5, y - 2.9);
      banner(C, S, y - h, 1.1, h, { two: true, z: 0 });
      C.geo(S, (g) => { g.m('filler_iron').c(1); both((s) => g.rod([s * 0.45, y, 0], [s * 0.45, top, 0], 0.01, 0.01, 3, false)); }, 12);
    }
  }
  if (C.arch === 'service' || C.R.under) { grime(C, 4, 0.35); webs(C, 2, 1); }
  // keep the default end-on corridor view, nudged clear of furniture
  for (const s of [1, -1]) { const a = F.p(0.4 * s, -s * (F.hl - 1.5)), b = F.p(0, s * F.hl); if (C.inside(a[0], a[1]) > 0.3) C.R.view([a[0], 1.75, a[1]], [b[0], 1.6, b[1]], 72); }
}

// ------------------------------------------------------------------ landings
/** Shrine: statue or altar with candles. */
function shrine(C, o = {}) {
  const F = C.wgroup(2.6, 1.3, { h: 3, front: 1.2, far: o.far, weight: 1.5 }); if (!F) return null;
  C.put(F, C.pick(['f_statue', 'f_statue_d', 'f_statue_b']), 0, 0.6, 0);
  for (const s of [-1, 1]) candlesIn(C, F, s * 0.95, 0, 0.8, { kind: 'stubs', pri: s > 0 ? 2.5 : 0.5, i: 8, r: 7, light: s > 0 });
  return F;
}
const openSpot = (C, r = 1.6) => C.open(r);

export function landing(C) {
  const arch = C.arch, big = C.area > 120, k = C.n(50, 2, 6);
  const wo = { front: 1.0, pad: 0.8 };
  const W = (list, n = k) => lineWalls(C, list, n, wo);
  const mid = (fn, r = 2.2) => { const p = openSpot(C, r); return p ? focus(C, fn(p[0], p[1], C.faceSnap(p[0], p[1]))) : null; };
  if (C.area < 40) { W(['f_bench_s', 'f_barrel'], 1); return; }
  switch (arch) {
    case 'rest':
      if (C.chance(0.5)) focus(C, wallLounge(C, { sofa: C.pick(['f_sofa', 'f_settle']) })?.sub(0, 1)); else focus(C, vignette(C)?.sub(0, 1));
      W(['f_bench', 'f_settle', ['f_console', 'home'], 'f_stonebench']);
      if (big) mid((x, z, y) => (C.chance(0.5) ? pair(C, x, z, y, { ...IN, gap: 1.2 }) : centre(C, x, z, 'f_borne', { ...IN, gap: 1.2 })));
      accents(C, ['f_fern', 'f_topiary'], 2, { wallP: 1 }); ornaments(C, ['tapestry', 'picture', 'banner'], k); break;
    case 'watch':
      W(['f_weapons', 'f_armour', 'f_bench', 'f_coffer']);
      mid((x, z) => brazier(C, x, z, { i: 16 }), 1.8);
      if (big) mid((x, z, y) => tableSet(C, x, z, y, { ...IN, table: 'f_table_sq', set: 'meal', chair: 'f_stool', gap: 1.2 }));
      ornaments(C, ['arms', 'banner'], k + 1); break;
    case 'shrine':
      focus(C, shrine(C), 1.6);
      W(['f_stonebench', 'f_pew'], Math.max(1, k - 1));
      if (big) mid((x, z) => centre(C, x, z, C.pick(['f_fountain', 'f_obelisk', 'f_rune']), { ...IN, rug: false, gap: 1.4 }));
      medallion(C, C.cx, C.cz, 2.5); ornaments(C, ['tapestry', 'banner'], k); break;
    case 'stores':
      W(['f_crates', 'f_barrels', 'f_sacks', 'f_rk_boxes', 'f_trunks', 'f_woodpile'], k + 1);
      if (big) mid((x, z, y) => heap(C, x, z, y, { ...IN, gap: 1.4, names: ['f_crate', 'f_barrel', 'f_sacks'], main: 'f_crates', size: 2.4 }));
      grime(C, 4); webs(C, 2); break;
    case 'reading':
      W(['f_books', 'f_books_n', ['f_books_l', 'study'], 'f_scrolls'], k + 1);
      mid((x, z, y) => (big ? pair(C, x, z, y, { ...IN, gap: 1.2 }) : nook(C, x, z, y, IN)));
      if (big) mid((x, z, y) => one(C, x, z, y, { ...IN, n: ['f_lectern', 'f_globe'], pad: 1, rug: true }));
      ornaments(C, ['chart', 'picture'], 2); break;
    case 'garden':
      W(['f_planter', 'f_stonebench', 'f_tier', 'f_tree'], k + 1);
      if (big) mid((x, z) => centre(C, x, z, C.pick(['f_fountain', 'f_tree']), { ...IN, rug: false, gap: 1.4 }));
      underWindows(C, 'plants', 0.8); accents(C, ['f_fern', 'f_palm', 'f_topiary'], k + 1, { wallP: 1 }); ornaments(C, 'ivy', 2); break;
    case 'lookout':
      scopes(C, 2); W([['f_table_s', 'map'], 'f_bench', ['f_planchest', 'map'], 'f_coffer']);
      if (big) mid((x, z) => centre(C, x, z, C.pick(['f_globe', 'f_armil']), { ...IN, gap: 1.4 }));
      ornaments(C, ['land', 'stars', 'chart'], k + 1); break;
    default:
      W(['f_stonebench', 'f_coffer', 'f_barrel'], 1 + (big ? 1 : 0));
      if (C.chance(0.6)) wallExhibit(C, {});
      ornaments(C, ['banner', 'arms'], big ? 2 : 1);
      if (big && C.chance(0.5)) medallion(C, C.cx, C.cz, 2.2);
  }
  if (C.area > 220 && arch !== 'bare') { const p = openSpot(C, 2.6); if (p) { if (arch === 'stores') heap(C, p[0], p[1], 0, { ...IN, gap: 1.3, names: ['f_crate', 'f_barrel'], main: 'f_kegs' }); else if (arch === 'garden') grove(C, p[0], p[1], 0); else if (arch === 'watch' || arch === 'lookout') one(C, p[0], p[1], C.r() * 3, { ...IN, gap: 1.3, n: ['f_dummy', 'f_mapstand'], pad: 1 }); else if (!exhibit(C, p[0], p[1], 0, { gap: 1.3 }) || C.chance(0.5)) nook(C, p[0] + 2, p[1], C.faceSnap(p[0] + 2, p[1]), IN); } }
  if (big && arch !== 'bare' && arch !== 'stores') { const p = openSpot(C, 2.2); if (p && C.chance(0.7)) standLight(C, p[0], p[1], { kind: 'f_torchere', pri: 1.5 }); }
  C.inter = { moves: 1, breaks: 1 };
}

// ------------------------------------------------------------------ tower chambers
/** Slowly turning orrery. */
function greatOrrery(C, x, z) {
  const F = spot(C, x, z, 3.4, 3.4, 0, { h: 3, gap: 0.6, max: 4 }); if (!F) return null;
  medallion(C, F.x, F.z, 3, { m2: 'filler_navy', n: 16 });
  C.post(F.x, F.z, 1.0, 1.0);
  C.raw((g) => { g.m('filler_stone').c(1); g.lathe([[1.1, 0], [1.1, 0.15], [0.9, 0.2], [0.8, 0.7], [0.95, 0.8], [0.95, 0.9], [0, 0.9]], { x: F.x, z: F.z, seg: 16 }); g.m('filler_brass').c(0.9); g.cyl(F.x, 0.9, F.z, 0.06, 0.04, 1.3, 8); g.torus(F.x, 0.92, F.z, 0.9, 0.03, 24, 4); g.m('filler_sigil').c(1, 0.6, 0.25); g.ball(F.x, 2.3, F.z, 0.26, 14); }, 800);
  C.R.mover(F.x, 0, F.z, 0, (g) => {
    const cols = [[0.5, 0.3, 0.2], [0.25, 0.35, 0.5], [0.6, 0.5, 0.35], [0.4, 0.42, 0.4], [0.55, 0.25, 0.15]];
    for (let i = 0; i < 5; i++) { const r = 0.6 + i * 0.32, a = i * 2.3, y = 1.3 + i * 0.12, px = Math.cos(a) * r, pz = Math.sin(a) * r; g.m('filler_brass').c(0.9); g.rod([0, y, 0], [px, y, pz], 0.015, 0.015, 4, false); g.rod([px, y, pz], [px, 2.2, pz], 0.012, 0.012, 4, false); g.torus(0, y, 0, r, 0.008, 32, 3); g.m('filler_matte').c(cols[i]); g.ball(px, 2.25, pz, 0.08 + (i % 3) * 0.05, 10); }
  }, (t) => ({ ry: t * 0.08 }), { key: 'f_orrery_big' });
  C.tris += 1500;
  glowAt(C, F.x, 3.3, F.z, [1, 0.75, 0.45], { i: 12, r: 10, pri: 3, fl: 0.02 });
  return F;
}
/** Curved run of shelving following a round wall. */
function ringShelves(C, names, n) {
  let last;
  for (let i = 0; i < n && C.rich(1500); i++) { const S = C.wprop(names[i % names.length], { near: last, front: 0.8, pad: 0.05, jit: 0.1 }); if (!S) break; last = [S.x, S.z]; }
}

export function towerRoom(C) {
  const arch = C.arch, far = E(C);
  C.brew = C.pick(BREWS);
  const heart = C.open(1.5) || [C.cx, C.cz, 2];
  const [hx, hz] = heart;
  const yaw = yawTo(hx, hz, C.entry.x, C.entry.z);
  let wl = ['f_books', 'f_books_n', ['f_books_l', 'study']], orn = ['tapestry', 'chart', 'picture'], extra = [G.pair, G.nook, G.globe], acc = ['f_fern', 'f_globe'];
  const O = { max: 3, gap: 0.6, weight: 2 };

  switch (arch) {
    case 'observatory': {
      scopes(C, 4);
      const S = spot(C, hx, hz, 3, 3, yaw, { ...O, h: 2.6 });
      if (S) { medallion(C, S.x, S.z, 2.6, { m2: 'filler_navy', n: 12 }); C.put(S, 'f_scope', 0, 0, 0.6, { s: 1.7 }); C.occupy(S.x, S.z, 1.5, 1.5, 0, 2.5); focus(C, S, 1.8); glowAt(C, S.x, 3, S.z, [0.55, 0.65, 1], { i: 8, r: 9, pri: 1.5 }); }
      place(C, B(tableSet, { set: 'astro', light: 'candelabra', pri: 2.5, rug: true }), SC.apart(C));
      ringShelves(C, ['f_books', 'f_scrolls', 'f_books_n'], 6);
      wl = [['f_planchest', 'astro'], 'f_scrolls', 'f_books']; orn = ['stars', 'stars', 'chart']; extra = [G.armil, G.globe, G.chaise, B(one, { n: 'f_scope', pad: 0.8, jit: 3 })]; acc = ['f_scope', 'f_armil'];
      break;
    }
    case 'orrery':
      focus(C, greatOrrery(C, hx, hz) || centre(C, hx, hz, 'f_armil', O), 1.8);
      scopes(C, 2); ringShelves(C, ['f_books_b', 'f_books'], 4);
      wl = ['f_vit_curio', ['f_planchest', 'astro'], 'f_clock', 'f_scrolls', 'f_books']; orn = ['stars', 'chart']; extra = [G.armil, G.lectern, BR(roundSet, { table: 'f_clothed', set: 'astro' }), G.cases]; acc = ['f_armil', 'f_globe'];
      break;
    case 'retreat': {
      const H = hearth(C, { far, seats: C.pick(['pair', 'sofa', 'trio']) });
      focus(C, deskSet(C, hx, hz, yaw, { ...O, set: 'scholar' }));
      ringShelves(C, ['f_books', 'f_books_b', 'f_books'], C.n(30, 3, 7));
      if (!H) place(C, G.lounge, SC.apart(C));
      wl = ['f_books', 'f_vit_curio', 'f_bureau', ['f_sideboard', 'tea']]; extra = [G.lounge, G.chess, G.armil, G.lectern, G.stackL, G.harp];
      break;
    }
    case 'aviary': {
      const S = centre(C, hx, hz, C.chance(0.5) ? 'f_fountain' : 'f_tree', { ...O, rug: false }); focus(C, S, 1.4);
      for (let i = 0; i < C.n(25, 4, 10); i++) { const a = i * 2.4, r = 2.6 + (i % 3) * 1.1; perch(C, hx + Math.cos(a) * r, hz + Math.sin(a) * r, { owl: C.chance(0.8) }); }
      litter(C, 'f_straw', 8, { r: 0.3 });
      hangs(C, 'cage', C.n(50, 2, 5), 2.6, 0.65, { s: 1.4 });
      litter(C, 'feather', 20, { r: 0.2 });
      wl = ['f_cage', 'f_bale', ['f_table', ['f_c_scrolls', 'cage', 'f_c_study3']], 'f_sacks', 'f_planter']; orn = ['ivy', 'notices']; extra = [(C, x, z, y) => grove(C, x, z, y), (C, x, z, y) => roost(C, x, z, y), (C, x, z, y) => heap(C, x, z, y, { ...IN, main: 'f_cage', names: ['f_bale', 'f_cage', 'f_sacks'], size: 2.6, h: 2 })]; acc = ['f_cage', 'f_fern', 'f_bale'];
      break;
    }
    case 'guardroom':
      focus(C, brazier(C, hx, hz, { max: 3 }));
      tableSet(C, hx + 3, hz, yaw, { table: 'f_trestle', bench: true, ends: false, set: 'meal', gap: 1 }) || roundSet(C, hx, hz, { set: 'map' });
      for (let i = 0; i < C.n(60, 1, 4); i++) bedSet(C, 'f_cot', { far, stands: 1 });
      scopes(C, 1);
      wl = ['f_weapons', 'f_armour', 'f_rk_arms', 'f_coffer', 'f_barrels', 'f_target']; orn = ['arms', 'banner', 'banner']; extra = [G.dummies, G.map, G.chess]; acc = ['f_dummy', 'f_armour', 'f_barrel'];
      break;
    case 'loft':
      focus(C, cauldronSet(C, hx, hz, { ...O, light: 12, pri: 3 }));
      place(C, G.lab, SC.apart(C));
      ringShelves(C, ['f_jars', 'f_apoth', 'f_jars'], 4);
      lines(C, 'herbs', 2, { F: Object.assign(C.axis(yaw), { hw: 4.5, hl: 4.5 }) });
      wl = ['f_jars', 'f_rk_potion', ['f_workbench', 'potion'], 'f_books']; orn = ['chart', 'stars']; extra = [G.lab, G.pot, B(stacks, { name: 'f_jars', double: true }), G.seance]; acc = ['f_cauldrons', 'f_pots', 'f_barrel'];
      break;
    case 'solar':
      hearth(C, { far, seats: 'sofa' });
      focus(C, (C.chance(0.5) ? musicSet(C, hx, hz, yaw, O) : lounge(C, hx, hz, yaw, O)));
      wl = [['f_sideboard', 'home'], 'f_instr', 'f_vit_china', 'f_daybed', ['f_console', 'home']]; orn = ['tapestry', 'damask', 'salon']; extra = [G.tea, G.harp, G.chaise, G.chess, G.lounge, G.wheel]; acc = ['f_palm', 'f_topiary', 'f_harp'];
      underWindows(C, 'seat', 0.8);
      break;
    case 'hermitage': {
      focus(C, bedSet(C, C.pick(['f_cot', 'f_bed', 'f_pallet']), { far, stands: 1 })?.sub(0, 1));
      const p = C.find(hx, hz, 1, 1, 0, { h: 2.6, max: 3 }); if (p) stove(C, p[0], p[1]);
      roundSet(C, hx + 2, hz + 1, { set: 'study', seats: 2, chair: 'f_chair_b', max: 4 });
      shrine(C);
      wl = ['f_books_n', 'f_brokencase', 'f_wash', 'f_trunk', 'f_scrolls', 'f_press']; orn = ['chart', 'pegs', 'shelf']; extra = [G.nook, G.pile, G.lectern, G.wheel]; acc = ['f_booktower', 'f_pots', 'f_bookpile'];
      break;
    }
    case 'conservatory': {
      const S = centre(C, hx, hz, 'f_fountain', { ...O, rug: false, pad: 0.2 }) || centre(C, hx, hz, 'f_parterre', { ...O, rug: false, pad: 0.2 }) || centre(C, hx, hz, 'f_tree', { ...O, rug: false });
      focus(C, S, 1.3);
      if (S) { const r = C.size('f_fountain')[0] / 2 + 1.3, a0 = C.r() * TAU; for (let i = 0; i < 6; i++) { const a = a0 + (i / 6) * TAU, x = S.x + Math.sin(a) * r, z = S.z + Math.cos(a) * r; C.try(i % 3 ? C.pick(['f_shrub', 'f_topiary', 'f_palm', 'f_fern']) : 'f_stonebench', x, z, a, { gap: 0.15, max: 0.5 }); } }
      place(C, G.tea, SC.apart(C));
      const bed = (C, x, z) => centre(C, x, z, 'f_parterre', { ...IN, rug: false, pad: 0.2, gap: 0.9 });
      const bedL = (C, x, z, y) => stacks(C, x, z, y, { ...IN, name: 'f_planter', n: 2, aisle: 0.1, gap: 0.9 });
      const gr = (C, x, z, y) => grove(C, x, z, y, { size: 3 });
      infill(C, [bed, gr, bedL, gr, G.herb], { max: C.n(20, 4, 12), minR: 1.3, ordered: C.chance(0.6), small: (C, x, z, y) => one(C, x, z, y, { ...IN, gap: 0.6, n: ['f_tree', 'f_shrub', 'f_palm', 'f_planter'], pad: 0 }) });
      hangs(C, 'f_hangpot', C.n(30, 3, 9), 3.1, 1);
      underWindows(C, 'plants', 1);
      wl = ['f_tier', 'f_planter', 'f_planter', 'f_stonebench', 'f_tier']; orn = ['ivy', 'botanic', 'ivy']; extra = [gr, B(one, { n: 'f_stonebench', pad: 0.4 })]; acc = ['f_fern', 'f_shrub', 'f_palm', 'f_topiary', 'f_shrub'];
      C.smallFill = (C, x, z, y) => one(C, x, z, y, { ...IN, gap: 0.5, n: ['f_shrub', 'f_fern', 'f_topiary'], pad: 0 });
      break;
    }
  }
  if ((arch === 'retreat' || arch === 'solar') && C.area > 150) { wallLounge(C); vignette(C); }
  infill(C, extra, { max: C.n(32, 2, 8), minR: 1.6, small: C.smallFill || G.small });
  lineWalls(C, wl, C.n(arch === 'conservatory' ? 14 : 20, 4, 16));
  accents(C, acc, C.n(arch === 'conservatory' ? 22 : 40, 2, arch === 'conservatory' ? 12 : 7));
  ornaments(C, C.shuffle(orn), C.n(30, 3, 9));
  if (!/aviary|loft|conservatory|guardroom/.test(arch)) rugFill(C, C.area > 200 ? 3 : 1);
}
