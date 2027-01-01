// Uploads a finished Build to the engine.
import { Geo } from './geo.js';
import { mergeSparse } from './merge.js';

export function commitKit(k, ctx, out) {
  if (!k.inst || !k.inst.length) return;
  const lods = k.dist.map((d, i) => { let g = k.geos?.[i]; if (!g) { g = new Geo(2048, k.o.lodMap ? k.o.lodMap[i] : i); k.gen(g, g.lod); } if (!g.ni) { g.tri(g.vraw(0, 0, 0, 0, 1, 0, 0, 0), g.vraw(0, 0, 0, 0, 1, 0, 0, 0), g.vraw(0, 0, 0, 0, 1, 0, 0, 0)); } return { mesh: g.build(), distance: d }; });
  k.geos = null;
  // every LOD costs a draw per pass: fold levels that save little
  const tc = (l) => l.mesh.indices.length / 3;
  for (let i = 0; i < lods.length - 1;) {
    const a = tc(lods[i]), b = tc(lods[i + 1]);
    if (a * k.inst.length < 12000 && (b > a * 0.5 || a < 200) || a < 120) { lods[i].distance = lods[i + 1].distance; lods.splice(i + 1, 1); } else i++;
  }
  k.tris = lods.map(tc);
  out.kitTris += k.tris[0] * k.inst.length; out.instances += k.inst.length;
  out.kits.set(k.name, ctx.scene.addInstances(lods, { name: 'castle.kit.' + k.name, instances: k.inst, castShadow: k.o.shadow ?? true, shadowDistance: k.o.shadowDist ?? 250, layers: k.o.layers, boundsPadding: k.o.pad || 0, shelter: k.o.shelter ?? false }));
}

export function commit(C, ctx, M, opt = {}) {
  const out = { chunks: new Map(), kits: new Map(), tris: [0, 0, 0], kitTris: 0, instances: 0, deferred: [] };
  M.upload(C.T);
  out.merged = ctx.params?.has?.('castleNoMerge') ? 0 : mergeSparse(C);
  for (const c of C.chunks.values()) {
    if (!c.geos[0].ni) continue;
    const lods = [];
    c.geos.forEach((g, i) => {
      out.tris[i] = (out.tris[i] || 0) + g.tris;
      const src = g.ni ? g : c.geos[0];
      lods.push({ mesh: src.build(), distance: i < c.geos.length - 1 ? c.dists[i] : (c.opts.max ?? Infinity) });
    });
    const { dists, lods: _l, max, noClip, ...o } = c.opts;
    const batch = ctx.scene.add(lods.length > 1 ? lods : lods[0].mesh, { name: 'castle.' + c.name, maxDistance: max, userData: { building: c.name }, ...o });
    out.chunks.set(c.name, batch);
    c.geos = null;
  }
  for (const k of C.kits.values()) {
    if (!k.inst.length) continue;
    if (opt.defer && k.o.sculpt) out.deferred.push(k.name);
    else commitKit(k, ctx, out);
  }
  for (const c of C.caps) { out.chunks.set('cap.' + c.room, ctx.scene.add(c.geo.build(), { name: 'castle.cap.' + c.room, castShadow: true, shadowDistance: 80 })); if (c.col) C.colliders.push(c.col); c.batch = out.chunks.get('cap.' + c.room); }
  for (const l of C.lights) {
    const p = l.position;
    if (!l.tag && C.fires.some((f) => Math.abs(f.p[0] - p[0]) < 1.2 && Math.abs(f.p[2] - p[2]) < 1.2 && Math.abs(f.p[1] - p[1]) < 2.5)) l.tag = 'fire';
    ctx.lights.add(l);
  }
  const col = ctx.collision;
  for (const c of C.colliders) {
    const o = { tag: c.tag, surface: c.surface || 'stone' };
    if (c.t === 'box') col.addBox(c.c, c.h, { ...o, yaw: c.yaw });
    else if (c.t === 'cyl') col.addCylinder(c.c, c.r, c.h, o);
    else col.addRamp(c.a, c.b, c.w, o);
  }
  for (const a of C.anchors) { const { id, ...rest } = a; if (!ctx.plan.anchors[id]) ctx.plan.extend.anchor(id, rest); }
  return out;
}
