// The prefects' bathroom: a raised marble bath ringed with jewelled golden taps.
import { candle, candles } from '../../lib.js';
import { POOL } from './mats.js';
import { mermaidArch } from './art.js';
import { M, mat, PI, HP, TAU, lerp, clamp, smoothstep, v3, curve, bez, qbez, smooth, memo, put, latheZ, latheX, ringZ, ringX, discZ, gem, blob, dome, pipe, turned, finial, pendant, knob, panel, field, frame, mouldBox, rosette, scroll, beamSweep, rrect, pathSampler, opening, shift, archPts, archFn, offset2, topAt, light, flameAt, taper, CANDLE, AMBER, MOON, rng, art, artFill, artDisc, framed, rug, curtain, swag, pillow, cover, folded, roll, hung, cue, follow, sides, glaze, winLight, sealWindows, moveNodes, candleGroup, setSprite, bubble, jet, fxCard, spill, gobo, LIVE, setU, mulc, mixc } from './common.js';
import { flowers, sideTable, goblet, tray, hangingRobe, bottle, ewer, bowl, plate } from './props.js';
import { wallSconce, chainV, brassChandelier } from './fittings.js';
import { JEWELS, SUDS, SPOUT, GEMAT, tapGeo, tapGem, foamGeo, marbleColumn, scallop, urn, chaise, marbleBench, towelStack, towelRolls, etagere, bathOils, soaps, vanity, torchere, TORCH_FLAMES, palm } from './bathkit.js';

const ID = 'prefects_bathroom';
const CX = 0.2, PZ = 1.5;            // pool centre
const DECK = 0.48, WATER = 0.33, RIM = 1.05, TREAD = 0.34, NSTEP = 2;
const OUT = RIM + TREAD * NSTEP;     // outer edge of the lowest step from the waterline
const COLX = 6.75, SPRING = 4.05, CROWN = 5.36;
const COLZ = Array.from({ length: 8 }, (_, i) => -13.75 + i * 4.5);
const NAVE = COLX - 0.3;
const vaultY = (x) => { const t = clamp(Math.abs(x - CX) / NAVE, 0, 1); return SPRING + 0.35 + (CROWN - SPRING - 0.35) * Math.sqrt(1 - t * t) ; };
const AISLE_Y = 4.75;
const CH_Y = 3.3, CHZ = 0.5;
const MER = { w: 4.4, h: 3.3, y: 1.15, z: 19.78 - 0.12 };

export function preBath(W) { sealWindows(W, ID, (w) => { w.width = 2.2; w.height = 3.1; w.sill = 1.0; w.shape = 'round'; }); }

const outline = (o, n = 8) => rrect(POOL.hw + o, POOL.hl + o, POOL.r + o, n);
const loop = (P) => [...P, P[0]];
const sdPool = (x, z) => { const qx = Math.abs(x) - POOL.hw + POOL.r, qz = Math.abs(z) - POOL.hl + POOL.r; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - POOL.r; };

/** Horizontal ring between two offsets of the pool outline. */
function annulus(g, o0, o1, y, uvf) {
  const A = loop(outline(o0)), B = loop(outline(o1)); let acc = 0;
  for (let i = 0; i < A.length - 1; i++) {
    const l = Math.hypot(A[i + 1][0] - A[i][0], A[i + 1][1] - A[i][1]);
    const P = [[A[i][0], y, A[i][1]], [A[i + 1][0], y, A[i + 1][1]], [B[i + 1][0], y, B[i + 1][1]], [B[i][0], y, B[i][1]]];
    g.face(P[0], P[1], P[2], P[3], [0, 1, 0], uvf ? [uvf(acc, 0, P[0]), uvf(acc + l, 0, P[1]), uvf(acc + l, 1, P[2]), uvf(acc, 1, P[3])] : P.map((p) => [p[0], p[2]]));
    acc += l;
  }
}
/** Vertical band around the outline. */
function skirt(g, o, y0, y1, inward = false, v0 = 0, v1) {
  const A = loop(outline(o)); let acc = 0;
  for (let i = 0; i < A.length - 1; i++) {
    const a = A[i], b = A[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-5) continue;
    let n = [-(b[1] - a[1]) / l, 0, (b[0] - a[0]) / l]; if (inward) n = [-n[0], 0, -n[2]];
    const t = v1 ?? v0 + (y1 - y0);
    g.face([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, [[acc, v0], [acc + l, v0], [acc + l, t], [acc, t]]);
    acc += l;
  }
}
const ringMould = (g, o, y, prof, d = 0.05, h = 0.1) => g.mouldPath(loop(outline(o)), y, prof, d, h, { loop: true });

// access gaps in the ring of taps (pool-local)
const GAPS = [[-POOL.hw, -3.2], [POOL.hw, 3.2], [-POOL.hw, 4.6], [POOL.hw, -4.6]];
const DIVE_X = 0.9;
const inGap = (x, z, m = 0.7) => GAPS.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < m) || (Math.abs(x - DIVE_X) < 0.6 && z < -POOL.hl + 0.5) || (Math.abs(x) < 1.1 && z > POOL.hl - 0.5);

// ------------------------------------------------------------------ the bath
function basin(R) {
  const r = R.sub('taps');
  const S = pathSampler(outline(0.17, 12));
  const taps = [], N = 112;
  for (let i = 0; i < N; i++) {
    const p = S.at(((i + 0.5) / N) * S.L), k = (i * 7 + (i >> 2)) % 6, j = JEWELS[(i * 3) % JEWELS.length], on = r() < 0.3, s = (k === 1 || k === 4 ? 0.85 : 0.95) + r() * 0.25, sud = SUDS[(i >> 1) % SUDS.length];
    if (inGap(p.x - p.nx * 0.17, p.z - p.nz * 0.17)) continue;
    const yaw = Math.atan2(-p.nx, -p.nz), sp = SPOUT[k];
    const ox = p.x - p.nx * sp[2] * s, oz = p.z - p.nz * sp[2] * s;
    taps.push({ x: p.x, z: p.z, yaw, k, j, on, s, sud, ox, oz, oy: DECK + sp[1] * s, lx: ox - p.nx * 0.12, lz: oz - p.nz * 0.12, nx: p.nx, nz: p.nz });
  }
  const live = taps.filter((t) => t.on);
  // foam banks drifting against the walls
  const banks = [];
  const fr = R.sub('foam');
  for (let i = 0; i < 30; i++) {
    const p = S.at(((i + fr() * 0.8) / 30) * S.L), k = fr.int(0, 2), s = 0.95 + fr() * 0.45, c = fr() < 0.45 ? SUDS[0] : fr.pick(SUDS), d = 0.5 + k * 0.17 + fr() * 0.2;
    if (inGap(p.x, p.z, 1.4)) continue;
    banks.push({ x: p.x - p.nx * d, z: p.z - p.nz * d, k, s, yaw: Math.atan2(p.nx, p.nz) + (fr() - 0.5) * 0.5, c });
  }
  for (const [x, z, s, k] of [[-1.6, 6.4, 1.2, 2], [1.7, 6.3, 1.1, 2], [-1.7, -6.3, 1.2, 2], [2.0, -6.4, 1.0, 1], [1.5, 0.4, 0.9, 1], [-1.6, -0.6, 1.0, 1], [-0.6, 5.2, 0.9, 1]]) banks.push({ x, z, k, s, yaw: fr() * 6, c: fr.pick(SUDS) });

  R.at(CX, 0, PZ, 0, () => {
    // collision: walkable rim and steps, blocked water
    const hw = POOL.hw, hl = POOL.hl;
    R.solid(0, 0, hw * 2, hl * 2 - 1.6, 1.4, 0, { walk: false, shadow: false });
    R.solid(0, 0, hw * 2 - 1.6, hl * 2, 1.4, 0, { walk: false, shadow: false });
    for (const sx of [-1, 1]) R.floor(sx * hw, -hl + 0.8, sx * (hw + RIM), hl - 0.8, DECK, { th: DECK });
    for (const sz of [-1, 1]) R.floor(-hw + 0.8, sz * hl, hw - 0.8, sz * (hl + RIM), DECK, { th: DECK });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { R.floor(sx * (hw - 0.8), sz * (hl - 0.8), sx * (hw + RIM * 0.55), sz * (hl + RIM * 0.55), DECK, { th: DECK }); }
    const run = TREAD * (NSTEP + 0.5);
    for (const sx of [-1, 1]) R.ramp([sx * (hw + RIM + run), 0, 0], [sx * (hw + RIM), DECK, 0], hl * 2 - 1.6);
    for (const sz of [-1, 1]) R.ramp([0, 0, sz * (hl + RIM + run)], [0, DECK, sz * (hl + RIM)], hw * 2 - 1.6);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const cx = sx * (hw - POOL.r), cz = sz * (hl - POOL.r), a = POOL.r + RIM * 0.55, b = POOL.r + RIM + run; R.ramp([cx + sx * b * 0.707, 0, cz + sz * b * 0.707], [cx + sx * a * 0.707, DECK, cz + sz * a * 0.707], 2.2); }

    R.geo((g, q) => {
      // steps
      const rise = DECK / (NSTEP + 1);
      for (let i = 0; i < NSTEP; i++) {
        const o = RIM + TREAD * (NSTEP - i), y0 = i * rise, y1 = y0 + rise;
        M(g, 'marble2'); skirt(g, o, y0, y1 - 0.03);
        M(g, 'marble'); ringMould(g, o, y1 - 0.05, [[-0.01, 0], [0.02, 0.01], [0.03, 0.025], [0.02, 0.04], [0, 0.05]], 0.03, 0.05);
        annulus(g, o - TREAD, o, y1);
        M(g, 'bgilt', 0.8); annulus(g, o - 0.08, o - 0.068, y1 + 0.003);
      }
      M(g, 'mosaic'); skirt(g, RIM, NSTEP * rise, DECK - 0.06, false, 0.12, 0.28);
      M(g, 'marble'); ringMould(g, RIM, DECK - 0.07, [[-0.01, 0], [0.03, 0.015], [0.045, 0.035], [0.03, 0.06], [0, 0.07]], 0.045, 0.07);
      // deck
      M(g, 'marble'); annulus(g, 0.04, 0.5, DECK); annulus(g, 0.8, RIM, DECK);
      M(g, 'mosaic'); annulus(g, 0.5, 0.8, DECK, (a, v) => [a * 1.333, v * 0.4]);
      M(g, 'bgilt'); annulus(g, 0.488, 0.503, DECK + 0.003); annulus(g, 0.797, 0.812, DECK + 0.003);
      // bullnose into the water
      const inner = loop(outline(0.04)).reverse();
      M(g, 'marble'); g.mouldPath(inner, DECK - 0.08, [[0, 0], [0.03, 0.01], [0.05, 0.04], [0.03, 0.07], [0, 0.08]], 0.05, 0.08, { loop: true });
      M(g, 'mosaic'); skirt(g, 0.04, WATER - 0.05, DECK - 0.08, true, 0.1, 0.3);

      // water
      M(g, 'water');
      const nx = 30, nz = 80;
      g.surf(nx, nz, (u, v) => {
        let x = (u * 2 - 1) * (hw + 0.05), z = (v * 2 - 1) * (hl + 0.05);
        const cx = clamp(x, -hw + POOL.r, hw - POOL.r), cz = clamp(z, -hl + POOL.r, hl - POOL.r), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz), lim = POOL.r + 0.06;
        if (d > lim) { x = cx + (dx / d) * lim; z = cz + (dz / d) * lim; }
        return [x, WATER, z];
      }, { facing: [0, 1, 0], uv: (u, v, p) => [p[0], p[2]], onVertex: (g, u, v, p) => {
        let ag = 0, fo = 0.05, col = [0.85, 1, 1];
        for (const t of live) { const d = Math.hypot(p[0] - t.lx, p[2] - t.lz); if (d < 1.0) { ag = Math.max(ag, 1 - d); } }
        for (const b of banks) { const d = Math.hypot(p[0] - b.x, p[2] - b.z) / (b.s * (0.9 + b.k * 0.4)); if (d < 1.4) { const f = clamp(1.3 - d, 0, 1); if (f > fo) { fo = f; col = mixc([0.85, 1, 1], b.c, f); } } }
        g.extra(1, 0, ag, fo); g.c(col);
      } });
      g.reset();

      // taps and their streams
      for (const t of taps) {
        put(g, tapGeo(t.k), t.x, DECK, t.z, t.yaw, t.s);
        g.in(t.x, DECK, t.z, t.yaw, () => tapGem(g, t.k, t.j), t.s);
        if (t.on) {
          const c = mixc([0.85, 0.95, 1], t.k % 2 ? t.j : t.sud, t.k % 2 ? 0.4 : 0.8);
          jet(g, curve(7, (s) => [lerp(t.ox, t.lx, Math.sqrt(s)), lerp(t.oy, WATER - 0.02, s * s * 0.7 + s * 0.3), lerp(t.oz, t.lz, Math.sqrt(s))]), 0.014 * t.s, 0.02 * t.s, c, 0.8, 6);
          if (t.k % 2 === 0 || t.k === 3) put(g, foamGeo(0), t.lx, WATER, t.lz, t.yaw, [0.55, 0.7, 0.55], t.sud);
        }
      }
      for (const b of banks) put(g, foamGeo(b.k), b.x, WATER, b.z, b.yaw, b.s, b.c);

      // entry points: a pair of low gilded newels
      for (const [gx, gz] of GAPS) {
        const sx = Math.sign(gx);
        g.in(gx, 0, gz, -sx * HP, () => { // +z into the pool
          for (const s of [-1, 1]) {
            M(g, 'bgold'); g.lathe([[0.08, 0], [0.08, 0.02], [0.04, 0.06], [0.025, 0.12], [0.022, 0.3], [0.035, 0.33], [0.02, 0.36], [0.045, 0.41], [0.03, 0.45], [0, 0.46]], { x: s * 0.55, y: DECK, z: -0.2, seg: 10, crease: 60 });
            pipe(g, [[s * 0.55, DECK + 0.33, -0.2], [s * 0.55, DECK + 0.3, 0.1], [s * 0.55, DECK + 0.12, 0.3], [s * 0.55, WATER - 0.05, 0.36]], 0.018, 8, 4);
          }
        });
      }

      // things left on the rim
      const rimAt = (x, z, yaw, fn) => g.in(x, DECK, z, yaw, fn);
      rimAt(-hw - 0.85, -1.6, HP + 0.2, () => towelStack(g, 0, 0, 0, q, 3));
      rimAt(hw + 0.85, 1.6, 1, () => towelStack(g, 0, 0, 0, q, 2));
      rimAt(hw + 0.65, -1.2, -HP, () => { tray(g, 0, 0, 0, 0.5, 0.3, 0, 'bgold'); bathOils(g, -0.05, 0.01, 0, q, 4); });
      rimAt(-hw - 0.65, 1.4, HP, () => { soaps(g, 0, 0, 0, q); M(g, 'sponge'); blob(g, 0.3, 0.06, 0, 0.1, 0.7, 1.2, 1, 8); });
      rimAt(-hw - 0.8, 6.0, 0.3, () => { tray(g, 0, 0, 0, 0.36, 0.36, 0, 'silver'); goblet(g, -0.07, 0.01, 0, 'bgold'); goblet(g, 0.08, 0.01, 0.05, 'bgold'); });
      rimAt(-1.1, -hl - 0.68, 0.2, () => towelStack(g, 0, 0, 0, q, 3));
      rimAt(-0.1, -hl - 0.66, -0.3, () => { tray(g, 0, 0, 0, 0.45, 0.28, 0, 'bgold'); bathOils(g, 0, 0.01, 0, q, 4); });
      // a floating bath tray
      g.in(-0.8, WATER, 2.6, 0.5, () => { M(g, 'teak'); g.bb(0, 0.02, 0, 0.7, 0.05, 0.4, 0.02); soaps(g, -0.15, 0.045, 0, q); goblet(g, 0.18, 0.045, 0.02, 'bgold'); });

      // bubbles
      for (let i = 0; i < 170; i++) {
        const t = live[i % live.length], near = i < 120;
        const x = near ? t.lx + (q() - 0.5) * 0.8 : (q() - 0.5) * 5, z = near ? t.lz + (q() - 0.5) * 0.8 : (q() - 0.5) * 14;
        const big = q() < 0.08, rad = big ? 0.1 + q() * 0.06 : 0.025 + q() * q() * 0.08;
        bubble(g, x, WATER + 0.05, z, rad, 1.2 + q() * 2.6, q(), { sp: q(), c: mixc([1, 1, 1], q.pick(SUDS), 0.8), dx: (q() - 0.5) * 1.6, dz: (q() - 0.5) * 1.6 });
      }
      // steam curling off the water
      for (let i = 0; i < 10; i++) {
        const x = (i % 2 ? 1 : -1) * (0.6 + q() * 1.6), z = -6.5 + (i / 9) * 12 + (q() - 0.5), a = q() * PI, w = 1.2 + q() * 0.8, h = 0.8 + q() * 0.5;
        fxCard(g, 'steam', [x, WATER + h * 0.75, z], [Math.cos(a) * w, 0, Math.sin(a) * w], [0, h, 0], [1, 0.97, 0.94], 0.3);
      }
      for (let i = 0; i < 4; i++) fxCard(g, 'steam', [(q() - 0.5) * 2, WATER + 0.3 + (i % 2) * 0.15, -5.5 + i * 3.6], [2.4, 0, 0], [0, 0, 2.2], [1, 1, 1], 0.2);
    });
    for (let i = 0; i < 8; i++) { const t = live[(i * 7) % live.length]; R.sprite('steam', t.lx * 0.85, WATER, t.lz, 0.7 + (i % 3) * 0.2, 1.8 + (i % 4) * 0.3, { i: 0.14, a: 0.3, color: [1, 0.96, 0.92], always: true }); }
    for (let i = 0; i < 6; i++) R.sprite('sparkle', (i % 2 ? 1 : -1) * 2.6, 1.0, -6 + i * 2.4, 0.8, 0.6, { i: 0.25, color: [1, 0.9, 0.7], always: true });
    // candles on the rim corners
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) candleGroup(R, sx * (hw + 0.25), DECK, sz * (hl + 0.25), 5, { tray: 'bgold', h: 0.26, spread: 0.13, light: sz < 0 && sx < 0 ? 4 : 0, r: 5 });
  });
  return { taps, live };
}

// ------------------------------------------------------------------ diving board
function divingBoard(R) {
  const x0 = CX + DIVE_X, z0 = PZ - POOL.hl - 0.6, lift = 0.42, y = DECK + lift;
  R.solid(x0, z0 - 0.1, 0.6, 0.7, 1.0, 0, { walk: false, shadow: false });
  R.geo((g) => g.in(x0, DECK, z0, 0, () => {
    // carved marble pedestal
    M(g, 'marble'); g.blk(0, 0, -0.12, 0.62, 0.08, 0.62, 0.02, { skip: 'y' });
    g.in(0, 0.08, -0.12, 0, () => g.lathe([[0.24, 0], [0.2, 0.05], [0.15, 0.14], [0.17, 0.22], [0.25, 0.27], [0.25, 0.3], [0, 0.3]], { seg: 16, crease: 60 }), [1, 1, 1.1]);
    M(g, 'bgold'); g.in(0, 0, -0.12, 0, () => g.torus(0, 0.22, 0, 0.155, 0.015, 16, 4), [1, 1, 1.1]);
    // scrolled fulcrum brackets
    for (const s of [-1, 1]) {
      g.tube(smooth([[s * 0.17, 0.02, 0.5], [s * 0.17, 0.2, 0.5], [s * 0.17, lift - 0.06, 0.42], [s * 0.17, lift - 0.05, 0.1]], 4), 0.025, { seg: 8 });
      g.in(s * 0.17, 0.16, 0.36, -HP, () => scroll(g, 0, 0, 0, 0.12, 0.016, 1, 0, 1.3));
      g.lathe([[0.06, 0], [0.05, 0.02], [0.025, 0.05]], { x: s * 0.17, z: 0.5, seg: 10 });
      // handhold
      g.tube(smooth([[s * 0.32, 0.0, -0.25], [s * 0.32, 0.55, -0.27], [s * 0.32, 0.9, -0.12], [s * 0.32, 0.93, 0.25], [s * 0.32, 0.82, 0.45]], 5), 0.02, { seg: 8 });
      blob(g, s * 0.32, 0.81, 0.46, 0.035, 1, 1, 1, 8); g.lathe([[0.05, 0], [0.04, 0.02], [0.02, 0.05]], { x: s * 0.32, z: -0.25, seg: 10 });
    }
    latheX(g, -0.22, lift - 0.07, 0.42, [[0, 0], [0.04, 0], [0.04, 0.44], [0, 0.44]], { seg: 10 });
  }));
  const c = cue(R, x0, WATER, z0 + 3.2), c2 = cue(R, x0, y, z0);
  R.mover(x0, y, z0, 0, (g) => {
    M(g, 'teak');
    g.sweep(curve(8, (t) => [0, t * t * 0.06, lerp(-0.4, 2.6, t)]), [[-0.25, -0.02], [0.25, -0.02], [0.26, 0], [0.25, 0.025], [-0.25, 0.025], [-0.26, 0]], { closed: true, up: [0, 1, 0], caps: true, crease: 30 });
    M(g, 'wool', [0.5, 0.47, 0.4]);
    g.surf(1, 8, (u, v) => { const t = lerp(0.2, 0.98, v); return [(u - 0.5) * 0.4, t * t * 0.06 + 0.03, lerp(-0.4, 2.6, t)]; }, { facing: [0, 1, 0] }); g.c(1);
    M(g, 'bgold'); for (const z of [-0.25, 0.05]) g.bx(-0.265, -0.025, z, 0.265, 0.032, z + 0.04);
    g.bb(0, 0.065, 2.6, 0.52, 0.05, 0.04, 0.01);
  }, (t, dt, m) => { const s = m.state; s.k = Math.max(0, (s.k || 0) - dt * 0.45); return { rx: Math.sin(t * 16) * 0.035 * s.k * s.k }; },
  { id: 'dive', useY: 0.3, r: 0.9, pad: 3, prompt: '试试跳板 Bounce on the diving board', use: (m) => { m.state.k = 1.4; c2.sound('creak', 0.5); c.sound('splash', 0.8); c.burst('splash', [0.8, 0.95, 1], 2); c.burst('splash', [1, 0.85, 0.95], 1.4); c.toast('噗通！泡泡溅得到处都是', 'Splash! Suds everywhere'); } });
}

// ------------------------------------------------------------------ master tap
function masterTap(R, live) {
  // a grand dolphin fountain at the head of the bath
  const z = PZ + POOL.hl + 0.6, st = R.state('taps', { on: 0, k: 0 }), K = 2.1, PH = 0.4;
  R.post(CX, z, 0.4, 1.6, { y: 0, shadow: false });
  R.geo((g) => g.in(CX, DECK, z, PI, () => {
    M(g, 'marble'); g.lathe([[0.42, 0], [0.42, 0.08], [0.34, 0.13], [0.27, 0.18], [0.25, 0.26], [0.32, 0.32], [0.36, 0.35], [0.36, PH], [0, PH]], { seg: 20, crease: 50 });
    M(g, 'bgilt'); g.torus(0, PH - 0.025, 0, 0.365, 0.018, 20, 4);
    put(g, tapGeo(4), 0, PH, -0.1, 0, K);
    M(g, 'jewel', JEWELS[1]); g.lathe([[0, -0.04], [0.07, 0.015], [0.042, 0.06], [0, 0.065]], { y: PH + GEMAT[4][1] * K, z: -0.1 + GEMAT[4][2] * K, seg: 8, flat: true });
    for (const s of [-1, 1]) { put(g, tapGeo(1), s * 0.75, 0, 0.35, -s * 0.25, 1.4); g.in(s * 0.75, 0, 0.35, -s * 0.25, () => tapGem(g, 1, JEWELS[s > 0 ? 0 : 2]), 1.4); }
  }));
  const sy = DECK + PH + 0.36 * K, sz = z - (-0.1 + 0.36 * K);
  R.geo((g) => jet(g, curve(10, (s) => [CX, lerp(sy, WATER, s * s), sz - s * 0.7]), 0.03, 0.05, [0.8, 0.92, 1], 0.7, 8));
  R.geo((g) => put(g, foamGeo(2), CX, WATER, sz - 0.9, 0, 1.0, SUDS[2]));
  // extra fountains that wake when the master tap is turned
  const extra = live.filter((_, i) => i % 2 === 0);
  R.mover(CX, 0, PZ, 0, (g) => {
    for (const t of extra) { const c = mixc([1, 1, 1], t.j, 0.5); jet(g, curve(10, (s) => [t.ox - t.nx * s * 1.6, t.oy + Math.sin(s * PI) * 0.9 - s * s * (t.oy - WATER), t.oz - t.nz * s * 1.6]), 0.02, 0.035, c, 0.8, 5); }
    if (!LIVE.fx) { M(g, 'bgold'); g.bx(0, -0.5, 0, 0.01, -0.49, 0.01); }
  }, (t, dt, m) => { const k = follow(m, st.on, dt, 1.2); const on = k > 0.02; if (m.setVisible && m.vis !== on) { m.vis = on; m.setVisible(on); } return { y: (k - 1) * 1.2 }; }, { pad: 2 });
  const c = cue(R, CX, 1.5, z - 1);
  const sp = [0, 1, 2, 3].map((i) => { const s = R.sprite('sparkle', CX + (i % 2 ? 1.5 : -1.5), 1.6, PZ - 4 + i * 2.7, 2, 1.4, { i: 0.5, color: [1, 0.85, 0.95], always: true }); s.on = st.on; return s; });
  R.use(CX + 0.0, 1.1, z + 0.45, '拧开主水龙头 Turn the master tap', (cx, s, W) => {
    st.on = st.on ? 0 : 1; for (const q of sp) setSprite(W, q, st.on);
    c.sound(st.on ? 'splash' : 'clink', 0.7); c.sound('bubbles', 0.7);
    if (st.on) { c.burst('splash', [1, 0.8, 0.9], 1.5); c.toast('上百个水龙头一齐喷涌，五彩泡沫翻腾起来', 'A hundred taps gush at once and rainbow foam billows up'); }
  }, { id: 'mastertap', r: 0.9 });
  // a second, handier control by the near steps
  const [gx, gz] = GAPS[0], c3 = cue(R, CX + gx, 0.8, PZ + gz);
  R.geo((g) => g.in(CX + gx - 0.2, DECK, PZ + gz + 0.8, HP, () => { put(g, tapGeo(3), 0, 0, 0, 0, 1.5); g.in(0, 0, 0, 0, () => tapGem(g, 3, JEWELS[4]), 1.5); }));
  R.use(CX + gx - 0.2, DECK + 0.6, PZ + gz + 0.8, '放泡泡浴 Run a bubble bath', (cx, s, W) => { st.on = st.on ? 0 : 1; for (const q of sp) setSprite(W, q, st.on); c3.sound('bubbles', 0.8); c3.burst('splash', [0.9, 0.8, 1], 1.2); if (st.on) c3.toast('镶紫水晶的龙头喷出一大团粉蓝色的泡泡', 'The amethyst tap pours out a torrent of pink and blue bubbles'); }, { id: 'bubbletap', r: 0.6 });
  R.update((dt) => { st.k += clamp(st.on - st.k, -dt, dt); setU(6, Math.round(st.k * 50) / 50); setU(3, 0.5 + Math.round(st.k * 20) / 40); });
}

// ------------------------------------------------------------------ chandelier
function greatChandelier(R) {
  const tiers = [{ r: 1.5, y: 0, n: 16 }, { r: 0.95, y: 0.5, n: 10 }, { r: 0.5, y: 0.92, n: 6 }];
  R.geo((g) => g.in(CX, CH_Y, PZ + CHZ, 0, () => {
    M(g, 'bgold');
    g.lathe([[0, -0.75], [0.05, -0.68], [0.04, -0.6], [0.16, -0.48], [0.2, -0.36], [0.14, -0.22], [0.06, -0.12], [0.12, -0.02], [0.13, 0.06], [0.06, 0.14], [0.05, 0.3], [0.1, 0.4], [0.11, 0.54], [0.05, 0.62], [0.04, 0.8], [0.08, 0.9], [0.08, 0.98], [0.03, 1.06], [0.05, 1.2], [0.02, 1.35]], { seg: 16, crease: 60 });
    tiers.forEach((T, ti) => {
      M(g, 'bgold'); g.torus(0, T.y - 0.02, 0, T.r, 0.025, 48, 6); g.torus(0, T.y - 0.1, 0, T.r * 0.97, 0.012, 48, 4);
      for (let i = 0; i < T.n; i++) {
        const a = (i / T.n) * TAU;
        g.in(0, T.y, 0, a, () => {
          M(g, 'bgold');
          if (i % 2 === 0) pipe(g, [[0, 0.02, 0.1], [0, -0.22, T.r * 0.4], [0, -0.16, T.r * 0.8], [0, 0, T.r]], 0.018, 5, 4);
          g.lathe([[0.012, -0.02], [0.02, 0.04], [0.075, 0.08], [0.072, 0.09], [0.03, 0.085], [0.03, 0.13]], { z: T.r, seg: 8 });
          taper(g, 0, 0.13, T.r, 0.22, 0.022);
          M(g, 'drop', [1, 0.95, 0.85]); gem(g, 0, -0.24, T.r, 0.03, 2.2); gem(g, 0, -0.14, T.r, 0.018);
        });
        // swags of crystal beads
        const b = ((i + 1) / T.n) * TAU; M(g, 'drop', [1, 0.95, 0.85]);
        for (let k = 1; k < 6; k++) { const s = k / 6, an = lerp(a, b, s); gem(g, Math.sin(an) * T.r, T.y - 0.1 - Math.sin(s * PI) * 0.16, Math.cos(an) * T.r, 0.016); }
        if (ti < 2 && i % 2 === 0) { const U = tiers[ti + 1]; for (let k = 1; k < 9; k++) { const s = k / 9, rr = lerp(T.r, U.r, s); gem(g, Math.sin(a) * rr, lerp(T.y, U.y, s) - Math.sin(s * PI) * 0.15 + 0.02, Math.cos(a) * rr, 0.014); } }
      }
    });
    M(g, 'drop', [1, 0.95, 0.85]); gem(g, 0, -0.88, 0, 0.07, 1.8);
    for (let i = 0; i < 8; i++) for (let k = 1; k < 8; k++) { const s = k / 8, a = (i / 8) * TAU, rr = lerp(1.45, 0.15, s); gem(g, Math.sin(a) * rr, lerp(-0.1, -0.45, s) - Math.sin(s * PI) * 0.2, Math.cos(a) * rr, 0.018); }
    g.c(1); M(g, 'bgold'); chainV(g, 0, 1.35, CROWN - CH_Y, 0, 0.025);
  }));
  for (const T of tiers) for (let i = 0; i < T.n; i++) { const a = (i / T.n) * TAU; flameAt(R, CX + Math.sin(a) * T.r, CH_Y + T.y + 0.35, PZ + CHZ + Math.cos(a) * T.r, { w: 0.035, h: 0.11 }); }
  R.sprite('halo', CX, CH_Y + 0.4, PZ + CHZ, 2.8, 1.6, { i: 0.14, color: CANDLE });
  light(R, CX, CH_Y - 0.4, PZ + CHZ, 55, 18, { size: 1.2, color: [1, 0.76, 0.54], vol: 0.1 });
}

// ------------------------------------------------------------------ architecture
function roundel(g, x, z, r) {
  M(g, 'roundel'); const from = g.vcount; g.disc(x, 0.006, z, r, 64);
  for (let i = from; i < g.vcount; i++) { g.f32[i * 16 + 8] /= r; g.f32[i * 16 + 9] /= r; }
}
function architecture(R, Sd) {
  R.geo((g, q) => {
    const x0 = R.x0, x1 = R.x1, z0 = R.z0, z1 = R.z1;
    // floor inlays
    M(g, 'marbles');
    const band = (a, b, c, d, w) => { g.hrect(a, b, c, b + w, 0.004); g.hrect(a, d - w, c, d, 0.004); g.hrect(a, b + w, a + w, d - w, 0.004); g.hrect(c - w, b + w, c, d - w, 0.004); };
    band(x0, z0, x1, z1, 0.3);
    for (const s of [-1, 1]) { M(g, 'marbles'); g.hrect(CX + s * COLX - 0.36, z0 + 0.3, CX + s * COLX + 0.36, z1 - 0.3, 0.004); M(g, 'marbleg'); g.hrect(CX + s * (COLX - 0.5) - 0.04, z0 + 0.3, CX + s * (COLX - 0.5) + 0.04, z1 - 0.3, 0.004); }
    g.in(CX, 0, PZ, 0, () => { M(g, 'marbles'); annulus(g, OUT + 0.2, OUT + 0.42, 0.005); M(g, 'marbleg'); annulus(g, OUT + 0.42, OUT + 0.48, 0.005); M(g, 'bgilt'); annulus(g, OUT + 0.52, OUT + 0.54, 0.005); });
    roundel(g, CX, -14.2, 2.3); roundel(g, CX, 15.2, 1.6);

    // colonnades and entablature
    const C = memo('mcol', (g) => marbleColumn(g, SPRING - 0.45));
    const EH = SPRING - 0.45;
    for (const s of [-1, 1]) {
      const x = CX + s * COLX;
      for (const z of COLZ) put(g, C, x, 0, z);
      // entablature beam
      M(g, 'marble'); g.bx(x - 0.36, EH, z0, x + 0.36, SPRING + 0.4, z1, 'YzZ');
      for (const f of [-1, 1]) g.in(x + f * 0.36, 0, 0, f * HP, () => {
        const a = f > 0 ? -z1 : z0, b = f > 0 ? -z0 : z1;
        M(g, 'marble'); g.mould(a, b, EH, [[0, 0], [0.02, 0], [0.02, 0.12], [0.04, 0.12], [0.04, 0.24], [0.07, 0.27], [0.07, 0.3], [0, 0.3]], 0.07, 0.3, 0, false);
        M(g, 'bcarve'); g.vrect(a, EH + 0.3, b, EH + 0.55, 0.01);
        M(g, 'marble'); g.mould(a, b, EH + 0.55, 'cornice', 0.22, 0.28, 0, false);
        M(g, 'bgilt'); g.bx(a, EH + 0.53, 0, b, EH + 0.555, 0.03, 'z');
        if (f === -s) for (let u = a + 0.75; u < b; u += 2.25) rosette(g, u, EH + 0.425, 0.01, 0.1, 6);
      });
      // respond pilasters at the end walls
      for (const [z, yaw] of [[z0, 0], [z1, PI]]) g.in(x, 0, z, yaw, () => { M(g, 'marble'); g.bmm(-0.35, 0, 0, 0.35, EH, 0.2, 0.02, { skip: 'y' }); g.bmm(-0.42, 0, 0, 0.42, 0.58, 0.27, 0.02, { skip: 'y' }); M(g, 'marble'); mouldBox(g, -0.35, 0, 0.35, 0.2, EH - 0.4, 'cavetto', 0.1, 0.4, false); g.bx(-0.35, EH - 0.4, 0, 0.35, EH, 0.2, 'zyY'); M(g, 'bgilt'); g.bx(-0.37, EH - 0.46, 0, 0.37, EH - 0.4, 0.22, 'z'); });
      // aisle ceiling with cross beams
      const xa = s < 0 ? x0 : x + 0.36, xb = s < 0 ? x - 0.36 : x1;
      M(g, 'bceil'); g.ao(0.9); g.hrect(xa, z0, xb, z1, AISLE_Y, false); g.ao(1);
      M(g, 'marble'); for (const z of COLZ) g.bmm(xa, AISLE_Y - 0.3, z - 0.25, xb, AISLE_Y, z + 0.25, 0.03);
      const edges = [z0, ...COLZ, z1];
      for (let i = 0; i < edges.length - 1; i++) {
        const za = edges[i] + 0.45, zb = edges[i + 1] - 0.45; if (zb - za < 1) continue;
        M(g, 'bgilt'); const e = 0.03, y = AISLE_Y - 0.03;
        g.bx(xa + 0.28, y, za - e, xb - 0.28, AISLE_Y, za, 'Y'); g.bx(xa + 0.28, y, zb, xb - 0.28, AISLE_Y, zb + e, 'Y'); g.bx(xa + 0.28 - e, y, za, xa + 0.28, AISLE_Y, zb, 'Y'); g.bx(xb - 0.28, y, za, xb - 0.28 + e, AISLE_Y, zb, 'Y');
        g.lathe([[0, -0.08], [0.12, -0.05], [0.25, 0]], { x: (xa + xb) / 2, y: AISLE_Y - 0.01, z: (za + zb) / 2, seg: 12, rmod: (t) => 1 - 0.2 * Math.abs(Math.sin(t * PI * 6)) });
      }
    }
    // nave vault: coffers laid out along the true arc
    const vx0 = CX - COLX + 0.36, vx1 = CX + COLX - 0.36, hv = vx1 - CX;
    const vy = (x) => vaultY(x);
    const arc = [0]; const NS = 60;
    for (let i = 1; i <= NS; i++) { const a = CX + (hv * (i - 1)) / NS, b = CX + (hv * i) / NS; arc.push(arc[i - 1] + Math.hypot(b - a, vy(b) - vy(a))); }
    const arcK = 7.5 / arc[NS]; // five coffers each side of the crown
    const arcAt = (x) => { const f = (Math.abs(x - CX) / hv) * NS, i = Math.min(NS - 1, Math.floor(f)); return Math.sign(x - CX) * lerp(arc[i], arc[i + 1], f - i) * arcK; };
    M(g, 'vaultp');
    g.surf(40, 40, (u, v) => { const t = (u - 0.5) * 2, x = CX + Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.3) * hv; return [x, vy(x), lerp(z0, z1, v)]; }, { facing: [0, -1, 0], uv: (u, v, p) => [arcAt(p[0]) + 0.75, p[2] - COLZ[0]], onVertex: (g, u, v, p) => g.extra(0.85 + 0.15 * Math.sin(u * PI), 0, 0, clamp(1.2 - Math.max(0, sdPool(p[0] - CX, p[2] - PZ)) / 4, 0, 1)) });
    g.reset();
    const ribAt = (z, w, d) => g.rib(curve(24, (t) => { const x = lerp(vx0, vx1, t); return [x, vy(x) + 0.03, z]; }), w, d, 'beam');
    M(g, 'marble'); for (const z of COLZ) ribAt(z, 0.42, 0.14);
    M(g, 'bgilt'); for (const z of COLZ) ribAt(z, 0.06, 0.16);
    // ceiling rose over the chandelier
    for (const [z, r] of [[PZ + CHZ, 0.75], [-14.2, 0.5]]) {
      const o = { x: CX, y: CROWN - 0.01, z };
      M(g, 'bceil'); g.lathe([[0, -0.08], [r * 0.5, -0.08], [r * 0.6, -0.05], [r * 0.9, -0.05], [r, -0.02], [r, 0.06]], { ...o, seg: 32 });
      M(g, 'bgilt'); g.torus(CX, CROWN - 0.06, z, r * 0.92, 0.02, 32, 4);
      g.lathe([[0, -0.2], [r * 0.12, -0.18], [r * 0.25, -0.12], [r * 0.45, -0.1], [r * 0.55, -0.07]], { ...o, seg: 48, rmod: (t, v) => 1 - 0.25 * v * Math.abs(Math.sin(t * PI * 12)) });
    }

    // wall dressing
    for (const S of Sd.list) S.g(g, 0, () => {
      const side = !S.alongX;
      M(g, 'marbles'); for (const [a, b] of S.spans(0, 0.3, 0.3)) g.mould(a, b, 0, 'plinth', 0.06, 0.28);
      M(g, 'marble'); for (const [a, b] of S.spans(0.8, 1.0, 0.3)) g.mould(a, b, 0.82, 'dado', 0.07, 0.1);
      M(g, 'marbleg'); for (const [a, b] of S.spans(0.3, 0.8, 0.3)) g.vrect(a, 0.28, b, 0.82, 0.012);
      if (side) { M(g, 'marble'); g.mould(S.lo, S.hi, AISLE_Y - 0.3, 'cornice', 0.18, 0.3, 0, false); }
      else { M(g, 'marble'); for (const s of [-1, 1]) { const c0 = S.u(CX + s * (COLX + 0.36)), c1 = S.u(s < 0 ? x0 : x1); g.mould(Math.min(c0, c1), Math.max(c0, c1), AISLE_Y - 0.3, 'cornice', 0.18, 0.3); } }
    });
  });
  for (const s of [-1, 1]) for (const z of COLZ) R.solid(CX + s * COLX, z, 0.72, 0.72, 3.6);
}

/** Arched marble niche applied to the wall. */
function wallNiche(g, w, h, y, fn, o = {}) {
  const d = o.d || 0.45, m = 0.3, P = shift(opening('round', w, h, 10), 0, y), top = y + h + 0.3;
  M(g, 'marble');
  g.wallHole(-w / 2 - m, w / 2 + m, 0, top, P, d, { depth: d, aoIn: 0.7, bottom: true });
  for (const s of [-1, 1]) g.face([s * (w / 2 + m), 0, 0], [s * (w / 2 + m), 0, d], [s * (w / 2 + m), top, d], [s * (w / 2 + m), top, 0], [s, 0, 0]);
  g.archMould(P, 'archivolt', 0.16, 0.08, d);
  mouldBox(g, -w / 2 - m, 0, w / 2 + m, d, top, 'cornice', 0.12, 0.2, false); g.bx(-w / 2 - m, top, 0, w / 2 + m, top + 0.2, d, 'zy'); g.hrect(-w / 2 - m - 0.12, 0, w / 2 + m + 0.12, d + 0.12, top + 0.2);
  mouldBox(g, -w / 2 - m, 0, w / 2 + m, d, 0, 'plinth', 0.05, 0.25, false);
  g.bmm(-w / 2 - 0.15, y - 0.1, 0, w / 2 + 0.15, y, d + 0.1, 0.02);
  M(g, o.back || 'marbleg'); g.ao(0.8); g.fill(P, 0.01); g.ao(1);
  M(g, 'bgilt'); g.in(0, y + h - w / 2, 0.03, 0, () => scallop(g, w / 2 - 0.03, 0.12, 11));
  g.prism([[-0.1, y + h - 0.05], [0.1, y + h - 0.05], [0.14, y + h + 0.24], [-0.14, y + h + 0.24]], d, d + 0.12, { bevel: 0.02 });
  if (fn) g.in(0, y, d * 0.55, 0, fn);
}

function mermaidWall(R, Sd) {
  const { w, h, y } = MER, D = 0.55;
  Sd.s.at(CX, () => {
    const P = mermaidArch(24).map(([u, v]) => [u * w, y + v * h]);
    const side = 4.35, sw = 1.1, sh = 2.75, sy = 1.1, FW = 5.75, MID = 3.35;
    // local x runs opposite to room x on this wall
    const ceil = (x) => vaultY(CX - x);
    R.solid(0, D / 2, FW * 2, D, 4);
    R.solid(0, D + 0.4, 4.4, 0.8, 0.6);
    R.geo((g, q) => {
      const top = 5.5;
      M(g, 'marble');
      g.wallHole(-MID, MID, 0, top, P, D, { depth: D - 0.1, aoIn: 0.85, bottom: true });
      artFill(g, 'mermaid', P, [-w / 2, y, w / 2, y + h], 0.11, 'art_glass');
      M(g, 'bgold'); g.archMould(P, 'archivolt', 0.22, 0.13, D);
      M(g, 'marble'); g.archMould(offset2(P, 0.22), 'archivoltS', 0.14, 0.08, D);
      M(g, 'bgold'); g.in(0, y + h + 0.02, D + 0.1, 0, () => scallop(g, 0.36, 0.12, 13, { two: true }));
      M(g, 'jewel', [0.95, 0.95, 1]); blob(g, 0, y + h + 0.1, D + 0.26, 0.07, 1, 1, 1, 10); g.c(1);
      // moulding following the vault
      const V = curve(40, (t) => { const x = lerp(-FW, FW, t); return [x, ceil(x) - 0.12, D]; });
      M(g, 'marble'); beamSweep(g, V, 0.3, 0.2, [0, 0, 1]);
      M(g, 'bgilt'); beamSweep(g, V.map((p) => [p[0], p[1] - 0.17, D + 0.02]), 0.04, 0.08, [0, 0, 1], 0);
      // spandrel roundels
      for (const s of [-1, 1]) {
        const rx = s * 2.35, ry = 4.35;
        M(g, 'marbleg'); discZ(g, rx, ry, D + 0.005, 0.26, 24); M(g, 'bgilt'); ringZ(g, rx, ry, D + 0.02, 0.27, 0.03, 24, 5); rosette(g, rx, ry, D + 0.005, 0.17, 8);
      }
      for (const s of [-1, 1]) {
        const Q = shift(opening('round', sw, sh, 10), s * side, sy), a = s < 0 ? -FW : MID, b = s < 0 ? -MID : FW;
        M(g, 'marble'); g.wallHole(a, b, 0, top, Q, D, { depth: D - 0.1, aoIn: 0.85, bottom: true });
        g.face([s * FW, 0, 0], [s * FW, 0, D], [s * FW, top, D], [s * FW, top, 0], [s, 0, 0]);
        artFill(g, s < 0 ? 'sea1' : 'sea2', Q, [s * side - sw / 2, sy, s * side + sw / 2, sy + sh], 0.11);
        M(g, 'bgilt'); g.archMould(Q, 'archivolt', 0.13, 0.09, D);
        M(g, 'marble'); g.bmm(s * side - sw / 2 - 0.2, sy - 0.12, D - 0.1, s * side + sw / 2 + 0.2, sy, D + 0.14, 0.02);
        M(g, 'marbles'); g.vrect(s * side - 0.5, 0.38, s * side + 0.5, 0.82, D + 0.005); M(g, 'bgilt'); frame(g, s * side - 0.5, 0.38, s * side + 0.5, 0.82, 0.04, 0.025, D);
        g.in(s * side, sy + sh + 0.24, D, 0, () => scallop(g, 0.3, 0.1, 11));
        // pilasters flanking each light
        for (const px of [MID, FW - 0.25]) {
          const cx = s * px, ct = Math.min(4.3, ceil(cx) - 0.75);
          M(g, 'marble'); g.bmm(cx - 0.24, 0, D - 0.02, cx + 0.24, 0.6, D + 0.3, 0.02, { skip: 'y' });
          g.bmm(cx - 0.18, 0.6, D - 0.02, cx + 0.18, ct, D + 0.16, 0.015);
          M(g, 'marbleg'); g.vrect(cx - 0.1, 0.85, cx + 0.1, ct - 0.3, D + 0.165);
          M(g, 'marble'); mouldBox(g, cx - 0.18, D - 0.02, cx + 0.18, D + 0.16, ct, 'cavetto', 0.07, 0.22, false); g.bx(cx - 0.18, ct, D - 0.02, cx + 0.18, ct + 0.22, D + 0.16, 'zyY'); M(g, 'bgilt'); g.bx(cx - 0.2, ct - 0.05, D, cx + 0.2, ct, D + 0.18, 'z'); rosette(g, cx, ct + 0.1, D + 0.2, 0.07, 6); g.bx(cx - 0.2, 0.6, D, cx + 0.2, 0.65, D + 0.2, 'z');
          M(g, 'marble'); g.bmm(cx - 0.27, ct + 0.22, D - 0.02, cx + 0.27, ct + 0.3, D + 0.28, 0.015);
        }
        M(g, 'marbles'); g.mould(s < 0 ? -FW : 2.2, s < 0 ? -2.2 : FW, 0, 'plinth', 0.06, 0.25, D);
      }
      // bowed fountain basin beneath the glass
      M(g, 'marble'); g.bmm(-w / 2 - 0.3, y - 0.16, D - 0.2, w / 2 + 0.3, y, D + 0.18, 0.03);
      g.mould(-w / 2 - 0.2, w / 2 + 0.2, y - 0.3, 'cavetto', 0.12, 0.14, D);
      const bow = { seg: 40, arc: PI, phase: PI, crease: 60 };
      const gad = (t, v) => (v > 0.2 && v < 0.6 ? 1 + 0.012 * Math.cos(t * TAU * 20) : 1);
      g.in(0, 0, D, 0, () => {
        M(g, 'marble');
        g.lathe([[1.0, 0], [1.0, 0.1], [0.93, 0.14], [0.9, 0.2], [0.97, 0.32], [1.0, 0.46], [1.04, 0.5], [1.04, 0.56], [1.0, 0.59], [0.93, 0.59], [0.92, 0.5]], { ...bow, rmod: gad });
        M(g, 'bgilt'); g.lathe([[0.915, 0.17], [0.925, 0.19], [0.915, 0.21]], bow);
        M(g, 'basinw', [1, 1, 1]); g.lathe([[0.925, 0.52], [0, 0.52]], bow);
      }, [2.3, 1, 1.0]);
      for (const x of [-1.2, 0, 1.2]) {
        M(g, 'bgold'); g.in(x, 0.74, D, 0, () => { rosette(g, 0, 0, 0, 0.1, 8); pipe(g, [[0, 0, 0.04], [0, 0.02, 0.16], [0, -0.02, 0.24]], 0.025, 6, 2); });
        jet(g, curve(6, (s) => [x, lerp(0.72, 0.52, s * s), D + 0.24 + s * 0.16]), 0.02, 0.03, [0.8, 0.95, 1], 0.7);
      }
      // linen curtains drawn back on either side, falling to the floor
      const rodY = 4.72, rodX = MID - 0.25, cz = D + 0.36;
      M(g, 'bgold'); g.rod([-rodX, rodY, cz], [rodX, rodY, cz], 0.028, 0.028, 8);
      for (const s of [-1, 1]) { blob(g, s * rodX, rodY, cz, 0.065, 1, 1, 1, 8); g.rod([s * (rodX - 0.2), rodY, D], [s * (rodX - 0.2), rodY, cz], 0.02, 0.02, 5, false); }
      for (const s of [-1, 1]) {
        const cw = 1.25, a = s < 0 ? -rodX + 0.02 : rodX - 0.02 - cw, tie = 0.3;
        M(g, 'muslin'); curtain(g, a, a + cw, 0.02, rodY, cz, { amp: 0.07, folds: 8, nv: 16, anchor: s < 0 ? 0 : 1, gather: (v) => (v > tie ? lerp(0.3, 1, Math.pow((v - tie) / (1 - tie), 1.5)) : lerp(0.48, 0.3, Math.pow(v / tie, 0.7))), sway: 0.2 });
        const tx = s * (rodX - 0.02 - cw * 0.15), ty = 0.02 + tie * (rodY - 0.02);
        M(g, 'bgold'); g.in(tx, ty, cz, 0, () => g.torus(0, 0, 0, 0.21, 0.025, 14, 4), [1, 1, 0.9]);
        g.rod([tx - s * 0.2, ty, cz + 0.1], [tx - s * 0.22, ty - 0.25, cz + 0.14], 0.012, 0.012, 4, false); g.lathe([[0.05, 0], [0.02, 0.14], [0.03, 0.17], [0, 0.2]], { x: tx - s * 0.22, y: ty - 0.45, z: cz + 0.14, seg: 8 });
      }
      spill(g, 'mermaid', [[-2.2, 0.02, D + 1.3], [2.2, 0.02, D + 1.3], [2.8, 0.02, D + 6.5], [-2.8, 0.02, D + 6.5]], 0.8);
    });
    R.light(0, 2.8, 2.6, { i: 22, r: 13, mode: 'day', color: [0.8, 0.9, 1], keep: true, flicker: 0, size: 1.5, vol: 0.2 });
    R.light(0, 2.6, 2.6, { i: 10, r: 10, mode: 'always', color: [0.6, 0.78, 1], flicker: 0.03, size: 1.5, vol: 0.2 });
    R.fx.shaft([0, y + h / 2, D], [w * 0.4, 0, 0], [0, h * 0.4, 0], [0, -2.4, 7], { out: [0, -1], a: 0.3, color: [0.7, 0.9, 1], layers: 5 });
    const st = R.state('mermaid', { k: 0, n: 0 }), c = cue(R, 0, 2.5, 1);
    const lines = [['“把蛋放进水里试试吧。”美人鱼拨了拨长发', '"I\'d try putting it in the water." The mermaid flicks back her hair'], ['美人鱼冲你眨了眨眼，咯咯地笑起来', 'The mermaid winks at you and giggles'], ['“你可花了不少时间，不是吗？”', '"Took you ages, didn\'t it?"']];
    R.use(0, 1.6, D + 1.0, '和美人鱼说话 Talk to the mermaid', () => { st.k = 1; const l = lines[st.n++ % lines.length]; c.sound('magic_chime', 0.6); c.burst('sparkle', [0.6, 0.9, 1], 1.5); c.say(l[0], l[1], 4.5); }, { id: 'mermaid', r: 1.6 });
    R.update((dt) => { if (st.k > 0 || LIVE.U[5] > 0) { st.k = Math.max(0, st.k - dt * 0.3); setU(5, Math.round(st.k * 30) / 30); } });
  });
}

// ------------------------------------------------------------------ furnishing
function torch(R, x, z, li = 0) {
  R.post(x, z, 0.25, 1.8);
  R.geo(() => put(R.d, torchere(), x, 0, z));
  const fs = TORCH_FLAMES.map((f) => flameAt(R, x + f[0], f[1], z + f[2]));
  const l = li ? light(R, x, 2.3, z, li, 8, { flicker: 0.08 }) : null;
  if (li) R.flame(fs, { light: l });
}

function furnish(R, Sd) {
  // windows with linen curtains
  R.windows.forEach((w, i) => {
    glaze(R, w, 'leaded2', { tint: [1, 0.97, 0.92], fn: (g, I) => {
      const iw = I.w * 0.9, ih = I.h * 0.97, z = -I.depth + 0.06, spring = I.pts[1][1];
      M(g, 'bgilt');
      g.bb(0, spring / 2, z, 0.05, spring, 0.06, 0.01); g.bb(0, spring, z, iw, 0.05, 0.06, 0.01); g.bb(0, spring * 0.5, z, iw, 0.04, 0.05, 0.01);
      for (let k = 1; k < 6; k++) { const a = (k / 6) * PI; g.bar([Math.cos(a) * 0.3, spring + Math.sin(a) * 0.3, z], [Math.cos(a) * iw / 2, spring + Math.sin(a) * (ih - spring), z], 0.035, 0.04, 0); }
      g.tube(curve(10, (t) => [Math.cos(t * PI) * 0.3, spring + Math.sin(t * PI) * 0.3, z]), 0.025, { seg: 4 });
      M(g, 'marble'); g.archMould(I.pts, 'archivolt', 0.2, 0.1); g.bmm(-I.w / 2 - 0.25, -0.12, -0.1, I.w / 2 + 0.25, 0.01, 0.22, 0.02);
      M(g, 'bgilt'); g.prism([[-0.1, I.h - 0.04], [0.1, I.h - 0.04], [0.15, I.h + 0.26], [-0.15, I.h + 0.26]], 0, 0.14, { bevel: 0.02 });
    } });
    winLight(R, w, { day: 30, r: 13, d: 1.8, moon: i % 2 ? 14 : 0, mr: 12, shaft: 0.3, run: 6, vol: 0.15 });
    R.onWall(w, () => R.geo((g) => {
      const hw = w.w / 2 + 0.25, top = 4.38;
      M(g, 'bgold'); g.rod([-hw - 0.75, top, 0.32], [hw + 0.75, top, 0.32], 0.022, 0.022, 6);
      for (const s of [-1, 1]) { blob(g, s * (hw + 0.78), top, 0.32, 0.05, 1, 1.4, 1, 8); g.rod([s * (hw + 0.5), top, 0], [s * (hw + 0.5), top, 0.32], 0.014, 0.014, 4, false); }
      M(g, 'muslin');
      for (const s of [-1, 1]) { const a = s < 0 ? -hw - 0.7 : hw - 0.45; curtain(g, a, a + 1.15, 0.02, top, 0.32, { amp: 0.06, folds: 7, nv: 10, anchor: s < 0 ? 0.1 : 0.9, gather: (v) => (v > 0.32 ? lerp(0.4, 1, (v - 0.32) / 0.68) : lerp(0.62, 0.4, v / 0.32)), sway: 0.5 }); }
      swag(g, -hw - 0.7, hw + 0.7, top + 0.04, 0.42, 0.4, 3);
      M(g, 'bgold'); for (const s of [-1, 1]) { const x = s * (hw + 0.7 - 0.12); g.torus(x - s * 0.12, 0.02 + 0.32 * (top - 0.02), 0.32, 0.24, 0.02, 12, 4); pendant(g, x - s * 0.3, 1.4, 0.45, 0.035, 6); }
      // sheer inner veil, half drawn on alternate windows
      if (LIVE.fx && i % 2 === 0) { M(g, 'gauze'); g.color(1, 0.98, 0.94, 0.55); g.surf(24, 4, (u, v) => [lerp(-hw, -hw * 0.1, u) , lerp(0.05, top, v), 0.2 + Math.sin(u * 40) * 0.03], { facing: [0, 0, 1], su: hw, sv: top, onVertex: (g, u, v) => g.wind(0.6 * (1 - v)) }); g.reset(); }
    }));
  });

  // east bays between windows: niches with urns and benches
  const east = [-16.2, -7, 2, 11];
  east.forEach((z, i) => Sd.e.at(z, () => {
    R.solid(0, 0.25, 2.0, 0.5, 3.5);
    R.geo((g, q) => {
      wallNiche(g, 1.3, 2.3, 1.05, () => { if (i % 2) { urn(g, 1.5, 'marble'); flowers(g, 0, 0.95, 0, q, { s: 2.2, n: 12, vase: 'bgold', vc: 1, cols: [[1, 1, 1], [1, 0.8, 0.85], [1, 0.92, 0.7]] }); } else urn(g, 1.9, 'bgold'); });
    });
    for (const s of [-1, 1]) wallSconce(R, s * 1.45, 2.3, 0, { mat: 'bgold', n: 3, light: s > 0 && i % 2 === 0 ? 8 : 0, r: 8 });
    if (i === 1 || i === 2) { R.at(0, 0, 1.15, 0, () => { R.solid(0, 0, 1.8, 0.5, 0.46); R.geo((g, q) => { marbleBench(g); towelStack(g, 0.5, 0.46, 0, q, 3); }); R.seat(-0.4, 0, 0, 'bench', { height: 0.46 }); }); }
  }));
  // west bays
  const west = [[-16.6, 'oils'], [-7, 'vanity'], [-2.5, 'towels'], [2, 'niche'], [6.5, 'towels'], [11, 'vanity'], [15.5, 'niche']];
  west.forEach(([z, kind], i) => Sd.w.at(z, () => {
    if (kind === 'vanity') { R.solid(0, 0.3, 1.6, 0.56, 0.8); R.post(0, 0.95, 0.22, 0.48); R.seat(0, 0.95, PI, 'stool', { height: 0.47 }); R.geo((g, q) => vanity(g, q)); for (const s of [-1, 1]) wallSconce(R, s * 1.25, 2.0, 0, { mat: 'bgold', light: s > 0 ? 7 : 0, r: 7, use: s > 0 }); R.breakable('civic_flask', 0.0, 0.78, 0.42, 0, { tint: [0.9, 0.5, 0.6] }); }
    else if (kind === 'towels') { R.solid(0, 0.27, 2.5, 0.5, 2.1); R.geo((g, q) => { etagere(g, 2.4, q); g.in(0, 2.75, 0, 0, () => { M(g, 'bgilt'); scallop(g, 0.6, 0.1, 13, { sy: 0.8 }); }); }); }
    else if (kind === 'niche') { R.solid(0, 0.25, 2.0, 0.5, 3.5); R.geo((g, q) => wallNiche(g, 1.3, 2.3, 1.05, () => { urn(g, 1.5); flowers(g, 0, 0.95, 0, q, { s: 2.2, n: 12, vase: 'bgold', vc: 1, cols: [[1, 1, 1], [1, 0.85, 0.9]] }); })); for (const s of [-1, 1]) wallSconce(R, s * 1.45, 2.3, 0, { mat: 'bgold', n: 3, light: s < 0 ? 8 : 0, r: 8 }); }
    else { R.solid(0, 0.3, 2.2, 0.6, 0.9); R.geo((g, q) => { // marble console of oils under a great mirror
      M(g, 'marble'); g.bmm(-1.1, 0.84, 0, 1.1, 0.9, 0.6, 0.015); M(g, 'bgilt'); for (const s of [-1, 1]) for (const zz of [0.1, 0.52]) turned(g, s * 1.0, 0, zz, 0.84, 0.03, 0); g.bb(0, 0.8, 0.3, 2.1, 0.08, 0.5, 0.01);
      const P = shift(opening('round', 1.6, 2.2, 10), 0, 1.25); M(g, 'bgold'); g.archMould(P, 'archivolt', 0.16, 0.1); g.bb(0, 1.22, 0.05, 1.95, 0.08, 0.1, 0.02); M(g, 'mirror2'); g.fill(P, 0.02);
      for (let k = 0; k < 4; k++) bathOils(g, -0.8 + k * 0.53, 0.9, 0.3, q, 4); soaps(g, 0, 0.9, 0.48, q);
    }); R.breakable('vase', 0.85, 0.9, 0.45, 0, { s: 0.6, tint: [0.9, 0.85, 0.8] }); }
  }));

  // linen curtains tied back in every bay of the colonnade
  R.geo((g) => {
    for (const s of [-1, 1]) for (let i = 0; i < COLZ.length - 1; i++) {
      const za = COLZ[i], zb = COLZ[i + 1], zm = (za + zb) / 2;
      if (s < 0 && i === 0) continue; // doorway
      g.in(CX + s * COLX, 0, zm, s < 0 ? HP : -HP, () => {
        const hw = 2.25 - 0.42, top = SPRING - 0.5;
        M(g, 'bgold'); g.rod([-hw - 0.1, top, 0], [hw + 0.1, top, 0], 0.02, 0.02, 6);
        M(g, 'muslin');
        for (const e of [-1, 1]) { const a = e < 0 ? -hw : hw - 1.3; curtain(g, a, a + 1.3, 0.03, top, 0, { amp: 0.06, folds: 6, nv: 10, anchor: e < 0 ? 0 : 1, gather: (v) => (v > 0.36 ? lerp(0.3, 1, Math.pow((v - 0.36) / 0.64, 1.4)) : lerp(0.45, 0.3, v / 0.36)), sway: 0.35, phase: i + e }); }
        swag(g, -hw, hw, top, 0.02, 0.32, 2);
        M(g, 'bgold'); for (const e of [-1, 1]) g.torus(e * (hw - 0.2), 0.03 + 0.36 * top, 0, 0.21, 0.022, 10, 4);
      });
    }
  });

  // ---- vestibule (north end)
  Sd.n.at(CX, () => {
    R.solid(0, 0.3, 3.2, 0.6, 3.5);
    R.geo((g, q) => {
      wallNiche(g, 2.2, 2.6, 0.9, () => {
        // wall fountain
        M(g, 'marble'); g.in(0, 0, 0.1, 0, () => { g.lathe([[0.1, 0], [0.5, 0.12], [0.75, 0.35], [0.78, 0.4], [0.72, 0.4], [0.5, 0.2], [0, 0.15]], { seg: 20, arc: PI, phase: PI, rmod: (t) => 1 + 0.03 * Math.cos(t * TAU * 10) }); }, [1.2, 1, 0.6]);
        M(g, 'basinw'); g.in(0, 0.36, 0.1, 0, () => g.lathe([[0.7, 0], [0, 0]], { seg: 16, arc: PI, phase: PI }), [1.2, 1, 0.6]);
        M(g, 'bgold'); rosette(g, 0, 1.1, -0.2, 0.25, 10); pipe(g, [[0, 1.1, -0.15], [0, 1.12, 0.05], [0, 1.05, 0.15]], 0.04, 8, 3);
        jet(g, curve(8, (s) => [0, lerp(1.05, 0.36, s * s), 0.15 + s * 0.12]), 0.03, 0.05, [0.85, 0.95, 1], 0.8);
      }, { d: 0.55 });
      for (const s of [-1, 1]) g.in(s * 3.3, 0, 0, 0, () => {
        // robe hooks under a pediment
        M(g, 'marble'); g.bmm(-1.1, 0, 0, 1.1, 2.6, 0.08, 0.02, { skip: 'y' }); M(g, 'marbleg'); g.vrect(-0.95, 0.3, 0.95, 2.45, 0.085); M(g, 'bgilt'); frame(g, -0.95, 0.3, 0.95, 2.45, 0.06, 0.04, 0.08);
        M(g, 'marble'); g.prism([[-1.25, 2.6], [1.25, 2.6], [0, 3.15]], 0, 0.16, { bevel: 0.02 });
        for (let k = -1; k <= 1; k++) { M(g, 'bgold'); pipe(g, [[k * 0.6, 1.95, 0.08], [k * 0.6, 1.9, 0.2], [k * 0.6, 1.98, 0.26]], 0.015, 5, 2); if ((k + s + 3) % 3 !== 0) hangingRobe(g, k * 0.6, 1.95, 0.14, k === 0 ? [0.75, 0.82, 0.9] : [1, 1, 1], 1.25, 'towel'); }
      });
    });
    for (const s of [-1, 1]) { R.at(s * 3.3, 0, 0.75, 0, () => { R.solid(0, 0, 1.8, 0.5, 0.46); R.geo((g, q) => { marbleBench(g); towelStack(g, -0.5, 0.46, 0, q, 4); }); R.seat(0.35, 0, 0, 'bench', { height: 0.46 }); }); }
  });
  // lounging group in the vestibule
  for (const s of [-1, 1]) {
    R.at(CX + s * 3.6, 0, -13.6, s < 0 ? HP - 0.45 : -HP + 0.45, () => { R.solid(0, 0, 1.9, 0.72, 0.8); R.geo((g) => chaise(g, s < 0 ? [0.62, 0.72, 0.72] : [0.8, 0.7, 0.62])); R.seat(0.1, 0, 0, 'sofa', { height: 0.48 }); });
    R.geo((g, q) => { const x = CX + s * 3.9, z = -15.4; M(g, 'marble'); g.lathe([[0.2, 0], [0.2, 0.05], [0.07, 0.12], [0.06, 0.5], [0.3, 0.56], [0.32, 0.6], [0, 0.6]], { x, z, seg: 16 }); flowers(g, x, 0.6, z, q, { s: 1.3, vase: 'bgold', vc: 1, cols: [[1, 1, 1], [1, 0.8, 0.85]] }); });
    R.post(CX + s * 3.9, -15.4, 0.3, 0.6);
  }
  R.movable('book', CX + 3.3 + 0.0, 0.46, R.z0 + 0.8, 0.5, { tint: [0.2, 0.3, 0.4] });
  R.breakable('vase', CX - 3.9 + 0.17, 0.6, -15.4, 0, { s: 0.45, tint: [0.7, 0.85, 0.9] });

  // palms and torcheres
  const palms = [[CX - 5.6, -18.9], [CX + 5.6, -18.9], [R.x1 - 0.7, -19.0], [R.x0 + 0.7, 19.0], [R.x1 - 0.7, 19.0], [R.x0 + 0.7, -19.1]];
  palms.forEach(([x, z], i) => { R.post(x, z, 0.38, 1.2); R.geo((g, q) => g.in(x, 0, z, 0, () => palm(g, q, 1.15 + (i % 3) * 0.1))); });
  torch(R, CX - 5.6, -16.2, 9); torch(R, CX + 5.6, -11.0, 9);
  torch(R, CX - 5.6, 17.9, 10); torch(R, CX + 5.6, 17.9, 10);
  // loungers before the mermaid
  for (const s of [-1, 1]) R.at(CX + s * 4.6, 0, 14.8, s < 0 ? HP + 0.5 : -HP - 0.5, () => { R.solid(0, 0, 1.8, 0.5, 0.46); R.geo((g, q) => { marbleBench(g); towelStack(g, 0.5, 0.46, 0, q, 3); }); R.seat(-0.4, 0, 0, 'bench', { height: 0.46 }); });

  // door surround
  const d = R.doors[0];
  if (d) R.onWall(d, () => R.geo((g) => {
    for (const s of [-1, 1]) { M(g, 'marble'); g.bmm(s * 1.25 - 0.18, 0, 0, s * 1.25 + 0.18, 3.3, 0.16, 0.02, { skip: 'y' }); M(g, 'bgilt'); g.bmm(s * 1.25 - 0.22, 3.05, 0, s * 1.25 + 0.22, 3.3, 0.2, 0.02); }
    M(g, 'marble'); g.bmm(-1.55, 3.3, 0, 1.55, 3.55, 0.26, 0.02); mouldBox(g, -1.55, 0, 1.55, 0.26, 3.55, 'cornice', 0.1, 0.16, false); g.bx(-1.55, 3.55, 0, 1.55, 3.71, 0.26, 'z');
    M(g, 'bgilt'); g.in(0, 3.71, 0.1, 0, () => scallop(g, 0.55, 0.12, 13, { two: true }));
  }));

  brassChandelier(R, CX, 3.5, -14.2, { r: 0.75, tiers: 2, n: 10, mat: 'bgold', drops: true, light: 26, range: 13, top: CROWN, lo: { color: [1, 0.7, 0.42] } });
  light(R, CX, 4.2, 14.5, 16, 11, { color: [1, 0.78, 0.56], size: 1.2, vol: 0 });
}

function build(R) {
  const Sd = sides(R);
  setU(0, 0); setU(1, CH_Y - WATER + 0.3); setU(2, CHZ); setU(4, MER.z - (PZ + POOL.hl));
  // keep the walking route down the west aisle
  const ax = CX - 5.55;
  moveNodes(R, (n) => [ax, clamp(n.z, -15.5, 15.5)]);
  architecture(R, Sd);
  const { live } = basin(R);
  divingBoard(R);
  masterTap(R, live);
  greatChandelier(R);
  mermaidWall(R, Sd);
  furnish(R, Sd);
  // fill over the two halves of the bath
  for (const z of [-6, 6]) { light(R, CX, 3.6, PZ + z, 14, 11, { color: [1, 0.78, 0.56], size: 1.2, vol: 0.05 }); R.light(CX, 3.8, PZ + z, { mode: 'day', i: 22, r: 13, size: 1.5, vol: 0, flicker: 0 }); }
  for (const s of [-1, 1]) for (const z of [-8, 8]) light(R, CX + s * 8.1, 3.4, z, 8, 8, { color: [1, 0.76, 0.52], vol: 0 });
  R.spawn(ax, -12, HP); R.spawn(CX + 5.55, 0, -HP); R.spawn(CX - 2, -11.5, 0.3); R.spawn(CX + 1.5, 14.5, 0);

  R.view([CX - 3.6, 2.45, -10.4], [CX + 0.9, 1.45, 8], 68);
  R.view([CX + 5.3, 2.3, 6.5], [CX - 1.5, 1.3, -5], 68);
  R.view([CX - 1.2, 1.9, 12.6], [CX, 2.7, 19.7], 64);
}

export const bathDef = {
  style: { wall: mat('mslab'), trim: mat('marble'), reveal: mat('marble'), floor: mat('mfloor'), ceiling: 'custom', ceilAt: (x) => (Math.abs(x - CX) < COLX ? vaultY(x) : AISLE_Y), dado: null, cornice: false, plinth: false, noTracery: true, plainWindows: true, winShape: 'round', winDepth: 0.5, arch: 'round', tint: [1, 1, 1] },
  look: { min: 0.7, bounce: [0.085, 0.072, 0.06], day: 0.5, sun: 0, base: [0.012, 0.013, 0.016], grime: 0.05, haze: 0.006, topFall: 0.9 },
  reroute: true, fixtures: false, build,
};
