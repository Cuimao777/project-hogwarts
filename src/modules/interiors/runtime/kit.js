// Registry of instanced props. Each prop is modelled once around its base centre, front facing +Z.
import { Geo, rng, hashString } from '../core/geo.js';

export class Kit {
  constructor() { this.defs = new Map(); this.meshes = new Map(); }
  /**
   * def(name, build(g, R), o)
   * o: { size:[w,h,d], solid:{w,d,h,z}|{r,h}|true, seat:{kind,h,x,z,yaw}|[..], kind, color, dist, shadow, cap }
   * Vertices emitted after g.tintable(true) take the per-instance tint.
   */
  def(name, build, o = {}) {
    const size = o.size || [0.5, 0.5, 0.5];
    let solid = o.solid || null;
    if (solid === true) solid = { w: size[0], h: size[1], d: size[2] };
    const big = Math.max(...size);
    const d = { name, build, size, solid, seat: o.seat || null, kind: o.kind, color: o.color, dist: o.dist || (big > 1.5 ? 70 : big > 0.6 ? 45 : big > 0.25 ? 28 : 16), shadow: o.shadow, cap: o.cap || 256, cast: o.cast ?? big > 0.8, half: o.half };
    this.defs.set(name, d); return d;
  }
  has(n) { return this.defs.has(n); }
  geo(name, lod = 0) {
    const k = name + ':' + lod; let g = this.meshes.get(k);
    if (!g) { const d = this.defs.get(name); g = new Geo(1024, { lod, rng: rng(hashString(name)) }); d.build(g, g.R); this.meshes.set(k, g); }
    return g;
  }
}
