// Slytherin dormitory beneath the lake.
import { PROF, TURN, v3, lerp, clamp, saturate, smoothstep, PI, TAU, noise2, bez, qbez, spline, arc2, circle2, opening, archHead, offset2, foil, wallM, outlineTop } from '../kit.js';
import { corbel, layoutRect, wallPt, wallYaw, freeSpans, buildReveal, windowGeom, doorOutline, shiftP, circleCW, cusps } from '../arch.js';
import * as P from '../props.js';
import { iBook, iGoblet, iJug, tplVase, iChair } from '../common.js';
import { prepareLake, addLakeWindow, sunBlock } from './dorm_lake.js';
import * as K from './dorm_kit.js';
import { T, mul, tpl, dtpl, Frame, D2R } from './dorm_kit.js';
import { BED, slyFrame, slyHang, slyBedding } from './dorm_beds.js';

const B = BED.slytherin;
const WOOD = 'dorm_s_wood', SILVER = 'dorm_silver';
const LAKE = [0.3, 0.85, 0.62], LAMP = [0.22, 0.5, 0.27], LAMP_L = [0.8, 0.92, 0.74], WARM = [1, 0.6, 0.3];

export const look = {
  top: [0.011, 0.014, 0.013], bot: [0.007, 0.008, 0.007], glow: [0.7, 0.85, 0.7], glowK: 0.6, density: 0.3,
  day: 0, winCol: [0.012, 0.04, 0.03], fill: 0.4, ceil: 0.6, env: 1.0,
  caustic: 0.6, cdepth: 6, win: [0, 1], cper: 6.5, cphase: 0,
};
export const prepare = (W) => prepareLake(W, windowGeom({ shape: 'round', width: 2.2, height: 2.4 }, REVEAL));

// ------------------------------------------------------------------ fabric
const SPRING = 3.1;
function vaultY(room, x) { const t = clamp(x / room.hx, -1, 1); return SPRING + (room.h - SPRING) * Math.sqrt(Math.max(0, 1 - t * t)) ** 0.85; }

function shell(k, room, walls) {
  const { hx, hz, h } = room;
  // side walls and end walls up to the vault
  for (const w of walls) k.tm(w.M, () => {
    const end = Math.abs(w.n[1]) > 0.5;
    k.m('dorm_s_wall');
    const pen = (x, y) => { const e = Math.min(w.len / 2 - Math.abs(x), y); k.occ(lerp(0.55, 1, smoothstep(0, 1.2, e))); k.dirt((1 - smoothstep(0, 1.0, y)) * 0.5); };
    if (end) {
      // wall under the vault curve: fill to full height; the vault hides the excess
      k.wall(-w.len / 2, 0, w.len / 2, h + 0.05, w.holes, { step: 1.0, vstep: 1.2, pen });
    } else k.wall(-w.len / 2, 0, w.len / 2, SPRING + 0.05, w.holes, { step: 1.2, vstep: 1.4, pen });
    k.m('dorm_s_trim');
    for (const [a, b] of freeSpans(w, 0, 0.4, 0.0)) k.course(a, b, 0, [[0, 0.08], [0.25, 0.08], [0.3, 0.04], [0.34, 0]], 0);
    if (!end) k.course(-w.len / 2, w.len / 2, SPRING - 0.18, [[0, 0], [0.05, 0.08], [0.12, 0.12], [0.2, 0.12], [0.22, 0]], 0);
  });
  // barrel vault
  k.m('dorm_s_wall', 0.85);
  k.surf(20, 8, (u, v) => { const x = (u * 2 - 1) * hx; return [x, vaultY(room, x), lerp(-hz, hz, v)]; }, { face: [0, -1, 0], uv: (u, v) => [v * hz * 2, u * hx * 2.4], pen: (u, v) => k.occ(lerp(0.6, 0.95, Math.sin(u * PI)) * lerp(0.75, 1, smoothstep(0, 0.15, Math.min(v, 1 - v)))) });
  // transverse ribs
  k.m('dorm_s_trim');
  for (const z of ribZ(room)) {
    const pts = []; for (let i = 0; i <= 16; i++) { const x = lerp(-hx + 0.02, hx - 0.02, i / 16); pts.push([x, vaultY(room, x) + 0.02, z]); }
    k.sweep(PROF.rib(0.34, 0.24), pts, { refFn: (i, p, Tn) => v3.norm(v3.cross(v3.cross(Tn, [-p[0] * 0.3, -1, 0]), Tn)), inside: [0, 0.08] });
    for (const s of [-1, 1]) k.tf(s * hx, SPRING - 0.18, z, -s * PI / 2, () => corbel(k, 0.36, 0.4, 0.26, { n: 3, boss: false }));
  }
  k.bar([0, h - 0.06, -hz], [0, h - 0.06, hz], 0.26, 0.16);
  for (const z of ribZ(room)) k.lathe2(0, h - 0.34, z, [[0, 0], [0.08, 0.03], [0.16, 0.1], [0.2, 0.2], [0.2, 0.3]], { seg: 12, mod: (a) => 1 + 0.12 * Math.cos(a * 6) });
  // floor
  k.m('dorm_s_floor');
  k.gridXZ(-hx - 0.1, -hz - 0.2, hx + 0.1, hz + 0.1, 0, 8, 12, (x, z) => k.occ(lerp(0.6, 1, smoothstep(0, 1.3, Math.min(hx - Math.abs(x), hz - Math.abs(z))))));
  k.pen();
  for (const w of walls) k.tm(w.M, () => {
    for (const e of w.wins) k.tf(e.u, e.y, 0, 0, () => lakeWindow(k, e));
    for (const e of w.doors) k.tf(e.u, e.y, 0, 0, () => {
      k.m('dorm_s_trim');
      k.archMould(e.out, PROF.arch(0.75), 0);
      for (const s of [-1, 1]) k.rb(s * (e.D.w / 2 + 0.22), 0.18, 0.08, 0.5, 0.36, 0.24, 0.03, 1, 'y');
    });
  });
}
const ribZ = (room) => (room.hx > 4 ? [-3.9, -1.3, 1.3, 3.9] : [-4.25, -1.5, 1.5, 4.25]);
const REVEAL = { sx: 0.25, st: 0.08, sb: 0.3, reach: 1.2 };

function lakeWindow(k, e) {
  const G = e.G;
  k.m('dorm_s_trim');
  buildReveal(k, e.win, G, REVEAL);
  k.archMould(G.inner, PROF.archSimple(0.9), 0);
  // voussoir ring
  const hw = Math.abs(G.inner[0][0]), yb = G.inner[0][1], spring = G.inner[1][1];
  const head = G.inner.slice(1, -1), o1 = offset2(head, 0.28), o2 = offset2(head, 0.52), o3 = offset2(head, 0.6);
  const mid = (head.length - 1) / 2;
  for (let i = 0; i < head.length - 1; i++) {
    const key = Math.abs(i + 0.5 - mid) < 1, O = key ? o3 : o2, sh = (p, q) => [lerp(p[0], q[0], 0.06), lerp(p[1], q[1], 0.06)];
    k.c(0.78 + k.R() * 0.22);
    k.slab([sh(o1[i], o1[i + 1]), sh(O[i], O[i + 1]), sh(O[i + 1], O[i]), sh(o1[i + 1], o1[i])], -0.02, key ? 0.2 : 0.12, { bevel: 0.02 });
  }
  for (const s of [-1, 1]) for (let j = 0; j < 4; j++) { const hh = (spring - yb) / 4, w = j % 2 ? 0.2 : 0.32; k.c(0.8 + k.R() * 0.2); k.rb(s * (hw + 0.28 + w / 2), yb + hh * (j + 0.5), 0.05, w, hh - 0.02, 0.12, 0.02, 1, 'z'); }
  k.c(1);
  // deep sill carried on corbels
  k.rb(0, yb - 0.08, 0.15, hw * 2 + 1.2, 0.16, 0.5, 0.03);
  for (const s of [-1, 0, 1]) k.tf(s * hw * 0.8, yb - 0.16, 0, 0, () => corbel(k, 0.26, 0.4, 0.32, { n: 3, boss: false }));
  // iron glazing bars just inside the reveal
  const z = -REVEAL.reach + 0.15, ow = G.w / 2;
  k.m('dorm_iron');
  k.archMould(offset2(G.outer, -0.06), [[0, -0.05], [0, 0.05], [0.08, 0.05], [0.08, -0.05]], z);
  const cy = G.h - ow;
  k.tbar(circleCW(0, cy, ow * 0.42, 24), 0.06, 0.06, z - 0.03, { loop: true });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + PI / 8, c = Math.cos(a), s = Math.sin(a);
    let L = ow; if (s < 0) L = Math.min(Math.abs(c) > 1e-3 ? ow / Math.abs(c) : 9, cy / -s);
    k.bar([c * ow * 0.42, cy + s * ow * 0.42, z], [c * L, cy + s * L, z], 0.045, 0.05, { ref: [0, 0, 1] });
  }
}
const GLASS_Z = -REVEAL.reach + 0.09;

/** Stand-in lake backdrop, used only when no water module is running. */
function lakeBackdrop(k) {
  k.m('dorm_lake');
  k.surf(16, 12, (u, v) => { const a = (u - 0.5) * 2.6, b = (v - 0.5) * 2.2; return [Math.sin(a) * 9, Math.sin(b) * 8 + 1, -Math.cos(a) * Math.cos(b) * 9 + 1]; },
    { face: (p) => [-p[0], 1 - p[1], 1 - p[2]], pen: (u, v) => { const g = 0.05 + 0.8 * smoothstep(0.3, 0.9, v); const n = 0.75 + 0.5 * noise2(u * 14, v * 1.5, 4); k.c(0.1 * g * n, 0.42 * g * n, 0.3 * g * n); } });
  k.m('black');
  for (let i = 0; i < 14; i++) {
    const x = (i - 7) * 0.6 + k.R() * 0.5, z = -2.5 - k.R() * 3, hgt = 3.5 + k.R() * 4, ph = k.R() * 6;
    k.surf(1, 12, (u, v) => [x + Math.sin(v * 7 + ph) * 0.25 * v + (u - 0.5) * 0.16 * (1 - v * 0.7), -2.5 + v * hgt, z], { face: [0, 0, 1], pen: (u, v) => k.sway(v) });
  }
  // a few drifting fish
  for (let i = 0; i < 7; i++) k.ell(-1.2 + k.R() * 2.4, 1.2 + k.R() * 1.2, -3.5 - k.R(), 0.12, 0.04, 0.03, 6);
  k.m('rock', 0.3);
  for (let i = 0; i < 5; i++) k.blob((i - 2) * 1.8, -2.6, -4 - k.R() * 2, 1.4, 1.2 + k.R(), 1.2, 0.3, i, 10);
}

// ------------------------------------------------------------------ props
function lantern(k, drop, s = 1) {
  k.tf(0, 0, 0, 0, () => {
    // elongated gothic silver lantern
    const r = 0.15, n = 6;
    k.m('dorm_lamp');
    const gr = r * 0.92, ap = gr * Math.cos(PI / n), fw = gr;
    for (let i = 0; i < n; i++) {
      const am = ((i + 0.5) / n) * TAU;
      k.tf(Math.cos(am) * ap, -0.06, Math.sin(am) * ap, Math.atan2(Math.cos(am), Math.sin(am)), () => k.gridXY(-fw / 2, 0, fw / 2, 0.22, 0, 4, 4, (x, y, u, v) => {
        const g = 0.18 + 0.82 * Math.exp(-(((u - 0.5) / 0.4) ** 2) - (((v - 0.4) / 0.38) ** 2)); k.c(LAMP[0] * g * g * 1.3, LAMP[1] * g, LAMP[2] * g * 0.9);
      }));
    }
    k.c(LAMP.map((c) => c * 0.15));
    k.lathe2(0, -0.2, 0, [[0.08, 0], [gr, 0.14]], { seg: n, flat: true, fixed: true });
    k.lathe2(0, 0.16, 0, [[gr, 0], [0.1, 0.08]], { seg: n, flat: true, fixed: true });
    k.m(SILVER);
    k.lathe2(0, 0.22, 0, [[0.19, 0], [0.19, 0.03], [0.12, 0.08], [0.07, 0.18], [0.03, 0.3], [0.015, 0.36], [0, 0.38]], { seg: n, flat: true, fixed: true });
    k.lathe2(0, -0.42, 0, [[0, 0], [0.02, 0.06], [0.015, 0.1], [0.05, 0.14], [0.11, 0.2], [0.12, 0.24], [0.08, 0.24]], { seg: n, flat: true, fixed: true });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, c = Math.cos(a), d = Math.sin(a);
      k.pipe([[c * 0.1, -0.2, d * 0.1], [c * r, -0.06, d * r], [c * r, 0.16, d * r], [c * 0.17, 0.23, d * 0.17]], 0.011, 4);
      k.turn(c * 0.18, 0.25, d * 0.18, 0.015, 0.1, [[1, 0], [0.6, 0.4], [0, 1]], 4);
      // pointed arch tracery on each face
      const am = a + PI / n, ap = r * Math.cos(PI / n) * 0.97;
      k.tf(Math.cos(am) * ap, -0.06, Math.sin(am) * ap, Math.atan2(Math.cos(am), Math.sin(am)), () => k.tbar(opening(r * 0.9, 0.22, 'pointed', 1, 3), 0.012, 0.012, 0));
    }
    k.lathe2(0, -0.07, 0, [[r + 0.008, 0], [r + 0.008, 0.02]], { seg: n, flat: true, fixed: true });
    k.tf(0, 0.63, 0, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.035, 0.008, 10, 4));
  }, s);
  k.m(SILVER); P.chain(k, [0, 0.66 * s, 0], [0, drop, 0], 0.05);
  k.mark('halo', 0, 0, 0, { size: 1.3 * s, color: [0.01, 0.026, 0.014] });
}
function wallLantern(k) {
  k.m(SILVER);
  k.slab([[0, -0.25], [0.06, -0.1], [0.06, 0.15], [0, 0.3], [-0.06, 0.15], [-0.06, -0.1]], 0, 0.025, { bevel: 0.008 });
  k.pipe(spline([[0, 0.1, 0.02], [0, 0.3, 0.15], [0, 0.36, 0.32], [0, 0.3, 0.4]], 4), 0.014, 5);
  k.pipe(spline([[0, -0.15, 0.02], [0, 0.05, 0.08], [0, 0.2, 0.2], [0, 0.33, 0.22]], 3), 0.009, 4);
  k.tf(0, -0.12, 0.4, 0, () => lantern(k, 0.42, 0.6));
}
function serpentStand(k) {
  // tall silver candlestand with a coiled serpent
  k.m(SILVER);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = Math.cos(a), s = Math.sin(a); k.pipe(spline([[0, 0.3, 0], [c * 0.12, 0.2, s * 0.12], [c * 0.22, 0.05, s * 0.22], [c * 0.28, 0.03, s * 0.28]], 3), 0.02, 5); k.ball(c * 0.28, 0.03, s * 0.28, 0.035, 0.8, 6); }
  k.turn(0, 0.25, 0, 0.035, 1.15, [[1.6, 0], [0.8, 0.08], [0.7, 0.4], [1.4, 0.45], [0.7, 0.5], [0.6, 0.9], [1.5, 1]], 8);
  const pts = []; for (let i = 0; i <= 30; i++) { const t = i / 30, a = t * TAU * 3; pts.push([Math.cos(a) * 0.045, 0.4 + t * 0.95, Math.sin(a) * 0.045]); }
  k.pipe(pts, (t) => 0.008 + 0.012 * t, 4);
  k.lathe2(0, 1.4, 0, [[0.04, 0], [0.16, 0.06], [0.17, 0.08], [0.15, 0.07], [0, 0.05]], { seg: 14 });
  K.candleGroup(k, 0, 1.4, 0, SILVER, 3);
  k.mark('cyl', 0, 0, 0, { r: 0.25, h: 1.6 });
}

function templates(W) {
  const t = {};
  t.frame = tpl(W, 's_bed', slyFrame, { cap: 16384 });
  t.hang = {}; for (const s of ['open', 'half', 'loose', 'closed']) t.hang[s] = tpl(W, 's_hang_' + s, (k) => slyHang(k, s));
  t.bed = [0, 1, 2].map((v) => tpl(W, 's_bedding' + v, (k) => slyBedding(k, v)));
  t.stand = tpl(W, 's_stand', (k) => K.nightstand(k, { wood: WOOD, metal: SILVER, arch: 'pointed', pull: true, top: 'marble_green', w: 0.5, h: 0.68 }));
  t.candle = dtpl(W, 's_candle', (k) => K.candlestick(k, 0, 0, 0, SILVER, { h: 0.18, tint: [0.85, 0.9, 0.85] }));
  t.candleOff = dtpl(W, 's_candleoff', (k) => K.candlestick(k, 0, 0, 0, SILVER, { h: 0.18, lit: false, ch: 0.1 }));
  t.clutter = [
    dtpl(W, 's_cl0', (k) => K.stack(k, 0, 0, 0, 3, { colors: ['#1c3326', '#242220', '#3a3a36', '#2a3a30'] })),
    dtpl(W, 's_cl1', (k) => { P.bottle(k, -0.04, 0, 0, { s: 0.6, flask: true, color: '#2c5a3a' }); P.bottle(k, 0.06, 0, 0.05, { s: 0.5, color: '#3a2a4a' }); P.bottle(k, 0.05, 0, -0.07, { s: 0.45, flask: true, color: '#5a6a6a' }); }),
    dtpl(W, 's_cl2', (k) => { const y = K.book(k, 0, 0, 0, 0.18, 0.06, 0.25, 0.2, '#242220'); P.skull(k, 0, y, 0, 0.9, 0.4); }),
    dtpl(W, 's_cl3', (k) => { k.m(WOOD); k.rb(0, 0.05, 0, 0.2, 0.1, 0.14, 0.01); k.m(SILVER); k.bx(0, 0.07, 0, 0.205, 0.012, 0.145, 'yY'); k.bx(0, 0.06, 0.073, 0.03, 0.04, 0.006); }),
  ];
  t.trunk = [0, 1].map((i) => tpl(W, 's_trunk' + i, (k) => K.trunk(k, { mat: i ? 'leather_green' : 'leather_black', band: WOOD, metal: 'pewter', w: 0.9, d: 0.46, h: 0.42, dome: 0.03 })));
  t.onTrunk = [
    dtpl(W, 's_ot0', (k) => K.folded(k, 0, 0, 0, ['#1e1e1e', '#1e4030', '#6a6e6c'])),
    dtpl(W, 's_ot1', (k) => { K.stack(k, -0.15, 0, 0, 2, { rot: 1.5, colors: ['#1c3326', '#242220'] }); K.scarf(k, [[0.18, 0.012, -0.15], [0.2, 0.015, 0.05], [0.2, 0.0, 0.22], [0.21, -0.08, 0.27], [0.22, -0.3, 0.28]], 0.15, '#1e4a30', '#9a9e9c'); }),
  ];
  t.lantern = tpl(W, 's_lantern', (k) => lantern(k, 1.2, 1.1));
  t.cgroup = dtpl(W, 's_cgroup', (k) => K.candleGroup(k, 0, 0, 0, SILVER, 3));
  t.wlantern = tpl(W, 's_wlantern', wallLantern);
  t.cstand = tpl(W, 's_cstand', serpentStand);
  t.tap = tpl(W, 's_tap', (k) => P.tapestry(k, 1.9, 1.9, 'art_tap_green', { z: 0.08, rodMat: SILVER, tint: [0.85, 0.82, 0.8] }));
  t.tapS = tpl(W, 's_tapS', (k) => P.tapestry(k, 1.3, 1.5, 'art_tap_green', { z: 0.08, rodMat: SILVER }));
  t.tap2 = tpl(W, 's_tap2', (k) => P.tapestry(k, 1.9, 1.9, 'art_tap_blue', { z: 0.08, rodMat: SILVER, tint: [0.85, 1, 0.7] }));
  t.banner = tpl(W, 's_banner', (k) => k.tf(0, 0, 0.12, 0, () => { P.banner(k, 0.75, 2.25, 'art_banner_slytherin', { sway: 0.1, nu: 8, nv: 10, tail: 'v', rodMat: SILVER }); k.m(SILVER); for (const s of [-1, 1]) k.rod([s * 0.33, 0.01, 0], [s * 0.33, 0.01, -0.15], 0.012, 4); }));
  t.crest = tpl(W, 's_crest', (k) => P.shield(k, 1.2, 'art_crest_slytherin', { rim: SILVER }));
  t.rug = tpl(W, 's_rug', (k) => K.rug(k, 1.7, 2.5, 'art_rug_green', { edge: '#101614', tint: [0.7, 0.68, 0.68], fringeTint: 0.3 }));
  t.rugC = tpl(W, 's_rugC', (k) => K.rug(k, 2.6, 2.0, 'art_rug_green', { edge: '#101614', tint: [0.62, 0.62, 0.62], fringe: false }));
  t.rugS = tpl(W, 's_rugS', (k) => K.rug(k, 0.9, 1.5, 'art_rug_green', { edge: '#101614', tint: [0.7, 0.68, 0.68], fringeTint: 0.3 }));
  t.chair = tpl(W, 's_chair', (k) => P.highChair(k, { wood: WOOD, color: '#1c3a2a', seatMat: 'dorm_upholstery', back: 1.45, peak: 0.2 }));
  t.desk = tpl(W, 's_desk', (k) => {
    P.desk(k, { w: 1.4, d: 0.7, wood: WOOD });
    P.openBook(k, -0.1, 0.78, 0.1, { rot: 0.15 }); P.inkwell(k, 0.25, 0.78, -0.15, { feather: '#3a3a3a' });
    K.stack(k, -0.5, 0.78, -0.12, 4, { colors: ['#1c3326', '#242220', '#3a2a20'] }); P.scroll(k, 0.3, 0.78, 0.2, { rot: 0.3, ribbon: '#1e4a30' });
  });
  t.table = tpl(W, 's_table', (k) => { K.sideTable(k, 0.38, 0.64, WOOD); P.chessSet(k, 0, 0.64, 0); });
  t.armoire = tpl(W, 's_armoire', (k) => K.armoire(k, { wood: WOOD, metal: SILVER, arch: 'pointed', w: 1.2, h: 2.1, d: 0.55, finial: SILVER }));
  t.wash = tpl(W, 's_wash', (k) => K.washstand(k, { wood: WOOD, metal: SILVER, top: 'marble_dark', china: '#8e968e', band: '#1e4030', towel: '#6a746c', frame: WOOD }));
  t.cabinet = tpl(W, 's_cabinet', (k) => {
    P.cabinet(k, 1.3, 0.9, { wood: WOOD, metal: SILVER, d: 0.45 });
    P.skull(k, -0.35, 0.9, 0, 1.1, 0.3);
    P.bottle(k, 0.3, 0.9, -0.05, { color: '#2c5a3a' }); P.bottle(k, 0.42, 0.9, 0.05, { s: 0.8, flask: true, color: '#4a5a50' }); P.bottle(k, 0.2, 0.9, 0.08, { s: 0.6, color: '#2a3a4a' });
  });
  t.bench = tpl(W, 's_bench', (k) => { P.bench(k, 2.0, { wood: WOOD, seat: '#1c3a2a', seatMat: 'dorm_upholstery', d: 0.45 }); k.m('dorm_upholstery', T('#4e5452')); K.pillow(k, -0.7, 0.68, -0.08, 0.38, 0.14, 0.38, [1.3, 0.3, 0]); k.mark('col', 0, 0, 0, { sx: 2, sy: 0.5, sz: 0.45 }); });
  t.boots = dtpl(W, 's_boots', (k) => K.boots(k, 0, 0, 0, '#1e1c1a'));
  return t;
}

export function build(room, W) {
  const R = room.R, year = room.plan.year || 1, { hx, hz } = room, wide = hx > 4;
  const walls = layoutRect(room, { reveal: REVEAL });
  room.walls = walls;
  const sig = `s_fab_${Math.round(hx * 100)}_${walls.map((w) => w.holes.length).join('')}`;
  K.fabric(room, tpl(W, sig, (k) => shell(k, room, walls), { cap: 16384 }));
  room.floorCol();
  for (const w of walls) for (const [a, b] of freeSpans({ ...w, holes: w.holes.filter((h) => h.door) }, 0.2, 1.8, 0)) { const p = wallPt(w, a, -0.2), q = wallPt(w, b, -0.2); room.colWall(p[0], p[1], q[0], q[1], 0, room.h, 0.4); }
  const t = templates(W);
  const flip = year % 2 ? 1 : -1;
  // frame on side wall s (-1 west, +1 east) at room z, d metres out from the wall, facing inward
  const on = (s, z, d = 0, yaw = 0) => new Frame(room, s * (hx - d), z, -s * PI / 2 + yaw);

  // ---- lake window
  const win = room.windows[0];
  sunBlock(W, room);
  if (win) {
    const F = new Frame(room, win.inner[0], win.inner[2], win.yaw);
    const G = walls.flatMap((w) => w.wins)[0].G;
    const batch = (t, p, tier = 0) => { room.addBatch(W.ctx.scene.addInstances(W.tplMesh(t), { name: `halls.${room.id}.${t.name}`, instances: [{ position: p, rotation: F.yaw + room.yaw, lightGroup: room.gid }], layers: 'interior', castShadow: false }), tier); room._visDirty = true; };
    const gp = room.W(F.at(0, win.sill, GLASS_Z));
    addLakeWindow(W, room, G, gp, F.yaw + room.yaw, win.sill, (live) => {
      batch(tpl(W, 's_glass', (k) => { k.m('lakeglass'); k.poly(G.outer, 0); }), gp);
      if (!live) batch(tpl(W, 's_lake', lakeBackdrop), room.W(F.at(0, win.sill, -win.depth - 0.2)), 1);
    });
    const lake = F.light(0, win.sill + 1.2, 1.3, { i: 3.6, r: 7.5, color: LAKE, size: 1.6, flicker: 0.05, mode: 'always', vol: 0.15 });
    const wd = room.ctx.world, L = room.look;
    room.updaters.push(() => {
      const d = saturate(wd.daylight ?? 0);
      lake.k = lerp(0.6, 1.0, d);
      L.winCol = [lerp(0.006, 0.02, d), lerp(0.02, 0.065, d), lerp(0.022, 0.05, d)];
    });
    F.inst(t.bench, 0, 0, 0.62); F.reserve(0, 0.62, 1.0);
    for (const s of [-1, 1]) {
      if (wide) F.inst(s > 0 ? t.tap : t.tap2, s * 3.15, 1.15, 0.02, 0, [0.8, 0.95, 1]);
      else F.inst(t.banner, s * 2.7, 3.15, 0.02, 0, 0.8);
    }
  }

  // ---- beds
  let bi = 0;
  const nb = wide ? 6 : 4, closedAt = R() < 0.7 ? R.int(0, nb - 1) : -1;
  const bed = (s, z) => {
    const i = bi++, F = on(s, z, B.l / 2 + 0.18, R.range(-0.015, 0.015));
    F.inst(t.frame);
    F.inst(t.hang[i === closedAt ? 'closed' : R.pick(['open', 'open', 'open', 'half', 'loose'])]);
    F.inst(t.bed[(i + year) % 3]);
    F.reserve(0, -0.5, 0.85); F.reserve(0, 0.5, 0.85);
    return F;
  };
  let si = 0;
  const stand = (s, z) => {
    const i = si++, S = on(s, z, 0.36);
    S.inst(t.stand); S.reserve(0, 0, 0.35);
    if ((i + year) % 2 === 0) K.litInst(S, t.candle, -0.12, 0.693, -0.04); else S.inst(t.candleOff, -0.12, 0.693, -0.04);
    if (i === 1) iGoblet(room, ...S.at(0.1, 0.693, 0.05), 'silver'); else S.inst(t.clutter[(i + year) % 4], 0.1, 0.693, 0.04, R.range(-0.5, 0.5));
  };
  const trunk = (F, i) => { F.inst(t.trunk[(i + year) % 2]); F.reserve(0, 0, 0.5); if (R() < 0.55) F.inst(t.onTrunk[i % 2], 0, 0.45, 0); };
  const desk = (D) => {
    D.inst(t.desk); D.reserve(0, 0.3, 0.9);
    const [x, z] = D.p(0.1, 0.72); iChair(room, x, z, D.yaw + PI + R.range(-0.3, 0.3), WOOD, '#1c3a2a');
    iBook(room, ...D.at(0.5, 0.78, 0.15));
    // a warm pool of candlelight against the green
    K.litInst(D, t.cgroup, 0.52, 0.78, -0.17, 0, { light: 1.8, r: 4.5, up: 0.5, size: 0.5, color: WARM, vol: 0.1 });
  };
  const vase = (F) => room.movable(tplVase(W, 3), ...F.at(-0.02, 0.9, 0.05), R() * 3, { kind: 'breakable', breakable: true, lift: 0.18, radius: 0.25, s: 0.9 });
  const wash = (F) => { F.inst(t.wash); F.reserve(0, 0, 0.6); iJug(room, ...F.at(0.3, 0.8, 0.02)); };
  const a = -flip, b = flip;

  if (!wide) {
    // bays [-6,-4.2] [-4.2,-1.5] [-1.5,1.5] [1.5,4.2] [4.2,6]: beds flank a central tapestry bay
    for (const s of [-1, 1]) {
      bed(s, -2.6); bed(s, 2.6);
      stand(s, -3.75); stand(s, 3.75);
      on(s, s * 3.75, 1.6).inst(t.rugS, 0, 0, 0, R.range(-0.04, 0.04));
    }
    on(a, 3.7, 2.0).inst(t.boots, 0, 0.012, 0, R() * 6);
    // central bay
    desk(on(a, 0, 0.48));
    on(a, 0).inst(t.tap, 0, 1.08, 0.02, 0, 0.95);
    { const F = on(b, 0, 0.36); F.inst(t.cabinet); F.reserve(0, 0, 0.7); vase(F); }
    on(b, 0).inst(t.tap2, 0, 1.08, 0.02, 0, 0.95);
    for (const s of [-1, 1]) for (const z of [-1.25, 1.25]) on(s, z).inst(t.wlantern, 0, 2.0, 0);
    // door bay
    { const F = on(b, -5.05, 0.4); F.inst(t.armoire); F.reserve(0, 0, 0.8); }
    trunk(on(a, -5.0, 0.36, 0.04), 0);
    on(a, -5.0).inst(t.crest, 0, 1.75, 0.02, 0, 0.9);
    // window bay
    wash(on(b, 5.0, 0.4));
    trunk(on(a, 4.95, 0.36, -0.05), 1);
    on(a, 4.95).inst(t.tapS, 0, 1.0, 0.02);
    room.inst(t.rug, 0, 0, -2.75, 0.02, [0.95, 1, 0.95]); room.inst(t.rug, 0.03, 0, 2.75, PI - 0.02, [0.95, 1, 0.95]);
    room.inst(t.rugC, a * 0.9, 0, 0, 0.03);
  } else {
    for (const s of [-1, 1]) {
      [-2.6, 0, 2.6].forEach((z, j) => {
        const F = bed(s, z);
        trunk(F.sub(R.range(-0.05, 0.05), B.l / 2 + 0.4, R.range(-0.05, 0.05)), j + (s > 0 ? 1 : 0));
      });
      stand(s, -1.3); stand(s, 1.3);
      for (const z of [-1.3, 1.3]) { on(s, z).inst(t.wlantern, 0, 2.1, 0); on(s, z, 1.6).inst(t.rugS, 0, 0, 0, R.range(-0.04, 0.04)); }
    }
    desk(on(a, -4.75, 0.48));
    on(a, -4.75).inst(t.tapS, 0, 1.15, 0.02);
    { const F = on(b, -4.8, 0.4); F.inst(t.armoire); F.reserve(0, 0, 0.8); }
    wash(on(a, 4.7, 0.4));
    { const F = new Frame(room, b * 3.15, hz - 0.36, PI); F.inst(t.cabinet); F.reserve(0, 0, 0.7); vase(F); }
    on(b, 4.6).inst(t.banner, 0, 2.85, 0.02, 0, 0.85);
    on(b, 4.6, 0.6).inst(t.cstand, 0.75 * b, 0, 0, R() * 3);
    // chess corner before the window
    const Q = new Frame(room, 0, 4.35, 0.25 * flip);
    Q.inst(t.table); Q.reserve(0, 0, 1.2);
    Q.inst(t.chair, -0.9, 0, 0.1, PI / 2 + 0.25); Q.inst(t.chair, 0.9, 0, -0.05, -PI / 2 - 0.3);
    room.inst(t.rug, 0, 0, -3.4, 0); room.inst(t.rug, 0, 0.004, -0.6, PI); room.inst(t.rug, 0, 0.008, 4.3, PI / 2, [1.1, 1, 1.2]);
    const DW = new Frame(room, 0, -hz, 0);
    for (const s of [-1, 1]) DW.inst(t.crest, s * 2.9, 2.1, 0.02);
  }

  // ---- hanging lanterns, kept off the sightline to the window
  const hang = (x, z, i, r) => {
    const y = 2.85;
    room.inst(t.lantern, x, y, z, R() * 3);
    room.light(x, y - 0.35, z, { i, r, color: LAMP_L, size: 0.8, flicker: 0.03, vol: 0.15 });
  };
  if (wide) { hang(0, -3.0, 3.2, 7); hang(0, 0.6, 2.6, 6.5); }
  else hang(0, -1.0, 3.6, 8);
  K.spawns(room, [[0.4, -4.2], [-0.4, -1.2], [0.4, 0.6], [-0.3, 2.4], [0.3, 3.3]]);
}
