// Ancient Runes classroom: a hushed vaulted hall where translation desks face a ring of turning runes.
import { candelabra, column, wallShaft, vaultBay, flameAt, steps } from '../../lib.js';
import { PI, HP, TAU, c2, AMBER, MOON, ART, clamp, lerp, curve, jit, mul, st, ell, limb, finial, frame, wrapMould, ringY, ringZ, annY, zAxis, artV, artDiscV, artDiscH, auv, quill, opening, shift, archFn, winOut, fxAt, spriteI, moverGain, follow, approach, pooled, m4 } from './util.js';
import { masterChair, sternDesk, oakTable, sideboard, bookPress, chart, pillarCandles, wallSconce, openTome } from './furn.js';
import { RGLOW, RCOOL, RLEATHER, carvePen, runeStrokes, glyph, frieze, friezeRing, runeStone, boulder, stoneBed, tablet, flatTablet, scroll, openScroll, hangScroll, scrollRack, RDESK, slopeY } from './runekit.js';
import { SCRIPT, RUB } from './layers.js';

const X0 = -14.07, X1 = 14.07, Z0 = -5.85, Z1 = 6.25, CZ = 0.2, HW = 6.05, H = 9.6;
const P = 3.805, BAYS = [X0, ...[0, 1, 2, 3, 4, 5].map((i) => -7.15 - P / 2 + i * P), X1];
const MID = BAYS.slice(1).map((b, i) => (b + BAYS[i]) / 2);
const YS = 5.9, RISE = H - YS - 0.05, PT = 0.5;
const AF = archFn(PT);
const ceilY = (x, z) => { let i = 0; while (i < MID.length - 1 && x > BAYS[i + 1]) i++; const u = (x - MID[i]) / ((BAYS[i + 1] - BAYS[i]) / 2), v = (z - CZ) / HW; return YS + RISE * Math.max(AF(clamp(u, -1, 1)), AF(clamp(v, -1, 1))) * 0.95; };
const CX = 7.0, CR = 2.75;          // the great circle
const DX = 10.75, DH = 0.54;        // dais
const LAMP = [1.0, 0.66, 0.38];

export function preRunes(W) {
  W.addWindow('runes_classroom', MID[5], Z1, { w: 2.0, h: 6.6, sill: 1.3, shape: 'tudor' });
}

// ------------------------------------------------------------------ architecture
function vault(g) {
  // inscribed bands on the transverse arches
  for (let i = 1; i < BAYS.length - 1; i++) {
    const x = BAYS[i];
    g.m(c2('rtrim')).c(0.9);
    const path = curve(20, (t) => { const v = (t * 2 - 1) * 0.995; return [x, YS + RISE * AF(v) * 0.95 + 0.02, CZ + v * HW]; });
    g.rib(path, 0.62, 0.3, 'beam');
    // carved soffit
    carvePen(g, 'frieze', 0.3, 0.85);
    let acc = 0; const A = [0]; for (let k = 1; k < path.length; k++) { acc += Math.hypot(path[k][1] - path[k - 1][1], path[k][2] - path[k - 1][2]); A.push(acc); }
    const b = g.vcount, w = 0.22;
    for (let k = 0; k < path.length; k++) {
      const a = path[Math.max(0, k - 1)], c = path[Math.min(path.length - 1, k + 1)], ty = c[1] - a[1], tz = c[2] - a[2], l = Math.hypot(ty, tz) || 1, ny = -tz / l, nz = ty / l;
      const y = path[k][1] + ny * 0.305, z = path[k][2] + nz * 0.305, u = A[k] / (w * 2 * 4);
      g.vertex(x - w, y, z, 0, ny, nz, u, 0.504); g.vertex(x + w, y, z, 0, ny, nz, u, 0.746);
    }
    for (let k = 0; k < path.length - 1; k++) { const q = b + k * 2; g.quadIdx(q, q + 1, q + 3, q + 2); }
    g.c(1);
  }
}

/** Engaged pier carrying the vault. */
function pier(g) {
  st(g, 'rpier', (q) => {
    q.m(c2('rtrim'));
    q.bmm(-0.42, 0, 0, 0.42, 0.5, 0.42, 0.03, { skip: 'y' }); q.bmm(-0.36, 0.5, 0, 0.36, 0.62, 0.36, 0.03);
    q.bmm(-0.28, 0.6, 0, 0.28, YS - 0.4, 0.2, 0.02);
    const arc = { seg: 10, arc: PI, phase: PI };
    q.lathe([[0.24, 0.6], [0.24, 0.7], [0.19, 0.78], [0.21, 0.84], [0.17, 0.92], [0.17, YS - 0.75], [0.21, YS - 0.7], [0.18, YS - 0.64], [0.22, YS - 0.45], [0.3, YS - 0.3], [0.3, YS - 0.2]], { ...arc, z: 0.2 });
    for (const s of [-1, 1]) q.lathe([[0.12, 0.6], [0.12, 0.7], [0.08, 0.82], [0.08, YS - 0.7], [0.14, YS - 0.3]], { ...arc, seg: 6, x: s * 0.3, z: 0.06 });
    q.bmm(-0.46, YS - 0.3, 0, 0.46, YS + 0.05, 0.56, 0.03);
    // vertical inscription on the shaft
    q.in(0, 4.1, 0.375, [0, 0, HP], () => frieze(q, -0.75, 0.75, -0.09, 0.18, 0, 1, 0.35));
    q.m(c2('bronze')); for (const y of [3.3, 4.9]) q.lathe([[0.17, y - 0.05], [0.2, y - 0.03], [0.2, y + 0.03], [0.17, y + 0.05]], { ...arc, z: 0.2 });
  }, 0, 0, 0);
}

/** Arched recess built out from the wall. Returns nothing; inner back at z=0.05. */
function recess(g, w, h, d, o = {}) {
  const ow = w + 0.7, top = h + 0.45, pts = shift(opening(o.shape || 'gothic', w, h - (o.y0 || 0), 8, w * 0.75), 0, o.y0 || 0);
  g.m(c2('rstone'));
  g.wallHole(-ow / 2, ow / 2, 0, top, pts, d);
  for (const s of [-1, 1]) g.face([s * ow / 2, 0, 0], [s * ow / 2, 0, d], [s * ow / 2, top, d], [s * ow / 2, top, 0], [s, 0, 0]);
  g.m(c2('rtrim')); g.reveal(pts, d, 0.05, { aoIn: 0.55, bottom: !!o.y0 });
  g.archMould(pts, 'archivolt', 0.24, 0.12, d);
  wrapMould(g, ow / 2, 0, d, top - 0.05, 'cornice', 0.12, 0.2); g.bx(-ow / 2, top - 0.05, 0, ow / 2, top + 0.15, d, 'yz');
  g.m(c2('slateb')).c(0.8).ao(0.7); g.fill(pts, 0.05); g.ao(1).c(1);
  if (o.y0) { g.m(c2('rtrim')); g.bmm(-w / 2 - 0.1, o.y0 - 0.1, 0, w / 2 + 0.1, o.y0, d + 0.1, 0.02); }
  return pts;
}

/** Stone dado with an inscribed frieze. */
function dado(g, a, b, glow = 0.3) {
  if (b - a < 0.3) return;
  g.m(c2('rtrim')).c(0.8); g.mould(a, b, 0, 'plinth', 0.12, 0.4);
  g.vrect(a, 0.3, b, 1.0, 0.04);
  const n = Math.max(1, Math.round((b - a) / 0.9)), w = (b - a) / n;
  for (let i = 0; i < n; i++) st(g, 'rdado' + w.toFixed(2), (q) => { q.m(c2('rtrim')).c(0.85); q.archMould(shift(opening('gothic', w - 0.2, 0.52, 4, 0.25), 0, 0.42), 'archivoltS', 0.05, 0.04, 0.04); }, a + (i + 0.5) * w, 0, 0);
  g.m(c2('rtrim')).c(0.9); g.bx(a, 1.0, 0, b, 1.36, 0.08, 'z');
  frieze(g, a, b, 1.04, 0.28, 0.083, 1, glow, 0.9);
  g.m(c2('rtrim')); g.mould(a, b, 1.36, 'string', 0.16, 0.14);
}

// ------------------------------------------------------------------ lights
/** Iron hoop chandelier carrying an inscribed bronze band. */
function hoop(R, x, y, z, o = {}) {
  const r = o.r || 0.95, n = o.n || 10, top = ceilY(x, z);
  R.geo((g) => g.in(x, y, z, 0, () => {
    st(g, 'hoop' + r, (q) => {
      q.m(c2('iron')); ringY(q, r - 0.03, r + 0.03, -0.16, -0.12, 40, 0.01); ringY(q, r - 0.03, r + 0.03, 0.12, 0.16, 40, 0.01);
      q.m(c2('iron')); ringY(q, r - 0.012, r + 0.012, -0.12, 0.12, 40); q.m(c2('bronze')).c(0.7); q.torus(0, 0.12, 0, r + 0.015, 0.012, 40, 3); q.torus(0, -0.12, 0, r + 0.015, 0.012, 40, 3); q.c(1);
      for (let i = 0; i < 20; i++) q.in(0, 0, 0, (i / 20) * TAU, () => { q.m(c2('rglow')).c(mul(RGLOW, i % 2 ? 0.12 : 0.35)); runeStrokes(q, i * 7 + 1, 0, 0, 0.15, 0.016, r + 0.016); }); q.c(1);
      q.m(c2('iron'));
      for (let i = 0; i < 6; i++) q.in(0, 0, 0, (i / 6) * TAU, () => { q.rod([0, 0, 0.1], [0, 0, r], 0.015, 0.015, 4, false); q.rod([0, 0.15, r], [0, 1.3, 0.03], 0.012, 0.012, 4, false); });
      q.lathe([[0, -0.7], [0.06, -0.55], [0.03, -0.4], [0.12, -0.1], [0.12, 0.05], [0.04, 0.2], [0.03, 1.25], [0.07, 1.3], [0, 1.4]], { seg: 8 });
      for (let i = 0; i < n; i++) q.in(0, 0, 0, (i / n) * TAU, () => { q.m(c2('iron')); q.lathe([[0.015, 0.16], [0.06, 0.2], [0.03, 0.21], [0.03, 0.24]], { z: r, seg: 6 }); q.lathe([[0, -0.36], [0.03, -0.2], [0.01, -0.16]], { z: r, seg: 4 }); q.m('wax'); q.cyl(0, 0.23, r, 0.026, 0.024, 0.2 + (i % 3) * 0.04, 6); });
    }, 0, 0, 0);
    g.m(c2('iron')); g.rod([0, 1.35, 0], [0, top - y, 0], 0.018, 0.018, 5, false);
  }));
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.sin(a) * r, y + 0.43 + (i % 3) * 0.04, z + Math.cos(a) * r, { w: 0.032, h: 0.1 }); }
  R.sprite('halo', x, y + 0.4, z, r * 1.8, 1, { i: 0.12, color: AMBER });
  return R.light(x, y - 1.0, z, { i: o.light || 20, r: o.range || 11, color: LAMP, flicker: 0.04, size: 0.7 });
}
/** Bronze fire bowl on a carved stone pillar. */
function fireBowl(R, x, z, o = {}) {
  const y = o.y || 0, h = 1.15;
  R.post(x, z, 0.3, 1.4, { y, walk: false });
  R.geo((g) => st(g, 'fbowl', (q) => {
    q.m(c2('rtrim')); q.lathe([[0.3, 0], [0.3, 0.12], [0.22, 0.18], [0.17, 0.25], [0.15, h - 0.3], [0.22, h - 0.2], [0.24, h - 0.12], [0, h - 0.12]], { seg: 8, flat: true });
    q.m(c2('bronze')); q.lathe([[0.1, h - 0.13], [0.14, h - 0.08], [0.3, h], [0.38, h + 0.12], [0.4, h + 0.16], [0.36, h + 0.16], [0.25, h + 0.06], [0, h + 0.04]], { seg: 16 });
    for (let i = 0; i < 4; i++) q.in(0, 0, 0, (i / 4) * TAU, () => limb(q, [[0, h, 0.28], [0, h + 0.1, 0.44], [0, h + 0.3, 0.42]], 0.02, 0.008, 4, 3));
    q.m(c2('coals')); ell(q, 0, h + 0.1, 0, 0.3, 0.07, 0.3, 10);
  }, x, y, z));
  const f = R.sprite('fire', x, y + h + 0.1, z, 0.26, 0.55, { i: 0.9, min: 0.6 });
  const hl = R.sprite('halo', x, y + h + 0.4, z, 0.9, 1, { i: 0.14, color: AMBER, min: 0.6 });
  const l = o.light === false ? null : R.light(x, y + h + 0.9, z, { i: o.light || 14, r: o.r || 10, color: [1, 0.55, 0.26], flicker: 0.16, mode: 'fire' });
  R.flame([f, hl], { light: l, kind: 'torch' });
}

// ------------------------------------------------------------------ the turning ring
function greatRing(R) {
  const S = R.state('ring', { on: 0, k: 0, a: 0, hold: 0 });
  const Y = 3.9;
  R.at(CX, 0, CZ, 0, () => {
    R.geo((g) => {
      carvePen(g, 'circle', 0.75); artDiscH(g, 'circle', 0, 0.012, 0, CR, 72); g.c(1);
      g.m(c2('rtrim')).c(0.85); g.lathe([[CR + 0.28, 0], [CR + 0.26, 0.03], [CR + 0.06, 0.035], [CR - 0.01, 0.012]], { seg: 72 });
      g.m(c2('bronze')).c(1); annY(g, CR + 0.1, CR + 0.16, 0.037, 72);
      if (!ART.live) { g.m(c2('rglow')).c(mul(RGLOW, 0.5)); for (const r of [CR * 0.94, CR * 0.78, CR * 0.53]) annY(g, r, r + 0.03, 0.016, 64); g.in(0, 0.016, 0, [-HP, 0, 0], () => { for (let i = 0; i < 12; i++) g.in(0, 0, 0, [0, 0, (i / 12) * TAU], () => runeStrokes(g, 24 + i, 0, CR * 0.64, 0.3)); }); g.c(1); }
    });
    // outer crown: hovering carved slabs alternating with runes of light
    const o1 = { ry: 0, y: 0 };
    R.mover(0, Y, 0, 0, (g) => {
      const n = 20, r = 2.6;
      for (let i = 0; i < n; i++) g.in(0, Math.sin(i * 1.9) * 0.08, 0, (i / n) * TAU, () => g.in(0, 0, r, 0, () => {
        if (i % 5 === 0) {
          g.in(0, -0.4, 0, 0, () => tablet(g, 0.52, 0.8, 0.09, i * 2 + 1, { n: 6, layer: 'tablet_b', glow: 1, shape: 'arch', both: true }));
          g.m(c2('bronze')); g.bb(0, -0.42, 0, 0.56, 0.05, 0.13, 0.01);
        } else glyph(g, [0, 1, 2, 3, 4, 6, 7, 8, 12, 13, 14, 16, 17, 18, 19, 21, 22, 23, 25, 27][i], 0, 0, 0, 0.8, RGLOW, 0.85);
      }));
      g.m(c2('bronze')); g.torus(0, -0.58, 0, r, 0.014, 72, 4); g.torus(0, 0.58, 0, r, 0.014, 72, 4);
    }, (t) => { o1.ry = S.a * 0.06; o1.y = Math.sin(t * 0.5) * 0.06; return o1; }, { pad: 3.5 });
    // inscribed stone band beneath
    const o2 = { ry: 0, y: 0 };
    R.mover(0, Y + 1.05, 0, 0, (g) => {
      const r = 1.9;
      g.m(c2('bronze')).c(0.8); ringY(g, r - 0.05, r + 0.05, -0.16, -0.12, 64, 0.012); ringY(g, r - 0.05, r + 0.05, 0.12, 0.16, 64, 0.012); g.c(1);
      friezeRing(g, r + 0.03, -0.12, 0.24, 0, 0.8, false, 64, 0.5); friezeRing(g, r - 0.03, -0.12, 0.24, 0, 0.8, true, 64, 0.5);
    }, (t) => { o2.ry = -S.a * 0.09; o2.y = Math.sin(t * 0.5 + 1) * 0.05; return o2; }, { pad: 3 });
    // two inclined rings of light
    for (let k = 0; k < 2; k++) {
      const M = new Float32Array(16), A = new Float32Array(16), B = new Float32Array(16), out = { matrix: M };
      R.mover(0, Y + 0.1, 0, 0, (g) => {
        const n = k ? 9 : 13, r = k ? 1.0 : 1.65;
        for (let i = 0; i < n; i++) g.in(0, 0, 0, (i / n) * TAU, () => glyph(g, ((i * 7 + k * 3 + 1) % 9) + (i % 3) * 12, 0, 0, r, k ? 0.4 : 0.5, k ? RCOOL : RGLOW, 0.7));
      }, (t, dt, m) => {
        moverGain(m, 0.75 + S.k * 0.4);
        m4.compose([0, 0, 0], [0.55 + k * 0.5, S.a * (k ? -0.05 : 0.04) + k * 2, 0], 1, A); m4.compose([0, 0, 0], [0, S.a * (k ? -0.16 : 0.12), 0], 1, B);
        m4.multiply(A, B, M); return out;
      }, { pad: 2.5 });
    }
    // heart: a slowly turning keystone
    const o3 = { ry: 0, y: 0, rx: 0 };
    R.mover(0, Y + 0.1, 0, 0, (g) => {
      g.m(c2('granite')); g.lathe([[0, -0.6], [0.2, -0.3], [0.24, 0], [0.2, 0.3], [0, 0.6]], { seg: 6, flat: true });
      for (let i = 0; i < 6; i++) { const a = ((i + 0.5) / 6) * TAU; g.in(0, 0, 0, a + HP, () => { g.m(c2('rglow')).c(mul(RGLOW, 0.8)); runeStrokes(g, 24 + i, 0, 0, 0.2, 0.02, 0.215); }); }
      g.c(1).m(c2('bronze')); g.torus(0, 0, 0, 0.36, 0.015, 24, 4);
    }, (t) => { o3.ry = S.a * 0.3; o3.y = Math.sin(t * 0.8) * 0.08; return o3; }, { pad: 1.5 });

    const halo = R.sprite('halo', 0, Y, 0, 3.2, 1, { i: 0.07, color: RGLOW, always: true });
    const core = R.sprite('halo', 0, Y + 0.1, 0, 0.9, 1, { i: 0.18, color: RGLOW, always: true });
    const sp = R.sprite('sparkle', 0, Y - 0.4, 0, 2.2, 1, { i: 0.2, color: RGLOW, always: true });
    const L1 = R.light(0, Y - 1.0, 0, { i: 12, r: 10, color: [1, 0.62, 0.32], mode: 'always', flicker: 0.03, size: 1.2, vol: 0.2 });
    const L2 = R.light(0, 1.4, 0, { i: 2.5, r: 5, color: RGLOW, mode: 'always', flicker: 0.05, size: 1.5 });
    const b1 = L1.i, b2 = L2.i;
    R.glow(0, 0.05, 0, CR * 1.1, [0, 1, 0], RGLOW, 0.03, { always: true });
    R.emit(0, 0.3, 0, { rate: 7, radius: CR * 0.8, velocity: [0, 0.45, 0], speed: 0.1, life: 7, size: 0.018, sizeEnd: 0.005, color: [1, 0.7, 0.35], alpha: 0.8, alphaEnd: 0, intensity: 1.5, turbulence: 0.3, shape: 'glow', fadeIn: 1.5 });

    const c = R.W3(0, 1.5, 0);
    R.update((dt) => {
      if (S.on) { S.hold += dt; if (S.hold > 14) S.on = 0; }
      S.k = follow(S.k, S.on, dt, S.on ? 1.8 : 0.8); if (S.k < 0.002 && !S.on) S.k = 0;
      S.a += dt * (1 + S.k * 5);
      ART.set(12, c[0]); ART.set(13, c[1]); ART.set(14, c[2]); ART.set(1, S.k * 0.4);
      L1.i = b1 * (1 + S.k * 0.5); L2.i = b2 * (1 + S.k * 1.2);
      spriteI(R.W, halo, 0.07 + S.k * 0.06); spriteI(R.W, core, 0.18 + S.k * 0.25); spriteI(R.W, sp, 0.2 + S.k * 0.5);
    });
  });
  // reading lectern at the rim controls the ring
  R.at(CX - 2.55, 0, CZ - 2.35, -HP - 0.75, () => {
    R.post(0, 0, 0.32, 1.2, { walk: false });
    R.geo((g) => {
      g.m(c2('rtrim')); g.lathe([[0.34, 0], [0.34, 0.1], [0.24, 0.16], [0.16, 0.3], [0.14, 0.85], [0.24, 1.0], [0.26, 1.04]], { seg: 8, flat: true });
      friezeRing(g, 0.158, 0.45, 0.14, 0, 0.8, false, 16);
      g.in(0, 1.1, 0, [0.4, 0, 0], () => { g.m(c2('rtrim')); g.bb(0, 0, 0, 0.7, 0.07, 0.52, 0.015); g.m(c2('bronze')); g.bb(0, 0.05, 0.25, 0.7, 0.05, 0.03, 0.008); g.in(0, 0.035, 0, 0, () => openTome(g, 1.1, [SCRIPT.b, SCRIPT.a])); });
    });
    const fx = fxAt(R, 0, 1.3, 0), fx2 = fxAt(R, 0, 3.5, -3.45);
    const lines = [['你念出第一个音节。符文环骤然加速，满室铭文依次亮起。', 'You speak the first syllable. The ring quickens and every inscription in the hall wakes in turn.'], ['石上的古文字低声回应：“言语即束缚，束缚即言语。”', 'The old letters answer in a murmur: "The word is the binding, and the binding is the word."'], ['“ehwaz，伙伴；eihwaz，防御。”这一次你没有念错。', '"Ehwaz, partnership. Eihwaz, defence." This time you read them correctly.']];
    const go = () => {
      S.on = S.on ? 0 : 1; S.hold = 0;
      if (S.on) { fx.sound('magic_cast', 0.5); fx2.sound('stair_grind', 0.35); fx2.sound('magic_chime', 0.5); fx2.burst('magic', RGLOW, 1.5); fx.say(...lines[(S.n = (S.n ?? -1) + 1) % lines.length], 5); }
      else fx.sound('page', 0.5);
    };
    R.use(0, 1.2, 0, () => (S.on ? '平息符文 Still the runes' : '唤醒符文 Awaken the runes'), go, { id: 'ring', r: 0.6, state: S, actions: { hit: () => go() } });
  });
}

// ------------------------------------------------------------------ set pieces
const READINGS = [
  ['蛇形铭带上刻着：“立此石者，愿其名不被风雨磨去。”', 'The serpent band reads: "Who raised this stone wished that wind and rain would not wear the name away."'],
  ['“守护”与“归途”两个符文缠在一起，像一个未完成的誓言。', 'The runes for "guarding" and "homecoming" are knotted together like an unfinished oath.'],
  ['八臂符杖之下是一串星辰的名字，其中一行仍在微微发光。', 'Beneath the eight-armed stave runs a list of star names. One line still glows faintly.'],
  ['世界树的每根枝条都挂着一个词。最古老的那个词，字典里查不到。', 'A word hangs from every branch of the world tree. The oldest is in no dictionary.'],
];
function standingStone(R, x, z, yaw, w, h, k, o = {}) {
  const d = w * 0.5;
  R.at(x, o.y || 0, z, yaw, () => {
    R.solid(0, 0, w * 1.05, d + 0.25, h);
    R.geo((g) => { if (o.bed !== false) stoneBed(g, w * 1.7, d + 1.0, k * 3 + 1); g.in(0, o.bed !== false ? 0.05 : 0, 0, [0, 0, (o.tilt || 0)], () => runeStone(g, w, h, d, k, o)); });
    if (o.light) R.light(0.6, h + 0.8, 2.0, { i: o.light, r: o.r || 7, color: o.cool ? [0.7, 0.82, 0.9] : [1, 0.68, 0.42], mode: 'always', flicker: 0.04, dir: [-0.2, -0.75, -0.65], angle: 40, vol: 0.05 });
    if (o.read) { const fx = fxAt(R, 0, h * 0.5, 0.4); R.use(0, 1.4, d / 2 + 0.2, '解读符文石 Read the rune stone', () => { fx.sound('magic_chime', 0.3); fx.burst('sparkle', o.cool ? RCOOL : RGLOW, 0.6); fx.say(...READINGS[k % 4], 6); }, { id: 'stone' + k + x.toFixed(1), r: 0.8 }); }
  });
}
/** Recess holding a rune stone. */
function stoneNiche(R, k, o = {}) {
  const w = 2.0, h = 4.0, d = 0.75;
  R.solid(0, d / 2, w + 0.7, d, 4);
  R.geo((g) => { recess(g, w, h, d); g.in(0, 0, 0.36, 0, () => { runeStone(g, 1.35, 3.1, 0.55, k, { glow: 0.8, ...o }); for (let i = 0; i < 6; i++) boulder(g, (i - 2.5) * 0.32, 0.02, 0.22 + (i % 2) * 0.08, 0.16, 0.12 + (i % 3) * 0.04, 0.13, i + k, c2('granite'), 6); }); frieze(g, -1.2, 1.2, h + 0.12, 0.24, d + 0.005, 3, 0.5); });
  R.light(0, 3.6, 2.0, { i: o.light || 5, r: 6, color: o.cool ? [0.7, 0.82, 0.9] : LAMP, dir: [0, -0.6, -0.8], angle: 45, flicker: 0.03, vol: 0.05 });
}
/** Wall of tablets on stone ledges inside a recess. */
function tabletWall(R, k) {
  const w = 2.4, h = 4.2, d = 0.5;
  R.solid(0, d / 2, w + 0.7, d, 4);
  R.geo((g, r) => {
    recess(g, w, h, d, { y0: 0.7, shape: 'tudor' });
    for (let j = 0; j < 4; j++) {
      const y = 0.7 + j * 0.78, span = j === 3 ? 1.7 : 2.2;
      if (j) { g.m(c2('rtrim')); g.bmm(-span / 2 - 0.1, y - 0.07, 0.05, span / 2 + 0.1, y, 0.4, 0.015); }
      let x = -span / 2 + 0.05, i = 0;
      while (x < span / 2 - 0.3) {
        const tw = Math.min(0.32 + r() * 0.25, span / 2 - x - 0.03), th = 0.4 + r() * 0.25, q = k * 13 + j * 5 + i++;
        g.in(x + tw / 2, y, 0.3, [-0.16, jit(r, 0.08), 0], () => tablet(g, tw, th, 0.06, q, { clay: q % 3 === 0, glow: q % 4 === 0 ? 0.9 : 0.15, shape: ['arch', 'rect', 'broken'][q % 3], n: q % 5 === 0 ? 1 : 2 }));
        x += tw + 0.06;
      }
    }
  });
  R.light(0, 3.4, 2.4, { i: 5, r: 6, color: LAMP, dir: [0, -0.4, -1], angle: 45, flicker: 0.03, vol: 0.05 });
}
/** Tall archive of scrolls in a timber case. */
function archive(R, w, h = 4.2) {
  R.solid(0, 0.28, w, 0.56, h);
  R.geo((g) => {
    const W = c2('rwood');
    sideboard(g, -w / 2, w / 2, 0.85, 0.55, { wood: W, drawers: true });
    scrollRack(g, -w / 2 + 0.05, w / 2 - 0.05, 0.87, h, 0.44);
    g.m(W);
    for (const s of [-1, 1]) { g.bmm(s * w / 2 - 0.07, 0.85, 0, s * w / 2 + 0.07, h, 0.5, 0.012); finial(g, s * w / 2, h + 0.28, 0.42, 0.3, 0.05); }
    g.bmm(-w / 2 - 0.08, h, 0, w / 2 + 0.08, h + 0.16, 0.5, 0.015); wrapMould(g, w / 2 + 0.08, 0, 0.5, h + 0.12, 'cornice', 0.1, 0.16); g.bx(-w / 2 - 0.08, h + 0.16, 0, w / 2 + 0.08, h + 0.28, 0.5, 'y');
    // library ladder
    if (w > 2.5) { g.m(c2('rwoodtop')); for (const s of [-1, 1]) g.bar([0.6 + s * 0.22, 0, 1.15], [0.6 + s * 0.22, 3.2, 0.5], 0.045, 0.06); for (let y = 0.3; y < 3.1; y += 0.32) g.rod([0.38, y, lerp(1.15, 0.5, y / 3.2)], [0.82, y, lerp(1.15, 0.5, y / 3.2)], 0.016, 0.016, 5); }
  });
}
/** Rubbing pinned to a board. */
function rubbingBoard(g, x, y, k, w = 0.9) {
  g.in(x, y, 0, 0, () => {
    g.m(c2('rwood')); g.bb(0, 0, 0.03, w + 0.16, w * 2 + 0.16, 0.06, 0.012);
    g.m(c2('paper')); g.surf(3, 6, (u, v) => [(u - 0.5) * w, (v - 0.5) * w * 2, 0.065 + (1 - v) * (1 - v) * 0.03 * Math.abs(u - 0.3)], { facing: [0, 0, 1], uv: (u, v) => auv(k ? RUB.b : RUB.a, u, v) });
    g.m(c2('bronze')); for (const s of [-1, 1]) g.ball(s * (w / 2 - 0.05), w - 0.05, 0.075, 0.018, 5);
  });
}
/** Long scrolls hung high in the lunettes. */
function highScroll(g, x, y, w, h, k) {
  g.in(x, y, 0.25, 0, () => { hangScroll(g, w, h, k, { tint: 0.6 }); g.m('rope'); g.tube([[-w * 0.4, 0, 0], [0, 0.6, -0.24], [w * 0.4, 0, 0]], 0.01, { seg: 3 }); g.m(c2('iron')); g.ball(0, 0.6, -0.22, 0.04, 6); });
}
function slateBoard(g, x, y, w, h) {
  g.m(c2('rwood')); g.bmm(x - w / 2 - 0.1, y - 0.1, 0.02, x + w / 2 + 0.1, y + h + 0.1, 0.1, 0.015); frame(g, x - w / 2, y, x + w / 2, y + h, 0.1, 0.12, 0.06);
  g.m(c2('board')); artV(g, 'rboard', x - w / 2, y, x + w / 2, y + h, 0.105);
  g.m(c2('rwoodtop')); g.bmm(x - w / 2 - 0.1, y - 0.16, 0.05, x + w / 2 + 0.1, y - 0.11, 0.26, 0.01);
  g.m(c2('chalk')); for (let i = 0; i < 5; i++) g.rod([x - 1 + i * 0.45, y - 0.1, 0.18], [x - 0.92 + i * 0.45, y - 0.1, 0.2], 0.009, 0.009, 5);
}

// ------------------------------------------------------------------ build
function build(R) {
  if (!R.dry) ART.need('rune');
  const rnd = R.sub('layout');
  const door = R.doors[0] || { x: -7.14, z: Z0, w: 1.6, h: 2.9 };
  const south = (x, fn) => R.at(x, 0, Z0, 0, fn), north = (x, fn) => R.at(x, 0, Z1, PI, fn), east = (z, fn) => R.at(X1, 0, z, -HP, fn), west = (z, fn) => R.at(X0, 0, z, HP, fn);
  const wins = R.windows.map((w) => ({ w, o: winOut(R, w) }));

  // ================================================================ shell
  for (let i = 1; i < BAYS.length - 1; i++) for (const s of [-1, 1]) R.solid(BAYS[i], CZ + s * (HW - 0.2), 0.8, 0.4, 5, 0, { shadow: false });
  R.geo((g) => {
    for (let i = 0; i < MID.length; i++) vaultBay(g, BAYS[i], Z0, BAYS[i + 1], Z1, YS, RISE, { web: c2('rvault'), rib: c2('rtrim'), pointed: PT, edges: i === 0 ? 'xzZ' : i === MID.length - 1 ? 'XzZ' : 'zZ', tierceron: true, ridge: true, bossMat: c2('bronze'), n: 7, rw: 0.26, dome: 0.05 });
    vault(g);
    for (let i = 1; i < BAYS.length - 1; i++) { g.in(BAYS[i], 0, Z0, 0, () => pier(g)); g.in(BAYS[i], 0, Z1, PI, () => pier(g)); }
    for (const [x, z, a] of [[X0, Z0, PI / 4], [X1, Z0, -PI / 4], [X1, Z1, PI + PI / 4], [X0, Z1, PI - PI / 4]]) g.in(x, 0, z, a, () => { g.m(c2('rtrim')); wallShaft(g, 0, 0, YS, 0.25, { triple: true }); });
    // floor: inlaid border and a processional band
    g.m(c2('slateb'));
    for (const s of [-1, 1]) { g.hrect(X0 + 1.0, CZ + s * 4.9 - 0.15, DX, CZ + s * 4.9 + 0.15, 0.004); }
    g.hrect(X0 + 1.0, CZ - 5.05, X0 + 1.3, CZ + 5.05, 0.005);
    g.hrect(-9.5, CZ - 0.55, CX - CR - 0.2, CZ + 0.55, 0.005);
    g.in(-9.4, 0.008, CZ, [-HP, 0, 0], () => frieze(g, 0, CX - CR - 0.3 + 9.4, -0.3, 0.6, 0, 1, 0.3, 0.5));
    g.m(c2('bronze')).c(0.8); for (const s of [-1, 1]) g.hrect(-9.5, CZ + s * 0.55 - 0.025, CX - CR - 0.2, CZ + s * 0.55 + 0.025, 0.009); g.c(1);
  });

  // windows
  for (const { w, o } of wins) R.onWall(w, () => {
    R.geo((g) => {
      g.m(c2('rtrim'));
      const pts = shift(opening(o.shape, o.w + 0.3, o.h + 0.15, 10, (o.h + 0.15) * 0.55), 0, o.sill);
      g.archMould(pts, 'archivolt', 0.24, 0.14, 0);
      for (const s of [-1, 1]) column(g, s * (o.w / 2 + 0.27), o.sill, 0.14, 0.06, Math.max(1, o.spring - 0.1), { seg: 8, leaves: false, base: 0.2, cap: 0.2 });
      g.bmm(-o.w / 2 - 0.45, o.sill - 0.16, 0, o.w / 2 + 0.45, o.sill, 0.32, 0.025);
      // stone bench beneath
      g.bmm(-o.w / 2 - 0.2, 0, 0, o.w / 2 + 0.2, 0.45, 0.5, 0.03, { skip: 'y' });
      frieze(g, -o.w / 2, o.w / 2, 0.62, 0.26, 0.01, 2, 0, 0.9);
    });
    R.solid(0, 0.25, o.w + 0.4, 0.5, 0.45);
    R.prop('c2_rstack', -0.6, 0.45, 0.26, 0.2); R.prop('c2_rpile', 0.5, 0.45, 0.26, 0.1);
    R.light(0, 4.5, 1.8, { mode: 'day', i: 14, r: 11, size: 2, flicker: 0, vol: 0.08 });
    if (!R.dry) R.fx.shaft([0, 4.6, 0], [o.w * 0.4, 0, 0], [0, 2.6, 0], [-2, -4.4, 7], { out: [0, -1], a: 0.18, layers: 4 });
  });
  for (const x of [MID[1], MID[5]]) R.light(x, 6.5, Z1 - 0.8, { mode: 'night', i: 16, r: 13, color: MOON, size: 1.2, flicker: 0, dir: [0.15, -0.8, -0.6], angle: 38, vol: 0.3 });

  // door
  R.at(door.x, 0, door.z, 0, () => {
    R.geo((g) => {
      g.m(c2('rtrim'));
      g.archMould(opening('pointed', door.w + 0.5, door.h + 0.3, 10, 0.95), 'archivolt', 0.3, 0.18, 0);
      for (const s of [-1, 1]) { g.blk(s * (door.w / 2 + 0.42), 0, 0.14, 0.44, 0.5, 0.3, 0.02, { skip: 'y' }); }
      g.bmm(-1.2, 3.75, 0, 1.2, 4.25, 0.12, 0.02); frieze(g, -1.1, 1.1, 3.84, 0.32, 0.125, 0, 0.6);
      g.in(0, 4.5, 0.06, 0, () => tablet(g, 1.3, 1.5, 0.1, 1, { n: 1, layer: 'tablet_b', glow: 0.6, shape: 'arch' }));
    });
    for (const s of [-1, 1]) wallSconce(R, s * 1.55, 2.6, 0, { n: 1, mat: c2('iron'), light: s > 0 ? 9 : 0, r: 8 });
  });

  // ================================================================ the circle
  greatRing(R);

  // ================================================================ teaching end
  R.floor(DX, Z0, X1, Z1, DH, { th: DH });
  R.ramp([DX - 1.05, 0, CZ], [DX, DH, CZ], 5.0);
  R.geo((g) => {
    g.m(c2('rstone')); g.bx(DX, 0, Z0, X1, DH - 0.06, Z1, 'yY');
    g.m(c2('rtrim')); g.bmm(DX - 0.05, DH - 0.1, Z0, X1, DH - 0.005, Z1, 0.02);
    g.m('flags_dark'); g.hrect(DX, Z0, X1, Z1, DH);
    steps(g, [DX - 1.05, 0, CZ], [DX - 0.02, DH, CZ], 5.0, { mat: c2('rtrim'), solid: true, rise: 0.18 });
    g.in(DX, 0, CZ, -HP, () => { for (const s of [-1, 1]) frieze(g, s < 0 ? -HW + 0.3 : 2.9, s < 0 ? -2.9 : HW - 0.3, 0.08, 0.3, 0.01, 1, 0.5); });
    g.m(c2('rtrim')); for (const s of [-1, 1]) g.bmm(DX - 1.1, 0, CZ + s * 2.5, DX, DH + 0.1, CZ + s * 2.85, 0.03, { skip: 'y' });
  });
  for (const s of [-1, 1]) R.solid(DX - 0.55, CZ + s * 2.68, 1.1, 0.35, 0.7, 0, { walk: false });

  east(CZ, () => {
    // monumental apse for the master stone
    R.solid(0, 0.5, 5.6, 1.0, 6, 0, { shadow: false });
    R.geo((g) => {
      const w = 4.4, h = 7.0, d = 1.0, ow = 5.6, pts = shift(opening('gothic', w, h, 12, 2.8), 0, DH);
      g.m(c2('rstone'));
      g.wallHole(-ow / 2, ow / 2, DH, DH + h + 0.5, pts, d);
      for (const s of [-1, 1]) g.face([s * ow / 2, DH, 0], [s * ow / 2, DH, d], [s * ow / 2, DH + h + 0.5, d], [s * ow / 2, DH + h + 0.5, 0], [s, 0, 0]);
      g.m(c2('rtrim')); g.reveal(pts, d, 0.08, { aoIn: 0.5 });
      g.archMould(pts, 'archivolt', 0.4, 0.2, d);
      g.m(c2('slateb')).c(0.7); g.fill(pts, 0.08); g.c(1);
      carvePen(g, 'circle', 0.5, 0.8); artDiscV(g, 'circle', 0, DH + 5.0, 0.1, 1.75, 56); g.c(1);
      g.m(c2('bronze')); g.in(0, DH + 5.0, 0.08, 0, () => ringZ(g, 1.74, 1.86, 0, 0.1, 56, 0.03));
      // inscribed archivolt band
      const band = shift(opening('gothic', w + 0.9, h + 0.45, 12, 3.2), 0, DH);
      carvePen(g, 'frieze', 0.6);
      let acc = 0; const b0 = g.vcount, outer = shift(opening('gothic', w + 1.5, h + 0.75, 12, 3.5), 0, DH);
      if (outer.length === band.length) {
        for (let i = 0; i < band.length; i++) { if (i) acc += Math.hypot(band[i][0] - band[i - 1][0], band[i][1] - band[i - 1][1]); g.vertex(band[i][0], band[i][1], d + 0.01, 0, 0, 1, acc / 1.2, 0.754); g.vertex(outer[i][0], outer[i][1], d + 0.01, 0, 0, 1, acc / 1.2, 0.996); }
        for (let i = 0; i < band.length - 1; i++) { const q = b0 + i * 2; g.quadIdx(q, q + 2, q + 3, q + 1); }
      }
      g.c(1);
      g.m(c2('rtrim'));
      for (const s of [-1, 1]) { column(g, s * (ow / 2 + 0.25), DH, 0.5, 0.2, 5.2, { cluster: true, seg: 12 }); g.blk(s * (ow / 2 + 0.25), DH + 5.2, 0.5, 0.7, 0.15, 0.7, 0.02); g.lathe([[0.3, 0], [0.22, 0.3], [0.05, 1.3], [0, 1.4]], { x: s * (ow / 2 + 0.25), y: DH + 5.35, z: 0.5, seg: 4, flat: true, phase: PI / 4 }); }
      // plinth of the master stone
      g.bmm(-1.6, DH, 0.1, 1.6, DH + 0.35, 1.5, 0.03, { skip: 'y' }); g.bmm(-1.4, DH + 0.35, 0.1, 1.4, DH + 0.6, 1.3, 0.03);
      frieze(g, -1.5, 1.5, DH + 0.06, 0.24, 1.505, 0, 0.7);
    });
    for (const s of [-1, 1]) R.post(s * 3.05, 0.5, 0.35, 5, { shadow: false });
    R.solid(0, 1.25, 3.2, 0.5, 1.2, 0, { walk: false, shadow: false });
    R.geo((g) => g.in(0, DH + 0.55, 0.72, 0, () => runeStone(g, 2.4, 5.2, 0.9, 3, { glow: 1, seed: 5 })));
    const fx = fxAt(R, 0, 3, 1.4);
    R.use(0, 2.0, 1.5, '解读巨石 Read the great stone', () => { fx.sound('magic_chime', 0.4); fx.burst('sparkle', RGLOW, 1.2); fx.say(...READINGS[3], 6); }, { id: 'greatstone', r: 1.2 });
    R.light(0, 6.5, 4.5, { i: 10, r: 10, color: LAMP, dir: [0, -0.6, -1], angle: 32, flicker: 0.03, vol: 0.05 });
    R.light(0, 2.2, 2.6, { i: 3, r: 6, color: RGLOW, mode: 'always', flicker: 0.05 });
    // flanking walls
    R.geo((g) => {
      slateBoard(g, -4.65, DH + 1.25, 2.3, 1.15);
      chart(g, 4.6, DH + 2.2, 1.9, 1.9, 'rchart', { wood: c2('rwood') });
      for (const s of [-1, 1]) { highScroll(g, s * 4.1, 7.3, 0.8, 2.6, s > 0 ? 1 : 0); highScroll(g, s * 5.25, 6.6, 0.7, 2.0, s > 0 ? 2 : 3); }
    });
  });
  // master's desk, set to one side so the stone stays in view
  R.at(12.15, DH, CZ - 4.15, -HP + 0.2, () => {
    R.solid(0, 0, 2.1, 1.0, 0.85, 0, { walk: false });
    R.geo((g) => {
      sternDesk(g, 2.1, 1.0, { wood: c2('rwood'), inlay: 'leather_brown' });
      g.in(0, 0, -0.9, 0.1, () => masterChair(g, { wood: c2('rwood'), up: 'leather', tint: [0.3, 0.14, 0.07], h: 1.7 }));
      g.in(0, 0.823, -0.15, PI, () => openTome(g, 1.1, [SCRIPT.d, SCRIPT.c]));
      quill(g, -0.45, 0.823, -0.2, 1);
      // a scroll spilling over the front edge
      g.m(c2('paper2'));
      const path = [[-0.1, 0.83], [0.2, 0.83], [0.5, 0.83], [0.56, 0.8], [0.57, 0.6], [0.58, 0.35]];
      for (let i = 0; i < path.length - 1; i++) { const [za, ya] = path[i], [zb, yb] = path[i + 1], v0 = 1 - i / 5, v1 = 1 - (i + 1) / 5, n = i < 2 ? [0, 1, 0] : [0, 0.3, 1]; g.face([0.5, yb, zb], [0.85, yb, zb], [0.85, ya, za], [0.5, ya, za], n, [auv(SCRIPT.a, 0, v1), auv(SCRIPT.a, 1, v1), auv(SCRIPT.a, 1, v0), auv(SCRIPT.a, 0, v0)]); }
      g.in(0.675, 0.823, -0.12, 0, () => scroll(g, 0.36, 0.03, 0));
    });
    R.seat(0, -0.9, 0, 'chair', { height: 0.52, teacher: true });
    R.prop('c2_rprop', -0.6, 0.823, 0.25, PI + 0.3);
    R.prop('c2_rmag', 0.3, 0.823, 0.3, PI - 0.6);
    R.movable('c2_rtome', -0.8, 0.823, -0.2, 0.3);
    candelabra(R, 0.0, 0.823, 0.33, 0, { light: 6, r: 7 });
  });
  R.spawn(DX + 0.6, CZ + 1.2, -HP, { teacher: true, y: DH });
  R.at(12.4, DH, CZ + 4.3, -HP - 0.25, () => {
    R.solid(0, 0, 2.0, 0.9, 0.85, 0, { walk: false });
    R.geo((g) => { oakTable(g, 2.0, 0.9, 0.85, { wood: c2('rwoodtop') }); g.in(-0.5, 0.85, 0, 0.2, () => openScroll(g, 0.4, 0.55, 3, { r: 0.03 })); });
    R.prop('c2_rstack', 0.65, 0.85, -0.15, 0.3); R.prop('c2_rtiles', 0.15, 0.85, 0.15, 0.2);
    R.movable('c2_rtab3', 0.2, 0.85, -0.2, 0.5); R.movable('c2_rscroll', 0.7, 0.85, 0.28, 0.2);
    pillarCandles(R, -0.05, 0.85, -0.28, { light: 4, dish: c2('bronze') });
  });
  fireBowl(R, DX + 0.4, CZ - 2.75, { y: DH, light: 10 }); fireBowl(R, DX + 0.4, CZ + 2.75, { y: DH, light: false });

  // ================================================================ translation desks
  let n = 0;
  for (let i = 0; i < 5; i++) for (const side of [-1, 1]) {
    const x = -5.3 + i * 1.95, z = CZ + side * 2.45, yaw = HP + side * (0.06 + i * 0.035);
    R.at(x, 0, z, yaw, () => {
      R.prop('c2_rdesk', 0, 0, 0, 0);
      for (let k = -1; k <= 1; k++) {
        const px = k * 0.88;
        R.prop('c2_rstool', px + jit(rnd, 0.05), 0, -0.78 - rnd() * 0.1, jit(rnd, 0.25));
        if (!R.dry) R.fx.blob(px, 0, -0.8, 0.32, 0.35);
        R.prop('c2_rwork' + ((n * 3 + i) % 4), px, slopeY(-0.12), -0.12, 0);
        if (k !== 0 || (i + (side > 0 ? 1 : 0)) % 2) R.prop('c2_rshelf' + ((n + (k > 0 ? 1 : 0)) % 3), px, RDESK.top, 0.25, 0);
        if (rnd() < 0.5) R.prop('c2_quill', px + 0.4, RDESK.top, 0.2, rnd() * 6);
        if (rnd() < 0.28) R.prop(rnd() < 0.5 ? 'c2_satchel' : 'c2_satchel2', px + 0.42, 0, -0.75, HP + jit(rnd, 0.5));
        if (rnd() < 0.4) R.prop('book', px + jit(rnd, 0.2), 0.633, 0.1, jit(rnd, 0.4), { tint: rnd.pick(RLEATHER) });
        n++;
      }
      if ((i + (side > 0 ? 1 : 0)) % 2 === 0) {
        pillarCandles(R, 0.05, RDESK.top, 0.26, { s: 0.75, dish: c2('bronze'), light: 2.6, r: 5 });
        R.movable(i % 4 ? 'c2_rtab' : 'c2_rtab2', -0.28, RDESK.top, 0.26, HP + 0.1, { s: 0.8 });
      } else if (i % 2) R.movable('c2_rtome', side * 1.0, 0, -1.25, rnd() * 3);
    });
  }

  // ================================================================ south wall bays
  // bay 0 archive, 1 door, 2 tablets, 3 stone, 4 board, 5 stone, 6 shelves
  south(MID[0], () => { archive(R, 3.4, 4.3); R.geo((g) => { highScroll(g, -0.8, 7.9, 0.9, 2.6, 0); highScroll(g, 0.8, 7.9, 0.9, 2.2, 2); }); });
  south(MID[2], () => { tabletWall(R, 1); R.geo((g) => highScroll(g, 0, 8.3, 1.1, 2.8, 1)); });
  south(MID[3], () => { stoneNiche(R, 0); R.geo((g) => highScroll(g, 0, 8.3, 1.1, 3.0, 3)); });
  south(MID[4], () => {
    R.geo((g) => { dado(g, -1.45, 1.45); slateBoard(g, 0, 1.75, 2.6, 1.3); chart(g, 0, 4.6, 1.8, 1.8, 'rchart', { wood: c2('rwood') }); highScroll(g, 0, 8.5, 1.0, 2.2, 2); });
    R.at(0, 0, 0.5, 0, () => { R.solid(0, 0, 2.2, 0.6, 0.85); R.geo((g) => oakTable(g, 2.2, 0.6, 0.82, { wood: c2('rwoodtop') })); R.prop('c2_rdict', -0.5, 0.82, 0, 0.1); R.prop('c2_rpile', 0.6, 0.82, 0, 0); R.movable('c2_rtab2', 0.1, 0.82, 0.05, 0.4); });
    R.light(0, 3.6, 2.4, { i: 5, r: 6, color: LAMP, dir: [0, -0.3, -1], angle: 50, flicker: 0.03, vol: 0.05 });
  });
  south(MID[5], () => { stoneNiche(R, 1, { cool: true }); R.geo((g) => highScroll(g, 0, 8.3, 1.1, 3.0, 0)); });

  // ================================================================ north wall bays
  north(MID[0], () => {
    R.solid(0, 0.3, 3.6, 0.6, 4);
    R.geo((g) => { bookPress(g, -1.8, 1.8, 4.3, { wood: c2('rwood'), bay: 1.2, cols: RLEATHER, tex: 'books_dark' }); highScroll(g, -0.8, 7.9, 0.9, 2.4, 3); highScroll(g, 0.8, 7.9, 0.9, 2.7, 1); });
  });
  north(MID[2], () => {
    R.geo((g) => { dado(g, -1.45, 1.45); rubbingBoard(g, -0.62, 2.85, 0, 0.95); rubbingBoard(g, 0.62, 2.85, 1, 0.95); g.in(0, 4.3, 0.06, 0, () => tablet(g, 1.6, 1.6, 0.1, 0, { n: 1, layer: 'tablet', glow: 0.6 })); highScroll(g, 0, 8.5, 1.0, 2.0, 0); });
    R.light(0, 3.8, 2.4, { i: 5, r: 6, color: LAMP, dir: [0, -0.3, -1], angle: 50, flicker: 0.03, vol: 0.05 });
  });
  north(MID[4], () => { tabletWall(R, 4); R.geo((g) => highScroll(g, 0, 8.3, 1.1, 2.8, 2)); });
  // end bays beside the dais
  for (const [f, k] of [[south, 0], [north, 1]]) f(MID[6] + 0.3, () => R.at(0, DH, 0, 0, () => {
    R.geo((g) => { g.in(0, 1.6, 0.07, 0, () => tablet(g, 1.8, 2.2, 0.12, k, { n: 1, glow: 0.6, shape: 'arch' })); g.m(c2('rtrim')); g.archMould(shift(opening('round', 1.84, 2.22, 8), 0, 1.6), 'archivoltS', 0.14, 0.16, 0); g.bmm(-1.1, 1.42, 0, 1.1, 1.6, 0.3, 0.02); highScroll(g, 0, 7.6, 1.0, 2.8, k + 1); });
  }));

  // ================================================================ back: grove of stones
  west(CZ, () => {
    R.geo((g) => {
      dado(g, -HW + 0.5, HW - 0.5);
      // great carved roundel
      g.in(0, 5.6, 0, 0, () => {
        g.m(c2('rtrim')); zAxis(g, 0, 0, 0, () => g.lathe([[2.3, 0], [2.3, 0.15], [2.15, 0.25], [2.0, 0.25], [1.95, 0.1]], { seg: 56 }));
        carvePen(g, 'circle', 0.7); artDiscV(g, 'circle', 0, 0, 0.11, 1.97, 56); g.c(1);
        g.m(c2('bronze')); ringZ(g, 1.93, 2.0, 0.1, 0.16, 56);
      });
      for (const s of [-1, 1]) {
        g.in(s * 3.9, 1.8, 0.08, 0, () => tablet(g, 1.7, 2.4, 0.14, s > 0 ? 1 : 0, { n: 1, glow: 0.55, shape: 'arch' }));
        g.m(c2('rtrim')); g.archMould(shift(opening('round', 1.74, 2.42, 8), s * 3.9, 1.8), 'archivoltS', 0.14, 0.16, 0); g.bmm(s * 3.9 - 1.05, 1.62, 0, s * 3.9 + 1.05, 1.8, 0.3, 0.02);
        highScroll(g, s * 3.9, 7.4, 0.9, 2.5, s > 0 ? 2 : 0);
      }
    });
    R.light(0, 4.5, 4.5, { i: 8, r: 9, color: LAMP, dir: [0, 0.25, -1], angle: 40, flicker: 0.03, vol: 0.05 });
  });
  standingStone(R, -12.3, CZ, HP, 1.5, 3.3, 2, { read: true, light: 7, glow: 0.8 });
  standingStone(R, -11.2, CZ - 3.0, HP - 0.6, 1.25, 2.7, 1, { read: true, tilt: 0.03, both: true, glow: 0.7 });
  standingStone(R, -11.2, CZ + 3.0, HP + 0.6, 1.3, 2.9, 0, { read: true, tilt: -0.03, both: true, cool: true, light: 4, glow: 0.6 });
  // rubbing in progress on an easel, and a copyist's table
  R.at(-9.3, 0, CZ + 3.3, -0.5, () => {
    R.solid(0, 0, 1.0, 0.6, 1.8, 0, { walk: false });
    R.geo((g) => { g.m(c2('rwoodtop')); for (const s of [-1, 1]) g.bar([s * 0.45, 0, 0.15], [s * 0.1, 2.3, -0.1], 0.05, 0.04); g.bar([0, 0, -0.6], [0, 2.0, -0.1], 0.04, 0.04); g.bb(0, 0.75, 0.12, 0.9, 0.04, 0.12); g.in(0, 0.77, 0.1, [-0.11, 0, 0], () => rubbingBoard(g, 0, 0.72, 0, 0.66)); });
  });
  R.at(-9.4, 0, CZ - 3.2, 0.3, () => {
    R.solid(0, 0, 1.8, 0.9, 0.9);
    R.geo((g) => {
      oakTable(g, 1.8, 0.9, 0.88, { wood: c2('rwoodtop') });
      g.in(-0.35, 0.88, 0, 0.15, () => flatTablet(g, 0.6, 0.6, 0.1, 6, { glow: 0.3, shape: 'broken' }));
      for (let i = 0; i < 10; i++) boulder(g, -0.35 + jit(g.R, 0.45), 0.88, jit(g.R, 0.38), 0.025, 0.015, 0.02, i, c2('rtrim'), 5);
    });
    R.prop('c2_rtools', 0.3, 0.88, 0.15, 0.4); R.prop('c2_ropen2', 0.55, 0.88, -0.1, 0.3, { s: 0.8 });
    R.movable('c2_rtab', 0.15, 0.88, -0.25, 1.2);
    pillarCandles(R, 0.75, 0.88, 0.3, { light: 5, r: 6, dish: c2('bronze') });
  });
  R.prop('c2_rjar', -13.3, 0, CZ - 4.6, 0.4); R.prop('c2_rbasket', -13.4, 0, CZ + 2.2, 1); R.prop('c2_rjar', -13.2, 0, CZ + 4.7, 2);
  R.prop('c2_rbasket', -4.4, 0, Z1 - 0.4, 0.5);
  R.movable('c2_rstool', -8.6, 0, CZ - 1.9, 0.8);
  R.breakable('urn', -13.4, 0, CZ - 2.2, 0, { tint: [0.6, 0.42, 0.3] });

  // stones guarding the approach to the circle
  standingStone(R, CX + 1.2, CZ - 4.3, -0.6, 1.1, 2.5, 2, { seed: 9, read: true });
  standingStone(R, CX + 1.2, CZ + 4.4, PI + 0.6, 1.1, 2.4, 3, { seed: 4, cool: true });

  // drifting scrolls above the aisle
  for (let i = 0; i < 3; i++) {
    const o = { x: 0, y: 0, z: 0, ry: 0, rx: 0 };
    R.mover([-12.2, -12.0, 9.6][i], [4.3, 4.5, 3.4][i], CZ + [-2.6, 2.8, -3.6][i], 0, (g) => g.in(0, 0.5, 0, 0, () => hangScroll(g, 0.4, 0.9, i, { back: true, curl: 0.12, tint: 0.75 })), (t) => { o.y = Math.sin(t * 0.6 + i * 2) * 0.15; o.ry = t * 0.12 + i * 2; o.rx = Math.sin(t * 0.4 + i) * 0.08; o.x = Math.sin(t * 0.2 + i) * 0.4; return o; }, { pad: 1.5 });
  }

  // ================================================================ overhead light
  for (const [x, s] of [[-2.6, -1], [-2.6, 1], [1.6, -1], [1.6, 1]]) hoop(R, x, 4.5, CZ + s * 2.9, { r: 0.65, n: 8, light: 13, range: 9 });
  hoop(R, -9.6, 5.8, CZ, { r: 0.7, n: 8, light: 11, range: 11 });
  for (const i of [2, 4]) { south(BAYS[i], () => wallSconce(R, 0, 2.6, 0.36, { n: 1, mat: c2('iron'), glow: false })); north(BAYS[i], () => wallSconce(R, 0, 2.6, 0.36, { n: 1, mat: c2('iron'), glow: false })); }

  R.emit(0, 3.5, 2, { rate: 5, box: [9, 2.5, 3], velocity: [0.03, 0.01, 0.02], speed: 0.05, life: 9, size: 0.012, color: [1, 0.9, 0.75], alpha: 0.5, intensity: 0.6, turbulence: 0.2, shape: 'glow', fadeIn: 2 });
  R.geo((g, r) => { for (let i = 0; i < 12; i++) R.fx.stain(lerp(X0 + 1, DX - 1, r()), 0, lerp(Z0 + 1, Z1 - 1, r()), 0.6 + r() * 1.2, 0.22); });

  R.nodes.forEach((nd, i) => { if (i === 0) R.node(-1, CZ, i); else if (nd.x < 0) R.node(-7.6, CZ, i); else R.node(CX, CZ - 1.2, i); });
  R.view([-7.6, 3.3, CZ - 0.8], [8, 2.9, CZ + 0.2], 64);
  R.view([5.0, 2.6, CZ + 3.4], [-8, 2.0, CZ - 1.2], 72);
  R.view([0.6, 2.3, CZ + 0.5], [CX + 1.5, 3.0, CZ - 0.2], 70);
  R.view([-7.0, 2.0, CZ - 0.6], [-13, 2.5, CZ + 0.3], 74);
}

export default pooled({
  style: { wall: c2('rstone'), trim: c2('rtrim'), floor: c2('rfloor'), ceiling: 'custom', ceilAt: ceilY, wallTop: H, dado: null, cornice: false, plinth: false, arch: 'gothic', doorArch: 'pointed', glassTint: [0.75, 0.8, 0.88], noShafts: true },
  look: { min: 0.8, bounce: [0.026, 0.021, 0.017], day: 0.12, base: [0.006, 0.007, 0.011], haze: 0.004, topFall: 0.4, grime: 0.6 },
  reroute: true, fixtures: false, build,
});
