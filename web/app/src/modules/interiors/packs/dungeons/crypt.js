// Set pieces for cells, crypts, ossuaries and halls.
import { PI, TAU, lerp, clamp, curve, v3, opening, shift, archPts, offset2, GHOST, mul, mix, ell, limb, chain, ring, stroke, circ, cue, follow, bars, topAt, halfAt, put, blobPoly, cached } from './common.js';
import { skullGeo, boneGeo } from './props.js';
import { shackles, hangRod, dcandles, ghostFlame, voussoirs, glyph, arcade } from './dress.js';

// ------------------------------------------------------------------ cells
/** Barred cell against a wall. Wall frame, centred on x=0. */
export function cell(R, w, d, o = {}) {
  const h = o.h || 2.9, rnd = R.sub('cell' + (o.i ?? 0)), t = 0.3, mat = o.mat || R.style.wall;
  const open = !!o.open;
  // side walls
  for (const s of [-1, 1]) if (!(o.skip && o.skip.includes(s))) R.solid(s * w / 2, d / 2, t, d, h, 0, { shadow: false });
  const gw = 1.1, gx = o.gx ?? 0;
  if (open) { const a = -w / 2, b = gx - gw / 2, c = gx + gw / 2, e = w / 2; R.solid((a + b) / 2, d, b - a, 0.15, h, 0, { shadow: false }); R.solid((c + e) / 2, d, e - c, 0.15, h, 0, { shadow: false }); }
  else R.solid(0, d / 2, w, d, h);
  const inner = w - t, spring = h - 0.9;
  const front = [[-inner / 2, 0], ...curve(10, (k) => [-Math.cos(k * PI) * inner / 2, spring + Math.sin(k * PI) * 0.7]), [inner / 2, 0]];
  R.geo((g, r) => {
    g.m(mat);
    for (const s of [-1, 1]) if (!(o.skip && o.skip.includes(s))) { g.bx(s * w / 2 - t / 2, 0, 0, s * w / 2 + t / 2, h + 0.3, d, 'yz'); }
    g.wallHole(-w / 2 - (o.skip?.includes(-1) ? -t / 2 : t / 2), w / 2 + (o.skip?.includes(1) ? -t / 2 : t / 2), 0, h + 0.3, front, d + 0.02, { depth: 0.3 });
    g.wallHole(-w / 2, w / 2, 0, h + 0.3, front, d - 0.28, { dir: -1 });
    g.ao(0.6).hrect(-w / 2, 0, w / 2, d, h + 0.3, false); g.ao(1); g.hrect(-w / 2 - t / 2, 0, w / 2 + t / 2, d + 0.02, h + 0.31);
    g.m(R.style.trim); voussoirs(g, front, 0, 0, d + 0.02, 0.25, 0.06);
    g.mould(-w / 2 - t / 2, w / 2 + t / 2, h + 0.25, 'chamfer', 0.1, 0.16, d + 0.02);
    // bars except the gate
    g.m('dungeons_rust'); const z = d - 0.12, n = Math.round(inner / 0.17);
    for (let i = 1; i < n; i++) { const x = -inner / 2 + (i / n) * inner, top = topAt(front, x); const inGate = Math.abs(x - gx) < gw / 2 + 0.02; g.bx(x - 0.02, inGate ? 2.15 : 0, z - 0.02, x + 0.02, top + 0.03, z + 0.02, 'yY'); }
    for (const y of [0.12, 1.1]) for (const [a, b] of [[-inner / 2, gx - gw / 2], [gx + gw / 2, inner / 2]]) if (b - a > 0.05) g.bx(a, y - 0.03, z - 0.03, b, y + 0.03, z + 0.03);
    g.bx(-inner / 2, 2.12, z - 0.035, inner / 2, 2.2, z + 0.035);
    for (const s of [-1, 1]) g.bx(gx + s * gw / 2 - 0.035, 0, z - 0.035, gx + s * gw / 2 + 0.035, 2.2, z + 0.035);
    if (!o.live) g.in(gx - gw / 2, 0, z, open ? -1.5 : 0, () => gateLeaf(g, gw));
    // contents
    g.m('straw').c(0.6); g.in(-inner / 4, 0, 0, 0, () => g.surf(6, 6, (u, v) => [(u - 0.5) * 1.3, 0.02 + 0.12 * Math.sin(u * PI) * Math.sin(v * PI) * (0.7 + 0.3 * Math.sin(u * 20 + v * 9)), 0.2 + v * 1.9], { facing: [0, 1, 0] })); g.c(1);
    shackles(g, inner / 4, 1.9, 0.35, 0.7);
    g.m(R.style.trim).c(0.7).bmm(inner / 2 - 0.5, 0, 0.9, inner / 2, 0.42, d - 0.6, 0.03, { skip: 'y' }); g.c(1);
    // tally marks
    g.m('dungeons_chalk').c(0.35); for (let k = 0; k < 4; k++) { const x = -inner / 2 + 0.3 + (k % 2) * 0.4, y = 1.3 + (k >> 1) * 0.3; for (let i = 0; i < 4; i++) stroke(g, [[x + i * 0.05, y], [x + i * 0.05 + 0.01, y + 0.2]], 0.012, 0.01); stroke(g, [[x - 0.03, y + 0.04], [x + 0.2, y + 0.16]], 0.012, 0.01); } g.c(1);
    R.fx.wallStain(0, 1.5, 0.012, w, 3, 0.5); void r;
  });
  if (o.live) {
    const st = R.state('cellgate' + o.i, { open }), q = cue(R, gx, 1.2, d);
    R.mover(gx - gw / 2, 0, d - 0.12, 0, (g) => gateLeaf(g, gw), (tt, dt, m) => ({ ry: -1.6 * follow(m, st.open ? 1 : 0, dt, 1.3) }), { key: 'dg_cellgate', state: st, kind: 'gate', useY: 1.2, r: 0.9, pad: 1.5, prompt: '开关牢门 Open / close cell', use: () => { st.open = !st.open; q.sound('creak', 0.8); q.sound('armour', 0.3); } });
  }
  const k = o.kind ?? rnd.int(0, 2);
  if (k === 0) { R.prop('dg_bones', inner / 4, 0, 0.5, rnd() * 3); R.prop('dg_skull', inner / 4 + 0.2, 0, 0.75, rnd() - 0.5); R.geo((g) => g.in(inner / 4, 0, 0.12, 0, () => seatedSkeleton(g))); }
  else if (k === 1) { R.prop('bucket', -inner / 2 + 0.4, 0, d - 0.6, 1); R.breakable('jug', inner / 2 - 0.25, 0.42, 1.4, 0, { tint: [0.4, 0.33, 0.26] }); }
  else { R.prop('dg_skull', -inner / 4, 0.1, 1.0, 0.8); R.prop('bowl', 0.2, 0, d - 0.7, 0); }
}
function gateLeaf(g, gw) {
  g.m('dungeons_rust');
  for (let i = 0; i <= 6; i++) { const x = 0.04 + (i / 6) * (gw - 0.08); g.bx(x - 0.018, 0.06, -0.018, x + 0.018, 2.08, 0.018); }
  for (const y of [0.1, 1.1, 2.05]) g.bx(0.02, y - 0.03, -0.028, gw - 0.02, y + 0.03, 0.028);
  g.bb(gw - 0.16, 1.1, 0.03, 0.16, 0.2, 0.06, 0.01);
}
export function seatedSkeleton(g) {
  g.m('dungeons_oldbone');
  g.in(0, 1.0, 0.12, [0.5, 0.2, 0.25], () => skullGeo(g)); g.m('dungeons_oldbone');
  limb(g, [[0, 0.15, 0.15], [0, 0.6, 0.05], [0, 1.0, 0.1]], 0.025, 0.02, 5, 2);
  for (let i = 0; i < 6; i++) { const y = 0.88 - i * 0.065, r = 0.1 + Math.sin((i / 6) * PI) * 0.05; g.in(0, y, 0.17, [0.15, 0, 0], () => g.torus(0, 0, 0, r, 0.011, 10, 3, PI * 1.6, PI * 0.7 + PI), [1, 1, 0.75]); }
  ell(g, 0, 0.14, 0.18, 0.15, 0.08, 0.1, 8);
  for (const s of [-1, 1]) {
    limb(g, [[s * 0.18, 0.9, 0.1], [s * 0.24, 0.6, 0.15], [s * 0.2, 0.35, 0.4]], 0.018, 0.015, 4, 1);
    limb(g, s > 0 ? [[0.1, 0.1, 0.2], [0.16, 0.4, 0.55], [0.18, 0.04, 0.8]] : [[-0.1, 0.1, 0.2], [-0.2, 0.06, 0.62], [-0.3, 0.04, 1.0]], 0.024, 0.018, 5, 1);
    g.rod([0, 0.92, 0.1], [s * 0.18, 0.9, 0.1], 0.015, 0.015, 4);
  }
}

// ------------------------------------------------------------------ tombs
/** Recumbent effigy lying along Z, head at -Z, resting on y=0. */
export function effigy(g, mat, kind = 0) {
  g.m(mat);
  g.soft(0, 0.06, -0.82, 0.5, 0.12, 0.3, 0.05, 0.01, 1); // pillow
  // robed body
  g.in(0, 0.1, 0.95, [-PI / 2, 0, 0], () => g.lathe([[0.2, 0], [0.24, 0.05], [0.2, 0.5], [0.19, 0.95], [0.21, 1.2], [0.25, 1.42], [0.2, 1.52], [0.08, 1.58], [0, 1.6]], { seg: 14, arc: PI, phase: PI, smooth: true, rmod: (u, v) => 1 + (v < 0.6 ? 0.06 * Math.sin(u * 40) : 0) }), [1.15, 1, 0.75]);
  ell(g, 0, 0.2, -0.78, 0.1, 0.11, 0.13, 10); ell(g, 0, 0.31, -0.77, 0.02, 0.03, 0.03, 5);
  if (kind === 0) { g.in(0, 0.2, -0.86, [-PI / 2, 0, 0], () => g.lathe([[0.115, 0], [0.12, 0.08], [0.1, 0.08]], { seg: 10 })); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI; g.ball(Math.cos(a) * 0.12, 0.2 + Math.sin(a) * 0.12, -0.95, 0.02, 4); } limb(g, [[0, 0.27, -0.68], [0, 0.3, -0.55], [0, 0.27, -0.4]], 0.07, 0.01, 6, 2); }
  else if (kind === 1) g.in(0, 0.2, -0.84, [-PI / 2, 0, 0], () => g.lathe([[0.2, 0], [0.11, 0.03], [0.07, 0.2], [0, 0.42]], { seg: 10, arc: PI, phase: PI }));
  else ell(g, 0, 0.17, -0.8, 0.14, 0.12, 0.17, 8);
  for (const s of [-1, 1]) { limb(g, [[s * 0.25, 0.14, -0.5], [s * 0.27, 0.14, -0.22], [s * 0.05, 0.3, -0.36]], 0.065, 0.045, 6, 2); ell(g, s * 0.08, 0.2, 0.98, 0.06, 0.12, 0.06, 6); }
  ell(g, 0, 0.36, -0.38, 0.035, 0.08, 0.05, 6);
  if (kind === 2 || kind === 0) { g.bx(-0.025, 0.27, -0.25, 0.025, 0.3, 0.75); g.bx(-0.14, 0.265, -0.27, 0.14, 0.305, -0.23); }
  if (kind === 1) g.rod([0.3, 0.12, -0.9], [0.3, 0.12, 0.9], 0.02, 0.02, 5);
  ell(g, 0, 0.1, 1.12, 0.2, 0.1, 0.1, 8); // hound at the feet
}
/** Tomb chest centred at origin, long axis Z. */
export function tomb(R, x, z, yaw, o = {}) {
  const w = 1.25, l = 2.6, h = 0.95, mat = o.mat || 'dungeons_trim';
  R.at(x, 0, z, yaw, () => {
    R.solid(0, 0, w + 0.2, l + 0.2, h + 0.3, 0, { walk: false });
    R.geo((g) => {
      g.m(mat).c(0.85); g.bmm(-w / 2 - 0.15, 0, -l / 2 - 0.15, w / 2 + 0.15, 0.16, l / 2 + 0.15, 0.03, { skip: 'y' }); g.bmm(-w / 2 - 0.07, 0.16, -l / 2 - 0.07, w / 2 + 0.07, 0.26, l / 2 + 0.07, 0.03, { skip: 'y' });
      g.c(1).m(o.body || 'dungeons_carve').bx(-w / 2 + 0.04, 0.26, -l / 2 + 0.04, w / 2 - 0.04, h - 0.14, l / 2 - 0.04, 'yY');
      g.m(mat);
      for (const [ry, len, off, n] of [[PI / 2, l, w / 2, 4], [-PI / 2, l, w / 2, 4], [0, w, l / 2, 2], [PI, w, l / 2, 2]]) g.in(0, 0, 0, ry, () => { for (let i = 0; i < n; i++) { const cx = -len / 2 + ((i + 0.5) / n) * len; g.archMould(shift(archPts('gothic', len / n - 0.16, 0.48, 4), cx, 0.3), 'archivoltS', 0.05, 0.05, off - 0.04); } });
      for (const i of [-1, 1]) for (const j of [-1, 1]) g.cyl(i * (w / 2 - 0.03), 0.26, j * (l / 2 - 0.03), 0.06, 0.06, h - 0.4, 8, 0);
      g.bmm(-w / 2 - 0.04, h - 0.16, -l / 2 - 0.04, w / 2 + 0.04, h - 0.08, l / 2 + 0.04, 0.02);
      if (!o.live) lid(g);
    });
    function lid(g) { g.m(mat).bmm(-w / 2 - 0.1, h - 0.08, -l / 2 - 0.1, w / 2 + 0.1, h + 0.04, l / 2 + 0.1, 0.03); if (o.effigy !== false) g.in(0, h + 0.04, 0, 0, () => effigy(g, o.fig || 'trim', o.kind || 0), 0.95); else { g.m('dungeons_brass'); g.in(0, h + 0.045, 0, [-PI / 2, 0, 0], () => { stroke(g, circ(0, 0, 0.4, 24), 0.03, 0); glyph(g, 0, 0, 0.25, 0, o.kind || 0, 0.04); }); } }
    if (o.live) {
      R.geo((g) => { g.m('black').hrect(-w / 2 + 0.06, -l / 2 + 0.06, w / 2 - 0.06, l / 2 - 0.06, h - 0.13); g.m('dungeons_oldbone'); g.in(0, h - 0.2, -0.7, [-PI / 2 + 0.3, 0, 0], () => skullGeo(g)); });
      const st = R.state('tomb' + o.live, { open: false }), q = cue(R, 0, h + 0.2, 0);
      const L = R.light(0, h + 0.6, 0, { i: 5, r: 6, color: o.glow || GHOST, mode: 'always', flicker: 0.15 }); L.on = st.open ? 1 : 0;
      R.mover(0, 0, 0, 0, lid, (t, dt, m) => { const k = follow(m, st.open ? 1 : 0, dt, 0.5); L.on = k; return { x: k * 0.55, ry: k * 0.12, y: Math.sin(k * PI) * 0.03 + (k > 0 && k < 1 ? Math.sin(t * 60) * 0.004 : 0) }; }, { state: st, useY: h + 0.2, r: 1.3, pad: 1.5, kind: 'container', prompt: '推开石棺盖 Slide the sarcophagus lid', use: () => { st.open = !st.open; q.sound('stair_grind', 0.6); q.burst('dust', null, 1); if (st.open) { q.sound('ghost', 0.5); q.puff(o.glow || GHOST, 12, 1); } } });
    }
  });
}

/** Standing robed statue, ~2.2 m, facing +Z. */
export function statue(g, mat = 'trim', kind = 0) {
  g.m(mat);
  g.lathe([[0.42, 0], [0.4, 0.1], [0.33, 0.6], [0.27, 1.1], [0.25, 1.3], [0.29, 1.55], [0.27, 1.68], [0.12, 1.78], [0, 1.8]], { seg: 18, smooth: true, rmod: (u, v) => 1 + 0.09 * (1 - v) * Math.sin(u * TAU * 9 + kind) });
  g.in(0, 0, -0.08, 0, () => g.lathe([[0.46, 0.02], [0.36, 1.0], [0.33, 1.6], [0.14, 1.8]], { seg: 12, arc: PI * 1.1, phase: -PI * 0.05, rmod: (u) => 1 + 0.07 * Math.sin(u * 50) }));
  ell(g, 0, 1.93, 0.02, 0.12, 0.15, 0.14, 12); ell(g, 0, 1.92, 0.16, 0.022, 0.04, 0.03, 5);
  if (kind % 2 === 0) { limb(g, [[0, 1.86, 0.12], [0, 1.65, 0.2], [0, 1.4, 0.24]], 0.1, 0.015, 8, 3); g.lathe([[0.2, 2.02], [0.13, 2.05], [0.09, 2.25], [0.03, 2.45], [0, 2.55]], { seg: 12, z: 0.0 }); }
  else { g.lathe([[0.17, 1.72], [0.18, 1.95], [0.12, 2.1], [0, 2.14]], { seg: 12, z: -0.03, arc: PI * 1.4, phase: -PI * 0.2 }); for (const s of [-1, 1]) limb(g, [[s * 0.12, 1.95, 0], [s * 0.16, 1.6, 0.08], [s * 0.14, 1.3, 0.16]], 0.05, 0.03, 6, 2); }
  // arms
  limb(g, [[-0.27, 1.6, 0], [-0.34, 1.3, 0.1], [-0.12, 1.25, 0.3]], 0.09, 0.08, 8, 3);
  limb(g, [[0.27, 1.6, 0], [0.36, 1.32, 0.12], [0.36, 1.4, 0.38]], 0.09, 0.07, 8, 3);
  g.ball(-0.08, 1.25, 0.33, 0.05, 6); g.ball(0.36, 1.42, 0.42, 0.05, 6);
  switch (kind % 4) {
    case 0: g.bx(0.33, 0.3, 0.41, 0.39, 1.35, 0.43); g.bx(0.2, 1.33, 0.4, 0.52, 1.37, 0.44); g.rod([0.36, 1.35, 0.42], [0.36, 1.55, 0.42], 0.02, 0.02, 5); break; // sword
    case 1: g.lathe([[0.07, 0], [0.02, 0.04], [0.02, 0.12], [0.09, 0.18], [0.1, 0.28], [0, 0.2]], { x: -0.05, y: 1.27, z: 0.36, seg: 10 }); break; // cup
    case 2: g.rod([0.36, 0, 0.42], [0.36, 2.3, 0.42], 0.025, 0.025, 6); g.ball(0.36, 2.36, 0.42, 0.08, 8); break; // staff
    default: g.in(-0.05, 1.35, 0.36, [0.5, 0, 0], () => g.bb(0, 0, 0, 0.36, 0.06, 0.28, 0.01)); g.torus(0, 2.03, 0.02, 0.125, 0.018, 12, 4);
  }
}

// ------------------------------------------------------------------ ossuary
function boneWallGeo(g, r) { // 1.2 wide x 1.0 high panel of stacked long bones, ends out
  g.m('black').vrect(-0.6, 0, 0.6, 1.0, 0.0);
  g.m('dungeons_oldbone');
  for (let j = 0; j < 9; j++) for (let i = 0; i < 11; i++) {
    const x = -0.55 + i * 0.11 + (j % 2) * 0.05, y = 0.06 + j * 0.11; if (x > 0.58) continue;
    g.jit(0.45); const z = 0.1 + r() * 0.06, s = 0.05 + r() * 0.012, a0 = r() * 3, b = g.vcount;
    // double-lobed knob: a squat 6-sided cap
    g.vertex(x, y, z + 0.03, 0, 0, 1, x, y);
    for (let k = 0; k < 6; k++) { const a = a0 + (k / 6) * TAU, c = Math.cos(a), n = Math.sin(a), q = s * (k % 3 === 0 ? 1.15 : 0.85); g.vertex(x + c * q, y + n * q, z, c * 0.8, n * 0.8, 0.6, x + c * q, y + n * q); }
    g.ao(0.4); for (let k = 0; k < 6; k++) { const a = a0 + (k / 6) * TAU, c = Math.cos(a), n = Math.sin(a); g.vertex(x + c * s * 0.8, y + n * s * 0.8, 0, c, n, 0, x, y); } g.ao(1);
    for (let k = 0; k < 6; k++) { const p = b + 1 + k, q = b + 1 + ((k + 1) % 6); g.tri(b, p, q); g.quadIdx(p, p + 6, q + 6, q); }
  }
  g.c(1);
}
/** A wall of stacked bones with skull courses, in the wall frame. */
export function ossuaryWall(R, x0, x1, h, o = {}) {
  const W = x1 - x0, n = Math.max(1, Math.round(W / 1.2)), pw = W / n, rows = Math.max(1, Math.floor(h / 1.25));
  R.solid((x0 + x1) / 2, 0.15, W, 0.3, h, 0, { shadow: false });
  const rnd = R.sub('oss' + x0.toFixed(1) + R.fr.x.toFixed(1));
  R.geo((g) => {
    g.m(R.style.trim).c(0.8).bmm(x0 - 0.05, 0, 0, x1 + 0.05, 0.3, 0.36, 0.03, { skip: 'y' }); g.bmm(x0 - 0.05, 0.3 + rows * 1.25, 0, x1 + 0.05, 0.42 + rows * 1.25, 0.34, 0.03); g.c(1);
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const v = (i + j) % 2; put(g, 'bonewall' + v, boneWallGeo, x0 + (i + 0.5) * pw, 0.3 + j * 1.25, 0.05, 0, [pw / 1.2, 1, 1]); }
    g.m('black').vrect(x0, 0.3, x1, 0.3 + rows * 1.25, 0.04);
  });
  for (let j = 0; j < rows; j++) { const m = Math.floor(W / 0.19); for (let i = 0; i < m; i++) { if (rnd() < 0.06) continue; R.prop(o.fine && j === 0 && i % 3 === 0 ? 'dg_skull' : 'dg_skull_lo', x0 + (i + 0.5) * (W / m), 0.3 + j * 1.25 + 1.02, 0.16, (rnd() - 0.5) * 0.4, { s: 1.15 + rnd() * 0.15 }); } }
}
export function skullPile(R, x, z, r = 0.8) {
  const rnd = R.sub('pile' + x.toFixed(1) + z.toFixed(1));
  R.post(x, z, r * 0.8, r * 0.8);
  R.geo((g) => { g.m('dungeons_oldbone').c(0.35).lathe([[r * 0.95, 0], [r * 0.7, r * 0.35], [r * 0.3, r * 0.7], [0, r * 0.8]], { x, z, seg: 10 }); g.c(1); });
  const rings = [[0.9, 0, 14], [0.68, 0.25, 11], [0.45, 0.48, 7], [0.2, 0.68, 3]];
  for (const [rr, y, n] of rings) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + y * 5; R.prop(i % 5 ? 'dg_skull_lo' : 'dg_skull', x + Math.cos(a) * rr * r, y * r, z + Math.sin(a) * rr * r, PI / 2 - a + (rnd() - 0.5) * 0.8, { s: 1.2 + rnd() * 0.2 }); }
  R.prop('dg_skull', x, r * 0.8, z, rnd() * 6, { s: 1.4 });
}
/** Chandelier of bones. */
export function boneChandelier(R, x, y, z, o = {}) {
  const r = o.r || 0.9, top = R.ceilAt(x, z);
  R.geo((g) => {
    g.m('dungeons_iron'); hangRod(g, x, y + 0.9, z, top + 0.1);
    g.m('dungeons_oldbone'); g.cyl(x, y - 0.6, z, 0.04, 0.05, 1.5, 6, 3);
    for (let i = 0; i < 8; i++) g.ball(x, y - 0.5 + i * 0.17, z, 0.07, 6, 0.6);
    for (const [rr, yy, n] of [[r, y, 8], [r * 0.55, y + 0.5, 6]]) {
      g.torus(x, yy, z, rr, 0.03, 20, 4);
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, c = Math.cos(a), s = Math.sin(a); limb(g, [[x, yy - 0.3, z], [x + c * rr * 0.6, yy - 0.3, z + s * rr * 0.6], [x + c * rr, yy, z + s * rr]], 0.025, 0.02, 4, 3); g.in(x + c * rr, yy - 0.02, z + s * rr, PI / 2 - a, () => skullGeo(g, true)); g.m('wax').c(0.6, 0.55, 0.45).cyl(x + c * rr, yy + 0.16, z + s * rr, 0.025, 0.022, 0.12, 6); g.c(1).m('dungeons_oldbone'); }
    }
  });
  for (const [rr, yy, n] of [[r, y, 8], [r * 0.55, y + 0.5, 6]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU; R.sprite('candle', x + Math.cos(a) * rr, yy + 0.28, z + Math.sin(a) * rr, 0.03, 0.09); }
  return R.light(x, y - 0.6, z, { i: o.light || 14, r: o.range || 11, color: o.color || [1, 0.62, 0.32], flicker: 0.08, size: 0.5, vol: 0.25 });
}

// ------------------------------------------------------------------ misc
export function brazier(R, x, z, o = {}) {
  const ghost = o.ghost, col = o.color || (ghost ? GHOST : [1, 0.5, 0.22]), s = o.s || 1;
  R.post(x, z, 0.45 * s, 1.2, { walk: false });
  R.geo((g) => put(g, 'brazier' + (ghost ? 'g' : ''), (q) => {
    q.m('dungeons_iron');
    for (let i = 0; i < 3; i++) q.in(0, 0, 0, (i / 3) * TAU, () => { limb(q, [[0, 0.02, 0.45], [0, 0.15, 0.35], [0, 0.55, 0.14], [0, 0.85, 0.25], [0, 1.05, 0.42], [0, 1.25, 0.46]], 0.03, 0.02, 5, 3); q.ball(0, 0.04, 0.46, 0.05, 6); });
    q.torus(0, 0.55, 0, 0.15, 0.025, 10, 4);
    q.lathe([[0, 0.82], [0.2, 0.85], [0.38, 0.98], [0.46, 1.12], [0.48, 1.16], [0.43, 1.16], [0.3, 1.0], [0, 0.95]], { seg: 16 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; q.cyl(Math.cos(a) * 0.46, 1.15, Math.sin(a) * 0.46, 0.025, 0, 0.14, 4, 0); }
    if (ghost) q.m('dungeons_litjar').c(0.2, 0.4, 0.9); else q.m('dungeons_coals');
    q.lathe([[0.42, 1.08], [0.25, 1.18], [0, 1.22]], { seg: 10, rmod: (u, v) => 1 + 0.08 * Math.sin(u * 40 + v * 5) });
  }, x, 0, z, x, s));
  let fs;
  if (ghost) fs = [R.sprite('wisp', x, 1.1 * s, z, 0.45 * s, 1.3 * s, { color: col, i: 1.0, always: true }), R.sprite('wisp', x, 1.1 * s, z, 0.3 * s, 0.9 * s, { color: mix(col, [1, 1, 1], 0.3), i: 1.0, always: true }), R.sprite('orb', x, 1.3 * s, z, 0.25 * s, 0.25, { color: col, i: 0.6, always: true })];
  else fs = [R.sprite('fire', x, 1.1 * s, z, 0.36 * s, 0.7 * s, { i: 0.7, min: 0.6 })];
  R.sprite('halo', x, 1.5 * s, z, 1.3 * s, 1, { color: col, i: 0.12, always: !!ghost });
  const l = o.light === false ? null : R.light(x, 1.9 * s, z, { i: o.light || 14, r: o.r || 11, color: col, flicker: 0.2, mode: ghost ? 'always' : 'fire', vol: 0.3 });
  if (!ghost) R.flame(fs, { light: l, kind: 'torch', tags: ['brazier'] });
  return l;
}

/** Stone bench along local X. */
export function stoneBench(R, x, z, len, yaw, o = {}) {
  R.at(x, o.y || 0, z, yaw, () => {
    R.solid(0, 0, len, 0.45, 0.45);
    R.geo((g) => { g.m(o.mat || R.style.trim).c(0.85); g.wear(0.3).bmm(-len / 2, 0.35, -0.23, len / 2, 0.46, 0.23, 0.03); g.wear(0); const n = Math.max(2, Math.round(len / 1.4) + 1); for (let i = 0; i < n; i++) g.bmm(lerp(-len / 2 + 0.2, len / 2 - 0.2, i / (n - 1)) - 0.1, 0, -0.18, lerp(-len / 2 + 0.2, len / 2 - 0.2, i / (n - 1)) + 0.1, 0.36, 0.18, 0.02, { skip: 'y' }); g.c(1); });
    if (o.seats !== false) { const n = o.n || Math.floor(len / 0.75); for (let i = 0; i < n; i++) R.seat(lerp(-len / 2, len / 2, (i + 0.5) / n), 0, 0, 'bench', { height: 0.46 }); }
  });
}

/** Hanging banner with a simple charge. Wall frame or free. y = bottom. */
export function banner(g, x, y, z, w, h, col, charge = [0.5, 0.38, 0.15], kind = 0, o = {}) {
  g.in(x, y, z, 0, () => {
    g.m('dungeons_iron').rod([-w / 2 - 0.1, h, 0.1], [w / 2 + 0.1, h, 0.1], 0.02, 0.02, 5); for (const s of [-1, 1]) { g.ball(s * (w / 2 + 0.12), h, 0.1, 0.04, 5); if (!o.free) g.rod([s * w * 0.4, h, 0], [s * w * 0.4, h, 0.1], 0.015, 0.015, 4); }
    const wav = (u, v) => 0.1 + Math.sin(u * 9 + kind) * 0.025 * (1.1 - v);
    g.m('cloth').c(col).wind(0.12);
    g.surf(8, 8, (u, v) => [(u - 0.5) * w, v * h + (1 - v) * (o.tatter ? 0.25 * Math.abs(Math.sin(u * 13 + kind)) : (0.5 - Math.abs(u - 0.5)) * w * 0.7) * (v < 0.01 ? 1 : 0) + 0, wav(u, v)], { facing: [0, 0, 1], twoSided: true, su: w, sv: h });
    g.wind(0);
    g.m('cloth').c(charge);
    const zz = 0.135; g.in(0, h * 0.58, 0, 0, () => { const s = w * 0.3; if (kind % 3 === 0) { stroke(g, circ(0, 0, s, 20), s * 0.15, zz); glyph(g, 0, 0, s * 0.6, zz, kind, s * 0.14); } else if (kind % 3 === 1) { stroke(g, [[-s, -s * 0.6], [0, s * 0.4], [s, -s * 0.6]], s * 0.3, zz); stroke(g, [[-s, s * 0.1], [0, s * 1.1], [s, s * 0.1]], s * 0.3, zz); } else { g.fill([[0, s * 1.2], [s * 0.8, 0], [0, -s * 1.2], [-s * 0.8, 0]], zz); g.fill([[0, s * 1.2], [s * 0.8, 0], [0, -s * 1.2], [-s * 0.8, 0]], zz - 0.001, -1); } });
    g.vrect(-w / 2, h - 0.22, w / 2, h - 0.14, 0.13); g.c(1);
  });
}
void clamp; void v3; void opening; void offset2; void mul; void chain; void ring; void halfAt; void blobPoly; void cached; void boneGeo; void dcandles; void ghostFlame; void arcade;
