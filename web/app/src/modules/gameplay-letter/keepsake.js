// A sealed letter waiting in the world, on an old post-stand beside the approach
// to the front doors. Built from engine primitives only.
const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };

function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
const xz = (p) => (p.length > 2 ? [p[0], p[2]] : p);

/** Find level, unobstructed ground near `from`, off the paths. */
function findSpot(ctx, from, cands, { avoidPaths = true } = {}) {
  const C = ctx.collision, P = ctx.plan;
  const g0 = C.groundAt(from[0], from[2], from[1] + 3).y;
  const y0 = isFinite(g0) ? g0 : from[1];
  const segs = [];
  if (avoidPaths) for (const p of P.paths || []) for (let i = 1; i < (p.points || []).length; i++) {
    const a = xz(p.points[i - 1]), b = xz(p.points[i]);
    if (segDist(from[0], from[2], a, b) < 40) segs.push([a, b, (p.width || 3) / 2 + 0.8]);
  }
  safe(() => { for (const e of ctx.nav.edges.values()) {
    const A = ctx.nav.getNode(e.a)?.pos, B = ctx.nav.getNode(e.b)?.pos; if (!A || !B || Math.abs(A[1] - y0) > 6) continue;
    const pts = [A, ...(e.points || []), B];
    for (let i = 1; i < pts.length; i++) if (segDist(from[0], from[2], xz(pts[i - 1]), xz(pts[i])) < 40) segs.push([xz(pts[i - 1]), xz(pts[i]), 1.3]);
  } });
  for (const [dx, dz] of cands) {
    const x = from[0] + dx, z = from[2] + dz;
    const y = C.groundAt(x, z, y0 + 2).y;
    if (!isFinite(y) || Math.abs(y - y0) > 1.5 || y < 0.5) continue;
    if (segs.some(([a, b, r]) => segDist(x, z, a, b) < r)) continue;
    let flat = true;
    for (const [ox, oz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) if (Math.abs(C.groundAt(x + ox, z + oz, y + 1).y - y) > 0.2) flat = false;
    if (!flat) continue;
    if (C.query([x - 0.7, y + 0.25, z - 0.7], [x + 0.7, y + 2.2, z + 0.7]).length) continue;
    if (ctx.interact.query([x, y + 1, z], 2.5).length) continue;
    // reachable on foot from the anchor
    const d = [dx, y - y0, dz], L = Math.hypot(...d);
    if (L > 0.5 && C.raycast([from[0], y0 + 1.2, from[2]], d.map((v) => v / L), L, { terrain: false })) continue;
    return [x, y, z];
  }
  return null;
}

function materials(ctx) {
  const M = ctx.materials;
  M.register('letter_parchment', { color: [0.50, 0.39, 0.25], color2: [0.40, 0.29, 0.17], pattern: 'noise', scale: 8, roughness: 0.75, emissive: [1, 0.62, 0.28], emissiveIntensity: 0.035, doubleSided: true, translucency: 0.4 });
  M.register('letter_wax', { color: [0.32, 0.035, 0.025], roughness: 0.35, emissive: [1, 0.4, 0.12], emissiveIntensity: 0.08 });
  M.register('letter_ink', { color: [0.05, 0.035, 0.025], roughness: 0.6, doubleSided: true });
  M.register('letter_edge', { color: [0.36, 0.26, 0.15], roughness: 0.8, doubleSided: true });
}

function standMesh(ctx) {
  const b = ctx.mesh();
  b.material('stone_mossy').moss(0.5);
  b.lathe([[0, -0.3], [0.42, -0.3], [0.42, 0.08], [0.36, 0.14], [0.26, 0.16], [0.24, 0.24], [0, 0.24]], { seg: 8, flat: true });
  b.moss(0).material('wood_dark');
  b.lathe([[0.11, 0.22], [0.12, 0.28], [0.08, 0.34], [0.065, 0.5], [0.085, 0.56], [0.06, 0.62], [0.055, 0.9], [0.09, 0.96], [0.1, 1.0], [0, 1.02]], { seg: 14 });
  b.material('brass'); b.cylinder(0, 0.545, 0, 0.09, 0.09, 0.03, 14); b.cylinder(0, 0.3, 0, 0.105, 0.1, 0.025, 14);
  // sloped desk, facing +Z
  b.at([0, 1.06, 0], [0.38, 0, 0], () => {
    b.material('wood_oak'); b.box(0, 0, 0, 0.56, 0.035, 0.40);
    b.material('wood_dark'); b.box(0, 0.03, 0.19, 0.56, 0.03, 0.025); b.box(0, -0.04, -0.02, 0.3, 0.05, 0.24);
    b.material('brass'); for (const s of [-1, 1]) for (const t of [-1, 1]) b.box(s * 0.265, 0.019, t * 0.185, 0.035, 0.004, 0.035);
    // a few older letters beneath, long unanswered
    b.material('letter_edge');
    [[-0.12, 0.05, 0.3], [0.13, -0.02, -0.4], [0.02, 0.08, 0.1]].forEach(([x, z, r], i) => b.at([x, 0.02 + i * 0.006, z], r, () => { b.color(1 - i * 0.1, 1 - i * 0.1, 1 - i * 0.12); b.box(0, 0, 0, 0.2, 0.006, 0.13); }));
    b.color(1, 1, 1);
  });
  return b;
}

function envelopeMesh(ctx) {
  const b = ctx.mesh(), w = 0.15, h = 0.105, t = 0.005;
  b.material('letter_parchment'); b.box(0, 0, 0, w * 2, h * 2, t * 2);
  const z = t + 0.0015;
  b.material('letter_edge');
  b.beam([-w, h, z], [0, 0.012, z], 0.004, 0.002); b.beam([w, h, z], [0, 0.012, z], 0.004, 0.002);
  b.beam([-w, -h, -z], [0, 0, -z], 0.003, 0.002); b.beam([w, -h, -z], [0, 0, -z], 0.003, 0.002);
  b.material('letter_wax');
  b.at([0, 0.018, z], [Math.PI / 2, 0, 0], () => b.lathe([[0.03, 0], [0.031, 0.004], [0.026, 0.009], [0.02, 0.006], [0, 0.006]], { seg: 14 }));
  b.material('gold'); b.at([0, 0.018, z + 0.0065], [Math.PI / 2, 0, 0], () => b.cylinder(0, 0, 0, 0.011, 0.011, 0.001, 5));
  b.material('letter_ink');
  for (let i = 0; i < 9; i++) { const x = -0.09 + i * 0.021, hh = 0.008 + ((i * 7) % 5) * 0.003; b.beam([x, -0.05, z], [x + 0.012, -0.05 + hh, z], 0.003, 0.001); b.beam([x + 0.012, -0.05 + hh, z], [x + 0.018, -0.052, z], 0.003, 0.001); }
  b.beam([-0.08, -0.072, z], [0.08, -0.068, z], 0.002, 0.001);
  return b;
}

export function placeKeepsake(ctx, onUse) {
  const P = ctx.plan, T = ctx.terrain;
  const spots = [];
  const spawn = P.anchor?.('player_spawn')?.pos || [0, (P.G || 64) - 3, -112];
  const from = [spawn[0], safe(() => T.heightAt(spawn[0], spawn[2] - 2), spawn[1]), spawn[2] - 2];
  const ring = (list) => list.flatMap(([x, z]) => [[x, z], [-x, z]]);
  const a = findSpot(ctx, from, ring([[7, 3], [8, 1], [9, 4], [7.5, -1], [10, 0], [11, 5], [6, -4], [12, 2], [9, -5], [14, 0], [5, 6]]));
  if (a) spots.push({ id: 'front', pos: a, face: from });
  if (!spots.length) return null;
  materials(ctx);
  const items = spots.map((s) => {
    const yaw = Math.atan2(s.face[0] - s.pos[0], s.face[2] - s.pos[2]);
    const at = [s.pos[0], s.pos[1] + 1.36, s.pos[2]];
    const stand = ctx.scene.add(standMesh(ctx), { name: 'letter.stand', position: s.pos, rotation: yaw, maxDistance: 160, shadowDistance: 60 });
    const env = ctx.scene.add(envelopeMesh(ctx), { name: 'letter.keepsake', position: at, rotation: yaw, dynamic: true, maxDistance: 120, castShadow: false });
    const col = safe(() => ctx.collision.addCylinder(s.pos, 0.3, 1.1, { tag: 'letter:stand' }), null);
    const light = ctx.lights.add({ position: [at[0] + Math.sin(yaw) * 0.5, at[1] + 0.5, at[2] + Math.cos(yaw) * 0.5], color: [1, 0.68, 0.36], intensity: 0.35, radius: 3.5, flicker: 0.05, tag: 'letter' });
    const motes = safe(() => ctx.particles.createEmitter({ position: at, rate: 5, radius: 0.18, velocity: [0, 0.18, 0], speed: 0.06, life: 3, size: 0.018, sizeEnd: 0.004, color: [1, 0.75, 0.4], colorEnd: [1, 0.5, 0.2], intensity: 4, shape: 'glow', turbulence: 0.3, drag: 0.5, fadeIn: 0.3, maxDistance: 50 }), null);
    const it = ctx.interact.register({ id: 'letter.keepsake.' + s.id, kind: 'prop', position: at, radius: 0.45, reach: 3.5, tags: ['letter'], prompt: '拆开这封迟到的信 Open the long-lost letter',
      actions: { use(c) { if (c?.source && c.source !== 'player') return false; ctx.events.emit('audio:play', { name: 'page', position: at, volume: 0.6 }); setTimeout(onUse, 0); return true; } } });
    return { id: s.id, pos: s.pos, at, yaw, stand, env, col, light, motes, it };
  });
  return {
    items,
    update() {
      const cam = ctx.camera.position, t = ctx.clock.time;
      for (const k of items) {
        if (Math.abs(cam[0] - k.at[0]) > 60 || Math.abs(cam[2] - k.at[2]) > 60) continue;
        k.env.setTransform(0, [k.at[0], k.at[1] + Math.sin(t * 1.3) * 0.03, k.at[2]], [-0.45 + Math.sin(t * 0.9) * 0.05, k.yaw + Math.sin(t * 0.5) * 0.3, Math.sin(t * 0.7) * 0.06], 0.85);
      }
    },
    remove() { for (const k of items) { k.stand.remove(); k.env.remove(); k.light.remove(); k.motes?.remove(); if (k.col) ctx.collision.remove(k.col); ctx.interact.unregister(k.it); } },
  };
}
