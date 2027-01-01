// Roof generators. Roof frame: X along the ridge, Z across, origin at eave level centre.
import { TAU, clamp, hash, lerp, norm, sub, cross, gravityFrame } from '../core/geo.js';
import * as K from '../kit/parts.js';
import * as L from './kitlib.js';
import { opening, PROF } from '../kit/arch.js';
import { isStoneRoof } from './styles.js';

/** Record a planar roof/wall quad for near-field relief. pts in g's frame: p0 bottom-left, p1 bottom-right, p2 top-right, p3 top-left. */
export function reliefQuad(C, mat, p0, p1, p2, p3, o = {}) {
  if (!C.rec) return;
  const g = C.g, W = [p0, p1, p2, p3].map((p) => g.tp(...p));
  const n = norm(cross(sub(W[2], W[0]), sub(W[3], W[1])));
  C.relief.push({ mat, q: W, n, kind: o.kind || 'roof', ...o });
}

/** A roof slope quad (auto uv) that also registers for relief. */
export function slope(C, mat, p0, p1, p2, p3, relief = true) {
  const g = C.g; g.mat(mat);
  if (p2[0] === p3[0] && p2[1] === p3[1] && p2[2] === p3[2]) g.triangle(p0, p1, p2); else g.quad(p0, p1, p2, p3);
  if (relief && C.rec) reliefQuad(C, mat, p0, p1, p2, p3);
}

export function ridge(C, x0, x1, y, z = 0, o = {}) {
  const g = C.g, s = o.s ?? 0.22;
  g.mat(o.mat || 'leadwork');
  if (g.lod >= 2) return;
  g.slabX([[z - s * 1.4, y - s], [z + s * 1.4, y - s], [z + s * 0.5, y + s * 0.6], [z - s * 0.5, y + s * 0.6]], x0, x1);
  if (o.crest && C.rec) { const n = Math.floor((x1 - x0) / 2); for (let i = 0; i < n; i++) C.put('crest', x0 + (i + 0.5) * ((x1 - x0) / n), y + s * 0.4, z, { s: [(x1 - x0) / n / 2, o.crest, 1] }); }
}

/**
 * Gabled roof. o: {len, span, h, mat, wall, trim, gable, eave (overhang), kick, ends:[bool,bool], crest, sag}
 * Eave line of the wall is at z=±span/2, y=0.
 */
export function gableRoof(C, o) {
  const g = C.g, { len, span, h, mat = 'slate', wall = 'earlyEnglish', trim = 'trim', gable = 'coped', eave = 0.6 } = o;
  const hx = len / 2, hz = span / 2, sl = h / hz, ends = o.ends || [true, true];
  const over = gable === 'plain' ? 0.4 : -0.3;
  const x0 = -hx - (ends[0] ? over : 0), x1 = hx + (ends[1] ? over : 0);
  const kick = o.kick ?? (eave > 0.2 && g.lod < 2 ? 1 : 0);
  const ridgeMat = mat === 'stoneslate' ? trim : 'leadwork';
  for (const s of [1, -1]) {
    const Q = (za, ya, zb, yb, rel) => { if (s > 0) slope(C, mat, [x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb], rel); else slope(C, mat, [x1, ya, -za], [x0, ya, -za], [x0, yb, -zb], [x1, yb, -zb], rel); };
    let ze = hz + eave, ye = -eave * sl;
    if (kick) {
      const kz = Math.min(1.6, hz * 0.2), ky = kz * sl; ye = -eave * sl * 0.55;
      Q(ze, ye, hz - kz, ky, false); Q(hz - kz, ky, 0, h, true);
    } else Q(ze, ye, 0, h, true);
    if (eave > 0.05 && g.lod < 2) {
      // fascia and soffit
      g.mat(mat === 'stoneslate' ? trim : 'timber_h');
      const A = [x0, ye, s * ze], Bq = [x1, ye, s * ze], dn = 0.18;
      const a2 = [x0, ye - dn, s * ze], b2 = [x1, ye - dn, s * ze], a3 = [x0, ye - dn, s * (hz - 0.2)], b3 = [x1, ye - dn, s * (hz - 0.2)];
      if (s > 0) { g.quad(a2, b2, Bq, A); g.ao(0.5).quad(a3, b3, b2, a2); } else { g.quad(b2, a2, A, Bq); g.ao(0.5).quad(b3, a3, a2, b2); }
      g.ao(1);
    }
    if (eave > 0.05) C.ice([x0, ye - 0.15, s * ze], [x1, ye - 0.15, s * ze], 1);
  }
  ridge(C, x0, x1, h, 0, { mat: ridgeMat, crest: o.crest, s: clamp(span / 60, 0.18, 0.4) });
  for (const e of [0, 1]) {
    if (!ends[e]) continue;
    const s = e ? 1 : -1;
    g.at(s * hx, 0, 0, s * Math.PI / 2);
    if (o.gableFn) o.gableFn(e, hz, h);
    else K.gable(g, hz, h, gable, { wall, trim, t: 0.7, up: clamp(span / 30, 0.4, 1.0) });
    g.pop();
  }
}

/** Hipped or pyramidal roof. */
export function hipRoof(C, o) {
  const g = C.g, { len, span, h, mat = 'slate', eave = 0.7 } = o;
  const hx = len / 2 + eave, hz = span / 2 + eave, y0 = -eave * (h / (span / 2)) * 0.6;
  const hip = o.pyramid ? hx : Math.min(hx, o.hip ?? hz), rx = hx - hip;
  const k = o.kick ?? 0.12;
  // bell-cast lower band
  const kx = hx - hip * k * 1.5, kz = hz - hz * k * 1.5, ky = lerp(y0, h, k * 0.9);
  const ring = (ax, az, y) => [[-ax, y, az], [ax, y, az], [ax, y, -az], [-ax, y, -az]];
  const R0 = ring(hx, hz, y0), R1 = ring(kx, kz, ky), T = [[-rx, h, 0], [rx, h, 0], [rx, h, 0], [-rx, h, 0]];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    slope(C, mat, R0[i], R0[j], R1[j], R1[i], false);
    slope(C, mat, R1[i], R1[j], T[j], T[i], true);
    if (g.lod < 2) {
      g.mat(mat === 'stoneslate' ? (o.trim || 'trim') : 'leadwork').beam(R1[i], T[i], 0.22, 0.22);
      g.mat('timber_h'); const a = R0[i], b = R0[j]; g.quad([a[0], y0 - 0.2, a[2]], [b[0], y0 - 0.2, b[2]], b, a);
    }
    C.ice([R0[i][0], y0 - 0.2, R0[i][2]], [R0[j][0], y0 - 0.2, R0[j][2]]);
  }
  if (g.lod < 2) g.mat('timber').ao(0.5).floor(-hx, -hz, hx, hz, y0 - 0.2, true);
  g.ao(1);
  if (rx > 0.3) { ridge(C, -rx, rx, h, 0, { crest: o.crest }); if (o.finials !== false) for (const s of [-1, 1]) L.fin(C, s * rx, h - 0.2, 0, o.fs ?? 1); }
  else if (o.finials !== false) L.fin(C, 0, h - 0.3, 0, o.fs ?? 1.2);
  return rx;
}

/** Lean-to roof rising toward -Z. */
export function shedRoof(C, o) {
  const g = C.g, { len, span, h, mat = 'slate', wall = 'rubble', eave = 0.5 } = o, hx = len / 2, hz = span / 2;
  slope(C, mat, [-hx - 0.3, -eave * h / span, hz + eave], [hx + 0.3, -eave * h / span, hz + eave], [hx + 0.3, h, -hz], [-hx - 0.3, h, -hz]);
  g.mat(wall).rect(-hx, 0, hx, h, -hz, true);
  g.triangle([hx, 0, hz], [hx, 0, -hz], [hx, h, -hz]); g.triangle([-hx, 0, -hz], [-hx, 0, hz], [-hx, h, -hz]);
  g.mat('timber').ao(0.5).quad([-hx, -0.1, hz], [hx, -0.1, hz], [hx, -eave * h / span - 0.1, hz + eave], [-hx, -eave * h / span - 0.1, hz + eave]); g.ao(1);
}

// ------------------------------------------------------------------ spires
/**
 * Dressed spire at origin. o: {kind, sides, mat, trim, crockets, lucarnes, tiers, finial, vane, flag, bands, lit}
 */
export function greatSpire(C, r, h, o = {}) {
  const g = C.g, mat = o.mat || 'slate', stone = isStoneRoof(mat), trim = o.trim || 'trim';
  const sides = o.sides ?? 8, kind = o.kind || 'spire';
  const rib = o.rib ?? (sides ? (stone ? trim : mat.startsWith('copper') ? 'bronze' : 'leadwork') : null);
  const f = K.spire(g, r, h, { kind, sides, mat, rib: r > 1.5 ? rib : null, stone, crockets: o.crockets, crocketMat: trim, bands: o.bands, phase: o.phase });
  C.count('spires');
  const ph = o.phase ?? (sides ? Math.PI / sides : 0);
  const apo = sides ? Math.cos(Math.PI / sides) : 1;
  // lucarnes
  const tiers = o.tiers ?? (r > 5 ? 2 : r > 2.8 ? 1 : 0);
  if (C.rec && tiers && kind !== 'ogee' && kind !== 'dome') for (let t = 0; t < tiers; t++) {
    const tt = (o.t0 ?? (kind === 'bell' || kind === 'flare' ? 0.18 : 0.1)) + t * 0.3, n = t ? 4 : (o.lucarnes ?? (r > 7 ? 8 : 4));
    const s = clamp((r * (1 - tt)) / 5.5, 0.6, 2.4);
    for (let i = 0; i < n; i++) {
      const a = ph + (sides ? Math.PI / sides : 0) + (i / n) * TAU + (t && sides ? TAU / sides : t ? 0.4 : 0);
      const rr = f(tt) * apo - 0.5 * s;
      g.at(Math.sin(a) * rr, tt * h, Math.cos(a) * rr, a);
      L.xlight(C, o.crockets || stone ? 'lucarne_c' : 'lucarne', 0, 0, 0, { s, lit: o.lit ?? 0.6, pal: o.pal });
      g.pop();
    }
  }
  const fs = o.fs ?? clamp(r * 0.22, 0.5, 3);
  if (o.flag !== undefined) { g.mat('leadwork').cone(0, h - fs, 0, fs * 0.3, fs * 1.5, 6); L.flagAt(C, 0, h, 0, 3 + fs * 2, 3 + fs * 1.8, o.flag, o.keepFlag); }
  else if (o.vane !== undefined) { g.mat('leadwork').cone(0, h - fs, 0, fs * 0.3, fs * 1.6, 6); C.addVane(0, h + fs * 0.3, 0, clamp(fs * 1.1, 0.8, 2.5), o.vane); }
  else if (stone && o.crockets) { g.mat(trim); K.stoneFinial(g, 0, h - fs * 1.2, 0, fs * 1.6); }
  else if (o.finial !== false) L.fin(C, 0, h - fs * 0.6, 0, fs);
  return f;
}

/** Open or glazed lantern stage (drum) of n sides. Returns nothing; draws from y=0 to h. */
export function lanternStage(C, r, h, o = {}) {
  const g = C.g, n = o.sides || 8, wall = o.wall || 'earlyEnglish', trim = o.trim || 'trim', ph = o.phase ?? Math.PI / n;
  const apo = r * Math.cos(Math.PI / n), fw = 2 * r * Math.sin(Math.PI / n);
  const nw = o.per || (fw > 7 ? 2 : 1), ww = (fw / nw) * (o.fill ?? 0.55), wh = h * (o.wh ?? 0.68), wy = h * (o.wy ?? 0.16);
  const op = opening(o.arch || 'lancet', ww, wh, g.L(6, 3, 2));
  for (let i = 0; i < n; i++) {
    const a = ph + ((i + 0.5) / n) * TAU;
    g.at(Math.sin(a) * apo, 0, Math.cos(a) * apo, a);
    const holes = []; for (let k = 0; k < nw; k++) holes.push({ x: (k - (nw - 1) / 2) * (fw / nw) * 0.8, y: wy, op });
    g.mat(wall);
    if (g.lod >= 2 && !o.open) { g.rect(-fw / 2, 0, fw / 2, h); for (const q of holes) { g.at(q.x, q.y, 0); L.glaze(C, op, 0.05, { lit: o.lit ?? 0.8, group: o.group, gain: o.gain }); g.pop(); } }
    else {
      K.wallWithHoles(g, -fw / 2 - 0.01, 0, fw / 2 + 0.01, h, holes);
      const d = o.open ? 0.7 : 0.4;
      if (o.open) { g.at(0, 0, -d, Math.PI); K.wallWithHoles(g, -fw / 2, 0, fw / 2, h, holes.map((q) => ({ ...q, x: -q.x }))); g.pop(); }
      for (const q of holes) {
        g.at(q.x, q.y, 0); g.mat(trim); const v0 = g.nv;
        g.sweep(op.path, g.lod ? [[0, -d, 0.6], [0.15, 0.03]] : [[0, -d, 0.55], [0, -0.15, 0.7], [0.1, 0.02], [0.22, 0.08], [0.3, 0]]);
        g.floor(-ww / 2, -d, ww / 2, 0, 0);
        if (!o.open) { L.glaze(C, op, -d + 0.02, { lit: o.lit ?? 0.8, group: o.group, gain: o.gain, glow: o.glow, temp: o.temp, v0, flags: ww > 1.3 ? 128 : 0 }); if (ww > 1.3 && g.lod < 2) { const m = clamp(ww * 0.05, 0.08, 0.2); g.mat(trim).box(-m, 0, -d, m, wh * 0.8, -d + 0.18, 'zyY'); if (wh > 4) g.box(-ww / 2, wh * 0.4, -d, ww / 2, wh * 0.4 + m * 1.6, -d + 0.15, 'z'); } }
        g.pop();
      }
    }
    if (o.gablets) { g.at(0, h, 0); K.gable(g, fw / 2, fw * (o.gablets === true ? 0.9 : o.gablets), o.crockets ? 'crocketed' : 'coped', { wall, trim, t: 0.5, up: 0.2, finial: fw > 2.5 }); g.pop(); }
    g.pop();
    // corner shafts / pinnacles
    const c = ph + (i / n) * TAU, cx = Math.sin(c) * r, cz = Math.cos(c) * r;
    if (g.lod < 2) g.mat(trim).cyl(cx, 0, cz, clamp(r * 0.06, 0.12, 0.5), clamp(r * 0.06, 0.12, 0.5), h, 6, { top: false });
    if (o.pins) L.pin(C, cx, h - 0.2, cz, o.pins, o.pinKind || 'needle', { yaw: c });
  }
  g.mat(trim);
  g.lathe(PROF.cornice(h, clamp(r * 0.07, 0.2, 0.6), g.lod, -0.8).map((p) => [r + p[0], p[1]]), { seg: n, a0: ph, flat: true });
  if (o.base !== false) g.lathe([[r + 0.3, -0.5], [r + 0.3, 0.3], [r - 0.05, 0.7]], { seg: n, a0: ph, flat: true });
  if (o.open) { g.mat(wall).lathe([[apo, 0], [0, 0]], { seg: n, a0: ph }); g.ao(0.5).lathe([[0, h - 0.3], [apo, h - 0.3]], { seg: n, a0: ph }); g.ao(1); }
}

/** Caged beacon fire standing at the origin. */
export function beacon(C, r, h, o = {}) {
  const g = C.g, grp = o.group || 'castle:lamps', n = g.L(8, 6, 4);
  g.mat('trim_dark').lathe([[r * 1.1, 0], [r * 1.1, h * 0.08], [r * 0.6, h * 0.14], [r * 0.45, h * 0.4], [r * 0.8, h * 0.48]], { seg: n });
  g.mat('iron').lathe([[r * 0.3, h * 0.46], [r * 0.9, h * 0.55], [r, h * 0.66]], { seg: n });
  g.mat('ember').group(grp).lathe([[r * 0.9, h * 0.64], [r * 0.5, h * 0.72], [0, h * 0.75]], { seg: n });
  g.mat(o.mat || 'beacon').group(grp).lathe([[r * 0.62, h * 0.66], [r * 0.7, h * 0.76], [r * 0.4, h * 0.92], [0, h * 1.08]], { seg: n });
  g.group(null);
  if (g.lod < 2) { g.mat('iron'); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.beam([Math.sin(a) * r, h * 0.64, Math.cos(a) * r], [Math.sin(a) * r * 0.8, h, Math.cos(a) * r * 0.8], r * 0.08); } g.lathe([[r * 0.85, h * 0.98], [r * 0.85, h * 1.02], [r * 0.75, h * 1.02]], { seg: 8 }); }
  C.addFire(0, h * 0.7, 0, r * 1.6);
}

/** Slender roof flèche. */
export function fleche(C, r, h, o = {}) {
  const g = C.g, mat = o.mat || 'lead', body = h * 0.3, below = o.below ?? r * 2.5;
  g.mat(mat).lathe([[r * 1.5, -below], [r * 1.05, 0], [r, body * 0.25]], { seg: 8, a0: Math.PI / 8, flat: true });
  g.at(0, body * 0.25, 0);
  lanternStage(C, r, body * 0.75, { wall: mat === 'lead' || mat.startsWith('copper') ? 'leadwork' : mat, trim: 'leadwork', open: o.open ?? true, pins: h * 0.16, gablets: r > 1.2 ? 0.8 : false, base: false, fill: 0.6, lit: 0.9 });
  g.move(0, body * 0.75, 0);
  greatSpire(C, r * 1.08, h - body, { mat, kind: 'needle', tiers: 0, crockets: false, vane: o.vane, flag: o.flag, rib: 'leadwork' });
  g.pop();
}

/** Broach spire on a square base of half-width hw. */
export function broachSpire(C, hw, h, o = {}) {
  const g = C.g, r = hw / Math.cos(Math.PI / 8), mat = o.mat || 'earlyEnglish';
  const f = greatSpire(C, r, h, { ...o, mat, sides: 8, phase: Math.PI / 8 });
  g.mat(mat);
  const bh = 0.22, br = f(bh);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * TAU) / 4, c = [Math.sin(a) * hw * Math.SQRT2, 0, Math.cos(a) * hw * Math.SQRT2];
    const p = (k) => [Math.sin(a + k * Math.PI / 8) * r, 0, Math.cos(a + k * Math.PI / 8) * r];
    const t = [Math.sin(a) * br * 0.93, bh * h, Math.cos(a) * br * 0.93];
    g.triangle(p(-1), c, t); g.triangle(c, p(1), t);
  }
  return f;
}
