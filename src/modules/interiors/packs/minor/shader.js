// Derived interior shader for the `minor` pack: painted artwork, polished metal, woven carpets,
// the mirror of longing and the bottomless shaft. Every material keeps a plain fallback look.
import { MATS, defineMat, rng } from '../../lib.js';
import { PAINTERS } from './paint.js';

// ------------------------------------------------------------------ atlas layout (pure data)
const PAGE = 2048, PAD = 8;
const KINDS = { cloth: 0, paper: 1, chalk: 2, paint: 3, oil: 4, inlay: 5, glow: 6, screen: 7, engrave: 8, glasswin: 9, carve: 10, glaze: 11, mask: 12 };
const hex = (h) => [1, 3, 5].map((i) => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 2.2));
export const ATLAS = {};
let PAGES = 1;
{
  // items used together share pages; oversized pieces are stored a little smaller
  const grp = (n) => (/^(map|timeline|tree|board_hist|oldglobe|motto4|tapestry_war)/.test(n) ? 1 : /^(board_arith|num|digits|motto3)/.test(n) ? 2 : /^(worldmap|globe|board_mug|poster|testcard|record)/.test(n) ? 3 : 0);
  const scaleOf = (n) => { const D = PAINTERS[n]; if (D.kind === 'engrave' || D.kind === 'glow' || D.kind === 'mask') return 1; return D.w * D.h > 600000 ? 0.68 : D.w * D.h > 250000 ? 0.72 : 0.85; };
  const names = Object.keys(PAINTERS).sort((a, b) => grp(a) - grp(b) || PAINTERS[b].h * scaleOf(b) - PAINTERS[a].h * scaleOf(a) || (a < b ? -1 : 1));
  const pages = [];
  for (const n of names) {
    const k = scaleOf(n), w = Math.round(PAINTERS[n].w * k), h = Math.round(PAINTERS[n].h * k), W = w + PAD * 2, H = h + PAD * 2;
    let spot = null;
    for (let p = 0; p <= pages.length && !spot; p++) {
      const sky = pages[p] || (pages[p] = [{ x: 0, y: 0, w: PAGE }]);
      let best = null;
      for (let i = 0; i < sky.length; i++) {
        const x = sky[i].x; if (x + W > PAGE) break;
        let y = 0; for (let j = i; j < sky.length && sky[j].x < x + W; j++) y = Math.max(y, sky[j].y);
        if (y + H <= PAGE && (!best || y < best.y)) best = { x, y };
      }
      if (!best) continue;
      spot = { page: p, x: best.x + PAD, y: best.y + PAD, w, h, k };
      const nx = [];
      for (const s of sky) { if (s.x < best.x) nx.push({ x: s.x, y: s.y, w: Math.min(s.w, best.x - s.x) }); else if (s.x + s.w > best.x + W) { const a = Math.max(s.x, best.x + W); nx.push({ x: a, y: s.y, w: s.x + s.w - a }); } }
      nx.push({ x: best.x, y: best.y + H, w: W }); nx.sort((a, b) => a.x - b.x);
      pages[p] = nx;
    }
    ATLAS[n] = spot;
  }
  PAGES = Math.max(2, pages.length);
}
const FALLBACK = { cloth: { rough: 0.9, sheen: 0.4 }, paper: { rough: 0.85 }, chalk: { rough: 0.85 }, paint: { rough: 0.5 }, oil: { rough: 0.35 }, inlay: { rough: 0.35 }, glow: { mode: 'glow', emit: 1.2 }, screen: { mode: 'glow', emit: 0.6 }, engrave: { rough: 0.4, metal: 0.8 }, glasswin: { mode: 'glow', emit: 0.5 }, carve: { rough: 0.8 }, glaze: { rough: 0.15 } };
const ART_MATS = [];
function artMat(name, item, kind, color) {
  const k = FALLBACK[kind];
  const c = color || hex(PAINTERS[item].fb).map((v) => v * 0.7);
  if (kind === 'glow') defineMat(name, null, [0, 0, 0], { mode: 'glassT', rough: 0.5, opacity: 0.01, cls: 'transparent' });
  else defineMat(name, null, c, { ...k, emit: k.emit });
  ART_MATS.push({ name, item, kind, color });
}
for (const n of Object.keys(PAINTERS)) if (PAINTERS[n].kind !== 'mask') artMat('minor_a_' + n, n, PAINTERS[n].kind, PAINTERS[n].kind === 'engrave' ? [0.74, 0.53, 0.24] : null);
for (const n of ['motto', 'motto2', 'motto3', 'motto4']) artMat('minor_c_' + n, n, 'carve', [0.27, 0.235, 0.19]);

let live = null;
const wanted = new Set();
/** Select an artwork material. UVs run 0..1 with v up. */
export function art(g, name) {
  const A = ATLAS[name]; if (!A) throw new Error('no art ' + name);
  need(A.page); return g.m('minor_a_' + name);
}
/** Make sure an atlas-only mask is resident. */
export function needArt(name) { need(ATLAS[name].page); }
export function carved(g, name) { need(ATLAS[name].page); return g.m('minor_c_' + name); }
export const aspect = (name) => PAINTERS[name].w / PAINTERS[name].h;
function need(p) { if (wanted.has(p)) return; wanted.add(p); if (live) live.paint(p); }
/** Fitted artwork quad in local XY. */
export function artQuad(g, name, x0, y0, x1, y1, z = 0, uv) {
  art(g, name);
  if (!uv) return g.fitV(x0, y0, x1, y1, z);
  const [u0, v0, u1, v1] = uv;
  return g.face([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], [0, 0, 1], [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]);
}

export const MIRROR = { hw: 1.0, h: 3.45 };
export const ABYSS = { hs: 1.0 };
// ------------------------------------------------------------------ WGSL
const CODE = /* wgsl */`
@group(3) @binding(6) var mnArt: texture_2d_array<f32>;
var<private> mn_env: f32;
var<private> mn_kind: u32;

fn mnAA(d: f32, w: f32) -> f32 { return 1.0 - smoothstep(-w, w, d); }
fn mnSeg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let pa = p - a; let ba = b - a; let h = saturate1(dot(pa, ba) / dot(ba, ba)); return length(pa - ba * h); }
fn mnSmin(a: f32, b: f32, k: f32) -> f32 { let h = saturate1(0.5 + 0.5 * (b - a) / k); return mix(b, a, h) - k * h * (1.0 - h); }

var<private> mn_out: vec4f;
var<private> mn_lit: vec3f;

// Structured reflection for polished plate: a dim hall with tall windows and rows of lamps.
// Everything is scaled from the room's own ambient so that dim rooms stay dim.
fn mnEnv(R: vec3f, rough: f32, amb: IAmb) -> vec3f {
  let az = atan2(R.z, R.x);
  let bl = 0.05 + rough * 0.7;
  let comp = iComp();
  let r2 = iRoom(2u);
  let sky = iSky() * r2.w * icfg.a.z * comp;
  let base = amb.diff;
  let warm = amb.warm * comp + base * vec3f(0.5, 0.42, 0.34);
  var c = base * mix(0.15, 1.4, smoothstep(-0.5, 0.6, R.y));
  c *= 0.25 + 1.2 * smoothstep(0.0, 0.06 + bl, abs(R.y + 0.02));
  c *= 0.55 + 0.9 * smoothstep(0.2, 0.8, abs(fract(az / 6.2831853 * 5.0 + 0.2) - 0.5) * 2.0);
  // tall bright panels
  let k = 7.0; let cell = az / 6.2831853 * k; let id = floor(cell); let f = abs(fract(cell) - 0.5);
  let hsh = hash11(id + 3.0);
  let pan = (1.0 - smoothstep(0.08, 0.12 + bl + 0.06, f)) * smoothstep(-0.15 - bl, -0.05, R.y) * (1.0 - smoothstep(0.45, 0.55 + bl, R.y));
  c += (sky * 2.0 + base * 2.0 + warm * 3.0) * pan * step(0.45, hsh);
  // lamp band
  let k2 = 13.0; let c2 = az / 6.2831853 * k2 + 0.3; let id2 = floor(c2); let f2 = (fract(c2) - 0.5) * 0.48;
  let ly = R.y - (0.05 + 0.4 * hash11(id2 + 11.0));
  let lamp = exp(-(f2 * f2 + ly * ly) / (0.003 + rough * rough * 0.08));
  c += warm * 16.0 * lamp * (1.0 - rough) * step(0.3, hash11(id2));
  // overhead soft box
  c += (warm * 2.5 + base * 0.6) * smoothstep(0.55, 0.9, R.y) * 0.8;
  c += warm * 1.0 * exp(-abs(R.y - 0.25) * 6.0);
  return c;
}

fn mnPal(v: f32, i: i32) -> vec3f {
  // 0 field, 1 dark, 2 light, 3 gold, 4 second
  if (v < 0.5) { switch i { case 0: { return vec3f(0.13, 0.022, 0.018); } case 1: { return vec3f(0.04, 0.014, 0.013); } case 2: { return vec3f(0.3, 0.23, 0.15); } case 3: { return vec3f(0.28, 0.17, 0.06); } default: { return vec3f(0.075, 0.02, 0.02); } } }
  if (v < 1.5) { switch i { case 0: { return vec3f(0.03, 0.038, 0.075); } case 1: { return vec3f(0.015, 0.016, 0.03); } case 2: { return vec3f(0.3, 0.26, 0.2); } case 3: { return vec3f(0.28, 0.18, 0.06); } default: { return vec3f(0.14, 0.03, 0.025); } } }
  switch i { case 0: { return vec3f(0.035, 0.07, 0.045); } case 1: { return vec3f(0.02, 0.025, 0.02); } case 2: { return vec3f(0.32, 0.27, 0.18); } case 3: { return vec3f(0.3, 0.19, 0.06); } default: { return vec3f(0.15, 0.04, 0.03); } }
}
fn mnMotif(q: vec2f, aa: f32) -> vec2f {
  let r = length(q); let a = atan2(q.y, q.x);
  return vec2f(mnAA(r - 0.3 - 0.1 * cos(a * 6.0), aa), mnAA(r - 0.12, aa));
}
// runner: uv.x across -1..1, uv.y along in half-widths
fn mnRunner(uv: vec2f, v: f32, aa: f32) -> vec3f {
  let ax = abs(uv.x); let d = 1.0 - ax;
  var c = mnPal(v, 0);
  // field lattice
  var g = uv * 3.2; g.x += 0.5 * (floor(g.y) % 2.0);
  let mo = mnMotif(fract(g) - 0.5, aa * 3.2);
  c = mix(c, mnPal(v, 4), mo.x * 0.8); c = mix(c, mnPal(v, 3), mo.y * 0.6);
  // repeating medallions
  let q = vec2f(uv.x, (fract(uv.y / 1.8) - 0.5) * 1.8);
  let a = atan2(q.y, q.x);
  let md = (abs(q.x) / 0.55 + abs(q.y) / 0.72) + 0.06 * sin(a * 12.0);
  let w = aa * 1.8;
  c = mix(c, mnPal(v, 3), mnAA(md - 1.06, w));
  c = mix(c, mnPal(v, 1), mnAA(md - 1.0, w));
  c = mix(c, mnPal(v, 0), mnAA(md - 0.72, w));
  c = mix(c, mnPal(v, 2) * 0.8, mnAA(abs(md - 0.62) - 0.03, w));
  let r = length(q);
  c = mix(c, mnPal(v, 3), mnAA(r - 0.17 - 0.05 * cos(a * 8.0), aa));
  c = mix(c, mnPal(v, 1), mnAA(r - 0.07, aa));
  let pq = vec2f(uv.x, (fract(uv.y / 1.8 + 0.5) - 0.5) * 1.8);
  c = mix(c, mnPal(v, 3), mnAA(abs(pq.x) + abs(pq.y) - 0.14, aa));
  if (d < 0.3) {
    c = mnPal(v, 1);
    let b = vec2f(fract(uv.y * 4.0) - 0.5, (d - 0.16) * 4.0);
    let z = abs(b.x) + abs(b.y);
    c = mix(c, mnPal(v, 4) * 1.4 + mnPal(v, 0) * 0.5, mnAA(z - 0.42, aa * 4.0));
    c = mix(c, mnPal(v, 2) * 0.8, mnAA(z - 0.16, aa * 4.0));
    c = mix(c, mnPal(v, 3), mnAA(abs(d - 0.27) - 0.018, aa));
    c = mix(c, mnPal(v, 3), mnAA(abs(d - 0.05) - 0.014, aa));
  }
  return c;
}
fn mnRug(uv: vec2f, v: f32, aa: f32) -> vec3f {
  let asp = vec2f(1.0, 1.4);
  let q = (uv - 0.5) * asp; let a = abs(q);
  let d = min(0.5 - a.x, 0.7 - a.y);
  var c = mnPal(v, 0);
  var f = q * 14.0; f.x += 0.5 * (floor(f.y) % 2.0);
  let mo = mnMotif(fract(f) - 0.5, aa * 14.0);
  c = mix(c, mnPal(v, 4) * 1.3, mo.x * 0.8); c = mix(c, mnPal(v, 3), mo.y * 0.5);
  let cq = (vec2f(0.37, 0.57) - a) / vec2f(0.2, 0.24);
  let cd = length(cq) + 0.04 * sin(atan2(cq.y, cq.x) * 14.0);
  c = mix(c, mnPal(v, 3), mnAA(cd - 1.06, aa * 5.0)); c = mix(c, mnPal(v, 1), mnAA(cd - 1.0, aa * 5.0));
  let mq = q / vec2f(0.22, 0.33); let ma = atan2(mq.y, mq.x);
  let md = length(mq) * (1.0 + 0.25 * abs(sin(ma * 2.0))) + 0.05 * sin(ma * 16.0);
  c = mix(c, mnPal(v, 3), mnAA(md - 1.08, aa * 4.0));
  c = mix(c, mnPal(v, 1), mnAA(md - 1.0, aa * 4.0));
  c = mix(c, mnPal(v, 0), mnAA(md - 0.62 - 0.08 * cos(ma * 8.0), aa * 4.0));
  c = mix(c, mnPal(v, 2) * 0.8, mnAA(md - 0.3 - 0.06 * cos(ma * 8.0), aa * 4.0));
  if (d < 0.13) {
    let along = select(q.y, q.x, (0.7 - a.y) < (0.5 - a.x));
    c = mnPal(v, 1);
    let b = vec2f(fract(along * 12.0) - 0.5, (d - 0.068) * 12.0);
    let z = abs(b.x) + abs(b.y);
    c = mix(c, mnPal(v, 4) * 1.5 + mnPal(v, 0) * 0.4, mnAA(z - 0.42, aa * 12.0));
    c = mix(c, mnPal(v, 2) * 0.8, mnAA(z - 0.16, aa * 12.0));
    c = mix(c, mnPal(v, 3), mnAA(min(abs(d - 0.022), abs(d - 0.115)) - 0.007, aa));
  }
  return c;
}

fn mnMask(q: vec2f, r: vec4f, pg: i32, lod: f32) -> vec3f {
  if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) { return vec3f(0.0); }
  let c = textureSampleLevel(mnArt, ismp, r.xy + vec2f(q.x, 1.0 - q.y) * r.zw, pg, lod).rgb;
  return sqrt(c);
}

// The mirror of longing. uv in metres, origin at bottom centre of the glass. k = awakening 0..1.
// Output is in display-ish units: 1.0 is the brightest glow.
fn mnMirror(uv: vec2f, rd: vec3f, t: f32, k: f32, ext: vec2f, r: vec4f, pg: i32) -> vec3f {
  // parallax is compressed so that the vision stays within the glass from oblique views
  let sl = clamp(rd.xy / max(rd.z, 0.2), vec2f(-1.6), vec2f(1.6));
  let cool = vec3f(0.42, 0.52, 0.72);
  let warm = vec3f(1.0, 0.70, 0.40);
  let tint = mix(cool, warm, 0.12 + 0.78 * k);
  let q = vec2f(uv.x / (ext.x * 2.0) + 0.5, uv.y / ext.y);

  // far hall
  let far = uv + sl * vec2f(0.9, 0.5);
  let ctr = vec2f(0.0, 1.75);
  let dc = length((far - ctr) * vec2f(1.0, 0.72));
  var c = tint * (0.04 + 0.9 * exp(-dc * dc * 1.3) * (0.55 + 0.45 * k));
  c += cool * 0.05 * smoothstep(0.0, 3.4, uv.y);
  // receding arches
  for (var i = 0; i < 4; i++) {
    let fi = f32(i);
    let p = uv + sl * vec2f(0.75 - fi * 0.17, 0.4 - fi * 0.09) - vec2f(0.0, 1.2);
    let s = 0.42 + fi * 0.3;
    let a = vec2f(abs(p.x), p.y) / s;
    let d = select(a.x - 1.0, length(vec2f(a.x + 0.35, a.y - 0.6)) - 1.35, a.y > 0.6);
    let edge = exp(-abs(d) * 14.0 / (1.0 + fi * 0.3));
    c *= 1.0 - 0.28 * smoothstep(0.0, 0.25, d);
    c += tint * edge * (0.10 + 0.10 * k) * (1.0 - fi * 0.15);
  }
  // floor sheen
  let fl = uv + sl * 0.4;
  c += tint * exp(-abs(fl.x) * 2.2) * (1.0 - smoothstep(0.0, 1.1, fl.y)) * (0.12 + 0.2 * k) * (0.7 + 0.3 * sin(fl.y * 30.0));

  // drifting mist
  let mp = uv + sl * 0.5;
  let mist = fbm2(mp * 0.9 + vec2f(t * 0.05, -t * 0.04), 4);
  let mist2 = fbm2(uv * 1.6 + vec2f(-t * 0.05, -t * 0.07), 3);

  // the vision: crowd far, a couple near, seen against the light
  let wob = vec2f(mist - 0.5, mist2 - 0.5) * (0.06 - 0.045 * k);
  let vq = vec2f(q.x, (uv.y - 0.1) / 2.75);
  let back = mnMask(vq + sl * vec2f(0.16, 0.05) + wob, r, pg, 1.0 + (1.0 - k) * 1.5);
  let sway = vec2f(sin(t * 0.6) * 0.004, 0.0);
  let nq = vq + sl * vec2f(0.07, 0.025) + wob * 0.5 + sway;
  let near = mnMask(nq, r, pg, 0.5 + (1.0 - k) * 2.2);
  let halo = mnMask(nq, r, pg, 4.5).r;
  let wakeB = 0.25 + 0.75 * smoothstep(0.2, 1.0, k);
  let wakeN = 0.4 + 0.6 * smoothstep(0.0, 0.7, k);
  let breathe = 0.9 + 0.1 * sin(t * 0.8);
  let reveal = mix(smoothstep(0.35, 0.65, mist), 1.0, k);
  let mb = saturate1(back.g) * wakeB * (0.4 + 0.6 * reveal);
  let nr = saturate1(near.r);
  let mn = nr * wakeN * (0.5 + 0.5 * reveal) * breathe;
  let glowc = mix(vec3f(0.62, 0.72, 0.95), vec3f(1.0, 0.78, 0.52), 0.25 + 0.75 * k);
  c = mix(c, c * 0.5 + glowc * 0.05, mb * 0.8);
  c += glowc * back.b * wakeB * 0.35 * (1.0 - mn);
  c += glowc * halo * (1.0 - nr) * 0.3 * wakeN;
  c = mix(c, c * 0.16 + glowc * 0.03, mn * 0.92);
  c += glowc * near.b * nr * wakeN * 0.6;
  // rim of light wrapping round the edges
  c += glowc * nr * (1.0 - smoothstep(0.45, 0.95, halo)) * 0.6 * wakeN * breathe;

  c += tint * smoothstep(0.4, 0.8, mist) * (0.16 - 0.06 * k);
  c += cool * smoothstep(0.45, 0.8, mist2) * 0.06 * (1.0 - k * 0.6);
  // motes
  let g = mp * 6.0 + vec2f(0.0, -t * 0.25); let id = floor(g); let hh = hash22(id);
  let md = length(fract(g) - 0.2 - hh * 0.6);
  c += glowc * exp(-md * md * 2500.0) * step(0.9, hash12(id + 4.0)) * (0.15 + 0.4 * k) * (0.5 + 0.5 * sin(t * 2.0 + hh.x * 20.0));
  // aged silvering toward the edges
  let top = ext.y - 1.15;
  var e = min(ext.x - abs(uv.x), uv.y);
  if (uv.y > top) { let rr = (ext.x * ext.x + 1.15 * 1.15) / (2.0 * ext.x); e = min(e, rr - length(vec2f(abs(uv.x) + rr - ext.x, uv.y - top))); }
  let fox = fbm2(uv * 5.0, 3);
  let edge = smoothstep(0.0, 0.5, e + (fox - 0.5) * 0.45);
  c *= 0.25 + 0.75 * edge;
  c *= 1.0 - 0.5 * smoothstep(0.62, 0.75, fox) * (1.0 - edge * 0.7);
  return c;
}

// Bottomless shaft. uv in metres from centre, rd = view ray in (x, z, down).
fn mnAbyss(uv: vec2f, rd: vec3f, t: f32, hs: f32) -> vec3f {
  let dir = vec3f(rd.x + 1e-5, rd.y + 1e-5, max(rd.z, 0.05));
  let tx = (select(-hs, hs, dir.x > 0.0) - uv.x) / dir.x;
  let ty = (select(-hs, hs, dir.y > 0.0) - uv.y) / dir.y;
  let th = max(min(abs(tx), abs(ty)), 0.0);
  let h = vec3f(uv, 0.0) + dir * th;
  let onx = abs(tx) < abs(ty);
  let along = select(h.x, h.y, onx);
  let side = select(select(1.0, 2.0, dir.y > 0.0), select(3.0, 4.0, dir.x > 0.0), onx);
  var b = vec2f(along * 2.0 + side * 7.0, h.z * 3.2); b.x += 0.5 * (floor(b.y) % 2.0);
  let f = fract(b); let mortar = smoothstep(0.0, 0.1, min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y)));
  let n0 = tnoise(vec2f(along, h.z) * 0.8 + side).r;
  let fall = exp(-h.z * 1.8);
  let corner = 0.5 + 0.5 * smoothstep(0.0, 0.5, hs - abs(along));
  var c = vec3f(0.55, 0.6, 0.7) * (0.5 + 0.6 * hash12(floor(b))) * (0.3 + 0.7 * mortar) * (0.6 + 0.8 * n0) * fall * corner * select(1.0, 0.7, onx);
  // tendrils climbing the walls
  let vn = abs(fbm2(vec2f(along * 1.6 + side * 3.0, h.z * 0.5 + sin(t * 0.3) * 0.05), 3) - 0.5);
  let vine = smoothstep(0.035, 0.0, vn) * smoothstep(0.2, 1.5, h.z);
  c = mix(c, vec3f(0.02, 0.05, 0.02) * (fall + 0.15), vine);
  // far below, something green stirs
  let deep = uv + dir.xy / dir.z * 7.0;
  let n = fbm2(deep * 0.7 + vec2f(t * 0.05, t * 0.03), 3);
  let v2 = smoothstep(0.05, 0.0, abs(fbm2(deep * 1.3 + n * 2.0 - t * 0.04, 3) - 0.5));
  let glow = vec3f(0.10, 0.32, 0.16) * smoothstep(0.35, 0.75, n) * (1.0 - v2 * 0.9);
  c += glow * 1.6 * smoothstep(1.5, 6.0, h.z);
  return c;
}

// One layer of scattered straw stalks. Returns (coverage, shade).
fn mnStalks(p: vec2f, ang: f32, seed: f32) -> vec2f {
  let q = rot2(ang) * p * vec2f(5.0, 60.0);
  let row = floor(q.y);
  let x = q.x + hash11(row + seed) * 7.0;
  let id = vec2f(floor(x), row + seed * 31.0);
  let h = hash22(id);
  let f = vec2f(fract(x), fract(q.y));
  let len = 0.5 + h.x * 0.5;
  let across = abs(f.y - 0.5 + (h.y - 0.5) * 0.3);
  let cov = step(0.35, h.y) * (1.0 - smoothstep(0.18, 0.4, across)) * smoothstep(0.0, 0.08, f.x) * (1.0 - smoothstep(len - 0.08, len, f.x));
  return vec2f(cov, 0.55 + 0.7 * h.x);
}
`;

const SURF = /* wgsl */`
    case 40u: { // polished metal
      mn_env = m.params2.w; mn_kind = 1u;
      let tarn = tnoise3(wp * 1.7).g;
      let fine = tnoise3(wp * 9.0).r;
      (*s).albedo = mix(alb, m.baseColor.rgb * si.color.rgb, 0.6) * (0.9 + 0.16 * tarn);
      (*s).roughness = clamp(mix(rough, m.pbr.x, 0.6) + (tarn - 0.5) * 0.1 + (fine - 0.5) * 0.05, 0.1, 1.0);
    }
    case 41u: { // painted artwork
      let kind = m.ids.w & 255u; let pg = i32(m.ids.w >> 8u);
      let r = m.params2;
      let q = clamp(si.uv, vec2f(0.0), vec2f(1.0));
      let auv = r.xy + vec2f(q.x, 1.0 - q.y) * r.zw;
      let tpm = m.params.w; // texels per metre
      let lod = clamp(log2(max(si.footprint * tpm, 1e-4)) - 0.4, 0.0, 7.0);
      var c = textureSampleLevel(mnArt, ismp, auv, pg, lod).rgb;
      let n = tnoise(wp.xy * 0.7 + wp.z * 0.5).r;
      switch kind {
        case 0u: { // woven cloth
          let w = si.uv * vec2f(r.z, r.w) * 2048.0 * 0.5;
          let fade = detailFade(si, 0.006);
          let weave = mix(1.0, 0.88 + 0.12 * sin(w.x * 3.0) * sin(w.y * 3.0) + 0.06, fade);
          let l = luminance(c);
          c = mix(vec3f(l), c, 0.82) * 0.6 * weave * (0.85 + 0.3 * n);
          (*s).albedo = c * si.color.rgb; (*s).roughness = 0.9; (*s).sheen = 0.5; (*s).specular = 0.3;
        }
        case 1u: { (*s).albedo = c * 0.62 * si.color.rgb * (0.92 + 0.16 * n); (*s).roughness = 0.85; (*s).specular = 0.3; }
        case 2u: { (*s).albedo = c * 0.75 * si.color.rgb; (*s).roughness = 0.8; (*s).specular = 0.3; }
        case 3u: { (*s).albedo = c * 0.7 * si.color.rgb * (0.9 + 0.2 * n); (*s).roughness = 0.5; }
        case 4u: { (*s).albedo = c * 0.7 * si.color.rgb; (*s).roughness = 0.32 + n * 0.15; }
        case 5u: {
          let gild = smoothstep(0.15, 0.25, c.r) * step(c.b * 2.2, c.r) * step(c.r * 0.45, c.g);
          (*s).albedo = mix(c * 0.75, c * 1.3, gild) * si.color.rgb; (*s).metallic = gild * 0.6; (*s).roughness = 0.4 + 0.15 * n;
          mn_env = gild * 0.6; mn_kind = 1u;
        }
        case 6u: { // floating glyphs of light (additive)
          var k = 1.0; if (si.instParams.y > 0.5) { k = si.instParams.z; }
          let fl = 0.85 + 0.15 * sin(t * 2.0 + wp.x * 3.0 + wp.z * 2.0);
          mn_out = vec4f(c * si.color.rgb * em * k * fl * iComp(), 0.0);
        }
        case 11u: { (*s).albedo = c * 0.62 * si.color.rgb; (*s).roughness = 0.12; (*s).specular = 0.6; }
        case 7u: {
          var k = 1.0; if (si.instParams.y > 0.5) { k = si.instParams.z; }
          let sl = 0.8 + 0.2 * sin(si.uv.y * 400.0);
          let nz = hash12(floor(si.uv * 160.0) + floor(t * 24.0));
          let roll = 0.9 + 0.1 * sin(si.uv.y * 6.0 - t * 3.0);
          (*s).albedo = vec3f(0.02); (*s).roughness = 0.15;
          (*s).emissive = mix(vec3f(nz * 0.6), c, 0.85) * sl * roll * em * k * iComp();
        }
        case 8u, 10u: {
          let cut = 1.0 - c.r;
          let c2 = textureSampleLevel(mnArt, ismp, auv + vec2f(0.0, -0.0012), pg, lod).r;
          (*s).albedo = m.baseColor.rgb * si.color.rgb * mix(1.0, 0.08, cut) * (0.9 + 0.2 * n);
          (*s).normal = perturbNormal(si, vec2f(0.0, (c2 - c.r) * 1.5));
          (*s).ao = ao * mix(1.0, 0.4, cut);
          if (kind == 8u) { (*s).metallic = mix(0.85, 0.1, cut); mn_env = 0.6 * (1.0 - cut); mn_kind = 1u; }
        }
        default: { // stained glass
          let sky = iSky() * 2.2 + world.lightColor.rgb * 0.12;
          (*s).albedo = c * 0.12; (*s).roughness = 0.2;
          (*s).emissive = c * (sky * 1.6 + vec3f(0.03, 0.035, 0.05)) * em * si.color.rgb;
        }
      }
    }
    case 42u, 43u: { // carpets
      var c: vec3f; let aa = max(si.footprint, 0.002);
      if (mode == 42u) { c = mnRunner(si.uv, m.params2.w, aa); } else { c = mnRug(si.uv, m.params2.w, aa * 0.35); }
      let n = tnoise(wp.xz * 0.35).r; let n2 = tnoise(wp.xz * 3.0).g;
      var wear = smoothstep(0.5, 0.8, tnoise(wp.xz * 0.12 + 0.3).r);
      if (mode == 42u) { wear = max(wear * 0.6, (1.0 - smoothstep(0.1, 0.6, abs(si.uv.x))) * 0.6 * n); }
      c *= (0.8 + 0.4 * n) * (0.85 + 0.3 * n2);
      c = mix(c, vec3f(luminance(c)) * 1.25 + 0.008, wear * 0.35);
      (*s).albedo = c * si.color.rgb;
    }
    case 44u: { // mirror of longing
      let N = si.normal; let T = normalize(cross(vec3f(0.0, 1.0, 0.0), N)); let B = cross(N, T);
      let rd = vec3f(dot(-si.V, T), dot(-si.V, B), dot(si.V, N));
      var k = 0.0; if (si.instParams.y > 0.5) { k = si.instParams.z; }
      let c = mnMirror(si.uv, rd, t, k, vec2f(${MIRROR.hw.toFixed(3)}, ${MIRROR.h.toFixed(3)}), m.params2, i32(m.ids.w));
      let amb = iAmbient(wp, N);
      let day = world.groundColor.w;
      let refl = iEnv(wp, reflect(-si.V, N), 0.08, amb);
      let fr = 0.5 + 0.5 * pow(1.0 - saturate1(dot(N, si.V)), 3.0);
      mn_out = vec4f(c * em * (1.0 + day * 2.5) * iComp() + min(refl, vec3f(0.2)) * vec3f(0.8, 0.85, 0.9) * fr * 0.5, 1.0);
    }
    case 45u: { // abyss
      let rd = vec3f(-si.V.x, -si.V.z, si.V.y);
      mn_out = vec4f(mnAbyss(si.uv, rd, t, m.params2.x) * em * (1.0 + world.groundColor.w * 1.5) * iComp(), 1.0);
    }
    case 46u: { // trampled straw
      let p = wp.xz;
      let fade = detailFade(si, 0.02);
      let big = tnoise(p * 0.11).rg;
      let mid = tnoise(p * 0.9).r;
      var acc = 0.0; var sh = 0.55;
      if (fade > 0.01) {
        let w = p + (big - 0.5) * 0.6;
        for (var i = 0; i < 4; i++) {
          let fi = f32(i);
          let st = mnStalks(w + fi * 3.7, fi * 0.83 + 0.3, fi + 1.0);
          let sel = st.x * smoothstep(0.25, 0.6, tnoise(p * 0.35 + fi * 0.37).g + 0.1);
          sh = mix(sh, st.y, sel); acc = max(acc, sel);
        }
      }
      sh = mix(0.75, sh, fade);
      var c = m.baseColor.rgb * sh * (0.7 + 0.6 * mid);
      c = mix(c, c * vec3f(0.55, 0.5, 0.45), smoothstep(0.45, 0.7, big.x));
      c = mix(c, vec3f(luminance(c)) * 0.9, smoothstep(0.5, 0.75, big.y) * 0.5);
      if (m.params2.x > 0.5) {
        // ragged fringe: uv.x carries coverage
        let cov = si.uv.x;
        if (cov < 0.99) {
          let s1 = mnStalks(p * 0.7 + 11.0, 0.4, 7.0).x; let s2 = mnStalks(p * 0.7 + 5.0, 1.9, 9.0).x; let s3 = mnStalks(p * 0.8 + 2.0, 2.7, 5.0).x;
          let clump = fbm2(p * 2.2, 3);
          let strands = max(max(s1, s2), s3);
          (*s).alpha = cov * 1.5 + (clump - 0.5) * 1.6 + strands * 0.55 * smoothstep(0.05, 0.3, cov) - 0.25;
        }
      }
      (*s).albedo = c * si.color.rgb;
      (*s).roughness = 0.92; (*s).specular = 0.25;
      (*s).normal = normalize(si.normal + vec3f(mid - 0.5, 0.0, big.y - 0.5) * 0.5 + vec3f(acc - 0.5, 0.0, 0.5 - acc) * 0.25 * fade);
      (*s).ao = ao * mix(1.0, 0.7 + 0.3 * acc, fade);
    }
    case 47u: { // decaying plaster: damp, cracks and fallen patches
      let q = vec2f(wp.x + wp.z, wp.y);
      let hy = wp.y - r0.y;
      let n1 = fbm2(q * 0.45 + 3.1, 4);
      let n2 = fbm2(q * 2.3, 3);
      let streak = fbm2(vec2f(q.x * 2.2, q.y * 0.25), 3);
      var c = (*s).albedo;
      let dampm = smoothstep(0.5, 0.7, streak * 0.7 + n1 * 0.4 + (hy - 3.0) * 0.08);
      c *= mix(vec3f(1.0), vec3f(0.55, 0.52, 0.46), dampm * 0.8);
      c *= 0.8 + 0.4 * n2;
      let hole = n1 + (n2 - 0.5) * 0.16 + (tnoise(q * 2.1).r - 0.5) * 0.04 + m.params2.w;
      let hm = smoothstep(0.612, 0.622, hole);
      let rim = smoothstep(0.59, 0.612, hole) * (1.0 - hm);
      let lip = (1.0 - smoothstep(0.62, 0.65, hole)) * hm;
      // coursed rubble behind the plaster
      let qq = q + (vec2f(n2, tnoise(q * 0.9).g) - 0.5) * 0.05;
      let row = floor(qq.y / 0.17);
      let bw = 0.28 + 0.2 * hash11(row + 1.7);
      let bx = qq.x / bw + hash11(row * 3.1) * 5.0;
      let bid = vec2f(floor(bx), row);
      let bf = vec2f(fract(bx), fract(qq.y / 0.17));
      let ed = min(min(bf.x, 1.0 - bf.x) * bw, min(bf.y, 1.0 - bf.y) * 0.17);
      let mort = mix(0.8, smoothstep(0.004, 0.02, ed + (tnoise(q * 4.0).r - 0.5) * 0.012), detailFade(si, 0.04));
      let stone = mix(vec3f(luminance(c)), c, 0.5) * vec3f(0.95, 0.9, 0.85) * (0.5 + 0.3 * hash12(bid)) * (0.62 + 0.38 * mort) * (0.75 + 0.5 * tnoise(q * 1.3).r) * (1.0 - lip * 0.45);
      let cr = abs(fbm2(q * 0.9 + 11.0, 4) - 0.5);
      let crack = (1.0 - smoothstep(0.0, 0.005 + si.footprint, cr)) * smoothstep(0.5, 0.6, n1 + 0.06) * detailFade(si, 0.03);
      c = c * (1.0 - crack * 0.5) * (1.0 + rim * 0.08);
      (*s).albedo = mix(c, stone, hm);
      (*s).ao = ao * mix(1.0, 0.65 + 0.35 * mort - lip * 0.2, hm);
      (*s).normal = perturbNormal(si, (vec2f(n2 - 0.5, 0.5 - n2) * 0.3 + (bf - 0.5) * 0.5 * hm));
    }
    case 48u: { // clear crystal glazing
      let N = si.normal; let V = si.V; let nv = abs(dot(N, V));
      let F = 0.03 + 0.6 * pow(1.0 - nv, 5.0);
      let amb = iAmbient(wp, N);
      let R = reflect(-V, N);
      let refl = min(iEnv(wp, R, 0.06, amb), amb.diff * 6.0 + 0.01);
      let ci = clusterIndex(si.fragCoord, dot(wp - view.camPos.xyz, view.camFwd.xyz));
      let cnt = min(clusterCount(ci), 16u);
      var spec = vec3f(0.0);
      let r4 = iRoom(4u);
      for (var i = 0u; i < cnt; i++) {
        let l = clusterLight(ci, i); let att = lightAttenuation(l, wp); if (att <= 0.0) { continue; }
        let lg = u32(l.extra.y); var gain = 1.0;
        if (lg > 0u) { let z = izones[min(lg, 8191u)]; if (z > 0.5) { gain = icfg.b.z * iComp(); if (r4.w > 0.5 && abs(z - r4.w) > 0.5) { continue; } } }
        let Ld = normalize(l.posRadius.xyz - wp);
        spec += l.color.rgb * att * gain * min(iGGX(saturate1(dot(N, normalize(Ld + V))), 0.05) * 0.006, 0.4);
      }
      // faint diagonal sheen so that the pane reads as glass
      let sq = (wp.x + wp.z) * 0.9 + wp.y * 0.6 + dot(V, vec3f(0.7, 0.0, 0.7)) * 1.5;
      let sheen = smoothstep(0.75, 0.9, fract(sq)) * (1.0 - smoothstep(0.9, 1.0, fract(sq))) + 0.5 * smoothstep(0.6, 0.64, fract(sq)) * (1.0 - smoothstep(0.64, 0.68, fract(sq)));
      let smudge = 0.7 + 0.6 * tnoise3(wp * 0.8).r;
      let a = clamp(m.params2.x + F * 0.5, 0.0, 0.8);
      let c = refl * (F + 0.025) * smudge + min(spec, vec3f(0.25)) + amb.diff * sheen * 0.12 * m.params2.y + m.baseColor.rgb * amb.diff * m.params2.x;
      mn_out = vec4f(c, a);
    }
    default: {}`;

const SHADE_HOOK = /* wgsl */`var env = iEnv(si.worldPos, R, rough, amb);
  if (mn_kind == 1u) {
    // soft shoulder on direct highlights, and a share of the incident light scattered back so plate reads under lamps
    let lim = 0.25 + luminance(amb.diff) * 40.0;
    let pk = max(col.r, max(col.g, col.b));
    if (pk > lim) { col *= (lim + (pk - lim) / (1.0 + (pk - lim) / lim)) / pk; }
    col += s.albedo * mn_lit * mix(0.022, 0.008, mn_env);
    if (mn_env > 0.0) { let me = mnEnv(R, rough, amb); env = mix(env, env * 0.55 + me * 1.3, mn_env); }
  }`;
const LIGHT_AT = 'col += iLight(N, V, dv / dist,';
const LIGHT_HOOK = 'if (mn_kind == 1u) { mn_lit += min(rad, vec3f(6.0)) * (0.35 + 0.65 * saturate1(dot(N, dv / dist))); }\n      ';

// name -> [mode, params2, overrides]. Modes 40 and 47 keep the baked texture layer.
const SPECIAL = {
  minor_plate: [40, [0, 0, 0, 1.0], { metallic: 1, roughness: 0.2, color: [1, 1, 1] }],
  minor_gold: [40, [0, 0, 0, 1.0], { metallic: 1, roughness: 0.27, color: [1.0, 0.7, 0.3] }],
  minor_silver: [40, [0, 0, 0, 1.0], { metallic: 1, roughness: 0.26, color: [0.9, 0.9, 0.9] }],
  minor_gilt: [40, [0, 0, 0, 0.75], { metallic: 0.95, roughness: 0.38, color: [0.78, 0.55, 0.25] }],
  minor_oldgilt: [40, [0, 0, 0, 0.9], { metallic: 1, roughness: 0.3, color: [0.46, 0.29, 0.1] }],
  minor_inlay: [40, [0, 0, 0, 0.3], { metallic: 0.8, roughness: 0.5, color: [0.4, 0.29, 0.14] }],
  minor_brass: [40, [0, 0, 0, 0.7], { metallic: 0.95, roughness: 0.36, color: [0.72, 0.52, 0.25] }],
  minor_bronze: [40, [0, 0, 0, 0.65], { metallic: 0.95, roughness: 0.4, color: [0.56, 0.37, 0.21] }],
  minor_copper: [40, [0, 0, 0, 0.6], { metallic: 0.95, roughness: 0.36 }],
  minor_steel: [40, [0, 0, 0, 0.7], { metallic: 0.95, roughness: 0.34, color: [0.58, 0.59, 0.61] }],
  minor_chrome: [40, [0, 0, 0, 1.0], { metallic: 1, roughness: 0.2, color: [0.8, 0.8, 0.82] }],
  minor_carvegilt: [40, [0, 0, 0, 0.6], { metallic: 0.9 }],
  minor_runner: [42, [0, 0, 0, 0]], minor_runner2: [42, [0, 0, 0, 1]], minor_runner3: [42, [0, 0, 0, 2]],
  minor_rug: [43, [0, 0, 0, 0]], minor_rug2: [43, [0, 0, 0, 1]], minor_rug3: [43, [0, 0, 0, 2]],
  minor_straw: [46, [0, 0, 0, 0]],
  minor_strawbed: [46, [1, 0, 0, 0], { renderClass: 'cutout', alphaCutoff: 0.5, castShadow: false }],
  minor_oldplaster: [47, [0, 0, 0, -0.02]],
  minor_dingy: [47, [0, 0, 0, -0.1]],
  minor_glass: [48, [0.02, 1, 0, 0], { color: [0.3, 0.4, 0.4] }],
  minor_glassedge: [48, [0.25, 2, 0, 0], { color: [0.3, 0.6, 0.55] }],
};
const KEEP_TEX = new Set([40, 47]);
const rectOf = (n) => { const r = ATLAS[n]; return [r.x / PAGE, r.y / PAGE, r.w / PAGE, r.h / PAGE]; };
SPECIAL.minor_mirror = [44, rectOf('vision'), { emissiveIntensity: 0.13, userId: ATLAS.vision.page }];
SPECIAL.minor_abyss = [45, [ABYSS.hs, 0, 0, 0], { emissiveIntensity: 0.035 }];

// approximate texels per metre for mip selection
const TPM = { cloth: 300, paper: 450, chalk: 260, paint: 600, oil: 350, inlay: 220, glow: 300, screen: 500, engrave: 400, glasswin: 250, carve: 450, glaze: 420 };

const DOWN = `@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(i: FullscreenOut) -> @location(0) vec4f { return textureSampleLevel(src, smp, i.uv, 0.0); }`;

export async function installShader(W, ctx) {
  const M = W.mats; if (!M?.shader?.hooks?.surface || ctx.params?.has('minornoart')) return;
  const src = M.shader.hooks.surface, at = src.lastIndexOf('default: {}');
  const shade0 = M.shader.hooks.shade, hook = 'var env = iEnv(si.worldPos, R, rough, amb);';
  if (at < 0 || !shade0.includes(hook) || typeof OffscreenCanvas === 'undefined') return;
  const surface = (src.slice(0, at) + SURF.trim() + src.slice(at + 'default: {}'.length)).replace('i_mode = mode;', 'i_mode = mode; mn_out = vec4f(-1.0); mn_kind = 0u; mn_env = 0.0; mn_lit = vec3f(0.0);');
  const head = shade0.indexOf('{') + 1;
  const shade = (shade0.slice(0, head) + '\n  if (mn_out.x >= 0.0) { return mn_out; }\n' + shade0.slice(head)).replace(hook, SHADE_HOOK).replace(LIGHT_AT, LIGHT_HOOK + LIGHT_AT);
  const gpu = ctx.gpu, dev = gpu.device, smp = dev.createSampler({ magFilter: 'linear', minFilter: 'linear' }), mips = 9, T = GPUTextureUsage, fmt = 'rgba8unorm-srgb';
  const tex = gpu.createTexture({ label: 'minor.art', size: [PAGE, PAGE, PAGES], format: fmt, mipLevelCount: mips, usage: T.TEXTURE_BINDING | T.COPY_DST | T.RENDER_ATTACHMENT });
  const [sh, down] = await Promise.all([
    ctx.renderer.createShader({ name: 'interiors_minor', code: M.code + CODE, bindings: [...M.bindings, { type: 'textureArray', resource: tex.createView({ dimension: '2d-array' }) }], vertex: M.shader.hooks.vertex, surface, shade }),
    gpu.fullscreen('minor.down', DOWN, { format: fmt }),
  ]);
  if (!sh || sh.failed || !down) { console.warn('[minor] shader unavailable'); return; }

  const view = (l, m) => tex.createView({ dimension: '2d', baseArrayLayer: l, arrayLayerCount: 1, baseMipLevel: m, mipLevelCount: 1 });
  const done = new Set();
  const paint = (p) => {
    if (done.has(p)) return; done.add(p);
    const cv = new OffscreenCanvas(PAGE, PAGE), g = cv.getContext('2d');
    g.fillStyle = '#403830'; g.fillRect(0, 0, PAGE, PAGE);
    for (const [n, A] of Object.entries(ATLAS)) {
      if (A.page !== p) continue;
      const D = PAINTERS[n];
      g.fillStyle = D.kind === 'engrave' ? '#fff' : D.kind === 'glow' || D.kind === 'mask' ? '#000' : D.fb; g.fillRect(A.x - PAD, A.y - PAD, A.w + PAD * 2, A.h + PAD * 2);
      g.save(); g.beginPath(); g.rect(A.x, A.y, A.w, A.h); g.clip(); g.translate(A.x, A.y); g.scale(A.w / D.w, A.h / D.h);
      try { D.fn(g, rng('minor:' + n), D.w, D.h); } catch (e) { console.warn('[minor] art ' + n, e); }
      g.restore();
    }
    dev.queue.copyExternalImageToTexture({ source: cv }, { texture: tex, origin: [0, 0, p] }, [PAGE, PAGE]);
    const enc = dev.createCommandEncoder();
    for (let m = 1; m < mips; m++) { const rp = enc.beginRenderPass({ colorAttachments: [{ view: view(p, m), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }); rp.setPipeline(down); rp.setBindGroup(0, gpu.bindGroup(down, [view(p, m - 1), smp])); rp.draw(3); rp.end(); }
    dev.queue.submit([enc.finish()]);
  };
  live = { paint, sh };

  for (const [name, [mode, p2, ovr]] of Object.entries(SPECIAL)) {
    const d = MATS[name], cur = d && ctx.materials.get(d.full); if (!cur) continue;
    const p = cur.def.params, q = cur.def.params2, keep = KEEP_TEX.has(mode);
    const patch = { shader: sh, emissive: [1, 1, 1], emissiveIntensity: 0, params: keep ? [p[0], p[1], mode, p[3]] : [-1, 1, mode, 0], params2: keep ? [q[0], q[1], q[2], p2[3]] : p2, ...(ovr || {}) };
    ctx.materials.update(d.full, patch);
  }
  for (const A of ART_MATS) {
    const r = ATLAS[A.item], d = MATS[A.name];
    const em = { glow: 2.6, screen: 0.5, glasswin: 1.2 }[A.kind] || 0;
    const patch = { shader: sh, emissive: [1, 1, 1], params: [-1, 1, 41, TPM[A.kind]], params2: rectOf(A.item), userId: KINDS[A.kind] | (r.page << 8), emissiveIntensity: em, metallic: A.kind === 'engrave' ? 0.85 : 0 };
    // the transparent pass blends premultiplied colour, so zero alpha adds light
    if (A.kind === 'glow') Object.assign(patch, { doubleSided: false, castShadow: false });
    ctx.materials.update(d.full, patch);
  }
  for (const p of wanted) paint(p);
}
