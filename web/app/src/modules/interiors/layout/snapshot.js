// Snapshot of a solved layout and of the edits it made to the shared nav graph, so later visits skip solveLayout().
// References into the plan are stored by path and rebound on load. Anything unexpected (an unknown closure or
// class) makes capturing fail, and the layout is then simply solved on every visit.
import * as G from './poly.js';
import { Space, SpaceIndex } from './space.js';
import { solveLayout, bindLayout } from './solve.js';
import { bindNavigation } from './navigate.js';
import { stepYAt } from './links.js';
import { hashString } from '../../../engine/pack.js';

const FORMAT = 1;
const PLAN_KEYS = ['rooms', 'buildings', 'doors', 'windows', 'stairs'];
const SKIP_L = new Set(['plan', 'nav', 'terrain', 'add', 'kill', 'get', 'note', 'revive', 'fixStair', 'nearestNode', 'leg']);
const PROTOS = [Space.prototype, SpaceIndex.prototype];

/** Signature of the runtime inputs of the solver: nav graph state and terrain heights. */
export function layoutSignature(plan, nav, terrain) {
  const a = [plan.rooms.length, plan.doors.length, plan.windows.length, plan.stairs.length, plan.buildings.length, nav.nodes.size, nav.edges.size];
  for (const n of nav.nodes.values()) a.push(n.id, n.pos[0], n.pos[1], n.pos[2], n.room || '');
  for (const e of nav.edges.values()) {
    a.push(e.id, e.a, e.b, e.enabled ? 1 : 0, e.length, e.kind);
    if (e.points) for (const p of e.points) a.push(p[0], p[1], p[2]);
  }
  if (terrain) for (let x = -240; x <= 320; x += 20) for (let z = -240; z <= 200; z += 20) a.push(terrain.heightAt(x, z));
  return hashString(a.join(','));
}

function indexPlan(plan) {
  const idx = new Map();
  const walk = (o, path) => {
    if (o === null || typeof o !== 'object' || idx.has(o)) return;
    idx.set(o, path);
    if (o instanceof Map || o instanceof Set || ArrayBuffer.isView(o)) return;
    if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) { const v = o[i]; if (v !== null && typeof v === 'object') walk(v, [path, i]); } }
    else for (const k of Object.keys(o)) { const v = o[k]; if (v !== null && typeof v === 'object') walk(v, [path, k]); }
  };
  for (const k of PLAN_KEYS) walk(plan[k], [null, k]);
  return idx;
}
const flat = (p) => { const out = []; for (; p; p = p[0]) out.push(p[1]); return out.reverse(); };
const resolve = (plan, p) => { let o = plan; for (const k of p) { o = o?.[k]; if (o === undefined) throw new Error('snapshot: missing plan ref ' + p.join('.')); } return o; };

/** Solve and capture. Returns { L, snap }; snap is null when the result cannot be captured. */
export function solveAndCapture(plan, nav, terrain) {
  const ops = [], conds = new Map(), pos0 = new Map(), own = {};
  for (const e of nav.edges.values()) if (e.condition && !conds.has(e.condition)) conds.set(e.condition, e.id);
  for (const n of nav.nodes.values()) pos0.set(n, n.pos);
  const hook = (m, f) => {
    own[m] = Object.getOwnPropertyDescriptor(nav, m);
    const real = nav[m];
    nav[m] = function (...a) { const r = real.apply(nav, a); f(a, r); return r; };
  };
  hook('addNode', ([n], r) => { ops.push(['n', { ...n, pos: [...n.pos] }]); pos0.set(r, r.pos); });
  hook('removeEdge', ([id]) => ops.push(['r', id]));
  hook('setEdgeEnabled', (a) => ops.push(['s', a]));
  hook('addEdge', ([a, b, o], e) => ops.push(['e', a, b, e ? { ...o, length: e.length } : { ...o }]));
  let L;
  try { L = solveLayout(plan, nav, terrain, {}); }
  finally { for (const m in own) { if (own[m]) Object.defineProperty(nav, m, own[m]); else delete nav[m]; } }
  try {
    for (const n of nav.nodes.values()) if (pos0.get(n) !== n.pos || n.merged !== undefined) ops.push(['p', n.id, n.pos, n.merged]);
    for (const e of nav.edges.values()) if (e.disabledBy !== undefined) ops.push(['d', e.id, e.disabledBy]);
    return { L, snap: capture(L, ops, conds, plan) };
  } catch (err) { console.warn('[interiors] layout not cached:', err.message); return { L, snap: null }; }
}

function capture(L, ops, conds, plan) {
  const ext = indexPlan(plan), refs = [], memo = new Map(), kinds = [];
  const root = {};
  const copy = (v, key) => {
    if (typeof v === 'function') {
      if (conds.has(v)) return { $c: conds.get(v) };
      if (v.$y) return { $y: copy(v.$y) };
      if (key === 'addAlt') return null; // used only while solving
      throw new Error('closure ' + key);
    }
    if (v === null || typeof v !== 'object') return v;
    let c = memo.get(v);
    if (c !== undefined) return c;
    const p = ext.get(v);
    if (p) { c = { $r: refs.length }; refs.push(flat(p)); memo.set(v, c); return c; }
    if (ArrayBuffer.isView(v)) { c = v.slice(); memo.set(v, c); return c; }
    if (Array.isArray(v)) { c = new Array(v.length); memo.set(v, c); for (let i = 0; i < v.length; i++) c[i] = copy(v[i]); return c; }
    if (v instanceof Map) { c = new Map(); memo.set(v, c); for (const [k, x] of v) c.set(copy(k), copy(x)); return c; }
    if (v instanceof Set) { c = new Set(); memo.set(v, c); for (const x of v) c.add(copy(x)); return c; }
    const pr = Object.getPrototypeOf(v), keys = Object.keys(v);
    if (pr === Object.prototype && typeof v.w === 'function' && typeof v.ld === 'function' && 'yaw' in v) {
      const f = G.makeFrame(v.x, v.z, v.yaw);
      if (keys.length !== 9 || f.c !== v.c || f.s !== v.s) throw new Error('frame');
      c = { $f: [v.x, v.z, v.yaw] }; memo.set(v, c); return c;
    }
    c = {}; memo.set(v, c);
    if (pr !== Object.prototype) { const k = PROTOS.indexOf(pr); if (k < 0) throw new Error('class ' + pr?.constructor?.name); kinds.push(k, c); }
    for (const k of keys) { if (k.charCodeAt(0) === 36) throw new Error('key ' + k); c[k] = copy(v[k], k); }
    return c;
  };
  memo.set(L, root);
  for (const k of Object.keys(L)) if (!SKIP_L.has(k)) root[k] = copy(L[k], k);
  return { format: FORMAT, root, kinds, refs, ops: copy(ops) };
}

/** Rebuild a layout from a snapshot and replay its nav edits. Throws, before touching nav, if the snapshot is unusable. */
export function restoreLayout(snap, plan, nav, terrain) {
  if (!snap || snap.format !== FORMAT || !Array.isArray(snap.ops) || !Array.isArray(snap.root?.spaces)) throw new Error('snapshot: format');
  const refs = snap.refs.map((p) => resolve(plan, p));
  const memo = new Map();
  const L = { plan, nav, terrain };
  memo.set(snap.root, L);
  for (let i = 0; i < snap.kinds.length; i += 2) memo.set(snap.kinds[i + 1], Object.create(PROTOS[snap.kinds[i]]));
  const fill = (o, src) => { for (const k of Object.keys(src)) { const x = src[k]; o[k] = x !== null && typeof x === 'object' ? fix(x) : x; } return o; };
  const fix = (v) => {
    if (v === null || typeof v !== 'object') return v;
    let o = memo.get(v);
    if (o !== undefined) return o;
    if (Array.isArray(v)) { memo.set(v, v); for (let i = 0; i < v.length; i++) { const x = v[i]; if (x !== null && typeof x === 'object') v[i] = fix(x); } return v; }
    if (ArrayBuffer.isView(v)) return v;
    if (v instanceof Map) { memo.set(v, v); const es = [...v]; v.clear(); for (const [k, x] of es) v.set(fix(k), fix(x)); return v; }
    if (v instanceof Set) { memo.set(v, v); const es = [...v]; v.clear(); for (const x of es) v.add(fix(x)); return v; }
    if (v.$r !== undefined) { o = refs[v.$r]; if (o === undefined) throw new Error('snapshot: ref'); }
    else if (v.$f) o = G.makeFrame(v.$f[0], v.$f[1], v.$f[2]);
    else if (v.$c !== undefined) { o = nav.getEdge(v.$c)?.condition; if (!o) throw new Error('snapshot: condition'); }
    else if (v.$y) o = stepYAt(fix(v.$y));
    else { memo.set(v, v); return fill(v, v); }
    memo.set(v, o);
    return o;
  };
  for (let i = 0; i < snap.kinds.length; i += 2) fill(memo.get(snap.kinds[i + 1]), snap.kinds[i + 1]);
  fill(L, snap.root);
  const ops = fix(snap.ops);
  bindLayout(L);
  const nodes = new Set(), edges = new Set();
  for (const op of ops) {
    const k = op?.[0];
    if (k === 'n' && op[1]?.pos) nodes.add(op[1].id);
    else if (k === 'e' && op[3]) edges.add(op[3].id || `${op[1]}>${op[2]}`);
    else if (k === 'p' ? !(nodes.has(op[1]) || nav.getNode(op[1])) : k === 'd' ? !(edges.has(op[1]) || nav.getEdge(op[1])) : !(k === 'r' || (k === 's' && Array.isArray(op[1])))) throw new Error('snapshot: op');
  }
  for (const op of ops) {
    switch (op[0]) {
      case 'n': nav.addNode(op[1]); break;
      case 'r': nav.removeEdge(op[1]); break;
      case 's': nav.setEdgeEnabled(...op[1]); break;
      case 'e': nav.addEdge(op[1], op[2], op[3]); break;
      case 'p': { const n = nav.getNode(op[1]); n.pos = op[2]; if (op[3] !== undefined) n.merged = op[3]; break; }
      case 'd': nav.getEdge(op[1]).disabledBy = op[2]; break;
    }
  }
  bindNavigation(L);
  return L;
}

export const LAYOUT_SCOPE = ['modules/interiors/layout', 'world'];
/** solveLayout through ctx.cache. */
export async function cachedLayout(cache, plan, nav, terrain) {
  if (!cache?.peek || !(await cache.available?.())) return null;
  const o = { scope: LAYOUT_SCOPE, sig: layoutSignature(plan, nav, terrain), check: (s) => s && s.format === FORMAT && Array.isArray(s.ops) };
  const hit = await cache.peek('layout', o);
  if (hit) { try { return restoreLayout(hit, plan, nav, terrain); } catch (e) { console.warn('[interiors] cached layout rejected:', e.message); } }
  const t = performance.now();
  const { L, snap } = solveAndCapture(plan, nav, terrain);
  if (snap) cache.put('layout', snap, { ...o, ms: performance.now() - t });
  return L;
}
