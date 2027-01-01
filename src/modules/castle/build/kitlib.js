// Instanced kit library and placement helpers shared by all generators.
import { TAU, clamp, hash, lerp } from '../core/geo.js';
import * as K from '../kit/parts.js';
import { opening, PROF, surroundProfile, hoodProfile, spandrels, circle, foil, bar } from '../kit/arch.js';
import { tracery, emitTracery } from '../kit/tracery.js';
import { cluster, warmth, clusterGroup, warmRGB, spill } from '../core/night.js';

let SC = null; // sculpture module, optional
export function setSculpture(m) { SC = m; }
export const hasSculpt = () => !!SC;

const PIN = { needle: [1, 7], crocketed: [1, 6], stout: [1, 4.5] };

export function defineKit(C) {
  for (const [k, [w, h]] of Object.entries(PIN)) C.def('pin_' + k, (g) => K.pinnacle(g, w, h, k), { dist: [45, 160, 2500], shadowDist: 300 });
  C.def('pin_s_needle', (g) => K.pinnacle(g, 0.5, 3.5, 'needle'), { dist: [30, 100, 900], shadowDist: 120 });
  C.def('pin_s_crocketed', (g) => K.pinnacle(g, 0.5, 3, 'crocketed'), { dist: [30, 100, 900], shadowDist: 120 });
  for (const k of ['plain', 'pierced', 'rough']) C.def('merlon_' + k, (g) => K.merlon(g, 1.7, 1.1, 0.55, k), { dist: [50, 180, 2500], shadowDist: 250 });
  C.def('corbel', (g) => { g.mat('$trim'); K.corbel(g, 0.4, 0.8, 1.4, 3); }, { dist: [40, 160], shadowDist: 60 });
  C.def('corbel_s', (g) => { g.mat('$trim'); K.corbel(g, 0.28, 0.35, 0.5, 2); }, { dist: [30, 100], shadow: false });
  C.def('finial', (g) => K.finial(g, 0, 0, 0, 1), { dist: [50, 200, 2000], shadow: false });
  C.def('sfinial', (g) => { g.mat('$trim'); K.stoneFinial(g, 0, 0, 0, 0.8); }, { dist: [40, 140, 900], shadow: false });
  C.def('lantern', (g) => K.wallLantern(g, 1.3), { dist: [40, 120, 700], shadow: false });
  C.def('lamppost', (g) => K.lampPost(g, 3.4, 1.4), { dist: [40, 120, 600], shadowDist: 40 });
  C.def('brazier', (g) => K.brazier(g, 1.2), { dist: [40, 120, 500], shadow: false });
  C.def('torch', (g) => K.torch(g, 1.2), { dist: [30, 90, 300], shadow: false });
  C.def('lhead', (g) => K.lanternHead(g, 0, 0, 0, 1.4), { dist: [40, 120, 700], shadow: false });
  // chimneys
  const CH = { stack: { kind: 'stack', h: 6, w: 2.4, d: 1.1, pots: 3 }, stack2: { kind: 'stack', h: 6, w: 1.7, d: 1.0, pots: 2 }, stack4: { kind: 'stack', h: 6, w: 3.4, d: 1.2, pots: 4 },
    square: { kind: 'square', h: 6, w: 2, d: 1.6 }, octagonal: { kind: 'octagonal', h: 6, w: 1.8, d: 1.6 }, round: { kind: 'round', h: 6, w: 2, d: 1.8 }, cluster: { kind: 'cluster', h: 6, w: 2.4, d: 1.1, pots: 3 }, cluster5: { kind: 'cluster', h: 6, w: 4, d: 1.3, pots: 5 }, twin: { kind: 'twin', h: 6, w: 3.2, d: 1.3 } };
  for (const [k, o] of Object.entries(CH)) { C.def('ch_' + k, (g) => K.chimney(g, { ...o, below: 8 }), { dist: [60, 220, 3000], shadowDist: 400 }); C.def('chs_' + k, (g) => K.chimney(g, { ...o, below: 1.3 }), { dist: [60, 220, 3000], shadowDist: 400 }); }
  // small lights
  C.def('slit', (g) => K.slit(g, 0.3, 1.8, 1, null), { dist: [40, 140, 1500], shadow: false });
  C.def('slit_d', (g) => K.slit(g, 0.22, 1.7, 0, null, { cross: true }), { dist: [40, 120], shadow: false });
  C.def('xwin', (g) => xwin(g, 1.0, 2.2, 'lancet'), { dist: [45, 160, 3000], shadow: false });
  C.def('xwin_r', (g) => xwin(g, 1.0, 2.0, 'round'), { dist: [45, 160, 3000], shadow: false });
  C.def('xwin_f', (g) => xwin(g, 1.0, 1.6, 'flat'), { dist: [45, 160, 3000], shadow: false });
  C.def('xwin_o', (g) => xwin(g, 1.2, 1.2, 'circle'), { dist: [45, 160, 2000], shadow: false });
  C.def('xwin_b', (g) => xwin(g, 1.8, 4.2, 'gothic', 'y'), { dist: [50, 180, 3500], shadow: false });
  C.def('xwin_p', (g) => pair(g, 'lancet', 0.7, 2.4), { dist: [45, 160, 2500], shadow: false });
  C.def('xwin_pr', (g) => pair(g, 'round', 0.75, 2.0), { dist: [45, 160, 2500], shadow: false });
  C.def('xwin_pf', (g) => pair(g, 'flat', 0.65, 1.7), { dist: [45, 160, 2500], shadow: false });
  C.def('blocked', (g) => blocked(g, 1.6, 3.2, 'round'), { dist: [40, 140, 500], shadow: false });
  C.def('blocked_f', (g) => blocked(g, 1.7, 2.5, 'flat'), { dist: [40, 140, 500], shadow: false });
  C.def('blocked_g', (g) => blocked(g, 1.5, 3.4, 'gothic'), { dist: [40, 140, 500], shadow: false });
  C.def('blind', (g) => blind(g, 1.4, 4, 'lancet'), { dist: [40, 150, 600], shadow: false });
  C.def('blind_r', (g) => blind(g, 1.6, 3.4, 'round'), { dist: [40, 150, 600], shadow: false });
  C.def('lucarne', (g) => K.lucarne(g, 1.6, 2.4, 4, { win: 1 }), { dist: [60, 200, 2500], shadowDist: 150 });
  C.def('lucarne_c', (g) => K.lucarne(g, 1.6, 2.4, 4, { win: 1, crockets: true }), { dist: [60, 200, 2500], shadowDist: 150 });
  for (const k of ['plain', 'gablet', 'flat', 'pediment', 'crow']) { C.def('dorm_' + k, (g) => dormer(g, k), { dist: [60, 200, 2500], shadowDist: 200 }); C.def('dorms_' + k, (g) => dormer(g, k, 3.4), { dist: [60, 200, 2500], shadowDist: 200 }); }
  C.def('lucarne_s', (g) => K.lucarne(g, 1.6, 2.4, 2, { win: 1 }), { dist: [60, 200, 2500], shadowDist: 150 });
  C.def('crest', (g) => crest(g), { dist: [60, 220, 1200], shadowDist: 100 });
  C.def('niche', (g) => K.niche(g, 1.3, 3.2, { proj: 0.6 }), { dist: [50, 180], shadowDist: 60 });
  C.def('tie', (g) => { g.mat('iron'); for (const s of [-1, 1]) g.beam([-0.3 * s, -0.4, 0.03], [0.3 * s, 0.4, 0.03], 0.07, 0.05); g.box(-0.08, -0.08, 0, 0.08, 0.08, 0.1, 'z'); }, { dist: [50], shadow: false });
  C.def('spout', (g) => { g.mat('$trim'); g.box(-0.18, -0.3, -0.3, 0.18, 0, 0.9, 'z'); g.mat('dark').floor(-0.08, 0, 0.08, 0.9, 0.005); }, { dist: [50, 200], shadow: false });
  if (SC) {
    const n = SC.SCULPT || {};
    for (let i = 0; i < (n.gargoyle || 0); i++) C.def('garg' + i, (g) => SC.gargoyle(g, i, 1.6), { dist: [30, 110, 400], shadowDist: 40, sculpt: [[0, -0.3, 0.5], [0, -0.3, 1.2]] });
    for (let i = 0; i < (n.grotesque || 0); i++) C.def('grot' + i, (g) => SC.grotesque(g, i, 0.6), { dist: [22, 70], shadow: false, sculpt: [[0, 0, 0.2]] });
    for (let i = 0; i < (n.statue || 0); i++) C.def('stat' + i, (g) => SC.statue(g, i, 2.4), { dist: [30, 110, 400], shadowDist: 40, sculpt: [[0, 0.5, 0], [0, 1.2, 0], [0, 1.9, 0]] });
    for (let i = 0; i < (n.beast || 0); i++) C.def('beast' + i, (g) => SC.beast(g, i, 2.0), { dist: [35, 130, 550], shadowDist: 80, sculpt: [[0, 0.4, 0], [0, 1, 0], [0, 1.6, 0]] });
    for (let i = 0; i < (n.relief || 0); i++) C.def('relief' + i, (g) => SC.relief(g, i, 2.4, 1.8), { dist: [28, 90, 250], shadow: false, sculpt: [[0, 0.4, 0.1], [0, 1.4, 0.1]] });
  }
}

/** Applied small window with a proud frame giving apparent recess. */
export function xwin(g, w, h, kind, tr) {
  const op = opening(kind, w, h, g.L(5, 3, 2));
  g.mat('window').user(1, 0).fill(op.outline(), 0.03, false, (a, b) => [a, b]); g.user(0, 0);
  if (g.lod >= 2) return;
  const v0 = g.nv;
  g.mat('$trim');
  const f = 0.18 + w * 0.06, p = kind === 'flat' ? 0.32 : 0.26;
  g.sweep(op.path, g.lod ? [[0, 0.02, 0.45], [f * 0.6, p], [f + 0.1, -0.3]] : [[0, 0.02, 0.4], [0, p * 0.55, 0.55], [f * 0.5, p * 0.9, 0.9], [f * 0.7, p], [f + 0.08, p], [f + 0.12, -0.3, 0.8]], { closed: op.closed });
  if (!op.round) g.box(-w / 2 - f - 0.15, -0.2, -0.3, w / 2 + f + 0.15, 0, p + 0.1, 'z');
  if (kind === 'flat') g.box(-w / 2 - f - 0.15, h + f * 0.6, -0.3, w / 2 + f + 0.15, h + f + 0.22, p + 0.06, 'z');
  spill(g, v0, 0, null, 0.03, 0.6, w, h);
  if (tr) emitTracery(g, tracery(op, tr, { lod: g.lod + 0 }).bars, 0.13, 0.16, 0.18);
  else if (kind === 'flat') g.box(-0.07, 0, 0.02, 0.07, h, 0.2, 'zyY');
}
/** Coupled lights under one relieving arch or shared lintel. */
function pair(g, kind, w, h) {
  const op = opening(kind, w, h, g.L(4, 2, 2)), gap = 0.28, off = (w + gap) / 2, W = w * 2 + gap;
  for (const s of [-1, 1]) { g.at(s * off, 0, 0); g.mat('window').user(1, 0).fill(op.outline(), 0.03, false, (a, b) => [a, b]); g.user(0, 0); g.pop(); }
  const p = 0.26;
  if (g.lod >= 2) { g.mat('$trim').box(-gap / 2, 0, 0, gap / 2, h, 0.1, 'zyY'); return; }
  const v0 = g.nv;
  g.mat('$trim');
  for (const s of [-1, 1]) { g.at(s * off, 0, 0); g.sweep(op.path, g.lod ? [[0, 0.02, 0.45], [0.14, p]] : [[0, 0.02, 0.4], [0, p * 0.5, 0.6], [0.14, p, 0.9]]); g.pop(); }
  g.box(-gap / 2, 0, 0, gap / 2, op.spring, p * 0.9, 'zyY');
  g.box(-W / 2 - 0.4, -0.22, -0.3, W / 2 + 0.4, 0, p + 0.12, 'z');
  if (kind === 'flat') {
    g.box(-W / 2 - 0.4, h + 0.1, -0.3, W / 2 + 0.4, h + 0.5, p + 0.08, 'z');
    for (const s of [-1, 1]) g.box(s * (W / 2 + 0.1), 0, -0.3, s * (W / 2 + 0.32), h + 0.1, p, 'zyY');
  } else {
    const enc = opening(kind === 'round' ? 'round' : 'drop', W + 0.3, h + 0.75, g.L(6, 3, 2), { maxRise: (W + 0.3) * 0.5 });
    g.at(0, 0, 0);
    g.mat('$wall').ao(0.6).fill(enc.path, 0.012).ao(1);
    g.mat('$trim').sweep(enc.path, g.lod ? [[0, 0, 0.5], [0.1, p + 0.06], [0.28, -0.3]] : [[0, 0, 0.45], [0, p, 0.7], [0.08, p + 0.08], [0.22, p + 0.08], [0.28, -0.3]]);
    g.pop();
  }
  spill(g, v0, 0, null, 0.03, 0.6, W, h);
}
function blocked(g, w, h, kind) {
  const op = opening(kind, w, h, g.L(6, 3, 2));
  g.mat('infill').ao(0.85).fill(op.path, 0.02).ao(1);
  if (g.lod >= 2) return;
  g.mat('$trim').tint(0.9);
  g.sweep(op.path, [[0, 0.0, 0.6], [0.05, 0.1], [0.3, 0.1], [0.33, -0.3]]);
  g.box(-w / 2 - 0.35, -0.2, -0.3, w / 2 + 0.35, 0, 0.16, 'z'); g.tint(1);
}
function blind(g, w, h, kind) {
  const op = opening(kind, w, h, g.L(5, 3, 2));
  g.mat('$wall').ao(0.6).tint(0.85).fill(op.path, 0.02).reset();
  if (g.lod >= 2) return;
  g.mat('$trim');
  g.sweep(op.path, g.lod ? [[0, 0, 0.6], [0.08, 0.16], [0.2, -0.3]] : [[0, 0, 0.55], [0, 0.1, 0.7], [0.06, 0.17], [0.14, 0.17], [0.2, 0.1], [0.22, -0.3]]);
  g.box(-w / 2 - 0.2, -0.12, -0.3, w / 2 + 0.2, 0, 0.2, 'z');
}
function crest(g) { // 2 m of ridge cresting along X
  g.mat('iron');
  g.box(-1, 0, -0.04, 1, 0.12, 0.04, 'y');
  if (g.lod >= 2) { g.quad([-1, 0.1, 0], [1, 0.1, 0], [1, 0.5, 0], [-1, 0.5, 0]); g.quad([1, 0.1, 0], [-1, 0.1, 0], [-1, 0.5, 0], [1, 0.5, 0]); return; }
  for (let i = 0; i < 4; i++) {
    const x = -0.75 + i * 0.5, h = i % 2 ? 0.7 : 1.05;
    g.box(x - 0.025, 0.1, -0.025, x + 0.025, h, 0.025, 'yY');
    g.taper(x, 0, h, h + 0.25, 0.1, 0.1, 0, 0);
    if (g.lod === 0) { g.slab([[x, h - 0.35], [x + 0.14, h - 0.2], [x, h - 0.05], [x - 0.14, h - 0.2]], -0.02, 0.02, { back: true }); g.sweep(circle(x + 0.25, 0.32, 0.2, 8), [[-0.02, 0.02], [0.02, 0.02], [0.02, -0.02], [-0.02, -0.02]], { closed: true }); }
  }
  g.box(-1, 0.55, -0.02, 1, 0.6, 0.02);
}

/** Dormer: front face at z=0, base y=0, extending back 7 m. */
export function dormer(g, kind, D = 7) {
  const w = kind === 'flat' ? 3.2 : 2.6, h = 2.8, hw = w / 2;
  const arch = kind === 'plain' ? 'round' : kind === 'gablet' ? 'gothic' : kind === 'flat' ? 'tudor' : 'flat';
  const op = opening(arch, kind === 'flat' ? 2.3 : 1.3, kind === 'flat' ? 1.7 : 2.0, g.L(5, 3, 2));
  const gh = kind === 'flat' ? 0.5 : kind === 'pediment' ? 1.3 : 2.0;
  const wall = kind === 'plain' ? 'leadwork' : '$wall';
  g.mat(wall);
  K.wallWithHoles(g, -hw, -1.5, hw, h, [{ x: 0, y: 0.5, op }]);
  g.at(0, 0.5, 0);
  g.mat('window').user(1, 0).fill(op.path, -0.25, false, (a, b) => [a, b]); g.user(0, 0);
  const v0 = g.nv;
  g.mat('$trim').sweep(op.path, g.lod ? [[0, -0.25, 0.6], [0.12, 0.04]] : [[0, -0.25, 0.55], [0, -0.05, 0.8], [0.06, 0.04], [0.2, 0.04], [0.22, 0]]);
  g.floor(-op.w / 2, -0.25, op.w / 2, 0, 0);
  if (g.lod < 2) spill(g, v0, 0, null, -0.25, 0.6, op.w, op.h);
  if (g.lod < 2) { g.box(-op.w / 2 - 0.25, -0.16, -0.1, op.w / 2 + 0.25, 0, 0.14, 'z'); g.box(-0.08, 0, -0.25, 0.08, op.h, -0.1, 'zyY'); if (kind === 'flat') for (const s of [-1, 1]) g.box(s * 0.6 - 0.05, 0, -0.25, s * 0.6 + 0.05, op.h, -0.12, 'zyY'); }
  g.pop();
  g.mat(kind === 'plain' || kind === 'flat' ? 'leadwork' : '$wall');
  g.quad([hw, -1.5, 0], [hw, -1.5, -D], [hw, h, -D], [hw, h, 0]);
  g.quad([-hw, -1.5, -D], [-hw, -1.5, 0], [-hw, h, 0], [-hw, h, -D]);
  g.at(0, h, 0);
  if (kind === 'crow') K.gable(g, hw, gh, 'crow', { t: 0.4 });
  else if (kind === 'gablet') { K.gable(g, hw, gh, 'coped', { t: 0.35, up: 0.3 }); if (g.lod < 2) for (const s of [-1, 1]) { g.mat('$trim').block(s * hw, -0.2, -0.1, 0.3, 1.0, 0.3); g.taper(s * hw, -0.1, 0.8, 2.2, 0.32, 0.32, 0, 0); } }
  else if (kind === 'pediment') { g.mat('$trim').slab([[-hw - 0.15, 0], [hw + 0.15, 0], [0, gh]], -0.3, 0.12, { back: true }); g.mould(-hw - 0.2, hw + 0.2, PROF.band(-0.1, 0.15, 0.15, 1)); if (g.lod < 2) { g.ball(0, gh + 0.15, -0.1, 0.2, 8); for (const s of [-1, 1]) g.ball(s * hw, 0.35, -0.1, 0.15, 6); } }
  else if (kind === 'plain') g.mat(wall).triangle([-hw, 0, 0], [hw, 0, 0], [0, gh, 0]);
  else g.mat('$trim').box(-hw - 0.1, -0.1, -0.2, hw + 0.1, 0.2, 0.15, 'z');
  g.mat(kind === 'flat' ? 'lead' : '$roof');
  const e = kind === 'plain' ? 0.25 : 0.15, z0 = kind === 'plain' ? 0.25 : -0.2;
  g.quad([hw + e, -e * 0.8, z0], [hw + e, -e * 0.8, -D], [0, gh, -D], [0, gh, z0]);
  g.quad([-hw - e, -e * 0.8, -D], [-hw - e, -e * 0.8, z0], [0, gh, z0], [0, gh, -D]);
  if (kind === 'plain' && g.lod < 2) { g.mat('timber').quad([hw + e, -e * 0.8 - 0.05, z0], [0, gh - 0.05, z0], [0, gh - 0.05, 0], [hw + e, -e * 0.8 - 0.05, 0]); g.quad([-hw - e, -e * 0.8 - 0.05, 0], [0, gh - 0.05, 0], [0, gh - 0.05, z0], [-hw - e, -e * 0.8 - 0.05, z0]); K.finial(g, 0, gh - 0.1, 0, 0.35); }
  g.pop();
}

// ------------------------------------------------------------------ placement helpers (in g's current frame)
const seedAt = (C, x, y, z) => { const p = C.g.tp(x, y, z); return hash(p[0], p[1], p[2]); };

export function pin(C, x, y, z, h = 6, kind = 'needle', o = {}) {
  if (!C.rec) return; kind = PIN[kind] ? kind : 'needle';
  const [w0, h0] = PIN[kind], s = h / h0, sw = (o.w ? o.w / w0 : s);
  if (h < 4 && kind !== 'stout') C.put('pin_s_' + kind, x, y, z, { s: [sw * 2, s * 2, sw * 2], yaw: o.yaw });
  else C.put('pin_' + kind, x, y, z, { s: [sw, s, sw], yaw: o.yaw });
  C.count('pinnacles');
}
export function merl(C, x, y, z, w = 1.7, kind = 'plain', h = 1.1, yaw = 0) { C.put('merlon_' + kind, x, y, z, { s: [w / 1.7, h / 1.1, 1], yaw }); }
export function fin(C, x, y, z, s = 1) { C.put('finial', x, y, z, { s }); }

/** Window record + group for a decorative light at the given point. */
export function xrec(C, x, y, z, w, h, o = {}) {
  const p = C.g.tp(x, y, z), r = hash(p[0], p[1], p[2]), r2 = hash(p[2], p[0], p[1]), r3 = hash(p[1], p[2], p[0]);
  const c = cluster(p), lit = o.lit ?? 0.6;
  // authored accents (explicit group or gain, or near-certain lights) keep their intent
  const accent = o.group !== undefined || o.gain !== undefined;
  const on = accent ? r2 < lit : r2 < clamp(lit * (0.04 + 1.8 * c * c) + (lit >= 0.95 ? 0.2 : 0), 0.02, 0.95);
  const temp = o.temp ?? clamp(warmth(p) * 0.85 + (r - 0.5) * 0.5, 0, 1);
  // lights the clusters leave dark wait in a group that only cinematic reveals switch on
  const spare = !on && !accent && r2 < lit;
  const gain = o.gain !== undefined ? o.gain * (1.2 + 0.6 * r3) : accent ? 0.8 + 1.2 * r3 : spare ? 0.55 + 1.3 * Math.pow(r3, 1.6) : (1.0 + 2.0 * c) * (0.45 + 1.4 * r3 * r3);
  const flags = (o.flags || 0) | (accent && o.gain >= 1.3 ? 512 : 0);
  const rec = C.T.addWindow({ w, h, seed: r * 9 + r2, drop: 1, depth: 4, halfW: Math.max(1.8, w), ceil: 0.6, temp, gain, curtain: r < 0.7 && !(flags & 67) ? 0.3 + r2 * 0.4 : 0, flags, lead: o.lead || 0, lightW: o.lightW || w, art: o.art || 0 });
  const group = o.group || (on ? clusterGroup(p) : spare ? 'castle:reveal' : 'castle:dark');
  return { rec, group, on: !spare && group !== 'castle:dark', spare, gain, temp };
}
const XW = { xwin: [1, 2.2], xwin_r: [1, 2], xwin_f: [1, 1.6], xwin_o: [1.2, 1.2], xwin_b: [1.8, 4.2], xwin_p: [0.7, 2.4], xwin_pr: [0.75, 2.0], xwin_pf: [0.65, 1.7], slit: [0.3, 1.8], lucarne: [0.88, 1.92], lucarne_c: [0.88, 1.92], dorm_plain: [1.3, 2], dorm_gablet: [1.3, 2], dorm_flat: [2.3, 1.7], dorm_pediment: [1.3, 2], dorm_crow: [1.3, 2] };
/** Place an instanced decorative lit opening. */
export function xlight(C, name, x, y, z, o = {}) {
  if (!C.rec) return;
  const key = name.replace('dorms_', 'dorm_').replace('lucarne_s', 'lucarne'), [w, h] = XW[key];
  if (key === 'xwin_b' || key.startsWith('dorm') || key === 'xwin_f' || key === 'xwin_o') o = { ...o, flags: (o.flags || 0) | (key === 'xwin_o' ? 64 : 128) | (key === 'xwin_f' || key === 'dorm_crow' || key === 'dorm_pediment' ? 256 : 0) };
  const R = xrec(C, x, y, z, w, h, o);
  C.put(name, x, y, z, { win: R.rec, group: R.group, s: o.s, yaw: o.yaw, pal: o.pal });
  const at = () => C.W(x, y + h * 0.5 * ((Array.isArray(o.s) ? o.s[1] : o.s) || 1), z + 0.4);
  if (R.on) C.count('extraLights');
  if (o.glow === false || !(R.on || R.spare)) return;
  const q = hash(R.rec, 3.3);
  if (R.on && R.gain > 1.2 && q < 0.7) C.glows.push({ p: at(), c: warmRGB(R.temp, clamp(R.gain * 0.6, 0.4, 2.4)), s: 0.6 + R.gain * 0.5, group: R.group });
  else if (q < 0.6) C.glows.push({ p: at(), c: warmRGB(R.temp, clamp(0.45 + R.gain * 0.6, 0.6, 1.4)), s: 0.7 + R.gain * 0.3, group: R.group, reveal: true });
}
export const pairFor = (st) => (st.arch === 'round' ? 'xwin_pr' : st.arch === 'flat' ? 'xwin_pf' : 'xwin_p');
export const xwinFor = (st) => (st.arch === 'round' ? 'xwin_r' : st.arch === 'flat' ? 'xwin_f' : 'xwin');

/** Merged decorative glazing in the current frame. */
export function glaze(C, op, z = 0, o = {}) {
  const g = C.g, p = g.tp(0, 0, z), key = 'x' + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ',' + p[2].toFixed(1);
  C._xm ||= new Map(); let R = C._xm.get(key);
  if (!R) {
    R = xrec(C, 0, 0, z, op.w, op.h, { ...o, flags: (o.flags || 0) | (op.round ? 64 : op.rise < 0.01 ? 256 : 0) }); C._xm.set(key, R);
    if (o.glow && (R.spare || (R.on && R.gain <= 1.1 && !o.group))) C.glows.push({ p: g.tp(0, op.h / 2, z + 0.5), c: warmRGB(R.temp, clamp(0.45 + R.gain * 0.6, 0.6, 1.4)), s: o.glow, group: R.group, reveal: true });
    if (R.on) { C.counts.extraLights++; if (o.glow && (R.gain > 1.1 || o.group)) C.glows.push({ p: g.tp(0, op.h / 2, z + 0.5), c: warmRGB(R.temp, clamp(R.gain * 0.6, 0.4, 1.5)), s: o.glow * clamp(0.6 + R.gain * 0.4, 0.7, 2.0), group: R.group, focal: o.gain >= 1.3 ? 1 : 0 }); }
  }
  if (o.v0 !== undefined && g.lod < 2 && R.on) spill(g, o.v0, R.rec, R.group, z, Math.max(0.5, -z + 0.5), op.w, op.h);
  g.mat('window').user(R.rec, 0).group(R.group).fill(op.outline(), z, false, (a, b) => [a, b]); g.user(0, 0).group(null);
  return R;
}

export function chimneyAt(C, x, y, z, h = 6, kind = 'stack', o = {}) {
  if (!C.rec) return;
  const r = seedAt(C, x, y, z);
  let k = kind; if (k === 'stack') k = r < 0.25 ? 'stack2' : r > 0.7 ? 'stack4' : 'stack';
  else if (k === 'cluster' && r > 0.55) k = 'cluster5';
  else if ((k === 'octagonal' || k === 'round' || k === 'square') && r > 0.72 && !o.k) k = k === 'square' ? 'stack4' : 'twin';
  const s = o.s || 0.9 + r * 0.35;
  C.put((o.shallow ? 'chs_' : 'ch_') + k, x, y, z, { s: [s, h / 6, s], yaw: o.yaw });
  C.count('chimneys');
  if ((o.smoke ?? r < 0.3) && !(o.smoke && r > 0.6 && !o.k)) C.addSmoke(x, y + h + (k === 'octagonal' ? 1.2 : 0.8), z, o.k || 0.6 + r * 0.6);
}

export function lanternAt(C, x, y, z, o = {}) {
  if (!C.rec) return;
  const s = o.s || 1; C.put('lantern', x, y, z, { s, group: o.group || 'castle:lamps' });
  lamp(C, 0 + x, y - 0.2 * s, z + 1.0 * s, o);
}
export function lamp(C, x, y, z, o = {}) {
  if (!C.rec) return;
  const group = o.group || 'castle:lamps';
  if (o.light !== false) C.light(x, y, z, { i: o.i ?? 16, r: o.r ?? 13, group, always: o.always, max: o.max ?? 450, color: o.color });
  // distant lamp glints thin out in the dark stretches
  const gp = C.W(x, y, z), gc = cluster(gp), gr = hash(gp[0], gp[1], gp[2]), gs = o.glow ?? 1.2;
  if (gs > 2 || gc > 0.3 || gr < 0.3) { const k = gs > 2 ? 1 : 0.55 + 0.6 * gc + gr * 0.3; C.glows.push({ p: gp, c: (o.color || warmRGB(0.3 + gr * 0.4)).map((v) => v * k), s: gs, group }); }
  else C.glows.push({ p: gp, c: o.color || warmRGB(0.3 + gr * 0.4), s: gs, group, reveal: true });
  C.count('extraLights');
}
export function postAt(C, x, y, z, o = {}) { if (!C.rec) return; C.put('lamppost', x, y, z, { group: 'castle:lamps' }); lamp(C, x, y + 3.4, z, o); C.pillar(x, y, z, 0.25, 3.5); }
export function brazierAt(C, x, y, z, o = {}) {
  if (!C.rec) return; const s = o.s || 1;
  C.put('brazier', x, y, z, { s }); C.addFire(x, y + 1.6 * s, z, s);
  lamp(C, x, y + 2.4 * s, z, { i: 30 * s, r: 18 * s, color: [1, 0.5, 0.2], glow: 1.8, max: 900, ...o });
  if (o.col !== false) C.pillar(x, y, z, 0.5 * s, 1.6);
}
export function torchAt(C, x, y, z, o = {}) { if (!C.rec) return; C.put('torch', x, y, z); C.addFire(x, y + 0.55, z + 0.5, 0.5); lamp(C, x, y + 0.9, z + 0.8, { i: 14, r: 11, ...o }); }

const nS = (k) => (SC && SC.SCULPT ? SC.SCULPT[k] || 0 : 0);
export function gargoyleAt(C, x, y, z, s = 1, v) {
  if (!C.rec) return; const n = nS('gargoyle');
  if (!n) { C.put('spout', x, y, z, { s }); return; }
  C.put('garg' + ((v ?? Math.floor(seedAt(C, x, y, z) * n)) % n), x, y, z, { s }); C.count('gargoyles');
}
export function grotesqueAt(C, x, y, z, s = 1, v) { if (!C.rec) return; const n = nS('grotesque'); if (n) C.put('grot' + ((v ?? Math.floor(seedAt(C, x, y, z) * n)) % n), x, y, z, { s }); }
export function statueAt(C, x, y, z, h = 2.4, v, yaw = 0) { if (!C.rec) return; const n = nS('statue'); if (!n) return; C.put('stat' + ((v ?? Math.floor(seedAt(C, x, y, z) * n)) % n), x, y, z, { s: h / 2.4, yaw }); C.count('statues'); }
export function nicheAt(C, x, y, z, s = 1, v) { if (!C.rec || !nS('statue')) return; C.put('niche', x, y, z, { s }); statueAt(C, x, y, z + 0.38 * s, 2.3 * s, v); }
export function beastAt(C, x, y, z, h = 2, v = 0, yaw = 0) { if (!C.rec) return; const n = nS('beast'); if (!n) { C.put('sfinial', x, y, z, { s: h / 1.6 }); return; } C.put('beast' + (v % n), x, y, z, { s: h / 2, yaw }); C.count('statues'); }
export function reliefAt(C, x, y, z, w = 2.4, v = 0) { if (!C.rec) return; const n = nS('relief'); if (n) C.put('relief' + (v % n), x, y, z, { s: w / 2.4 }); }

/** Flag pole standing at (x,y,z). Only a few of the castle's poles carry cloth; the rest end in a finial.
 * keep: true, or {top, len} to hold a standard at a fixed world height for a framed shot. */
export function flagAt(C, x, y, z, pole = 6, len = 4, house = 4, keep) {
  const g = C.g, p = g.tp(x, y, z);
  C._flags ||= new Map();
  const key = p[0].toFixed(0) + ',' + p[1].toFixed(0) + ',' + p[2].toFixed(0);
  let on = C._flags.get(key);
  if (on === undefined) {
    const kept = (C._kept ||= []);
    on = (keep ? true : keep) ?? (len >= 4.5 && kept.length < 7 && !kept.some((q) => Math.hypot(q[0] - p[0], q[2] - p[2]) < 90) && hash(p[0], p[2], 5.5) < 0.6);
    if (on && !keep?.top) kept.push(p);
    C._flags.set(key, on);
  }
  if (!on) { fin(C, x, y, z, clamp(pole * 0.2, 0.6, 2)); return; }
  const L2 = keep?.len ?? clamp(len * 1.8, 8, 13), P2 = keep?.top ? Math.max(2, keep.top - p[1] + 0.3) : Math.max(pole * 1.5, L2 * 1.25);
  g.mat('iron').cyl(x, y - 0.5, z, 0.14 + P2 * 0.01, 0.08 + P2 * 0.005, P2 + 0.5, g.L(6, 4, 3), { top: false });
  if (g.lod < 2) g.mat('gilt').ball(x, y + P2, z, 0.2 + P2 * 0.018, 6);
  C.addFlag(x, y + P2 - 0.3, z, L2, house);
}
let perchN = 0;
export function perch(C, x, y, z, extra = []) { if (C.rec) C.anchor('perch_' + perchN++, x, y, z, ['perch', ...extra]); }
export function glowAt(C, x, y, z, s = 1, group = 'castle:lamps', c = [1, 0.58, 0.25]) { if (C.rec) C.glows.push({ p: C.W(x, y, z), c, s, group }); }
