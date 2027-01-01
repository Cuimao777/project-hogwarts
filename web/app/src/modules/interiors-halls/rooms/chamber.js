// The chamber behind the High Table: portraits, a fire and comfortable chairs.
import { Kit, m4, PROF, TURN, opening, outlineTop, arc2, foil, lerp, smoothstep, PI, TAU } from '../kit.js';
import { layoutRect, wallFor, wallU, wallPt, wallYaw, shiftP, buildReveal, surround, circleCW } from '../arch.js';
import { addDoor } from '../doors.js';
import { P, put, iBook, iGoblet, iVase, iJug, iChair, faceTo } from '../common.js';
import { defineMats, coreLive, slotsFor, slotBlocked, wallSlots, archN, shaft, rosette, wallColliders, onWall, spans, rectP, passage, hanger } from './ent_kit.js';
import { entArt, prewarmEntArt } from './ent_art.js';
import * as E from './ent_props.js';

const LOOK = { top: [0.024, 0.022, 0.02], bot: [0.022, 0.015, 0.01], glow: [1.0, 0.55, 0.25], glowK: 0.8, density: 0.25, day: 0.14, win: [1, 0], winK: 0.7, fill: 0.35, env: 0.7, ceil: 0.4, base: 0.4 };
const DADO = 1.2, RAIL = 4.55;
const TX = -2.9, TZ = -0.1;

function mats(W) {
  defineMats(W);
  const def = (n, ...a) => { if (!W.mats.ids.has(n)) W.mats.define(n, ...a); };
  def('ent_ch_wall', 'damask', 1.0, '#1c241e', '#28322a', 0.85, { mode: 'cloth', sheen: 0.35, spec: 0.25, bump: 0.6 });
  def('ent_ch_stone', 'trim', 2.0, '#776d5e', '#5f574b', 0.78, { mac: 0.2, wear: 0.7, grime: 0.8 });
  def('ent_ch_ashlar', 'ashlar', 3.6, '#776e62', '#5e574d', 0.85, { mac: 0.2 });
  def('ent_ch_floor', 'herring', 2.6, '#3f2c1d', '#2e2016', 0.6, { mac: 0.3, rv: 1.2 });
  def('ent_ch_oak', 'wood', 1.8, '#3e2b1c', '#2a1d13', 0.6, { mac: 0.15 });
  def('ent_ch_panel', 'wood', 1.4, '#4a3220', '#33231a', 0.5, { mac: 0.1 });
  def('ent_ch_ceil', 'planks', 2.2, '#2c2118', '#1e1610', 0.75, { mac: 0.2 });
}

const U = (w, along) => (w.n[0] ? wallU(w, w.c[0], along) : wallU(w, along, w.c[1]));

async function build(room, W) {
  mats(W);
  const A = await entArt(W);
  const ctx = room.ctx, k = room.k, f = room.f, d = room.d, R = room.R;
  const hx = room.hx, hz = room.hz, H = room.h;
  const gate = room.stairs.find((s) => s.kind === 'gate');
  const live = coreLive(room) || !!gate?.live;
  const slots = slotsFor(room);

  // ------------------------------------------------------------ openings
  const gw = gate ? gate.w : 0, gh = gate ? gate.h : 0;
  // the servants' gate runs straight through the south window, so that window has to go
  const clash = (w) => !!gate && Math.abs(w.inner[2] - gate.z) < 0.5 && Math.abs(w.inner[0] - gate.x) < (w.width + gw) / 2 + 0.1 && w.sill < gh;
  const extra = gate ? [{ id: 'gate', x: gate.x, z: gate.z, w: gw, h: gh, out: rectP(-gw / 2, 0, gw / 2, gh) }] : [];
  const walls = layoutRect(room, { skipWin: (w) => w.id === 'w0125' || clash(w), extraHoles: extra, reveal: { sx: 0.3, st: 0.12, sb: 0.12 } });
  room.walls = walls;
  const [WN, WE, WS, WW] = walls;
  for (const w of walls) { w.slots = wallSlots(slots, w); w.used = []; }

  // fireplace on the south wall beside the openings
  const FW = 3.4;
  const southCuts = WS.holes.map((h) => { const x = wallPt(WS, (h.u0 + h.u1) / 2)[0], hw = (h.u1 - h.u0) / 2 + 0.5; return [x - hw, x + hw]; });
  const clear = (c) => !southCuts.some(([a, b]) => c + FW / 2 > a && c - FW / 2 < b);
  let fx = 3.8;
  if (!clear(fx)) for (let i = 0; i < 60; i++) { const c = i % 2 ? -(i >> 1) * 0.2 : (i >> 1) * 0.2; if (Math.abs(c) < hx - FW / 2 - 0.3 && clear(c)) { fx = c; break; } }
  const use = (w, along, half, y0 = 0, y1 = H) => { const u = U(w, along); w.used.push({ u0: u - half, u1: u + half, y0, y1 }); };
  use(WS, fx, FW / 2 + 0.05);
  for (const w of walls) {
    for (const e of w.doors) { w.used.push({ u0: e.u - e.D.w / 2 - 0.4, u1: e.u + e.D.w / 2 + 0.4, y0: 0, y1: e.D.h - 0.6 }); w.used.push({ u0: e.u - e.D.w / 2 + 0.1, u1: e.u + e.D.w / 2 - 0.1, y0: 0, y1: e.D.h + 0.05 }); w.used.push({ u0: e.u - 0.5, u1: e.u + 0.5, y0: 0, y1: e.D.h + 0.4 }); }
    for (const e of w.wins) w.used.push({ u0: e.u - e.G.w / 2 - 0.55, u1: e.u + e.G.w / 2 + 0.55, y0: 0, y1: H });
    for (const e of w.extra || []) w.used.push({ u0: e.u - e.w / 2 - 0.25, u1: e.u + e.w / 2 + 0.25, y0: 0, y1: e.h + 0.35 });
  }

  // ------------------------------------------------------------ shell
  const castle = !!ctx.services.get('castle');
  for (const w of walls) {
    k.tm(w.M, () => {
      const L = w.len / 2;
      k.m('ent_ch_wall');
      k.wall(-L - 0.3, 0, L + 0.3, H + 0.3, w.holes, { step: 1.0, vstep: 1.0, pen: (x, y) => k.occ(lerp(0.6, 1, smoothstep(0, 1.2, Math.min(L - Math.abs(x), H - y)))) });
      const cuts = w.holes.filter((h) => h.y0 < DADO).map((h) => { const p = h.win ? -0.08 : h.extra ? 0.0 : 0.3; return [h.u0 - p, h.u1 + p]; });
      for (const [a, b] of spans(-L, L, cuts)) wainscot(k, a, b);
      // frieze and cornice
      const top = w.holes.filter((h) => h.y1 > RAIL - 0.1).map((h) => [h.u0 - 0.05, h.u1 + 0.05]);
      for (const [a, b] of spans(-L, L, top)) {
        k.m('ent_ch_oak');
        k.rectXY(a, RAIL, b, H, 0.02);
        k.course(a, b, RAIL - 0.05, [[0, 0], [0.03, 0.05], [0.07, 0.06], [0.1, 0.02]], 0.02, { caps: true });
        k.course(a, b, H - 0.42, PROF.cornice(0.95), 0.02, { caps: true });
        const n = Math.max(1, Math.round((b - a) / 0.9)), pw = (b - a) / n;
        for (let i = 0; i < n; i++) { k.m('ent_ch_panel', 0.8); k.rb(a + pw * (i + 0.5), RAIL + 0.22, 0.03, pw - 0.12, 0.24, 0.03, 0.012, 1, 'z'); }
      }
      for (const e of w.wins) k.tf(e.u, e.y, 0, 0, () => windowDress(k, e, !castle));
      for (const e of w.doors) k.tf(e.u, e.y, 0, 0, () => doorDress(k, e));
    });
    wallColliders(room, w, H, w.holes.filter((h) => h.door).map((h) => ({ u0: h.u0, u1: h.u1, y0: 0, y1: h.y1 })));
  }
  for (const w of walls) for (const e of w.doors) {
    const D = Object.getPrototypeOf(e.D);
    if (D.owner && D.owner !== room.id) continue;
    if (D.noPassage && !D.entPass) continue;
    D.noPassage = true;
    if (D.id === 'door_657' && !D.owner) Object.assign(D, { owner: room.id, swing: 1, leafAt: 0.85, angle: 1.6, leaf: { style: 'panel', wood: 'oak_dark', t: 0.08, handleMat: 'brass' } });
    passage(room, D, e.out, { wall: 'ent_ch_ashlar', floor: 'flag', trim: 'ent_ch_stone', ribs: D.len > 3 ? [1.0, D.len - 1.0] : null, ribD: 0.06 });
    if (D.B && D.len > 2 && !W.byId.get(D.A?.id) && e.D.sign < 0) { // isolated preview: close the far end
      const a = room.L([D.a.p[0], D.y, D.a.p[1]]);
      k.tf(a[0], a[1], a[2], Math.atan2(-e.D.out[0], -e.D.out[1]), () => { k.m('black'); k.poly(e.out, 0); });
    }
  }
  // floor
  k.m('ent_ch_floor');
  const fy = 0.006; // just above the core stair's threshold strip
  k.gridXZ(-hx - 0.1, -hz - 0.1, hx + 0.1, hz + 0.1, fy, 14, 10, (x, z) => k.occ(lerp(0.55, 1, smoothstep(0, 1.4, Math.min(hx - Math.abs(x), hz - Math.abs(z))))));
  k.occ(1);
  k.m('ent_ch_oak', 0.9);
  const bw = 0.45;
  for (const s of [-1, 1]) { k.rectXZ(-hx, s > 0 ? hz - bw : -hz, hx, s > 0 ? hz : -hz + bw, fy + 0.002); k.rectXZ(s > 0 ? hx - bw : -hx, -hz + bw, s > 0 ? hx : -hx + bw, hz - bw, fy + 0.002); }
  room.floorCol();
  ceiling(k, hx, hz, H);

  // ------------------------------------------------------------ hearth
  const hang = hanger(room, A);
  let fp;
  room.build(k, fx, 0, hz, PI, (q) => { fp = hearth(q, FW, H); });
  room.reserve(fx, hz - 0.5, 2);
  hang(fx, fp.top + 1.3, hz - fp.bd, PI, 1.4, 1.72, { art: A.portraits[0], frameMat: 'ent_gilt', liner: null, frame: 0.17, flip: false });
  const mz = hz - fp.d;
  room.candles(f, fx - 1.25, fp.top, mz, 0, (q) => P.candelabra(q, 0, 0, 0, { h: 0.4, arms: 2, rot: 0, mat: 'ent_gilt2' }));
  room.candles(f, fx + 1.25, fp.top, mz, 0, (q) => P.candelabra(q, 0, 0, 0, { h: 0.4, arms: 2, rot: 0, mat: 'ent_gilt2' }));
  P.vase(d, fx - 0.7, fp.top, mz, { h: 0.3, color: '#4a5468', urn: true });
  P.hourglass(d, fx + 0.72, fp.top, mz, 0.26, { mat: 'brass' });
  mantelClock(d, fx, fp.top, mz);

  if (gate) secretDoor(room, W, gate, live, hang, A);

  furnish(room, { fx, walls, slots, use });

  // ------------------------------------------------------------ portraits lining the walls
  for (const s of slots) if (!s.live) hang(s.l[0], s.cy, s.l[2], Math.atan2(s.n[0], s.n[1]), s.width, s.height, { oval: Math.abs(s.width - s.height) < 0.05, land: false });
  gallery(room, walls, hang, R);

  for (const [x, z] of [[0.3, -3.6], [0.5, -0.8], [-1.0, 3.4], [-5.6, -1.0], [2.2, -1.8]]) room.spawn(x, 0, z, faceTo(x, z, fx, hz));
  routeNav(room, gate);
}

// ------------------------------------------------------------------ shell details
function wainscot(k, a, b) {
  const L = b - a; if (L < 0.1) return;
  k.m('ent_ch_oak', 0.85); k.rectXY(a, 0, b, DADO, 0.03);
  k.m('ent_ch_oak');
  k.course(a, b, 0, PROF.plinth(0.45), 0.03);
  k.course(a, b, DADO - 0.06, [[0, 0], [0.02, 0.04], [0.05, 0.05], [0.07, 0.08], [0.1, 0.08], [0.11, -0.03]], 0.03, { caps: true });
  const n = Math.max(1, Math.round(L / 0.62)), pw = L / n;
  if (pw < 0.3) return;
  for (let i = 0; i < n; i++) {
    const c = a + pw * (i + 0.5);
    k.m('ent_ch_panel', 0.8 + k.R() * 0.2); k.jitterUV();
    k.rb(c, 0.66, 0.04, pw - 0.12, 0.8, 0.025, 0.01, 1, 'z');
    k.rb(c, 0.66, 0.055, pw - 0.26, 0.64, 0.025, 0.012, 1, 'z');
  }
  k.uvOff = [0, 0];
}

function ceiling(k, hx, hz, H) {
  k.m('ent_ch_ceil'); k.occ(0.7); k.gridXZ(-hx - 0.4, -hz - 0.4, hx + 0.4, hz + 0.4, H, 6, 6, null, -1); k.occ(1);
  k.rectXZ(-hx - 0.6, -hz - 0.6, hx + 0.6, hz + 0.6, H + 0.25, 1); // sun lid
  const nx = 6, nz = 5, sx = (hx * 2) / nx, sz = (hz * 2) / nz;
  k.m('ent_ch_oak', 0.8);
  for (let i = 1; i < nx; i++) { const x = -hx + i * sx; k.rb(x, H - 0.2, 0, 0.3, 0.4, hz * 2, 0.03, 1, 'Y'); k.rb(x, H - 0.42, 0, 0.2, 0.05, hz * 2, 0.015, 1, 'Y'); }
  for (let j = 1; j < nz; j++) { const z = -hz + j * sz; k.rb(0, H - 0.16, z, hx * 2, 0.32, 0.24, 0.03, 1, 'Y'); }
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const cx = -hx + (i + 0.5) * sx, cz = -hz + (j + 0.5) * sz, a = sx / 2 - 0.32, b = sz / 2 - 0.3;
    k.m('ent_ch_oak', 0.7);
    for (const s of [-1, 1]) { k.bx(cx, H - 0.04, cz + s * b, a * 2 + 0.08, 0.08, 0.08, 'Y'); k.bx(cx + s * a, H - 0.04, cz, 0.08, 0.08, b * 2, 'Y'); }
    k.m('ent_ch_panel', 0.8); k.tf(cx, H, cz, [PI, 0, 0], () => k.lathe2(0, 0, 0, [[0.2, 0], [0.18, 0.03], [0.11, 0.05], [0.06, 0.1], [0, 0.12]], { seg: 16, fixed: true, mod: (q, t, n) => (n < 3 ? 1 + 0.15 * Math.cos(q * 8) : 1) }));
  }
  k.m('ent_ch_oak', 0.75);
  for (let i = 1; i < nx; i++) for (let j = 1; j < nz; j++) k.turn(-hx + i * sx, H - 0.6, -hz + j * sz, 0.08, 0.18, [[0, 0], [0.5, 0.3], [0.8, 0.6], [0.6, 0.8], [1, 1]], 8);
}

function windowDress(k, e, glazing) {
  const G = e.G, reach = Math.max(0.3, e.win.depth - 0.35);
  k.m('ent_ch_stone', 0.9);
  buildReveal(k, e.win, G, { reach });
  surround(k, G, { trim: 'ent_ch_stone', rich: true, surroundScale: 0.6 });
  if (glazing) {
    const z = -reach + 0.06, O = G.outer, hw = G.w / 2;
    k.m('ent_ch_stone', 0.8);
    k.rb(0, G.h / 2, z, 0.08, G.h, 0.1, 0.015);
    k.rb(0, G.h * 0.45, z, G.w, 0.08, 0.1, 0.015);
    k.m('iron');
    // diamond leading
    const inside = (x, y) => y > 0.02 && Math.abs(x) < hw - 0.02 && y < outlineTop(O, x) - 0.02;
    for (const s of [-1, 1]) for (let c = -G.h; c < G.h + 1; c += 0.32) {
      let run = null;
      for (let i = 0; i <= 40; i++) {
        const x = lerp(-hw, hw, i / 40), y = c + s * x * 1.4, ok = inside(x, y) && i < 40;
        if (ok && !run) run = [x, y];
        if (!ok && run) { const x1 = lerp(-hw, hw, (i - 1) / 40), y1 = c + s * x1 * 1.4; if (x1 - run[0] > 0.05) k.face([run[0], run[1] - 0.01, z], [x1, y1 - 0.01, z], [x1, y1 + 0.01, z], [run[0], run[1] + 0.01, z], [0, 0, 1]); run = null; }
      }
    }
    k.m('glass'); k.poly(O, z - 0.03);
  }
}

function doorDress(k, e) {
  k.m('ent_ch_stone');
  k.archMould(e.out, PROF.arch(0.6), 0);
  const D = e.D;
  k.slab([[-0.1, D.h - 0.03], [0.1, D.h - 0.03], [0.15, D.h + 0.4], [-0.15, D.h + 0.4]], 0, 0.17, { bevel: 0.02 });
  for (const s of [-1, 1]) k.rb(s * (D.w / 2 + 0.18), 0.15, 0.08, 0.42, 0.3, 0.18, 0.02, 1, 'zy');
}

// ------------------------------------------------------------------ furniture
function furnish(room, { fx, walls, slots, use }) {
  const [WN, WE, WS, WW] = walls, f = room.f, d = room.d, hx = room.hx, hz = room.hz, H = room.h, R = room.R;
  const onW = (w, along, off, fn, r = 1) => { const [x, z] = wallPt(w, U(w, along), off); return put(room, x, z, wallYaw(w), fn, r); };
  const chair = (x, z, tx, tz, o, tw = 0) => put(room, x, z, faceTo(x, z, tx, tz) + tw, (q) => P.armchair(q, o), 0.7);
  const sconce = (w, along, y, light) => {
    const [x, z] = wallPt(w, U(w, along), 0);
    if (slotBlocked(slots, x, y, z, 0.3, 0.6)) return;
    use(w, along, 0.25, y - 0.25, y + 0.45);
    room.candles(f, x, y, z, wallYaw(w), (q) => P.sconce(q, { n: 2, mat: 'ent_gilt2' }), light ? { light, r: 5 } : {});
  };

  // ---- by the fire: an open horseshoe of chairs ----
  const cz = hz - 3.1;
  P.rug(f, fx, cz, 4.0, 5.4, 'art_rug_red', PI / 2, { tint: 0.5 });
  chair(fx - 1.85, hz - 2.2, fx + 0.3, hz - 2.5, { wing: true, mat: 'leather_red', color: [0.75, 0.75, 0.75], back: 1.25, pillow: '#6a5434' }, 0.12);
  chair(fx + 1.85, hz - 2.15, fx - 0.3, hz - 2.5, { wing: true, color: '#3a3424', back: 1.25, pillow: '#5a241c' }, -0.1);
  chair(fx + 1.7, hz - 4.3, fx - 0.6, hz - 2.7, { seats: 2, color: '#40201c', back: 0.95, pillow: '#6e5a36' }, 0.05);
  chair(fx - 1.6, hz - 4.25, fx + 0.2, hz - 2.4, { mat: 'leather_brown', back: 1.0, pillow: '#3a4234' }, -0.15);
  put(room, fx + 0.05, cz - 0.2, 0.06, (q) => {
    P.table(q, 1.4, 0.8, { h: 0.46, wood: 'walnut', stretch: true });
    P.plate(q, -0.25, 0.46, 0, 0.24, { mat: 'silver' });
    P.teapot(q, -0.3, 0.475, 0, { color: '#a8a090' }); P.cup(q, -0.12, 0.475, 0.1); P.cup(q, -0.14, 0.475, -0.12);
    P.bookStack(q, 0.4, 0.46, -0.12, 2);
  }, 0.7);
  iBook(room, fx + 0.4, 0.46, cz - 0.02, 0.4);
  iGoblet(room, fx + 0.15, 0.46, cz - 0.4);
  put(room, fx - 2.45, hz - 3.25, 0, (q) => { P.roundTable(q, 0.3, { h: 0.62 }); P.bookStack(q, 0.1, 0.62, 0.06, 2); }, 0.4);
  room.candles(f, fx - 2.55, 0.62, hz - 3.32, 0, (q) => P.candleCluster(q, 0, 0, 0, 3, { mat: 'bronze' }), { light: 2, r: 4.5 });
  put(room, fx + 2.8, hz - 3.0, 0, (q) => P.roundTable(q, 0.3, { h: 0.62 }), 0.4);
  room.candles(f, fx + 2.8, 0.62, hz - 3.0, 0, (q) => P.candlestick(q, 0, 0, 0, { mat: 'bronze', h: 0.26 }));
  room.candles(f, fx + 2.85, 0, hz - 0.6, 0, (q) => E.standard(q, 1.5));
  room.candles(f, fx - 2.6, 0, hz - 0.55, 0, (q) => E.standard(q, 1.5));

  // ---- the long table, running down the western half ----
  const tx = TX, tz = TZ, tw = 3.6, td = 1.2, th = 0.78;
  P.rug(f, tx, tz, 3.6, 5.6, 'art_rug_red2', 0, { tint: 0.55 });
  // table frame: local x runs along world +z
  const T = (a, b) => [tx - b, tz + a];
  put(room, tx, tz, -PI / 2, (q) => {
    E.refectory(q, tw, td, { h: th });
    q.m('velvet', P.tint('#3e1a16')); q.rb(0, th + 0.004, 0, tw + 0.02, 0.008, 0.38, 0.003);
    for (const s of [-1, 1]) q.rb(s * (tw / 2 + 0.012), th - 0.12, 0, 0.01, 0.25, 0.38, 0.004);
    E.fruitBowl(q, 0, th + 0.008, 0, 0.2);
    for (const x of [-1.15, 0, 1.15]) for (const s of [-1, 1]) if (!(x === 0 && s > 0)) P.plate(q, x, th, s * 0.4, 0.13, { mat: 'silver' });
    P.goblet(q, -0.93, th, 0.3, { mat: 'gold_old' }); P.goblet(q, 1.37, th, -0.3, { mat: 'gold_old' }); P.goblet(q, 0.22, th, -0.3, { mat: 'silver' }); P.goblet(q, -0.93, th, -0.3, { mat: 'silver' });
    P.openBook(q, 0.05, th, 0.4, { rot: 0.1 });
    P.bottle(q, 0.36, th + 0.008, 0.06, { color: '#3a1410' });
    P.sheet(q, -1.6, th, -0.36, { rot: 0.4 });
    P.bowl(q, 1.5, th + 0.008, 0, 0.14, { mat: 'pewter' });
  }, 2);
  for (const s of [-1, 1]) { const [x, z] = T(s * 0.8, 0); room.candles(f, x, th + 0.008, z, 0, (q) => P.candelabra(q, 0, 0, 0, { h: 0.42, arms: 4, mat: 'ent_gilt2' })); }
  { let [x, z] = T(1.37, 0.3); iGoblet(room, x, th, z); [x, z] = T(-0.36, -0.05); iJug(room, x, th + 0.008, z); [x, z] = T(1.62, 0.38); iBook(room, x, th, z); [x, z] = T(-1.6, 0.36); iJug(room, x, th, z); }
  const seat = (a, b, yaw, o = {}) => { const [x, z] = T(a, b); room.build(f, x, 0, z, yaw - PI / 2 + R.range(-0.08, 0.08), (q) => E.dineChair(q, o)); };
  seat(-1.15, 0.9, PI); seat(0, 0.95, PI + 0.06); seat(1.15, 0.9, PI);
  seat(-1.15, -0.92, 0.1); seat(1.15, -0.98, -0.18);
  { const [x, z] = T(0.05, -1.1); iChair(room, x, z, -PI / 2 + 0.3, 'oak_dark', '#401814'); }
  seat(tw / 2 + 0.42, 0, -PI / 2, { back: 1.4, peak: 0.18, crest: true, arms: true });
  seat(-tw / 2 - 0.45, 0.05, PI / 2 + 0.1, { back: 1.3, peak: 0.15, crest: true, arms: true });

  // chandelier over the table
  for (const s of [-1, 1]) room.build(f, TX, 3.2, s * 1.1, s, (q) => E.chandelier(q, 0.6, H - 3.2 - 0.3, { n: 6 }));
  room.light(TX, 3.0, 0, { i: 8, r: 9, color: [1, 0.6, 0.3], size: 0.8, flicker: 0.04, vol: 0.15 });

  // ---- sideboard on the south wall ----
  const sx = -4.6, sz = hz - 0.38;
  put(room, sx, sz, PI, (q) => {
    P.cabinet(q, 2.6, 0.95, { d: 0.55, wood: 'walnut' });
    P.plate(q, 0.55, 0.95, 0, 0.22, { mat: 'silver' });
    for (let i = 0; i < 3; i++) P.bottle(q, 0.45 + i * 0.11, 0.965, (i % 2) * 0.08 - 0.04, { flask: i === 1, color: ['#3a1a14', '#6a3a10', '#1e3020'][i] });
    E.fruitBowl(q, -0.55, 0.95, 0.02, 0.16);
  }, 1.3);
  iVase(room, sx + 1.05, 0.95, sz, 1.3);
  iGoblet(room, sx - 1.05, 0.95, sz - 0.1, 'silver'); iGoblet(room, sx - 0.95, 0.95, sz + 0.1, 'silver');
  room.candles(f, sx, 0.95, sz + 0.05, 0, (q) => P.candelabra(q, 0, 0, 0, { h: 0.5, arms: 4, mat: 'pewter' }), { light: 3, r: 5.5 });
  put(room, -6.85, 4.85, 0, (q) => P.globe(q, { r: 0.32, h: 0.95 }), 0.5);

  // ---- north-west: settle and a writing desk ----
  onW(WN, -4.4, 0.4, (q) => E.settle(q, 2.4, { wood: 'ent_ch_oak', back: 1.1, cushion: true, cushionMat: 'leather_green' }));
  put(room, -6.9, -4.9, 0, (q) => P.armillaryStand(q, { r: 0.32, h: 0.95 }), 0.4);
  onW(WW, -3.2, 0.08, (q) => P.bookcase(q, 2.0, 1.15, { wood: 'ent_ch_oak', d: 0.36 }));
  room.candles(f, -hx + 0.28, 1.27, -3.7, 0, (q) => P.candleCluster(q, 0, 0, 0, 3, { mat: 'bronze' }), { light: 2.5, r: 5 });
  P.bookStack(d, -hx + 0.28, 1.27, -2.7, 3);
  iBook(room, -hx + 0.28, 1.27, -3.15);
  if (!slotBlocked(slots, -2.3, 1.2, -hz, 0.4, 2.4)) { put(room, -2.3, -hz + 0.28, 0, (q) => P.grandfatherClock(q), 0.5); use(WN, -2.3, 0.4, 0, 2.4); }

  // ---- north-east: reading corner ----
  P.rug(f, 4.8, -3.3, 2.8, 3.8, 'art_rug_green', PI / 2 + 0.03, { tint: 0.6 });
  onW(WN, 5.3, 0.08, (q) => P.bookcase(q, 2.2, 1.15, { wood: 'ent_ch_oak', d: 0.36 }));
  room.candles(f, 4.6, 1.27, -hz + 0.28, 0, (q) => P.candleCluster(q, 0, 0, 0, 3, { mat: 'bronze' }));
  P.bookStack(d, 5.9, 1.27, -hz + 0.28, 3); P.skull(d, 5.3, 1.27, -hz + 0.28, 1, 0.3);
  put(room, 4.9, -3.1, 0, (q) => { P.roundTable(q, 0.42, { h: 0.68 }); P.chessSet(q, 0, 0.68, 0); }, 0.5);
  chair(6.05, -3.25, 4.9, -3.1, { mat: 'leather_green', pillow: '#6a5434' }, 0.1);
  chair(3.75, -2.95, 4.9, -3.1, { color: '#2a2e38', pillow: '#6a5434' }, -0.15);
  room.candles(f, 5.2, 0, -4.35, 0, (q) => E.standard(q, 1.45), { light: 3, r: 5.5 });
  put(room, 6.95, -4.9, 0, (q) => P.plant(q, 0, 0, 0, { kind: 'fern', s: 1.5, mat: 'ceramic', color: '#3a4a5a' }), 0.5);

  // ---- window seat ----
  for (const e of WE.wins) {
    const z = wallPt(WE, e.u)[1];
    onW(WE, z, 0.35, (q) => {
      q.m('ent_ch_oak'); q.rb(0, 0.2, 0, 2.0, 0.4, 0.55, 0.02, 1, 'zy'); q.rb(0, 0.41, 0.01, 2.08, 0.05, 0.6, 0.015);
      q.m('velvet', P.tint('#40201c')); q.soft(0, 0.48, 0.02, 1.95, 0.1, 0.52, 0.04, 0.02);
      q.m('brocade', P.tint('#6a5434')); for (const s of [-1, 1]) q.tf(s * 0.75, 0.7, -0.12, [1.2, s * -0.4, 0], () => q.pillow(0, 0, 0, 0.4, 0.15, 0.4));
      for (const s of [-0.4, 0.4]) q.mark('seat', s, 0, 0.05, { seat: 'bench', h: 0.52 });
      q.mark('col', 0, 0, 0, { sx: 2.0, sy: 0.5, sz: 0.55 });
    });
    iBook(room, hx - 0.4, 0.55, z + 0.2);
    room.light(hx - 1.5, 3.0, z, { i: 12, r: 10, mode: 'day', size: 1.5, flicker: 0, vol: 0.1 });
  }
  put(room, 2.6, -4.7, -0.4, (q) => P.lectern(q), 0.4);

  sconce(WS, -2.5, 2.2, 0);
  sconce(WW, 2.8, 2.2, 0);
  sconce(WW, -0.8, 2.2, 1.8);
  sconce(WS, 0.9, 2.2, 0);
  sconce(WN, 1.9, 2.4, 1.8);
}

/** Walk around the long table. */
function routeNav(room, gate) {
  const nav = room.ctx.nav, n = nav?.getNode(room.id); if (!n) return;
  n.pos = room.W(0.5, 0, -1.0);
  room.reroute('door:door_657', [[0.1, -4.6]]);
  room.reroute('door:hall_back_door', [[-0.2, -3.6], [-5.4, -3.6], [-6.0, -2.4], [-6.2, 1.0], [-7.0, 1.0]]);
  if (gate) room.reroute(gate.id + '.0', [[0.2, 2.2], [gate.x, gate.z - 1.3]]);
  for (const e of [...(nav.adj.get(room.id) || [])]) if (!['door:door_657', 'door:hall_back_door', gate?.id + '.0'].includes(e.id)) nav.reconnect(e.id, { enabled: e.enabled });
  room.navSegs = room.collectNav();
}

// ------------------------------------------------------------------ salon hang
/** Pack the free wall with portraits in loose columns. */
function gallery(room, walls, hang, R) {
  const Y0 = DADO + 0.25, Y1 = RAIL - 0.18, gap = 0.12;
  for (const w of walls) {
    const placed = [...w.slots.map((q) => ({ u0: q.u0 - 0.06, u1: q.u1 + 0.06, y0: q.y0 - 0.06, y1: q.y1 + 0.06 })), ...w.used];
    const L = w.len / 2 - 0.35;
    const free = (u0, u1, y0, y1) => u0 >= -L && u1 <= L && y0 >= Y0 - 0.01 && y1 <= Y1 + 0.01 && !placed.some((q) => u1 > q.u0 - gap && u0 < q.u1 + gap && y1 > q.y0 - gap && y0 < q.y1 + gap);
    const add = (c, y, pw, ph, o = {}) => {
      placed.push({ u0: c - pw / 2, u1: c + pw / 2, y0: y - ph / 2, y1: y + ph / 2 });
      const [x, z] = wallPt(w, c, 0);
      hang(x, y, z, wallYaw(w), pw, ph, { land: false, oval: pw < 1.0 && R() < 0.3, ...o });
    };
    // anchors: one large portrait centred in each generous free stretch
    const full = spans(-L, L, placed.filter((q) => q.y0 < 3.2 && q.y1 > 1.8).map((q) => [q.u0 - gap, q.u1 + gap]));
    for (const [a, b] of full) {
      const len = b - a;
      if (len > 2.6) {
        const n = len > 6 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const c = a + (len * (i + 0.5)) / n + R.range(-0.15, 0.15), pw = R.range(1.25, 1.5), ph = pw * 1.28, y = 2.75;
          if (free(c - pw / 2, c + pw / 2, y - ph / 2, y + ph / 2)) add(c, y, pw, ph, { oval: false, frameMat: 'ent_gilt', liner: null });
        }
      }
    }
    // fill with progressively smaller canvases
    const sizes = [[1.05, 1.35], [0.9, 1.12], [0.78, 0.98], [0.66, 0.82], [0.56, 0.7], [0.48, 0.58]];
    sizes.forEach(([sw, sh], si) => {
      for (let u = -L; u < L; u += 0.12) {
        const s = R.range(0.92, 1.08), pw = sw * s, ph = sh * s;
        // try positions from the eye line outward
        const ys = []; for (let y = Y0 + ph / 2; y <= Y1 - ph / 2; y += 0.1) ys.push(y);
        const pref = si < 2 ? 2.5 : si < 4 ? 3.2 : 2.9;
        ys.sort((p, q) => Math.abs(p - pref) - Math.abs(q - pref));
        for (const y of ys) {
          const c = u + pw / 2;
          if (!free(c - pw / 2, c + pw / 2, y - ph / 2, y + ph / 2)) continue;
          if (si === 0 && R() < 0.4) { u += 0.5; break; }
          if (si >= 4 && R() < 0.3) { u += 0.4; break; }
          add(c, y, pw, ph);
          u += pw + gap + R.range(0, 0.08);
          break;
        }
      }
    });
  }
}

// ------------------------------------------------------------------ chimney piece
/** Carved stone chimney piece with an oak overmantel. Origin on the wall, +z into the room. */
function hearth(k, W, H) {
  const w = 2.0, h = 1.4, d = 0.8, top = 2.0, st = 'ent_ch_stone';
  const out = archN(w, h, 'tudor', 0.5, 20);
  k.m('marble_dark'); k.rb(0, 0.025, d / 2 + 0.3, W + 0.5, 0.05, d + 0.6, 0.012, 1, 'y');
  k.m(st);
  k.wall(-W / 2, 0, W / 2, top, [{ pts: out.map(([x, y]) => [x, y || -0.01]) }], { z: d, step: 0.5, pen: (x, y) => k.dirt(smoothstep(0.9, 0, Math.abs(x)) * smoothstep(1.2, 1.6, y) * 0.6) });
  for (const s of [-1, 1]) k.rectZY(0, 0, d, top, s * W / 2, s);
  k.keep(() => {
    const back = out.map(([x, y]) => [x * 0.75, y * 0.95]);
    k.m('soot'); k.reveal(out, d, back, 0.1, { aoA: 0.8, aoB: 0.5 }); k.occ(0.5); k.poly(back, 0.1);
    k.m('black'); k.poly(shiftP(opening(1.0, 0.8, 'round', 0, 6), 0, 0.15), 0.11);
  });
  k.archMould(out, PROF.arch(0.4), d);
  k.slab([[-0.09, h - 0.03], [0.09, h - 0.03], [0.13, h + 0.24], [-0.13, h + 0.24]], d, d + 0.12, { bevel: 0.015 });
  for (const s of [-1, 1]) {
    const x = s * (W / 2 - 0.2);
    k.rb(x, 0.2, d + 0.08, 0.38, 0.4, 0.22, 0.02, 1, 'zy');
    shaft(k, x, 0.4, top - 0.42, d + 0.11, 0.09, { shaftMat: 'purbeck', seg: 12 });
    k.rb(x, top - 0.33, d + 0.1, 0.36, 0.2, 0.26, 0.02, 1, 'z');
    rosette(k, s * (w / 2 - 0.12), h + 0.02, d, 0.09, 8);
  }
  // frieze of quatrefoils
  for (let i = -3; i <= 3; i++) { const x = i * 0.34; k.tbar(circleCW(x, h + 0.36, 0.1, 14), 0.025, 0.03, d, { loop: true }); k.tbar(foil(x, h + 0.36, 0.085, 4, 0.35, 4), 0.018, 0.025, d, { loop: true }); }
  k.courseAlong([[-W / 2, top - 0.2, 0], [-W / 2, top - 0.2, d], [W / 2, top - 0.2, d], [W / 2, top - 0.2, 0]], PROF.cornice(0.5), { side: 1 });
  k.m('marble_dark'); k.rb(0, top + 0.05, d / 2 + 0.1, W + 0.36, 0.1, d + 0.26, 0.025);
  // breast
  const bd = 0.5, bw = W - 0.3, y0 = top + 0.1;
  k.m('ent_ch_ashlar', 0.85); k.bx(0, (y0 + H) / 2, bd / 2, bw, H - y0, bd, 'zyY');
  // oak overmantel
  const oh = H - 0.75 - y0;
  k.m('ent_ch_oak');
  k.rb(0, y0 + oh / 2, bd + 0.02, bw - 0.2, oh, 0.05, 0.01, 1, 'z');
  k.m('ent_ch_panel', 0.8);
  for (const s of [-1, 1]) k.rb(s * 1.0, y0 + oh / 2, bd + 0.05, 0.22, oh - 0.5, 0.02, 0.008, 1, 'z');
  k.m('ent_ch_oak');
  for (const s of [-1, 1]) {
    const x = s * (bw / 2 - 0.22);
    k.rb(x, y0 + 0.22, bd + 0.1, 0.26, 0.44, 0.2, 0.015);
    k.turn(x, y0 + 0.44, bd + 0.12, 0.07, oh - 0.85, TURN.post, 10);
    k.rb(x, y0 + oh - 0.34, bd + 0.1, 0.26, 0.16, 0.22, 0.015);
  }
  k.m('carved_wood', 0.8); k.rb(0, y0 + oh - 0.14, bd + 0.1, bw - 0.1, 0.24, 0.2, 0.01);
  k.m('ent_ch_oak'); k.courseAlong([[-bw / 2 + 0.05, y0 + oh - 0.02, bd], [-bw / 2 + 0.05, y0 + oh - 0.02, bd + 0.2], [bw / 2 - 0.05, y0 + oh - 0.02, bd + 0.2], [bw / 2 - 0.05, y0 + oh - 0.02, bd]], PROF.cornice(0.5), { side: 1 });
  k.rectXZ(-bw / 2, bd, bw / 2, bd + 0.3, y0 + oh + 0.18);
  // fender
  k.m('ent_gilt2');
  const fz = d + 0.45, fxw = w / 2 + 0.25;
  k.sweep(PROF.rect(0.03, 0.1), [[-fxw, 0.1, d + 0.22], [-fxw, 0.1, fz], [fxw, 0.1, fz], [fxw, 0.1, d + 0.22]], { closed: true });
  k.pipe([[-fxw, 0.24, d + 0.22], [-fxw, 0.24, fz], [fxw, 0.24, fz], [fxw, 0.24, d + 0.22]], 0.014, 6);
  for (let i = 0; i <= 8; i++) k.rod([-fxw + (i * fxw) / 4, 0.14, fz], [-fxw + (i * fxw) / 4, 0.24, fz], 0.008, 4);
  for (const s of [-1, 1]) k.ball(s * fxw, 0.27, fz, 0.03, 1, 8);
  // fire irons
  k.tf(W / 2 + 0.45, 0, 0.45, 0, () => {
    k.m('ent_gilt2'); k.cyl(0, 0, 0, 0.14, 0.1, 0.04, 12); k.rod([0, 0, 0], [0, 0.8, 0], 0.012, 6); k.ball(0, 0.82, 0, 0.03, 1, 8); k.torus(0, 0.72, 0, 0.08, 0.01, 12, 4);
    k.m('iron'); for (let i = 0; i < 3; i++) { const a = i * 2.1; k.rod([Math.cos(a) * 0.08, 0.72, Math.sin(a) * 0.08], [Math.cos(a) * 0.11, 0.08, Math.sin(a) * 0.11], 0.008, 4); }
  });
  // log basket
  k.tf(-W / 2 - 0.55, 0, 0.42, 0.2, () => {
    k.m('wicker', 0.7); k.lathe2(0, 0, 0, [[0.26, 0], [0.32, 0.35], [0.3, 0.35], [0.25, 0.05]], { seg: 14 });
    k.m('bark'); for (let i = 0; i < 6; i++) { const a = i * 1.1, r = i ? 0.14 : 0; k.rod([Math.cos(a) * r, 0.1, Math.sin(a) * r], [Math.cos(a) * r * 1.5, 0.6 + (i % 3) * 0.06, Math.sin(a) * r * 1.5], 0.06, 7); }
  });
  P.fireLogs(k, 0, 0.05, d * 0.5, w * 0.6);
  k.mark('fire', 0, 0.12, d * 0.5, { w: w * 0.65, h: 0.95, d: d * 0.5, light: 22, r: 11, off: d * 0.5 + 1.5 });
  k.mark('col', 0, 0, d / 2, { sx: W, sy: 2.2, sz: d });
  return { top: y0, d: d - 0.06, bd: bd + 0.045 };
}

function mantelClock(k, x, y, z) {
  k.tf(x, y, z, PI, () => {
    k.m('walnut'); k.rb(0, 0.03, 0, 0.42, 0.06, 0.16, 0.01);
    k.slab([[-0.18, 0.06], ...arc2(0, 0.2, 0.16, PI, 0, 10), [0.18, 0.06]], -0.07, 0.07, { back: true, bevel: 0.01 });
    k.m('art_clock'); const c = k.vertex(0, 0.21, 0.072, 0, 0, 1, 0.5, 0.5);
    for (let i = 0; i <= 20; i++) { const a = (i / 20) * TAU; k.vertex(Math.cos(a) * 0.1, 0.21 + Math.sin(a) * 0.1, 0.072, 0, 0, 1, 0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5); }
    for (let i = 0; i < 20; i++) k.t(c, c + 1 + i, c + 2 + i);
    k.m('brass'); k.tf(0, 0.21, 0.075, [PI / 2, 0, 0], () => k.torus(0, 0, 0, 0.105, 0.01, 20, 4));
  });
}

// ------------------------------------------------------------------ secret door
/** Jib door disguised as panelling, hiding the servants' stair. A portrait rides on the leaf. */
function secretDoor(room, W, g, live, hang, A) {
  const w = wallFor(room.walls, g.x, g.z), u = wallU(w, g.x, g.z), k = room.k;
  const [x, z] = wallPt(w, u, 0);
  const o = rectP(-g.w / 2, 0, g.w / 2, g.h);
  onWall(k, w, u, 0, () => {
    const oo = rectP(-g.w / 2 - 0.01, 0, g.w / 2 + 0.01, g.h + 0.01);
    k.m('ent_ch_ashlar', 0.7); k.reveal(oo, 0, oo, -0.3);
    if (live) { // close the corners against the vaulted core passage and hide its threshold strip
      const v = archN(g.w, g.h, 'ell', 0.45, 16);
      k.m('ent_ch_ashlar', 0.75);
      k.wall(-g.w / 2 - 0.02, 0, g.w / 2 + 0.02, g.h + 0.02, [{ pts: v.map(([a, b]) => [a, b || -0.01]) }], { z: -0.4 });
      k.reveal(oo, -0.3, oo, -0.4);
      k.reveal(v, -0.4, v, -0.8, { aoA: 0.8, aoB: 0.8 });
      k.m('ent_ch_stone', 0.8); k.rb(0, 0, -0.05, g.w, 0.03, 0.4, 0.008, 1, 'y');
    }
    // slim pilasters and an entablature make the bay look intentional
    k.m('ent_ch_oak');
    for (const s of [-1, 1]) {
      const px = s * (g.w / 2 + 0.11);
      k.rb(px, g.h / 2, 0.05, 0.2, g.h, 0.1, 0.012, 1, 'zy');
      k.rb(px, 0.15, 0.07, 0.26, 0.3, 0.14, 0.015, 1, 'zy');
      k.rb(px, g.h - 0.06, 0.07, 0.26, 0.12, 0.14, 0.015, 1, 'z');
      k.keep(() => { k.m('ent_ch_panel', 0.8); k.rb(px, g.h / 2 + 0.1, 0.1, 0.1, g.h - 0.8, 0.02, 0.008, 1, 'z'); });
    }
    k.rb(0, g.h + 0.1, 0.07, g.w + 0.5, 0.2, 0.14, 0.012, 1, 'z');
    k.courseAlong([[-g.w / 2 - 0.25, g.h + 0.2, 0], [-g.w / 2 - 0.25, g.h + 0.2, 0.14], [g.w / 2 + 0.25, g.h + 0.2, 0.14], [g.w / 2 + 0.25, g.h + 0.2, 0]], PROF.cornice(0.35), { side: 1 });
    k.rectXZ(-g.w / 2 - 0.3, 0, g.w / 2 + 0.3, 0.2, g.h + 0.34);
    k.m('ent_gilt2'); rosette(k, 0, g.h + 0.1, 0.14, 0.07, 8);
    if (!live) {
      k.m('ent_ch_ashlar', 0.6); k.reveal(o, -0.3, o, -3, { aoA: 0.7, aoB: 0.4 });
      k.m('flag', 0.6); k.rectXZ(-g.w / 2, -3, g.w / 2, 0, 0); k.m('black'); k.poly(o, -3);
      k.m('ent_far', 0.25); k.poly(rectP(-g.w / 2 + 0.2, 0, g.w / 2 - 0.2, 2.0), -2.98);
    }
  });
  if (!live) {
    const [cx, cz] = wallPt(w, u, -1.5); room.col(cx, -0.5, cz, 3, 0.5, 3);
    const a = wallPt(w, u - 1, -2.5), b = wallPt(w, u + 1, -2.5); room.colWall(a[0], a[1], b[0], b[1], 0, 3);
    for (const s of [-1, 1]) { const p = wallPt(w, u + s * (g.w / 2 + 0.2), 0), q = wallPt(w, u + s * (g.w / 2 + 0.2), -2.5); room.colWall(p[0], p[1], q[0], q[1], 0, 3); }
  }
  const lw = g.w - 0.01, lh = g.h - 0.01, hinge = [-g.w / 2 + 0.005, 0, -0.03];
  // sinks back, then slides away inside the wall
  const motion = { fn: (e) => m4.compose([hinge[0] - (g.w + 0.05) * smoothstep(0.25, 1, e), 0, hinge[2] + 0.24 * smoothstep(0, 0.3, e)]) };
  // leaf frame: +z points out of the room; the room side is -z
  const side = (q, fn) => q.tf(lw, 0, 0, PI, fn);
  const art = A.portraits[Math.min(A.portraits.length - 1, 6)];
  const pic = (q, canvas) => { const go = () => hang(lw / 2, 1.92, 0.03, 0, 0.78, 0.98, { kit: q, canvas, art, frameMat: 'ent_gilt', liner: null, flip: false }); side(q, () => (canvas === q ? go() : side(canvas, go))); };
  const cv = A.bindGroup ? new Kit(16) : null;
  addDoor(W, room, {
    id: 'ent_servants_door', pos: room.W(x, 0, z), dir: room.Wd(-w.n[0], -w.n[1]), w: g.w, h: g.h, shape: 'flat', secret: 'hidden', locked: false, speed: 0.9,
    prompt: '推开暗门 Open hidden door',
    custom: ({ addLeaf }) => {
      addLeaf((q) => {
        q.m('ent_ch_oak', 0.8); q.bx(lw / 2, lh / 2, 0.03, lw, lh, 0.06);
        side(q, () => { wainscot(q, 0, lw); q.m('ent_ch_wall'); q.rectXY(0, DADO, lw, lh, 0.03); q.m('brass'); q.ball(lw - 0.1, 1.0, 0.075, 0.016, 1, 8); });
        pic(q, cv || q);
      }, hinge, motion);
      if (cv) {
        const l = addLeaf((q) => q.put(cv), hinge, motion);
        l.b.bindGroup = A.bindGroup;
      }
    },
  });
}

export default {
  prewarm: prewarmEntArt,
  builders: [{ name: 'high_table_chamber', match: (r) => r.id === 'high_table_chamber', opts: () => ({ look: { ...LOOK } }), build }],
  doors: () => ({
    hall_back_door: { owner: 'high_table_chamber', noPassage: true, entPass: true, swing: -1, leafAt: 0.15, angle: 1.6, leaf: { wood: 'oak_old', t: 0.1, straps: 3, studs: 0.4 } },
  }),
};
