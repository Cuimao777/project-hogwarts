// Build context shared by every generator: chunked LOD geometry, instanced kit, and side-channel records.
import { Geo, hash, matId, groupId } from './geo.js';
import { Tables } from '../mat/materials.js';
import { rng } from '../../../engine/math.js';

export const LODS = 3;
const LIFT = /^(slit|xwin|blocked|blind|apron|shutters|tie|niche|head_gab)/;

export class Build {
  constructor(env) {
    Object.assign(this, env); // plan, terrain, nav, collision
    this.T = new Tables();
    this.chunks = new Map();
    this.kits = new Map();
    this.rec = true; this.lod = 0;
    this.lights = []; this.colliders = []; this.anchors = []; this.navAdds = [];
    this.smoke = []; this.flags = []; this.banners = []; this.vanes = []; this.icicles = []; this.ivy = []; this.fires = [];
    this.relief = []; this.glows = []; this.dyn = []; this.views = {}; this.winRecs = []; this.interact = []; this.caps = [];
    this.counts = { spires: 0, pinnacles: 0, chimneys: 0, windows: 0, extraLights: 0, turrets: 0, statues: 0, gargoyles: 0 };
    this.chunk = null; this.pal = 0; this.g = null;
  }

  /** Get or create a chunk. dists = [lod0 max, lod1 max]. */
  useChunk(name, o = {}) {
    let c = this.chunks.get(name);
    if (!c) { c = { name, geos: [], dists: o.dists || [110, 380], opts: o, lods: o.lods || LODS }; for (let i = 0; i < c.lods; i++) c.geos.push(new Geo(i ? 8192 : 32768, i)); this.chunks.set(name, c); }
    this.chunk = c; return c;
  }
  /** Run fn(g, lod) once per LOD of the chunk. Side records are taken on the first pass only. */
  each(name, fn, o) {
    const c = this.useChunk(name, o), prev = [this.rec, this.lod, this.g, this.chunk];
    for (let i = 0; i < c.lods; i++) {
      const g = c.geos[i]; g.resetM(); g.reset(); g.penStack.length = 0;
      this.rec = i === 0; this.lod = i; this.g = g; this.chunk = c;
      fn(g, i);
    }
    [this.rec, this.lod, this.g, this.chunk] = prev;
    return c;
  }
  count(k, n = 1) { if (this.rec) this.counts[k] = (this.counts[k] || 0) + n; }

  // ---------------- instanced kit ----------------
  /** Define a kit part. gen(g, lod). o: {dist:[d0,d1,d2], shadow, shadowDist, layers, pad} */
  def(name, gen, o = {}) { if (o.lift === undefined && LIFT.test(name)) o = { ...o, lift: 0.07 }; if (!this.kits.has(name)) this.kits.set(name, { name, gen, o, inst: [], dist: o.dist || [50, 160, 600] }); return name; }
  has(name) { return this.kits.has(name); }
  /**
   * Place a kit instance in g's current frame at (x,y,z).
   * o: {yaw, s (number|[x,y,z]), sy, pal, win, damp, group, tint, mat, rx, rz}
   */
  put(name, x, y, z, o = {}) {
    if (!this.rec) return;
    const k = this.kits.get(name); if (!k) throw new Error('no kit ' + name);
    const g = this.g;
    g.push().move(x, y, z);
    if (k.o.lift) { if (o.yaw) g.rotY(o.yaw); g.move(0, 0, k.o.lift); if (o.yaw) g.rotY(-o.yaw); }
    if (o.yaw) g.rotY(o.yaw); if (o.rx) g.rotX(o.rx); if (o.rz) g.rotZ(o.rz);
    const s = o.s ?? 1;
    if (Array.isArray(s)) g.scale(s[0], s[1], s[2]); else if (s !== 1 || o.sy) g.scale(s, o.sy ?? s, s);
    const m = g.mat4(); g.pop();
    const it = { matrix: m, params: [o.pal ?? this.pal, o.win || 0, o.damp || 0, 1], chunk: this.chunk?.name };
    if (o.tint) it.color = [o.tint[0], o.tint[1], o.tint[2], 1];
    if (o.group != null) it.lightGroup = groupId(o.group);
    if (o.mat) it.material = matId(o.mat);
    k.inst.push(it);
    return it;
  }

  // ---------------- records (world space unless noted; helpers convert from g's frame) ----------------
  W(x, y, z) { return this.g.tp(x, y, z); }
  light(x, y, z, o = {}) { if (!this.rec) return; this.lights.push({ position: this.W(x, y, z), color: o.color || [1, 0.56, 0.26], intensity: o.i ?? 14, radius: o.r ?? 12, flicker: o.flicker ?? 0.12, group: o.group, nightOnly: o.always ? false : true, size: o.size ?? 0.3, maxDistance: o.max ?? 700 }); }
  anchor(id, x, y, z, tags, o = {}) { if (!this.rec) return; const yaw = this.g.yaw() + (o.yaw || 0); this.anchors.push({ id: 'castle.' + id, pos: this.W(x, y, z).map((v) => +v.toFixed(2)), yaw: +yaw.toFixed(3), tags, ...o.extra }); }
  /** Box collider in g's frame (axis aligned in that frame). */
  solid(x0, y0, z0, x1, y1, z1, tag = 'castle') { if (!this.rec) return; const c = this.W((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.colliders.push({ t: 'box', c, h: [Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, Math.abs(z1 - z0) / 2], yaw: this.g.yaw(), tag }); }
  pillar(x, y, z, r, h, tag = 'castle') { if (!this.rec) return; this.colliders.push({ t: 'cyl', c: this.W(x, y, z), r, h, tag }); }
  ramp(a, b, w, tag = 'castle') { if (!this.rec) return; this.colliders.push({ t: 'ramp', a: this.W(...a), b: this.W(...b), w, tag }); }

  addSmoke(x, y, z, k = 1) { if (this.rec) this.smoke.push({ p: this.W(x, y, z), k }); }
  addFire(x, y, z, k = 1) { if (this.rec) this.fires.push({ p: this.W(x, y, z), k }); }
  /** Flag on a pole top at (x,y,z). house 0..3, 4 = school */
  addFlag(x, y, z, len = 4, house = 0) { if (this.rec) this.flags.push({ p: this.W(x, y, z), len, house }); }
  /** Hanging banner, top centre at (x,y,z), facing g's +Z. */
  addBanner(x, y, z, w, h, house = 0) { if (this.rec) this.banners.push({ p: this.W(x, y, z), yaw: this.g.yaw(), w, h, house }); }
  addVane(x, y, z, s = 1, kind = 0) { if (this.rec) this.vanes.push({ p: this.W(x, y, z), s, kind }); }
  /** Icicle run along a segment in g's frame. */
  ice(a, b, k = 1) { if (this.rec) this.icicles.push({ a: this.W(...a), b: this.W(...b), k }); }
  _key(tag) { const p = this.g.tp(0, 0, 0); return tag + p[0].toFixed(1) + ',' + p[1].toFixed(1) + ',' + p[2].toFixed(1); }
  /** Window record keyed by the current frame origin (stable across LOD passes). */
  window(o, key) {
    this._memo ||= new Map(); key = key || this._key('w' + (o.k || ''));
    let i = this._memo.get(key);
    if (i === undefined) { if (o.seed === undefined) { const p = this.g.tp(0, 0, 0); o.seed = hash(p[0], p[1], p[2]); } i = this.T.addWindow(o); this._memo.set(key, i); }
    return i;
  }
  /** Facade weathering region keyed by name. f.fresh is true only the first time. */
  facade(key, u0, v0, w, h) {
    this._memo ||= new Map(); let f = this._memo.get('f' + key);
    if (!f) { f = this.T.addFacade(u0, v0, w, h); f.fresh = true; this._memo.set('f' + key, f); } else f.fresh = false;
    return f;
  }
  rng(seed) { return rng(seed); }
  /** Small extra light group for decorative lights. */
  glowGroup(key, n = 6) { return 'castle:glow' + Math.floor(hash(key, 7.1) * n); }
}
