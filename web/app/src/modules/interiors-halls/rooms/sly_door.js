// Slytherin common room: the concealed sliding stone door and stand-in corridors.
import { PROF, m4, opening, lerp, saturate, smoothstep, PI, rng, noise2 } from '../kit.js';
import { setDoor } from '../doors.js';
import * as P from '../props.js';
import { M, serpentRelief, rosette } from './sly_geo.js';
import { DOOR, ZN } from './sly_arch.js';

const ID = 'slytherin_door';
const CORR = { hw: 3, len: 12, h: 4.2, spring: 2.9 };
const SKIN = 0.06;   // depth of the facing stones

export function coreBuilt(ctx, id) {
  try { const c = ctx.services.get('interiors'); return !!c && !c.placeholder && !!c.isBuilt?.(id); } catch { return false; }
}

// ------------------------------------------------------------------ shared coursing for the stand-in wall
// Coordinates: x across the end wall as seen from the corridor (+x = room -x), y up.
// Stones run straight across the edges of the door and are split there without a joint.
let LAYOUT = null;
function layout() {
  if (LAYOUT) return LAYOUT;
  const R = rng('sly_secret_wall'), rows = [];
  const hs = [0.54, 0.46, 0.52, 0.47, 0.53]; hs.push(DOOR.h - hs.reduce((a, b) => a + b, 0));
  hs.push(0.45, 0.4, CORR.h - DOOR.h - 0.85);
  let y = 0;
  hs.forEach((h, i) => {
    const blocks = []; let x = -CORR.hw;
    let first = i % 2 ? 0.55 : 0.95;
    while (x < CORR.hw - 0.01) {
      let w = first || R.range(0.7, 1.15); first = 0;
      if (CORR.hw - (x + w) < 0.4) w = CORR.hw - x;
      // keep joints away from the seam so no seam line shows
      for (const e of [-DOOR.w / 2, DOOR.w / 2]) if (Math.abs(x + w - e) < 0.22) w += 0.35;
      blocks.push({ a: x, b: x + w, seed: R.int(1, 1e6), d: R.range(0.03, 0.045), tone: R.range(0.72, 1) });
      x += w;
    }
    rows.push({ y0: y, y1: y + h, inDoor: y < DOOR.h - 0.01, blocks });
    y += h;
  });
  return (LAYOUT = rows);
}
const dampAt = (x, y) => saturate(0.3 + 0.4 * (1 - smoothstep(0, 1.6, y)) + 0.5 * noise2(x * 1.3, y * 0.25, 21));

/** Facing stone spanning [x0,x1]; the visible slice is [c0,c1]. */
function stone(k, B, r, c0, c1) {
  const g = 0.008, A = B.a + g, Z = B.b - g, y0 = r.y0 + g, y1 = r.y1 - g, bev = 0.03;
  const R = rng(B.seed), uo = R() * 5, vo = R() * 5, ph = R() * 20;
  const a = Math.max(A, c0), b = Math.min(Z, c1); if (b - a < 0.005) return;
  const cx = (A + Z) / 2, cy = (y0 + y1) / 2, w = Z - A, h = y1 - y0;
  const xs = [A, A + bev, cx, Z - bev, Z].filter((x) => x > a + 0.004 && x < b - 0.004);
  xs.unshift(a); xs.push(b);
  const ys = [y0, y0 + bev, cy, y1 - bev, y1];
  k.m(M.dampB); k.dirt(dampAt(cx, cy) * 0.6);
  const ao = lerp(0.7, 1, smoothstep(0, 0.8, cy)), base = k.vcount;
  for (const y of ys) for (const x of xs) {
    const ex = Math.min(x - A, Z - x), ey = Math.min(y - y0, y1 - y), e = Math.min(ex, ey);
    const rim = saturate(e / bev), fu = ((x - cx) / w) * 2, fv = ((y - cy) / h) * 2;
    const nz = noise2(x * 2.5 + ph, y * 2.5, 3);
    const z = -SKIN + rim * (B.d + 0.012 * (1 - fu * fu) * (1 - fv * fv) + nz * 0.008);
    let nx = fu * 0.3 + nz * 0.15, ny = fv * 0.3;
    if (ex < bev) nx += Math.sign(fu) * (1 - ex / bev) * 1.2 + Math.sign(fu) * 0.3;
    if (ey < bev) ny += Math.sign(fv) * (1 - ey / bev) * 1.2 + Math.sign(fv) * 0.3;
    const l = Math.hypot(nx, ny, 1), t = B.tone * lerp(0.75, 1, rim);
    k.c(t); k.occ(ao * lerp(0.55, 1, rim));
    k.v(x, y, z, nx / l, ny / l, 1 / l, x + uo, y + vo);
  }
  const W = xs.length;
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < W - 1; i++) { const q = base + j * W + i; k.q(q, q + 1, q + W + 1, q + W); }
  k.pen();
}

// ------------------------------------------------------------------ borrowed skin from the core corridor
async function coreSkin(ctx, rec) {
  try {
    const IW = ctx.services.get('interiors')?._world;
    const cell = IW?.cell?.('slytherin_threshold');
    if (!cell || !cell.style?.wall || cell.def?.shell === false) return null;
    const S = cell.S, st = cell.style;
    const P0 = S.portals?.find((q) => q.link?.door?.id === ID || q.link?.id === ID);
    if (!P0) return null;
    const ne = S.nearestEdge?.(P0.p[0], P0.p[1]); if (!ne?.e) return null;
    const e = ne.e;
    const { Geo } = await import('../../interiors/core/geo.js');
    const g = new Geo(512);
    if (!g.vgrid || !g.onWall || !g.setRoom) return null;
    g.setRoom(cell.slot);
    // wall frame of the core edge, expressed in door space
    const inv = m4.invert(m4.compose(rec.pos, rec.yaw));
    g.push(inv);
    const mx = (e.a[0] + e.b[0]) / 2, mz = (e.a[1] + e.b[1]) / 2, n = e.n, tx = n[1], tz = -n[0];
    const u = (P0.p[0] - mx) * tx + (P0.p[1] - mz) * tz;
    const w = P0.spec?.w || P0.width || DOOR.w, h = P0.spec?.h || P0.height || DOOR.h, top = S.h || CORR.h;
    const ao = (x, y) => 0.62 + 0.38 * Math.min(1, y / 0.7) * (0.75 + 0.25 * Math.min(1, Math.max(0, (top - y) / 0.8)));
    g.onWall(mx, S.y, mz, n[0], n[1], () => {
      g.m(st.wall).c(st.tint || [1, 1, 1]);
      g.vgrid(u - w / 2, 0, u + w / 2, h, 0.0, 2, 8, ao);
      if (st.plinth && !st.dado && g.mould) { g.c(1); g.m(st.trim); g.mould(u - w / 2, u + w / 2, 0, 'plinth', 0.08, 0.35, 0); }
    });
    g.pop();
    // the core stops its plinth short of the opening: bridge those stubs
    let fixed = null;
    if (st.plinth && !st.dado && g.mould) {
      fixed = new Geo(128); fixed.setRoom(cell.slot);
      fixed.onWall(mx, S.y, mz, n[0], n[1], () => { fixed.m(st.trim); for (const s of [-1, 1]) { const a = u + s * (w / 2), b = u + s * (w / 2 + 0.26); fixed.mould(Math.min(a, b), Math.max(a, b), 0, 'plinth', 0.08, 0.35, 0); } });
    }
    return g.icount ? { g, fixed, slot: cell.slot, w, h } : null;
  } catch (err) { console.warn('[halls] sly door skin', err); return null; }
}

// ------------------------------------------------------------------ leaf
function leafBody(k, mode) {
  const hw = DOOR.w / 2, H = DOOR.h, T = DOOR.t;
  // body sits just inside the clear opening
  k.m(M.stone, 0.7);
  const z0 = mode === 'stand' ? SKIN : 0.012;
  k.bx(0, H / 2, (z0 + T) / 2, DOOR.w - 0.004, H - 0.004, T - z0, 'z');
  if (mode === 'stand') {
    k.tf(0, 0, 0, PI, () => {
      k.m(M.mortar, 0.6); k.rectXY(-hw, 0, hw, H, -SKIN);
      k.rectXY(-hw - 0.06, -0.02, hw + 0.06, H + 0.06, -SKIN - 0.003);
      for (const r of layout()) if (r.inDoor) for (const B of r.blocks) stone(k, B, r, -hw - 0.004, hw + 0.004);
    });
  } else if (mode === 'plain') {
    k.m(M.damp);
    k.gridXY(-hw, 0, hw, H, 0, 4, 6, (x, y) => { k.occ(lerp(0.65, 1, smoothstep(0, 0.7, y))); k.dirt(dampAt(x, y) * 0.5); }, -1);
    k.pen();
  }
  // room side: dressed stone with a carved serpent and a pull ring
  k.tf(0, 0, T, 0, () => {
    k.m(M.trim, 0.8);
    const o = opening(1.7, 2.6, 'tudor', 0.6, 6).map(([x, y]) => [x, y + 0.2]);
    k.m(M.marbleK, 0.9); k.occ(0.8); k.poly(o, 0.004); k.pen();
    k.m(M.trimL, 0.85); k.archMould(o, [[0, 0], [0, 0.02], [0.03, 0.04], [0.08, 0.04], [0.1, 0]], 0);
    k.tbar([[-0.85, 0.2], [0.85, 0.2]], 0.08, 0.04, 0);
    k.m(M.silverD); k.tf(0, 1.65, 0.0, 0, () => serpentRelief(k, 1.3, { seg: 8, flat: 0.5, n: 100, open: 0.4 }), [1, 1, 0.6]);
    k.m(M.silverD); rosette(k, -0.98, 1.15, 0.005, 0.08, { n: 6, d: 0.03 });
    k.m(M.silver); k.tf(-0.98, 1.07, 0.04, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.08, 0.012, 16, 5));
    k.m(M.iron); for (const y of [0.1, H - 0.1]) k.rb(0, y, 0.01, DOOR.w - 0.06, 0.08, 0.02, 0.006);
  });
}

/** Retract into the wall, then grind sideways into the pocket. */
export function doorOffset(t) {
  const a = smoothstep(0, 0.25, t), b = smoothstep(0.2, 1, t);
  return [DOOR.slide * b, 0, DOOR.back * a];
}

export function doorOverride(W) {
  const prompt = '说出口令 Give the password';
  return {
    [ID]: {
      noPassage: true, noSurround: true, speed: 0.42, prompt, swing: 1,
      custom({ D, rec, addLeaf }) {
        const st = rec.room.slyDoor || { mode: 'plain' };
        const motion = { type: 'slide', d: [DOOR.slide, 0, DOOR.back], fn: (e, t) => m4.compose(doorOffset(t)) };
        addLeaf((k) => leafBody(k, st.mode), [0, 0, 0], motion);
        if (st.skin) {
          const b = W.ctx.scene.add(st.skin.g, { name: 'halls.door.' + ID + '.skin', layers: 'interior', castShadow: false, dynamic: true, params: [st.skin.slot, 0, 0, 0], boundsPadding: 1 });
          rec.room.addBatch(b, 0);
          rec.leaves.push({ b, hinge: [0, 0, 0], motion });
          if (st.skin.fixed) rec.room.addBatch(W.ctx.scene.add(st.skin.fixed, { name: 'halls.door.' + ID + '.plinth', layers: 'interior', castShadow: false, params: [st.skin.slot, 0, 0, 0] }), 0);
        }
        W.after.push(() => {
          const room = rec.room;
          rec.slyInner = room.item({
            id: 'halls.door.' + ID + '.inner', kind: 'door', position: room.W(0, 1.3, ZN + 0.1), radius: 1.1, state: rec.state, tags: ['hidden_wall'], doorId: ID, prompt: '推开石门 Open the stone door',
            actions: { open: (c) => setDoor(W, ID, true, c.source), close: (c) => setDoor(W, ID, false, c.source), unlock: (c) => setDoor(W, ID, true, c.source), use: (c) => setDoor(W, ID, !rec.open, c.source) },
          });
          const upd = () => { if (st.spill) st.spill.k = smoothstep(0.25, 0.8, rec.t); };
          const place = rec.place; rec.place = (t) => { place(t); upd(); };
          upd();
        });
      },
      onChange(rec, open, src) {
        if (rec.slyInner) rec.slyInner.prompt = open ? '合上石门 Close the stone door' : '推开石门 Open the stone door';
        if (src === 'instant' || W.ctx.clock.frozen) return;
        const p = rec.pos;
        W.ctx.events.emit('audio:play', { name: 'stair_grind', position: p, volume: 0.45 });
        try { W.ctx.particles.emit({ position: [p[0], p[1] + 0.3, p[2] - 0.1], count: 18, speed: 0.5, velocity: [0, 0.3, -0.3], life: 2.2, size: 0.12, sizeEnd: 0.5, color: [0.4, 0.42, 0.4], alpha: 0.18, additive: false, shape: 'smoke', radius: 1.0 }); } catch { /* optional */ }
      },
    },
  };
}

/** Prepare the door and, when the core interiors are missing, the corridors beyond. */
export async function prepareDoor(room, W) {
  const ctx = W.ctx, D = (room.doorways || []).find((d) => d.id === ID);
  const st = (room.slyDoor = { mode: 'stand', skin: null });
  if (D) {
    if (coreBuilt(ctx, 'slytherin_threshold')) {
      st.skin = await coreSkin(ctx, { pos: [D.a.p[0], D.y, D.a.p[1]], yaw: Math.atan2(D.axis[0], D.axis[1]) });
      st.mode = st.skin ? 'core' : 'plain';
    }
    st.spill = room.light(0.3, 2.2, -8.9, { i: 3, r: 6, color: [0.5, 1, 0.7], mode: 'always', flicker: 0, size: 0.8, vol: 0.5 });
    st.spill.k = 0;
    if (st.mode === 'stand') standInCorridor(room);
  }
  for (const d of room.doorways || []) {
    if (d.id === ID) continue;
    const other = d.sign > 0 ? d.B : d.A;
    if (other && !coreBuilt(ctx, other.id)) standInPassage(room, d, other);
  }
  return st;
}

// ------------------------------------------------------------------ stand-ins
function standInCorridor(room) {
  const k = room.kit('beyond'); room.kitCfg.beyond = { tier: 0, shadow: false };
  const { hw, len, h, spring } = CORR;
  // frame: origin at the door on the corridor face, +z toward the corridor, +x = room -x
  k.tf(0, 0, -8, PI, () => {
    const rise = h - spring;
    // end wall; the door is cut cleanly through the coursing
    const dh = DOOR.w / 2;
    for (const r of layout()) {
      const spans = r.inDoor ? [[-hw - 0.1, -dh], [dh, hw + 0.1]] : [[-hw - 0.1, hw + 0.1]];
      for (const [a, b] of spans) {
        k.m(M.mortar, 0.6); k.rectXY(a, r.y0, b, r.y1, -SKIN);
        for (const B of r.blocks) stone(k, B, r, a, b);
      }
    }
    k.m(M.damp, 0.7);
    for (const s of [-1, 1]) k.rectZY(-SKIN - 0.01, 0, -0.012, DOOR.h, s * (dh + 0.002), -s);
    k.rectXZ(-dh, -SKIN - 0.01, dh, -0.012, DOOR.h + 0.002, -1);
    // side walls
    for (const s of [-1, 1]) k.tf(s * hw, 0, len / 2, -s * PI / 2, () => {
      k.m(M.mortar, 0.6); k.rectXY(-len / 2 - 0.1, -0.1, len / 2, spring + 0.1, -SKIN);
      const R = rng('side' + s);
      for (const r of layout()) {
        if (r.y0 > spring) break;
        const rr = { y0: r.y0, y1: Math.min(r.y1, spring + 0.02) };
        for (let x = -len / 2 - 0.1 - R() * 0.5; x < len / 2; ) { const w = R.range(0.7, 1.2); stone(k, { a: x, b: x + w, seed: R.int(1, 1e6), d: R.range(0.03, 0.045), tone: R.range(0.72, 1) }, rr, -len / 2 - 0.1, len / 2); x += w; }
      }
    });
    // barrel vault
    k.m('sly_dampV', 0.9);
    k.surf(16, 12, (u, v) => { const a = u * PI; return [Math.cos(a) * hw, spring + Math.sin(a) * rise, v * len]; }, { face: (p) => [-p[0], spring - p[1] - 0.1, 0], uv: (u, v) => [v * len, u * 8], pen: (u, v) => { k.occ(0.6 + 0.3 * Math.sin(u * PI)); k.dirt(0.3 + 0.3 * noise2(u * 6, v * 12, 4)); } });
    k.pen();
    for (let z = 3.2; z < len - 1; z += 3.6) {
      k.m(M.dampB, 0.9);
      const pts = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI; pts.push([Math.cos(a) * hw, spring + Math.sin(a) * rise, z]); }
      k.sweep([[-0.22, -0.05], [-0.22, 0.14], [-0.17, 0.2], [0.17, 0.2], [0.22, 0.14], [0.22, -0.05]], pts, { refFn: (i, p) => [-p[0], spring - p[1], 0], inside: [0, 0.05] });
      for (const s of [-1, 1]) { k.blk(s * (hw - 0.08), 0, z, 0.24, spring, 0.44, 0.03); k.rb(s * (hw - 0.12), spring, z, 0.32, 0.14, 0.54, 0.03); }
    }
    // far end: a dark archway
    k.tf(0, 0, len, PI, () => {
      const o = opening(2.4, 3.0, 'round', 0, 8);
      k.m(M.damp, 0.8); k.wall(-hw, 0, hw, h, [{ pts: o.map(([x, y]) => [x, y || -0.01]) }]);
      k.m(M.dampB, 0.9); k.archMould(o, PROF.chamfer(1.6), 0);
      k.m(M.damp, 0.5); k.reveal(o, 0, o, -3, { aoA: 0.7, aoB: 0.1 });
      k.m('black'); k.poly(o, -3); k.m(M.floor, 0.4); k.rectXZ(-1.2, -3, 1.2, 0, 0);
    });
    // wet flags
    k.m('sly_wetfloor');
    k.gridXZ(-hw - 0.1, -SKIN, hw + 0.1, len, 0, 8, 20, (x, z) => { k.occ(lerp(0.6, 1, smoothstep(0, 1.2, Math.min(hw - Math.abs(x), z + 0.3)))); const n = 0.75 + 0.25 * noise2(x * 0.5, z * 0.5, 3); k.c(n); });
    k.pen();
  });
  // torches (in room space)
  for (const [s, z, li] of [[-1, -10.4, 4], [1, -16.5, 4]]) k.tf(s * (hw - 0.02), 2.1, z, -s * PI / 2, () => P.torch(k, { light: li, r: 8, interact: false, size: 0.7, lc: [1, 0.62, 0.38] }));
  // colliders
  room.col(0, -0.5, -8 - len / 2, hw * 2, 0.5, len);
  for (const s of [-1, 1]) room.colWall(s * (hw + 0.2), -8, s * (hw + 0.2), -8 - len, 0, 4, 0.4);
  room.colWall(-hw, -8 - len - 0.2, hw, -8 - len - 0.2, 0, 4, 0.4);
  for (const s of [-1, 1]) room.colWall(s * DOOR.w / 2, -7.9, s * hw, -7.9, 0, 4, 0.2);
}

function standInPassage(room, d, other) {
  const k = room.kit('beyond'); room.kitCfg.beyond = { tier: 0, shadow: false };
  const s = Math.sign(d.out[0]) || 1, c = room.L([other.center[0], room.y, other.center[1]]);
  const L = 7, hw = other.size[1] / 2, H = other.height, sp = 2.5;
  k.tf(s * 17, 0, c[2], s * PI / 2, () => {
    // +z runs away from the room
    const dz = -(d.l[2] - c[2]) * s; // local x of the doorway
    const o = opening(d.w + 0.1, d.h + 0.05, 'rise', Math.min(d.w * 0.6, d.h * 0.45), 8).map(([x, y]) => [x + dz, y || -0.01]);
    k.m(M.stone, 0.5);
    k.wall(-hw, 0, hw, H, [{ pts: o }]);
    for (const e of [-1, 1]) k.tf(e * hw, 0, L / 2, -e * PI / 2, () => k.gridXY(-L / 2, 0, L / 2, sp, 0, 8, 2, (x, y, u) => { const f = 1 - 0.8 * smoothstep(0.3, 1, e > 0 ? u : 1 - u); k.c(f * 0.45); k.occ(0.3 + 0.3 * f); }));
    k.surf(10, 8, (u, v) => { const a = u * PI; return [Math.cos(a) * hw, sp + Math.sin(a) * (H - sp), v * L]; }, { face: (p) => [-p[0], sp - p[1] - 0.1, 0], uv: [5, L], pen: (u, v) => { k.c(0.45 - 0.4 * smoothstep(0.3, 1, v)); k.occ(0.4); } });
    k.m(M.floor); k.gridXZ(-hw, 0, hw, L, 0, 2, 8, (x, z, u, v) => k.c(0.5 - 0.45 * smoothstep(0.2, 1, v)));
    k.pen();
    k.m(M.trim, 0.45);
    for (let z = 2.5; z < L; z += 3.5) { const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * PI; pts.push([Math.cos(a) * hw, sp + Math.sin(a) * (H - sp), z]); } k.sweep([[-0.15, -0.05], [-0.12, 0.15], [0.12, 0.15], [0.15, -0.05]], pts, { refFn: (i, p) => [-p[0], sp - p[1], 0], inside: [0, 0.05] }); }
    k.m('black'); k.rectXY(-hw, 0, hw, H, L, -1);
  });
  room.col(s * (17 + L / 2), -0.5, c[2], L, 0.5, hw * 2);
  for (const e of [-1, 1]) room.colWall(s * 17, c[2] + e * (hw + 0.2), s * (17 + L), c[2] + e * (hw + 0.2), 0, 4, 0.4);
  room.colWall(s * (17 + L), c[2] - hw, s * (17 + L), c[2] + hw, 0, 4, 0.4);
  room.light(s * 19.5, 2.6, c[2], { i: 1.4, r: 5, color: [0.5, 1, 0.7], mode: 'always', flicker: 0.02, vol: 0.3 });
}
