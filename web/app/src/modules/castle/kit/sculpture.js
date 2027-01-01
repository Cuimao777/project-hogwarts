// Procedural carved-stone sculpture. Every function draws into Geo `g` in its current frame,
// honours g.lod (0..2) and leaves g.ao at 1. Meshes are generated lazily and cached per (kind, variant).
// An optional trailing `mat` argument overrides the default 'carved' material.
import { Geo, matId } from '../core/geo.js';
import { GARGOYLES } from './sculpt/gargoyles.js';
import { GROTESQUES, LABEL_STOPS } from './sculpt/grotesques.js';
import { STATUES } from './sculpt/statues.js';
import { BEASTS } from './sculpt/beasts.js';
import { RELIEFS } from './sculpt/reliefs.js';
import { CAPITALS } from './sculpt/capitals.js';

const KINDS = {
  gargoyle: { list: GARGOYLES, names: ['dragon', 'demon', 'wyvern', 'ape'] },
  grotesque: { list: GROTESQUES, names: ['grimace', 'greenman', 'imp', 'ram'] },
  statue: { list: STATUES, names: ['wizard', 'witch', 'knight', 'king', 'scholar', 'chalice'] },
  beast: { list: BEASTS, names: ['boar', 'lion', 'eagle', 'hound'], alias: { badger: 3, dog: 3 } },
  relief: { list: RELIEFS, names: ['shield', 'tympanum', 'arms'] },
  labelStop: { list: LABEL_STOPS, names: ['king', 'queen', 'knave'] },
  capital: { list: CAPITALS, names: ['stiffleaf', 'foliage', 'cushion'], alias: { 'stiff-leaf': 0, leaf: 0, crocket: 0, natural: 1, norman: 2 } },
};

export const SCULPT = Object.fromEntries(Object.entries(KINDS).filter(([k]) => k !== 'capital').map(([k, v]) => [k, v.list.length]));

const cache = new Map();

function resolve(K, v) {
  const n = K.list.length;
  if (typeof v === 'string') { const i = K.names.indexOf(v); if (i >= 0) return i; if (K.alias && K.alias[v] !== undefined) return K.alias[v]; v = Number(v) || 0; }
  v = Math.floor(Number(v) || 0);
  return ((v % n) + n) % n;
}

// Box projection chosen per triangle (vertices are split only on projection seams), so no face is stretched.
function toGeo(M, lod, seed) {
  const { P, N, I, A } = M, nv = P.length / 3, g = new Geo(Math.max(16, nv + (nv >> 3)), lod);
  const uo = (seed * 3.71) % 17, vo = (seed * 1.93) % 11;
  const map = new Int32Array(nv * 3).fill(-1), out = new Uint32Array(I.length);
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
    const nx = Math.abs(N[a] + N[b] + N[c]), ny = Math.abs(N[a + 1] + N[b + 1] + N[c + 1]), nz = Math.abs(N[a + 2] + N[b + 2] + N[c + 2]) * 1.15;
    const ax = nz >= nx && nz >= ny ? 2 : nx >= ny ? 0 : 1;
    for (let e = 0; e < 3; e++) {
      const i = I[t + e], key = i * 3 + ax;
      let v = map[key];
      if (v < 0) {
        const k = i * 3, x = P[k], y = P[k + 1], z = P[k + 2];
        g.extra(A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3]);
        v = map[key] = g.v(x, y, z, N[k], N[k + 1], N[k + 2], (ax === 0 ? z : x) + uo, (ax === 1 ? z : y) + vo);
      }
      out[t + e] = v;
    }
  }
  g.extra();
  if (g.I.length < I.length) g.I = new Uint32Array(I.length);
  g.I.set(out); g.ni = I.length;
  return g;
}

function get(kind, i, lod) {
  const key = kind + i;
  let e = cache.get(key);
  if (!e) { e = { raw: KINDS[kind].list[i]().bakeAll(), geo: [] }; cache.set(key, e); }
  if (!e.geo[lod]) { e.geo[lod] = toGeo(e.raw[lod], lod, i + kind.length * 7); e.raw[lod] = null; }
  return e.geo[lod];
}

function emit(g, kind, variant, sx, sy = sx, sz = sx, mat) {
  const K = KINDS[kind], lod = g.lod > 2 ? 2 : g.lod > 0 ? g.lod | 0 : 0;
  const src = get(kind, resolve(K, variant), lod);
  const base = g.nv;
  g.push().scale(sx, sy, sz);
  g.append(src, { mat: matId(mat || 'carved') });
  g.pop();
  // carry the caller's pen state and keep UVs in metres
  const F = g.F, U = g.U, us = (Math.abs(sx) + Math.abs(sy)) * 0.5;
  const col = g.col, grp = (g.grp & 0xffff) << 16, ext = g.ext;
  const cg = (ext >>> 8) & 255, cw = (ext >>> 16) & 255, cd = (ext >>> 24) & 255;
  const defCol = src.col, plain = col === defCol && !grp && !(cg | cw | cd);
  const du = g.uo, dv = g.vo;
  for (let i = 0; i < src.nv; i++) {
    const o = (base + i) << 4;
    F[o + 8] = F[o + 8] * us + du; F[o + 9] = F[o + 9] * us + dv;
    if (plain) continue;
    U[o + 10] = col;
    if (grp) U[o + 3] = ((U[o + 3] & 0xffff) | grp) >>> 0;
    if (cg | cw | cd) { const e = U[o + 7]; U[o + 7] = ((e & 255) | (Math.max(cg, (e >>> 8) & 255) << 8) | (Math.max(cw, (e >>> 16) & 255) << 16) | (Math.max(cd, e >>> 24) << 24)) >>> 0; }
  }
  g.ao(1);
  return g;
}

const one = (g, kind, v, s, mat) => emit(g, kind, v, s, s, s, mat);

/** Water-spout beast projecting `len` along +Z from a wall. The top of its back at the wall is at y=0.
 *  0 winged dragon-dog, 1 horned demon, 2 long-necked wyvern, 3 ape. */
export function gargoyle(g, variant = 0, len = 1.2, mat) { return one(g, 'gargoyle', variant, len / 1.2, mat); }
/** Corbel grotesque of size ~s centred on y=0, facing +Z. 0 mouth-puller, 1 green man, 2 crouching imp, 3 ram. */
export function grotesque(g, variant = 0, s = 0.5, mat) { return one(g, 'grotesque', variant, s / 0.5, mat); }
/** Standing robed figure, feet at y=0, facing +Z, within 0.38h x 0.3h.
 *  0 wizard with staff, 1 witch with book, 2 knight, 3 crowned king with orb, 4 hooded scholar, 5 chalice bearer. */
export function statue(g, variant = 0, h = 2.2, mat) { return one(g, 'statue', variant, h / 2.2, mat); }
/** Seated guardian beast, base at y=0, facing +Z. 0 winged boar, 1 lion with shield, 2 eagle, 3 hound. */
export function beast(g, variant = 0, h = 1.5, mat) { return one(g, 'beast', variant, h / 1.5, mat); }
/** Wall relief, origin bottom centre, projecting < 0.15w. 0 shield with charges, 1 foliate tympanum, 2 arms with supporters. */
export function relief(g, variant = 0, w = 2, h = 1.5, mat) { return emit(g, 'relief', variant, w / 2, h / 1.5, Math.min(w / 2, (w / 2 + h / 1.5) / 2), mat); }
/** Column capital around Y with its top at y=0 for a shaft of radius r. kind: 'stiffleaf' | 'foliage' | 'cushion'. */
export function capital(g, kind = 'stiffleaf', r = 0.2, mat) { return one(g, 'capital', kind, r, mat); }
/** Small head ending a hood mould, centred on the origin, facing +Z. 0 king, 1 queen, 2 grinning knave. */
export function labelStop(g, variant = 0, s = 0.18, mat) { return one(g, 'labelStop', variant, s / 0.18, mat); }
