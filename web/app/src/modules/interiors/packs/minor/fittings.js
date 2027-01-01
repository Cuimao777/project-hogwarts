// Light fittings, hangings, frames and built-in furniture for the `minor` pack.
import { flameAt, corbel } from '../../lib.js';
import { PI, HP, TAU, clamp, lerp, curve, smooth, opening, shift, archPts, stampAt, zAxis, xAxis, ringV, discZ, annulusZ, band, circ, ell, boss, limb, spindle, turned, finial, knob, scroll, leaf, rosette, pinnacle, fbox, panel, frameRect, wrapMould, timber, brace, bar2, chain, cloth, swag, tassel, books, bookStack, scrollG, openBookG, ceilHere, wallMap, CANDLE, TORCH, FIRE, LAMPC, SPINES, starRelief, topAt } from './common.js';
import { art, artQuad, aspect } from './shader.js';

// ------------------------------------------------------------------ candles
export function waxG(g, x, y, z, h = 0.18, r = 0.02) {
  g.m('minor_wax');
  if (g.lod || r < 0.025) return g.cyl(x, y, z, r, r * 0.95, h, 6);
  g.lathe([[r * 1.5, 0], [r * 1.1, 0.012], [r, 0.03], [r, h - 0.01], [r * 0.8, h], [0, h - 0.008]], { x, y, z, seg: 8, rmod: (t, v) => 1 + (v < 0.3 ? 0.2 * Math.sin(t * 19 + x * 7) : 0.04 * Math.sin(t * 25)) });
}
/** Cluster of pillar candles on a dish. */
export function candleGroup(R, x, y, z, o = {}) {
  const n = o.n || 3, s = o.s || 1, rnd = R.sub(`cg${x.toFixed(2)}${z.toFixed(2)}${y.toFixed(1)}`);
  const C = [];
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rnd() * 0.8, d = n === 1 ? 0 : (0.06 + (i % 2) * 0.03) * s; C.push([Math.cos(a) * d, Math.sin(a) * d, (0.1 + rnd() * 0.18) * s, (0.025 + rnd() * 0.012) * s]); }
  R.geo(() => { const g = R.d; if (o.dish !== false) g.m(o.mat || 'minor_brass').lathe([[0.1 * s, 0], [0.15 * s, 0.015], [0.155 * s, 0.025], [0.14 * s, 0.02], [0, 0.012]], { x, y, z, seg: 12 }); for (const c of C) waxG(g, x + c[0], y + 0.01, z + c[1], c[2], c[3]); });
  const fs = C.map((c) => flameAt(R, x + c[0], y + 0.01 + c[2], z + c[1], { w: 0.022 * s, h: 0.065 * s, always: o.always, min: o.min }));
  const l = o.light ? R.light(x, y + 0.6 * s, z, { i: o.light, r: o.r || 5, color: o.color || CANDLE, flicker: 0.12, size: 0.35, mode: o.always ? 'always' : 'room' }) : null;
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return l;
}
/** Branched candelabrum. */
export function candelabrum(R, x, y, z, yaw = 0, o = {}) {
  const mat = o.mat || 'minor_brass', s = o.s || 1;
  const P = [[0, 0.62], [-0.16, 0.54], [0.16, 0.54], [-0.3, 0.5], [0.3, 0.5]].slice(0, o.n || 5);
  return R.at(x, y, z, yaw, () => {
    R.geo(() => stampAt(R.d, `candel${mat}${P.length}`, (g) => {
      g.m(mat); g.lathe([[0.1, 0], [0.1, 0.015], [0.05, 0.05], [0.02, 0.1], [0.03, 0.16], [0.015, 0.22], [0.025, 0.3], [0.012, 0.36], [0.012, 0.44]], { seg: 10 });
      for (const [px, py] of P) {
        g.m(mat); if (px) limb(g, [[0, 0.3, 0], [px * 0.6, 0.27, 0], [px, py - 0.24, 0], [px, py - 0.17, 0]], 0.009, 0.008, 5, 3);
        g.lathe([[0.01, -0.18], [0.04, -0.16], [0.022, -0.15]], { x: px, y: py, seg: 8 }); waxG(g, px, py - 0.16, 0, 0.16, 0.016);
      }
    }, 0, 0, 0, 0, s));
    const fs = P.map(([px, py]) => flameAt(R, px * s, py * s, 0, { always: o.always }));
    const l = o.light === 0 ? null : R.light(0, 0.95 * s, 0.1, { i: o.light || 6, r: o.r || 6.5, color: CANDLE, flicker: 0.1, mode: o.always ? 'always' : 'room' });
    R.flame(fs, { light: l, lit: o.lit });
    return l;
  });
}
/** Tall floor candelabrum. */
export function torchere(R, x, z, o = {}) {
  const mat = o.mat || 'minor_brass', h = o.h || 1.55, n = o.n || 5;
  const P = [[0, h + 0.42, 0]]; for (let i = 0; i < n - 1; i++) { const a = (i / (n - 1)) * TAU + 0.4; P.push([Math.cos(a) * 0.26, h + 0.3, Math.sin(a) * 0.26]); }
  R.post(x, z, 0.22, h, { walk: false });
  R.geo(() => stampAt(R.g, `torchere${mat}${h}${n}`, (g) => {
    g.m(mat);
    for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, 0.3, 0], [0.12, 0.2, 0], [0.2, 0.06, 0], [0.28, 0.03, 0]], 0.025, 0.018, 6); g.ball(0.28, 0.03, 0, 0.035, 6); });
    g.lathe([[0.03, 0.2], [0.07, 0.3], [0.04, 0.4], [0.025, 0.6], [0.045, 0.8], [0.022, 1.0], [0.02, h - 0.2], [0.05, h - 0.1], [0.03, h], [0.015, h + 0.2]], { seg: 10 });
    for (const [px, py, pz] of P) { g.m(mat); if (px || pz) limb(g, [[0, h - 0.05, 0], [px * 0.6, h - 0.08, pz * 0.6], [px, h, pz], [px, py - 0.22, pz]], 0.012, 0.01, 5); g.lathe([[0.012, -0.23], [0.055, -0.2], [0.03, -0.19]], { x: px, y: py, z: pz, seg: 8 }); waxG(g, px, py - 0.2, pz, 0.2, 0.022); }
  }, x, 0, z));
  const fs = P.map(([px, py, pz]) => flameAt(R, x + px, py, z + pz, { w: 0.026, h: 0.08, always: o.always }));
  R.sprite('halo', x, h + 0.4, z, 0.6, 0.6, { i: 0.12, color: CANDLE, always: o.always });
  const l = o.light === 0 ? null : R.light(x, h + 0.75, z, { i: o.light || 10, r: o.r || 8, color: CANDLE, flicker: 0.08, mode: o.always ? 'always' : 'room' });
  R.flame(fs, { light: l, lit: o.lit });
  return l;
}

// ------------------------------------------------------------------ wall lights (current frame: wall at z=0)
/** Ornate branched wall sconce. */
export function girandole(R, x, y, o = {}) {
  const mat = o.mat || 'minor_gilt', n = o.n || 3, z = o.z || 0;
  const P = n === 1 ? [[0, 0.3]] : n === 2 ? [[-0.18, 0.3], [0.18, 0.3]] : [[-0.22, 0.26], [0, 0.36], [0.22, 0.26]];
  R.geo(() => stampAt(R.d, `gir${mat}${n}`, (g) => {
    g.m(mat);
    g.prism([[0, -0.32], [0.06, -0.2], [0.1, 0], [0.07, 0.2], [0, 0.3], [-0.07, 0.2], [-0.1, 0], [-0.06, -0.2]], 0, 0.025, { bevel: 0.01, back: false });
    boss(g, 0, 0, 0.02, 0.06, 0.14, 0.03, 10);
    for (let i = -2; i <= 2; i++) leaf(g, 0, 0.18, 0.02, HP + i * 0.4, 0.16 - Math.abs(i) * 0.02, 0.03, 0.03, 3);
    turned(g, 0, -0.44, 0.02, 0.14, 0.03, 'drop', 6);
    for (const [px, py] of P) {
      g.m(mat); const pz = px ? 0.24 : 0.3;
      limb(g, [[0, -0.08, 0.03], [px * 0.4, -0.16, pz * 0.6], [px * 0.9, -0.08, pz], [px, py - 0.2, pz]], 0.013, 0.01, 5, 3);
      if (px) scroll(g, px * 0.55, -0.06, pz * 0.7, 0.045, 0.008, -HP, px > 0 ? 1 : -1, 1.1, 4);
      g.lathe([[0.012, -0.22], [0.05, -0.19], [0.025, -0.18], [0.025, -0.16]], { x: px, y: py, z: pz, seg: 8 });
      waxG(g, px, py - 0.17, pz, 0.17, 0.018);
    }
  }, x, y, z));
  const fs = P.map(([px, py]) => flameAt(R, x + px, y + py, z + (px ? 0.24 : 0.3), { w: 0.026, h: 0.08, always: o.always }));
  if (o.halo !== false) fs.push(R.sprite('halo', x, y + 0.36, z + 0.3, 0.55, 0.55, { i: 0.14, color: CANDLE, always: o.always }));
  const l = o.light === 0 ? null : R.light(x, y + 0.5, z + 0.95, { i: (o.light || 9) * 0.85, r: o.r || 7.5, color: o.color || CANDLE, flicker: 0.08, size: 0.5, mode: o.always ? 'always' : 'room' });
  R.glow(x, y + 0.4, z + 0.015, 1.1, [0, 0, 1], CANDLE, 0.035);
  if (o.interact !== false) R.flame(fs, { light: l, lit: o.lit });
  return l;
}
/** Wrought-iron cresset torch. */
export function cresset(R, x, y, o = {}) {
  const mat = o.mat || 'minor_iron', z = o.z || 0;
  R.geo(() => {
    stampAt(R.d, 'cresset' + mat, (g) => {
      g.m(mat);
      g.prism([[0, -0.4], [0.07, -0.25], [0.06, 0.15], [0, 0.28], [-0.06, 0.15], [-0.07, -0.25]], 0, 0.03, { bevel: 0.01, back: false });
      for (const yy of [-0.25, 0.12]) boss(g, 0, yy, 0.03, 0.02, 0.02, 0.015, 6);
      g.in(0, 0, 0, -HP, () => { // local x = out of wall
        limb(g, [[0.02, -0.05, 0], [0.18, -0.08, 0], [0.3, 0.0, 0], [0.34, 0.12, 0]], 0.018, 0.016, 5);
        limb(g, [[0.02, -0.3, 0], [0.12, -0.22, 0], [0.24, -0.06, 0]], 0.012, 0.012, 4);
        scroll(g, 0.1, 0.03, 0, 0.07, 0.01, -HP, 1, 1.2, 4);
      });
      g.in(0, 0.1, 0.34, () => {
        g.lathe([[0.02, -0.12], [0.04, -0.05], [0.03, 0], [0.09, 0.06], [0.1, 0.1], [0, 0.08]], { seg: 8 });
        g.torus(0, 0.24, 0, 0.13, 0.012, 12, 4);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = Math.cos(a), s = Math.sin(a); g.tube([[c * 0.09, 0.08, s * 0.09], [c * 0.13, 0.16, s * 0.13], [c * 0.13, 0.24, s * 0.13], [c * 0.16, 0.3, s * 0.16]], 0.009, { seg: 4 }); }
        g.m('minor_coals'); g.ball(0, 0.15, 0, 0.11, 8, 0.7);
      });
    }, x, y, z);
    R.fx.wallStain(x, y + 1.1, z + 0.012, 0.8, 1.5, 0.45);
  });
  const f = R.sprite('torch', x, y + 0.28, z + 0.34, 0.14, 0.45, { i: 1, always: o.always, color: o.tint });
  const h = R.sprite('halo', x, y + 0.5, z + 0.4, 0.9, 0.9, { i: 0.18, color: o.color || FIRE, always: o.always });
  const l = o.light === 0 ? null : R.light(x, y + 0.65, z + (o.off || 0.85), { i: o.light || 15, r: o.r || 10, color: o.color || TORCH, flicker: 0.15, mode: o.always ? 'always' : o.mode || 'room' });
  R.glow(x, y + 0.55, z + 0.02, 1.5, [0, 0, 1], o.color || FIRE, o.glow ?? 0.04);
  if (o.interact !== false) R.flame([f, h], { light: l, kind: 'torch', lit: o.lit });
  return l;
}
/** Hexagonal lantern body, base at origin. */
export function lanternG(g, s = 1, mat = 'minor_iron', tint = [1, 0.62, 0.3]) {
  g.in(0, 0, 0, 0, () => {
    g.m(mat);
    g.lathe([[0, -0.12], [0.03, -0.06], [0.1, 0], [0.12, 0.03], [0, 0.03]], { seg: 6, flat: true });
    g.lathe([[0.17, 0.36], [0.17, 0.39], [0.08, 0.48], [0.05, 0.55], [0, 0.6]], { seg: 6, flat: true });
    g.lathe([[0, 0.36], [0.17, 0.36]], { seg: 6 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; g.rod([Math.cos(a) * 0.11, 0.02, -Math.sin(a) * 0.11], [Math.cos(a) * 0.15, 0.37, -Math.sin(a) * 0.15], 0.01, 0.01, 4, false); }
    ringV(g, 0, 0.64, 0, 0.04, 0.008, 10, 4);
    g.m('minor_lamp').c(tint); g.lathe([[0.1, 0.03], [0.14, 0.36]], { seg: 6, flat: true }); g.c(1);
  }, s);
}
export function hangingLamp(R, x, y, z, o = {}) {
  const s = o.s || 1.5, top = o.top ?? ceilHere(R, x, z);
  R.geo((g) => { stampAt(g, `lant${s}${o.mat}`, (q) => lanternG(q, s, o.mat, o.tint), x, y, z); g.m(o.mat || 'minor_iron'); chain(g, [x, y + 0.67 * s, z], [x, top + 0.05, z], 0.09); });
  R.sprite('halo', x, y + 0.2 * s, z, 0.7 * s, 0.7 * s, { i: 0.2, color: o.color || CANDLE });
  return o.light === 0 ? null : R.light(x, y - 0.25, z, { i: o.light || 14, r: o.r || 10, color: o.color || CANDLE, flicker: 0.05, size: 0.4 });
}
export function bracketLamp(R, x, y, o = {}) {
  const z = o.z || 0;
  R.geo(() => {
    stampAt(R.d, 'brlamp', (g) => {
      g.m('minor_iron'); g.bb(0, 0.5, 0.015, 0.1, 0.5, 0.03, 0.01);
      g.in(0, 0, 0, -HP, () => { g.bb(0.3, 0.72, 0, 0.6, 0.03, 0.03, 0.006); limb(g, [[0, 0.3, 0], [0.15, 0.55, 0], [0.4, 0.71, 0]], 0.012, 0.012, 4); scroll(g, 0.1, 0.62, 0, 0.07, 0.009, HP, 1, 1.2, 4); });
      g.in(0, -0.05, 0.5, () => lanternG(g, 1.15));
    }, x, y, z);
  });
  R.sprite('halo', x, y + 0.18, z + 0.5, 0.7, 0.7, { i: 0.2, color: o.color || CANDLE });
  return o.light === 0 ? null : R.light(x, y + 0.1, z + 0.9, { i: o.light || 11, r: o.r || 9, color: o.color || CANDLE, flicker: 0.05 });
}

// ------------------------------------------------------------------ chandeliers
/** Dutch brass chandelier with scrolled arms. */
export function brassChandelier(R, x, y, z, o = {}) {
  const r = o.r || 0.8, n = o.n || 8, tiers = o.tiers || 2, mat = o.mat || 'minor_brass', top = o.top ?? ceilHere(R, x, z);
  const arms = [];
  for (let t = 0; t < tiers; t++) { const rr = r * (1 - t * 0.38), m = Math.max(4, n - t * 2), yy = t * r * 0.6; for (let i = 0; i < m; i++) arms.push({ a: ((i + t * 0.5) / m) * TAU, rr, yy }); }
  const H = tiers * r * 0.6 + 0.3;
  R.geo((g) => {
    stampAt(g, `bch${r}${n}${tiers}${mat}`, (q) => {
      q.m(mat);
      const k = r / 0.8;
      q.lathe([[0, -0.5 * k], [0.04 * k, -0.44 * k], [0.03 * k, -0.38 * k], [0.14 * k, -0.3 * k], [0.18 * k, -0.18 * k], [0.14 * k, -0.06 * k], [0.08 * k, -0.02], [0.12 * k, 0.02], [0.06 * k, 0.08], [0.05 * k, H * 0.3], [0.1 * k, H * 0.42], [0.06 * k, H * 0.5], [0.09 * k, H * 0.55], [0.04 * k, H * 0.65], [0.06 * k, H * 0.8], [0.03, H]], { seg: 14, crease: 55 });
      ringV(q, 0, H + 0.04, 0, 0.05, 0.012, 10, 4);
      for (const { a, rr, yy } of arms) q.in(0, yy, 0, -a, () => {
        q.m(mat);
        limb(q, [[0.08, 0, 0], [rr * 0.35, -0.16 * k, 0], [rr * 0.7, -0.14 * k, 0], [rr, 0.02, 0], [rr, 0.1, 0]], 0.016, 0.012, 5, 3);
        scroll(q, rr * 0.45, -0.04 * k, 0, 0.08 * k, 0.009, -HP, -1, 1.1, 4);
        q.lathe([[0.015, 0.08], [0.07, 0.12], [0.07, 0.13], [0.03, 0.13], [0.03, 0.17]], { x: rr, seg: 8 });
        waxG(q, rr, 0.16, 0, 0.2, 0.02);
      });
    }, x, y, z);
    g.m(mat); chain(g, [x, y + H + 0.08, z], [x, top + 0.05, z], 0.1);
  });
  for (const { a, rr, yy } of arms) flameAt(R, x + Math.cos(a) * rr, y + yy + 0.36, z + Math.sin(a) * rr, { w: 0.03, h: 0.09 });
  R.sprite('halo', x, y + 0.4, z, r * 1.7, r * 1.1, { i: 0.13, color: o.color || CANDLE });
  if (o.light === 0) return null;
  return R.light(x, y - (o.drop ?? 0.75), z, { i: o.light || 26, r: o.range || 11, color: o.color || CANDLE, flicker: 0.04, size: o.size || r * 0.8 });
}
/** Gothic corona: pierced iron or gilt ring. */
export function corona(R, x, y, z, o = {}) {
  const r = o.r || 1.0, n = o.n || 10, mat = o.mat || 'minor_iron', top = o.top ?? ceilHere(R, x, z), hub = Math.min(r * 1.2, Math.max(0.4, top - y - 0.3));
  R.geo((g) => {
    stampAt(g, `cor${r}${n}${mat}${hub.toFixed(2)}${o.trim}`, (q) => {
      q.m(mat);
      band(q, 0, 0, 0, r, 0.14, 0.025, 32);
      q.m(o.trim || mat); q.torus(0, 0.075, 0, r, 0.018, 32, 4); q.torus(0, -0.075, 0, r, 0.018, 32, 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a), b = a + PI / n;
        q.in(c * r, 0, s * r, Math.atan2(c, s), () => {
          q.m(mat); q.lathe([[0.02, 0.07], [0.07, 0.12], [0.07, 0.13], [0.03, 0.13]], { seg: 8 });
          waxG(q, 0, 0.12, 0, 0.22, 0.026);
          q.m(o.trim || mat); boss(q, 0, 0, 0.0, 0.045, 0.045, 0.025, 8);
        });
        q.in(Math.cos(b) * r, 0.07, Math.sin(b) * r, Math.atan2(Math.cos(b), Math.sin(b)), () => { q.m(mat); q.prism([[-0.06, 0], [0.06, 0], [0.02, 0.08], [0.04, 0.12], [0, 0.2], [-0.04, 0.12], [-0.02, 0.08]], -0.008, 0.008); });
      }
      q.m(mat);
      const k = n >= 10 ? 5 : 4;
      for (let i = 0; i < k; i++) { const a = (i / k) * TAU + 0.3; chain(q, [Math.cos(a) * r, 0.05, Math.sin(a) * r], [0, hub, 0], 0.09); limb(q, [[Math.cos(a) * r, -0.05, Math.sin(a) * r], [Math.cos(a) * r * 0.5, -0.3 * r, Math.sin(a) * r * 0.5], [0, -0.35 * r, 0]], 0.014, 0.014, 4); }
      turned(q, 0, -0.35 * r - 0.3, 0, 0.36, 0.08, 'drop', 8);
      q.ball(0, hub, 0, 0.06, 8);
    }, x, y, z);
    g.m(mat); chain(g, [x, y + hub, z], [x, top + 0.05, z], 0.12);
  });
  if (o.cold) return null;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU; flameAt(R, x + Math.cos(a) * r, y + 0.34, z + Math.sin(a) * r, { w: 0.034, h: 0.1 }); }
  R.sprite('halo', x, y + 0.4, z, r * 1.6, r, { i: 0.13, color: o.color || CANDLE });
  if (o.light === 0) return null;
  return R.light(x, y - 0.6, z, { i: o.light || 28, r: o.range || 12, color: o.color || CANDLE, flicker: 0.05, size: r * 0.8 });
}

// ------------------------------------------------------------------ hangings
/** Banner hung from a rod; (x, yTop) in the current wall frame. */
export function banner(g, name, x, yTop, w, o = {}) {
  const h = o.h || w / aspect(name), z = o.z ?? 0.12, rod = o.rod || 'minor_brass';
  const hem = o.hem || 'point', cutH = o.cut ?? w * 0.35;
  const H = (u) => (hem === 'point' ? Math.abs(u - 0.5) * 2 * cutH : hem === 'swallow' ? (1 - Math.abs(u - 0.5) * 2) * cutH : hem === 'triple' ? Math.abs(((u * 3) % 1) - 0.5) * 2 * cutH * 0.6 : 0);
  const ph = o.ph ?? x * 1.3, amp = o.amp ?? 0.025;
  const F = (u, v) => { const yy = lerp(H(u), h, v); return [x + (u - 0.5) * w, yTop - h + yy, z + Math.sin(u * 13 + ph) * amp * (1.1 - v) + (o.billow || 0) * Math.sin(v * PI)]; };
  art(g, name); g.c(o.tint || [1, 1, 1]);
  g.surf(o.nu || 12, 8, F, { facing: [0, 0, 1], twoSided: !!o.two, uv: (u, v) => [o.flip ? 1 - u : u, lerp(H(u), h, v) / h], onVertex: (q, u, v) => q.wind((o.sway ?? 0.5) * (1 - v)), ao: (u, v) => 0.85 + 0.15 * Math.sin(u * 13 + ph) });
  g.wind(0).c(1);
  if (o.fringe !== false) {
    g.m('minor_fringe').c(0.8);
    g.surf(12, 1, (u, v) => { const p = F(u, 0); return [p[0], p[1] - (1 - v) * 0.07, p[2]]; }, { facing: [0, 0, 1], twoSided: true, onVertex: (q) => q.wind(o.sway ?? 0.5) });
    g.wind(0).c(1);
    if (hem !== 'flat') for (const u of hem === 'point' ? [0.5] : hem === 'swallow' ? [0.02, 0.98] : []) { const p = F(u, 0); tassel(g, p[0], p[1] - 0.03, p[2], 1.1); }
  }
  if (o.rod !== false) {
    g.m(rod); g.rod([x - w / 2 - 0.1, yTop + 0.02, z], [x + w / 2 + 0.1, yTop + 0.02, z], 0.02, 0.02, 6, false);
    for (const s of [-1, 1]) { g.in(x + s * (w / 2 + 0.1), yTop + 0.02, z, [0, 0, -s * HP], () => finial(g, 0, 0, 0, 0.14, 0.035, 6)); if (!o.hang) g.rod([x + s * w * 0.4, yTop + 0.02, 0], [x + s * w * 0.4, yTop + 0.02, z], 0.012, 0.012, 4, false); }
    if (o.hang) { g.m('minor_iron'); for (const s of [-1, 1]) g.rod([x + s * w * 0.4, yTop + 0.02, z], [x + s * w * 0.4, o.hang, z], 0.008, 0.008, 4, false); }
  }
}
/** Wall tapestry with a straight hem. */
export const tapestry = (g, name, x, yTop, w, o = {}) => banner(g, name, x, yTop, w, { hem: 'flat', amp: 0.015, sway: 0.15, z: 0.07, rod: 'minor_oakd', ...o });

/** Framed artwork centred at (x,y) on the wall. */
export function framed(g, name, x, y, w, o = {}) {
  const h = o.h || w / aspect(name), f = o.f ?? clamp(w * 0.08, 0.04, 0.14), z = o.z || 0;
  g.in(x, y, z, [o.tilt || 0, 0, o.roll || 0], () => {
    g.m(o.mat || 'minor_gilt').c(o.ftint || [1, 1, 1]);
    frameRect(g, -w / 2, -h / 2, w / 2, h / 2, 0.005, f, o.d || f * 0.7, o.rich ?? f > 0.07);
    g.c(1);
    if (o.crest) { g.m(o.mat || 'minor_gilt'); for (let i = -3; i <= 3; i++) leaf(g, 0, h / 2 + f * 0.8, 0.03, HP + i * 0.38, 0.22 - Math.abs(i) * 0.03, 0.04, 0.04, 3); for (const s of [-1, 1]) scroll(g, s * 0.3, h / 2 + f + 0.04, 0.04, 0.07, 0.018, -HP, s, 1.2, 4); }
    if (o.inner) { g.m(o.inner); frameRect(g, -w / 2 + 0.01, -h / 2 + 0.01, w / 2 - 0.01, h / 2 - 0.01, 0.02, 0.02, 0.02); }
    g.c(o.tint || [1, 1, 1]); artQuad(g, name, -w / 2, -h / 2, w / 2, h / 2, 0.02); g.c(1);
  });
  return h;
}
/** Chart hung between two rollers. */
export function chart(g, name, x, y, w, o = {}) {
  const h = w / aspect(name), z = o.z ?? 0.04;
  g.c(o.tint || [1, 1, 1]); art(g, name);
  g.surf(4, 6, (u, v) => [x + (u - 0.5) * w, y + (v - 0.5) * h, z + 0.012 * Math.sin(v * PI) + 0.004 * Math.sin(u * 9 + x)], { facing: [0, 0, 1], uv: (u, v) => [u, v] }); g.c(1);
  g.m(o.mat || 'minor_walnut');
  for (const s of [-1, 1]) { g.rod([x - w / 2 - 0.05, y + s * h / 2, z], [x + w / 2 + 0.05, y + s * h / 2, z], 0.022, 0.022, 6); for (const t of [-1, 1]) g.ball(x + t * (w / 2 + 0.06), y + s * h / 2, z, 0.032, 6); }
  g.m('rope'); g.tube([[x - w * 0.3, y + h / 2, z], [x, y + h / 2 + 0.25, 0.01], [x + w * 0.3, y + h / 2, z]], 0.006, { seg: 3 });
  g.m('minor_brass'); boss(g, x, y + h / 2 + 0.25, 0, 0.02, 0.02, 0.02, 6);
  return h;
}
/** Pinned sheet. */
export function pinned(g, name, x, y, w, roll = 0, z = 0.01, tint) {
  const h = w / aspect(name);
  g.in(x, y, z, [0, 0, roll], () => { g.c(tint || [1, 1, 1]); artQuad(g, name, -w / 2, -h / 2, w / 2, h / 2, 0); g.c(1); g.m('minor_enamel').c(0.6, 0.05, 0.05); g.bx(-0.01, h / 2 - 0.04, 0, 0.01, h / 2 - 0.02, 0.015, 'z'); g.c(1); });
}
export function noticeBoard(g, x, y, w, h, o = {}) {
  g.m('minor_cork').vrect(x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0.025);
  g.m(o.mat || 'minor_oak'); frameRect(g, x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0, 0.06, 0.05);
  const names = o.names || ['notice1', 'notice2', 'notice3', 'notice1'], cols = Math.max(1, Math.floor(w / 0.36)), rows = Math.max(1, Math.floor(h / 0.44));
  let k = 0;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { if (g.R() < 0.15) continue; pinned(g, names[k++ % names.length], x - w / 2 + ((i + 0.5) * w) / cols + (g.R() - 0.5) * 0.05, y - h / 2 + ((j + 0.5) * h) / rows + (g.R() - 0.5) * 0.05, 0.24 + g.R() * 0.06, (g.R() - 0.5) * 0.2, 0.03 + (k % 3) * 0.003, [0.9 + g.R() * 0.1, 0.9, 0.85]); }
}
/** Blackboard on the wall. */
export function blackboard(g, name, x, y, w, o = {}) {
  const h = o.h || w / aspect(name), mat = o.mat || 'minor_oak';
  g.m(mat); fbox(g, x - w / 2 - 0.08, y - h / 2 - 0.08, 0, x + w / 2 + 0.08, y + h / 2 + 0.08, 0.05, 0.015);
  frameRect(g, x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0.05, 0.08, 0.03);
  g.bb(x, y - h / 2 - 0.08, 0.1, w + 0.2, 0.03, 0.14, 0.008); g.bb(x, y - h / 2 - 0.055, 0.165, w + 0.2, 0.03, 0.015, 0.004);
  if (o.crest !== false) { g.mould(x - w / 2 - 0.14, x + w / 2 + 0.14, y + h / 2 + 0.08, 'cornice', 0.12, 0.12); }
  g.c(o.tint || [1, 1, 1]); artQuad(g, name, x - w / 2, y - h / 2, x + w / 2, y + h / 2, 0.055); g.c(1);
  g.m('minor_chalk'); for (let i = 0; i < 4; i++) { const cx = x - w * 0.3 + i * 0.37 + g.R() * 0.2; g.rod([cx, y - h / 2 - 0.058, 0.11], [cx + 0.07, y - h / 2 - 0.058, 0.12], 0.007, 0.007, 5); }
  g.m('minor_honey').bb(x + w * 0.3, y - h / 2 - 0.04, 0.11, 0.14, 0.04, 0.06, 0.008);
  return h;
}
/** Tied-back curtains around a window. */
export function drapes(R, w, o = {}) {
  const tint = o.tint || [0.3, 0.04, 0.035], cw = o.w || 0.6, hw = w.w / 2 + (o.gap ?? 0.3), top = Math.min(o.top || w.top + 0.25, R.h - 0.25), bot = o.bot ?? 0.02;
  R.geo((g) => g.in(w.x, 0, w.z, w.yaw, () => {
    g.m(o.mat || 'minor_velvet').c(tint);
    for (const s of [-1, 1]) {
      const a = s < 0 ? -hw - cw * 0.7 : hw - cw * 0.3, b = a + cw;
      cloth(g, a, b, bot, top, 0.2, { amp: 0.06, folds: 5, ph: s * 2 + w.x, twoSided: true, anchor: s < 0 ? 0.1 : 0.9, gather: o.tie === false ? null : (v) => 0.45 + 0.55 * Math.min(1, Math.pow(Math.abs(v - 0.36) * (v > 0.36 ? 1.7 : 2.6), 0.8)) });
    }
    if (o.valance !== false) {
      const n = Math.max(1, Math.round((hw * 2 + cw) / 1.4)), X = hw + cw * 0.7;
      for (let i = 0; i < n; i++) swag(g, -X + (2 * X * i) / n, -X + (2 * X * (i + 1)) / n, top + 0.05, 0.5, 0.3, { band: 0.4, twoSided: true });
      g.bb(0, top + 0.08, 0.2, X * 2 + 0.1, 0.16, 0.3, 0.02);
    }
    g.c(1);
    if (o.tie !== false) for (const s of [-1, 1]) { const tx = s * (hw + cw * 0.7 - cw * 0.3), ty = bot + (top - bot) * 0.36; g.m('minor_fringe'); g.in(tx, ty, 0.2, 0, () => g.torus(0, 0, 0, cw * 0.26, 0.02, 12, 4), [1, 1, 0.7]); tassel(g, tx - s * 0.1, ty - 0.02, 0.32, 1.3); }
    if (o.valance === false) { g.m('minor_brass').rod([-hw - cw * 0.8, top, 0.2], [hw + cw * 0.8, top, 0.2], 0.02, 0.02, 6); for (const s of [-1, 1]) { g.ball(s * (hw + cw * 0.8), top, 0.2, 0.045, 6); g.rod([s * hw, top, 0], [s * hw, top, 0.2], 0.012, 0.012, 4, false); } }
    else { g.m('minor_gilt').c(0.8).bb(0, top + 0.17, 0.2, (hw + cw * 0.7) * 2 + 0.16, 0.04, 0.34, 0.01); g.c(1); }
  }));
}

// ------------------------------------------------------------------ casework
/**
 * Bookcase / shelving with its back at z=0, centred on x. Registers a collider.
 * o: {d, mat, base (cupboard height), shelf, bay, fill(g,xa,xb,y,h,z,i,j), cols, cheap, crest}
 */
export function bookcase(R, x, w, h, o = {}) {
  const d = o.d || 0.4, mat = o.mat || 'minor_oakd', base = o.base ?? 0.12, z0 = o.z || 0;
  const nb = Math.max(1, Math.round(w / (o.bay || 1.1))), bw = w / nb, ns = Math.max(1, Math.round((h - base) / (o.shelf || 0.4))), sh = (h - base) / ns;
  if (o.solid !== false) R.solid(x, z0 + d / 2, w, d, h, 0, { walk: false });
  R.geo((g, rnd) => g.in(x, 0, z0, () => {
    const x0 = -w / 2, x1 = w / 2;
    g.m(mat).ao(0.55).c(0.8); g.vrect(x0, 0, x1, h, 0.02); g.ao(1).c(1);
    if (base > 0.4) {
      const bd = d + 0.1;
      g.bx(x0, 0, 0, x1, base - 0.04, bd, 'yzY'); g.bmm(x0 - 0.03, base - 0.04, 0, x1 + 0.03, base, bd + 0.03, 0.012);
      g.mould(x0, x1, 0, 'plinth', 0.03, 0.12, bd);
      const nd = Math.max(1, Math.round(w / 0.55)), dw = w / nd;
      for (let i = 0; i < nd; i++) { const cx = x0 + (i + 0.5) * dw; g.m(mat); panel(g, cx, base / 2 + 0.04, bd, dw - 0.08, base - 0.26, 0.015); g.m('minor_brass'); knob(g, cx + (i % 2 ? -1 : 1) * (dw / 2 - 0.08), base * 0.6, bd + 0.01, 0.015); }
      g.m(mat);
    } else { g.bx(x0, 0, 0, x1, base, d, 'yz'); g.mould(x0, x1, 0, 'plinth', 0.025, Math.min(0.1, base), d); }
    for (let i = 0; i <= nb; i++) {
      const px = clamp(x0 + i * bw, x0 + 0.03, x1 - 0.03);
      g.bx(px - 0.03, base, 0, px + 0.03, h, d, 'yzY');
      fbox(g, px - 0.045, base, d - 0.01, px + 0.045, h, d + 0.025, 0.008, 'yY');
      if (o.pilaster) g.lathe([[0.035, 0], [0.025, 0.08], [0.025, h - base - 0.2], [0.04, h - base - 0.1], [0.04, h - base - 0.05]], { x: px, y: base, z: d + 0.02, seg: 6, arc: PI, phase: PI });
    }
    for (let j = 1; j <= ns; j++) { const y = base + j * sh; g.bx(x0, y - 0.03, 0.02, x1, y, d - 0.005, 'zxX'); }
    if (o.arches) for (let i = 0; i < nb; i++) { const cx = x0 + (i + 0.5) * bw, aw = bw - 0.08, ah = Math.min(0.3, aw * 0.4), pts = shift(archPts('segmental', aw, ah, 5, { rise: ah * 0.9, sill: false }), cx, h - 0.03 - ah); g.wallHole(cx - aw / 2, cx + aw / 2, h - 0.03 - ah, h - 0.03, pts, d - 0.005, { depth: 0.02 }); }
    // crown
    g.bx(x0 - 0.02, h, 0, x1 + 0.02, h + 0.14, d + 0.03, 'z');
    wrapMould(g, x0 - 0.02, x1 + 0.02, 0, d + 0.03, h, 'cornice', 0.08, 0.14);
    if (o.frieze) { g.m(o.frieze).vrect(x0, h - 0.0, x1, h + 0.06, d + 0.035); g.m(mat); }
    if (o.crest) o.crest(g, w, h + 0.14, d);
    for (let i = 0; i < nb; i++) for (let j = 0; j < ns; j++) {
      const xa = x0 + i * bw + 0.045, xb = xa + bw - 0.09, y = base + j * sh, hh = sh - 0.035;
      if (o.fill && o.fill(g, xa, xb, y, hh, d, i, j, rnd) !== false) continue;
      if (o.empty) continue;
      if (o.cheap || (o.cheapAbove && y > o.cheapAbove)) { g.m(o.tex || 'minor_oldbooks').ao(0.85).jit(0.2); g.shelfRow(xa, xb, y, Math.min(hh, 0.4), d - 0.08, (rnd() * 4) | 0, rnd() * 5); g.ao(1).c(1); g.m('pages').c(0.3).hrect(xa, 0.05, xb, d - 0.08, y + Math.min(hh, 0.4) * 0.75).c(1); }
      else books(g, xa, xb, y, d - 0.05, Math.min(hh - 0.03, 0.34), { rnd, cols: o.cols || SPINES, gaps: o.gaps, stacks: o.stacks, fine: o.fine });
    }
  }));
  return { top: h + 0.14, d, base };
}
/** Pigeonholes of scrolls. */
export function pigeonholes(R, x, w, h, o = {}) {
  const d = 0.4, mat = o.mat || 'minor_oak', y0 = o.y0 ?? 0.8;
  R.solid(x, d / 2, w, d, h, 0, { walk: false });
  R.geo((g, rnd) => g.in(x, 0, 0, () => {
    g.m(mat); g.bx(-w / 2, 0, 0, w / 2, y0, d + 0.05, 'yz'); g.bmm(-w / 2 - 0.03, y0 - 0.04, 0, w / 2 + 0.03, y0, d + 0.08, 0.01);
    const nd = Math.max(1, Math.round(w / 0.6)); for (let i = 0; i < nd; i++) panel(g, -w / 2 + ((i + 0.5) * w) / nd, y0 / 2, d + 0.05, w / nd - 0.1, y0 - 0.2, 0.015);
    g.ao(0.5).vrect(-w / 2, y0, w / 2, h, 0.02); g.ao(1);
    const nx = Math.round(w / 0.22), ny = Math.round((h - y0) / 0.2), cw = w / nx, ch = (h - y0) / ny;
    for (let i = 0; i <= nx; i++) { const px = -w / 2 + i * cw; g.bx(px - 0.012, y0, 0, px + 0.012, h, d, 'zyY'); }
    for (let j = 1; j <= ny; j++) { const py = y0 + j * ch; g.bx(-w / 2, py - 0.02, 0, w / 2, py, d, 'zxX'); }
    g.bx(-w / 2, h, 0, w / 2, h + 0.12, d, 'z'); wrapMould(g, -w / 2, w / 2, 0, d, h, 'cornice', 0.07, 0.12);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      if (rnd() < (o.empty ?? 0.15)) continue;
      const cx = -w / 2 + (i + 0.5) * cw, cy = y0 + j * ch, k = 1 + ((rnd() * 3) | 0);
      for (let q = 0; q < k; q++) { const sx = cx + (k === 1 ? 0 : q === 2 ? 0 : (q - 0.5) * 0.08), sy = cy + 0.035 + (q === 2 ? 0.06 : 0), zf = d - 0.02 - rnd() * 0.08; g.m('minor_parch').c(0.7 + rnd() * 0.3); zAxis(g, sx, sy, 0.1, () => g.cyl(0, 0, 0, 0.034, 0.034, zf - 0.1, 7)); g.m('minor_ink').c(1); discZ(g, sx, sy, zf + 0.002, 0.012, 5); }
    }
    g.c(1);
  }));
}

/** Carved stone fireplace. Frame: wall at z=0. */
export function hearth(R, x, o = {}) {
  const w = o.w || 2.8, h = o.h || 1.8, d = o.d || 0.75, ow = w * 0.6, oh = h * 0.68, top = o.top ?? R.h, mat = o.mat || 'minor_trim';
  return R.at(x, 0, 0, 0, () => {
    R.solid(0, d / 2, w, d, 3, 0, { walk: false });
    R.geo((g) => {
      const pts = opening(o.shape || 'tudor', ow, oh, 7, oh * 0.38);
      g.m(mat); g.wallHole(-w / 2, w / 2, 0, h, pts, d);
      for (const s of [-1, 1]) g.face([s * w / 2, 0, 0], [s * w / 2, 0, d], [s * w / 2, h, d], [s * w / 2, h, 0], [s, 0, 0]);
      g.archMould(pts, 'archivolt', 0.16, 0.08, d);
      g.m('soot'); g.reveal(pts, d, 0.1, { aoIn: 0.4 }); g.fill(pts, 0.1);
      // jambs with colonnettes
      for (const s of [-1, 1]) {
        const jx = s * (w / 2 - 0.16);
        g.m(mat); fbox(g, jx - 0.16, 0, d - 0.02, jx + 0.16, 0.3, d + 0.14, 0.02, 'y');
        g.m(o.colMat || mat); g.cyl(jx, 0.38, d + 0.05, 0.07, 0.065, h - 0.85, 10, 0);
        g.m(mat); g.lathe([[0.11, 0.3], [0.11, 0.34], [0.075, 0.4]], { x: jx, z: d + 0.05, seg: 10 }); g.lathe([[0.07, h - 0.5], [0.12, h - 0.36], [0.12, h - 0.32]], { x: jx, z: d + 0.05, seg: 10 });
        g.in(jx, 0, d, () => corbel(g, 0, h - 0.12, 0.26, 0.3, 0.16));
        rosette(g, s * (ow / 2 - 0.08), oh + 0.02, d, 0.09, 6);
      }
      if (o.frieze) g.m(o.frieze).vrect(-w / 2 + 0.34, oh + 0.2, w / 2 - 0.34, h - 0.14, d + 0.005);
      else {
        // a carved band of lozenges between the jambs
        const fy = (oh + 0.2 + h - 0.14) / 2, fw = w - 0.8, nf = Math.max(3, Math.round(fw / 0.3)), fh = Math.min(0.09, (h - 0.14 - oh - 0.2) * 0.45);
        g.m(mat);
        if (fh > 0.03) { g.c(0.75).vrect(-fw / 2, fy - fh, fw / 2, fy + fh, d + 0.004); g.c(1); for (let i = 0; i < nf; i++) starRelief(g, -fw / 2 + ((i + 0.5) * fw) / nf, fy, d + 0.004, fh * 0.95, 4, 0.5, 0.03, 0); }
      }
      g.m(mat); wrapMould(g, -w / 2, w / 2, 0, d, h - 0.14, 'ovolo', 0.12, 0.14);
      g.bmm(-w / 2 - 0.16, h, 0, w / 2 + 0.16, h + 0.1, d + 0.2, 0.025);
      g.m(o.slab || 'minor_marbled').bmm(-w / 2 - 0.15, 0, 0, w / 2 + 0.15, 0.05, d + 0.6, 0.015, { skip: 'y' });
      if (top > h + 0.5) {
        g.m(o.breast || R.style.wall); g.bx(-w / 2 + 0.15, h + 0.1, 0, w / 2 - 0.15, top, d - 0.25, 'yYz');
        g.m(mat); for (const s of [-1, 1]) fbox(g, s * (w / 2 - 0.15) - 0.1, h + 0.1, d - 0.4, s * (w / 2 - 0.15) + 0.1, top, d - 0.2, 0.02, 'yY');
      }
      // fire basket
      g.m('minor_iron');
      const fz = d * 0.52;
      for (const s of [-1, 1]) { g.cyl(s * ow * 0.32, 0.05, d - 0.12, 0.025, 0.02, 0.5, 6); g.m('minor_brass').ball(s * ow * 0.32, 0.58, d - 0.12, 0.05, 8); g.m('minor_iron'); g.bx(s * ow * 0.32 - 0.02, 0.12, 0.2, s * ow * 0.32 + 0.02, 0.16, d - 0.12); }
      for (let i = 0; i < 3; i++) g.rod([-ow * 0.3, 0.14 + i * 0.08, d - 0.2 + i * 0.02], [ow * 0.3, 0.14 + i * 0.08, d - 0.2 + i * 0.02], 0.012, 0.012, 4, false);
      g.m(o.cold ? 'minor_ash' : 'minor_coals'); ell(g, 0, 0.14, fz, ow * 0.28, 0.1, 0.18, 10);
      g.m('bark').c(0.45);
      g.rod([-ow * 0.28, 0.26, fz], [ow * 0.28, 0.28, fz + 0.05], 0.07, 0.06, 7); g.rod([-ow * 0.22, 0.36, fz + 0.1], [ow * 0.2, 0.33, fz - 0.1], 0.06, 0.06, 7); g.rod([-ow * 0.1, 0.27, fz - 0.12], [ow * 0.26, 0.4, fz + 0.05], 0.055, 0.05, 7); g.c(1);
      if (o.over) o.over(g, w, h + 0.1, d - 0.25);
    });
    if (o.cold) return null;
    const fs = [R.sprite('fire', 0, 0.2, d * 0.52, ow * 0.34, oh * 0.6, { i: 1.1, min: 0.7 }), R.sprite('fire', ow * 0.13, 0.2, d * 0.45, ow * 0.22, oh * 0.45, { i: 0.8, min: 0.7 }), R.sprite('fire', -ow * 0.14, 0.2, d * 0.5, ow * 0.2, oh * 0.4, { i: 0.8, min: 0.7 })];
    const l = R.light(0, 0.8, d + 0.7, { i: o.light || 26, r: o.r || 12, color: FIRE, flicker: 0.18, mode: 'fire', size: 0.6 });
    R.glow(0, 0.03, d + 1.3, 2.4, [0, 1, 0], FIRE, 0.05, { min: 0.7 });
    R.emit(0, 0.5, d * 0.5, { rate: 6, box: [0.5, 0.1, 0.2], velocity: [0, 0.9, 0.05], speed: 0.3, life: 1.6, size: 0.02, sizeEnd: 0.005, color: [1, 0.5, 0.15], alpha: 1, alphaEnd: 0, intensity: 3, turbulence: 0.6, shape: 'spark', maxDistance: 25 });
    R.flame(fs, { light: l, kind: 'torch', tags: ['hearth', 'fire'] });
    return l;
  });
}

/** Lectern with an open book; reader stands at +Z. */
export function lectern(R, x, z, yaw, o = {}) {
  R.at(x, o.y || 0, z, yaw, () => {
    R.post(0, 0, 0.28, 1.2, { walk: false });
    R.geo((g) => {
      const mat = o.mat || 'minor_walnut'; g.m(mat);
      for (let i = 0; i < 4; i++) g.in(0, 0, 0, (i / 4) * TAU + PI / 4, () => g.prism([[0, 0], [0.34, 0], [0.34, 0.06], [0.15, 0.12], [0.06, 0.3], [0, 0.3]], -0.035, 0.035, { bevel: 0.01 }));
      turned(g, 0, 0.1, 0, 0.95, 0.06, 'bal', 10);
      g.in(0, 1.12, 0, [0.4, 0, 0], () => {
        g.m(mat); g.bb(0, 0, 0, 0.66, 0.04, 0.48, 0.012); g.bb(0, 0.03, 0.23, 0.66, 0.05, 0.025, 0.008);
        if (o.art) { g.in(0, 0.022, 0, () => { art(g, o.art); g.fit([-0.2, 0, 0.2], [0.2, 0, 0.2], [0.2, 0, -0.2], [-0.2, 0, -0.2], [0, 1, 0]); }); }
        else g.in(0, 0.02, 0, () => openBookG(g, 0.52, 0.36, o.col || SPINES[0]));
      });
      if (o.cloth) { g.m('minor_velvet').c(o.cloth); g.in(0, 0, -0.23, PI, () => cloth(g, -0.2, 0.2, 0.7, 1.2, 0.01, { folds: 3, amp: 0.015, twoSided: true, hem: (u) => Math.abs(u - 0.5) * 0.2 })); g.c(1); }
    });
  });
}
/** Globe on a stand. Returns nothing; o.spin makes it a mover. */
export function globeG(g, r, name) {
  art(g, name);
  g.surf(32, 16, (u, v) => { const a = u * TAU, b = (v - 0.5) * PI * 0.999; return [Math.cos(b) * Math.cos(a) * r, Math.sin(b) * r, -Math.cos(b) * Math.sin(a) * r]; }, { wrap: true, uv: (u, v) => [u, v] });
}
export function globeStand(g, r, y, mat = 'minor_walnut') {
  g.m(mat);
  for (let i = 0; i < 3; i++) g.in(0, 0, 0, (i / 3) * TAU, () => { limb(g, [[0, y * 0.45, 0], [r * 0.6, y * 0.3, 0], [r * 0.9, 0.08, 0], [r * 1.05, 0.04, 0]], 0.035, 0.025, 6); turned(g, r * 1.15, y * 0.35, 0, y * 0.65, 0.03, 'bal', 6); limb(g, [[r * 0.6, y * 0.3, 0], [r * 1.15, y * 0.36, 0]], 0.025, 0.025, 5); });
  turned(g, 0, y * 0.3, 0, y * 0.7 - r - 0.02, 0.06, 'vase', 8);
  band(g, 0, y, 0, r * 1.35, 0.035, r * 0.25, 28);
  g.m('minor_brass'); g.in(0, y, 0, [0, 0, 0.41], () => { ringV(g, 0, 0, 0, r * 1.07, 0.012, 28, 4); g.rod([0, -r * 1.07, 0], [0, r * 1.1, 0], 0.008, 0.008, 4); });
}

/** Wall clock with moving hands. */
export function wallClock(R, x, y, r = 0.3, o = {}) {
  R.geo((g) => {
    g.m(o.mat || 'minor_walnut'); zAxis(g, x, y, 0, () => g.lathe([[r * 1.2, 0], [r * 1.2, 0.06], [r * 1.1, 0.09], [r, 0.09], [r, 0.06]], { seg: o.seg || 24, flat: !!o.seg }));
    g.m('minor_brass'); ringV(g, x, y, 0.085, r * 1.02, r * 0.04, 24, 4);
    art(g, 'clock'); g.fill(circ(x, y, r, 24).slice(0, 24), 0.065, 1, (p) => [(p[0] - x) / r / 2 + 0.5, (p[1] - y) / r / 2 + 0.5]);
  });
  const W = R.W;
  const hour = () => W.ctx?.world?.hour ?? 10.2;
  const hand = (len, wd, f) => R.mover(x, y, 0.075, 0, (g) => { g.m('minor_iron'); g.prism([[-wd, -len * 0.15], [wd, -len * 0.15], [wd * 0.6, len * 0.8], [0, len], [-wd * 0.6, len * 0.8]], 0, 0.006); discZ(g, 0, 0, 0.008, wd * 1.6, 8); }, () => ({ rz: -f(hour()) * TAU }), { key: `minor_hand${len}${wd}`, pad: 0.5 });
  hand(r * 0.55, r * 0.04, (h) => (h % 12) / 12); hand(r * 0.82, r * 0.028, (h) => h % 1);
}

/** Find a free spot on a wall and run fn there. */
export function onFree(R, w, u, half, y0, y1, fn, o = {}) {
  const map = wallMap(R, w), q = map.near(u, half, y0, y1, o);
  if (q === null) return null;
  if (o.take !== false) map.take(q - half, q + half, y0, y1);
  w.at(q, () => fn(q), o.d || 0);
  return q;
}
export { bookStack, scrollG, smooth, brace, timber, bar2, pinnacle, annulusZ, xAxis, spindle, starRelief, topAt, ell };
