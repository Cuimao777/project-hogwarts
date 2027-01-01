// The Charms master's office: a snug, book-crammed study with a fireside nook, a self-playing organ and a raised writing platform.
import * as C from './common.js';
import * as A from './arch.js';
import * as M from './charm.js';
import { masterDesk } from './dark.js';
import { musicSheet } from './props.js';
const { PI, HP, TAU, lerp, clamp, curve, smooth, v3, rng, opening, shift, archPts, stampAt, fz, fy, fyn, rail, stile, field, panelling, gothicPanel, ell, limb, spindle, spike, ringV, discV, cylV, hoop, annulus, gradPanel, stroke, circ, starPts, glyph, scribble, turned, finial, rosette, bracket, sidePrism, frameRect, wrap, tripod, flatBook, bookStack, bookRun, booksTex, openBook, feather, sheet, scrollG, mul, mix, jit, cue, follow, spriteOn, spriteI, railCol, IRON, BRASS, GILT, COAK, COAK2, AMBER, CANDLE, MOON, PALE, SPINES, CLOTHS } = C;

const X0 = -8.17, X1 = 5.93, Z0 = -5.85, Z1 = 6.25, H = 5.4, CZ = 0.2;
const PX = 2.0, PH = 0.36; // raised study
const BLUE = [0.045, 0.07, 0.17], RUST = [0.2, 0.055, 0.035], GOLD = [0.3, 0.19, 0.06], GREEN = [0.05, 0.1, 0.07];

export const flitwickDef = C.pooled({
  style: { wall: 'classes_fwall', trim: 'classes_ctrim', surround: COAK, reveal: 'classes_ctrim', floor: 'classes_cfloor', ceiling: 'custom', wallTop: H, ceilAt: () => H - 0.2, dado: null, tint: [1, 1, 1], cornice: false, plinth: false, glassTint: [1, 0.93, 0.8] },
  look: { min: 0.8, bounce: [0.03, 0.019, 0.011], day: 0.18, base: [0.005, 0.005, 0.006], haze: 0.003, topFall: 0.5, grime: 0.3 },
  reroute: true, fixtures: false, build,
}, 0.72, 1.3, 0.08);

// ------------------------------------------------------------------ pieces
function coffers(g) {
  const nx = 7, nz = 6, cx = (X1 - X0) / nx, cz = (Z1 - Z0) / nz, d = 0.32;
  g.m('classes_fceil').ao(0.8); fyn(g, X0, Z0, X1, Z1, H); g.ao(1);
  const prof = [[-0.5, 0], [-0.5, 0.7], [-0.4, 0.8], [-0.4, 1], [0.4, 1], [0.4, 0.8], [0.5, 0.7], [0.5, 0]];
  g.m(COAK);
  for (let i = 1; i < nx; i++) g.rib([[X0 + i * cx, H, Z0], [X0 + i * cx, H, Z1]], 0.24, d, prof);
  for (let j = 1; j < nz; j++) g.rib([[X0, H, Z0 + j * cz], [X1, H, Z0 + j * cz]], 0.22, d - 0.02, prof);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = X0 + (i + 0.5) * cx, z = Z0 + (j + 0.5) * cz;
    g.m(COAK2); const a = cx / 2 - 0.12, b = cz / 2 - 0.12;
    g.mouldPath([[x - a, z - b], [x + a, z - b], [x + a, z + b], [x - a, z + b], [x - a, z - b]], H - 0.1, 'cavetto', 0.1, 0.1, { loop: true });
    g.m(GILT).c(0.8);
    if ((i + j) % 2) g.lathe([[0, -0.08], [0.08, -0.06], [0.14, -0.03], [0.26, -0.01], [0.28, 0]], { x, y: H, z, seg: 16, rmod: (u) => 1 - 0.25 * (Math.round(u * 16) % 2) });
    else { g.hfill(starPts(8, 0.12, 0.34, 0, x, z), H - 0.01, false); g.torus(x, H - 0.01, z, 0.45, 0.015, 24, 3); }
    g.c(1);
    if (i && j) { g.m(GILT).c(0.8); g.lathe([[0, -0.1], [0.06, -0.06], [0.1, 0]], { x: X0 + i * cx, y: H - d, z: Z0 + j * cz, seg: 8 }); g.c(1); }
  }
  g.m(COAK);
  for (const [x, z, yaw, L] of [[(X0 + X1) / 2, Z0, 0, X1 - X0], [(X0 + X1) / 2, Z1, PI, X1 - X0], [X0, CZ, HP, Z1 - Z0], [X1, CZ, -HP, Z1 - Z0]]) g.in(x, 0, z, yaw, () => { g.m(COAK); g.bx(-L / 2, H - d, 0, L / 2, H, 0.12, 'zY'); g.m(COAK2); g.mould(-L / 2, L / 2, H - d - 0.22, 'cornice', 0.16, 0.24, 0.02, false); });
}

function shelfCase(R, x0, x1, h, key, o = {}) {
  const d = o.d || 0.42;
  R.solid((x0 + x1) / 2, d / 2 + 0.06, x1 - x0, d + 0.12, Math.min(3, h));
  R.geo((g) => {
    const r = R.sub(key);
    const res = A.bookcase(g, x0, x1, h, r, { d, cup: 0.8, arch: true, gilt: true, near: 2.8, mid: 5, bay: 1.15, shelf: 0.4, frieze: 'classes_cwood', ...o });
    // overflow heaped on top
    if (o.heap !== false) for (let x = x0 + 0.3; x < x1 - 0.2; x += 0.45 + r() * 0.5) if (r() < 0.7) bookStack(g, x, res.top, d / 2, 2 + r.int(0, 4), 1.1, r);
    if (o.ladder !== undefined) { g.m(BRASS); g.rod([x0 + 0.1, 3.0, d + 0.14], [x1 - 0.1, 3.0, d + 0.14], 0.016, 0.016, 6); for (const x of [x0 + 0.15, x1 - 0.15]) g.rod([x, 3.0, d], [x, 3.0, d + 0.14], 0.012, 0.012, 4, false); A.ladder(g, o.ladder, 3.0, d + 0.2, COAK2, 0.75); }
  });
  if (o.ladder !== undefined) R.solid(o.ladder, d + 0.7, 0.55, 0.6, 1.5, 0, { walk: false });
}

/** Free-standing double-sided stack. */
function island(R, x, z, yaw, L, h, key) {
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, L + 0.1, 0.8, h);
    R.geo((g) => {
      const r = R.sub(key);
      for (const f of [0, PI]) g.in(0, 0, 0, f, () => A.bookcase(g, -L / 2, L / 2, h, r, { d: 0.36, crown: false, base: 0.14, shelf: 0.4, bay: 1.1 }));
      g.m(COAK2); g.bmm(-L / 2 - 0.1, h, -0.46, L / 2 + 0.1, h + 0.06, 0.46, 0.015);
      g.m(COAK); wrap(g, -L / 2 - 0.04, L / 2 + 0.04, -0.39, 0.39, h - 0.08, 'ovolo', 0.05, 0.08, true);
      for (const s of [-1, 1]) g.in(s * (L / 2 + 0.04), 0, 0, s * HP, () => { g.m(COAK); panelling(g, -0.38, 0.38, 0.1, h - 0.1, 0, { nx: 1, ny: Math.max(1, Math.round(h / 0.8)) }); });
      for (let i = 0; i < 3; i++) bookStack(g, lerp(-L / 2 + 0.3, L / 2 - 0.3, i / 2) + jit(r, 0.1), h + 0.06, jit(r, 0.15), 2 + r.int(0, 4), 1.1, r);
    });
  });
}

/** A drift of book towers on the floor. */
function drift(R, x, z, n, key, spread = 0.6) {
  const r = R.sub(key);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = i ? spread * (0.6 + r() * 0.5) : 0, k = i ? r.int(0, 2) : 3;
    const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
    if (i > 2 && r() < 0.5) R.prop('cl_stack' + r.int(1, 2), px, 0, pz, r() * 6, { s: 1.2 });
    else R.prop('cl_tower' + k, px, 0, pz, r() * 6);
  }
  R.post(x, z, n > 1 ? spread + 0.15 : 0.25, 1.0, { walk: false, shadow: 0.35 });
}

function armchair(R, x, z, yaw, col, o = {}) {
  R.at(x, 0, z, yaw, () => {
    const s = o.s || 1;
    R.solid(0, 0, 0.85 * s, 0.8 * s, 0.9 * s, 0, { walk: false });
    R.geo((g) => { M.wingChair(g, col, o); if (o.stool) g.in(0.05, 0, 0.85, 0.15, () => M.footstool(g, o.stool)); });
    R.seat(0, 0.05, 0, 'sofa', { height: 0.5 * s, ...(o.seat || {}) });
    if (o.stool) R.solid(0.05, 0.85, 0.55, 0.44, 0.38, 0.15);
  });
}

/** Buttoned chesterfield sofa facing +z. */
function sofa(g, col, w = 2.1) {
  const hw = w / 2;
  g.m(COAK); for (const i of [-1, 0, 1]) for (const j of [-1, 1]) turned(g, i * (hw - 0.15), 0, j * 0.32, 0.14, 0.04, 'vase', 8);
  g.m('classes_velvet').c(col);
  g.soft(0, 0.25, 0, w, 0.24, 0.85, 0.06, 0, 2);
  for (let i = 0; i < 3; i++) g.soft((i - 1) * (w - 0.4) / 3, 0.43, 0.08, (w - 0.42) / 3, 0.14, 0.66, 0.06, 0.03, 2);
  g.soft(0, 0.62, -0.33, w, 0.6, 0.22, 0.1, 0.02, 2);
  g.rod([-hw + 0.05, 0.9, -0.36], [hw - 0.05, 0.9, -0.36], 0.11, 0.11, 10);
  for (const s of [-1, 1]) { g.soft(s * (hw - 0.1), 0.5, 0.02, 0.22, 0.4, 0.86, 0.08, 0, 2); g.rod([s * (hw - 0.08), 0.7, -0.35], [s * (hw - 0.08), 0.7, 0.46], 0.13, 0.13, 10); }
  g.c(mul(col, 0.6)); for (let i = 0; i < 14; i++) g.ball(lerp(-hw + 0.3, hw - 0.3, (i % 7) / 6) + (i > 6 ? 0.1 : 0), 0.62 + (i > 6 ? 0.14 : 0), -0.2, 0.016, 5);
  g.c(1);
}

/** Self-playing chamber organ, back at z=0. */
function organ(R) {
  const w = 2.6, hw = w / 2, st = R.state('organ', { on: false, k: 0.2 });
  R.solid(0, 0.5, w, 1.0, 3);
  R.geo((g) => {
    g.m('walnut'); g.bmm(-hw, 0, 0, hw, 2.0, 0.6, 0.02);
    g.bmm(-0.8, 0.66, 0.6, 0.8, 0.78, 1.0, 0.015);
    for (const s of [-1, 1]) { g.bmm(s * 0.8 - 0.06, 0.66, 0.6, s * 0.8 + 0.06, 0.92, 1.02, 0.015); turned(g, s * 0.78, 0, 0.94, 0.66, 0.04, 'leg'); gothicPanel(g, s > 0 ? 0.9 : -hw + 0.06, s > 0 ? hw - 0.06 : -0.9, 0.2, 1.85, 0.6, { n: 1 }); }
    g.m(COAK2); wrap(g, -hw, hw, 0, 0.6, 1.95, 'cornice', 0.12, 0.2); g.hrect(-hw - 0.12, 0, hw + 0.12, 0.72, 2.15);
    wrap(g, -hw, hw, 0, 0.6, 0, 'plinth', 0.05, 0.15);
    // two manuals
    for (let m = 0; m < 2; m++) {
      const y = 0.78 + m * 0.08, z = 0.98 - m * 0.14;
      g.m('porcelain').c(0.92, 0.88, 0.8); g.bx(-0.7, y, z - 0.2, 0.7, y + 0.025, z);
      g.m('ebony').c(1); for (let i = 0; i < 41; i++) { if ([2, 6].includes(i % 7)) continue; const x = -0.7 + (i + 1) * 0.034; g.bx(x - 0.008, y + 0.025, z - 0.2, x + 0.008, y + 0.04, z - 0.08, 'y'); }
      g.m('walnut'); g.bx(-0.74, y - 0.06, 0.6, 0.74, y, z - 0.2);
    }
    g.m('porcelain'); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) cylV(g, s * (0.95 + (i % 2) * 0.14), 1.0 + ((i / 2) | 0) * 0.16, 0.62, 0.025, 0.05, 8);
    g.m('classes_damask2'); fz(g, -0.75, 1.0, 0.75, 1.85, 0.605); g.m(GILT).c(0.8); frameRect(g, -0.75, 1.0, 0.75, 1.85, 0.6, 0.04, 0.03); g.c(1);
    g.in(0, 1.05, 0.72, [-0.25, 0, 0], () => { g.m('walnut'); g.bb(0, 0.2, -0.01, 0.8, 0.42, 0.02, 0.005); g.bb(0, 0, 0.03, 0.8, 0.03, 0.08, 0.005); musicSheet(g, -0.36, 0.03, -0.01, 0.38, 0.003); musicSheet(g, 0.01, 0.03, 0.36, 0.38, 0.003); });
    // pipe towers
    g.m('walnut'); g.bx(-hw, 2.15, 0, hw, 4.3, 0.1, 'z');
    g.m('classes_blue'); fz(g, -hw + 0.05, 2.15, hw - 0.05, 4.2, 0.105);
    const towers = [[0, 0.9, 2.3, 7], [-0.95, 0.6, 1.7, 5], [0.95, 0.6, 1.7, 5]];
    for (const [cx, tw, th, n] of towers) {
      const pr = (tw / n) * 0.46;
      for (let i = 0; i < n; i++) {
        const u = (i + 0.5) / n - 0.5, x = cx + u * tw, h = th * (1 - Math.abs(u) * 0.7), z = 0.35 - Math.abs(u) * 0.2;
        g.m(i % 2 ? 'classes_silver' : GILT).c(0.85);
        g.lathe([[0.012, 0], [pr, 0.3], [pr, h]], { x, y: 2.15, z, seg: 10 });
        g.m('black').c(1); g.in(x, 2.15 + 0.36, z + pr, 0, () => g.fill([[-pr * 0.6, 0], [pr * 0.6, 0], [pr * 0.5, 0.05], [0, 0.12], [-pr * 0.5, 0.05]], 0.004));
      }
      g.m(COAK2); for (const s of [-1, 1]) turned(g, cx + s * (tw / 2 + 0.04), 2.15, 0.4, th * 0.75, 0.035, 'col', 8);
      const pts = shift(opening('gothic', tw + 0.04, th * 0.45, 6, th * 0.4), cx, 2.15 + th * 0.62);
      g.m('walnut'); g.wallHole(cx - tw / 2 - 0.08, cx + tw / 2 + 0.08, 2.15 + th * 0.62, 2.15 + th + 0.2, pts, 0.45, { depth: 0.35 });
      g.bx(cx - tw / 2 - 0.08, 2.15 + th * 0.62, 0.1, cx + tw / 2 + 0.08, 2.15 + th + 0.2, 0.11);
      for (const s of [-1, 1]) g.bx(cx + s * (tw / 2 + 0.08) - 0.01, 2.15 + th * 0.62, 0.1, cx + s * (tw / 2 + 0.08) + 0.01, 2.15 + th + 0.2, 0.45);
      g.m(COAK2); wrap(g, cx - tw / 2 - 0.08, cx + tw / 2 + 0.08, 0.1, 0.45, 2.15 + th + 0.15, 'cornice', 0.08, 0.12); g.hrect(cx - tw / 2 - 0.16, 0.1, cx + tw / 2 + 0.16, 0.53, 2.15 + th + 0.27);
      g.m(GILT).c(0.85); g.archMould(pts, 'archivoltS', 0.05, 0.04, 0.45); finial(g, cx, 2.15 + th + 0.27, 0.35, 0.3, 0.06); g.c(1);
    }
    // bench
    g.in(0, 0, 1.45, 0, () => { g.m('walnut'); g.bb(0, 0.5, 0, 1.2, 0.06, 0.38, 0.012); for (const s of [-1, 1]) for (const k of [-1, 1]) turned(g, s * 0.52, 0, k * 0.13, 0.48, 0.03, 'leg', 6); g.m('velvet').c(RUST); g.soft(0, 0.56, 0, 1.14, 0.08, 0.34, 0.03, 0.01, 1); g.c(1); });
  });
  R.solid(0, 1.45, 1.2, 0.38, 0.6);
  // dancing keys
  let tt = 0;
  for (let i = 0; i < 6; i++) R.mover(-0.55 + i * 0.21 + (i % 2) * 0.05, 0.806 + (i % 2) * 0.08, 0.9 - (i % 2) * 0.14, 0, (g) => { g.m('classes_soft').c(1, 0.8, 0.5); g.bx(-0.015, 0, -0.07, 0.015, 0.006, 0.07); }, (t, dt) => { if (!i) { st.k += ((st.on ? 3 : 0.6) - st.k) * Math.min(1, dt * 2); tt += dt * st.k; } const on = Math.sin(tt * 5 + i * 1.9) > 0.3; return { x: Math.round(Math.sin(Math.floor(tt * 1.6 + i) * 12.9) * 2) * 0.034, s: on ? 1 : 0.001 }; }, { key: 'cl_okey' });
  const sp = R.sprite('sparkle', 0, 2.6, 1.0, 1.4, 1, { color: [1, 0.8, 0.5], i: 0.6, always: true }); sp.on = st.on ? 1 : 0;
  const q = cue(R, 0, 1.2, 1.0);
  const go = (c, s, W) => { st.on = !st.on; spriteOn(W, sp, st.on); q.sound('magic_chime', 0.7); if (st.on) { q.sound('bell', 0.25); q.burst('sparkle', [1, 0.8, 0.5], 1.2, 1.2); q.say('管风琴自顾自地奏起了校歌。', 'The organ strikes up the school song all by itself.'); } };
  R.use(0, 1.0, 1.0, '让管风琴演奏 Let the organ play', go, { id: 'organ', r: 0.9, state: st, actions: { hit: go } });
  return { st, t: () => tt };
}

/** Conductor's stand with a floating baton and turning score. */
function conductor(R, x, z, yaw, music) {
  R.at(x, 0, z, yaw, () => {
    R.post(0, 0, 0.3, 1.1, { walk: false });
    R.geo((g) => {
      g.m(COAK); tripod(g, 0, 0, 0, 0.35, 0.3, 0.025); turned(g, 0, 0.3, 0, 0.75, 0.035, 'vase', 10);
      g.in(0, 1.12, 0, [0.45, 0, 0], () => {
        g.m(COAK2); g.bb(0, 0, 0, 0.7, 0.03, 0.46, 0.01); g.bb(0, 0.03, 0.23, 0.7, 0.05, 0.03, 0.008);
        g.m('classes_spine').c(SPINES[0]); g.bx(-0.3, 0.015, -0.2, 0.3, 0.03, 0.2); g.c(1);
        for (const s of [-1, 1]) g.in(s * 0.145, 0.032, 0, [-HP, 0, 0], () => musicSheet(g, -0.14, -0.19, 0.14, 0.19, 0));
      });
      g.in(0, 0, 0.75, 0.1, () => M.folioStack(g, R.sub('cond'), 0.3, 0.6, 0.5, 3));
    });
    R.mover(0.25, 1.6, 0.35, 0, (g) => { g.in(0, 0, 0, [-1.0, 0, 0], () => { g.m('porcelain'); g.rod([0, 0, 0], [0, 0.4, 0], 0.006, 0.003, 5); g.m('ebony'); ell(g, 0, -0.02, 0, 0.016, 0.035, 0.016, 8); }); }, (t) => { const a = music.t() * 3; return { x: Math.sin(a) * 0.18, y: Math.abs(Math.cos(a)) * 0.16 + Math.sin(t) * 0.02, rz: -Math.sin(a) * 0.6, rx: Math.cos(a * 2) * 0.2 }; }, { key: 'cl_baton' });
    R.sprite('halo', 0.25, 1.75, 0.3, 0.4, 1, { color: [1, 0.8, 0.5], i: 0.12, always: true });
  });
}

/** Revolving bookcase that turns to offer a volume. */
function carousel(R, x, z) {
  R.post(x, z, 0.5, 1.5, { walk: false });
  R.geo((g) => { g.m(COAK); g.lathe([[0.45, 0], [0.45, 0.06], [0.35, 0.1], [0.12, 0.16], [0.1, 0.25]], { x, z, seg: 16 }); });
  const st = { a: 0, to: 0 }, q = cue(R, x, 1.2, z);
  const go = () => { st.to += HP * (1 + ((st.to * 3) % 2 | 0)); q.sound('creak', 0.4); q.sound('page', 0.7); q.burst('sparkle', [1, 0.85, 0.55], 0.5, 0.5); };
  R.mover(x, 0.22, z, 0, (g) => {
    const r = rng(12), hw = 0.36;
    g.m(COAK2); g.bb(0, 0.03, 0, 0.8, 0.06, 0.8, 0.012); g.bb(0, 1.22, 0, 0.84, 0.06, 0.84, 0.015);
    g.m(COAK); g.bx(-0.12, 0, -0.12, 0.12, 1.2, 0.12);
    for (let f = 0; f < 4; f++) g.in(0, 0, 0, f * HP, () => {
      for (let j = 0; j < 3; j++) { const y = 0.06 + j * 0.38; g.m(COAK); if (j) g.bx(-hw, y - 0.03, 0.1, hw, y, hw); g.bx(-hw, y, hw - 0.01, hw, y + 0.06, hw + 0.01); bookRun(g, -hw + 0.12 + (f % 2) * 0.1, hw - 0.02 - (f % 2) * 0.1, y, hw - 0.02, 0.32, r, 'ht'); }
      g.m(COAK2); turned(g, hw, 0.06, hw, 1.14, 0.025, 'col', 6);
    });
    // armillary finial
    g.m(BRASS); g.lathe([[0.12, 1.25], [0.04, 1.3], [0.02, 1.4]], { seg: 10 });
    g.in(0, 1.6, 0, [0.4, 0, 0], () => { g.m(BRASS); for (let i = 0; i < 3; i++) ringV(g, 0, 0, 0, 0.2, 0.01, 24, 4, i * 1.05); hoop(g, 0, 0, 0, 0.21, 0.05, 0.01, 28); g.rod([0, -0.28, 0], [0, 0.28, 0], 0.008, 0.008, 4); g.m('classes_soft').c(1, 0.7, 0.35).ball(0, 0, 0, 0.06, 10); });
  }, (t, dt) => { st.a += (st.to - st.a) * Math.min(1, dt * 2.5); return { ry: st.a + 0.3 }; }, { key: 'cl_carousel', state: st, use: go, useY: 0.9, r: 0.7, prompt: '转动书架 Spin the revolving bookcase', actions: { hit: go } });
}

/** Glazed cabinet of duelling trophies. */
function trophyCase(R) {
  const w = 2.2, hw = w / 2, d = 0.5;
  R.solid(0, d / 2 + 0.05, w, d + 0.1, 2.8);
  const ys = [0.85, 1.5, 2.15];
  R.geo((g) => {
    g.m(COAK); g.bx(-hw, 0, 0, hw, 0.8, d, 'yz'); panelling(g, -hw, hw, 0.14, 0.76, d, { nx: 3, ny: 1 }); wrap(g, -hw, hw, 0, d, 0, 'plinth', 0.04, 0.14);
    g.m(COAK2); g.bmm(-hw - 0.05, 0.8, 0, hw + 0.05, 0.85, d + 0.05, 0.012);
    g.m('classes_blue'); fz(g, -hw, 0.85, hw, 2.8, 0.03);
    g.m(COAK); for (const s of [-1, 1]) g.bx(s * hw - 0.04, 0.85, 0, s * hw + 0.04, 2.8, d);
    for (const x of [-hw / 3, hw / 3]) g.bx(x - 0.025, 0.85, d - 0.05, x + 0.025, 2.8, d);
    for (const y of [0.88, 2.77]) g.bx(-hw, y - 0.03, d - 0.05, hw, y + 0.03, d);
    g.m(COAK2); for (const y of ys.slice(1)) g.bx(-hw, y - 0.03, 0.03, hw, y, d - 0.06);
    g.m(COAK); g.bx(-hw - 0.04, 2.8, 0, hw + 0.04, 3.0, d + 0.02, 'z'); g.m(COAK2); wrap(g, -hw - 0.04, hw + 0.04, 0, d + 0.02, 2.95, 'cornice', 0.12, 0.18); g.hrect(-hw - 0.16, 0, hw + 0.16, d + 0.14, 3.13);
    for (const s of [-1, 0, 1]) finial(g, s * (hw - 0.08), 3.13, d - 0.08, s ? 0.35 : 0.45, 0.07);
    g.m(GILT).c(0.85); for (let i = -1; i <= 1; i++) { const cx = i * (w / 3); g.archMould(shift(archPts('round', w / 3 - 0.1, 0.3, 6, { sill: false }), cx, 2.42), 'archivoltS', 0.03, 0.02, d - 0.03); }
    g.bb(0, 2.89, d + 0.03, 0.6, 0.1, 0.02, 0.005); g.c(1);
  });
  const items = ['cl_trophy', 'trophy_silver', 'cl_goblet', 'trophy', 'cl_trophy', 'trophy_silver'];
  let k = 0;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) {
    const n = items[(k++ * 5 + j) % 6], x = -0.8 + i * 0.4;
    R.prop(n, x, ys[j], 0.24, jit(R.sub('t' + k), 0.4), { s: n === 'cl_goblet' ? 1.6 : n === 'cl_trophy' ? 0.85 : 1.05 });
  }
  R.light(0, 2.6, 1.8, { i: 4, r: 5, color: PALE, flicker: 0.02 });
}

/** Painted landscape in a gilt frame. */
function landscape(g, x, y, w, h, v = 0, z = 0.02) {
  A.framed(g, x, y, z, w, h, (q, W, Hh, zz) => {
    const sky = [[[0.5, 0.36, 0.2], [0.16, 0.22, 0.3]], [[0.45, 0.42, 0.32], [0.2, 0.28, 0.36]], [[0.4, 0.2, 0.12], [0.1, 0.1, 0.18]]][v % 3];
    q.m('matte'); gradPanel(q, -W / 2, -Hh / 2, W / 2, Hh / 2, zz, (u, t) => mix(sky[0], sky[1], clamp(t * 1.3 - 0.3, 0, 1)), 6);
    q.m('paint').c(0.7, 0.6, 0.4); discV(q, W * (v % 2 ? -0.22 : 0.2), Hh * 0.15, zz + 0.003, Hh * 0.09, 14);
    const hill = (base, amp, f, ph, col, dz) => { q.c(col); const p = [[-W / 2, -Hh / 2], [W / 2, -Hh / 2]]; for (let i = 12; i >= 0; i--) { const u = i / 12; p.push([(u - 0.5) * W, -Hh / 2 + Hh * (base + amp * Math.sin(u * f + ph) + amp * 0.4 * Math.sin(u * f * 2.7 + ph * 2))]); } q.fill(p, zz + dz); };
    hill(0.45, 0.08, 5, v, mul(sky[1], 0.8), 0.005); hill(0.32, 0.07, 4, v + 2, [0.1, 0.13, 0.08], 0.008);
    // a far castle
    q.c(0.08, 0.08, 0.1); const cx = W * (v % 2 ? 0.15 : -0.15), by = -Hh / 2 + Hh * 0.36;
    for (let i = 0; i < 5; i++) { const tx = cx + (i - 2) * W * 0.04, th = Hh * (0.1 + ((i * 7 + v) % 4) * 0.04), tw = W * 0.018; q.fill([[tx - tw, by], [tx + tw, by], [tx + tw, by + th], [tx, by + th + Hh * 0.07], [tx - tw, by + th]], zz + 0.01); }
    hill(0.18, 0.06, 3, v + 4, [0.06, 0.08, 0.04], 0.012);
    q.c(1);
  }, { fw: 0.1 });
}

function windowSeat(R, w, key) {
  const r = R.sub(key);
  R.solid(0, 0.35, w, 0.7, 0.5);
  R.geo((g) => {
    g.m(COAK); g.bx(-w / 2, 0, 0, w / 2, 0.42, 0.65, 'yz'); panelling(g, -w / 2, w / 2, 0.05, 0.4, 0.65, { nx: 3, ny: 1 });
    g.m(COAK2); g.bmm(-w / 2 - 0.04, 0.42, 0, w / 2 + 0.04, 0.46, 0.7, 0.012);
    for (const s of [-1, 1]) { g.m(COAK); g.bmm(s * w / 2 - 0.05, 0, 0, s * w / 2 + 0.05, 0.8, 0.7, 0.015); g.m(COAK2); finial(g, s * w / 2, 0.8, 0.64, 0.16, 0.04); }
    g.m('velvet').c(RUST); g.soft(0, 0.51, 0.35, w - 0.12, 0.1, 0.6, 0.04, 0.01, 1); g.c(1);
  });
  R.seat(-w * 0.2, 0.4, 0, 'bench', { height: 0.55 });
  for (let i = 0; i < 3; i++) R.prop('cl_cushion', (i - 1) * w * 0.32, 0.78, 0.14, jit(r, 0.3), { tint: [GOLD, BLUE, GREEN][i], rot: [1.25, 0, 0], s: 0.85 });
  R.prop('cl_stack1', w * 0.3, 0.56, 0.42, 0.4, { s: 0.9 }); R.movable('book', w * 0.05, 0.57, 0.48, 1.2, { tint: SPINES[3] });
}

/** Self-writing quill over a sheet. */
function autoQuill(R, x, y, z) {
  R.prop('cl_parch', x, y, z, PI, { s: 1.1 });
  R.mover(x, y + 0.01, z, 0, (g) => { g.in(0, 0.16, 0, [-1.15, 0, -0.3], () => feather(g, 0.34, [0.9, 0.85, 0.75], [0.2, 0.3, 0.6])); }, (t) => { const k = (t * 0.12) % 1, l = Math.floor(k * 6), u = (k * 6) % 1; return { x: 0.1 - u * 0.2, z: 0.15 - l * 0.05, y: Math.abs(Math.sin(t * 14)) * 0.01, rz: Math.sin(t * 11) * 0.12 }; }, { key: 'cl_autoquill' });
}

/** Cake stand. */
function cakeStand(g) {
  g.m('porcelain'); g.lathe([[0.07, 0], [0.02, 0.03], [0.015, 0.4]], { seg: 10 });
  [[0.16, 0.06], [0.12, 0.2], [0.08, 0.33]].forEach(([r, y], i) => {
    g.m('porcelain').c(1); g.lathe([[0, y], [r, y + 0.01], [r, y + 0.02], [0, y + 0.012]], { seg: 16 });
    const n = 6 - i * 2; for (let k = 0; k < n; k++) { const a = (k / n) * TAU; g.m('food').c([[0.7, 0.45, 0.2], [0.8, 0.5, 0.5], [0.3, 0.15, 0.08]][i]); g.cyl(Math.cos(a) * r * 0.6, y + 0.015, Math.sin(a) * r * 0.6, 0.028, 0.03, 0.04, 8); g.c(0.9, 0.85, 0.75).ball(Math.cos(a) * r * 0.6, y + 0.058, Math.sin(a) * r * 0.6, 0.022, 6, 0.6); }
  });
  g.c(1);
}

/** Books spiralling up around a point, sorting themselves. */
function bookSpiral(R, x, y, z) {
  R.mover(x, y, z, 0, (g) => { for (let i = 0; i < 9; i++) { const a = i * 0.9, rr = 0.75 - i * 0.03; g.in(Math.cos(a) * rr, i * 0.17, Math.sin(a) * rr, [0.15, -a, 0.2], () => { if (i % 3 === 1) openBook(g, 0.4, 0.28, SPINES[i]); else flatBook(g, 0.2, 0.06, 0.28, mul(SPINES[(i * 5) % 12], 1.3), true); }); } }, (t) => ({ ry: t * 0.25, y: Math.sin(t * 0.7) * 0.08 }), { key: 'cl_spiral' });
}

// ------------------------------------------------------------------ assembly
function build(R) {
  const r = R.sub('fw');
  R.geo((g) => {
    coffers(g);
    A.wainscotAll(R, g, 1.2, { mat: COAK, pad: 0.55, sides: ['S', 'N', 'W'] });
    for (const d of R.doors) A.doorDress(R, g, d, { mat: COAK2 });
    for (const w of R.windows) g.in(w.x, 0, w.z, w.yaw, () => C.drapes(g, w.w / 2 + 0.2, 4.75, { w: 0.5, mat: 'classes_damask2', rod: BRASS, z: 0.22, tie: 0.35, drop: 0.45, bot: w.x > PX ? PH + 0.02 : 0.02 }));
    A.carpet(g, -4.6, CZ + 0.2, 4.0, 5.0, { kind: 'red' });
    A.carpet(g, -0.3, 2.8, 3.8, 2.6);
    A.carpet(g, -0.4, -2.0, 4.2, 2.8, { yaw: HP, kind: 'red' });
  });

  // ================= fireside
  A.onSide(R, 'W', CZ + 0.2, () => {
    const h = A.hearth(R, { w: 2.9, h: 1.7, d: 0.7, mat: 'classes_chearth', top: H, breast: COAK, overMat: COAK2, over: false, hearth: 'flags_warm', light: 24, r: 11 });
    R.geo((g) => {
      landscape(g, 0, 3.25, 1.7, 1.25, 0, 0.46);
      g.m(COAK2); wrap(g, -1.3, 1.3, 0, 0.45, 4.3, 'cornice', 0.12, 0.2);
      for (const s of [-1, 1]) turned(g, s * 1.2, h.top, 0.48, 2.5, 0.05, 'col', 8);
    });
    const mz = 0.74;
    A.candelabrum(R, -1.1, h.top, mz, 0, { s: 0.9 }); A.candelabrum(R, 1.1, h.top, mz, 0, { s: 0.9 });
    R.breakable('vase', -0.55, h.top, mz, 0, { s: 0.65, tint: [0.3, 0.4, 0.7] });
    R.prop('cl_trophy', 0.55, h.top, mz, -0.2, { s: 0.8 }); R.prop('cl_hourglass', 0.2, h.top, mz + 0.05, 0);
    R.geo((g) => g.in(-0.15, h.top, mz, 0, () => { g.m('walnut'); g.prism(opening('round', 0.3, 0.32, 6), -0.07, 0.07, { bevel: 0.01 }); g.m(BRASS); discV(g, 0, 0.17, 0.072, 0.1, 16); g.m('parchment'); discV(g, 0, 0.17, 0.075, 0.085, 16); g.m('classes_ink'); stroke(g, [[0, 0.17], [0.04, 0.22]], 0.01, 0.078); stroke(g, [[0, 0.17], [-0.02, 0.24]], 0.008, 0.078); }));
    shelfCase(R, -4.8, -2.2, 3.7, 'w1', { nb: 2 });
    shelfCase(R, 2.2, 5.3, 3.7, 'w2', { nb: 3 });
  });
  R.prop('logs', X0 + 0.5, 0, CZ + 2.1, HP, { s: 0.65 });
  const FZ = CZ + 0.2;
  armchair(R, -5.5, FZ - 1.45, -0.75, RUST, { throw: [0.5, 0.38, 0.2], stool: GOLD });
  armchair(R, -5.5, FZ + 1.45, -PI + 0.75, BLUE, { throw: [0.45, 0.15, 0.1] });
  R.at(-3.4, 0, FZ, -HP, () => {
    R.solid(0, 0, 2.1, 0.86, 0.9, 0, { walk: false }); R.geo((g) => sofa(g, GREEN));
    for (const s of [-1, 1]) R.seat(s * 0.45, 0.08, 0, 'sofa', { height: 0.5 });
    R.prop('cl_cushion', -0.65, 0.7, -0.12, 0.3, { tint: GOLD, rot: [1.2, 0, 0], s: 0.8 }); R.prop('cl_cushion', 0.65, 0.7, -0.12, -0.3, { tint: RUST, rot: [1.2, 0, 0], s: 0.8 });
    R.movable('cl_tome', 0.1, 0.52, 0.12, 0.6, { tint: SPINES[4] });
  });
  R.at(-4.75, 0, FZ, 0, () => {
    R.post(0, 0, 0.5, 0.62); R.geo((g) => { M.roundTable(g, 0.52, 0.6, [0.4, 0.34, 0.26]); g.in(0.22, 0.605, -0.2, 0, () => cakeStand(g)); });
    M.teaService(R, -0.08, 0.75, 0.08, { id: 'f', rad: 0.3 });
  });
  // lamp tables
  for (const [x, z, l] of [[-6.3, FZ - 2.2, 6], [-6.3, FZ + 2.3, 5]]) {
    R.post(x, z, 0.32, 0.7); R.geo((g) => g.in(x, 0, z, 0, () => M.roundTable(g, 0.34, 0.68)));
    A.tableLamp(R, x, 0.68, z - 0.08, { light: l, r: 6.5 });
    R.prop('cl_stack0', x + 0.05, 0.68, z + 0.17, x, { s: 0.7 });
  }
  drift(R, -6.9, FZ + 3.9, 3, 'd1', 0.45); drift(R, -7.1, FZ - 3.6, 1, 'd2', 0.35); drift(R, -2.9, FZ + 2.0, 1, 'd3', 0.35);
  R.prop('cl_steps', -7.1, 0, FZ + 3.0, -HP + 0.2);

  // ================= north: music corner and window seat
  A.onSide(R, 'N', -3.79, () => windowSeat(R, 2.0, 'ws1'));
  let music;
  A.onSide(R, 'N', -0.25, () => { music = organ(R); });
  conductor(R, -0.25, 2.75, PI, music);
  for (const [x, z] of [[-2.0, 3.9], [1.3, 3.9]]) R.prop('cl_musicstand', x, 0, z, Math.atan2(-0.25 - x, 2.75 - z) + PI * 0);
  R.prop('plant', -7.4, 0, Z1 - 1.1, 0.5, { s: 1.2 });
  R.prop('cl_plantpot', -2.3, 0, Z1 - 0.5, 1, { s: 1.3 }); R.post(-2.3, Z1 - 0.5, 0.25, 0.6);
  R.geo((g) => A.gSide(g, R, 'N', -6.15, () => { landscape(g, 0, 2.7, 1.5, 1.1, 1); }));
  A.onSide(R, 'N', -6.15, () => {
    R.solid(0, 0.25, 1.8, 0.5, 1.1);
    R.geo((g) => A.bookcase(g, -0.9, 0.9, 1.1, R.sub('low1'), { d: 0.4, crown: false, nb: 2 }));
    R.geo((g) => { g.m(COAK2); g.bmm(-0.98, 1.1, 0, 0.98, 1.15, 0.48, 0.012); });
    R.prop('cl_globe_s', -0.55, 1.15, 0.24, 0.5, { s: 1.2 }); R.breakable('vase', 0.55, 1.15, 0.24, 0, { s: 0.8, tint: [0.7, 0.5, 0.25] }); R.prop('cl_stack1', 0, 1.15, 0.24, 1);
  });
  R.light(-0.25, 3.0, 3.6, { i: 7, r: 7, color: PALE, flicker: 0.03 });

  // ================= south: books, trophies, clock
  A.onSide(R, 'S', -5.5, () => shelfCase(R, -1.9, 1.9, 3.7, 's1', { nb: 3, ladder: -1.2 }));
  carousel(R, 1.15, 2.3);
  drift(R, -3.1, Z0 + 0.6, 2, 'd4', 0.3);
  R.geo((g) => A.gSide(g, R, 'S', -2.7, () => { landscape(g, 0, 3.0, 1.0, 0.85, 2); }));
  A.onSide(R, 'S', -1.7, () => A.wallLight(R, 0, 2.1, 0, { light: 5 }));
  A.onSide(R, 'S', 1.65, () => A.wallLight(R, 0, 2.2, 0, {}));
  // a low island of books screens the fireside from the stacks
  island(R, -5.0, -3.05, 0, 2.2, 1.25, 'isl');
  R.prop('cl_globe_s', -5.5, 1.31, -3.05, 1, { s: 1.1 });
  A.candleGroup(R, -4.5, 1.31, -3.2, { n: 3, s: 0.8 });
  R.movable('cl_stool', -4.2, 0, -4.4, 0.3);
  R.movable('cl_cushion', -6.6, 0.01, -3.9, 0.7, { tint: CLOTHS[3] });
  R.movable('cl_tome', -5.0, 1.31, -2.8, 1.3, { tint: SPINES[2], s: 0.9 });
  // reading table heaped with marking, by the north-west window
  R.at(-4.4, 0, 3.95, 0.1, () => {
    R.solid(0, 0, 1.7, 0.85, 0.78);
    R.geo((g) => {
      g.m(COAK2); g.bb(0, 0.75, 0, 1.7, 0.06, 0.85, 0.015); g.m(COAK); g.bx(-0.78, 0.6, -0.36, 0.78, 0.72, 0.36);
      for (const s of [-1, 1]) for (const k of [-1, 1]) turned(g, s * 0.75, 0, k * 0.33, 0.72, 0.04, 'leg');
      g.bb(0, 0.18, 0, 1.5, 0.04, 0.06, 0.01);
      const q = R.sub('rt'); bookStack(g, -0.6, 0.78, 0.15, 8, 1.1, q); bookStack(g, -0.62, 0.78, -0.2, 5, 1, q); bookStack(g, 0.62, 0.78, 0.2, 6, 1.1, q);
      g.in(-0.1, 0.78, 0.25, 0.1, () => C.books3d(g, -0.3, 0.3, 0, 0.1, 0.3, q, { ends: true, top: true, gaps: 0 }));
    });
    R.prop('cl_openbook2', 0.05, 0.78, -0.15, PI + 0.1); R.prop('cl_scrolls', 0.55, 0.78, -0.2, 0.4);
    R.breakable('cl_wine', 0.3, 0.78, 0.0, 0, { tint: [0.7, 0.05, 0.08] });
    R.movable('cl_goblet', -0.3, 0.78, -0.25, 0);
    R.prop('cl_stool', 1.2, 0, -0.1, 0.2);
  });
  drift(R, 1.45, 4.9, 1, 'd8', 0.3);

  // ================= raised study
  A.platform(R, PX, Z0, X1, Z1, PH, { side: COAK, top: 'classes_cboards', nose: COAK2, faces: 'x',
    steps: [{ a: [PX - 0.75, 0, -0.6], b: [PX + 0.02, PH, -0.6], w: 2.6, n: 2 }] });
  const rails = [[Z0 + 0.1, -2.0], [0.8, Z1 - 0.1]];
  for (const [a, b] of rails) railCol(R, [PX + 0.08, PH, a], [PX + 0.08, PH, b], 1.0);
  R.geo((g) => {
    for (const [a, b] of rails) {
      const x = PX + 0.08;
      g.m(COAK2); g.sweep([[x, PH + 0.92, a], [x, PH + 0.92, b]], C.scaleProf('rail', 0.1, 0.07), { closed: true, caps: true });
      g.m(COAK); g.bb(x, PH + 0.05, (a + b) / 2, 0.1, 0.1, b - a, 0.01);
      const n = Math.round((b - a) / 0.2);
      for (let i = 1; i < n; i++) stampAt(g, 'fbal', (q) => { q.m(COAK2); turned(q, 0, 0, 0, 0.8, 0.03, 'bal', 6); }, x, PH + 0.1, lerp(a, b, i / n));
      for (const z of [a + 0.08, b - 0.08, (a + b) / 2]) { g.m(COAK); g.blk(x, PH, z, 0.16, 1.05, 0.16, 0.015); g.m(COAK2); g.blk(x, PH + 1.05, z, 0.2, 0.05, 0.2, 0.01); g.m(BRASS); g.ball(x, PH + 1.18, z, 0.08, 10); }
    }
  });

  R.at(0, PH, 0, 0, () => {
    R.geo((g) => {
      A.carpet(g, 3.9, -0.6, 4.0, 2.8, { yaw: HP, n: 1 });
      g.in(X1, 0, CZ, -HP, () => A.wainscot(g, -6.05, 6.05, 1.0, { mat: COAK }));
      g.in(4.0, 0, Z1, PI, () => { A.wainscot(g, -1.9, 1.9, 0.8, { mat: COAK }); });
    });
    // desk, with the professor perched on cushions
    R.at(3.55, 0, -0.6, -HP, () => {
      R.solid(0, 0, 2.1, 1.0, 0.8);
      R.geo((g) => {
        masterDesk(g, 2.1, 1.0, 0.8, { a: COAK, b: COAK2, top: 'classes_blue', plain: true });
        g.in(0, 0, -1.0, 0.1, () => { M.wingChair(g, BLUE, { s: 0.95 }); g.m('velvet').c(GOLD); g.soft(0, 0.54, 0.08, 0.48, 0.12, 0.5, 0.05, 0.02, 1); g.c(1); });
        g.in(0.75, 0, -1.0, 0.3, () => M.folioStack(g, R.sub('fs'), 0.3, 0.5, 0.42, 3));
      });
      R.seat(0, -0.95, 0, 'chair', { height: 0.6, teacher: true, staff: true });
      const y = 0.804;
      autoQuill(R, 0, y, -0.18);
      R.prop('cl_stack2', -0.78, y, -0.2, 0.3); R.prop('cl_stack1', 0.8, y, -0.22, 1.2); R.prop('papers', 0.42, y, -0.15, 0.4);
      R.movable('cl_tome', -0.45, y, -0.22, 1.4, { tint: SPINES[6], s: 0.9 });
      A.tableLamp(R, 0.75, y, 0.25, { light: 7, r: 7 });
      A.candleGroup(R, -0.75, y, 0.25, { n: 3, s: 0.8 });
      R.prop('cl_orb', 0.3, y, 0.3, 0, { tint: [0.5, 0.7, 1], s: 1.2 }); R.prop('cl_teacup', -0.3, y, 0.3, 2, { s: 1.1 }); R.prop('cl_scrolls', 0.0, y, 0.3, 0.1, { s: 0.9 });
    });
    R.at(X1, 0, -0.6, -HP, () => {
      shelfCase(R, -2.3, 2.3, 3.5, 'e1', { nb: 4, cup: 0.75, heap: false });
      shelfCase(R, -5.0, -3.4, 3.5, 'e2', { nb: 1, cup: 0.75, heap: false });
      M.longcase(R, -2.85, 0.05);
    });
    R.at(X1, 0, 3.6, -HP, () => trophyCase(R));
    // south end of the platform
    R.at(4.0, 0, Z0, 0, () => {
      R.geo((g, q) => { A.wainscot(g, -1.8, 1.8, 1.0, { mat: COAK }); A.chalkboard(g, q, -0.2, 1.3, 2.2, 1.4, 0.03, (gg, rr, w, h, z) => M.charmChalk(gg, rr, w, h, z, 2)); landscape(g, -0.2, 3.6, 1.3, 0.8, 1); });
    });
    R.prop('globe', 2.75, 0, Z0 + 0.8, 0.4);
    drift(R, 4.6, Z0 + 0.8, 3, 'd5', 0.45);
    // north end: reading chair by the window
    armchair(R, 3.4, Z1 - 1.2, PI + 0.5, GOLD, { s: 0.95, throw: [0.15, 0.2, 0.4] });
    R.post(2.6, Z1 - 0.6, 0.3, 0.65); R.geo((g) => g.in(2.6, 0, Z1 - 0.6, 0, () => M.roundTable(g, 0.3, 0.65)));
    A.candleGroup(R, 2.6, 0.65, Z1 - 0.6, { light: 4, r: 6 });
    R.prop('cl_plantpot', 4.6, 0, Z1 - 0.5, 2, { s: 1.4 }); R.post(4.6, Z1 - 0.5, 0.25, 0.6);
    R.prop('cl_steps', 4.95, 0, 1.2, HP);
    drift(R, 2.75, 1.6, 2, 'd6', 0.35);
    R.prop('cl_cchair', 2.8, 0, -2.8, HP + 0.7);
  });

  // ================= overhead
  A.brassChandelier(R, -1.5, 3.8, -1.0, { r: 0.7, n: 8, top: H, light: 16, range: 11 });
  M.floatCandles(R, -4.8, 3.3, FZ, { per: 6, v: 2, spread: [1.0, 0.35, 1.2], amp: [0.3, 0.12, 0.3], light: 9, r: 9, key: 'f1' });
  M.floatCandles(R, 3.8, 3.6, -0.6, { per: 5, v: 1, spread: [0.8, 0.3, 1.2], amp: [0.2, 0.12, 0.3], light: 8, r: 8, key: 'f2' });
  M.floatCandles(R, -5.0, 3.9, -3.8, { per: 4, v: 3, spread: [0.8, 0.3, 0.6], amp: [0.3, 0.1, 0.2], light: 6, r: 7, key: 'f3' });
  M.floatCandles(R, -2.6, 2.4, -1.8, { per: 3, v: 1, spread: [0.3, 0.15, 0.3], amp: [0.1, 0.08, 0.1], interact: true, key: 'f4' });
  M.floatFeathers(R, 1.0, 2.6, 2.3, { n: 5, rad: 0.8, hy: 0.25, v: 2, s: 1.0 });
  M.flyingBook(R, [-2.5, 3.4, 0.5], (t) => [-2.6 + Math.sin(t * 0.3) * 3.0, 3.1 + Math.sin(t * 0.6) * 0.25, 1.6 + Math.sin(t * 0.6) * 1.4], { v: 1, s: 1.1, pad: 6 });
  M.flyingBook(R, [-2.5, 3.4, 0.5], (t) => [-3.4 + Math.cos(t * 0.25) * 2.2, 4.2 + Math.sin(t * 0.5) * 0.2, 1.2 + Math.sin(t * 0.25) * 2.2], { v: 3, s: 1.1, pad: 6, ph: 3 });
  bookSpiral(R, -5.0, 1.9, -3.05);

  for (const w of R.windows) {
    R.light(w.x, 3.0, w.z - 1.6, { mode: 'day', keep: true, color: [1, 0.85, 0.65], i: 16, r: 9, size: 1.5, flicker: 0, vol: 0.12 });
    R.light(w.x, 4.0, w.z - 0.6, { mode: 'night', i: 8, r: 8, color: MOON, size: 1, flicker: 0, vol: 0.2, dir: [0, -0.8, -0.7], angle: 40 });
  }
  R.emit(-2, 2.5, CZ, { rate: 4, box: [5, 1.5, 4], velocity: [0.02, 0.02, 0], speed: 0.05, life: 7, size: 0.014, sizeEnd: 0.014, color: [1, 0.85, 0.6], intensity: 0.7, alpha: 0.5, alphaEnd: 0, fadeIn: 2, turbulence: 0.05, shape: 'glow' });
  void r;
  R.node(0.3, -0.6, 0);
  R.view([0.6, 2.1, -3.6], [-5.2, 1.7, 1.9], 75);
  R.view([-6.6, 2.6, 3.3], [3.5, 1.5, -0.8], 74);
  R.view([-2.4, 1.8, -1.6], [-7.5, 1.4, 1.0], 70);
}
