// Door leaves: instanced, animated, with colliders. Open for the player, for NPCs and on request.
import { Geo, m4, clamp, lerp, hashString, rng, archPts, TAU } from '../core/geo.js';
import { facadeSpec, W_CASTLE } from '../fabric/shell.js';

const LEAF = new Set(['door', 'heavy', 'double', 'side_door', 'painting', 'barrels', 'secret', 'rope']);

function clipX(poly, x0, x1) {
  const clip = (pts, ins, cut) => { const r = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], ia = ins(a), ib = ins(b); if (ia) r.push(a); if (ia !== ib) r.push(cut(a, b)); } return r; };
  const at = (x) => (a, b) => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
  return clip(clip(poly, (p) => p[0] >= x0, at(x0)), (p) => p[0] <= x1, at(x1));
}
const topAt = (poly, x) => { let y = 0; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) y = Math.max(y, lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))); } return y; };

/** Leaf in XY, hinge at x=0, extending to +x*dir. */
export function leafGeo(g, poly, dir, style) {
  const t = style === 'heavy' ? 0.12 : 0.07;
  let x0 = 1e9, x1 = -1e9, H = 0; for (const p of poly) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); H = Math.max(H, p[1]); }
  const w = x1 - x0, hx = dir > 0 ? x0 : x1, fx = dir > 0 ? x1 : x0;
  if (style === 'stone' || style === 'panel' || style === 'books') {
    const th = style === 'books' ? 0.36 : 0.2;
    g.m(style === 'stone' ? 'stone' : style === 'books' ? 'oak_dark' : 'panel_dark');
    g.prism(poly, -th / 2, th / 2, { bevel: 0.01 });
    for (const s of [1, -1]) g.in(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
      const a = s > 0 ? x0 : -x1, b = s > 0 ? x1 : -x0;
      if (style === 'books') { const n = Math.floor((H - 0.2) / 0.42); for (let i = 0; i < n; i++) { const y = 0.15 + i * 0.42; g.m('oak_dark').bx(a, y - 0.04, th / 2, b, y, th / 2 + 0.06); g.m('books').shelfRow(a + 0.06, b - 0.06, y, 0.38, th / 2 + 0.01, i, i * 0.37); } g.m('oak_dark'); for (const x of [a + 0.03, b - 0.03]) g.bx(x - 0.03, 0, th / 2, x + 0.03, H, th / 2 + 0.07); g.bx(a, H - 0.1, th / 2, b, H, th / 2 + 0.08); }
      else if (style === 'panel') { g.m('oak_dark'); for (const x of [a + 0.05, b - 0.05]) g.bb(x, H / 2, th / 2, 0.1, H, 0.04, 0.01); g.bb((a + b) / 2, H - 0.05, th / 2, w, 0.1, 0.04, 0.01); g.m('brass').ball(b - 0.2, 1.3, th / 2 + 0.03, 0.03, 8); }
      else { g.m('iron').in(b - 0.25, 1.2, th / 2 + 0.01, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.05, 0.01, 10, 4)); }
    });
    return;
  }
  if (style === 'painting') {
    g.m('gold').c(0.75); g.prism(poly, -0.06, 0.06, { bevel: 0.03 }); g.c(1);
    for (const s of [1, -1]) g.in(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
      const a = (s > 0 ? x0 : -x1) + 0.18, b = (s > 0 ? x1 : -x0) - 0.18, cx = (a + b) / 2;
      g.m('velvet').c(0.12, 0.1, 0.07).vrect(a, 0.2, b, H - 0.18, 0.065); g.c(1);
      g.m('oak').vrect(a, 0.2, b, 0.95, 0.07);
      // fruit bowl in relief
      g.in(cx, 1.0, 0.07, 0, () => {
        g.m('silver').lathe([[0.1, 0], [0.25, 0.03], [0.08, 0.1], [0.1, 0.25], [0.6, 0.4], [0.7, 0.55], [0, 0.5]], { seg: 16 });
        const fr = [[-0.4, 0.65, [0.7, 0.1, 0.05]], [-0.1, 0.68, [0.9, 0.45, 0.05]], [0.2, 0.66, [0.6, 0.08, 0.06]], [0.45, 0.64, [0.5, 0.6, 0.1]], [-0.25, 0.9, [0.9, 0.5, 0.08]], [0.3, 0.9, [0.8, 0.15, 0.1]]];
        for (const [x, y, c] of fr) g.m('gloss').c(c).ball(x, y, 0, 0.16, 12);
        g.m('gloss').c(0.55, 0.6, 0.15).lathe([[0, 0], [0.14, 0.05], [0.17, 0.18], [0.1, 0.35], [0.07, 0.45], [0, 0.48]], { x: 0.03, y: 0.75, seg: 12, smooth: true });
        g.c(0.25, 0.08, 0.3); for (let i = 0; i < 12; i++) g.ball(0.55 + (i % 3) * 0.07 - Math.floor(i / 3) * 0.02, 0.55 - Math.floor(i / 3) * 0.08, 0.3, 0.045, 6);
        g.c(1);
      }, [1.2, 1.2, 0.12]);
    });
    return;
  }
  if (style === 'barrel') {
    const r = w / 2, cy = H - r;
    g.in(hx + (dir * w) / 2, cy, 0, [Math.PI / 2, 0, 0], () => { g.m('oak').cyl(0, -0.08, 0, r * 0.98, r * 0.98, 0.16, 24, 3); g.m('iron'); for (const z of [-0.08, 0.08]) g.torus(0, z, 0, r * 0.93, 0.03, 24, 4); g.m('oak_dark'); for (let i = -3; i <= 3; i++) { const x = i * r * 0.26, l = Math.sqrt(r * r * 0.9 - x * x); g.bx(x - 0.008, -0.09, -l, x + 0.008, 0.09, l); } });
    return;
  }
  const wood = style === 'heavy' ? 'oak_dark' : style === 'fine' ? 'walnut' : 'oak';
  g.m(wood).c(0.8); g.prism(poly, -t / 2, t / 2); g.c(1);
  // meeting stile covers the joint between paired leaves
  if (style === 'heavy' && dir > 0 && w > 1.1) { const top = topAt(poly, fx - 0.02); g.c(0.7).bx(fx - 0.03, 0.02, t / 2, fx + 0.04, top - 0.08, t / 2 + 0.025); g.c(1); }
  const lim = Math.min(topAt(poly, hx + dir * 0.05), topAt(poly, fx - dir * 0.05));
  for (const s of [1, -1]) g.in(0, 0, 0, s > 0 ? 0 : Math.PI, () => {
    const X = (x) => x * s, z = t / 2, sg = dir * s;
    if (style === 'fine') {
      g.m(wood); const rows = 3, cols = w > 1.1 ? 2 : 1, ph = (lim - 0.2) / rows, pw = (w - 0.2) / cols;
      for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const cx = X(x0 + 0.1 + pw * (j + 0.5)), cy = 0.1 + ph * (i + 0.5); g.bb(cx, cy, z + 0.01, pw - 0.12, ph - 0.12, 0.03, 0.012); g.bb(cx, cy, z + 0.025, pw - 0.26, ph - 0.26, 0.03, 0.014); }
    } else {
      const nb = Math.max(3, Math.round(w / 0.24));
      for (let i = 0; i < nb; i++) { const a = x0 + (w * i) / nb + 0.005, b = x0 + (w * (i + 1)) / nb - 0.005; g.m(wood).jit(0.25); g.uvOff = [i * 0.31, i * 0.77]; g.prism([[X(a), 0.01], [X(b), 0.01], [X(b), topAt(poly, b) - 0.01], [X(a), topAt(poly, a) - 0.01]], z - 0.005, z + 0.012, { back: false, bevel: g.lod ? 0 : 0.008 }); }
      g.uvOff = [0, 0]; g.c(1).m('iron');
      const ns = style === 'heavy' || H > 3.2 ? 3 : 2;
      for (let i = 0; i < ns; i++) {
        const y = lerp(0.45, lim - 0.35, i / (ns - 1)), L = w * (style === 'heavy' ? 0.97 : 0.75), xa = X(hx);
        g.bx(Math.min(xa, xa + sg * L), y - 0.04, z + 0.01, Math.max(xa, xa + sg * L), y + 0.04, z + 0.03);
        if (g.lod === 0) { const e = xa + sg * L; if (style !== 'heavy') g.prism([[e, y - 0.04], [e + sg * 0.06, y - 0.1], [e + sg * 0.18, y], [e + sg * 0.06, y + 0.1], [e, y + 0.04]], z + 0.01, z + 0.028, { back: false }); for (let k = 0.1; k < L; k += 0.24) g.bx(xa + sg * k - 0.015, y - 0.015, z + 0.03, xa + sg * k + 0.015, y + 0.015, z + 0.045); }
      }
      if (style === 'heavy') { const gx = X((x0 + x1) / 2); g.m('black').vrect(gx - 0.18, 1.6, gx + 0.18, 1.95, z + 0.016); g.m('iron'); for (let k = -1; k <= 1; k++) g.bx(gx + k * 0.1 - 0.012, 1.6, z + 0.01, gx + k * 0.1 + 0.012, 1.95, z + 0.035); }
    }
    const px = X(fx - dir * 0.18), py = 1.1;
    g.m(style === 'fine' ? 'brass' : 'iron');
    g.bb(px, py, z + 0.02, 0.1, 0.16, 0.02, 0.005);
    if (style === 'fine') g.ball(px, py, z + 0.07, 0.035, 8); else g.in(px, py - 0.07, z + 0.045, [Math.PI / 2, 0, 0], () => g.torus(0, 0, 0, 0.075, 0.012, 12, 4));
  });
}

export function createDoors(W, ctx) {
  const L = W.L, C = ctx.collision, doors = new Map(), variants = new Map(), moving = new Set();
  const api = { doors, auto: !ctx.isCapture, list: [] };
  const grid = new Map(), gk = (x, z) => Math.floor(x / 16) * 4096 + Math.floor(z / 16);

  function variant(spec, style, dbl, custom) {
    if (custom) { let v = variants.get(custom.key); if (!v) { v = { key: custom.key, spec, style, dbl, custom, leaves: [], n: 0 }; variants.set(custom.key, v); } v.n++; return v; }
    const key = `${style}|${spec.shape}|${spec.w.toFixed(2)}|${spec.h.toFixed(2)}|${dbl}|${spec.pts.length}|${(spec.pts[1]?.[1] || 0).toFixed(2)}`;
    let v = variants.get(key);
    if (!v) { v = { key, spec, style, dbl, leaves: [], n: 0 }; variants.set(key, v); }
    v.n++; return v;
  }

  /**
   * Add a door. o: {id, pos:[x,y,z], dir:[x,z] swing direction, spec, style, cell, secret, locked, kind}
   * Optional: leaf {key, parts=1, build(g, spec, i), motion(eased, d, i) -> local matrix} for a bespoke leaf centred on pos;
   * speed (1/s), autoClose (s), refuse(c, d) -> true when the refusal was explained, canClose(c, d), sound.
   */
  function add(o) {
    const spec = o.spec, style = o.style || 'oak';
    const dbl = o.leaf ? false : o.double ?? (spec.w > 2.3 && !['painting', 'barrel', 'stone', 'panel', 'books', 'rope'].includes(style));
    const d = { id: o.id, pos: o.pos, dir: o.dir, yaw: Math.atan2(o.dir[0], o.dir[1]), w: spec.w, h: spec.h, spec, style, dbl, open: false, t: 0, target: 0, secret: !!o.secret, locked: !!o.locked, since: 0, autoBy: null, cell: o.cell, o, state: { open: false, locked: !!o.locked } };
    d.slide = o.slide ?? (style === 'stone');
    if (style !== 'rope' && style !== 'none') { d.v = variant(spec, style, dbl, o.leaf); d.vi = d.v.n - 1; }
    d.col = C.addBox([o.pos[0], o.pos[1] + spec.h / 2, o.pos[2]], [(o.colW || spec.w) / 2, spec.h / 2, o.colD || 0.1], { yaw: d.yaw, tag: 'int:door:' + o.id, walkable: false });
    doors.set(o.id, d); api.list.push(d);
    const k = gk(o.pos[0], o.pos[2]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(d);
    const prompt = o.prompt || (d.secret ? '推开暗门 Open secret door' : '开门 Open');
    d.prompt = prompt;
    if (o.interact !== false) d.item = ctx.interact.register({
      id: 'interiors.door.' + o.id, kind: d.secret ? 'secret' : 'door', position: [o.pos[0], o.pos[1] + Math.min(1.3, spec.h / 2), o.pos[2]], radius: Math.max(0.7, spec.w / 2), room: o.room, state: d.state,
      doorId: o.id, normal: [o.dir[0], 0, o.dir[1]], width: spec.w, height: spec.h, tags: [spec.kind || 'door', ...(o.tags || [])], prompt,
      actions: {
        open: (c) => { if (o.refuse && o.gate && !o.gate(c) && o.refuse(c, d)) return true; if (d.locked && !c.spell && c.source !== 'npc' && c.source !== 'cinematic') { if (d.secret && !o.hardLock) { d.locked = d.state.locked = false; } else return false; } if (o.gate && !o.gate(c)) return false; return set(d, true, c.source || 'player'); },
        close: (c) => (o.canClose && !o.canClose(c, d) ? true : set(d, false, c.source || 'player')),
        unlock: (c) => { if (o.gate && !o.gate(c)) return false; d.locked = d.state.locked = false; return set(d, true, c.source || 'player'); },
        use: (c) => { if (d.open) return o.canClose && !o.canClose(c, d) ? true : set(d, false, 'player'); if (o.refuse && o.gate && !o.gate(c) && o.refuse(c, d)) return true; if (o.gate && !o.gate(c)) return false; if (d.locked && o.hardLock) return false; d.locked = d.state.locked = false; return set(d, true, c.source || 'player'); },
      },
    });
    if (o.startOpen) { d.open = d.state.open = true; d.t = d.target = 1; d.col.enabled = false; d.rest = true; if (d.item) d.item.prompt = '关门 Close'; }
    return d;
  }

  function place(d) {
    if (!d.v?.leaves[0]?.batch) return;
    const e = d.t * d.t * (3 - 2 * d.t), hw = d.w / 2;
    d.F ||= m4.compose(d.pos, d.yaw);
    d.v.leaves.forEach((lf, i) => {
      let M;
      if (d.o.leaf) M = d.o.leaf.motion(e, d, i);
      else if (d.slide) M = m4.compose([-hw - e * d.w * 0.95, 0, -0.12 * Math.min(1, e * 4)]);
      else if (d.style === 'books' || d.style === 'panel') M = m4.compose([-hw, 0, 0], -1.75 * e);
      else M = i === 0 ? m4.compose([-hw, 0, 0], -1.65 * e) : m4.compose([hw, 0, 0], 1.65 * e);
      lf.batch.setMatrix(d.vi, m4.multiply(d.F, M));
    });
  }

  function set(d, open, src = 'api') {
    if (typeof d === 'string') d = doors.get(d);
    if (!d) return false;
    open = open === undefined ? true : !!open;
    if (open && d.o.gate && src !== 'force' && src !== 'instant' && !d.o.gate({ source: src })) return false;
    d.since = 0;
    if (d.open === open) return true;
    d.open = open; d.target = open ? 1 : 0; d.state.open = open;
    if (open) { d.locked = d.state.locked = false; d.col.enabled = false; }
    d.autoBy = src === 'auto' || src === 'npc' ? src : null;
    if (d.item && typeof d.item.prompt !== 'function') d.item.prompt = open ? '关门 Close' : d.prompt;
    ctx.events.emit('door:changed', { id: d.id, open });
    const cam = ctx.camera.position, near = Math.hypot(cam[0] - d.pos[0], cam[1] - d.pos[1], cam[2] - d.pos[2]) < 40;
    if (near && src !== 'instant' && d.o.sound !== false) ctx.events.emit('audio:play', { name: d.o.sound || (open ? (d.secret ? 'secret_open' : 'door_open') : 'door_close'), position: d.pos, volume: d.w > 2.5 ? 0.9 : 0.55 });
    d.o.onChange?.(open, d);
    if (ctx.clock.frozen || src === 'instant' || !near) { d.t = d.target; place(d); d.col.enabled = !open; moving.delete(d); }
    else moving.add(d);
    if (open || d.t === 0) W.R?.doorChanged?.(d, open);
    return true;
  }

  // ---- doors from the layout
  const styleFor = (kind, A, B) => {
    if (kind === 'heavy') return 'heavy'; if (kind === 'painting') return 'painting'; if (kind === 'barrels') return 'barrel'; if (kind === 'rope') return 'rope';
    if (kind === 'double') return 'fine';
    const k = (A.circ ? B : A).kind; return ['office', 'quarters', 'staff', 'study', 'library', 'gallery'].includes(k) ? 'fine' : 'oak';
  };
  for (const l of L.links) {
    if (l.off || l.foreign || !LEAF.has(l.kind)) continue;
    let P;
    if (l.direct) P = l.portals.find((p) => p.lead) || l.portals[0];
    else P = l.portals.find((p) => p.space === l.B && !l.B.circ) || l.portals.find((p) => p.space === l.A && !l.A.circ) || l.portals[0];
    if (!P && !l.facade) continue;
    const ov = W.doorOv[l.id] || {};
    if (ov.none) continue;
    if (l.facade) {
      const fit = W_CASTLE.on && l.door;
      const spec = fit ? facadeSpec(l) : W.doorSpec(P || { link: l, space: l.A, width: l.width, height: l.height, kind: l.kind });
      const { p, dir } = l.facade, inset = fit ? 0.62 : 0.5;
      add({ id: l.id, pos: [p[0] - dir[0] * inset, l.A.y, p[1] - dir[1] * inset], dir: [-dir[0], -dir[1]], spec, style: 'heavy', cell: W.bySpace.get(l.A), room: l.A.id, exterior: true, link: l });
      continue;
    }
    const spec = W.doorSpec(P); spec.leaf = true;
    let x = P.p[0], z = P.p[1], dir = [P.n[0], P.n[1]];
    if (l.direct && P.twin) {
      x = (P.p[0] + P.twin.p[0]) / 2; z = (P.p[1] + P.twin.p[1]) / 2;
      // swing into the room rather than the corridor
      const into = P.space.circ && !P.twin.space.circ ? P.twin : !P.space.circ && P.twin.space.circ ? P : P.twin;
      dir = [into.n[0], into.n[1]];
      if (l.kind === 'painting') dir = [-dir[0], -dir[1]];
    } else { x -= P.n[0] * 0.15; z -= P.n[1] * 0.15; if (P.axis && Math.abs(P.axis[0] * P.n[0] + P.axis[1] * P.n[1]) < 0.97) continue; }
    const other = P.other?.F ? P.other : l.B;
    const h = (hashString(l.id) % 100) / 100;
    const target = P.space.circ ? other : P.space;
    const ajar = l.kind === 'door' && !target.named && h < (target.kind === 'classroom' ? 0.45 : 0.2);
    add({ id: l.id, pos: [x, P.y ?? l.A.y, z], dir: ov.flip ? [-dir[0], -dir[1]] : dir, spec, style: ov.style || styleFor(l.kind, l.A, l.B), cell: W.bySpace.get(target) || W.bySpace.get(P.space), room: target.id, secret: !!l.secret, locked: !!ov.locked, hardLock: !!ov.locked, startOpen: ov.open ?? (ajar || l.kind === 'double'), prompt: ov.prompt || (l.kind === 'painting' ? '挠一挠梨子 Tickle the pear' : l.kind === 'barrels' ? '敲击酒桶 Tap the barrel' : l.kind === 'rope' ? '解开绳索 Unhook the rope' : undefined), link: l, manual: ov.manual });
  }

  api.add = add; api.set = set; api.get = (id) => doors.get(id); api.place = place;
  /** Drive the emissive level of a bespoke leaf. */
  api.glow = (d, k) => { d.glowK = k; if (d.v) for (const lf of d.v.leaves) lf.batch.setParams(d.vi, d.cell?.slot || 0, 1, k, 0); };

  /** Create GPU batches once every door is known. */
  api.finish = () => {
    for (const v of variants.values()) {
      if (v.leaves.length) continue;
      if (v.custom) {
        for (let i = 0; i < (v.custom.parts || 1); i++) {
          const mk = (lod) => { const g = new Geo(2048, { lod, rng: rng(v.key) }); v.custom.build(g, v.spec, i); return g; };
          const batch = ctx.scene.addInstances([{ mesh: mk(0), distance: 24 }, { mesh: mk(1), distance: 90 }], { name: 'int.door', capacity: v.n, count: v.n, dynamic: false, layers: 'interior', castShadow: false, maxDistance: 90, boundsPadding: 1 });
          v.leaves.push({ batch });
        }
        continue;
      }
      const hw = v.spec.w / 2, inner = v.spec.pts.map(([x, y]) => [x * 0.99, Math.max(0.01, y * 0.995)]);
      const parts = v.dbl ? [[clipX(inner, -hw - 1, -0.005).map(([x, y]) => [x + hw, y]), 1], [clipX(inner, 0.005, hw + 1).map(([x, y]) => [x - hw, y]), -1]] : [[inner.map(([x, y]) => [x + hw, y]), 1]];
      for (const [poly, dir] of parts) {
        const mk = (lod) => { const g = new Geo(2048, { lod, rng: rng(v.key) }); leafGeo(g, poly, dir, v.style); return g; };
        const batch = ctx.scene.addInstances([{ mesh: mk(0), distance: 22 }, { mesh: mk(1), distance: 90 }], { name: 'int.door', capacity: v.n, count: v.n, dynamic: false, layers: 'interior', castShadow: false, maxDistance: 90, boundsPadding: 1 });
        v.leaves.push({ batch });
      }
    }
    for (const d of api.list) if (d.v) { for (const lf of d.v.leaves) lf.batch.setParams(d.vi, d.cell?.slot || 0, d.glowK !== undefined ? 1 : 0, d.glowK || 0, 0); place(d); }
  };

  ctx.events.on('door:open', (e) => { const d = e && doors.get(e.id); if (!d) return; if (e.unlock || e.spell) d.locked = d.state.locked = false; if (d.locked && e.source !== 'npc') return; if (d.locked && d.o.hardLock) return; set(d, true, e.source || 'event'); });
  ctx.events.on('door:close', (e) => { const d = e && doors.get(e.id); if (!d) return; if (e.source === 'npc' && (d.rest || (d.open && !d.autoBy))) return; set(d, false, e.source || 'event'); });

  const near = (p, r, fn) => { for (let i = Math.floor((p[0] - r) / 16); i <= Math.floor((p[0] + r) / 16); i++) for (let j = Math.floor((p[2] - r) / 16); j <= Math.floor((p[2] + r) / 16); j++) { const l = grid.get(i * 4096 + j); if (l) for (const d of l) fn(d); } };
  let acc = 0, nacc = 0;
  api.update = (dt) => {
    if (dt <= 0) return;
    for (const d of moving) {
      const st = (dt * (d.o.speed || (d.secret ? 0.6 : d.w > 2.5 ? 0.8 : 1.5)));
      d.t = d.target > d.t ? Math.min(1, d.t + st) : Math.max(0, d.t - st);
      place(d);
      if (d.t === d.target) { moving.delete(d); if (!d.open) { d.col.enabled = true; W.R?.doorChanged?.(d, false); } }
    }
    acc += dt; nacc += dt;
    if (acc < 0.15) return;
    const step = acc; acc = 0;
    const gp = ctx.services.get('gameplay'), pl = gp?.player;
    const cam = ctx.camera.position, p = pl?.active && pl.position ? pl.position : [cam[0], cam[1] - 1.6, cam[2]];
    const walking = pl ? !!pl.active || gp.mode === 'explore' : true;
    let npcs = null;
    if (nacc > 0.5) { nacc = 0; const N = ctx.services.get('npcs'); try { npcs = N?.query?.(cam, 30) || null; } catch { npcs = null; } }
    near(p, 30, (d) => {
      d.since += step;
      const dist = Math.hypot(d.pos[0] - p[0], d.pos[2] - p[2]), dy = Math.abs(d.pos[1] - p[1]);
      if (api.auto && walking && !d.open && !d.secret && !d.locked && !d.o.manual && dy < 2 && dist < 1.5 + d.w * 0.4) { set(d, true, 'auto'); return; }
      if (npcs && !d.open && !d.o.hardLock && Math.abs(d.pos[1] - cam[1]) < 8) for (const n of npcs) { const q = n.position || n.pos; if (q && Math.abs(q[1] - d.pos[1]) < 1.5 && Math.abs(q[0] - d.pos[0]) < 2.2 && Math.abs(q[2] - d.pos[2]) < 2.2) { set(d, true, 'npc'); return; } }
      if (d.open && d.o.autoClose && !d.autoBy && !d.rest && d.since > d.o.autoClose && (dist > 7 || dy > 3)) { if (npcs && npcs.some((n) => { const q = n.position || n.pos; return q && Math.abs(q[0] - d.pos[0]) < 4 && Math.abs(q[2] - d.pos[2]) < 4 && Math.abs(q[1] - d.pos[1]) < 2; })) { d.since = d.o.autoClose - 3; return; } set(d, false, 'auto'); return; }
      if (d.open && d.autoBy && !d.rest && d.since > 6 && (dist > 6 || dy > 3)) {
        if (d.autoBy === 'npc') { if (!npcs) return; if (npcs.some((n) => { const q = n.position || n.pos; return q && Math.abs(q[0] - d.pos[0]) < 4 && Math.abs(q[2] - d.pos[2]) < 4 && Math.abs(q[1] - d.pos[1]) < 2; })) { d.since = 3; return; } }
        set(d, false, 'auto');
      }
    });
  };
  api.openAll = (on = true, filter) => { for (const d of api.list) if (!filter || filter(d)) set(d, on, 'instant'); };
  return api;
}
