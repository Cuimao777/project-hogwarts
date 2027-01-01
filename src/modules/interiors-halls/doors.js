// Doorways, passages and animated door leaves.
import { Kit, PROF, wallM, basis, m4, v3, offset2, clamp, lerp, smoothstep, PI, TAU, rng, spline, arc2 } from './kit.js';
import { doorGeom, doorShape, doorOutline } from './arch.js';
import { doorOwner, roomOwner } from '../../world/ownership.js';

/** Prepare doorway records for all halls doors and attach them to rooms. */
export function planDoors(W, overrides = {}) {
  const plan = W.ctx.plan, list = [];
  for (const d of plan.doors) {
    if (doorOwner(d) !== 'halls') continue;
    const G = doorGeom(plan, d);
    const D = { ...G, id: d.id, shape: doorShape(d), ...(overrides[d.id] || overrides[d.kind] || {}) };
    if (D.fix) D.fix(D);
    // axis from a to b
    let ax = D.b.p[0] - D.a.p[0], az = D.b.p[1] - D.a.p[1]; D.len = Math.hypot(ax, az);
    if (D.len < 0.3) { ax = D.a.n[0]; az = D.a.n[1]; } else { ax /= D.len; az /= D.len; }
    D.axis = [ax, az];
    D.sides = [];
    for (const [R, e, s] of [[D.A, D.a, 1], [D.B, D.b, -1]]) {
      const room = R && W.byId.get(R.id);
      if (!room) continue;
      const side = Object.create(D);
      side.room = room; side.l = room.L([e.p[0], D.y, e.p[1]]); side.out = room.Ld([ax * s, az * s]); side.sign = s;
      (room.doorways ||= []).push(side); D.sides.push(side);
    }
    list.push(D);
  }
  W.doorList = list;
  return list;
}

function leafOutline(out, x0, x1) {
  // clip outline to [x0,x1]
  const clip = (pts, inside, cut) => { const r = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = inside(a), ib = inside(b); if (ia) r.push(a); if (ia !== ib) r.push(cut(a, b)); } return r; };
  const at = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  let p = clip(out, (q) => q[0] >= x0, at(x0)); p = clip(p, (q) => q[0] <= x1, at(x1));
  return p;
}

/** Oak leaf with iron straps. Built in XY, hinge at x=0 extending toward +x*dir, thickness centred on z=0. */
export function buildLeaf(k, poly, o = {}) {
  const t = o.t || 0.08, R = k.R;
  let x0 = Infinity, x1 = -Infinity, y1 = 0; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const w = x1 - x0, dir = o.dir || 1;
  k.m(o.wood || 'door_oak', o.tint ?? 1);
  k.jitterUV();
  k.slab(poly, -t / 2, t / 2, { back: true, bevel: 0.012 });
  const topAt = (x) => { let b = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length]; if ((x - a[0]) * (x - c[0]) <= 0 && a[0] !== c[0]) b = Math.max(b, lerp(a[1], c[1], (x - a[0]) / (c[0] - a[0]))); } return b; };
  const hx = dir > 0 ? x0 : x1, fx = dir > 0 ? x1 : x0; // hinge x, free x
  for (const s of [1, -1]) {
    k.tf(0, 0, 0, s > 0 ? 0 : PI, () => {
      const X = (x) => x * s; // mirrored frame
      const z = t / 2;
      // plank grooves / ledges
      if (o.style === 'panel') {
        k.m(o.wood || 'oak', 0.9);
        const rows = 3, ph = (Math.min(topAt(hx + dir * 0.05), topAt(fx - dir * 0.05)) - 0.3) / rows;
        for (let r = 0; r < rows; r++) for (let c = 0; c < (w > 1.1 ? 2 : 1); c++) {
          const nc = w > 1.1 ? 2 : 1, pw = (w - 0.24) / nc, cx = x0 + 0.12 + pw * (c + 0.5), cy = 0.15 + ph * (r + 0.5);
          k.rb(X(cx), cy, z + 0.008, pw - 0.1, ph - 0.1, 0.03, 0.012);
          k.rb(X(cx), cy, z + 0.02, pw - 0.22, ph - 0.22, 0.03, 0.014);
        }
      } else {
        // vertical boards relief
        const nb = Math.max(3, Math.round(w / (o.board || 0.22)));
        for (let i = 0; i < nb; i++) {
          const a = x0 + (w * i) / nb + 0.004, b = x0 + (w * (i + 1)) / nb - 0.004;
          const ta = topAt(a + 0.001) - 0.01, tb = topAt(b - 0.001) - 0.01;
          k.m(o.wood || 'oak_old', 0.75 + R() * 0.3); k.jitterUV();
          const q = [[X(a), 0.01], [X(b), 0.01], [X(b), tb], [X(a), ta]];
          k.slab(q, z - 0.005, z + 0.012 + R() * 0.006, { bevel: 0.008, uvf: (p) => [p[0], p[1]] });
        }
        // iron straps
        k.m('iron');
        const ns = o.straps || (y1 > 5 ? 4 : y1 > 3 ? 3 : 2), lim = Math.min(topAt(hx + dir * 0.1), topAt(fx - dir * 0.1));
        const sw = o.strapW || clamp(y1 * 0.025, 0.06, 0.16);
        for (let i = 0; i < ns; i++) {
          const y = lerp(0.35 + y1 * 0.05, lim - 0.3, ns === 1 ? 0.5 : i / (ns - 1)), L = w * (o.full ? 0.98 : 0.8);
          const xa = X(hx), xb = X(hx + dir * L), sg = Math.sign(xb - xa);
          k.rb((xa + xb) / 2, y, z + 0.025, L, sw, 0.025, 0.008);
          if (!o.full) {
            k.slab([[xb, y - sw * 0.5], [xb + sg * sw * 0.8, y - sw * 1.3], [xb + sg * sw * 2.4, y], [xb + sg * sw * 0.8, y + sw * 1.3], [xb, y + sw * 0.5]], z + 0.012, z + 0.036);
            if (o.fancy) for (const u of [-1, 1]) for (const f of [0.35, 0.65]) {
              const cx = xa + sg * L * f, r = sw * 1.6;
              const pts = []; for (let j = 0; j <= 10; j++) { const a = (j / 10) * 4.5, rr = r * (1 - j / 14); pts.push([cx + sg * (Math.sin(a) * rr + j * 0.004), y + u * (r - Math.cos(a) * rr) * 1.0, z + 0.03]); }
              k.pipe(pts, sw * 0.16, 4);
            }
          }
          const nn = Math.floor(L / (sw * 2.2));
          for (let j = 0; j < nn; j++) k.ball(xa + sg * (sw + (j * (L - sw * 2)) / Math.max(1, nn - 1)), y, z + 0.04, sw * 0.2, 1, 5);
        }
        if (o.studs) for (let y = 0.5; y < y1 - 0.4; y += o.studs) for (let i = 0; i < nb; i++) { const x = x0 + (w * (i + 0.5)) / nb; if (y < topAt(x) - 0.25) k.ball(X(x), y, z + 0.02, 0.022 * (o.studS || 1), 1, 5); }
      }
      if (o.handle !== false) {
        k.m(o.handleMat || 'iron');
        const hxp = X(fx - dir * Math.min(0.18 + w * 0.05, w * 0.3)), hy = o.handleY || Math.min(1.1 + y1 * 0.08, 1.6), r = o.ring || clamp(y1 * 0.035, 0.07, 0.2);
        k.tf(hxp, hy, z + 0.02, 0, () => {
          k.slab(Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU, rr = r * (i % 2 ? 0.8 : 1.05); return [Math.cos(a) * rr, Math.sin(a) * rr]; }), 0, 0.015);
          k.ball(0, 0, 0.03, r * 0.3, 1, 8);
          k.tf(0, -r * 0.75, 0.05, [PI / 2 - 0.15, 0, 0], () => k.torus(0, 0, 0, r * 0.8, r * 0.13, 16, 6));
        });
      }
    });
  }
  k.uvOff = [0, 0];
}

/** Passage tunnel between the two sides. */
function buildPassage(W, D, k) {
  const out = doorOutline(D);
  const A = [D.a.p[0], D.y, D.a.p[1]], B = [D.b.p[0], D.y, D.b.p[1]];
  const len = Math.max(D.len, 0.02);
  // frame at A with +z toward B... we build along -z from A? Use frame whose +x is across.
  const ext = D.ext ?? 0.25;
  const M = wallM(A, D.axis[0], D.axis[1]);
  // passages are authored in world space, whatever frame the owner's kit carries
  k.push(); k._setM(M); {
    k.m(D.wallMat || 'stone', 0.9);
    const e0 = D.A.shape === 'round' ? -ext - 0.1 : -0.02, e1 = len + (D.B && D.B.shape === 'round' ? ext + 0.1 : 0.02);
    const segs = Math.max(1, Math.ceil(len / 2));
    for (let i = 0; i < segs; i++) k.reveal(out, lerp(e0, e1, i / segs), out, lerp(e0, e1, (i + 1) / segs), { aoA: 0.8, aoB: 0.8 });
    let hw = 0; for (const p of out) hw = Math.max(hw, Math.abs(p[0]));
    k.m(D.floorMat || 'flag', 0.9); k.rectXZ(-hw - 0.1, e0 - 0.2, hw + 0.1, e1 + 0.2, 0.004);
    if (D.ribs) { k.m(D.trimMat || 'trim'); const inner = offset2(out, -0.08); for (let z = 0.6; z < len - 0.4; z += D.ribs) k.reveal(out, z - 0.2, inner, z - 0.15), k.reveal(inner, z - 0.15, inner, z + 0.15), k.reveal(inner, z + 0.15, out, z + 0.2); }
    if (D.dress) D.dress(k, len, out);
  } k.pop();
  // colliders
  const C = W.ctx.collision, px = -D.axis[1], pz = D.axis[0];
  let hw = D.w / 2; if (D.shape === 'circle') hw = (D.r || Math.max(D.w, D.h) / 2) * 0.8;
  const L = Math.max(len, 0.6), mx = (A[0] + B[0]) / 2, mz = (A[2] + B[2]) / 2, yaw = Math.atan2(D.axis[0], D.axis[1]);
  C.addBox([mx, D.y - 0.25, mz], [hw + 0.3, 0.25, L / 2 + 0.5], { yaw, tag: 'halls:door' });
  if (len > 0.3) for (const s of [-1, 1]) C.addWall([A[0] + px * s * (hw + 0.2), A[2] + pz * s * (hw + 0.2)], [B[0] + px * s * (hw + 0.2), B[2] + pz * s * (hw + 0.2)], D.y, D.y + D.h, 0.4, { tag: 'halls:door' });
}

/**
 * Register an extra doorway that is not in the plan (e.g. a door enclosing a stair).
 * pos = world [x,y,z] at floor centre, dir = [x,z] direction the leaf swings toward. Other fields as in door overrides.
 */
export function addDoor(W, room, o) {
  const d = { id: o.id, kind: o.kind || 'door', width: o.w || 1.6, height: o.h || 2.6, secret: o.secret, pos: o.pos, a: room.id, b: room.id };
  const D = { id: o.id, d, A: room.plan, B: room.plan, a: { p: [o.pos[0], o.pos[2]], n: o.dir }, b: { p: [o.pos[0], o.pos[2]], n: [-o.dir[0], -o.dir[1]] }, len: 0, y: o.pos[1], w: d.width, h: d.height, axis: o.dir, shape: o.shape || doorShape(d), noPassage: true, owner: room.id, ...o };
  D.sides = [{ room }];
  W.doorList.push(D);
  return D;
}

export function buildDoors(W) {
  const ctx = W.ctx;
  for (const D of W.doorList) {
    const home = D.sides[D.sides.length - 1]?.room || D.sides[0]?.room;
    if (!home) continue;
    const owner = W.byId.get(D.owner) || home;
    if (D.len > 0.05 || D.forcePassage) { if (!D.noPassage) buildPassage(W, D, owner.k); }
    const rec = { id: D.id, D, open: false, t: 0, target: 0, leaves: [], locked: !!D.d.secret && D.locked !== false, room: owner, speed: D.speed || 1.2, state: { open: false, locked: false } };
    W.doors.set(D.id, rec);
    const sh = D.shape;
    if ((sh === 'arch' && !D.leaves) || D.noLeaf) { rec.open = true; rec.t = rec.target = 1; rec.fixed = true; rec.state.open = true; continue; }

    // leaf plane
    const at = D.leafAt ?? (D.B ? 0.5 : 0.75);
    let px = lerp(D.a.p[0], D.b.p[0], D.len < 0.3 ? 0 : at), pz = lerp(D.a.p[1], D.b.p[1], D.len < 0.3 ? 0 : at);
    const swing = D.swing ?? 1; // +1 opens toward b
    const yaw = Math.atan2(D.axis[0] * swing, D.axis[1] * swing);
    rec.pos = [px, D.y, pz]; rec.yaw = yaw;
    const F = m4.compose(rec.pos, yaw);
    const out = doorOutline(D);
    let hw = 0; for (const p of out) hw = Math.max(hw, Math.abs(p[0]));
    const custom = D.custom; rec.hw = hw;
    const addLeaf = (build, hinge, motion) => {
      const k = new Kit(4096); k.lightGroup(owner.gid); k.R = rng(D.id + rec.leaves.length);
      build(k);
      const b = ctx.scene.add(k, { name: 'halls.door.' + D.id, layers: D.d.exterior ? 'default' : 'interior', castShadow: true, shadowDistance: 80, dynamic: true, lightGroup: owner.gid });
      W.stats.tris += k.triangleCount; W.stats.verts += k.vcount;
      owner.addBatch(b, D.d.exterior ? 0 : 0);
      if (D.d.exterior) owner.batches.pop();
      const leaf = { b, hinge, motion }; rec.leaves.push(leaf); return leaf;
    };
    if (custom) custom({ W, D, rec, addLeaf, out, hw, F });
    else {
      const dbl = D.double ?? (D.w > 2.6 || D.d.kind === 'double' || D.d.kind === 'great_door');
      const lo = { ...(D.leaf || {}) };
      if (sh === 'circle') Object.assign(lo, { wood: lo.wood || 'honey', straps: 2, handleMat: 'brass', board: 0.18 });
      const inner = out.map(([x, y]) => [x * 0.995, Math.max(0.01, y * 0.997)]);
      const mk = (sgn, x0, x1) => {
        const hinge = sgn > 0 ? -hw : hw;
        const poly = leafOutline(inner, x0, x1).map(([x, y]) => [x - hinge, y]);
        addLeaf((k) => buildLeaf(k, poly, { ...lo, dir: sgn }), [hinge, 0, 0], { type: 'swing', a: -sgn * (D.angle || 1.75) });
      };
      if (dbl) { mk(1, -hw - 1, -0.005); mk(-1, 0.005, hw + 1); } else mk(1, -hw - 1, hw + 1);
    }
    rec.F = F;
    rec.place = (t) => {
      const e = t * t * (3 - 2 * t);
      for (const l of rec.leaves) {
        const m = l.motion; let L;
        if (m.fn) L = m.fn(e, t);
        else if (m.type === 'slide') L = m4.compose([l.hinge[0] + m.d[0] * e, l.hinge[1] + m.d[1] * e, l.hinge[2] + m.d[2] * e]);
        else L = m4.compose(l.hinge, m.a * e);
        l.b.setMatrix(0, m4.multiply(F, L));
      }
    };
    rec.col = ctx.collision.addBox([px, D.y + D.h / 2, pz], [hw, D.h / 2, 0.12], { yaw, tag: 'halls:door:' + D.id });
    const secret = !!D.d.secret;
    rec.state.locked = rec.locked;
    const set = (open, src) => setDoor(W, D.id, open, src);
    rec.item = ctx.interact.register({
      id: 'halls.door.' + D.id, kind: secret ? 'secret' : 'door', position: D.itemPos || [px, D.y + Math.min(1.4, D.h / 2), pz], radius: Math.max(0.8, hw), room: owner.id, width: D.w, height: D.h,
      state: rec.state, tags: [D.d.kind, ...(secret ? [D.d.secret] : [])], doorId: D.id, prompt: D.prompt || '开门 Open',
      actions: {
        open: (c) => set(true, c.source),
        close: (c) => set(false, c.source),
        unlock: (c) => { rec.locked = rec.state.locked = false; return set(true, c.source); },
        use: (c) => { if (D.onUse) D.onUse(rec, c); return set(!rec.open, c.source); },
      },
    });
    W.stats.interact++;
    if (D.startOpen) { rec.open = true; rec.t = rec.target = 1; rec.state.open = true; rec.col.enabled = false; rec.item.prompt = '关门 Close'; }
    rec.place(rec.t);
  }
  ctx.events.on('door:open', (e) => { if (e && W.doors.has(e.id)) setDoor(W, e.id, true, e.source); });
  ctx.events.on('door:close', (e) => { if (e && W.doors.has(e.id)) setDoor(W, e.id, false, e.source); });
}

export function setDoor(W, id, open, src) {
  const rec = W.doors.get(id);
  if (!rec) return false;
  if (rec.fixed) return true;
  open = open === undefined ? true : !!open;
  if (rec.open === open) return true;
  rec.open = open; rec.target = open ? 1 : 0; rec.state.open = open;
  if (open) { rec.locked = rec.state.locked = false; rec.col.enabled = false; }
  if (typeof rec.item.prompt !== 'function') rec.item.prompt = open ? '关门 Close' : rec.D.prompt || '开门 Open';
  rec.auto = src === 'auto' || src === 'npc';
  rec.since = 0;
  const secret = !!rec.D.d.secret;
  W.ctx.events.emit('door:changed', { id, open });
  W.ctx.events.emit('audio:play', { name: open ? (secret ? 'secret_open' : 'door_open') : 'door_close', position: rec.pos, volume: rec.D.w > 4 ? 1 : 0.6 });
  if (W.ctx.clock.frozen || src === 'instant') { rec.t = rec.target; rec.place(rec.t); rec.col.enabled = !open; }
  rec.D.onChange?.(rec, open, src);
  return true;
}

export function updateDoors(W, dt) {
  const cam = W.ctx.camera.position;
  for (const rec of W.doors.values()) {
    if (rec.fixed) continue;
    if (rec.t !== rec.target) {
      const st = (dt * rec.speed) / Math.max(1, rec.D.h * 0.35);
      rec.t = rec.target > rec.t ? Math.min(1, rec.t + st) : Math.max(0, rec.t - st);
      rec.place(rec.t);
      if (rec.t === 0) rec.col.enabled = true;
    }
    if (dt <= 0) continue;
    rec.since = (rec.since || 0) + dt;
    // proximity: doors yield to an approaching walker
    if (W.autoDoors && !rec.D.manual) {
      const dx = cam[0] - rec.pos[0], dz = cam[2] - rec.pos[2], dy = cam[1] - rec.pos[1], d = Math.hypot(dx, dz);
      const near = d < (rec.D.autoR || 2.6 + rec.D.w * 0.4) && dy > -0.5 && dy < Math.max(3, rec.D.h);
      if (near && !rec.open && (!rec.D.d.secret || W.autoSecret)) setDoor(W, rec.id, true, 'auto');
      else if (rec.open && rec.auto && d > 9 + rec.D.w && rec.since > 4 && !rec.D.startOpen) setDoor(W, rec.id, false, 'auto');
    }
  }
}
export { roomOwner };
