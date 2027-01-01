// A few modest clusters of interactive props outdoors, so that every spell has something to work on.
import { v3, Q, rng, TAU, clamp } from './util.js';
import { MODELS } from './propmodels.js';

export function scatterProps(M) {
  const { ctx, props: PR } = M, P = ctx.plan, T = ctx.terrain, C = ctx.collision;
  const sites = [];

  // nav segments near a point, for clearance
  const segsNear = (x, z, R) => {
    const out = [];
    for (const e of ctx.nav.edges.values()) {
      const a = ctx.nav.getNode(e.a), b = ctx.nav.getNode(e.b); if (!a || !b) continue;
      if (Math.min(Math.hypot(a.pos[0] - x, a.pos[2] - z), Math.hypot(b.pos[0] - x, b.pos[2] - z)) > R + (e.length || 0)) continue;
      const pts = [a.pos, ...(e.points || []), b.pos];
      for (let i = 1; i < pts.length; i++) out.push([pts[i - 1], pts[i], (e.width || 2) / 2]);
    }
    return out;
  };
  const segD = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = dx * dx + dz * dz || 1, t = clamp(((x - a[0]) * dx + (z - a[2]) * dz) / l, 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t); };
  const groundAt = (x, z, yHint) => { const g = C.groundAt(x, z, yHint + 1.5); return isFinite(g.y) ? g.y : T.heightAt(x, z); };

  const svc = (n) => ctx.services.get(n);
  const anchors = Object.values(P.anchors || {}).filter((q) => q && q.pos && q.pos.length === 3);
  const places = (() => { try { return Object.values(svc('grounds')?.places || {}).filter((q) => q && q.position && q.radius); } catch { return []; } })();

  // How overgrown a patch of ground is likely to be: props should stand on lawn, shingle or trodden earth.
  const land = svc('landscape');
  const overgrowth = (x, y, z) => {
    if (!land?.sampleAt) return 0;
    try {
      const q = land.sampleAt(x, z); if (!q) return 0;
      const bio = land.biomeAt?.(x, z); if (bio === 'grounds') return 0; if (bio === 'reedbed') return 8;
      const wild = 1 - (q.lawn || 0), bare = y < 1.1 ? 0.15 : y < 1.8 ? 0.6 : 1;
      return bare * (wild * (1.2 + 3 * clamp(((q.moist || 0) - 0.5) / 0.3, 0, 1)) * (1 - 0.6 * (q.canopy || 0)) + 4 * (q.bracken || 0) + 3 * (q.heather || 0) + 2 * (q.scree || 0)) + (q.streamDistance < 8 ? 4 : 0);
    } catch { return 0; }
  };
  // Reed stands and boulders have no colliders until the camera is near; read their instances where we can.
  const clutter = (cx, cz, R2, clear, avoid) => {
    try {
      const B = ctx.scene.batches || ctx.scene.scene?.batches || ctx.renderer?.scene?.batches || [];
      for (const b of B) {
        if (!b || !b.count || b.owner === ctx.id || !/reed|boulder/i.test(b.name || '')) continue;
        const reed = /reed/i.test(b.name), f = b.data, o0 = b.dataOffset; if (!f || o0 === undefined) continue;
        const st = b.count > 1 ? (b._o ? b._o(1) - b._o(0) : 24) : 24;
        for (let i = 0; i < b.count; i++) {
          const o = o0 + i * st, x = f[o + 3], z = f[o + 11];
          if (Math.abs(x - cx) > R2 || Math.abs(z - cz) > R2) continue;
          const s = Math.hypot(f[o], f[o + 1], f[o + 2]);
          if (reed) avoid.push([x, z, clear + 3]); else if (s > 0.35) avoid.push([x, z, clear * 0.8 + s]);
        }
      }
    } catch {}
  };

  function findSpot(cx, cz, yHint, { search = 14, clear = 2.6, court = false, minY = 0.6, maxY = 1e9, rough: maxRough = 0.7, prefer, ignore = [], samples, accept } = {}) {
    const segs = segsNear(cx, cz, search + 10), info = { lock: 0, rock: 0, path: 0 };
    for (const p of P.paths || []) { const sm = p.samples || []; for (let i = 1; i < sm.length; i++) if (Math.hypot(sm[i][0] - cx, sm[i][2] - cz) < search + 20) segs.push([sm[i - 1], sm[i], (p.width || 2) / 2]); }
    const avoid = [], R2 = search + 12;
    const near = (x, z, r = 0) => Math.hypot(x - cx, z - cz) < R2 + r;
    try { for (const t of svc('landscape')?.treesNear?.([cx, 0, cz], R2 + 10, { shrubs: true, limit: 400 }) || []) { const p = t.position || t.pos; if (p) avoid.push([p[0], p[2], (t.shrub ? (t.crownRadius || 0.8) * 0.8 : (t.trunkRadius || 0.4) * (t.giant ? 2.5 : 1.3)) + clear * 0.85]); } } catch {}
    try { for (const t of svc('grounds')?.getSeats?.([cx, yHint ?? T.heightAt(cx, cz), cz], R2) || []) if (t.pos) avoid.push([t.pos[0], t.pos[2], clear + 0.5]); } catch {}
    for (const q of anchors) if (near(q.pos[0], q.pos[2]) && (yHint === undefined || Math.abs(q.pos[1] - yHint) < 6) && !(q.tags || []).some((t) => t === 'perch' || t === 'grounds' || t === 'courtyard')) avoid.push([q.pos[0], q.pos[2], clear + ((q.tags || []).some((t) => t === 'spawn' || t === 'gather') ? 3 : 0.8)]);
    for (const q of places) if (!ignore.includes(q.id) && q.radius <= 30 && near(q.position[0], q.position[2], q.radius)) avoid.push([q.position[0], q.position[2], q.radius * 0.8 + clear]);
    for (const d of P.doors) if (d.exterior && near(d.pos[0], d.pos[2])) avoid.push([d.pos[0], d.pos[2], clear + 3]);
    for (const q of sites) avoid.push([q.position[0], q.position[2], 12]);
    if (!court) clutter(cx, cz, R2, clear, avoid);
    let best = null, bs = 1e9;
    const N = samples || (search > 16 ? 160 : 110);
    for (let i = 0; i < N; i++) {
      const r = search * Math.sqrt(i / N), a = i * 2.39996, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      if (avoid.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2]) || (accept && !accept(x, z))) continue;
      const g = C.groundAt(x, z, (yHint ?? T.heightAt(x, z)) + 1.5), y = isFinite(g.y) ? g.y : T.heightAt(x, z);
      if (y < minY || y > maxY || (yHint !== undefined && Math.abs(y - yHint) > 2.5)) continue;
      if (!court && g.collider && y - T.heightAt(x, z) > 0.25) continue; // not on top of somebody's wall or deck
      let lo = y, hi = y;
      for (let k = 0; k < 12; k++) { const rr = k < 8 ? clear : clear * 0.5, an = k * 0.785 + (k < 8 ? 0 : 0.4), h = groundAt(x + Math.cos(an) * rr, z + Math.sin(an) * rr, y); lo = Math.min(lo, h); hi = Math.max(hi, h); }
      const rough = hi - lo; if (rough > maxRough || lo < minY * 0.5) continue;
      if (C.query([x - clear, y + 0.2, z - clear], [x + clear, y + 2.8, z + clear], undefined, []).length) continue;
      if (P.insideInterior(x, y + 1, z, 1.5)) continue;
      if (!court && T.buildingDistance(x, z) < clear + 1) continue;
      let nd = 1e9; for (const s of segs) if (Math.abs(s[0][1] - y) < 4) nd = Math.min(nd, segD(x, z, s) - s[2]);
      if (nd < clear * 0.8) continue;
      T.sample(x, z, info); if (!court && info.path > 0.2) continue;
      if (ctx.interact.query([x, y + 1, z], clear + 1, (i) => i.kind !== 'npc').length) continue;
      const s = rough * 6 + r * 0.15 + (court ? 0 : overgrowth(x, y, z)) + (prefer ? prefer(x, y, z) : 0); if (s < bs) { bs = s; best = [x, y, z]; }
    }
    return best;
  }

  function cluster(id, label, at, face, kind, o = {}) {
    let spot = o.spot || findSpot(at[0], at[1], at[2], o);
    if (!spot) spot = findSpot(at[0], at[1], at[2], { ...o, search: (o.search || 14) * 1.8, clear: (o.clear || 2.6) * 0.8, rough: 1.1 });
    if (!spot) return null;
    if (typeof face === 'function') face = face(spot);
    const r = rng('magic:' + id);
    const yaw = face ? Math.atan2(face[0] - spot[0], face[1] - spot[2]) : r() * TAU; // local +Z faces `face`
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const L = (x, z) => { const wx = spot[0] + x * c + z * s, wz = spot[2] - x * s + z * c; return [wx, groundAt(wx, wz, spot[1]), wz]; };
    const low = (x, z, rad) => { const p = L(x, z); let y = p[1]; for (let k = 0; k < 4; k++) y = Math.min(y, groundAt(p[0] + Math.cos(k * 1.57) * rad, p[2] + Math.sin(k * 1.57) * rad, p[1])); return [p[0], y, p[2]]; };
    const put = (type, x, z, { dy = 0, rot = 0, on = null, ...rest } = {}) => { const g = on ? [on[0], on[1], on[2]] : L(x, z); return PR.place(type, [g[0], g[1] + dy - (on || dy ? 0 : 0.01), g[2]], { yaw: yaw + rot + r.range(-0.25, 0.25), ...rest }); };
    const top = (p) => (p ? [p.pos[0], p.pos[1] + p.half[1], p.pos[2]] : null);
    const off = (p, x, z) => p && [p[0] + x * c + z * s, p[1], p[2] - x * s + z * c];
    const books = (base, n) => { let y = base; for (let i = 0; i < n; i++) { const sc = 1; const b = put('book', 0, 0, { on: [y[0] + r.range(-0.015, 0.015), y[1], y[2] + r.range(-0.015, 0.015)], rot: r.range(-0.5, 0.5), scale: sc }); if (b) y = top(b); } return y; };
    const lantern = (x, z, on) => { const l = put('lantern', x, z, { on }); if (l) l.auto = true; return l; };
    const lamp = (x, z, rot = 0) => (o.noLamp ? null : PR.lamp(low(x, z, 0.2), yaw + rot));

    if (kind === 'luggage') { // trunks waiting by the steps
      const t1 = put('trunk', 0, 0, { rot: 0.1 }); const t2 = put('trunk', 0.05, 0.02, { on: top(t1), rot: -0.25 });
      put('trunk', 1.15, 0.25, { rot: 0.5 });
      const c1 = put('crate', -1.1, -0.1, { rot: 0.2 }); const c2 = put('crate', -1.15, 0.55, { rot: -0.3 });
      put('crate', 0, 0, { on: top(c1), rot: 0.5 });
      books(off(top(c2), -0.08, 0), 3); lantern(0, 0, off(top(c2), 0.16, 0.05));
      books(off(top(t2), 0.1, 0), 2);
      put('cauldron', 0.6, 0.85);
      lamp(1.9, -0.6, Math.PI * 0.9);
    } else if (kind === 'study') { // an outdoor reading table
      const g = low(0, 0, 0.7); PR.fixture('table', g, yaw);
      const tt = [g[0], g[1] + 0.78, g[2]];
      books(off(tt, -0.5, -0.1), 4); books(off(tt, -0.22, 0.12), 2); books(off(tt, 0.45, 0.1), 3); put('book', 0, 0, { on: off(tt, 0.1, 0.15), rot: 1.2 });
      lantern(0, 0, off(tt, 0.55, -0.22));
      for (const [x, z] of [[-0.05, -0.22], [0.08, -0.27], [0.02, -0.12], [-0.68, 0.25]]) PR.candle(off(tt, x, z), {});
      put('stool', -0.4, 0.85); put('stool', 0.55, 0.9); put('stool', 1.25, -0.1);
      const pl = low(-1.9, -0.5, 0.25); PR.fixture('plinth', pl, yaw); put('urn', 0, 0, { on: [pl[0], pl[1] + 0.8, pl[2]] });
      const cr = put('crate', 1.9, -0.7, { rot: 0.4 }); books(top(cr), 2);

    } else if (kind === 'practice') { // spell practice yard
      for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.75, x = Math.sin(a) * 2.4, z = -Math.cos(a) * 2.4 + 1.2; const pl = low(x, z, 0.25); PR.fixture('plinth', pl, yaw + i); put('urn', 0, 0, { on: [pl[0], pl[1] + 0.8, pl[2]], rot: i }); }
      const c1 = put('crate', 2.6, 0.9); put('crate', 0, 0, { on: top(c1), rot: 0.6 }); put('crate', 2.9, 1.6, { rot: 0.3 });
      put('barrel', -2.6, 0.8); put('barrel', -3.1, 1.3);
      const c3 = put('crate', 0.2, 1.6, { rot: 0.1 }); lantern(0, 0, off(top(c3), 0.12, 0)); books(off(top(c3), -0.12, 0), 3);
      put('cauldron', -0.9, 1.3);
      lamp(3.4, -0.6, Math.PI);
    } else if (kind === 'shore') { // a reading bench above the water, with a little landing clutter
      const g = low(0, 0, 0.6); PR.fixture('bench', g, yaw);
      const bt = [g[0], g[1] + 0.465, g[2]];
      books(off(bt, -0.5, 0), 3); put('book', 0, 0, { on: off(bt, -0.15, 0.02), rot: 0.8 }); lantern(0, 0, off(bt, 0.6, 0));
      const c1 = put('crate', 1.5, -0.1, { rot: 0.3 }); books(top(c1), 2);
      put('stool', -1.5, 0.5); const c2 = put('crate', -2.1, -0.4, { rot: -0.3 }); put('urn', 0, 0, { on: top(c2) });
      lamp(-1.2, -0.9, 0.2);
    } else if (kind === 'beach') { // odds and ends left on the shingle above the waterline
      const c1 = put('crate', -0.9, 0, { rot: 0.2 }); books(off(top(c1), -0.12, 0), 3); lantern(0, 0, off(top(c1), 0.14, 0.04));
      const c2 = put('crate', -1.55, -0.35, { rot: -0.4 }); put('crate', 0, 0, { on: top(c2), rot: 0.3 });
      put('barrel', 1.3, -0.2); put('barrel', 1.9, 0.15);
      const c3 = put('crate', 0.6, -0.7, { rot: 0.1 }); put('urn', 0, 0, { on: top(c3) });
      const t1 = put('trunk', 0.1, 0.5, { rot: -0.15 }); books(off(top(t1), 0.15, 0), 2);
      put('stool', -0.9, 1.0);
      lamp(2.3, -0.9, Math.PI * 0.85);
    } else if (kind === 'stores') {
      put('barrel', 0, 0); put('barrel', 0.62, 0.1); put('barrel', 0.3, -0.55);
      const c1 = put('crate', -0.9, 0.1); const c2 = put('crate', -0.95, 0.75, { rot: 0.2 }); put('crate', 0, 0, { on: top(c1), rot: 0.3 });
      lantern(0, 0, top(c2)); put('cauldron', 1.2, 0.7); put('urn', 0.4, 0.9);
      const c3 = put('crate', -1.7, 0.2, { rot: 0.5 }); books(top(c3), 3);
      lamp(1.3, -0.8, Math.PI * 0.8);
    }
    // an unobstructed viewpoint
    const tgt = [spot[0], spot[1] + 0.8, spot[2]];
    let eye = null;
    for (const [vx, vz] of [o.view || [1.2, 5.2], [-1.4, 5], [3.5, 4], [-3.5, 4], [1, 4], [3.5, -4.2], [-3.5, -4.2], [5, 0.5], [-5, 0.5]]) {
      const e = L(vx, vz), p = [e[0], Math.max(e[1], spot[1]) + 1.65, e[2]], d = v3.sub(tgt, p), l = v3.len(d);
      if (!eye) eye = p;
      if (Math.abs(e[1] - spot[1]) < 1.5 && !C.raycast(p, v3.scale(d, 1 / l), l - 2.2) && !C.query([p[0] - 0.4, p[1] - 1.2, p[2] - 0.4], [p[0] + 0.4, p[1] + 0.3, p[2] + 0.4], undefined, []).length) { eye = p; break; }
    }
    const site = { id, label, kind, position: spot, yaw, view: { position: eye, target: tgt, fov: 55 } };
    sites.push(site);
    ctx.addViewpoint('magic_' + id, { ...site.view, label: 'Magic props: ' + label });
    return site;
  }

  const G = P.grounds, court = (id) => P.courtyardById?.[id];
  const safe = (f) => { try { f(); } catch (e) { ctx.error(e); } };
  const local = (g, x, z) => { const c = Math.cos(g.yaw || 0), s = Math.sin(g.yaw || 0); return [g.center[0] + x * c + z * s, g.center[1] - x * s + z * c]; };
  const downhill = (p) => { let best = null, lo = 1e9; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, x = p[0] + Math.cos(a) * 14, z = p[2] + Math.sin(a) * 14, h = T.heightAt(x, z); if (h < lo) { lo = h; best = [x, z]; } } return best; };
  // beside the approach to the front steps
  safe(() => { const f = G.front_steps?.from || [0, 61, -101]; cluster('steps', 'Luggage by the front steps', [f[0] + 13, f[2] - 12], [f[0], f[2] - 12], 'luggage', { search: 12 }); });
  safe(() => { const k = court('courtyard'); if (k) cluster('courtyard', 'Reading table in the courtyard', [k.center[0] - k.radius * 0.45, k.center[1] + k.radius * 0.4, k.y], k.center, 'study', { court: true, search: k.radius * 0.8 }); });
  safe(() => { const k = court('west_court'); if (k) cluster('westcourt', 'Stores in the West Court', [k.center[0] + 6, k.center[1] + 5, k.y], k.center, 'stores', { court: true, search: 10 }); });
  safe(() => {
    const b = G.shore_walk || G.beech_tree; if (!b) return;
    // On the open shingle below the grass line, preferably beside a jetty.
    let J = null; try { J = svc('grounds')?.getPlace?.('shore_jetty') || places.find((q) => q.kind === 'jetty' && q.start && Math.hypot(q.start[0] - b.center[0], q.start[2] - b.center[1]) < 200); } catch {}
    const beds = (P.lake?.features || P.lake?.zones || []).filter?.((q) => q.kind === 'reeds') || [];
    const cands = [];
    if (J?.start && J.position) { const d = v3.norm([J.position[0] - J.start[0], 0, J.position[2] - J.start[2]]); for (const s of [1, -1]) cands.push([J.start[0] - d[2] * 9 * s, J.start[2] + d[0] * 9 * s]); }
    for (const dx of [0, 20, -20, 40, -40]) { let z = b.center[1] - 20; const x = b.center[0] + dx; while (z < b.center[1] + 80 && T.heightAt(x, z) > 0.9) z += 1; cands.push([x, z]); }
    for (const c of cands) {
      if (beds.some((q) => Math.hypot(q.center[0] - c[0], q.center[1] - c[1]) < q.radius)) continue;
      const o = { search: 9, clear: 2.4, minY: 0.55, maxY: 1.25, rough: 0.8, prefer: (x, y) => Math.abs(y - 0.85) * 6 };
      const spot = findSpot(c[0], c[1], undefined, o);
      if (spot) { cluster('shore', 'Stores on the lakeside shingle', c, downhill, 'beach', { ...o, spot, view: [3.2, -4.4], noLamp: !!J && cands.indexOf(c) < 2 }); return; }
    }
    cluster('shore', 'Bench above the western shore', [b.center[0] - 2, b.center[1] + 2], downhill, 'shore', { search: 10, minY: 0.9, view: [3.5, -4.2] });
  });
  safe(() => {
    const h = G.hagrid_hut; if (!h) return;
    const gr = svc('grounds');
    if (!gr?.getPlace) { cluster('hut', 'Stores near the gamekeeper\'s hut', local(h, 13, 9), local(h, 0, 10), 'stores', { search: 12, ignore: ['hagrid_hut'] }); return; }
    // A dressed yard needs no more clutter in the long grass: use cleared ground beside the broom shed instead.
    const tidy = (x, z) => { try { const b = land?.biomeAt?.(x, z); return !b || b === 'grounds' || b === 'lawn' || b === 'shore'; } catch { return true; } };
    const shed = gr.getPlace('broomshed');
    if (shed?.position) {
      const f = { center: [shed.position[0], shed.position[2]], yaw: shed.yaw || 0 };
      for (const sx of [7, -7]) { const o = { search: 5, clear: 2.3, ignore: ['broomshed'], accept: tidy, noLamp: true }; const at = local(f, sx, -1), spot = findSpot(at[0], at[1], undefined, o); if (spot) { cluster('shed', 'Stores beside the broom shed', at, local(f, sx, 10), 'stores', { ...o, spot }); return; } }
    }
    const o = { search: 22, clear: 2.3, ignore: ['hagrid_hut'], accept: tidy, noLamp: true, samples: 200 }, at = local(h, 0, 0), spot = findSpot(at[0], at[1], undefined, o);
    if (spot) cluster('hut', 'Stores near the gamekeeper\'s hut', at, h.center, 'stores', { ...o, spot });
  });
  safe(() => { const f = G.flying_lawn; if (f) cluster('lawn', 'Practice corner by the flying lawn', local(f, -18, -(f.size?.[1] || 64) / 2 + 2), f.center, 'practice', { search: 12, clear: 3.8, view: [1.5, 6.5] }); });
  safe(() => { const l = P.station?.landing; if (l) cluster('landing', 'Landing stores', [l[0] + 24, l[2] + 26], [l[0], l[2]], 'stores', { search: 16, minY: 1.2, noLamp: !!svc('grounds')?.getPlace }); });
  return sites;
}
