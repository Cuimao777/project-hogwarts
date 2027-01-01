// Torch-lit dungeon passages. Everything solid stays within half a metre of the walls.
import { cobwebs } from '../../lib.js';
import { PI, TAU, lerp, clamp, curve, opening, shift, archPts, COLD, TORCH, mul, ell, limb, chain, ring, stroke, circ, cue, follow, bars, puddle, blobPoly, topAt } from './common.js';
import { skullGeo } from './props.js';
import { dtorch, dcandles, hangLantern, hangRod, shackles, hangChain, floorGrate, damp, voussoirs, glyph, lanternGeo } from './dress.js';
import { gargoyleHead } from './pieces.js';
import { bays, wallTop, nearDoor, cut, doorCase, uOf } from './util.js';

const NUMERALS = { dungeon_classroom_1: 'V', dungeon_2: 'II', dungeon_3: 'III', dungeon_4: 'IV' };

function numeral(g, s, x, y, z, h = 0.22) {
  const w = h * 0.5, adv = (c) => (c === 'I' ? h * 0.32 : h * 0.62), tot = [...s].reduce((a, c) => a + adv(c), 0);
  let cx = x - tot / 2;
  for (const c of s) {
    const m = cx + adv(c) / 2;
    if (c === 'I') { stroke(g, [[m, y], [m, y + h]], h * 0.13, z); stroke(g, [[m - h * 0.1, y], [m + h * 0.1, y]], h * 0.07, z); stroke(g, [[m - h * 0.1, y + h], [m + h * 0.1, y + h]], h * 0.07, z); }
    else stroke(g, [[m - w / 2, y + h], [m, y], [m + w / 2, y + h]], h * 0.12, z);
    cx += adv(c);
  }
}

// ---------------------------------------------------------------- wall features (wall frame, origin on wall)
const FEATURES = {
  shackles: { w: 1.6, d: 0.1, f(R, rnd) { const len = 0.6 + rnd() * 0.4; R.geo((g) => { shackles(g, 0, 2.0, 0.45, len); g.m('dungeons_rust'); ring(g, 0, 0.5, 0.05, 0.08, 0.018, 10, 4); chain(g, [0, 0.45, 0.06], [0.5, 0.03, 0.45], 0.09, 0.1); }); if (rnd() < 0.5) R.prop('dg_bones', 0.1, 0, 0.4, rnd(), { s: 0.7 }); } },
  grate: { w: 1.5, d: 0.3, f(R, rnd, o) {
    // barred opening with darkness (or a faint glow) behind
    R.solid(0, 0.15, 1.5, 0.3, 2.4, 0, { shadow: false });
    const glow = !!o.glowGrate && rnd() < 0.6;
    R.geo((g) => {
      const loc = opening('round', 0.9, 1.2, 6), p = shift(loc, 0, 1.0);
      g.m(R.style.wall); g.wallHole(-0.75, 0.75, 0, 2.5, p, 0.3, { depth: 0.3, aoIn: 0.4, bottom: true });
      for (const s of [-1, 1]) g.face([s * 0.75, 0, 0], [s * 0.75, 0, 0.3], [s * 0.75, 2.5, 0.3], [s * 0.75, 2.5, 0], [s, 0, 0]);
      g.face([-0.75, 2.5, 0.3], [0.75, 2.5, 0.3], [0.75, 2.8, 0], [-0.75, 2.8, 0], [0, 0.7, 0.7]);
      for (const s of [-1, 1]) g.face([s * 0.75, 2.5, 0], [s * 0.75, 2.5, 0.3], [s * 0.75, 2.8, 0], null, [s, 0, 0]);
      g.m(R.style.trim); g.bmm(-0.6, 0.88, 0.2, 0.6, 1.0, 0.38, 0.02);
      for (const s of [-1, 1]) g.bmm(s > 0 ? 0.45 : -0.65, 1.0, 0.28, s > 0 ? 0.65 : -0.45, 1.75, 0.35, 0.015);
      R.fx.wallStain(0, 0.5, 0.31, 1.0, 1.0, 0.7, [0.1, 0.14, 0.06]);
      voussoirs(g, loc, 0, 1.0, 0.3, 0.2, 0.05);
      if (glow) { g.m('dungeons_ember').c(0.05, 0.12, 0.1).fill(p, 0.02); g.c(1); } else g.m('void').fill(p, 0.02);
      bars(g, p, 0.2, { pitch: 0.15, t: 0.018, rails: [1.35, 1.8], mat: 'dungeons_rust' });
    });
    if (glow) { R.sprite('wisp', 0, 1.0, 0.1, 0.3, 1.0, { color: [0.3, 0.7, 0.55], i: 0.25, always: true }); }
  } },
  niche: { w: 1.1, d: 0.35, f(R, rnd, o, ctx) {
    R.solid(0, 0.17, 1.1, 0.35, 2.3, 0, { shadow: false });
    R.geo((g) => {
      const loc = opening('pointed', 0.7, 1.0, 6), p = shift(loc, 0, 1.05);
      g.m(R.style.wall); g.wallHole(-0.55, 0.55, 0, 2.3, p, 0.35, { depth: 0.33, aoIn: 0.5, bottom: true });
      for (const s of [-1, 1]) g.face([s * 0.55, 0, 0], [s * 0.55, 0, 0.35], [s * 0.55, 2.3, 0.35], [s * 0.55, 2.3, 0], [s, 0, 0]);
      g.m(R.style.trim);
      g.prism([[-0.6, 2.3], [0.6, 2.3], [0, 2.6]], 0, 0.38, { bevel: 0.02, back: false });
      g.archMould(p, 'archivoltS', 0.1, 0.06, 0.35); g.bmm(-0.6, 0, 0, 0.6, 0.25, 0.4, 0.02, { skip: 'y' });
      g.m('dungeons_rubble').c(0.6).ao(0.5).fill(p, 0.03); g.ao(1).c(1);
    });
    const lit = ctx.nicheLights-- > 0;
    if (rnd() < 0.5) { R.prop('dg_skull', -0.14, 1.05, 0.18, 0.3, { s: 1.1 }); dcandles(R, 0.13, 1.05, 0.2, { s: 0.8, light: lit ? 1.6 : 0, r: 6 }); }
    else dcandles(R, 0, 1.05, 0.2, { s: 1.1, n: 5, light: lit ? 1.6 : 0, r: 6 });
  } },
  swag: { w: 2.6, d: 0.1, f(R, rnd) {
    R.geo((g, rnd) => { g.m('dungeons_rust'); const n = 3; for (let i = 0; i < n; i++) { const x = lerp(-1.2, 1.2, i / (n - 1)); g.bb(x, 2.3, 0.02, 0.12, 0.12, 0.04, 0.01); ring(g, x, 2.24, 0.06, 0.06, 0.015, 8, 3); if (i) chain(g, [lerp(-1.2, 1.2, (i - 1) / (n - 1)), 2.2, 0.07], [x, 2.2, 0.07], 0.11, 0.45 + rnd() * 0.3); } chain(g, [1.2, 2.2, 0.07], [1.25, 0.9, 0.08], 0.11); });
  } },
  spout: { w: 1.4, d: 0.5, f(R) {
    R.solid(0, 0.25, 1.3, 0.5, 0.8, 0, { walk: false });
    R.geo((g) => {
      g.m(R.style.trim).moss(0.7);
      g.bmm(-0.65, 0, 0, 0.65, 0.2, 0.5, 0.03, { skip: 'y' }); g.bmm(-0.65, 0.2, 0.38, 0.65, 0.7, 0.5, 0.03); for (const s of [-1, 1]) g.bmm(s * 0.59 - 0.06, 0.2, 0, s * 0.59 + 0.06, 0.7, 0.4, 0.02);
      g.bmm(-0.4, 0.7, 0, 0.4, 2.0, 0.06, 0.02); gargoyleHead(g, 0, 1.6, 0.14, 0.9, R.style.trim); g.moss(0);
      g.m('dungeons_water').c(0.2, 0.4, 0.45).hrect(-0.53, 0.06, 0.53, 0.38, 0.6);
      g.m('dungeons_jet').c(0.7, 0.85, 1).tube(curve(8, (t) => [0, lerp(1.47, 0.6, t * t), lerp(0.36, 0.3, t) + 0.0]), 0.012, { seg: 5 }); g.c(1);
      R.fx.wallStain(0, 1.6, 0.015, 1.8, 2.6, 0.6, [0.1, 0.16, 0.08]);
    });
    R.emit(0, 0.62, 0.3, { rate: 6, velocity: [0, 0.6, 0], speed: 0.3, life: 0.4, size: 0.012, sizeEnd: 0.005, color: [0.6, 0.7, 0.8], intensity: 0.3, gravity: 6, shape: 'glow', maxDistance: 18 });
    puddle(R, 0.2, 0.95, 0.45, 1.6, 0.8);
  } },
  bench: { w: 2.2, d: 0.45, f(R, rnd) {
    R.solid(0, 0.22, 2.1, 0.45, 0.46);
    R.geo((g) => { g.m(R.style.trim).c(0.85); g.wear(0.4).bmm(-1.05, 0.36, 0, 1.05, 0.47, 0.46, 0.03); g.wear(0); for (const x of [-0.8, 0, 0.8]) g.bmm(x - 0.1, 0, 0, x + 0.1, 0.37, 0.38, 0.02, { skip: 'y' }); g.c(1); });
    for (const x of [-0.5, 0.5]) R.seat(x, 0.25, 0, 'bench', { height: 0.47 });
    if (rnd() < 0.6) R.prop('dg_satchel', 0.75, 0.47, 0.22, 0.3, { s: 0.9 });
  } },
  stores: { w: 1.8, d: 0.6, f(R, rnd) {
    R.prop('dg_keg', -0.55, 0, 0.32, rnd() * 3); R.prop('dg_keg', 0.0, 0, 0.3, rnd() * 3, { s: 0.9 }); R.prop('crate', 0.58, 0, 0.32, 0.1, { s: 0.65 });
    if (rnd() < 0.5) R.breakable('urn', 0.58, 0.52, 0.32, 0, { s: 0.6 }); else R.prop('sack', -0.5, 0.6, 0.3, 1, { s: 0.6 });
  } },
  notices: { w: 1.8, d: 0.1, f(R) {
    R.geo((g, r) => {
      g.m('dungeons_wood').bb(0, 1.6, 0.03, 1.7, 1.1, 0.05, 0.01); g.m('planks_dark').vrect(-0.78, 1.12, 0.78, 2.08, 0.058);
      for (let i = 0; i < 9; i++) { const x = -0.6 + (i % 5) * 0.3 + (r() - 0.5) * 0.08, y = 1.38 + Math.floor(i / 5) * 0.42 + (r() - 0.5) * 0.1, w = 0.1 + r() * 0.05, h = 0.13 + r() * 0.06; g.in(x, y, 0.062 + i * 0.002, [0, 0, (r() - 0.5) * 0.25], () => { g.m('paper').c(0.55 + r() * 0.25, 0.5 + r() * 0.2, 0.4 + r() * 0.15).fitV(-w, -h, w, h, 0, 0.5); g.c(1).m('wax').c(0.4, 0.05, 0.04).bx(-0.015, h - 0.04, 0, 0.015, h - 0.01, 0.008); }); }
      g.c(1);
    });
  } },
  bricked: { w: 2.2, d: 0.12, f(R) { // a sealed archway: the maze goes on behind
    R.geo((g) => {
      const loc = opening('round', 1.6, 2.5, 7, 0.8);
      g.m('brick').c(0.3, 0.32, 0.32).fill(loc, 0.015); g.c(1).m(R.style.trim);
      voussoirs(g, loc, 0, 0, 0.01, 0.3, 0.1);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.jit(0.2); const ww = i % 2 ? 0.25 : 0.36; g.bmm(s > 0 ? 0.8 : -0.8 - ww, i * 0.425, 0, s > 0 ? 0.8 + ww : -0.8, i * 0.425 + 0.42, 0.1, 0.02); }
      g.c(1).m('dungeons_rust'); g.bar([-0.85, 0.7, 0.06], [0.85, 1.7, 0.06], 0.08, 0.03, 0.005, [0, 0, 1]); g.bar([-0.85, 1.7, 0.08], [0.85, 0.7, 0.08], 0.08, 0.03, 0.005, [0, 0, 1]);
    });
  } },
  rack: { w: 1.6, d: 0.2, f(R) { // old halberds and manacles on pegs
    R.geo((g) => {
      g.m('dungeons_wood').bb(0, 1.7, 0.04, 1.5, 0.14, 0.08, 0.01); g.bb(0, 0.5, 0.06, 1.5, 0.1, 0.12, 0.01);
      for (let i = 0; i < 4; i++) { const x = -0.55 + i * 0.36; if (i === 2) continue; g.in(x, 0.05, 0.14, [0, 0, (i - 1.5) * 0.03], () => { g.m('dungeons_wood').cyl(0, 0, 0, 0.02, 0.018, 2.2, 6); g.m('dungeons_rust').cyl(0, 2.2, 0, 0.025, 0, 0.3, 4, 0); g.prism([[0, 1.95], [0.16, 1.88], [0.2, 2.05], [0.16, 2.2], [0, 2.14]], -0.006, 0.006); }); }
    });
  } },
};

/** Blind iron gate closing a dead end, with blackness beyond. */
function endGate(R, w, o = {}) {
  const gw = Math.min(2.6, w.len - 1.6), gh = Math.min(3.3, R.h - 1.0), d = 0.5;
  w.at(0, () => {
    R.solid(0, d / 2, w.len, d, 3, 0, { shadow: false });
    R.geo((g) => {
      const loc = opening('round', gw, gh, 10, gw / 2), hl = w.len / 2;
      g.m(R.style.wall); g.wallHole(-hl, hl, 0, R.h, loc, d, {});
      g.m(R.style.trim); g.reveal(loc, d, 0, { aoIn: 0.3 }); voussoirs(g, loc, 0, 0, d, 0.4, 0.1);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const hh = (gh - gw / 2) / 5, ww = i % 2 ? 0.3 : 0.45; g.jit(0.2); g.bmm(s > 0 ? gw / 2 : -gw / 2 - ww, i * hh, d, s > 0 ? gw / 2 + ww : -gw / 2, (i + 1) * hh - 0.01, d + 0.1, 0.02); }
      g.c(1);
      if (o.glow) { g.m('dungeons_ember').c(o.glow).fill(loc, 0.02); g.c(1); } else g.m('void').fill(loc, 0.02);
      // receding arch silhouettes fake depth
      g.m('black'); for (let k = 1; k < 3; k++) { const q = opening('round', gw * (1 - k * 0.25), gh * (1 - k * 0.2), 8, (gw / 2) * (1 - k * 0.25)).map((p) => [p[0], p[1] + k * 0.25]); g.band(q, q.map((p) => [p[0] * 1.12, p[1] * 1.06 + 0.02]), 0.03, 0.05 + 0.01 * k); }
      bars(g, loc, d - 0.15, { pitch: 0.2, t: 0.025, rails: [0.15, 1.1, 2.1], mat: 'dungeons_rust' });
      g.m('dungeons_rust').bb(0, gh / 2, d - 0.15, 0.08, gh, 0.07, 0.01);
      for (let i = -2; i <= 2; i++) if (i) ring(g, i * 0.45, 1.6, d - 0.15, 0.16, 0.015, 12, 3);
      chain(g, [-0.35, 1.25, d - 0.1], [0.35, 1.2, d - 0.1], 0.09, 0.15);
      g.m('dungeons_iron').bb(0, 1.0, d - 0.07, 0.16, 0.18, 0.07, 0.02); ring(g, 0, 1.12, d - 0.07, 0.055, 0.014, 10, 4);
      gargoyleHead(g, 0, gh + 0.62, d + 0.12, 1.2, R.style.trim);
    });
    if (o.glow) { R.sprite('wisp', 0.3, 0.2, 0.15, 0.8, 2.4, { color: mul(o.glow, 6), i: 0.3, always: true }); R.light(0, 1.6, d + 0.6, { i: 4, r: 6, color: mul(o.glow, 8), mode: 'always', flicker: 0.1, vol: 0.4 }); }
    const q = cue(R, 0, 1.2, d);
    R.use(0, 1.2, d, '摇晃铁闸 Rattle the gate', () => { q.sound('door_locked', 0.8); q.sound('armour', 0.4); if (o.glow) q.sound('ghost', 0.4); }, { id: 'gate' + w.i, r: 1.2 });
  });
}

/** Raised portcullis teeth in an open archway. */
function portcullis(R, d) {
  const spec = R.W.doorSpec(d.P);
  R.onWall(d, () => R.geo((g) => {
    g.m('dungeons_rust');
    const n = Math.round(spec.w / 0.3), y0 = spec.h - 0.62;
    for (let i = 1; i < n; i++) { const x = -spec.w / 2 + (i / n) * spec.w, top = topAt(spec.pts, x); if (top < y0 + 0.25) continue; g.bx(x - 0.03, y0 + 0.12, -0.03, x + 0.03, top + 0.05, 0.03, 'yY'); g.in(x, y0 + 0.12, 0, [PI, 0, 0], () => g.cyl(0, 0, 0, 0.04, 0, 0.16, 4, 0)); }
    let hw = 0; for (let x = 0; x < spec.w / 2; x += 0.05) if (topAt(spec.pts, x) > y0 + 0.3) hw = x;
    if (hw > 0.3) g.bx(-hw, y0 + 0.25, -0.045, hw, y0 + 0.33, 0.045);
  }));
}

/** Gibbet cage swaying on a chain. */
function gibbet(R, x, z, y, o = {}) {
  const top = R.ceilAt(x, z), L = top - y;
  const st = R.state('gib' + x.toFixed(1), { k: 0 }), q = cue(R, x, y, z);
  R.mover(x, top, z, 0.4, (g) => {
    g.m('dungeons_rust'); hangRod(g, 0, -L + 1.5, 0, 0.1, 1.0);
    g.in(0, -L, 0, 0, () => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; g.tube(curve(8, (t) => { const r = t > 0.72 ? lerp(0.3, 0.05, (t - 0.72) / 0.28) : 0.2 + 0.12 * Math.sin((t / 0.72) * PI * 0.8); return [Math.cos(a) * r, t * 1.5, Math.sin(a) * r]; }), 0.012, { seg: 3 }); }
      for (const [t, r] of [[0.02, 0.21], [0.3, 0.31], [0.55, 0.3], [0.72, 0.29], [0.88, 0.16]]) g.torus(0, t * 1.5, 0, r, 0.014, 12, 3);
      g.in(0.02, 0.95, 0, [0.3, 0.5, 0.2], () => skullGeo(g));
      g.m('dungeons_oldbone'); for (let i = 0; i < 5; i++) g.torus(0, 0.85 - i * 0.07, 0, 0.13 - i * 0.008, 0.01, 8, 3, PI * 1.5); g.rod([0, 0.4, -0.1], [0, 0.98, -0.08], 0.02, 0.02, 5);
    });
  }, (t, dt) => { st.k = Math.max(0, st.k - dt * 0.25); const a = 0.02 + st.k * 0.12; return { rz: Math.sin(t * 1.3 + x) * a, rx: Math.cos(t * 1.1) * a * 0.5, ry: Math.sin(t * 0.3) * 0.3 }; },
  { key: 'dg_gibbet' + L.toFixed(2), pad: L + 1, ...(o.use ? { useY: -L + 0.6, r: 0.6, prompt: '推动吊笼 Push the gibbet', use: () => { st.k = 1; q.sound('creak', 0.7); } } : {}) });
}

// ---------------------------------------------------------------- dresser
function corridor(R, o) {
  const rnd = R.sub('corr'), C = R.cell.ceil, alongX = R.w > R.dp;
  const long = R.walls.filter((w) => w.len > 8), ends = R.walls.filter((w) => w.len <= 8);
  const ctx = { nicheLights: o.nicheLights ?? 2 };
  const L = alongX ? R.w : R.dp, A = (t, c = 0) => (alongX ? [R.x0 + t, R.cz + c] : [R.cx + c, R.z0 + t]);

  // transverse arch supports and door dressings
  for (const w of long) {
    const b = bays(R, w);
    for (let i = 1; i < b.length - 1; i++) {
      const u = b[i];
      if (nearDoor(w, u, 0.75)) { if (!nearDoor(w, u, 0.3)) w.at(u, () => R.geo((g) => { g.m(R.style.trim).in(0, C.ys, 0, -PI / 2, () => g.prism([[0, 0], [0.3, 0], [0.3, -0.12], [0.18, -0.2], [0.1, -0.4], [0, -0.5]], -0.22, 0.22)); })); continue; }
      w.used.push([u - 0.4, u + 0.4]);
      w.at(u, () => R.geo((g) => {
        g.m(R.style.trim);
        g.bmm(-0.36, 0, 0, 0.36, 0.4, 0.3, 0.03, { skip: 'y' });
        const n = 5, hh = (C.ys - 0.75) / n;
        for (let k = 0; k < n; k++) { g.jit(0.18); const ww = k % 2 ? 0.26 : 0.3; g.bmm(-ww, 0.4 + k * hh, 0, ww, 0.4 + (k + 1) * hh - 0.008, 0.22, 0.025, { skip: 'y' }); }
        g.c(1).bmm(-0.34, C.ys - 0.35, 0, 0.34, C.ys - 0.22, 0.27, 0.02); g.bmm(-0.4, C.ys - 0.22, 0, 0.4, C.ys + 0.05, 0.34, 0.03);
      }));
    }
  }
  for (const d of R.doors) {
    if (d.secret) continue;
    if (d.kind === 'heavy') {
      doorCase(R, d);
      const num = NUMERALS[d.to];
      const room = d.wall ? wallTop(R, d.wall, d.u) - (d.h + 0.72) : 1;
      if (room > 0.5) R.onWall(d, () => R.geo((g) => {
        const y = d.h + 0.72;
        if (num) { g.m(R.style.trim).bb(0, y + 0.12, 0.04, 0.8, 0.4, 0.08, 0.02); g.m('black'); numeral(g, num, 0, y + 0.01, 0.083); }
        else if (d.to === 'potions_classroom') { g.m('dungeons_iron'); g.in(0, y + 0.2, 0.05, 0, () => { ell(g, 0, 0, 0, 0.26, 0.2, 0.06, 10); g.bb(0, 0.17, 0, 0.5, 0.06, 0.1, 0.01); g.m('dungeons_glowjar').c(0.3, 0.9, 0.4); for (let i = 0; i < 3; i++) g.ball((i - 1) * 0.12, 0.3 + (i % 2) * 0.12, 0, 0.04 + (i % 2) * 0.015, 6); g.c(1); }); }
        else if (d.to === 'undercroft_vault') { g.m('dungeons_brass'); for (let i = 0; i < 4; i++) glyph(g, (i - 1.5) * 0.3, y + 0.12, 0.1, 0.02, i, 0.025); }
        else gargoyleHead(g, 0, y + 0.15, 0.12, 1.0, R.style.trim);
      }));
      if (d.to === 'potions_classroom') R.onWall(d, () => { for (const s of [-1, 1]) { dtorch(R, s * 1.95, 2.1, 0, 0, { light: s > 0 ? 9 : false, r: 10 }); } R.sprite('wisp', 0, 0, 0.25, 0.9, 0.8, { color: [0.25, 0.7, 0.35], i: 0.25, always: true }); });
      if (d.to === 'potions_classroom' && d.wall) d.wall.used.push([d.u - 2.3, d.u + 2.3]);
      if (d.to === 'dungeon_hall') R.onWall(d, () => R.sprite('wisp', 0, 0, 0.25, 0.9, 0.9, { color: [0.35, 0.55, 1], i: 0.3, always: true }));
    } else if (d.kind === 'arch' && d.w > 3 && o.portcullis) portcullis(R, d);
  }
  for (const w of ends) if (!w.doors.length) endGate(R, w, { glow: o.gateGlow?.[w.nx + w.nz > 0 ? 0 : 1] });

  // torches, alternating sides
  const step = o.step || 10, nT = Math.max(2, Math.round(L / step));
  const torches = [];
  for (let i = 0; i < nT; i++) {
    const t = ((i + 0.5) / nT) * L;
    for (const k of [i % 2, (i + 1) % 2]) {
      const w = long[k], p = A(t), u0 = uOf(w, p[0], p[1]);
      let best = null;
      for (const [a, b] of w.free({ margin: 0.75, edge: 1.2, h: 3 })) { if (b - a < 0.7) continue; const u = clamp(u0, a + 0.35, b - 0.35); if (Math.abs(u - u0) < 3.5 && (best === null || Math.abs(u - u0) < Math.abs(best - u0))) best = u; }
      if (best === null) continue;
      w.used.push([best - 0.45, best + 0.45]);
      w.at(best, () => dtorch(R, 0, 2.05, 0, 0, { light: o.torch || 11, r: o.range || 10.5, vol: 0.25, color: o.color, out: 1.0 }));
      torches.push(w.pt(best, 1));
      break;
    }
  }

  // wall features
  const bag = o.features; let fi = rnd.int(0, bag.length - 1);
  for (const w of long) {
    for (const [a, b] of w.free({ margin: 0.7, edge: 0.9, h: 3 })) {
      let u = a + rnd() * 0.8;
      while (b - u > 1.2) {
        let name = bag[fi++ % bag.length], F = FEATURES[name];
        if (F.w > b - u) { name = 'shackles'; F = FEATURES.shackles; if (F.w > b - u) break; }
        const c = u + F.w / 2, p = w.pt(c, F.d / 2 + 0.02);
        const clearTop = Math.min(wallTop(R, w, c - F.w / 2), wallTop(R, w, c + F.w / 2));
        if (clearTop > 2.75 && (F.d <= 0.2 || R.fits(p[0], p[1], F.w, F.d, w.yaw, { wall: true, clear: 0.6 }))) { const fr = R.sub('f' + fi); w.at(c, () => F.f(R, fr, o, ctx)); w.used.push([c - F.w / 2, c + F.w / 2]); u += F.w + (o.gap || 1.5) + rnd() * 2.5; }
        else u += 1.0;
      }
    }
    w.at(0, () => R.geo((g, r) => { for (const [a, b] of cut([[-w.len / 2, w.len / 2]], w.doors.map((d) => [d.u0 - 0.8, d.u1 + 0.8]))) if (b - a > 1) damp(R, a + 0.5, b - 0.5, 3.2, Math.ceil((b - a) / 3), r); }));
  }

  // floor: gutter, grates, puddles
  R.geo((g, r) => {
    g.m('dungeons_slate').c(0.6);
    for (const s of [-1, 1]) { const p = A(0.6, s * 1.55 - 0.09), q = A(L - 0.6, s * 1.55 + 0.09); g.hrect(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), 0.004); }
    g.c(1);
    for (let t = 5 + r() * 4; t < L - 3; t += 11 + r() * 6) { const p = A(t, 0); floorGrate(g, p[0], p[1], 0.6, 0.6); R.fx.stain(p[0], 0, p[1], 1.3, 0.5); }
    for (let i = 0; i < L / 3; i++) { const p = A(r() * L, (r() - 0.5) * 4); R.fx.stain(p[0], 0, p[1], 0.5 + r() * 1.2, 0.3 + r() * 0.3); }
    for (let t = 6; t < L; t += 12) { const p = A(t); R.fx.mist(p[0], 0.25, p[1], alongX ? 14 : 5, alongX ? 5 : 14, [0.3, 0.4, 0.45], o.mist ?? 0.12); }
  });
  for (let i = 0; i < Math.round(L / (o.puddleEvery || 6)); i++) {
    const t = ((i + rnd()) / Math.round(L / (o.puddleEvery || 6))) * (L - 4) + 2, c = (rnd() - 0.5) * 2.4, p = A(t, c), r = 0.35 + rnd() * 0.5;
    puddle(R, p[0], p[1], r, 1.8, 0.9, alongX ? (rnd() - 0.5) * 0.5 : PI / 2 + (rnd() - 0.5) * 0.5);
    if (i % 3 === 0) R.emit(p[0], R.ceilAt(p[0], p[1]) - 0.3, p[1], { rate: 0.8, velocity: [0, -1, 0], speed: 0, life: 0.85, lifeJitter: 0, size: 0.015, color: [0.6, 0.7, 0.8], intensity: 0.4, gravity: 9.8, drag: 0, shape: 'streak', stretch: 0.04, maxDistance: 20 });
  }

  // overhead chains and cages, kept to the sides or above head height
  const nb = alongX ? C.nx : C.nz, bl = alongX ? C.bx : C.bz;
  for (let i = 0; i < nb; i++) {
    const t = (i + 0.5) * bl;
    if (o.gibbets?.includes(i)) { const p = A(t, i % 2 ? 1.3 : -1.3); gibbet(R, p[0], p[1], Math.min(2.25, R.ceilAt(p[0], p[1]) - 1.9), { use: true }); }
    else if (o.lanterns?.includes(i)) { const p = A(t, 0); hangLantern(R, p[0], 2.9, p[1], { light: 7, r: 10, s: 1.1 }); }
    else if (rnd() < (o.chains ?? 0.5)) { const p = A(t + (rnd() - 0.5) * 1.5, (rnd() < 0.5 ? -1 : 1) * (1.5 + rnd() * 0.4)), top = R.ceilAt(p[0], p[1]), len = Math.min(top - 2.3, 0.6 + rnd() * 0.9); if (len > 0.4) R.geo((g) => hangChain(g, p[0], p[1], top, len)); }
    if (i > 0 && rnd() < 0.35) { const a = A(i * bl, -2.2), b = A(i * bl, 2.2); R.geo((g) => { g.m('dungeons_rust'); chain(g, [a[0], C.ys + 0.75, a[1]], [b[0], C.ys + 0.75, b[1]], 0.13, 0.55); }); }
  }
  cobwebs(R, 4, 1.0);
  o.extra?.(R, rnd, A);
  const v0 = A(o.viewFrom ?? 2.5, 0.7), v1 = A(L, -0.3), v2 = A(L - 2.5, -0.8), v3_ = A(0, 0.4);
  R.view([v0[0], 1.7, v0[1]], [v1[0], 1.9, v1[1]], 70);
  R.view([v2[0], 1.7, v2[1]], [v3_[0], 1.8, v3_[1]], 70);
}

const base = { wall: 'dungeons_rubble', trim: 'dungeons_trim', floor: 'dungeons_wetfloor', ceil: 'dungeons_vault', ceilTint: [0.8, 0.82, 0.85], ceiling: 'groin', rise: 1.7, pointed: 0.25, shafts: false, plinth: true, arch: 'round', doorArch: 'round' };
const look = { min: 0.6, bounce: [0.006, 0.007, 0.008], base: [0.003, 0.0055, 0.008], fill: [0.002, 0.005, 0.007], damp: 0.9, grime: 1, haze: 0.02, topFall: 0.4 };

export const corridorDefs = {
  dungeon_corridor: {
    style: { ...base, nx: 13, nz: 1 }, look, reroute: false, fixtures: false,
    build: (R) => corridor(R, { features: ['shackles', 'grate', 'bench', 'swag', 'niche', 'bricked', 'stores', 'spout', 'rack', 'grate', 'swag', 'niche'], portcullis: true, gateGlow: [null, [0.03, 0.06, 0.12]], gibbets: [11], lanterns: [4], glowGrate: true, viewFrom: 15.5, step: 10.5, nicheLights: 3 }),
  },
  dungeon_corridor_s: {
    style: { ...base, nx: 1, nz: 7, wall: 'dungeons_stone', pointed: 0.5, ceilTint: [0.85, 0.9, 0.95] }, look: { ...look, damp: 1, fill: [0.002, 0.007, 0.007], haze: 0.025 }, reroute: false, fixtures: false,
    build: (R) => corridor(R, { features: ['grate', 'shackles', 'spout', 'swag', 'niche', 'grate', 'bricked'], gibbets: [1, 5], glowGrate: true, chains: 0.8, puddleEvery: 5, mist: 0.16, step: 9, torch: 10, viewFrom: 9.5,
      extra: (R) => { const d = R.doors.find((q) => !q.secret && q.kind === 'arch' && q.w < 3); if (d) { R.light(d.x + d.nx, 2.2, d.z + d.nz, { i: 4, r: 7, color: [0.3, 0.7, 0.55], mode: 'always', flicker: 0.1, vol: 0.5 }); R.sprite('wisp', d.x + d.nx * 0.4, 0, d.z + d.nz * 0.4, 1.0, 2.2, { color: [0.3, 0.7, 0.55], i: 0.2, always: true }); } } }),
  },
  dungeon_stair_foot: {
    style: { ...base, nx: 1, nz: 5, wall: 'dungeons_rubble_warm', ceil: 'dungeons_vault' }, look: { ...look, damp: 0.6, bounce: [0.012, 0.009, 0.007] }, reroute: false, fixtures: false,
    build: (R) => corridor(R, { features: ['notices', 'bench', 'rack', 'niche', 'stores', 'swag', 'bench', 'shackles'], lanterns: [2], step: 8, gap: 1.0, chains: 0.3, viewFrom: 1.8,
      extra: (R) => { R.movable('stool', -1.9, 0, -10.8, 0.3); } }),
  },
};
void archPts; void COLD; void TORCH; void ell; void limb; void circ; void follow; void blobPoly; void lanternGeo;
