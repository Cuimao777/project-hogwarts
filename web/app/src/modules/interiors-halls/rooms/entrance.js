// The Entrance Hall: flagstones, torches, the marble staircase and the house hourglasses.
import { PROF, archHead, offset2, outlineTop, qbez, circle2, foil, lerp, smoothstep, PI, TAU } from '../kit.js';
import { layoutRect, wallFor, wallU, wallPt, wallYaw, buildReveal, corbel, blindArcade, circleCW, doorOutline } from '../arch.js';
import { P, put, iBook, iGoblet, iVase, iJug, iChair } from '../common.js';
import { defineMats, coreLive, slotsFor, slotBlocked, wallSlots, archN, headOf, springOf, voussoirs, chevron, shaft, portal, rosette, band, balustrade, flame, cresset, flagField, wallColliders, onWall, spans, standInArmour, passage, hanger, dayShafts, coreOutline } from './ent_kit.js';
import { entranceDoors } from './ent_doors.js';
import { stairPlan, buildStair, buildPassage, buildPortal, buildGallery, passMouth, PORTAL_E, PASS } from './ent_stair.js';
import { buildHourglasses, warmGems, nicheOutline, NICHE, PITCH } from './ent_hourglass.js';
import * as E from './ent_props.js';
import { entArt } from './ent_art.js';
import { roomOwner } from '../doors.js';

const LOOK = { top: [0.012, 0.015, 0.024], bot: [0.016, 0.011, 0.008], glow: [1.0, 0.55, 0.25], glowK: 1.0, density: 0.2, day: 0.1, winK: 0.7, fill: 0.4, env: 0.7, ceil: 0.15, ambK: 0.8, base: 0.5 };
const ARCHES = [-10.4, -3.5, 3.7, 10.6];

async function build(room, W) {
  defineMats(W); warmGems(W);
  const ctx = room.ctx, k = room.k;
  const hx = room.hx, hz = room.hz, H = room.h;
  const live = coreLive(room) || room.stairs.some((s) => s.live);
  const slots = slotsFor(room);
  const art = slots.some((s) => !s.live && s.kind === 'portrait') ? await entArt(W) : null;
  const st = stairPlan(room);

  // ------------------------------------------------------------ openings
  const kitchen = room.stairs.find((s) => s.key === 'kitchen_stair');
  const dungeon = room.stairs.find((s) => s.key === 'dungeon_stair');
  const extra = [{ id: 'pass', x: 0, z: hz, y: st.H, w: st.hw * 2 + PORTAL_E * 2, h: PASS.h0 + PORTAL_E, out: passMouth(st, PORTAL_E) }];
  for (const s of room.stairs) {
    if (s.kind !== 'gate') continue;
    if (s.trench) {
      const ch = channelAt(room, s);
      Object.assign(s, ch);
      const drop = ch.drop + 0.5, h = drop + ch.clear;
      extra.push({ id: s.key, s, x: s.x, z: s.z, y: -drop, w: s.w, h, out: archN(s.w, h, 'ell', ch.rise, 20), drop });
      continue;
    }
    const drop = s.drop ? s.drop + 0.4 : 0, h = s.h + drop;
    extra.push({ id: s.key, s, x: s.x, z: s.z, y: -drop, w: s.w, h, out: archN(s.w, h, 'round', 0, 16), drop });
  }
  // hourglass niches: one pair on each long wall, flanking the stair
  const half = (PITCH + NICHE.w + 0.9) / 2;
  const zW = Math.min(st.zg - 0.3 - half, 6.6 + half), zE = zW;
  const places = [
    { house: 'gryffindor', x: -hx, z: zW - PITCH / 2, yaw: PI / 2 }, { house: 'hufflepuff', x: -hx, z: zW + PITCH / 2, yaw: PI / 2 },
    { house: 'slytherin', x: hx, z: zE - PITCH / 2, yaw: -PI / 2 }, { house: 'ravenclaw', x: hx, z: zE + PITCH / 2, yaw: -PI / 2 },
  ];
  for (const p of places) extra.push({ id: 'niche', x: p.x, z: p.z, w: NICHE.w, h: NICHE.h, out: nicheOutline(), pass: false });

  const walls = layoutRect(room, { extraHoles: extra, reveal: { sx: 0.28, st: 0.22, sb: 0.2 } });
  room.walls = walls;
  for (const w of walls) { w.slots = wallSlots(slots, w); w.used = []; }

  // ------------------------------------------------------------ shell
  const trench = kitchen ? { x0: kitchen.x - kitchen.w / 2, x1: kitchen.x + kitchen.w / 2, z0: hz - (kitchen.trench || 1.6), z1: hz } : null;
  const castle = !!ctx.services.get('castle');
  for (const w of walls) {
    k.tm(w.M, () => {
      k.m('ent_stone');
      k.wall(-w.len / 2, -0.1, w.len / 2, H, w.holes, { step: 1.5, vstep: 1.5, pen: (x, y) => {
        const e = Math.min(w.len / 2 - Math.abs(x), y);
        k.occ(lerp(0.6, 1, smoothstep(0, 2.2, e)) * lerp(1, 0.5, smoothstep(8, H, y)));
        k.dirt((1 - smoothstep(0, 1.2, y)) * 0.4 + smoothstep(9, H, y) * 0.5);
      } });
      for (const e of w.wins) k.tf(e.u, e.y, 0, 0, () => windowDress(k, e, !castle));
    });
    wallColliders(room, w, H, w.holes.filter((h) => h.door).map((h) => ({ u0: h.u0, u1: h.u1, y0: Math.max(0, h.y0), y1: h.y1 })));
  }
  for (const p of places) { const w = wallFor(walls, p.x, p.z), u = wallU(w, p.x, p.z); w.used.push({ u0: u - PITCH / 2 - 0.3, u1: u + PITCH / 2 + 0.3, y0: 0, y1: 7.9 }); }

  buildFloor(room, st, trench);
  buildCeiling(room, walls);

  // ------------------------------------------------------------ stair & galleries
  const G = buildStair(room, st, { runner: true });
  buildPassage(room, st, live);
  buildPortal(room, st);
  G.brackets = [[[6.4, 2.4], [11.6, 2.4], [13.5, 1.6]], [[6.2, 2.4], [11.8, 2.4], [13.5, 1.4]]];
  buildGallery(room, st, G);

  // ------------------------------------------------------------ doorways
  for (const w of walls) for (const e of w.doors) {
    const D = e.D;
    let pad = 0.6;
    if (D.id === 'front_doors') {
      onWall(k, w, e.u, 0, () => frontSurround(k, e)); pad = 1.3;
      passage(room, D, e.out, { wall: 'ent_stone2', floor: 'flag', e1: 0.0 });
    } else if (D.id === 'great_hall_doors') {
      onWall(k, w, e.u, 0, () => hallSurround(k, e)); pad = 1.3;
      passage(room, D, e.out, { wall: 'ent_stone', floor: 'flag', ribs: [0.3, D.len - 0.3] });
    } else {
      const big = D.shape === 'tudor';
      onWall(k, w, e.u, 0, () => {
        portal(k, D.w, D.h, big ? { kind: 'tudor', k: Math.min(D.w * 0.35, D.h * 0.3), orders: 1, step: 0.3, depth: 0.25, body: 'ent_stone2' } : { orders: 2, step: 0.26, depth: 0.22, body: 'ent_stone2', alt: 'ent_trim2' });
        // square reveal bridging an oblique tunnel
        k.m('ent_stone2', 0.85); k.reveal(offset2(e.out, -0.01), 0.01, offset2(e.out, -0.01), -0.45, { aoA: 0.85, aoB: 0.85 });
      });
      // the keep cuts a pointed arch on its side: loft toward it
      passage(room, D, e.out, { wall: 'ent_stone2', floor: 'flag', ribs: 1.6, e0: 0.4, to: D.B ? coreOutline(D) : null });
    }
    w.used.push({ u0: e.u - D.w / 2 - pad, u1: e.u + D.w / 2 + pad, y0: 0, y1: D.h + pad });
    if (D.B && !W.byId.get(D.B.id) && (!live || roomOwner(D.B.id) === 'halls')) stubBeyond(room, D);
  }
  for (const w of walls) for (const e of w.extra || []) {
    if (!e.s) continue;
    if (e.s.trench) kitchenGate(room, e, trench, live); else dungeonGate(room, e, live);
    w.used.push({ u0: e.u - e.w / 2 - 0.6, u1: e.u + e.w / 2 + 0.6, y0: 0, y1: e.y + e.h + 0.6 });
  }

  await buildHourglasses(room, W, places);
  const bays = articulate(room, walls, st);
  dusk(room);
  dress(room, W, { walls, slots, st, G, places, live, trench, art, bays });
  fixNav(room, st, dungeon);
}

/** The upper volume sinks into gloom: "a ceiling too high to make out". */
function dusk(room) {
  const k = room.k, f = k.f32, w = k.u32, y0 = room.y + 6.5, cz = room.cz, cx = room.cx;
  for (let i = 0; i < k.vcount; i++) {
    const o = i * 16, py = f[o + 1]; if (py < y0) continue;
    const y = py - room.y, x = f[o] - cx, z = f[o + 2] - cz;
    // keep the portal over the stair a little brighter
    const near = z > 12 ? 1 - smoothstep(4, 9, Math.abs(x)) : 0;
    const t = smoothstep(6.5 + 4 * near, 16.5 + 2 * near, y); if (t <= 0) continue;
    const v = 1 - 0.68 * t, c = w[o + 10], e = w[o + 7];
    w[o + 10] = (((c & 255) * v * (1 - 0.08 * t)) | ((((c >> 8) & 255) * v * (1 - 0.04 * t)) << 8) | ((((c >> 16) & 255) * v) << 16) | (c & 0xff000000)) >>> 0;
    w[o + 7] = ((e & 0xffffff00) | ((e & 255) * (1 - 0.3 * t))) >>> 0;
  }
}

const U = (w, along) => (w.n[0] ? wallU(w, w.c[0], along) : wallU(w, along, w.c[1]));
const at = (kit, w, along, y, fn, off = 0) => onWall(kit, w, U(w, along), y, fn, off);

// ------------------------------------------------------------------ floor
function buildFloor(room, st, trench) {
  const k = room.k, hx = room.hx, hz = room.hz, R = k.R;
  const ao = (x, z) => {
    let e = Math.min(hx - Math.abs(x), hz - Math.abs(z));
    if (z > st.z0) e = Math.min(e, Math.max(0, Math.abs(x) - st.hw - 0.4));
    return lerp(0.6, 1, smoothstep(0, 2.0, e)) * (z > st.zg ? 0.75 : 1);
  };
  const rects = trench ? [[-hx, -hz, hx, trench.z0], [-hx, trench.z0, trench.x0, hz], [trench.x1, trench.z0, hx, hz]] : [[-hx, -hz, hx, hz]];
  k.m('ent_flag2', 0.3); k.occ(0.5);
  for (const [a, b, c, d] of rects) k.rectXZ(a, b, c, d, -0.03);
  k.occ(1);
  for (const [a, b, c, d] of rects) room.col((a + c) / 2, -0.5, (b + d) / 2, c - a, 0.5, d - b);

  const pw = 3.6, mz = -6, mr = 3.0, zEnd = st.z0 + 0.3, o = { ao };
  const dark = (a, b, c, d, alongX) => flagField(k, a, b, c, d, 0, { ...o, mat: 'ent_flag2', row: [0.4, 0.4], col: [1.0, 1.6], alongX, v0: 0.85 });
  for (const s of [-1, 1]) dark(Math.min(s * pw, s * (pw + 0.4)), -hz, Math.max(s * pw, s * (pw + 0.4)), zEnd, true);
  const way = { ...o, mat: 'ent_flagw', row: [1.1, 1.6], col: [1.3, 2.4], v0: 0.82, v1: 1.0 };
  flagField(k, -pw, -hz, pw, mz - pw - 0.4, 0, way);
  flagField(k, -pw, mz + pw + 0.4, pw, zEnd, 0, way);
  dark(-pw, mz - pw - 0.4, pw, mz - pw); dark(-pw, mz + pw, pw, mz + pw + 0.4);
  medallion(k, 0, mz, pw, mr);
  const edge = pw + 0.4;
  for (const s of [-1, 1]) {
    const a = s < 0 ? -hx : edge, b = s < 0 ? -edge : hx;
    const fo = { ...o, row: [0.8, 1.7], col: [0.9, 2.4], v0: 0.68, pick: () => (R() < 0.07 ? 'ent_flag2' : R() < 0.2 ? 'ent_flagw' : 'ent_flag') };
    if (trench && s < 0) {
      flagField(k, a, -hz, b, trench.z0, 0, fo);
      flagField(k, a, trench.z0, trench.x0, hz, 0, fo);
      flagField(k, trench.x1, trench.z0, b, hz, 0, fo);
    } else flagField(k, a, -hz, b, hz, 0, fo);
  }
}

function medallion(k, cx, cz, half, r) {
  const R = k.R, N = 48;
  k.tf(cx, 0, cz, 0, () => {
    const sq = (a) => { const c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); return [(c / m) * half, (s / m) * half]; };
    const P0 = (rr, a) => [Math.cos(a) * rr, Math.sin(a) * rr];
    const ring = (r0, r1, n, mat, alt) => {
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU + 0.005, a1 = ((i + 1) / n) * TAU - 0.005, am = (a0 + a1) / 2;
        k.m(alt && i % 2 ? alt : mat, 0.65 + R() * 0.2);
        k.polyXZ([P0(r0 + 0.01, a0), P0(r1 - 0.01, a0), P0(r1 - 0.01, am), P0(r1 - 0.01, a1), P0(r0 + 0.01, a1), P0(r0 + 0.01, am)], 0);
      }
    };
    // spandrels of radially cut flags
    const M = 32;
    for (let i = 0; i < M; i++) {
      const a0 = (i / M) * TAU + 0.004, a1 = ((i + 1) / M) * TAU - 0.004, am = (a0 + a1) / 2;
      const mid = (a) => { const q = sq(a), p = P0(r, a); return [lerp(p[0], q[0], 0.5), lerp(p[1], q[1], 0.5)]; };
      const far = Math.hypot(...sq(am)) - r > 1.0;
      const rows = far ? [[(a) => P0(r + 0.01, a), mid], [mid, sq]] : [[(a) => P0(r + 0.01, a), sq]];
      for (const [A, B] of rows) {
        k.m('ent_flag2', 0.8 + R() * 0.2); k.jitterUV();
        k.polyXZ([A(a0), B(a0), B(am), B(a1), A(a1), A(am)], -0.001);
      }
    }
    k.uvOff = [0, 0];
    for (let i = 0; i < 4; i++) { // corner lozenges
      const a = PI / 4 + (i * PI) / 2, [x, z] = P0(r + 1.2, a);
      const L = (s) => [[x + s, z], [x, z + s], [x - s, z], [x, z - s]];
      k.m('ent_inlay', 0.6); k.polyXZ(L(0.55), 0.003);
      k.m('marble_dark'); k.polyXZ(L(0.42), 0.005);
      k.m('ent_marble_r', 0.8); k.polyXZ(L(0.2), 0.007);
    }
    ring(r - 0.3, r, 24, 'ent_inlay');
    ring(r - 0.75, r - 0.3, 32, 'marble_dark', 'ent_inlay');
    ring(r - 0.9, r - 0.75, 24, 'ent_marble_r');
    k.m('marble_dark'); k.disc(0, -0.004, 0, r - 0.9, N);
    const cols = ['ent_marble_r', 'ent_marble_g', 'ent_trim2', 'purbeck'];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU, L = i % 2 ? r * 0.5 : r - 0.95, m = L * 0.38, wd = 0.3;
      const tip = P0(L, a), y = i % 2 ? 0.0 : 0.003;
      k.m(i % 2 ? 'ent_inlay' : cols[(i / 2) % 4], 0.95); k.polyXZ([[0, 0], P0(m, a - wd), tip], y);
      k.m(i % 2 ? 'ent_trim2' : 'ent_inlay', 0.8); k.polyXZ([[0, 0], tip, P0(m, a + wd)], y);
    }
    k.m('bronze'); k.disc(0, 0.006, 0, 0.4, 24);
    k.m('ent_marble_g'); k.disc(0, 0.008, 0, 0.3, 24);
  });
}

// ------------------------------------------------------------------ ceiling
function buildCeiling(room, walls) {
  const k = room.k, hx = room.hx, hz = room.hz, H = room.h;
  const spring = 13.0, crown = 16.6, rise = crown - spring;
  const head = archHead(hx * 2, 'seg', rise, 20).map(([x, y]) => [x, y + spring]);
  const inner = offset2(head, -0.35);
  for (const z of ARCHES) {
    const T = 1.2;
    k.tf(0, 0, z, 0, () => {
      for (const s of [1, -1]) k.tf(0, 0, (s * T) / 2, s > 0 ? 0 : PI, () => {
        k.m('ent_stone2', 0.7); k.occ(0.6);
        for (let i = 0; i < head.length - 1; i++) { const a = head[i], b = head[i + 1]; k.face([a[0], a[1], 0], [b[0], b[1], 0], [b[0], H, 0], [a[0], H, 0], [0, 0, 1]); }
        k.occ(0.8); k.m('ent_trim', 0.7);
        voussoirs(k, head, 0.6, -0.05, 0.06, { size: 0.7, bevel: 0 });
        k.occ(1);
      });
      k.m('ent_trim', 0.65); k.occ(0.8);
      k.reveal(head, -T / 2, head, T / 2);
      // inner order
      k.reveal(inner, -0.3, inner, 0.3);
      band(k, inner, head, 0.3, 1); band(k, inner, head, -0.3, -1);
      k.occ(1);
    });
    for (const s of [-1, 1]) k.tf(s * hx, spring - 0.1, z, -s * PI / 2, () => {
      k.m('ent_trim', 0.8);
      k.rb(0, 0.25, 0.5, 1.7, 0.5, 1.0, 0.04, 1, 'z');
      corbel(k, 1.5, 1.1, 0.95, { n: 4 });
    });
  }
  k.m('ent_ceil'); k.occ(0.6); k.gridXZ(-hx, -hz, hx, hz, H, 4, 4, null, -1); k.occ(1);
  const edges = [-hz, ...ARCHES, hz];
  for (let i = 0; i < edges.length - 1; i++) {
    const a = edges[i], b = edges[i + 1], m = (a + b) / 2;
    k.m('ent_beam', 0.75);
    for (let x = -hx + 1.75; x < hx - 1; x += 3.5) k.rb(x, H - 0.3, m, 0.4, 0.6, b - a, 0.04, 1, 'Y');
    for (let z = a + 1.0; z < b - 0.5; z += 1.15) k.bx(0, H - 0.12, z, hx * 2, 0.24, 0.2, 'Y');
    // intermediate timber principal
    if (b - a > 5) {
      k.rb(0, H - 0.85, m, hx * 2, 0.5, 0.45, 0.04);
      for (const s of [-1, 1]) {
        k.sweep(PROF.rect(0.3, 0.3, 0.15), qbez([s * (hx - 0.15), H - 1.6, m], [s * (hx - 0.4), H - 1.1, m], [s * (hx - 2.2), H - 1.05, m], 6), { closed: true, ref: [0, 0, 1] });
      }
    }
  }
  k.m('ent_beam', 0.7);
  for (const w of walls) k.tm(w.M, () => k.rb(0, H - 0.3, 0.2, w.len, 0.6, 0.4, 0.04, 1, 'zY'));
}

// ------------------------------------------------------------------ openings dressing
function windowDress(k, e, glazing) {
  const reach = Math.max(0.3, e.win.depth - 0.4);
  k.m('ent_trim', 0.85);
  buildReveal(k, e.win, e.G, { reach });
  const G = e.G, inner = G.inner;
  k.m('ent_trim');
  k.archMould(inner, PROF.archSimple(1.1), 0);
  const hw = Math.abs(inner[0][0]) + 0.35;
  k.rb(0, inner[0][1] - 0.08, 0.08, hw * 2, 0.16, 0.24, 0.03);
  if (glazing) {
    const z = -reach + 0.05, O = G.outer;
    k.m('iron');
    for (let x = -G.w / 2 + 0.4; x < G.w / 2 - 0.1; x += 0.4) { const t = outlineTop(O, x); k.bx(x, t / 2, z, 0.025, t, 0.025); }
    for (let y = 0.45; y < G.h - 0.1; y += 0.5) { let xm = G.w / 2; while (xm > 0 && outlineTop(O, xm) < y) xm -= 0.05; k.bx(0, y, z, xm * 2, 0.03, 0.03); }
    k.m('glass'); k.poly(O, z - 0.02);
  }
}

function frontSurround(k, e) {
  const out = e.out, D = e.D, head = headOf(out), s = springOf(out);
  k.m('ent_trim');
  voussoirs(k, head, 0.55, -0.02, 0.14, { alt: 'ent_trim2', key: true, size: 0.5 });
  k.keep(() => { k.c(0.7); band(k, offset2(head, 0.55), offset2(head, 0.95), 0.04); });
  chevron(k, head, 0.62, 0.25, 0.06, 0.05, 0.4);
  k.archMould(offset2(head, 0.95), PROF.arch(0.9), 0);
  for (const sg of [-1, 1]) {
    for (let i = 0, y = 0; y < s - 0.1; i++, y += 0.5) {
      const w = i % 2 ? 0.55 : 0.85, hh = Math.min(0.48, s - y);
      k.m('ent_trim', 0.85 + k.R() * 0.15); k.rb(sg * (D.w / 2 + w / 2), y + hh / 2, 0.05, w, hh, 0.12, 0.025, 1, 'z');
    }
    k.m('ent_trim'); k.rb(sg * (D.w / 2 + 0.6), s, 0.12, 1.3, 0.2, 0.3, 0.03, 1, 'z');
  }
}

function hallSurround(k, e) {
  const out = e.out, D = e.D, head = headOf(out), s = springOf(out);
  k.m('ent_trim');
  k.archMould(out, PROF.arch(1.3), 0);
  chevron(k, head, 0.8, 0.2, 0.04, 0.04, 0.34);
  k.archMould(offset2(head, 1.05), PROF.archSimple(1.0), 0.02);
  for (const sg of [-1, 1]) {
    const x = sg * (D.w / 2 + 1.0);
    k.rb(x, 0.3, 0.2, 0.5, 0.6, 0.45, 0.03, 1, 'zy');
    shaft(k, x, 0.6, s - 0.1, 0.22, 0.14, { shaftMat: 'purbeck', rings: [0.5], seg: 12 });
    k.rb(x, s, 0.22, 0.6, 0.2, 0.5, 0.03, 1, 'z');
  }
  k.slab([[-0.22, D.h - 0.1], [0.22, D.h - 0.1], [0.32, D.h + 1.0], [-0.32, D.h + 1.0]], 0, 0.36, { bevel: 0.04 });
  k.m('gold_old'); rosette(k, 0, D.h + 0.5, 0.36, 0.2, 8);
}

/** Dim stub closing a passage whose far room is not built (isolated previews only). */
function stubBeyond(room, D) {
  const k = room.k, b = room.L([D.b.p[0], D.y, D.b.p[1]]);
  const yaw = Math.atan2(D.out[0], D.out[1]), w = D.w + 4, len = 7, h = Math.max(D.h + 2, 5);
  k.tf(b[0], b[1], b[2], yaw, () => {
    k.m('flag', 0.6); k.rectXZ(-w / 2, -0.3, w / 2, len, 0);
    k.m('ent_stone2', 0.5); k.occ(0.5);
    k.rectZY(-0.3, 0, len, h, -w / 2, 1); k.rectZY(-0.3, 0, len, h, w / 2, -1); k.rectXY(-w / 2, 0, w / 2, h, len, -1); k.rectXZ(-w / 2, -0.3, w / 2, len, h, -1);
    k.tf(0, 0, -0.05, 0, () => k.wall(-w / 2, 0, w / 2, h, [{ pts: doorOutline(D).map(([x, y]) => [x, y || -0.01]) }]));
    k.occ(1);
  });
  const P3 = (x, y, z) => [b[0] + x * Math.cos(yaw) + z * Math.sin(yaw), b[1] + y, b[2] - x * Math.sin(yaw) + z * Math.cos(yaw)];
  for (const s of [-1, 1]) { const p = P3(s * (w / 2 - 0.5), 2.6, 3.5); room.fx('torch', p[0], p[1], p[2], 0.35, 0.6, { flag: 3 }); room.fx('halo', p[0], p[1] + 0.3, p[2], 4, 4, { color: [0.12, 0.05, 0.015], flag: 3 }); }
  if (D.w > 4) { // warm glow of the hall beyond
    k.tf(b[0], b[1], b[2], yaw, () => { k.m('ent_far'); k.gridXY(-w / 2, 0, w / 2, h, len - 0.05, 8, 6, (x, y) => k.c(0.05 + 0.95 * Math.exp(-((x / 3) ** 2) - (((y - 3.5) / 2.5) ** 2))), -1); });
    for (let i = 0; i < 40; i++) { const p = P3((room.R() - 0.5) * (w - 1), 3 + room.R() * 4, 1 + room.R() * 5.5); room.fx('candle', p[0], p[1], p[2], 0.06, 0.16, { flag: 3, i: 2 }); }
  }
  const c = P3(0, 0, 1.2);
  room.col(c[0], b[1], c[2], D.w + 1, 4, 0.3, yaw);
}

/** Where a descending core channel crosses our wall. */
function channelAt(room, s) {
  const out = { drop: s.drop || 1.4, trench: s.trench, clear: 2.3, rise: 0.9, H: 3.6, slope: 0.865, apron: 0 };
  const pts = s.live ? (room.ctx.nav?.getEdge(s.id + '.0')?.points || []).map((p) => room.L(p)) : [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if ((a[2] - s.z) * (b[2] - s.z) > 0 || Math.abs(a[2] - b[2]) < 1e-3 || Math.abs(a[1] - b[1]) < 0.01) continue;
    const top = a[1] > b[1] ? a : b, t = (s.z - a[2]) / (b[2] - a[2]);
    out.drop = -(a[1] + (b[1] - a[1]) * t); out.trench = s.z - top[2]; out.slope = Math.abs((a[1] - b[1]) / (a[2] - b[2]));
    const prev = pts[top === a ? i - 1 : i + 2]; if (prev) out.apron = Math.abs(prev[2] - top[2]);
    break;
  }
  out.rise = Math.min(0.9, (s.w / 2) * 0.7);
  out.clear = Math.max(1.6, out.H - out.drop + 0.1);
  return out;
}

function kitchenGate(room, e, T, live) {
  const k = room.k, w = e.wall, hz = room.hz, s = e.s, cx = (T.x0 + T.x1) / 2;
  const g = live ? 0.03 : 0;
  k.m('ent_stone2', 0.85);
  k.rectZY(T.z0, -2.4, hz, 0, T.x0 - g, 1); k.rectZY(T.z0, -2.4, hz, 0, T.x1 + g, -1); k.rectXY(T.x0, -0.6, T.x1, 0, T.z0);
  if (s.apron > 0.1) { // stone apron over the core's threshold strip
    k.m('ent_flag2', 0.95);
    const n = 2; for (let i = 0; i < n; i++) k.rb(lerp(T.x0, T.x1, (i + 0.5) / n), -0.01, T.z0 - s.apron / 2, (T.x1 - T.x0) / n - 0.015, 0.05, s.apron + 0.05, 0.015, 1, 'y');
  }
  for (const [x, sg] of [[T.x0, -1], [T.x1, 1]]) {
    if (live) { // solid parapet wrapping the core's partial rail
      const bx = x + sg * 0.06, zc = (T.z0 + 0.2 + hz) / 2, L = hz - T.z0 - 0.2;
      k.m('ent_trim', 0.85);
      k.rb(bx, 0.52, zc, 0.5, 1.04, L, 0.02, 1, 'y');
      k.rb(bx, 1.09, zc, 0.58, 0.1, L, 0.03);
      k.rb(bx, 0.08, zc, 0.56, 0.16, L, 0.02, 1, 'y');
      k.rb(bx, 0.62, T.z0 + 0.22, 0.58, 1.24, 0.5, 0.03, 1, 'y'); k.ball(bx, 1.42, T.z0 + 0.22, 0.18, 1, 10);
      k.tf(bx + sg * 0.25, 0.25, zc + 0.15, sg * PI / 2, () => { k.m('ent_stone2', 0.7); k.rectXY(-L / 2 + 0.35, 0, L / 2 - 0.35, 0.6, 0.005); });
      room.colWall(bx, T.z0, bx, hz, -2, 1.2, 0.36);
      continue;
    }
    const bx = x + sg * 0.15;
    k.m('ent_trim', 0.9); k.rb(bx, 0.1, (T.z0 + hz) / 2, 0.3, 0.2, hz - T.z0, 0.03, 1, 'y');
    balustrade(k, [[bx, 0.2, T.z0 + 0.3], [bx, 0.2, hz - 0.1]], { h: 0.85, w: 0.26, mat: 'ent_trim', pitch: 0.3, r: 0.07, plinth: 0.1 });
    k.m('ent_trim', 0.9); k.rb(bx, 0.6, T.z0 + 0.15, 0.36, 1.2, 0.36, 0.03, 1, 'y'); k.ball(bx, 1.33, T.z0 + 0.15, 0.15, 1, 10);
    room.colWall(bx, T.z0, bx, hz, -2, 1.2, 0.3);
  }
  onWall(k, w, e.u, e.y, () => {
    const head = headOf(e.out), sp = springOf(e.out);
    k.m('ent_trim');
    voussoirs(k, head, 0.4, -0.02, 0.12, { key: true, alt: 'ent_trim2' });
    k.archMould(offset2(head, 0.4), PROF.archSimple(1.0), 0);
    for (const sg of [-1, 1]) { k.rb(sg * (e.w / 2 + 0.2), (sp + e.drop) / 2, 0.05, 0.4, sp - e.drop, 0.12, 0.02, 1, 'z'); k.rb(sg * (e.w / 2 + 0.25), sp, 0.08, 0.6, 0.16, 0.2, 0.03, 1, 'z'); }
    // hood carrying the arch back down onto the sloping vault
    k.m('ent_stone2', 0.8);
    const fall = s.slope * 0.9 + 0.1, low = head.map(([x, y]) => [x, y - fall]);
    k.reveal(head, 0, low, -0.9, { aoA: 0.8, aoB: 0.7 });
    for (const sg of [-1, 1]) k.rectZY(-0.9, 0, 0, sp, sg * (e.w / 2 + 0.01), -sg);
  });
  if (!live) {
    const len = 5.2, drop = 4.5, n = 22, hw = e.w / 2;
    k.m('ent_trim', 0.8);
    for (let i = 0; i < n; i++) { const z = T.z0 + (i * len) / n, y = (-(i + 1) * drop) / n; k.bx(cx, y - 0.15, z + len / n / 2, e.w, 0.3, len / n, 'yxX'); }
    k.rectXZ(T.x0, T.z0 + len, T.x1, T.z0 + len + 3, -drop);
    k.m('ent_stone2', 0.7); k.occ(0.7);
    for (const sg of [-1, 1]) k.rectZY(hz, -drop - 0.5, T.z0 + len + 3, 3.4, cx + sg * hw, -sg);
    k.face([T.x0, 1.6, hz + 0.8], [T.x1, 1.6, hz + 0.8], [T.x1, -drop + 3.2, T.z0 + len], [T.x0, -drop + 3.2, T.z0 + len], [0, -1, 0]);
    k.rectXZ(T.x0, T.z0 + len, T.x1, T.z0 + len + 3, -drop + 3.2, -1);
    k.rectXY(T.x0, -drop, T.x1, -drop + 3.2, T.z0 + len + 3, -1);
    k.occ(1);
    room.fx('halo', cx, -drop + 1.8, T.z0 + len + 2, 5, 5, { color: [0.25, 0.11, 0.03], flag: 3 });
    room.colliders.push(room.ctx.collision.addRamp(room.W(cx, 0, T.z0), room.W(cx, -drop, T.z0 + len), e.w, { tag: 'halls:' + room.id }));
    room.col(cx, -drop, T.z0 + len, e.w, 3, 0.3);
  }
}

function dungeonGate(room, e, live) {
  const k = room.k, w = e.wall;
  onWall(k, w, e.u, 0, () => {
    const head = headOf(e.out), sp = springOf(e.out);
    k.m('trim_dark');
    voussoirs(k, head, 0.3, -0.02, 0.12, { key: true });
    for (const sg of [-1, 1]) for (let y = 0, i = 0; y < sp - 0.05; y += 0.48, i++) { const bw = sg > 0 ? 0.2 : i % 2 ? 0.3 : 0.45, hh = Math.min(0.46, sp - y); k.rb(sg * (e.w / 2 + bw / 2), y + hh / 2, 0.05, bw, hh, 0.12, 0.02, 1, 'z'); }
    k.m('ent_iron');
    for (let x = -e.w / 2 + 0.2; x < e.w / 2 - 0.1; x += 0.25) { const t = outlineTop(e.out, x); if (t > 2.5) { k.bx(x, t - 0.14, -0.25, 0.05, 0.3, 0.05); k.cyl(x, t - 0.44, -0.25, 0, 0.035, 0.15, 4, 0); } }
    k.m('dungeon'); k.reveal(offset2(e.out, 0.02), 0, offset2(e.out, 0.02), -0.4, { aoA: 0.8, aoB: 0.7 });
    if (live) { // collar closing any gap to the core tunnel
      const O = offset2(e.out, 0.9).map(([x, y]) => [x, Math.max(0, y)]);
      band(k, e.out, O, -0.4, 1);
    }
    if (!live) {
      k.reveal(e.out, -0.4, e.out, -3, { aoA: 0.7, aoB: 0.4 });
      k.m('flag_dark'); k.rectXZ(-e.w / 2, -3, e.w / 2, 0, 0);
      k.m('black'); k.poly(e.out, -3);
    }
  });
  if (!live) { const a = wallPt(w, e.u - e.w / 2, -1.5), b = wallPt(w, e.u + e.w / 2, -1.5); room.colWall(a[0], a[1], b[0], b[1], 0, 3); const c = wallPt(w, e.u, -1); room.col(c[0], -0.5, c[1], 2.4, 0.5, 2.4); }
}

// ------------------------------------------------------------------ wall articulation
function blockers(w, y0, y1, pad = 0.1) {
  const out = [];
  for (const q of [...w.used, ...w.slots]) if (q.y1 > y0 && q.y0 < y1) out.push([q.u0 - pad, q.u1 + pad]);
  for (const h of w.holes) if (h.win && h.y1 + 0.5 > y0 && h.y0 - 0.5 < y1) out.push([h.u0 - 0.3 - pad, h.u1 + 0.3 + pad]);
  return out;
}

function articulate(room, walls, st) {
  const k = room.k, [WN, WE, WS, WW] = walls;
  for (const w of walls) k.tm(w.M, () => {
    const L = w.len / 2;
    k.m('ent_trim');
    for (const [a, b] of spans(-L, L, blockers(w, 0, 0.6, 0))) k.course(a, b, 0, PROF.plinth(1.4), 0, { caps: true });
    if (w !== WS) {
      // ashlar dado of big dressed blocks
      for (const [a, b] of spans(-L, L, blockers(w, 0, 1.6, 0.05))) {
        if (b - a < 0.6) continue;
        for (let r = 0; r < 2; r++) {
          let x = a; const y = 0.56 + r * 0.45; let first = r;
          while (x < b - 0.05) {
            let l = (first ? 0.6 : 1.0) + k.R() * 0.6; first = 0; if (b - x - l < 0.5) l = b - x;
            k.m('ent_trim', 0.62 + k.R() * 0.16); k.jitterUV();
            k.rb(x + l / 2, y + 0.225, 0.03, l - 0.015, 0.435, 0.08, 0.025, 1, 'z');
            x += l;
          }
        }
        k.uvOff = [0, 0];
        k.m('ent_trim', 0.85); k.course(a, b, 1.46, PROF.string(1.1), 0, { caps: true });
      }
      // main string course with billet
      for (const [a, b] of spans(-L, L, blockers(w, 7.95, 8.2, 0.05))) {
        k.m('ent_trim', 0.9); k.course(a, b, 7.95, PROF.cornice(0.7), 0, { caps: true });
      }
      // corbel table high up
      k.m('ent_trim', 0.75);
      for (const [a, b] of spans(-L, L, blockers(w, 15.9, 16.7, 0.1))) k.course(a, b, 16.2, PROF.string(2.0), 0, { caps: true });
    }
  });

  // giant blind arches framing each upper bay of the long walls
  const edges = [-room.hz, ...ARCHES, room.hz], bays = [];
  for (const w of [WE, WW]) k.tm(w.M, () => {
    for (let i = 0; i < edges.length - 1; i++) {
      const a = U(w, edges[i]), b = U(w, edges[i + 1]), u0 = Math.min(a, b) + 1.0, u1 = Math.max(a, b) - 1.0, c = (u0 + u1) / 2, bw = u1 - u0;
      if (bw < 3) continue;
      const y0 = 8.25, h = 7.0;
      const op = archN(bw, h, 'ell', Math.min(2.4, bw / 2), 24);
      const inBay = w.slots.filter((q) => q.u1 > u0 - 0.5 && q.u0 < u1 + 0.5 && q.y1 > y0);
      const hit = inBay.some((q) => op.some(([x, y], j) => { const n = op[j + 1] || op[j]; for (let t = 0; t <= 1; t += 0.1) { const px = c + lerp(x, n[0], t), py = y0 + lerp(y, n[1], t); if (px > q.u0 - 0.5 && px < q.u1 + 0.5 && py > q.y0 - 0.5 && py < q.y1 + 0.5) return true; } return false; }));
      if (!hit) k.tf(c, y0, 0, 0, () => {
        k.m('ent_trim', 0.85);
        if (!inBay.length) {
          k.keep(() => { k.m('ent_stone2', 0.7); k.occ(0.75); k.poly(op, 0.01); });
          const outer = offset2(op, 0.4);
          k.reveal(op, 0.22, op, 0, { aoA: 0.9, aoB: 0.6 });
          band(k, op, outer, 0.22); k.reveal(outer, 0, outer, 0.22, { out: true });
          k.archMould(offset2(headOf(op), 0.05), PROF.roll(1.8), 0.2);
        } else k.archMould(op, PROF.archSimple(1.5), 0);
        const sp = springOf(op);
        for (const s of [-1, 1]) { k.rb(s * (bw / 2 + 0.22), sp, 0.15, 0.7, 0.22, 0.36, 0.03, 1, 'z'); k.rb(s * (bw / 2 + 0.22), 0.15, 0.15, 0.65, 0.3, 0.34, 0.03, 1, 'z'); }
        if (!inBay.length) {
          const kind = (i + (w === WE ? 1 : 0)) % 2;
          if (kind === 0 || bw < 4.5) triforium(k, bw, h);
          else bays.push({ w, u: c, y: y0 + h - 1.3, bw });
        }
      });
      else {
        // an arcade above the portraits where there is room
        const top = Math.max(...inBay.map((q) => q.y1)) + 0.5;
        if (top < 13.2) { k.m('ent_trim', 0.8); k.course(u0, u1, top, PROF.string(1.2), 0, { caps: true }); blindArcade(k, u0 + 0.2, u1 - 0.2, top + 0.4, Math.min(2.4, 15.5 - top - 0.4), { kind: 'round', pitch: 1.0, depth: 0.12, shafts: true, back: 'ent_stone2', backTint: 0.5 }); }
      }
    }
  });

  // north wall: tall blind arches gathering each column of windows, and arcading over the door
  k.tm(WN.M, () => {
    const cols = [...new Set(WN.wins.map((e) => Math.round(e.u * 10) / 10))];
    for (const u of cols) {
      const top = Math.max(...WN.wins.filter((e) => Math.abs(e.u - u) < 0.5).map((e) => e.y + e.G.h));
      if (top < 13) {
        const y = top + 0.9;
        k.tf(u, y, 0, 0, () => { k.m('ent_trim', 0.85); blindArcade(k, -1.8, 1.8, 0, 3.2, { kind: 'round', pitch: 1.2, depth: 0.14, shafts: true, back: 'ent_stone2', backTint: 0.5 }); k.course(-2, 2, -0.3, PROF.string(1.4), 0, { caps: true }); });
      }
    }
    // relieving arch over the great door, framing the arms
    const op = archN(6.4, 4.9, 'ell', 2.0, 24);
    k.tf(0, 10.6, 0, 0, () => {
      k.m('ent_stone2', 0.7); k.occ(0.75); k.poly(op, 0.01); k.occ(1);
      k.m('ent_trim', 0.85);
      const outer = offset2(op, 0.4);
      k.reveal(op, 0.2, op, 0, { aoA: 0.9, aoB: 0.6 }); band(k, op, outer, 0.2); k.reveal(outer, 0, outer, 0.2, { out: true });
      k.archMould(offset2(headOf(op), 0.05), PROF.roll(1.8), 0.18);
    });
    // arcading in the remaining stretches
    const cuts = [...cols.map((u) => [u - 2.3, u + 2.3]), [-3.9, 3.9], ...WN.slots.filter((q) => q.y1 > 11.5).map((q) => [q.u0 - 0.3, q.u1 + 0.3])];
    for (const [a, b] of spans(-w2(WN), w2(WN), cuts)) if (b - a > 1.8) { k.m('ent_trim', 0.8); blindArcade(k, a + 0.1, b - 0.1, 12.4, 3.0, { kind: 'round', pitch: 1.1, depth: 0.12, shafts: true, back: 'ent_stone2', backTint: 0.5 }); }
  });

  // south wall above the galleries: arcaded upper storey
  k.tm(WS.M, () => {
    for (const s of [-1, 1]) {
      const c = s * 9.6;
      k.tf(c, st.H, 0, 0, () => {
        // three tall blind arches; the middle one holds a closed door
        [-2.5, 0, 2.5].forEach((x, i) => {
          const w = i === 1 ? 2.0 : 1.7, h = i === 1 ? 5.6 : 5.0;
          k.tf(x, 0, 0, 0, () => {
            const op = archN(w, h, 'round', 0, 16);
            k.m('ent_stone2', 0.6); k.occ(0.6); k.poly(op, 0.01); k.occ(1);
            k.m('ent_trim', 0.9);
            const outer = offset2(op, 0.25);
            k.reveal(op, 0.25, op, 0, { aoA: 0.9, aoB: 0.6 });
            band(k, op, outer, 0.25); k.reveal(outer, 0, outer, 0.25, { out: true });
            k.archMould(headOf(op), PROF.roll(1.4), 0.22);
            const sp = springOf(op);
            for (const e of [-1, 1]) shaft(k, e * (w / 2 + 0.12), 0, sp, 0.3, 0.09, { seg: 8 });
          });
        });
        k.m('ent_trim', 0.85);
        k.course(-3.9, 3.9, 6.2, PROF.cornice(1.0), 0, { caps: true });
        blindArcade(k, -3.8, 3.8, 6.8, 2.2, { kind: 'round', pitch: 1.1, depth: 0.12, shafts: true, back: 'ent_stone2', backTint: 0.55 });
      });
    }
    // blind arcading flanking the crown of the portal
    k.m('ent_trim', 0.8);
    for (const s of [-1, 1]) {
      const a = s * 3.4, b = s * 5.6;
      blindArcade(k, Math.min(a, b), Math.max(a, b), st.H + 8.3, 1.9, { kind: 'round', pitch: 1.1, depth: 0.12, shafts: true, back: 'ent_stone2', backTint: 0.5 });
    }
    k.tf(0, st.H + 9.4, 0, 0, () => {
      k.m('ent_stone2', 0.5); k.poly(circle2(0, 0, 1.0, 24), 0.01);
      k.m('ent_trim', 0.85); k.tbar(circleCW(0, 0, 1.05, 28), 0.22, 0.2, 0, { loop: true }); k.tbar(foil(0, 0, 0.92, 8, 0.25, 5), 0.1, 0.14, 0, { loop: true });
      rosette(k, 0, 0, 0.02, 0.3, 8);
    });
  });
  return bays;
}
const w2 = (w) => w.len / 2 - 0.6;

/** Twin-light blind triforium inside a giant arch. */
function triforium(k, bw, h) {
  const n = bw > 4.6 ? 3 : 2, pw = (bw - 0.5) / n, lw = pw - 0.35, lh = h - 2.6;
  for (let i = 0; i < n; i++) k.tf((i - (n - 1) / 2) * pw, 0.5, 0, 0, () => {
    const o = archN(lw, lh, 'round', 0, 14);
    k.m('ent_stone2', 0.4); k.occ(0.5); k.poly(o, 0.02); k.occ(1);
    k.m('ent_trim', 0.85);
    k.reveal(o, 0.16, o, 0.02, { aoA: 0.85, aoB: 0.5 });
    k.archMould(o, PROF.archSimple(0.8), 0.1);
    k.archMould(o, [[0.24, 0.1], [0.24, -0.1]], 0.1);
  });
  k.m('ent_trim', 0.85);
  for (let i = 0; i <= n; i++) shaft(k, (i - n / 2) * pw, 0.5, 0.5 + lh - lw / 2, 0.16, 0.1, { seg: 8 });
  k.rb(0, 0.42, 0.12, bw - 0.1, 0.16, 0.26, 0.03, 1, 'z');
  const cy = 0.5 + lh + 1.05, r = 0.6;
  k.m('ent_stone2', 0.4); k.poly(circle2(0, cy, r, 20), 0.02);
  k.m('ent_trim', 0.85); k.tbar(circleCW(0, cy, r, 24), 0.14, 0.14, 0, { loop: true }); k.tbar(foil(0, cy, r * 0.88, 6, 0.28, 5), 0.07, 0.1, 0, { loop: true });
}

// ------------------------------------------------------------------ dressing
function dress(room, W, C) {
  const { walls, slots, st, G, art, bays } = C;
  const [WN, WE, WS, WW] = walls;
  const f = room.f, d = room.d, R = room.R;

  const torch = (w, along, y, i = 26, o = {}) => {
    const u = U(w, along), off = o.off || 0, s = o.s || 1.3;
    const [wx, wz] = wallPt(w, u, 0);
    if (slotBlocked(slots, wx, y, wz, 0.3, 1.2)) return;
    let p; onWall(f, w, u, y, () => { p = cresset(f, s); }, off);
    const [x, z] = wallPt(w, u, off + p[2]);
    return flame(room, [x, y + p[1], z], { s: 1.5, dir: w.n, i, r: o.r || 11, off: 1.1, up: 0.6, size: 0.6, vol: 0.3 });
  };
  torch(WN, -6.5, 3.1, 26); torch(WN, 6.5, 3.1, 26);
  torch(WW, -10.05, 3.3, 30); torch(WW, -1.8, 3.3, 30);
  torch(WE, -8.0, 3.3, 26); torch(WE, -1.6, 3.3, 26);
  torch(WS, -12.6, 2.7, 14, { r: 8, s: 1.1 }); torch(WS, 12.7, 2.7, 14, { r: 8, s: 1.1 });
  torch(WS, -5.85, st.H + 2.8, 22, { s: 1.1 }); torch(WS, 5.85, st.H + 2.8, 22, { s: 1.1 });

  // banners
  at(f, WN, 0, 15.0, () => E.wallBanner(f, 3.4, 4.3, 'art_arms', { tail: 'v', off: 0.35, tint: 0.9 }));
  bays.forEach((b, i) => onWall(f, b.w, b.u, b.y, () => E.wallBanner(f, 2.6, 5.0, ['art_tap_red', 'art_tap_blue', 'art_tap_green'][i % 3], { tail: 'none', off: 0.3, tint: 0.7 })));
  // the four house banners over the galleries
  [['hufflepuff', -12.1], ['gryffindor', -9.6], ['slytherin', 9.6], ['ravenclaw', 12.1]].forEach(([h, x]) => at(f, WS, x, st.H + 5.9, () => E.wallBanner(f, 1.7, 4.9, 'art_banner_' + h, { off: 0.6 })));

  // tapestries on the ground floor
  at(f, WN, -12.0, 2.3, () => P.tapestry(f, 2.8, 3.6, 'art_tap_red', { tint: 0.8, rodMat: 'ent_iron' }));
  at(f, WN, 12.0, 2.3, () => P.tapestry(f, 2.8, 3.6, 'art_tap_green', { tint: 0.8, rodMat: 'ent_iron' }));
  at(f, WE, -3.4, 3.6, () => E.trophy(f, 0.8, 'art_crest_ravenclaw'));
  at(f, WE, 0.05, 3.6, () => E.trophy(f, 0.8, 'art_crest_slytherin'));
  at(f, WW, 1.0, 2.3, () => P.tapestry(f, 3.2, 3.6, 'art_tap_blue', { tint: 0.8, rodMat: 'ent_iron' }));

  // stand-in paintings and armour
  const hang = art && hanger(room, art);
  for (const s of slots) {
    if (s.live) continue;
    const yaw = Math.atan2(s.n[0], s.n[1]);
    if (s.kind === 'armour') { room.build(f, s.l[0], 0, s.l[2], yaw, standInArmour); continue; }
    hang(s.l[0], s.cy, s.l[2], yaw, s.width, s.height);
  }

  // seating
  const onW = (w, along, off, fn, r = 1) => { const [x, z] = wallPt(w, U(w, along), off); return put(room, x, z, wallYaw(w), fn, r); };
  onW(WW, -12.6, 0.45, (q) => E.settle(q, 3.0, { cushion: true }));
  onW(WW, 1.0, 0.45, (q) => E.settle(q, 3.0, { cushion: true }));
  onW(WW, 4.9, 0.08, (q) => E.stoneBench(q, 2.6));
  onW(WE, -5.9, 0.45, (q) => E.settle(q, 2.6, { cushion: true, cushionMat: 'leather_green' }));
  onW(WN, -8.67, 0.08, (q) => E.stoneBench(q, 2.4));
  onW(WN, 8.67, 0.08, (q) => E.stoneBench(q, 2.4));

  // notice board beside the foot of the stair
  {
    const x = -(G.ox + 2.9), z = st.z0 + 1.6, yaw = PI - 0.4;
    put(room, x, z, yaw, (q) => E.noticeStand(q, { w: 1.8 }), 1.3);
    const p = room.W(x, 1.7, z);
    room.item({ kind: 'prop', position: p, radius: 1.2, prompt: '阅读告示 Read notices', tags: ['notice'], actions: { use: () => { room.ctx.events.emit('audio:play', { name: 'page', position: p, volume: 0.5 }); return true; } } });
    const lx = x + Math.sin(yaw) * 1.6, lz = z + Math.cos(yaw) * 1.6;
    room.light(lx, 3.2, lz, { i: 2.5, r: 5, color: [1, 0.62, 0.32], size: 0.5, flicker: 0.06, mode: 'torch', vol: 0.1 });
  }

  // side table with candles on the east wall
  {
    const [x, z] = wallPt(WE, U(WE, -1.6), 0.5);
    put(room, x, z, -PI / 2, (q) => { E.sideTable(q, 2.4); P.bookStack(q, -0.7, 0.9, 0, 3); P.bowl(q, 0.6, 0.9, 0.05, 0.2, { mat: 'bronze' }); }, 1.2);
    room.candles(f, x, 0.9, z, 0, (q) => P.candelabra(q, 0, 0, 0, { h: 0.6, arms: 5 }), { light: 6, r: 7 });
    iGoblet(room, x - 0.1, 0.9, z + 0.3); iGoblet(room, x + 0.05, 0.9, z + 0.95, 'silver');
    iBook(room, x - 0.15, 0.9, z - 0.35);
    iVase(room, x, 0.9, z - 1.0, 1.3);
  }
  // north-west corner: table and luggage of arriving students
  {
    const [x, z] = wallPt(WN, U(WN, -12.0), 0.5);
    put(room, x, z, 0, (q) => { E.sideTable(q, 2.2); P.openBook(q, 0.2, 0.9, 0.05, { rot: 0.2 }); }, 1.2);
    room.candles(f, x - 0.6, 0.9, z, 0, (q) => P.candleCluster(q, 0, 0, 0, 4, { s: 1.4, mat: 'brass' }), { light: 5, r: 6 });
    iJug(room, x + 0.75, 0.9, z); iGoblet(room, x + 0.55, 0.9, z + 0.18);
    iChair(room, x + 1.7, z + 0.1, 0.3, 'oak_dark', '#6a1414');
  }
  put(room, 11.6, -15.2, -0.1, (q) => E.luggage(q, R), 1.3);
  put(room, 13.3, -13.9, -1.4, (q) => P.trunk(q, { color: '#3a2a22', col: true }), 0.6);
  iBook(room, 10.68, 0.52, -14.9);

  // urns
  for (const [x, z] of [[-6.05, 15.2], [5.9, 15.0]]) { f.tf(x, 0, z, 0.4, () => E.amphora(f, 1.3)); room.colCyl(x, 0, z, 0.45, 1.5); }
  // broom by the cupboard under the stair
  P.broom(d, [G.ox + 0.4, 0, 10.6], [G.ox + 0.06, 1.5, 10.75]);

  // daylight spilling in through the doors and windows
  room.light(0, 5, -13, { i: 90, r: 24, mode: 'day', size: 3, flicker: 0, vol: 0.1 });
  room.light(7, 11, -12, { i: 40, r: 18, mode: 'day', size: 2, flicker: 0, vol: 0.1 });
  dayShafts(room, [
    [[8.67, 15, -16.5], [5, 0, -2], { r: 1.2, i: 0.018 }],
    [[8.67, 9, -16.5], [6.5, 0, -7], { r: 1.0, i: 0.016 }],
    [[-8.67, 9, -16.5], [-10.5, 0, -7], { r: 1.0, i: 0.016 }],
  ]);

  for (const [x, z, yaw] of [[0, -10, 0], [-6, -4, 0.5], [6, -6, -0.5], [0, 1, PI], [-9.5, 2.5, 1.2], [8.5, 7, -1.2], [3, -3, 2.5], [-7, -11, 0.8]]) room.spawn(x, 0, z, yaw);
  room.spawn(-9, st.H, 15.1, PI); room.spawn(9, st.H, 15.1, PI);
}

function fixNav(room, st, dungeon) {
  const nav = room.ctx.nav; if (!nav) return;
  const id = (st.S?.id || 'stair_010') + '.0', e = nav.getEdge(id);
  if (e?.points?.length >= 2) {
    const pts = e.points.map((p) => p.slice());
    const i = pts.findIndex((p) => Math.abs(p[1] - (room.y + st.H)) < 0.05);
    if (i > 0) {
      const rest = pts.slice(i + 1);
      nav.reconnect(id, { points: [...pts.slice(0, i), room.W(0, st.H, st.z1), ...(rest.length ? rest : [room.W(0, st.H, st.zEnd)])], enabled: e.enabled });
    }
  }
  const g = nav.getEdge('door:great_hall_doors'), D = room.doorways?.find((q) => q.id === 'great_hall_doors');
  if (g && D) room.reroute(g.id, [[D.l[0] + 2.2, D.l[2]], [D.l[0] - 0.5, D.l[2]]]);
  for (const id of ['door_696', 'door_700', 'door_658']) {
    const q = room.doorways?.find((e) => e.id === id), ed = nav.getEdge('door:' + id);
    if (q && ed && (ed.points || []).length <= 1) room.reroute(ed.id, [[q.l[0] - q.out[0] * 1.5, q.l[2] - q.out[1] * 1.5], [q.l[0] + q.out[0] * 0.5, q.l[2] + q.out[1] * 0.5]]);
  }
  if (dungeon && !dungeon.live) {
    const de = nav.getEdge(dungeon.id + '.0');
    if (de?.points?.length) nav.reconnect(de.id, { points: [room.W(dungeon.x - 1.2, 0, dungeon.z), room.W(dungeon.x + 0.5, 0, dungeon.z), ...de.points.slice(1)], enabled: de.enabled });
  }
}

export default {
  warm: (E) => { warmGems(E).catch(() => {}); },
  builders: [{ name: 'entrance_hall', match: (r) => r.id === 'entrance_hall', opts: () => ({ look: { ...LOOK } }), build }],
  doors: entranceDoors,
};
