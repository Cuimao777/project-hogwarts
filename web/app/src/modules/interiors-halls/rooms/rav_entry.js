// Stair drum, vestibule and the eagle-knocker door.
import { PROF, TURN, v3, m4, clamp, lerp, saturate, smoothstep as ss, PI, TAU, opening, archHead, arc2, rng, noise2 } from '../kit.js';
import { addDoor, setDoor } from '../doors.js';
import { doorOutline } from '../arch.js';
import { grid, star3, wrapA } from './rav_geo.js';
import { buildEagle, buildRing, RING_PIVOT } from './rav_eagle.js';
import { RW, ceilingY } from './rav_shell.js';
import * as P from '../props.js';
import { roomOwner } from '../../../world/ownership.js';
import { withArt, artQuad, atlasUV } from './rav_art.js';

export const ENT = { RI: 2.26, RO: 2.5, VW: 1.25, T: 0.28, ZF: 3.9, VH: 4.3, DW: 1.6, DH: 2.85 };

export function entryFrame(L) {
  const st = L.st, dx = Math.cos(st.a), dz = Math.sin(st.a), yaw = Math.atan2(dx, dz);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toL = (x, z) => [st.x + x * c + z * s, st.z - x * s + z * c];
  const fromL = (x, z) => { const ex = x - st.x, ez = z - st.z; return [ex * c - ez * s, ex * s + ez * c]; };
  const { RO, VW, T, ZF } = ENT;
  // signed distance outside the footprint
  const dist = (x, z) => {
    const [u, v] = fromL(x, z);
    const dc = Math.hypot(u, v) - RO;
    const bx = Math.abs(u) - (VW + T), bz = Math.max(-v, v - (ZF + T));
    const db = Math.hypot(Math.max(bx, 0), Math.max(bz, 0)) + Math.min(Math.max(bx, bz), 0);
    return Math.min(dc, db);
  };
  return { st, dx, dz, yaw, toL, fromL, dist };
}

const RIDDLES = [
  [['先有凤凰，还是先有火焰？', 'Which came first, the phoenix or the flame?'], ['循环没有起点。', 'A circle has no beginning.']],
  [['消失的东西去了哪里？', 'Where do vanished objects go?'], ['归于虚无，也就是说，万物之中。', 'Into non-being, which is to say, everything.']],
  [['什么东西给得越多，自己拥有的也越多？', 'What grows the more of it you give away?'], ['知识。', 'Knowledge.']],
  [['我有城无屋，有山无树，有水无鱼。我是什么？', 'I have cities but no houses, mountains but no trees, water but no fish. What am I?'], ['一张地图。', 'A map.']],
];

export function buildEntrance(room, W, L, E, art = {}) {
  const k = room.k, { RI, RO, VW, T, ZF, VH, DW, DH } = ENT;
  const st = L.st, TOP = 11.6;
  const XO = VW + T, ZO = ZF + T;
  // angle in the V frame: phi measured from +Z toward +X
  const pt = (phi, r, y) => [Math.sin(phi) * r, y, Math.cos(phi) * r];
  const latheA = (phi) => PI / 2 - phi; // lathe angle for phi
  const phiIn = Math.asin(VW / RI), phiOut = Math.asin(XO / RO);
  const zIn = Math.sqrt(RI * RI - VW * VW), zOut = Math.sqrt(RO * RO - XO * XO);
  // where the drum meets the tower wall
  const dc = Math.hypot(st.x, st.z);
  const meet = (r, R = RW) => { const c = (dc * dc + r * r - R * R) / (2 * dc * r); return c >= 1 ? PI : Math.acos(clamp(c, -1, 1)); };
  const phiBackO = meet(RO);

  const VS = 2.9, VR = 1.0; // vestibule vault spring and rise
  const mouth = opening(VW * 2, VS + VR, 'ell', VR, 10);

  k.tf(st.x, 0, st.z, E.yaw, () => {
    // ---------- inner skin of the drum
    const mapI = (u, y) => { const phi = u / RI, c = Math.cos(phi), s = Math.sin(phi); return [s * RI, y, c * RI, -s, 0, -c]; };
    const mapO = (u, y) => { const phi = u / RO, c = Math.cos(phi), s = Math.sin(phi); return [s * RO, y, c * RO, s, 0, c]; };
    // upper arcade openings
    const NB = 10, bays = [];
    for (let i = 0; i < NB; i++) {
      const phi = wrapA((i / NB) * TAU);
      if (Math.abs(phi) > phiBackO - 0.42) continue;
      bays.push(phi);
    }
    const AW = 0.95, AY = 5.25, AH = 2.6;
    const arch = opening(AW, AH, 'round', 0, 6);
    const topAtPhi = (phi, r) => { const p = pt(phi, r, 0), [x, z] = E.toL(p[0], p[2]); return ceilingY(L, x, z); };
    const open = bays.filter((phi) => Math.min(topAtPhi(phi - 0.25, RO), topAtPhi(phi + 0.25, RO), topAtPhi(phi, RO)) > AY + AH + 0.6);
    // blind painted panel following the curve of the drum
    const panelOn = (phi, w, y0, h) => {
      const hw = w / 2, sp = h - hw;
      k.m('rav_paint');
      grid(k, 10, 6, (u, v, o) => {
        const x = (u * 2 - 1) * hw, top = sp + Math.sqrt(Math.max(0, hw * hw - x * x)), p = pt(phi + x / RO, RO + 0.012, y0 + v * top);
        o.x = p[0]; o.y = p[1]; o.z = p[2]; o.s = x; o.t = o.y; o.ao = 0.75 + 0.25 * Math.sin(u * PI);
      }, { face: (x, y, z) => [x, 0, z] });
      k.m('rav_trim');
      const out = opening(w, h, 'round', 0, 6).map(([x, y]) => pt(phi + x / RO, RO, y0 + y));
      k.sweep(PROF.bar(0.1, 0.07), out, { refFn: (i, p) => v3.norm([p[0], 0, p[2]]), inside: [0, 0.02] });
      const c = pt(phi, RO + 0.02, y0 + sp);
      k.m('rav_gilt'); k.tf(c[0], c[1], c[2], phi, () => star3(k, 8, hw * 0.6, 0.05, 0.4, PI / 2, 0.65));
      for (let i = 0; i < 3; i++) { const q = pt(phi + ((i % 2 ? 1 : -1) * hw * 0.4) / RO, RO + 0.02, y0 + 0.35 + i * ((sp - 0.8) / 2.5)); k.tf(q[0], q[1], q[2], phi, () => star3(k, 4, 0.08, 0.03, 0.35)); }
    };
    if (phiBackO < PI - 0.3) {
      const [bx, bz] = E.fromL(...L.at(L.stairBay.a, RW)), pb = Math.atan2(bx, bz);
      panelOn(pb, 1.3, 1.9, 1.9); panelOn(pb, 1.3, AY, 3.6);
    }
    for (const phi of bays) {
      if (Math.abs(phi) > phiOut + 0.25) panelOn(phi, 0.9, 0.85, 2.7);
      if (!open.includes(phi)) { const t = Math.min(topAtPhi(phi - 0.2, RO), topAtPhi(phi + 0.2, RO)) - AY - 0.7; if (t > 1.2) panelOn(phi, 0.8, AY, Math.min(AH, t)); }
    }
    const holesFor = (r, shift = 0) => open.map((phi) => ({ pts: arch.map(([x, y]) => [x + (phi + shift) * r, y + AY]) }));

    k.m('rav_stone', 0.92);
    const lim = PI;
    k.wall(-lim * RI, -0.6, lim * RI, TOP, [{ pts: mouth.map(([x, y]) => [x, y < 1e-3 ? -0.7 : y]) }, ...holesFor(RI)], { step: 0.5, vstep: 2.2, map: mapI, pen: (u, y) => k.occ(0.62 + 0.25 * ss(0, 3, y)) });
    // the back of the drum, glimpsed through the window behind it
    if (phiBackO < PI) { k.m('rav_stone', 0.85); k.wall(phiBackO * RO, 0, (TAU - phiBackO) * RO, TOP, [], { step: 0.5, map: mapO }); k.m('rav_stone', 0.92); }
    k.wall(-lim * RI, -4, lim * RI, -0.6, [], { step: 0.6, map: mapI, pen: () => k.occ(0.5) });

    // ---------- outer skin
    k.m('rav_stone');
    const limO = Math.min(PI, phiBackO + 0.06);
    const penO = (u, y) => { k.occ(lerp(0.65, 1, ss(0, 1, y)) * lerp(1, 0.75, ss(8, 10.5, y))); };
    k.wall(phiOut * RO, 0, limO * RO, TOP, holesFor(RO), { step: 0.4, vstep: 1.4, map: mapO, pen: penO });
    k.wall(-limO * RO, 0, -phiOut * RO, TOP, holesFor(RO), { step: 0.4, vstep: 1.4, map: mapO, pen: penO });
    k.wall(-phiOut * RO, VH - 0.1, phiOut * RO, TOP, holesFor(RO), { step: 0.4, vstep: 1.4, map: mapO, pen: penO });

    // arcade reveals, sills, balusters
    for (const phi of open) {
      k.m('rav_trim');
      const n = arch.length;
      for (let i = 0; i < n; i++) {
        const a = arch[i], b = arch[(i + 1) % n];
        const A = pt(phi + a[0] / RO, RO, a[1] + AY), B = pt(phi + b[0] / RO, RO, b[1] + AY), C = pt(phi + b[0] / RI, RI, b[1] + AY), D = pt(phi + a[0] / RI, RI, a[1] + AY);
        const mid = pt(phi, (RI + RO) / 2, AY + 1.2);
        k.face(A, B, C, D, v3.sub(mid, A));
      }
      const p = pt(phi, RO - 0.03, AY);
      k.m('rav_trim');
      k.sweep([[-0.08, -0.02], [-0.08, 0.04], [-0.03, 0.08], [0.04, 0.07], [0.08, 0.03], [0.08, -0.02]], arch.map(([x, y]) => pt(phi + (x + Math.sign(x) * 0.06) / RO, RO, y + AY + (y > 0.1 ? 0.05 : 0))), { refFn: (i, q) => v3.norm([q[0], 0, q[2]]), inside: [0, 0.02] });
      k.tf(p[0], p[1], p[2], phi, () => {
        k.m('rav_trim');
        k.rb(0, -0.05, 0.0, AW + 0.4, 0.1, 0.36, 0.02);
        k.m('rav_bronze');
        for (let i = -2; i <= 2; i++) k.turn(i * 0.18, 0, -0.08, 0.022, 0.8, [[1, 0], [0.6, 0.2], [1.3, 0.4], [0.5, 0.75], [0.9, 1]], 5);
        k.rb(0, 0.82, -0.08, AW, 0.05, 0.07, 0.015);
        k.tf(0, AH + 0.12, 0.06, 0, () => star3(k, 8, 0.13, 0.05, 0.42, PI / 2, 0.7));
      });
    }

    // ---------- mouldings around the drum
    const course = (y, prof, p0, p1, mat = 'rav_trim') => {
      k.m(mat);
      // lathe angle decreases as phi increases
      const a0 = latheA(p1), arc = p1 - p0;
      k.lathe2(0, y, 0, prof.map(([u, d]) => [RO + d, u]), { seg: Math.max(6, Math.round((arc * RO) / 0.3)), fixed: true, arc, phase: a0, crease: 40 });
    };
    const both = (y, prof, mat) => { course(y, prof, phiOut - 0.02, limO, mat); course(y, prof, -limO, -phiOut + 0.02, mat); };
    both(0, [[0, 0.1], [0.3, 0.1], [0.34, 0.06], [0.4, 0.06], [0.45, 0]]);
    course(VH - 0.35, [[0, 0], [0.05, 0.06], [0.12, 0.08], [0.2, 0.16], [0.3, 0.2], [0.38, 0.2], [0.42, 0]], -PI, PI);
    course(VH + 0.2, [[0, 0.012], [0.4, 0.012]], -PI, PI, 'rav_paint');
    course(VH + 0.6, [[0, 0], [0.03, 0.05], [0.08, 0.06], [0.12, 0]], -PI, PI);
    course(VH + 0.16, [[0, 0], [0.02, 0.03], [0.04, 0]], -PI, PI, 'rav_gilt');
    // stars on the frieze
    k.m('rav_gilt');
    for (let phi = -PI + 0.13; phi < PI; phi += TAU / 24) { const p = pt(phi, RO + 0.012, VH + 0.4); k.tf(p[0], p[1], p[2], phi, () => star3(k, 8, 0.12, 0.03, 0.4, PI / 2, 0.65)); }

    // engaged shafts between arcade bays
    for (let i = 0; i < NB; i++) {
      const phi = wrapA(((i + 0.5) / NB) * TAU);
      if (Math.abs(phi) > phiBackO - 0.12) continue;
      const top = topAtPhi(phi, RO + 0.1) + 0.3, p = pt(phi, RO + 0.02, 0);
      const y0 = Math.abs(phi) < phiOut + 0.05 ? VH : 0;
      k.m('rav_trim');
      if (y0 === 0) { k.cyl(p[0], 0.4, p[2], 0.11, 0.11, VH - 0.75, 10, 0); k.lathe2(p[0], 0, p[2], [[0.17, 0], [0.17, 0.42], [0.12, 0.52]], { seg: 10 }); }
      k.lathe2(p[0], VH + 0.72, p[2], [[0.15, 0], [0.15, 0.1], [0.1, 0.2]], { seg: 10 });
      k.m('rav_slate'); k.cyl(p[0], VH + 0.9, p[2], 0.085, 0.08, top - VH - 0.9, 10, 0);
      k.m('rav_bronze'); for (const yy of [VH + 2.2, VH + 3.6]) if (yy < top - 0.6) k.lathe2(p[0], yy, p[2], [[0.085, 0], [0.11, 0.04], [0.085, 0.08]], { seg: 10 });
    }
    // collar following the ceiling line
    {
      const N = 72, outer = [], 
      prof = [[-0.5, 0.0], [-0.42, 0.1], [-0.3, 0.14], [-0.2, 0.26], [-0.08, 0.34], [0.3, 0.36]];
      for (let i = 0; i <= N; i++) { const phi = lerp(-limO, limO, i / N); let y = 0; for (const r of [RO, RO + 0.35]) y = Math.max(y, topAtPhi(phi, r)); let lo = 99; for (const r of [RO, RO + 0.35]) lo = Math.min(lo, topAtPhi(phi, r)); outer.push([phi, lo, y]); }
      // smooth
      const sm = outer.map((q, i) => { let lo = q[1], hi = q[2]; for (let d = -3; d <= 3; d++) { const e = outer[clamp(i + d, 0, N)]; lo = Math.min(lo, e[1]); hi = Math.max(hi, e[2]); } return [q[0], lo, hi]; });
      k.m('rav_trim');
      for (let j = 0; j < prof.length - 1; j++) grid(k, N, 1, (u, v, o, i, jj) => {
        const [phi, lo, hi] = sm[i], pr = prof[j + jj], y = j + jj === prof.length - 1 ? hi + 0.3 : lo + pr[0];
        const p = pt(phi, RO + pr[1], y); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.s = phi * RO; o.t = y; o.ao = 0.8;
      }, { face: (x, y, z) => [x, -1, z] });
      // inner collar to hide the cut edge
      k.m('rav_trim', 0.8);
      grid(k, N, 1, (u, v, o, i) => { const phi = lerp(-lim, lim, u); const p = pt(phi, RI - 0.0, 0); o.x = p[0]; o.z = p[2]; o.y = v ? TOP : topAtPhi(phi, RI) - 0.6; }, { face: (x, y, z) => [-x, 0, -z] });
    }

    // ---------- vestibule interior
    k.m('rav_stone', 0.95);
    const vpen = (x, y) => k.occ(0.6 + 0.3 * ss(0, 1.2, y));
    for (const s of [-1, 1]) {
      k.tf(s * VW, 0, 0, -s * PI / 2, () => {
        // local x maps to z*s ... with yaw -PI/2 (s=1): +Z -> -X, +X -> +Z
        const a = s > 0 ? zIn - 0.05 : -ZF, b = s > 0 ? ZF : -(zIn - 0.05);
        k.gridXY(a, 0, b, VS, 0, 4, 4, vpen);
      });
    }
    k.pen();
    const door = doorOutline({ shape: 'round', w: DW, h: DH, d: {} }, 10);
    const dhole = [{ pts: door.map(([x, y]) => [x, y < 1e-3 ? -0.01 : y]) }];
    k.tf(0, 0, ZF, PI, () => {
      k.m('rav_stone', 0.95);
      k.wall(-VW, 0, VW, VS, dhole, { step: 0.5, pen: vpen });
      k.occ(0.8); k.poly(archHead(VW * 2, 'ell', VR, 10).map(([x, y]) => [x, y + VS]), 0); k.pen();
      k.m('rav_trim'); k.archMould(door, PROF.archSimple(0.7), 0);
    });
    // signpost to the dormitories, on the wall beside the rising flight
    {
      // the flight rises toward increasing angle, which is -X in this frame
      k.tf(-VW, 2.3, 2.9, PI / 2, () => {
        if (withArt(art, k, (q) => artQuad(q, art.mat('atlas'), atlasUV('dorms'), 0, 0, 0.035, 0.9, 0.21))) { k.m('rav_bronze'); k.rb(0, 0, 0.015, 0.96, 0.27, 0.03, 0.01); }
      });
    }
    // barrel vault
    const head = archHead(VW * 2, 'ell', VR, 10);
    k.m('rav_vault');
    grid(k, head.length - 1, 6, (u, v, o, i) => { const [x, y] = head[i]; o.x = x; o.y = VS + y; o.z = lerp(Math.sqrt(Math.max(0, RI * RI - x * x)) - 0.02, ZF, v); o.s = u * 3.4; o.t = o.z; o.ao = 0.75; }, { face: [0, -1, 0] });
    k.m('rav_trim');
    for (const z of [2.55, 3.25]) k.sweep(PROF.bar(0.14, 0.07), head.map(([x, y]) => [x, VS + y, z]), { refFn: (i, p) => v3.norm([-p[0], VS - p[1] - 0.3, 0]), inside: [0, 0.02] });
    for (const s of [-1, 1]) k.tf(s * VW, 0, (zIn + ZF) / 2, -s * PI / 2, () => { k.course(-(ZF - zIn) / 2, (ZF - zIn) / 2, VS - 0.12, PROF.string(0.7)); k.course(-(ZF - zIn) / 2, (ZF - zIn) / 2, 0, PROF.plinth(0.6)); });
    // floor, cut around the well
    k.m('rav_floor');
    grid(k, 16, 4, (u, v, o) => { const x = lerp(-VW - 0.02, VW + 0.02, u), z0 = Math.sqrt(Math.max(0, (st.r - 0.04) ** 2 - x * x)); o.x = x; o.y = 0.018; o.z = lerp(z0, ZO + 0.05, v); o.s = o.x; o.t = o.z; o.ao = 0.65 + 0.35 * ss(0, 0.5, VW - Math.abs(x)); }, { face: [0, 1, 0] });
    k.m('rav_trim'); k.rb(0, 0.012, ZF + T / 2, DW + 0.1, 0.03, T + 0.16, 0.01);

    // ---------- vestibule exterior
    k.m('rav_trim');
    k.reveal(door, ZF, door, ZO, { aoA: 0.85, aoB: 0.95 });
    k.m('rav_stone');
    k.wall(-XO, 0, XO, VH, dhole, { z: ZO, step: 0.6, pen: (x, y) => k.occ(lerp(0.7, 1, ss(0, 1, y))) });
    for (const s of [-1, 1]) k.tf(s * XO, 0, 0, (s * PI) / 2, () => {
      // yaw +PI/2: +Z -> +X, +X -> -Z
      const a = s > 0 ? -ZO : zOut - 0.05, b = s > 0 ? -(zOut - 0.05) : ZO;
      k.m('rav_stone'); k.gridXY(a, 0, b, VH, 0, 3, 4, (x, y) => k.occ(lerp(0.7, 1, ss(0, 1, y)))); k.pen();
      // blind panel
      const m = (a + b) / 2 + s * 0.05, pw = Math.min(1.3, b - a - 0.7);
      const pan = opening(pw, 2.7, 'round', 0, 8).map(([x, y]) => [x + m, y + 0.75]);
      k.m('rav_paint'); k.poly(pan, 0.01);
      k.m('rav_trim'); k.archMould(pan, PROF.archSimple(0.5), 0); k.rb(m, 0.72, 0.05, pw + 0.36, 0.1, 0.14, 0.02);
      k.m('rav_gilt'); k.tf(m, 0.75 + 2.7 - pw / 2, 0.012, 0, () => { star3(k, 8, pw * 0.36, 0.05, 0.38, PI / 2, 0.65); k.tbar(arc2(0, 0, pw * 0.4, 0, -TAU, 32).slice(0, 32), 0.025, 0.02, 0, { loop: true }); });
      for (let i = 0; i < 3; i++) k.tf(m + (i - 1) * pw * 0.28, 1.25 + (i % 2) * 0.35, 0.012, 0, () => star3(k, 4, 0.09, 0.03, 0.35));
    });
    // entablature wrapping the vestibule
    const wrapPath = [[-XO, 0, zOut - 0.1], [-XO, 0, ZO], [XO, 0, ZO], [XO, 0, zOut - 0.1]];
    // travelling -X side toward +Z: right of travel (S = T x up = (0,0,1)x(0,1,0) = -X) is outward => side +1
    k.m('rav_trim');
    k.courseAlong(wrapPath.map(([x, , z]) => [x, VH - 0.35, z]), [[0, 0], [0.05, 0.06], [0.12, 0.08], [0.2, 0.16], [0.3, 0.2], [0.38, 0.2], [0.42, 0.0]], { side: 1 });
    for (const s of [-1, 1]) {
      const pth = s < 0 ? [[-XO, 0, zOut - 0.1], [-XO, 0, ZO], [-DW / 2 - 0.3, 0, ZO]] : [[DW / 2 + 0.3, 0, ZO], [XO, 0, ZO], [XO, 0, zOut - 0.1]];
      k.courseAlong(pth, [[0, 0.1], [0.3, 0.1], [0.34, 0.06], [0.4, 0.06], [0.45, 0]], { side: 1, caps: true });
    }
    // roof slab and a low curved crown
    k.m('rav_trim'); k.rectXZ(-XO, 1.5, XO, ZO, VH + 0.07);
    grid(k, 20, 4, (u, v, o) => { const x = lerp(-XO + 0.1, XO - 0.1, u), q = x / (XO - 0.1); o.x = x; o.y = VH + 0.07 + 0.45 * Math.sqrt(Math.max(0, 1 - q * q)); o.z = lerp(1.9, ZO - 0.15, v); o.s = x; o.t = o.z; }, { face: [0, 1, 0] });
    k.m('rav_paint');
    k.poly(arc2(0, VH + 0.07, XO - 0.1, 0, PI, 20, 0.45), ZO - 0.15);
    k.m('rav_trim'); k.tbar(arc2(0, VH + 0.07, XO - 0.1, PI, 0, 20, 0.45), 0.1, 0.08, ZO - 0.17);

    // portal on the room side
    k.tf(0, 0, ZO, 0, () => {
      k.m('rav_trim');
      k.archMould(door, PROF.arch(0.5), 0);
      k.m('rav_gilt'); k.mould(door, [[0.3, 0], [0.31, 0.03], [0.34, 0.03], [0.35, 0]], 0, { inside: [0.32, -0.1] });
      for (const s of [-1, 1]) {
        const x = s * (XO - 0.2);
        k.m('rav_trim'); k.blk(x, 0, 0.16, 0.36, 0.5, 0.36, 0.02);
        k.lathe2(x, 0.5, 0.16, [[0.16, 0], [0.16, 0.05], [0.13, 0.1], [0.14, 0.14], [0.11, 0.2]], { seg: 14 });
        k.m('rav_slate'); k.cyl(x, 0.7, 0.16, 0.11, 0.1, VH - 0.35 - 0.7 - 0.3, 14, 0);
        k.m('rav_bronze'); k.lathe2(x, VH - 0.65, 0.16, [[0.1, 0], [0.12, 0.03], [0.105, 0.07], [0.13, 0.18], [0.17, 0.24], [0.17, 0.3], [0, 0.3]], { seg: 14 });
        k.m('rav_trim'); k.rb(x, VH - 0.15, 0.2, 0.44, 0.4, 0.44, 0.03);
        k.turn(x, VH + 0.07, 0.12, 0.1, 0.55, TURN.finial, 10);
      }
      // crest medallion over the door
      const my = DH + 0.62;
      k.m('rav_paint'); k.poly(arc2(0, my, 0.36, 0, TAU, 32).slice(0, 32), 0.02);
      k.m('rav_bronze'); k.tf(0, my, 0.03, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.37, 0.04, 36, 6));
      k.tf(0, my - 0.02, 0.02, 0, () => buildEagle(k, { res: 0.5, plate: false, ring: false, mat: 'rav_bronze' }), 0.95);
    });
  });

  // ---------- colliders
  const W2 = (x, z) => E.toL(x, z);
  const wall = (a, b, t = 0.3, h = 4) => { const p = W2(...a), q = W2(...b); room.colWall(p[0], p[1], q[0], q[1], 0, h, t); };
  const rm = (RI + RO) / 2, pm = Math.asin((VW + T / 2) / rm), nseg = 18;
  for (let i = 0; i < nseg; i++) { const a0 = lerp(pm, TAU - pm, i / nseg), a1 = lerp(pm, TAU - pm, (i + 1) / nseg); wall([Math.sin(a0) * rm, Math.cos(a0) * rm], [Math.sin(a1) * rm, Math.cos(a1) * rm], 0.26); }
  for (const s of [-1, 1]) { wall([s * (VW + T / 2), zIn], [s * (VW + T / 2), ZO], T); wall([s * (DW / 2), ZF + T / 2], [s * XO, ZF + T / 2], T); }
  { const [x, z] = W2(0, (st.r + ZO) / 2 + 0.2); room.col(x, -0.5, z, VW * 2 + 0.4, 0.5, ZO - st.r + 0.6, E.yaw); }
  room.reserve(st.x, st.z, RO + 0.3);
  for (const z of [2.6, 3.6, 4.6, 5.4]) { const [x, zz] = W2(0, z); room.reserve(x, zz, 1.7); }

  // ---------- vestibule light
  const [lx, lz] = W2(0, 3.0);
  room.build(room.f, lx, 3.35, lz, E.yaw, (q) => P.lantern(q, 0, 0, 0, { round: true, mat: 'rav_bronze', s: 0.9, drop: 0.55, color: [1, 0.72, 0.42], haloK: 0.06 }));
  room.light(lx, 3.0, lz, { i: 3.6, r: 6.5, color: [1, 0.66, 0.38], mode: 'torch', size: 0.2, flicker: 0.03, vol: 0.2 });

  buildHelix(room, L, E);
  buildDoor(room, W, L, E);
  return { phiOut, phiBackO, pt };
}

/**
 * Spiral flights matching the core helix. The core module leaves flights between halls rooms undrawn, and the
 * neighbouring dormitories' own copy is culled from down here, so we always draw ours a hair proud of theirs.
 */
function buildHelix(room, L, E) {
  const k = room.k, st = L.st, r0 = 0.3, r1 = st.r, rm = (r0 + r1) / 2, RO = ENT.RI + 0.02, R = rng('ravhelix');
  const P3 = (a, r, y) => [st.x + Math.cos(a) * r, y, st.z + Math.sin(a) * r];
  const sector = (a0, a1, y, th, m = 2, under = false) => {
    for (let i = 0; i < m; i++) {
      const p = lerp(a0, a1, i / m), q = lerp(a0, a1, (i + 1) / m);
      k.face(P3(p, r0 - 0.06, y), P3(p, RO, y), P3(q, RO, y), P3(q, r0 - 0.06, y), [0, 1, 0]);
      if (under) k.face(P3(p, r0 - 0.06, y - th), P3(p, RO, y - th), P3(q, RO, y - th), P3(q, r0 - 0.06, y - th), [0, -1, 0]);
    }
    k.keep(() => { k.occ(0.75); k.face(P3(a0, r0 - 0.06, y - th), P3(a0, RO, y - th), P3(a0, RO, y), P3(a0, r0 - 0.06, y), [Math.sin(a0), 0, -Math.cos(a0)]); });
  };
  const flights = [];
  for (const f of st.flights || []) {
    const [sid, idx] = f.id.split('.'), fl = room.ctx.plan.stairs.find((q) => q.id === sid)?.flights[+idx];
    if (!fl) continue;
    const other = fl.a === room.id ? fl.b : fl.a;
    if (st.live && roomOwner(other) !== 'halls') continue;
    const rise = Math.abs(fl.to[1] - fl.from[1]);
    flights.push({ y0: f.up ? 0 : -rise, rise, up: f.up });
  }
  if (!st.flights?.length) flights.push({ y0: -6, rise: 6, up: false }, { y0: 0, rise: 12, up: true });
  const e = 0.012, ea = 0.006;
  for (const { y0, rise, up } of flights) {
    const need = rise / 0.6 + 2;
    let sw = Math.max(0, Math.round(need / rm / TAU)) * TAU;
    while ((sw * rm - 2) * 0.95 < rise) sw += TAU;
    const f0 = Math.min(0.2, 1 / (sw * rm)), n = Math.round(rise / 0.19), span = 1 - 2 * f0, dt = span / n, dy = rise / n;
    const Y = (t) => y0 + rise * saturate((t - f0) / span);
    // only the upper part of the descending flight is ever seen
    const tMin = up ? f0 : Math.max(f0, f0 + span * (1 - 3.6 / rise));
    for (let i = 0; i < n; i++) {
      const t = f0 + i * dt; if (t < tMin - dt) continue;
      const a0 = st.a + t * sw, a1 = a0 + dt * sw, y = y0 + (i + 1) * dy - dy * 0.4 + e;
      k.m('rav_trim', 0.78 + R() * 0.16);
      sector(a0 - ea, a1 + 0.01, y, dy + 0.16, 2);
      // runner
      k.m('cloth', [0.035, 0.05, 0.11]);
      const q0 = 0.8, q1 = 1.7, am = (a0 + a1) / 2, b0 = a0 - ea - 0.006;
      for (const [p, q] of [[b0, am], [am, a1]]) k.face(P3(p, q0, y + 0.006), P3(p, q1, y + 0.006), P3(q, q1, y + 0.006), P3(q, q0, y + 0.006), [0, 1, 0]);
      k.face(P3(b0, q0, y - dy), P3(b0, q1, y - dy), P3(b0, q1, y + 0.006), P3(b0, q0, y + 0.006), [Math.sin(b0), 0, -Math.cos(b0)]);
    }
    k.m('rav_trim', 0.85);
    if (up) { sector(st.a - 0.02, st.a + f0 * sw + 0.01, y0 + e, 0.33, 4, true); sector(st.a + (1 - f0) * sw - ea, st.a + sw + 0.02, y0 + rise + e * 0.5, 0.33, 4, true); }
    else sector(st.a + (1 - f0) * sw - ea, st.a + sw + 0.02, y0 + rise + e, 0.33, 4, true);
    k.m('rav_trim', 0.75);
    const N = Math.ceil((sw * (1 - f0 - tMin)) / 0.3);
    grid(k, N, 1, (u, v, o) => { const t = lerp(tMin, 1 - f0, u), p = P3(st.a + t * sw, lerp(r0 - 0.05, RO, v), Y(t) - 0.43); o.x = p[0]; o.y = p[1]; o.z = p[2]; o.s = t * sw * 1.2; o.t = v * 2; o.ao = 0.7; }, { face: [0, -1, 0] });
    k.m('rav_trim', 0.88);
    const yb = up ? y0 : y0 + rise - 4;
    k.cyl(st.x, yb, st.z, r0 + 0.012, r0 + 0.012, y0 + rise - yb, 16, 0);
    k.m('rav_bronze');
    const M = Math.ceil((sw * (1 - f0 - tMin)) / 0.25), rail = [];
    for (let i = 0; i <= M; i++) { const t = lerp(tMin, 1 - f0, i / M); rail.push(P3(st.a + t * sw, r1 + 0.04, Y(t) + 0.95)); }
    k.pipe(rail, 0.03, 6, { caps: true });
    for (let i = 2; i < M; i += 6) { const t = lerp(tMin, 1 - f0, i / M), a = st.a + t * sw; k.rod(P3(a, r1 + 0.04, Y(t) + 0.95), P3(a, RO, Y(t) + 0.88), 0.012, 4); }
    if (!up) { k.m('black'); k.disc(st.x, -3.9, st.z, RO, 16); }
  }
  if (!st.live) {
    // walkable landing while there is no real stair
    const [x, z] = E.toL(0, 1.5); room.col(x, -0.3, z, 2.0, 0.3, 1.6, E.yaw);
    room.colCyl(st.x, 0, st.z, r0 - 0.05, 4);
  }
}

function doorLeaf(k, poly, w, h) {
  const t = 0.09, R = k.R;
  const topAt = (x) => { const q = x - w / 2; return h - w / 2 + Math.sqrt(Math.max(0, (w / 2) ** 2 - q * q)); };
  k.m('rav_door', 0.55);
  k.slab(poly, -t / 2 + 0.015, t / 2 - 0.015, { back: true });
  // plain vertical boards of uneven width
  const ws = [0.21, 0.25, 0.22, 0.24, 0.2, 0.26, 0.22], sum = ws.reduce((a, b) => a + b);
  for (const s of [1, -1]) k.tf(0, 0, 0, s > 0 ? 0 : PI, () => {
    let x = 0;
    for (const bw0 of ws) {
      const bw = (bw0 / sum) * w, a = x + 0.004, b = x + bw - 0.004; x += bw;
      const tone = 0.78 + R() * 0.22, dz = t / 2 + R() * 0.006, uo = R() * 5, vo = R() * 5;
      k.m('rav_door', [tone, tone * 0.97, tone * 0.93]);
      const cols = [0, 0.06, 0.5, 0.94, 1];
      grid(k, 4, 10, (u, v, o, i) => {
        const xx = lerp(a, b, cols[i]), top = topAt(xx) - 0.008, y = lerp(0.015, top, v);
        o.x = xx * s; o.y = y; o.z = dz - (i === 0 || i === 4 ? 0.012 : 0) + 0.002 * noise2(xx * 9, y * 2, 5);
        o.s = xx + uo; o.t = y + vo;
        o.ao = i === 0 || i === 4 ? 0.6 : 1;
        o.dirt = 0.55 * (1 - ss(0, 0.7, y)) + 0.25 * ss(2.2, 2.9, y) + 0.12 * (0.5 + 0.5 * noise2(xx * 3, y * 1.5, 9));
        o.wear = 0.35 * Math.exp(-(((xx - w / 2) / 0.4) ** 2 + ((y - 1.3) / 0.4) ** 2));
      }, { face: [0, 0, 1] });
      // a few old pegs
      k.m('oak_dark', 0.7);
      for (const y of [0.45, 2.0]) k.tf(((a + b) / 2) * s, y + R.range(-0.02, 0.02), dz, [PI / 2, 0, 0], () => k.cyl(0, -0.005, 0, 0.012, 0.011, 0.009, 6));
    }
  });
  // ledges on the room side only
  k.m('rav_door', 0.8);
  for (const y of [0.45, 2.0]) k.rb(w / 2, y, t / 2 + 0.015, w - 0.16, 0.16, 0.035, 0.012);
  k.bar([0.25, 0.55, t / 2 + 0.012], [w - 0.25, 1.9, t / 2 + 0.012], 0.13, 0.03, { ref: [0, 0, 1] });
}

function buildDoor(room, W, L, E) {
  const { ZF, T, DW, DH } = ENT, ctx = room.ctx;
  const [x, z] = E.toL(0, ZF + T - 0.07);
  const pos = room.W(x, 0, z), dir = room.Wd(E.dx, E.dz);
  const KY = 1.6, KS = 1.12, face = -0.052;
  const S = { knock: -1, queue: [], idle: 0, wait: 0, asked: false, riddle: 0, hold: false, poll: 0, npc: false, auto: false };
  const kpos = room.W(x, KY, z);
  const say = (t, secs = 4) => { try { if (!ctx.isCapture) ctx.services.get('gameplay')?.subtitle?.(t, secs); } catch (e) { /* optional */ } };
  const snd = (name, volume = 0.7) => ctx.events.emit('audio:play', { name, position: kpos, volume });
  const later = (d, f) => S.queue.push({ d, f });
  // the walker's eye when someone is on foot (the camera may trail behind in third person), else the camera
  const eye = [0, 0, 0];
  const who = () => {
    const g = ctx.services.get('gameplay'), pl = g?.player;
    if (pl && g.mode === 'explore' && pl.position) { eye[0] = pl.position[0]; eye[1] = pl.position[1] + 1.6; eye[2] = pl.position[2]; return eye; }
    return ctx.camera.position;
  };
  let prompt = null;

  const knock = (rec, src, withRiddle = true) => {
    if (S.busy) { if (src === 'rav') S.hurry = true; return true; }
    S.busy = true; S.knock = 0; S.hurry = false;
    snd('knock', 0.8);
    const R = RIDDLES[S.riddle % RIDDLES.length];
    if (ctx.clock.frozen || src === 'instant') { S.busy = false; S.knock = -1; return setDoor(W, rec.id, true, src); }
    let t = 0.9;
    if (withRiddle) {
      if (!S.asked) { later(0.4, () => { snd('magic_chime', 0.35); say(R[0], 3); }); t = 2.4; }
      later(t, () => say(R[1], 3)); t += 0.8;
    }
    later(t, () => { S.busy = false; S.riddle++; S.asked = false; snd('magic_chime', 0.3); setDoor(W, rec.id, true, src); });
    return true;
  };

  addDoor(W, room, {
    id: 'ravenclaw_door', secret: 'riddle', pos, dir, w: DW, h: DH, shape: 'round', speed: 0.9,
    prompt: '敲门 Knock', itemPos: room.W(x, 1.5, z),
    onUse: (rec) => { if (!rec.open) snd('knock', 0.8); },
    onChange: (rec, open, src) => {
      S.auto = open && (src === 'auto' || src === 'npc' || src === 'rav');
      S.idle = 0; S.wait = 0;
      if (!open) { rec.state.locked = true; S.hold = src !== 'auto'; S.asked = false; }
      else { S.hold = false; if (S.busy) { S.queue = []; S.busy = false; S.asked = false; S.riddle++; } }
      if (prompt && rec.item) rec.item.prompt = prompt;
    },
    custom: ({ addLeaf, out, hw }) => {
      const hinge = -hw;
      const poly = out.map(([px, py]) => [px * 0.995 - hinge, Math.max(0.012, py * 0.997)]);
      const ang = -1.72;
      const M = m4.compose([hinge, 0, 0], 0);
      const leafM = (e) => m4.compose([hinge, 0, 0], ang * e, 1, M);
      addLeaf((k) => {
        doorLeaf(k, poly, hw * 2, DH);
        k.tf(hw, KY, face, PI, () => {
          buildEagle(k, { mat: 'rav_knock', ring: false });
          // strike plate
          k.m('rav_knock');
          k.tf(0, RING_PIVOT[1] - 0.17, 0, [PI / 2, 0, 0], () => k.lathe2(0, 0, 0, [[0.045, 0], [0.045, 0.008], [0.03, 0.016], [0.018, 0.03], [0, 0.034]], { seg: 16 }));
        }, KS);
      }, [hinge, 0, 0], { fn: leafM });
      const base = m4.multiply(m4.compose([hw, KY, face], PI, KS), m4.compose(RING_PIVOT));
      const R2 = m4.create(), R3 = m4.create();
      addLeaf((k) => buildRing(k, [0, 0, 0], { mat: 'rav_knock' }), [hinge, 0, 0], {
        fn: (e) => {
          let a = 0;
          if (S.knock >= 0) { const ph = (S.knock % 0.28) / 0.28; a = S.knock < 0.84 ? Math.sin(ph * PI) * 0.55 : 0; }
          return m4.multiply(leafM(e), m4.multiply(base, m4.compose([0, 0, 0], [-a, 0, 0], 1, R2), R3), m4.create());
        },
      });
    },
  });

  W.after.push(() => {
    const rec = W.doors.get('ravenclaw_door'); if (!rec || !rec.item) return;
    const sideOf = (p) => { const l = room.L(p); return E.fromL(l[0], l[2]); };
    const A = rec.item.actions;
    const use = (c = {}) => {
      if (rec.open) return setDoor(W, rec.id, false, c.source);
      const p = c.position || ctx.camera.position, [, v] = sideOf(p);
      if (c.spell || (c.source && c.source !== 'player')) { snd('knock', 0.6); return setDoor(W, rec.id, true, c.source); }
      if (v > ZF + T) return setDoor(W, rec.id, true, 'rav');
      return knock(rec, 'rav');
    };
    A.use = use; A.open = (c) => (rec.open ? true : use(c)); A.knock = use;
    A.unlock = (c = {}) => { snd('knock', 0.6); rec.locked = false; return setDoor(W, rec.id, true, c.source); };
    prompt = rec.item.prompt = () => (rec.open ? ['关门', 'Close'] : sideOf(who())[1] > ZF + T ? ['开门', 'Open'] : ['敲门', 'Knock']);
    rec.state.locked = true;

    room.updaters.push((dt) => {
      if (dt <= 0) return;
      if (S.knock >= 0) { S.knock += dt; if (S.knock > 0.9) S.knock = -1; rec.place(rec.t); }
      if (S.queue.length) { const q = S.queue; S.queue = []; for (const e of q) { e.d -= S.hurry ? dt * 4 : dt; if (e.d <= 0) e.f(); else S.queue.push(e); } }
      if (!W.autoDoors) return;
      const l = room.L(who()), [u, v] = E.fromL(l[0], l[2]);
      const lvl = l[1] > 0.3 && l[1] < 3.2;
      const inVest = lvl && Math.abs(u) < ENT.VW + 0.1 && v > 1.2 && v < ZF + T;
      const dRoom = Math.hypot(u, v - (ZF + T));
      const atRoom = lvl && v >= ZF + T && dRoom < 2.3;
      S.poll -= dt;
      if (S.poll <= 0) {
        S.poll = 0.3; S.npc = false;
        const N = ctx.services.get('npcs');
        if (N && typeof N.query === 'function' && room.dist < 40) {
          try {
            for (const n of N.query([pos[0], pos[1] + 0.5, pos[2]], 3.2, { moving: true }) || []) {
              const p = n.position || n; if (!p || Math.abs(p[1] - pos[1]) > 1.5) continue;
              S.npc = true; break;
            }
          } catch (e) { /* optional */ }
        }
      }
      const near = inVest || atRoom || S.npc || (lvl && dRoom < 3.5);
      if (!rec.open) {
        if (S.hold) { if (!(inVest || atRoom)) S.hold = false; else if (!S.npc) return; }
        if (S.busy) return;
        if (S.npc) { setDoor(W, rec.id, true, 'npc'); return; }
        if (atRoom) { setDoor(W, rec.id, true, 'auto'); return; }
        if (inVest) {
          S.wait += dt;
          if (!S.asked && S.wait > 0.3) { S.asked = true; snd('magic_chime', 0.3); say(RIDDLES[S.riddle % RIDDLES.length][0], 4); }
          if (S.wait > 3.5 || (v > ZF - 0.8 && S.wait > 1.0)) knock(rec, 'auto');
        } else { S.wait = 0; if (dRoom > 6) S.asked = false; }
      } else if (S.auto) {
        S.idle = near ? 0 : S.idle + dt;
        if (S.idle > 5) setDoor(W, rec.id, false, 'auto');
      }
    });
  });
}
