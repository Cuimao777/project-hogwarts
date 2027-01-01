// Slytherin common room: shell, rib vault, window embrasures, doorways.
import { PROF, v3, v2, wallM, opening, offset2, outlineTop, qbez, arc2, circle2, foil, lerp, clamp, saturate, smoothstep, PI, TAU, noise2 } from '../kit.js';
import { doorOutline, capital, columnBase, corbel } from '../arch.js';
import { M, serpent, serpentHead, serpentRelief, skull, block, masonry, voussoirs, rosette, frame, resample, cached } from './sly_geo.js';

// ---- layout constants (room-local metres) ----
export const BAY = 6.5, BAYS = [-13, -6.5, 0, 6.5, 13], PIERS = [-9.75, -3.25, 3.25, 9.75];
export const XW = 16.25;          // inner face of the end walls
export const ZN = -7.2, ZS = 7.0; // inner faces of the long walls
export const ZC = (ZN + ZS) / 2, HZ = (ZS - ZN) / 2;
export const SPRING = 2.7, CROWN = 5.42, RISE = CROWN - SPRING;
export const GLASS_Z = 9.0;       // plane of our glazing
export const FIRE_Z = 1.3;

// depressed, faintly pointed profile: t 0 (spring) .. 1 (crown)
const PC = 0.18, PR = 1 + PC, PT = Math.sqrt(PR * PR - PC * PC);
export const prof = (t) => { t = clamp(t, 0, 1); const x = 1 - t + PC; const a = Math.sqrt(Math.max(0, PR * PR - x * x)) / PT; const b = Math.pow(1 - Math.pow(1 - t, 2.6), 1 / 2.6); return lerp(a, b, 0.55); };

export const bayOf = (x) => clamp(Math.round(x / BAY), -2, 2) * BAY;
const DOME = 0.06;
/** Height of the vault soffit. */
export function vaultY(x, z) {
  const u = Math.abs(x - bayOf(x)) / (BAY / 2), v = Math.abs(z - ZC) / HZ;
  const a = prof(1 - u), b = prof(1 - v);
  return SPRING + (RISE - DOME) * Math.max(a, b) + DOME * Math.min(a, b);
}
const wallArch = (s) => SPRING + (RISE - DOME) * prof(1 - Math.abs(s)); // s in -1..1

// window geometry
export const WIN = { w: 3.6, h: 3.8, sill: 1.0 };
const winOut = (g = 0, n = 14, drop = 0) => { const o = opening(WIN.w + 2 * g, WIN.h + g, 'round', 0, n); return o.map(([x, y]) => [x, y < 1e-4 ? -drop : y]); };
export const winOutline = winOut;
const SPLAY = 0.3, SPLAY_T = 0.0;
export const SEAT_Y = 0.4, SEAT_BACK = 7.72;

// ------------------------------------------------------------------ walls
/** Wall frames: local x along the wall, +z into the room. */
export const WALLS = {
  n: { c: [0, ZN], n: [0, 1], len: XW * 2 }, s: { c: [0, ZS], n: [0, -1], len: XW * 2 },
  e: { c: [XW, ZC], n: [-1, 0], len: HZ * 2 }, w: { c: [-XW, ZC], n: [1, 0], len: HZ * 2 },
};
for (const [id, w] of Object.entries(WALLS)) {
  w.id = id; w.t = [w.n[1], -w.n[0]]; w.M = wallM([w.c[0], 0, w.c[1]], w.n[0], w.n[1]); w.yaw = Math.atan2(w.n[0], w.n[1]);
  w.u = (x, z) => (x - w.c[0]) * w.t[0] + (z - w.c[1]) * w.t[1];
  w.at = (u, off = 0) => [w.c[0] + w.t[0] * u + w.n[0] * off, w.c[1] + w.t[1] * u + w.n[1] * off];
  w.top = (u) => { const [x, z] = w.at(u); return id === 'n' || id === 's' ? wallArch((x - bayOf(clamp(x, -XW + 1e-3, XW - 1e-3))) / (BAY / 2)) : wallArch((z - ZC) / HZ); };
}

/** Signed-ish test: does rectangle overlap an arched opening {u, hw, y0, top(dx)}? */
function makeCutter(holes, topFn) {
  return (a, y0, b, y1) => {
    let out = [[a, b, y0, y1]];
    for (const h of holes) {
      const next = [];
      for (const r of out) {
        const [ra, rb, r0, r1] = r, ha = h.u - h.hw, hb = h.u + h.hw;
        if (rb <= ha || ra >= hb || r1 <= h.y0 || r0 >= h.y1) { next.push(r); continue; }
        // does it actually touch the arch?
        let hit = false;
        for (let i = 0; i <= 6; i++) { const x = lerp(Math.max(ra, ha), Math.min(rb, hb), i / 6); if (r0 < h.top(x - h.u)) { hit = true; break; } }
        if (ra < h.u && rb > h.u && r0 < h.y1) hit = true;
        if (!hit) { next.push(r); continue; }
        if (ra < ha) next.push([ra, ha, r0, r1]);
        if (rb > hb) next.push([hb, rb, r0, r1]);
        const ia = Math.max(ra, ha), ib = Math.min(rb, hb);
        if (r0 < h.y0 - 0.1) next.push([ia, ib, r0, h.y0]);
        const tp = Math.max(h.top(ia - h.u), h.top(ib - h.u), ia < h.u && ib > h.u ? h.y1 : -1);
        if (r1 > tp + 0.12) next.push([ia, ib, Math.max(r0, tp), r1]);
      }
      out = next;
    }
    return out.map(([ra, rb, r0, r1]) => {
      // trim against the vault line
      let ta = topFn(ra), tb = topFn(rb);
      if (Math.min(ta, tb) >= r1) return [ra, rb, r0, r1];
      const need = r0 + 0.14;
      if (ta < need && tb < need) { if (topFn((ra + rb) / 2) < need) return null; }
      let A = ra, B = rb;
      for (let i = 0; i < 8 && topFn(A) < need && A < B; i++) A += (rb - ra) / 10;
      for (let i = 0; i < 8 && topFn(B) < need && B > A; i++) B -= (rb - ra) / 10;
      return [A, B, r0, Math.min(r1, Math.min(topFn(A), topFn(B)) + 0.02)];
    }).filter(Boolean);
  };
}
const archHole = (u, y0, out, pad = 0) => {
  const o = pad ? offset2(out, pad) : out; let hw = 0, y1 = 0; for (const p of o) { hw = Math.max(hw, Math.abs(p[0])); y1 = Math.max(y1, p[1]); }
  return { u, hw, y0: y0 <= 0.01 ? -1 : y0, y1: y0 + y1, top: (dx) => { const t = outlineTop(o, clamp(dx, -hw + 1e-3, hw - 1e-3)); return y0 + (isFinite(t) ? t : 0); } };
};

export function buildShell(room, W, o = {}) {
  const k = room.k;
  const S = { holes: { n: [], s: [], e: [], w: [] }, cuts: { n: [], s: [], e: [], w: [] }, doors: [] };

  // openings
  const inner = winOut(0).map(([x, y]) => [x * (1 + SPLAY / (WIN.w / 2)), y < 1e-4 ? SEAT_Y - WIN.sill : y + SPLAY_T * (y / WIN.h)]);
  S.winInner = inner;
  for (const bx of BAYS) {
    const w = WALLS.s, u = w.u(bx, ZS);
    S.holes.s.push({ pts: inner.map(([x, y]) => [x + u, y + WIN.sill]) });
    S.cuts.s.push(archHole(u, WIN.sill, inner, 0.36)); S.cuts.s[S.cuts.s.length - 1].y0 = -1;
  }
  for (const D of room.doorways || []) {
    const w = Math.abs(D.out[0]) > 0.5 ? (D.out[0] > 0 ? WALLS.e : WALLS.w) : (D.out[1] > 0 ? WALLS.s : WALLS.n);
    const u = w.u(D.l[0], D.l[2]), depth = -((D.l[0] - w.c[0]) * w.n[0] + (D.l[2] - w.c[1]) * w.n[1]);
    const secret = D.id === 'slytherin_door';
    const out = doorOutline(D, 10);
    const face = secret ? secretInner() : out;
    const e = { D, w, u, depth, out, face, secret };
    S.doors.push(e);
    S.holes[w.id].push({ pts: face.map(([x, y]) => [x + u, y < 1e-4 ? -0.01 : y]) });
    S.cuts[w.id].push(archHole(u, 0, face, secret ? 0.42 : 0.26));
  }
  for (const c of o.cuts || []) { const w = WALLS[c.wall]; S.cuts[c.wall].push({ u: w.u(c.x, c.z), hw: c.hw, y0: c.y0 ?? -1, y1: c.y1, top: () => c.y1 }); }
  for (const c of o.holes || []) { const w = WALLS[c.wall], u = w.u(c.x, c.z); S.holes[c.wall].push({ pts: c.pts.map(([x, y]) => [x + u, y]) }); }

  // ---- walls
  for (const w of Object.values(WALLS)) {
    k.tm(w.M, () => {
      const hl = w.len / 2;
      k.m(M.stone, 0.55);
      k.wall(-hl, 0, hl, CROWN + 0.05, S.holes[w.id], { step: 1.0, vstep: 1.0, pen: (x, y) => { k.occ(lerp(0.5, 0.85, smoothstep(0, 1.2, Math.min(y, hl - Math.abs(x), w.top(x) - y)))); k.dirt(0.35 * (1 - smoothstep(0, 1, y))); } });
      k.m(M.block);
      const spans = w.id === 'n' || w.id === 's' ? BAYS.map((b) => [b - BAY / 2, b + BAY / 2]) : [[-hl, hl]];
      for (const [a, b] of spans) {
        const cuts = S.cuts[w.id].filter((c) => c.u + c.hw > a && c.u - c.hw < b);
        masonry(k, a, b, 0, CROWN, {
          cut: makeCutter(cuts, (x) => w.top(clamp(x, a + 0.01, b - 0.01))),
          ao: (x, y) => lerp(0.62, 1, smoothstep(0, 1.0, Math.min(y + 0.1, Math.min(x - a, b - x) + 0.25, w.top(x) - y + 0.2))),
          dirt: (x, y) => saturate(0.4 * (1 - smoothstep(0, 0.9, y)) + 0.25 * noise2(x * 0.4 + w.c[0], y * 0.3, 7)),
          depth: 0.05, course: [0.34, 0.58], len: [0.5, 1.15],
        });
      }
      k.pen();
    });
  }

  buildVault(k);
  buildPiers(room, k);
  let glazed = false; try { glazed = !!room.ctx.services.get('castle')?.seeThrough; } catch { /* no castle */ }
  room.slyGlazed = glazed;
  for (const bx of BAYS) buildWindow(room, k, bx, inner, glazed);
  for (const e of S.doors) buildDoorway(room, k, e);
  buildFloor(room, k, o);

  // colliders
  room.floorCol();
  const cw = (w, gaps) => {
    const hl = w.len / 2 + 0.5; let c = -hl;
    for (const [a, b] of [...gaps, [hl, hl]].sort((p, q) => p[0] - q[0])) { if (a > c) { const p = w.at(c, -0.2), q = w.at(a, -0.2); room.colWall(p[0], p[1], q[0], q[1], 0, 5, 0.4); } c = Math.max(c, b); }
  };
  for (const w of Object.values(WALLS)) cw(w, w.id === 's' ? BAYS.map((b) => [w.u(b, ZS) - 1.9, w.u(b, ZS) + 1.9]) : S.doors.filter((e) => e.w === w).map((e) => [e.u - e.D.w / 2, e.u + e.D.w / 2]));
  for (const b of BAYS) { room.col(b, 0, (ZS + SEAT_BACK) / 2, 3.8, SEAT_Y + 0.1, SEAT_BACK - ZS); room.col(b, 0, SEAT_BACK + 0.2, 4.4, 5, 0.4); }
  return S;
}

// ------------------------------------------------------------------ vault
const RIB = (w, d) => [[-w / 2, -0.04], [-w / 2, d * 0.4], [-w * 0.32, d * 0.55], [-w * 0.3, d * 0.8], [-w * 0.16, d], [w * 0.16, d], [w * 0.3, d * 0.8], [w * 0.32, d * 0.55], [w / 2, d * 0.4], [w / 2, -0.04]];
const RIBS = (w, d) => [[-w / 2, -0.04], [-w / 2, d * 0.5], [-w * 0.25, d], [w * 0.25, d], [w / 2, d * 0.5], [w / 2, -0.04]];
const BAND = (w, d) => [[-w / 2, -0.05], [-w / 2, d * 0.55], [-w * 0.44, d * 0.68], [-w * 0.36, d * 0.68], [-w * 0.36, d * 0.86], [-w * 0.28, d], [w * 0.28, d], [w * 0.36, d * 0.86], [w * 0.36, d * 0.68], [w * 0.44, d * 0.68], [w / 2, d * 0.55], [w / 2, -0.05]];

function rib(k, pr, pts, d, o = {}) {
  const ref = o.ref || [0, -1, 0];
  k.sweep(pr, pts, { refFn: (i, p, T) => { let n = v3.cross(v3.cross(T, ref), T); if (v3.len(n) < 1e-3) n = o.alt || [1, 0, 0]; return v3.norm(n); }, inside: [0, d * 0.3], crease: 50, colPen: (i, p) => { k.occ(p[1] < 0.01 ? 0.6 : 1); k.edge(p[1] > d * 0.8 ? 0.5 : 0.1); }, ...o });
  k.pen();
}
const onVault = (a, b, n = 14, lift = 0) => { const p = []; for (let i = 0; i <= n; i++) { const t = i / n, s = 1 - (1 - t) * (1 - t) * 0.6 - 0.4 * (1 - t); const x = lerp(a[0], b[0], s), z = lerp(a[1], b[1], s); p.push([x, vaultY(x, z) + lift, z]); } return p; };

function buildVault(k) {
  const hx = BAY / 2;
  const ease = (t) => t * t * 0.5 + t * 0.5; // denser near the springing
  for (const cx of BAYS) {
    k.m(M.vault);
    for (let q = 0; q < 4; q++) {
      const alongX = q % 2 === 0; // webs 0,2 touch the long walls
      const sg = q < 2 ? -1 : 1;
      const nu = alongX ? 20 : 28, nv = alongX ? 14 : 10;
      k.surf(nu, nv, (s, t) => {
        const a0 = s * 2 - 1, a = Math.sign(a0) * (1 - ease(1 - Math.abs(a0)));
        const b = 1 - t * 0.999;
        const [u, v] = alongX ? [a * b, sg * b] : [sg * b, a * b];
        const x = cx + u * hx, z = ZC + v * HZ;
        return [x, vaultY(x, z), z];
      }, {
        face: [0, -1, 0],
        uv: (s, t, p) => alongX ? [p[2], (p[0] - cx) * 0.8 + (p[0] < cx ? -1 : 1) * (CROWN - p[1]) * 0.8] : [p[0], (p[2] - ZC) * 0.9 + (p[2] < ZC ? -1 : 1) * (CROWN - p[1]) * 0.7],
        pen: (s, t, p) => {
          const e = 1 - Math.abs(s * 2 - 1);
          k.occ(lerp(0.5, 1, smoothstep(0, 0.35, e * (1 - t) + t * 0.5)) * lerp(0.75, 1, smoothstep(0, 0.15, t)));
          const n = 0.86 + 0.14 * noise2(p[0] * 0.35, p[2] * 0.35, 11); k.c(n, n, n);
        },
      });
    }
    // ribs
    k.m(M.trim, 0.95);
    const C = [cx, ZC];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const A = [cx + sx * hx, ZC + sz * HZ];
      const alt = [-sx, 0, -sz];
      rib(k, RIB(0.24, 0.24), onVault(A, C, 13), 0.24, { alt });
      // tiercerons
      const T1 = [cx, ZC + sz * HZ * 0.52], T2 = [cx + sx * hx * 0.5, ZC];
      rib(k, RIBS(0.17, 0.18), onVault(A, T1, 9), 0.18, { alt });
      rib(k, RIBS(0.17, 0.18), onVault(A, T2, 9), 0.18, { alt });
      // liernes
      const D1 = [cx + sx * hx * 0.36, ZC + sz * HZ * 0.36];
      rib(k, RIBS(0.12, 0.13), onVault(T1, D1, 5), 0.13); rib(k, RIBS(0.12, 0.13), onVault(D1, T2, 5), 0.13);
      bossAt(k, D1[0], D1[1], 0.13);
    }
    rib(k, RIBS(0.15, 0.15), onVault([cx, ZN + 0.05], [cx, ZS - 0.05], 6), 0.15);
    rib(k, RIBS(0.15, 0.15), onVault([cx - hx, ZC], [cx + hx, ZC], 4), 0.15);
    for (const sz of [-1, 1]) { bossAt(k, cx, ZC + sz * HZ * 0.52, 0.17); bossAt(k, cx + sz * hx * 0.5, ZC, 0.14); }
    bossAt(k, cx, ZC, 0.3, true);
    // wall ribs (formerets)
    for (const sz of [-1, 1]) {
      const pts = []; for (let i = 0; i <= 28; i++) { const s = -1 + (2 * i) / 28, e = Math.sign(s) * (1 - ease(1 - Math.abs(s))); pts.push([cx + e * hx, wallArch(e) - 0.02, sz < 0 ? ZN + 0.06 : ZS - 0.06]); }
      rib(k, RIBS(0.2, 0.16), pts, 0.16, { alt: [0, 0, -sz] });
    }
  }
  // transverse arches
  for (const x of [-XW, ...PIERS, XW]) {
    const end = Math.abs(x) === XW, xx = end ? x - Math.sign(x) * 0.12 : x;
    const pts = []; for (let i = 0; i <= 32; i++) { const s = -1 + i / 16, e = Math.sign(s) * (1 - ease(1 - Math.abs(s))); pts.push([xx, wallArch(e), ZC + e * HZ]); }
    k.m(M.trim, 0.92);
    if (end) rib(k, RIBS(0.3, 0.2), pts, 0.2, { alt: [-Math.sign(x), 0, 0] });
    else {
      rib(k, BAND(0.62, 0.36), pts, 0.36, { alt: [0, 0, 1] });
      bossAt(k, x, ZC, 0.2, false, 0.3);
    }
  }
}

function bossAt(k, x, z, r, big = false, drop = 0.12) {
  const y = vaultY(x, z) - drop - r * 0.3;
  k.keep(() => {
    k.m(big ? M.trimL : M.trim);
    const key = 'boss' + r + big;
    k.put(cached(key, (q) => {
      q.m(big ? M.trimL : M.trim);
      q.lathe2(0, 0, 0, [[0, -r * 0.55], [r * 0.3, -r * 0.5], [r * 0.45, -r * 0.3], [r * 0.8, -r * 0.28], [r, -r * 0.05], [r * 0.9, r * 0.5], [r * 0.5, r * 1.4]], { seg: big ? 24 : 12, crease: 60, mod: (a, t, i) => (i >= 3 && i <= 5 ? 1 + 0.12 * Math.cos(a * 6) : 1), pen: (i, t, a) => q.occ(0.65 + 0.35 * (0.5 + 0.5 * Math.cos(a * 6))) });
      if (big) {
        q.m(M.silverD); q.torus(0, -r * 0.3, 0, r * 0.62, r * 0.06, 24, 5);
        q.m(M.silver); q.torus(0, -r * 0.75, 0, r * 0.12, r * 0.04, 10, 4);
        q.lathe2(0, -r * 0.75, 0, [[0, 0], [r * 0.08, r * 0.1], [r * 0.15, r * 0.25]], { seg: 8 });
      }
    }), x, y, z);
  });
}

// ------------------------------------------------------------------ piers
function buildPiers(room, k) {
  const pier = cached('pier', (q) => {
    const H = SPRING;
    // core
    q.m(M.trim, 0.9);
    q.prism([[-0.55, -0.05], [0.55, -0.05], [0.55, 0.22], [0.4, 0.36], [-0.4, 0.36], [-0.55, 0.22]], 0, H, { front: false });
    // plinth
    q.prism([[-0.68, -0.05], [0.68, -0.05], [0.68, 0.3], [0.48, 0.52], [-0.48, 0.52], [-0.68, 0.3]], 0, 0.32, { bevel: 0.04 });
    q.prism([[-0.62, -0.05], [0.62, -0.05], [0.62, 0.27], [0.44, 0.45], [-0.44, 0.45], [-0.62, 0.27]], 0.3, 0.46, { bevel: 0.04 });
    // clustered shafts
    const shafts = [[0, 0.42, 0.15], [-0.36, 0.36, 0.09], [0.36, 0.36, 0.09], [-0.56, 0.16, 0.08], [0.56, 0.16, 0.08]];
    for (const [x, z, r] of shafts) {
      q.m(M.trim, 0.95); columnBase(q, x, 0.44, z, r, { h: 0.2, seg: 12 });
      q.m(r > 0.1 ? M.trim : M.marbleK); q.cyl(x, 0.62, z, r, r, H - 0.62 - 0.36, 12, 0);
      q.m(M.trim, 0.95); if (r < 0.1) q.torus(x, 1.5, z, r * 1.02, 0.025, 10, 4);
      capital(q, x, H - 0.38, z, r, 0.38, { seg: 12, leaves: r > 0.1 ? 7 : 5 });
    }
    // abacus
    q.m(M.trimL, 0.9);
    q.prism([[-0.74, -0.05], [0.74, -0.05], [0.74, 0.3], [0.5, 0.56], [0.2, 0.68], [-0.2, 0.68], [-0.5, 0.56], [-0.74, 0.3]], H - 0.02, H + 0.1, { bevel: 0.03, back: true });
    // tas-de-charge: the springing block tapers back into the wall
    q.m(M.trim, 0.9);
    const ringP = (y, hw, d) => [[-hw, y, -0.05], [-hw, y, d * 0.5], [-hw * 0.6, y, d], [hw * 0.6, y, d], [hw, y, d * 0.5], [hw, y, -0.05]];
    const A0 = ringP(H + 0.1, 0.56, 0.5), A1 = ringP(H + 0.4, 0.5, 0.42), A2 = ringP(H + 1.1, 0.3, 0.12);
    for (const [P0, P1] of [[A0, A1], [A1, A2]]) for (let i = 0; i < 5; i++) q.face(P0[i], P0[i + 1], P1[i + 1], P1[i], [(P0[i][0] + P0[i + 1][0]) / 2, 0.3, (P0[i][2] + P0[i + 1][2]) / 2 + 0.05]);
    // carved skull on the springing
    skull(q, 0, H + 0.1, 0.5, 1.6, [0.15, 0, 0], { mat: M.trimL, res: 16, dark: 0.12 });
    // serpent coiled round the main shaft
    q.m(M.scale, 0.8);
    const pts = []; for (let i = 0; i <= 60; i++) { const t = i / 60, a = lerp(PI / 2 - TAU * 1.45, PI / 2 - 0.9, t), y = lerp(0.8, 1.95, t) + Math.sin(t * 12) * 0.06; pts.push([Math.cos(a) * 0.195, y, 0.42 + Math.sin(a) * 0.195]); }
    const e = pts[60]; pts.push([e[0] * 0.7, 2.04, 0.42 + 0.24], [e[0] * 0.3, 2.12, 0.42 + 0.3], [0, 2.14, 0.42 + 0.36]);
    serpent(q, pts, 0.055, { raw: true, seg: 8, n: 70, dir: [0, -0.25, 1], headUp: [0, 1, 0], open: 0.55, head: 1.15 });
  });
  for (const x of PIERS) for (const w of [WALLS.n, WALLS.s]) {
    const [px, pz] = w.at(w.u(x, w.c[1]));
    k.put(pier, px, 0, pz, w.yaw);
    const [cx, cz] = w.at(w.u(x, w.c[1]), 0.25);
    room.col(cx, 0, cz, 1.25, 3, 0.6); room.reserve(cx, cz, 0.8);
  }
  // corner responds
  const corner = cached('corner', (q) => {
    q.m(M.trim, 0.9);
    q.prism([[-0.05, -0.05], [0.4, -0.05], [0.4, 0.25], [0.25, 0.4], [-0.05, 0.4]], 0, 0.4, { bevel: 0.04 });
    columnBase(q, 0.16, 0.38, 0.16, 0.12, { h: 0.2 });
    q.m(M.marbleK); q.cyl(0.16, 0.56, 0.16, 0.12, 0.12, SPRING - 0.94, 12, 0);
    q.m(M.trim, 0.95); capital(q, 0.16, SPRING - 0.38, 0.16, 0.12, 0.38, { leaves: 6 });
    q.prism([[-0.05, -0.05], [0.42, -0.05], [0.42, 0.28], [0.28, 0.42], [-0.05, 0.42]], SPRING - 0.02, SPRING + 0.1, { bevel: 0.03, back: true });
    q.lathe2(0.1, SPRING + 0.1, 0.1, [[0.28, 0], [0.24, 0.3], [0.12, 0.8], [0, 1.1]], { seg: 8 });
  });
  // corner occupies local +x,+z quadrant
  k.put(corner, -XW, 0, ZS, PI / 2); k.put(corner, XW, 0, ZS, PI);
  // north corners are tight against the side doors: corbels only
  for (const sx of [-1, 1]) k.tf(sx * XW, SPRING, ZN, sx < 0 ? PI / 4 : -PI / 4, () => { k.m(M.trim); corbel(k, 0.5, 0.6, 0.35); });
}

// ------------------------------------------------------------------ windows
function buildWindow(room, k, bx, inner, glazed) {
  const w = WALLS.s;
  const dG = GLASS_Z - ZS, dS = SEAT_BACK - ZS, dO = 10 - ZS;
  const g = winOut(-0.05); // just inside the castle's tunnel
  const g2 = g.map(([x, y]) => [x, y < 1e-4 ? 0.03 : y]);
  const tpl = cached('win', (q) => {
    // frame: origin at sill centre on the inner wall, +z into room
    const mid = g2.map(([x, y]) => [x * 1.04, y < 0.05 ? 0.03 : y + 0.02 * (y / WIN.h)]);
    const up = inner.map(([x, y]) => [x, Math.max(y, 0.03)]);
    // tunnel
    q.m(M.ashlar, 0.9);
    q.reveal(mid, -dS, g2, -dG + 0.25, { closed: true, aoA: 0.95, aoB: 0.85 });
    q.c(0.5); q.reveal(g2, -dG + 0.25, g2, -dO + 0.6, { closed: true, aoA: 0.6, aoB: 0.5 });
    // splayed embrasure above the seat
    q.m(M.ashlar, 0.95);
    q.reveal(up, 0, mid, -dS, { aoA: 1, aoB: 0.9 });
    // intermediate order
    q.m(M.trim, 0.9);
    const midR = mid.map(([x, y]) => [x * 0.97, y < 0.05 ? 0.03 : y - 0.05 * (y / WIN.h)]);
    q.reveal(mid, -dS, midR, -dS - 0.04); q.reveal(midR, -dS - 0.04, midR, -dS - 0.2); q.reveal(midR, -dS - 0.2, mid.map(([x, y]) => [x * 1.01, y]), -dS - 0.24);
    q.m(M.ashlar, 0.95);
    // cheeks below the sill
    const hwI = Math.abs(inner[0][0]), hwM = Math.abs(mid[0][0]), yb = SEAT_Y - WIN.sill;
    for (const s of [-1, 1]) q.face([s * hwI, yb, 0], [s * hwM, yb, -dS], [s * hwM, 0.03, -dS], [s * hwI, 0.03, 0], [-s, 0, 0.3]);
    q.m(M.woodC, 0.9); q.occ(0.85); q.rectXY(-hwM, yb, hwM, 0.03, -dS); q.pen();
    // sill nosing and seat slab
    q.m(M.trim, 1);
    q.rb(0, 0.0, -dS - 0.08, hwM * 2 + 0.1, 0.1, 0.3, 0.025);
    q.prism([[-hwI - 0.02, 0.08], [hwI + 0.02, 0.08], [hwM + 0.02, -dS], [-hwM - 0.02, -dS]], yb - 0.1, yb, { bevel: 0.025 });
    q.m(M.trim, 0.8); q.rb(0, (-WIN.sill + yb - 0.1) / 2, -0.02, hwI * 2, WIN.sill + yb - 0.1, 0.1, 0.02);
    q.m(M.carve, 0.75);
    for (let i = -2; i <= 2; i++) q.rb(i * 0.8, (-WIN.sill + yb - 0.1) / 2, 0.035, 0.66, 0.2, 0.03, 0.01);
    // surround: roll moulding + voussoirs
    q.m(M.trimL, 0.9);
    q.archMould(inner, [[0, -0.1], [0, 0.05], [0.04, 0.11], [0.1, 0.12], [0.14, 0.07], [0.16, 0.06]], 0);
    q.m(M.block);
    const head = offset2(inner.slice(1, -1), 0.15);
    voussoirs(q, head, 0.26, 0.1, { c: [0, WIN.h - WIN.w / 2], n: 19, key: false });
    // jamb stones
    for (const s of [-1, 1]) {
      let y = yb, i = 0; const top = inner[1][1];
      while (y < top - 0.05) { const h = Math.min(top - y, 0.42); const L = i % 2 ? 0.3 : 0.46; const a = s * (hwI + 0.16), b = s * (hwI + 0.16 + L); block(q, Math.min(a, b), y + 0.01, Math.max(a, b), y + h - 0.01, 0.09, { tone: 0.85 + q.R() * 0.15 }); y += h; i++; }
    }
    // keystone with a serpent boss
    const ky = inner[inner.length >> 1][1];
    q.m(M.trimL); q.slab([[-0.13, ky - 0.04], [0.13, ky - 0.04], [0.2, ky + 0.44], [-0.2, ky + 0.44]], -0.05, 0.17, { bevel: 0.03, back: true });
    q.m(M.silverD); rosette(q, 0, ky + 0.2, 0.17, 0.12, { n: 6 });
    q.m(M.gem); q.ell(0, ky + 0.2, 0.225, 0.03, 0.03, 0.02, 8);
    // impost blocks
    q.m(M.trimL, 0.9); for (const s of [-1, 1]) q.rb(s * (hwI + 0.3), inner[1][1], 0.08, 0.62, 0.12, 0.2, 0.025);

    // heavy forged glazing frame
    q.m(M.iron);
    const zf = -dG + 0.06, fr = offset2(g2, -0.07);
    q.mould(fr, PROF.bar(0.18, 0.14), zf - 0.07, { inside: [0, 0.03] });
    q.mould([[-1.75, 0.1], [1.75, 0.1]], PROF.bar(0.14, 0.14), zf - 0.07, { inside: [0, 0.03] });
    const bar = (pts, wd = 0.06, loop = false) => q.mould(pts, [[-wd / 2, -0.03], [-wd * 0.3, 0.04], [wd * 0.3, 0.04], [wd / 2, -0.03]], zf, { closed: true, loop, inside: [0, 0] });
    const R = 1.7, sy = WIN.h - WIN.w / 2;
    if (glazed) return; // the castle supplies grille and leaded glass
    // mullions aligned with the castle grille
    for (const x of [-1.08, -0.36, 0.36, 1.08]) bar([[x, 0.05], [x, sy]], 0.075);
    bar([[-R, sy], [R, sy]], 0.1); bar([[-R, 1.0], [R, 1.0]], 0.05);
    // head: a ringed oculus held by interlacing arcs
    const oc = [0, sy + 0.78], orr = 0.5;
    bar(arc2(oc[0], oc[1], orr, 0, TAU, 28).slice(0, 28), 0.08, true);
    bar(foil(oc[0], oc[1], orr - 0.06, 6, 0.22, 6), 0.035, true);
    bar([[0, sy], [0, oc[1] - orr]], 0.07); bar([[0, oc[1] + orr], [0, sy + R]], 0.07);
    for (const s of [-1, 1]) {
      bar(qbez([s * 0.36, sy], [s * 0.5, sy + 0.2], [s * orr * 0.72, oc[1] - orr * 0.7], 5), 0.06);
      bar(qbez([s * 1.08, sy], [s * 1.1, sy + 0.75], [s * orr, oc[1] + 0.02], 8), 0.065);
      bar(qbez([s * 1.08, sy], [s * 1.15, sy + 0.5], [s * R * Math.cos(0.42), sy + R * Math.sin(0.42)], 6), 0.055);
      bar(qbez([s * orr * 0.75, oc[1] + orr * 0.66], [s * 0.6, sy + 1.35], [s * R * Math.cos(1.05), sy + R * Math.sin(1.05)], 6), 0.055);
      bar(arc2(s * 1.36, sy + 0.24, 0.17, 0, TAU, 14).slice(0, 14), 0.035, true);
    }
    // riveted straps
    q.m(M.silverD, 0.8);
    for (const x of [-1.08, -0.36, 0.36, 1.08]) for (const y of [1.0, sy]) q.ball(x, y, zf + 0.045, 0.05, 1, 6, { rings: 3 });
    for (let i = 1; i < 12; i++) { const a = (i / 12) * PI; q.ball(Math.cos(a) * 1.68, sy + Math.sin(a) * 1.68, zf + 0.075, 0.028, 1, 5, { rings: 3 }); }
    for (const x of [-1.68, 1.68]) for (const y of [0.5, 1.0, 1.5]) q.ball(x, y, zf + 0.075, 0.028, 1, 5, { rings: 3 });
  });
  k.put(tpl, bx, WIN.sill, ZS, w.yaw);
}

// ------------------------------------------------------------------ doorways
/** Inner (room-side) outline of the secret entrance. */
export const secretInner = () => opening(2.5, 3.45, 'tudor', 0.75, 8);

function buildDoorway(room, k, e) {
  const { w, u, depth, out } = e;
  k.tm(w.M, () => k.tf(u, 0, 0, 0, () => {
    if (e.secret) return secretPortal(room, k, e);
    k.m(M.trim, 0.85);
    k.reveal(out, 0, out, -depth - 0.02, { aoA: 0.9, aoB: 0.8 });
    k.m(M.floor); k.rectXZ(-1.3, -depth - 0.05, 1.3, 0.05, 0.006);
    k.m(M.trimL, 0.85);
    k.archMould(out, PROF.arch(0.5), 0.0);
    // which side is the corner?
    for (const s of [-1, 1]) {
      const room2 = w.len / 2 - Math.abs(u + s * 1.4);
      if (room2 > 0.3) k.rb(s * 1.27, 0.2, 0.08, 0.36, 0.4, 0.2, 0.03);
    }
    // serpent keystone
    const top = e.D.h;
    k.m(M.trimL); k.slab([[-0.14, top + 0.02], [0.14, top + 0.02], [0.2, top + 0.42], [-0.2, top + 0.42]], 0, 0.16, { bevel: 0.025 });
    k.m(M.silverD); k.tf(0, top + 0.2, 0.14, [0.25, 0, 0], () => serpentHead(k, 0.26, { open: 0.5, seg: 10 }));
  }));
}

export const DOOR = { w: 2.4, h: 3.0, t: 0.22, back: 0.2, slide: 2.6 };

function secretPortal(room, k, e) {
  const { depth, face } = e;
  // passage: flat at the corridor, opening into a tudor arch on the room side
  const zPocket = -depth + DOOR.back + DOOR.t + 0.08; // inner limit of the pocket
  const hw = DOOR.w / 2, H = DOOR.h, z0 = -depth;
  const pk = DOOR.slide > 0 ? 1 : -1; // pocket side in this frame (north wall: local x = +x)
  const zs = z0 + (room.slyDoor?.mode === 'stand' ? 0.06 : 0.0);
  const cav = hw, far = hw + DOOR.slide + 0.2;
  k.m(M.damp, 0.75);
  // jamb opposite the pocket
  k.rectZY(zs, 0, zPocket, H + 0.02, -pk * cav, pk);
  k.rectXZ(-hw, zs, hw, zPocket, H + 0.02, -1);
  // the pocket itself
  const xa = Math.min(pk * hw, pk * far), xb = Math.max(pk * hw, pk * far);
  k.m(M.stone, 0.5); k.occ(0.5);
  k.rectZY(zs, 0, zPocket, H + 0.02, pk * far, -pk);
  k.rectXY(xa, 0, xb, H + 0.02, zs + 0.01, 1);
  k.rectXY(xa, 0, xb, H + 0.02, zPocket, -1);
  k.rectXZ(xa, zs, xb, zPocket, H + 0.02, -1);
  k.pen();
  k.m(M.floor, 0.6); k.rectXZ(-cav - 0.1, z0, Math.max(cav, far), zPocket, 0.004);
  // transition from rectangle to arch
  k.m(M.trim, 0.85);
  const rect = face.map(([x, y], i) => { const n = face.length; if (i === 0) return [-hw, 0]; if (i === n - 1) return [hw, 0]; const t = (i - 1) / (n - 3); // map along the top
    const per = (DOOR.h - 2.6) * 2 + DOOR.w; let s = t * per; const side = DOOR.h - 2.6; if (s < side) return [-hw, 2.6 + s]; s -= side; if (s < DOOR.w) return [-hw + s, DOOR.h]; return [hw, DOOR.h - (s - DOOR.w)]; });
  const faceR = face.map(([x, y], i) => (i === 1 ? [x, Math.min(y, 2.6)] : i === face.length - 2 ? [x, Math.min(y, 2.6)] : [x, y]));
  k.reveal(faceR, 0, rect, zPocket, { aoA: 0.95, aoB: 0.75 });
  k.m(M.floor); k.rectXZ(-1.4, zPocket, 1.4, 0.05, 0.006);

  // portal surround on the room side
  k.m(M.trimL, 0.9);
  k.archMould(face, PROF.arch(0.75), 0);
  const top = 3.45;
  for (const s of [-1, 1]) {
    k.m(M.trimL, 0.9);
    k.rb(s * 1.62, 0.25, 0.14, 0.62, 0.5, 0.34, 0.03);
    k.rb(s * 1.62, 0.54, 0.13, 0.52, 0.08, 0.3, 0.02);
    // guardian serpents climbing the jambs
    k.m(M.scale, 0.85);
    const pts = [];
    const path = offset2(face, 0.62).filter((p) => p[0] * s >= -1e-3);
    const P = s < 0 ? path : path.slice().reverse();
    const R = resample([[s * 1.8, 0.6], ...P.filter((p) => p[1] > 0.9)], 60);
    R.forEach((p, i) => { const t = i / 60; if (t > 0.74) return; const q = R[Math.min(60, i + 1)], d = v2.norm([q[0] - p[0], q[1] - p[1]]); const wv = Math.sin(t * 17) * 0.09 * smoothstep(0, 0.2, t); pts.push([p[0] - d[1] * wv, p[1] + d[0] * wv, 0.11 + 0.02 * Math.cos(t * 17)]); });
    const L = pts[pts.length - 1]; pts.push([L[0] - s * 0.1, L[1] + 0.14, 0.18], [L[0] - s * 0.16, L[1] + 0.2, 0.3], [L[0] - s * 0.22, L[1] + 0.18, 0.4]);
    serpent(k, pts, 0.085, { raw: true, seg: 10, n: 100, up: [0, 0, 1], flat: 0.75, headUp: [0, 1, 0.2], dir: [-s * 0.55, -0.25, 1], open: 0.6 });
  }
  // crest over the arch
  k.m(M.trimL);
  k.tf(0, top + 0.95, 0, 0, () => {
    k.tf(0, 0, 0, [PI / 2, 0, 0], () => { k.lathe2(0, 0, 0, [[0.56, 0], [0.56, 0.1], [0.51, 0.16], [0.45, 0.14], [0.43, 0.08], [0, 0.08]], { seg: 32, crease: 40 }); });
    k.m(M.marble); k.poly(circle2(0, 0, 0.44, 32), 0.085);
    k.m(M.silver); k.tf(0, 0, 0.085, 0, () => serpentRelief(k, 0.72, { seg: 8, thick: 1.3 }));
    k.m(M.silverD); k.tf(0, 0, 0.15, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.48, 0.018, 32, 5));
  });
}

// ------------------------------------------------------------------ floor
function buildFloor(room, k, o) {
  k.m(M.floor);
  const occ = o.floorAO || (() => 1);
  k.gridXZ(-XW - 0.1, ZN - 0.1, XW + 0.1, ZS + 0.1, 0, 66, 30, (x, z) => {
    const e = Math.min(XW - Math.abs(x), z - ZN, ZS - z);
    let a = lerp(0.55, 1, smoothstep(0, 1.4, e));
    for (const p of PIERS) { const d = Math.hypot(x - p, Math.min(z - ZN, ZS - z) - 0.2); a *= lerp(0.6, 1, smoothstep(0.5, 1.5, d)); }
    k.occ(a * occ(x, z));
    const n = 0.88 + 0.12 * noise2(x * 0.21, z * 0.21, 5); k.c(n, n, n);
  });
  k.pen();
  // inlaid border bands
  const band = (x0, z0, x1, z1, mat = M.marbleK, y = 0.004) => { k.m(mat, 0.9); k.rectXZ(x0, z0, x1, z1, y); };
  const bx = XW - 1.0, z0 = ZN + 1.0, z1 = ZS - 0.9, t = 0.22;
  band(-bx, z0, bx, z0 + t); band(-bx, z1 - t, bx, z1); band(-bx, z0 + t, -bx + t, z1 - t); band(bx - t, z0 + t, bx, z1 - t);
  for (const p of PIERS) band(p - 0.1, z0 + t, p + 0.1, z1 - t, M.marbleK, 0.004);
  // central medallion: ouroboros inlaid in marble and silver
  const [mx, mz] = o.medal || [0, ZC + 0.6], R = 2.3;
  k.m(M.marbleK); k.disc(mx, 0.008, mz, R, 64);
  k.m(M.marble); k.disc(mx, 0.011, mz, R - 0.28, 64);
  k.m(M.silverD, 0.8); k.disc(mx, 0.013, mz, R - 0.26, 64, 1, R - 0.31); k.disc(mx, 0.013, mz, R + 0.0, 64, 1, R - 0.04); k.disc(mx, 0.013, mz, 1.25, 48, 1, 1.21);
  // radiating inlay
  k.m(M.marbleK);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, c = Math.cos(a), s = Math.sin(a), r0 = 1.27, r1 = i % 2 ? 1.6 : 1.95, wd = 0.09; k.face([mx + c * r0 - s * wd, 0.013, mz + s * r0 + c * wd], [mx + c * r1, 0.013, mz + s * r1], [mx + c * r0 + s * wd, 0.013, mz + s * r0 - c * wd], null, [0, 1, 0]); }
  k.m(M.marbleK); k.disc(mx, 0.013, mz, 1.21, 48);
  // flat inlaid serpent
  k.m(M.silverD, 0.8);
  k.tf(mx, 0.016, mz, [-PI / 2, 0.5, 0], () => {
    const path = serpentRelief(k, 1.9, { flat: 0.05, seg: 6, n: 90, scales: 0, thick: 1.3, head: false });
    const e = path[path.length - 1], q = path[path.length - 4], t = v2.norm([e[0] - q[0], e[1] - q[1]]);
    const P = (a, b) => [e[0] + t[0] * a - t[1] * b, e[1] + t[1] * a + t[0] * b];
    k.poly([P(-0.05, 0.07), P(0.08, 0.15), P(0.2, 0.14), P(0.36, 0.07), P(0.4, 0), P(0.36, -0.07), P(0.2, -0.14), P(0.08, -0.15), P(-0.05, -0.07)], 0.2);
    k.m(M.marbleK); for (const s of [-1, 1]) { const c = P(0.2, s * 0.08); k.poly(circle2(c[0], c[1], 0.022, 8), 0.3); }
  }, [1, 1, 0.03]);
}
