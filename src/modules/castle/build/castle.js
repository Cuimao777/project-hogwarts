// Orchestrates generation of the whole castle.
import { TAU, clamp, hash, lerp } from '../core/geo.js';
import { Site, shapeSDF, toLocal, toWorld } from './site.js';
import { styleOf, STYLES, isStoneRoof } from './styles.js';
import { Windows } from './windows.js';
import { defineKit } from './kitlib.js';
import { defineDress } from './articulate.js';
import { prepare } from './walls.js';
import { planFound } from './found.js';
import { buildTower, turret, addTurret } from './towers.js';
import { buildRange, buildSquareTower } from './ranges.js';
import { HEROES } from './heroes/index.js';
import * as extras from './extras.js';
import { clearInteriors } from './clear.js';
import { finish } from './finish.js';
import { varyTurret } from './caps.js';
import { thinWindows } from './accrete.js';

export function generate(C, o = {}) {
  const plan = C.plan, T0 = performance.now(); C.timing = {};
  const AT = { prepare: 0.05, plan: 0.12, buildings: 0.6, extras: 0.78, clear: 0.9, finish: 1 };
  const lap = (k) => { C.timing[k] = Math.round(performance.now() - T0); o.progress?.(AT[k]); };
  const S = (C.site = new Site(plan, C.terrain, C.nav));
  C.W8 = new Windows(C); C.leaves = []; C.skipped = 0; C.B = new Map(); C.turrets = [];
  defineKit(C); defineDress(C);

  // ---- doors per building
  const doorsBy = new Map(), addDoor = (id, d) => { if (!doorsBy.has(id)) doorsBy.set(id, []); doorsBy.get(id).push(d); };
  for (const d of plan.doors) {
    if (d.exterior) { const r = plan.roomById[d.a]; if (r) addDoor(r.building, d); }
    else if (d.kind === 'bridge') {
      const A = plan.roomById[d.a], Bb = plan.roomById[d.b], [p, q] = d.via, l = Math.hypot(q[0] - p[0], q[2] - p[2]), n = [(q[0] - p[0]) / l, (q[2] - p[2]) / l];
      addDoor(A.building, { ...d, pos: p, normal: n }); addDoor(Bb.building, { ...d, a: d.b, pos: q, normal: [-n[0], -n[1]] });
    }
  }
  for (const b of S.solids) {
    const st = styleOf(b), H = HEROES[b.id] || {};
    const B = { b, id: b.id, st: H.style ? { ...st, ...H.style } : st, f: new Set(b.features), doors: doorsBy.get(b.id) || [], H, dress: H.dress, deferred: [] };
    B.pal = C.T.palette(B.st.wall, B.st.trim, B.st.roof, B.st.accent);
    prepare(C, B); planFound(C, B); H.plan?.(C, B);
    C.B.set(b.id, B);
  }
  lap('prepare');
  planTurrets(C);
  extras.plan(C);
  thinWindows(C);
  for (const B of C.B.values()) B.H.late?.(C, B);
  lap('plan');

  const only = o.only; let done = 0;
  for (const B of C.B.values()) {
    if (o.progress && ++done % 8 === 0) o.progress(0.12 + (0.48 * done) / C.B.size);
    if (only && !only.includes(B.id)) continue;
    const b = B.b, big = Math.max(...b.size) > 50 || b.topY - b.baseY > 80;
    const saved = B.F.map((F) => [F.used.length, F.holes.length]);
    C.pal = B.pal;
    C.each(b.id, (g, lod) => {
      B.F.forEach((F, i) => { F.used.length = saved[i][0]; if (F.kept) F.holes = F.kept.slice(); else F.holes.length = saved[i][1]; });
      C.pal = B.pal;
      try {
        if (B.H.build) B.H.build(C, B);
        else if (b.shape === 'round') buildTower(C, B);
        else if (b.kind === 'tower') buildSquareTower(C, B);
        else buildRange(C, B);
        g.resetM(); g.reset();
        for (const fn of B.deferred) fn();
        g.resetM(); g.reset(); C.pal = B.pal;
        for (const t of B.turrets || []) turret(C, t);
      } catch (e) { e.message = `${b.id} lod${lod}: ${e.message}`; throw e; }
    }, { dists: big ? [90, 320] : [70, 260] });
    if (!b.underground) {
      const h = b.topY - b.minY;
      if (b.shape === 'round') C.colliders.push({ t: 'cyl', c: [b.center[0], b.minY, b.center[1]], r: b.radius, h, tag: 'shell:' + b.id });
      else C.colliders.push({ t: 'box', c: [b.center[0], b.minY + h / 2, b.center[1]], h: [b.size[0] / 2, h / 2, b.size[1] / 2], yaw: b.yaw, tag: 'shell:' + b.id });
    }
  }
  lap('buildings');
  if (!only) extras.build(C);
  lap('extras');
  if (o.clear !== false) clearInteriors(C);
  lap('clear');
  finish(C, o);
  lap('finish');
  return C;
}


const isSee = (w) => w.seeThrough;
/** Adopt plan turrets, relocating or trimming those that would hide real windows or doors. */
function planTurrets(C) {
  const S = C.site, plan = C.plan;
  for (const t of plan.buildings) {
    if (t.tier !== 'minor') continue;
    const B = C.B.get(t.parent), b = B.b;
    if (B.H.ownTurrets) continue;
    let [x, z] = t.center, r = t.radius, y0 = t.baseY, y1 = t.topY, rh = t.roof.height;
    const corbel = t.features.includes('corbel');
    if (C.turrets.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r + r) * 0.8)) continue;
    const bad = (x, z, r, y0) => {
      const lo = y0 - (corbel || y0 > b.baseY + 1 ? r * 1.8 : 0);
      if (S.kept(x, z, r, lo, y1 + rh, ['door', 'nav', 'bridge', 'view', 'steps', 'fall', 'path'])) return true;
      if (S.coversWindow(x, z, r * 0.9, lo, y1 + rh * 0.5, { only: isSee, reach: 2.5, pad: 0.3 })) return true;
      for (const e of S.extra) if (lo < e.y1 && y1 < e.y0 + 1e4 && y1 > e.y0 && shapeSDF(e, x, z) < r) return true;
      return false;
    };
    let ok = !bad(x, z, r, y0), moved = false;
    if (!ok) {
      // try sliding along the parent
      const cands = [];
      if (b.shape === 'round') { const a = Math.atan2(z - b.center[1], x - b.center[0]), d = Math.hypot(x - b.center[0], z - b.center[1]); for (let k = 1; k < 8; k++) for (const s of [1, -1]) { const aa = a + s * k * 0.12; cands.push([b.center[0] + Math.cos(aa) * d, b.center[1] + Math.sin(aa) * d]); } }
      else { const l = toLocal(b, x, z); const onLong = Math.abs(Math.abs(l[1]) - b.size[1] / 2) < 3 && Math.abs(l[0]) < b.size[0] / 2 - 2; if (onLong) for (let k = 1; k < 10; k++) for (const s of [1, -1]) { const lx = l[0] + s * k * 1.5; if (Math.abs(lx) < b.size[0] / 2 - r) cands.push(toWorld(b, lx, l[1])); } }
      for (const rr of [r, r * 0.75]) { for (const c of cands) if (!bad(c[0], c[1], rr, y0) && !S.blocked(c[0], c[1], rr * 0.5, y0, y1, b)) { [x, z] = c; r = rr; ok = moved = true; break; } if (ok) break; }
      if (!ok) { // lift above the offending windows
        for (let yy = Math.max(y0, b.topY - 8); yy <= b.topY + r; yy += 2) if (!bad(x, z, r * 0.85, yy)) { y0 = yy; r *= 0.85; y1 = Math.max(y1, y0 + 6); ok = moved = true; break; }
      }
      if (!ok) continue;
    }
    const st = B.st, grounded = !corbel && y0 <= b.baseY + 0.5 && B.grounded;
    const dx = x - b.center[0], dz = z - b.center[1];
    let face = Math.atan2(dx, dz);
    if (b.shape === 'rect') { const l = toLocal(b, x, z); const ex = Math.abs(l[0]) / (b.size[0] / 2), ez = Math.abs(l[1]) / (b.size[1] / 2); const ln = ex > 0.95 && ez > 0.95 ? [Math.sign(l[0]), Math.sign(l[1])] : ez > ex ? [0, Math.sign(l[1])] : [Math.sign(l[0]), 0]; const w = plan.geom.rot(ln[0], ln[1], b.yaw); face = Math.atan2(w[0], w[1]); }
    const sides = st.gothic && (t.facets || t.roof.form === 'spire') ? 8 : 0;
    const seed = hash(x, z);
    const spec = { x, z, r, y0, y1, roofH: Math.max(rh, r * (sides ? 5 : 4)), base: grounded ? 'ground' : 'corbel', sides, face, spread: 3.4, id: t.id,
      kind: sides ? 'spire' : st.scots ? 'witch' : st.turretRoof === 'ogee' ? 'ogee' : 'cone',
      mat: sides ? st.spire : isStoneRoof(st.spire) ? st.roof : st.spire,
      planWins: moved ? null : S.winsBy.get(t.id), winFrom: grounded ? y0 + 4 : y0 };
    if (r > 3.4 && seed < 0.3) spec.crown = st.gothic ? 'lantern' : 'battle';
    if (r > 3.2 && seed > 0.75) spec.vane = Math.floor(seed * 100) % 4; else if (r > 3.2 && seed > 0.6) spec.flag = Math.floor(seed * 100) % 4;
    if (sides && r > 3) spec.pins = 4;
    varyTurret(Object.assign(spec, { st }), seed);
    if (grounded) spec.gy = Math.min(S.ground(x, z), S.ground(x + Math.sin(face) * r, z + Math.cos(face) * r));
    addTurret(C, B, spec);
  }
}
