// Land fauna: habitats, daily schedules, herd behaviour, flight for winged quadrupeds.
import { QuadPoser, quadState, strideLen } from './quad.js';
import * as REG from './registry.js';
import { LAND_KEYS } from '../core/catalog.js';
import { getSprites } from '../core/sprites.js';
import { makeFlyer, placeFlyer, steer, flapCycle } from '../core/flight.js';
import { qEuler, qMul, qAxis } from '../core/rig.js';
import { LS } from '../core/shader.js';
import { toV } from '../birds/owls.js';
import { clamp, sat, lerp, smooth, damp, dampAngle, wrapAngle, approach, rng, dist, TAU, PI, inHours } from '../core/util.js';

const hyp = Math.hypot, rnd = Math.random, rr = (a, b) => a + (b - a) * rnd();

// walk/trot/run m/s ; fear = flee distance ; notice = look distance ; view = draw distance
const KINDS = {
  unicorn: { walk: 1.3, trot: 3.5, run: 11, fear: 11, notice: 45, view: 320, lod: [28, 80], turn: 1.6, size: [0.5, 1.1], idle: { graze: 5, idle: 3, walk: 3, rest: 0.5 }, active: (W) => 1, name: 'Unicorn' },
  thestral: { walk: 1.2, trot: 3.2, run: 9, fear: 0, notice: 30, view: 320, lod: [28, 80], turn: 1.4, size: [0.5, 1.1], idle: { idle: 6, walk: 2, graze: 1.5, fly: 0.5 }, flies: { speed: 13, hz: 1.1, alt: 45, glide: 0.85 }, name: 'Thestral' },
  hippogriff: { walk: 1.4, trot: 4, run: 10, fear: 0, notice: 22, view: 450, lod: [30, 90], turn: 1.8, size: [0.55, 1.2], idle: { idle: 4, walk: 4, graze: 2, preen: 1.5, paw: 1, fly: 0.7, rest: 0.6 }, flies: { speed: 15, hz: 1.5, alt: 40, glide: 0.55 }, name: 'Hippogriff' },
  deer: { walk: 1.1, trot: 3.5, run: 11, fear: 20, notice: 55, view: 300, lod: [25, 70], turn: 2.2, size: [0.35, 0.9], idle: { graze: 7, idle: 2, walk: 2.5, rest: 1 }, herd: true, name: 'Red deer' },
  cat: { walk: 0.55, trot: 1.4, run: 4, fear: 0, notice: 6, view: 70, lod: [8, 22], turn: 3.5, size: [0.12, 0.28], idle: { sit: 4, idle: 2, walk: 4, groom: 1.5, rest: 1.5, sleep: 1.5 }, name: 'Cat' },
  rabbit: { walk: 0.9, trot: 2, run: 7, fear: 7, notice: 14, view: 90, lod: [10, 28], turn: 6, size: [0.12, 0.2], idle: { graze: 6, walk: 3, sit: 1.5, idle: 1 }, hop: true, name: 'Rabbit' },
  centaur: { walk: 1.4, trot: 4, run: 10, fear: 0, notice: 60, wary: 22, view: 300, lod: [28, 80], turn: 1.6, size: [0.5, 1.1], idle: { idle: 5, walk: 3 }, herd: true, name: 'Centaur' },
  spider: { walk: 1.6, trot: 3.5, run: 7, fear: 0, notice: 35, view: 220, lod: [25, 70], turn: 2.5, size: [1.2, 1.2], idle: { idle: 4, walk: 4 }, name: 'Acromantula' },
};
const POSES = ['graze', 'lie', 'sit', 'sleep', 'bow', 'rear', 'crouch', 'alert', 'paw', 'groom', 'stretch', 'aim', 'jaw', 'tailUp'];
const ACT = { idle: {}, graze: { graze: 1 }, rest: { lie: 1 }, sleep: { lie: 1, sleep: 1 }, sit: { sit: 1 }, groom: { sit: 1, groom: 1 }, paw: { paw: 1 }, preen: { groom: 1 }, alert: { alert: 1 }, bow: { bow: 1 }, rear: { rear: 1, jaw: 1 }, stretch: { stretch: 1 }, aim: { aim: 1 }, watch: { alert: 0.6 } };

export async function create(sys, turn) {
  const { ctx, R, air } = sys, P = ctx.plan, T = ctx.terrain, W = ctx.world;
  const loaded = {};
  const [sprites] = await Promise.all([getSprites(sys), R.ready, ...Object.keys(LAND_KEYS).map(async (k) => { loaded[k] = await REG.get(...LAND_KEYS[k]); })]);
  await turn?.();
  const seedR = rng('land-fauna');
  const models = {}, defs = {};
  const all = [], byId = new Map(), groups = [];
  let time = 0, uid = 0, built = 0;

  const MODEL_KEYS = LAND_KEYS;
  for (const k in MODEL_KEYS) defs[k] = loaded[k];

  const PW = sys.prewarm;
  const kindOf = (key) => (key === 'curledcat' ? 'cat' : MODEL_KEYS[key][0]);
  /** Generator so that background installs can be spread over several frames. */
  function* installSteps(key, kind, M) {
    const K = KINDS[kind];
    const lods = M.geos.map((geo, i) => ({ geo, distance: i === M.geos.length - 1 ? K.view * (K.flies ? 2 : 1) + 20 : K.lod[i] }));
    M.geos = null;
    M.poser = M.poser ? M.poser() : new QuadPoser(M.rig);
    const n = all.filter((a) => a.mk === key).length;
    M.herd = yield* R.herdSteps(key, lods, { capacity: n + 8, bones: M.skel.count, texPerM: M.texPerM || 1200, pad: M.radius, shadowDistance: K.view > 200 ? 120 : 30 });
    return (models[key] = M);
  }
  function install(key, kind, M, t0 = performance.now()) {
    const it = installSteps(key, kind, M); while (!it.next().done);
    M.ms = performance.now() - t0; built += M.ms;
    return M;
  }
  /** The model for key, built on the spot if need be. */
  function model(key, kind) {
    let M = models[key]; if (M) return M;
    PW.drainOne(key); if (models[key]) return models[key];
    const t0 = performance.now();
    M = defs[key].build([0, 1, 2]); PW.cancel(key);
    return install(key, kind, M, t0);
  }
  /** The model if it is ready; otherwise hurries the background build and returns null. */
  function modelSoon(key, kind) {
    const M = models[key]; if (M) return M;
    if (!ctx.isCapture && PW.pending(key)) { PW.want(key); return null; }
    return model(key, kind);
  }
  function prewarm() {
    for (const key in MODEL_KEYS) {
      const [kind, v] = MODEL_KEYS[key];
      PW.add(key, { src: 'land', kind, v }, (extra) => defs[key].build([], extra), (M) => installSteps(key, kindOf(key), M), () => {
        const c = ctx.camera.position; let d = 5000;
        for (const a of all) if (a.mk === key) d = Math.min(d, hyp(a.x - c[0], a.z - c[2]));
        // the hero cat and the paddock herd are the likeliest first sights
        return d - (key === 'curledcat' ? 600 : key === 'hippogriff' ? 400 : 0);
      });
    }
  }

  // ------------------------------------------------------------------ terrain helpers
  const groundY = (x, z) => T.heightAt(x, z);
  const floorY = (a, x, z) => {
    if (a.indoor || a.useCol) { const y = ctx.collision.groundHeight(x, z, a.y + 0.6); return isFinite(y) && Math.abs(y - a.y) < 1.5 ? y : a.y; }
    return groundY(x, z);
  };
  const keepOut = ['greenhouses', 'whomping_willow', 'hagrid_hut', 'quidditch_pitch', 'paddock', 'white_tomb'].map((k) => P.grounds[k]).filter(Boolean).map((g) => [g.center[0], g.center[1], g.id === 'hagrid_hut' ? 7 : g.id === 'whomping_willow' ? 30 : g.id === 'quidditch_pitch' ? 110 : g.id === 'white_tomb' ? 6 : g.clearR || 30]);
  const walkable = (x, z) => { const h = T.heightFast(x, z); if (h < 1) return false; for (const k of keepOut) if (Math.abs(x - k[0]) < k[2] && hyp(x - k[0], z - k[1]) < k[2]) return false; if (Math.abs(T.heightFast(x + 3, z) - h) > 1.6 || Math.abs(T.heightFast(x, z + 3) - h) > 1.6) return false; return air.dist(x, h + 1, z) > 6; };
  let land = null;
  const treeAt = (x, z, r) => { if (!land?.treesNear) return null; try { const l = land.treesNear([x, 0, z], r, { limit: 4 }); return l && l.length ? l : null; } catch { return null; } };

  const slopeAt = (x, z, e = 4) => hyp(T.heightFast(x + e, z) - T.heightFast(x - e, z), T.heightFast(x, z + e) - T.heightFast(x, z - e)) / (2 * e);
  const eco = (x, z) => { try { return land?.sampleAt?.(x, z) || null; } catch { return null; } };
  const clutter = (x, z, r) => { try { return land?.treesNear ? land.treesNear([x, 0, z], r, { limit: 12, shrubs: true }).length : 0; } catch { return 0; } };
  /** Some named glades lie on steep hillsides. Settle for the gentlest open ground in or near them. */
  function haunt(c, r, o = {}) {
    const reach = o.reach ?? 160, want = o.canopy ?? 0.1;
    const rough = (x, z) => { let s = slopeAt(x, z, 6); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.6; s += slopeAt(x + Math.cos(a) * r * 0.6, z + Math.sin(a) * r * 0.6, 5); } return s / 5; };
    if (rough(c[0], c[1]) < 0.16 && !o.force) return c.slice();
    const cands = [];
    for (let i = 0; i < 220; i++) {
      const d = reach * Math.sqrt(i / 220), a = i * 2.39996, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d;
      if (o.min && d < o.min) continue;
      if (T.heightFast(x, z) < 3 || (o.keep && !o.keep(x, z))) continue;
      let can = 0; try { can = land?.canopyAt ? Math.abs(land.canopyAt(x, z) - want) * 4 : 0; } catch {}
      cands.push({ x, z, s: rough(x, z) * 10 + can + (d / reach) * (o.pull ?? 1.5) });
    }
    cands.sort((p, q) => p.s - q.s);
    let best = null;
    for (const k of cands.slice(0, 24)) {
      const e = eco(k.x, k.z); let s = k.s;
      if (e) s += (e.bracken || 0) * 1.2 + (e.rock || 0) * 3 + (e.scree || 0) * 3 + (e.streamDistance < 8 ? 5 : 0);
      s += clutter(k.x, k.z, 7) * (o.canopy > 0.3 ? 0.15 : 0.4);
      if (!best || s < best.s2) best = { ...k, s2: s };
    }
    return best ? [best.x, best.z] : c.slice();
  }

  function spot(G, near, rad) {
    let fallback = null, fs = 1e9;
    for (let i = 0; i < 14; i++) {
      let x, z;
      if (G.rect) { let u = rr(-1, 1) * G.rect[0], v = rr(-1, 1) * G.rect[1]; if (u > 14 && v < -10) u -= 12; const c = Math.cos(G.yaw), s = Math.sin(G.yaw); x = G.c[0] + u * c + v * s; z = G.c[1] - u * s + v * c; if (near) { x = lerp(near[0], x, 0.5); z = lerp(near[2], z, 0.5); } return [x, groundY(x, z), z]; }
      const c = near ? [near[0], near[2]] : G.anchor || G.c, r = (rad || G.r) * Math.sqrt(rnd()), a = rnd() * TAU;
      x = c[0] + Math.cos(a) * r; z = c[1] + Math.sin(a) * r;
      if (hyp(x - G.c[0], z - G.c[1]) > G.r * 1.3 && i < 10) continue;
      if (!walkable(x, z)) continue;
      if (G.trees && treeAt(x, z, 3)) continue;
      if (G.picky) {
        // large animals favour level, uncluttered footing
        const s = slopeAt(x, z, 2.5) + clutter(x, z, 3) * 0.08;
        if (s > 0.2) { if (s < fs) { fs = s; fallback = [x, groundY(x, z), z]; } continue; }
      }
      return [x, groundY(x, z), z];
    }
    if (fallback) return fallback;
    const c = G.anchor || G.c; return [c[0], groundY(c[0], c[1]), c[1]];
  }

  // ------------------------------------------------------------------ population
  function add(kind, mk, o = {}) {
    const K = KINDS[kind], id = o.id || `${kind}_${++uid}`;
    const a = { id, kind, mk, K, name: o.name || K.name, x: 0, y: 0, z: 0, yaw: rnd() * TAU, speed: 0, want: 0, goal: null, act: 'idle', actT: rr(0, 5), state: 'idle',
      st: quadState(), scale: (o.scale || 1) * (defs[mk].scale || 1), look: 0, lookArgs: o.lookArgs || [], G: o.G || null, acc: 0, cache: null, cacheT: 0, seen: false,
      indoor: !!o.indoor, room: o.room || null, hidden: false, pitch: 0, roll: 0, lookT: 0, ly: 0, lp: 0, blinkT: rr(1, 5), seed: rnd() * 100, f: null, mode: 'ground', ...o.extra };
    a.st.t = a.seed; a.st.phase = rnd(); a.st.sleepSide = rnd() < 0.5 ? 1 : -1;
    if (K.flies) a.f = makeFlyer({ cruise: K.flies.speed, turn: 0.7, flapHz: K.flies.hz, agility: 0.6, clear: 12, margin: 14, glideBias: K.flies.glide });
    all.push(a); byId.set(id, a); if (a.G) a.G.members.push(a);
    return a;
  }
  function group(kind, c, r, o = {}) { const G = { kind, c, r, members: [], anchor: c.slice(), alarm: 0, shiftT: rr(30, 90), ...o }; groups.push(G); return G; }
  const glade = (id) => P.forest.clearings.find((c) => c.id === id);

  function populate() {
    // hippogriffs in the paddock
    const pd = P.grounds.paddock;
    const c = Math.cos(pd.yaw), s = Math.sin(pd.yaw), off = 5, offz = -3;
    let G = group('hippogriff', [pd.center[0] + off * c + offz * s, pd.center[1] - off * s + offz * c], 30, { rect: [pd.size[0] / 2 - 13, pd.size[1] / 2 - 10], yaw: pd.yaw });
    ['Stormfeather', 'Brasswing', 'Emberhoof', 'Nightplume', 'Rosethorn'].forEach((n, i) => add('hippogriff', 'hippogriff', { name: n, G, lookArgs: [i], scale: rr(0.95, 1.08) }));
    // unicorns
    const inForest = (x, z) => x < -520;
    let g = glade('unicorn_glade'); G = group('unicorn', haunt(g.center, 16, { reach: 260, keep: inForest, pull: 1.5, canopy: 0.25 }), 18, { trees: true, picky: true });
    add('unicorn', 'unicorn', { G, name: 'Unicorn mare' }); add('unicorn', 'foal', { G, name: 'Golden unicorn foal', extra: { follow: G.members[0] } });
    g = glade('ancient_tree'); G = group('unicorn', haunt(g.center, 10, { reach: 60, min: 18, force: true, pull: 0.5 }), 10, { trees: true, picky: true });
    add('unicorn', 'unicorn', { G, name: 'Silver unicorn', lookArgs: ['silver'], scale: 0.9 });
    // thestrals
    g = glade('thestral_grove'); G = group('thestral', haunt(g.center, 20, { reach: 260, canopy: 0.3, keep: inForest, pull: 1.2 }), 24, { trees: true, picky: true });
    for (let i = 0; i < 6; i++) add('thestral', 'thestral', { G, scale: i === 5 ? 0.65 : rr(0.92, 1.08) });
    // deer herds along the forest edge and in the eastern woods
    for (const [x, z, n] of [[-450, -340, 6], [-390, -560, 5], [-270, -660, 5], [60, -560, 5], [-640, 40, 4], [430, -110, 4]]) {
      G = group('deer', [x, z], 70, { trees: true, picky: true });
      for (let i = 0; i < n; i++) add('deer', i === 0 ? 'stag' : 'deer', { G, scale: i === 0 ? 1.12 : i === n - 1 ? 0.7 : rr(0.92, 1.05), name: i === 0 ? 'Red deer stag' : 'Red deer hind' });
    }
    // rabbit warrens at lawn edges
    for (const [x, z] of [[-120, -270], [90, -290], [-260, -220], [-420, -250], [290, -190], [-330, 10], [-440, -110]]) {
      G = group('rabbit', [x, z], 22);
      for (let i = 0; i < 5; i++) add('rabbit', 'rabbit', { G, scale: rr(0.85, 1.15) });
    }
    // centaurs & spiders
    g = glade('centaur_glade'); G = group('centaur', haunt(g.center, 18, { reach: 280, keep: inForest, canopy: 0.2 }), 22, { trees: true, picky: true });
    ['Rhoswen', 'Maelor', 'Cadoc'].forEach((n, i) => add('centaur', 'centaur', { G, name: n, lookArgs: [i] }));
    g = glade('acromantula_hollow'); G = group('spider', g.center, g.radius * 0.5, { trees: true });
    add('spider', 'spider', { G, scale: 2.1, lookArgs: [true], name: 'Elder acromantula', extra: { elder: true } });
    for (let i = 0; i < 7; i++) add('spider', 'spider', { G, scale: rr(0.5, 1.0) });

    // cats
    const hc = P.anchor('hero_cat');
    if (hc) {
      const y = hc.pos[1];
      const w = P.anchor('hero_window')?.pos || hc.pos;
      const a = add('cat', 'curledcat', { id: 'hero_cat', name: 'Marmalade', indoor: true, room: 'hero_study', scale: 1.15, extra: { fixed: true, baseY: y } });
      a.x = hc.pos[0]; a.y = y; a.z = hc.pos[2]; a.yaw = Math.atan2(w[0] - a.x, w[2] - a.z) + 0.6; a.act = 'sleep'; a.state = 'sleeping';
    }
    add('cat', 'thincat', { id: 'caretaker_cat', name: "The caretaker's cat", indoor: true, scale: 1.1, extra: { prowl: true, route: ['filch_office', 'keep.G.corr_n', 'entrance_hall', 'keep.1.corr_s', 'keep.2.corr_e', 'keep.3.corr_n', 'charms_corridor', 'keep.G.corr_w', 'trophy_room', 'keep.4.corr_w'] } });
    const homes = [['gryffindor_common', 'fluffcat', 'Bramble'], ['hufflepuff_common', 'cat', 'Pip'], ['ravenclaw_common', 'cat', 'Inkwell'], ['slytherin_common', 'cat', 'Sable'], ['entrance_hall', 'cat', 'Tansy'], ['kitchens', 'cat', 'Butter']];
    homes.forEach(([room, mk, name], i) => { if (P.room(room)) add('cat', mk, { name, indoor: true, room, lookArgs: [[1, 0, 3, 5, 2, 4][i]], extra: { home: room, route: [room] } }); });
    // a pair of outdoor cats by the courtyards and the hut
    for (const [x, z, i] of [[-462, -160, 0], [-215, -160, 2], [-380, 40, 3]]) { G = group('cat', [x, z], 25); add('cat', 'cat', { G, lookArgs: [i] }); }
  }

  // ------------------------------------------------------------------ schedules
  function mood(a) {
    const h = W.hour, night = W.night, dusk = 1 - Math.abs(night - 0.5) * 2, wet = W.weather.rain + W.weather.storm;
    switch (a.kind) {
      case 'rabbit': return { show: (a.seed % 1) < (wet > 0.7 ? 0.1 : inHours(h, 0, 4) ? 0.25 : inHours(h, 11, 16) ? 0.5 : 1) * (W.effectiveSnow > 0.7 ? 0.5 : 1), sleepy: 0 };
      case 'deer': return { show: true, sleepy: inHours(h, 11, 15) ? 0.5 : inHours(h, 0, 4) ? 0.6 : 0.05, lively: dusk };
      case 'hippogriff': return { show: true, sleepy: night > 0.7 ? 0.7 : 0.05, nofly: night > 0.6 || wet > 0.6 };
      case 'thestral': return { show: true, sleepy: 0, nofly: false, flyK: 0.5 + night + dusk };
      case 'unicorn': return { show: true, sleepy: inHours(h, 12, 15) ? 0.4 : 0 };
      case 'cat': return { show: a.indoor || wet < 0.5, sleepy: a.prowl ? (inHours(h, 10, 15) ? 0.35 : 0) : inHours(h, 12, 16) || inHours(h, 1, 5) ? 0.6 : 0.15 };
      default: return { show: true, sleepy: 0 };
    }
  }

  function setAct(a, act, dur) {
    a.act = act; a.actT = dur; a.goal = null; a.want = 0; a.path = null;
    a.state = { idle: 'idle', graze: a.kind === 'hippogriff' || a.kind === 'thestral' ? 'feeding' : 'grazing', rest: 'resting', sleep: 'sleeping', sit: 'sitting', groom: 'grooming', preen: 'preening', paw: 'pawing', alert: 'alert', watch: 'watching', bow: 'bowing', rear: 'rearing', stretch: 'stretching', aim: 'wary' }[act] || act;
  }
  function goTo(a, p, speed, state) { a.goal = p; a.want = speed; a.act = 'move'; a.actT = 60; a.state = state || (speed > a.K.trot * 1.2 ? 'running' : speed > a.K.walk * 1.3 ? 'trotting' : a.prowl ? 'prowling' : 'walking'); }

  function choose(a) {
    const K = a.K, m = mood(a);
    if (a.script) return scriptNext(a);
    if (m.sleepy > 0.3 && rnd() < m.sleepy) return setAct(a, a.kind === 'cat' || rnd() < 0.5 ? 'sleep' : 'rest', rr(30, 80));
    let tot = 0; const opts = [];
    for (const k in K.idle) {
      let w = K.idle[k];
      if (k === 'fly') { if (m.nofly || a.scale < 0.8 || a.G?.members.some((o) => o.mode !== 'ground' && o !== a) && a.kind === 'hippogriff') continue; w *= m.flyK || 1; }
      if (a.elder && k === 'walk') w *= 0.2;
      if (a.prowl && k === 'walk') w *= 3;
      opts.push([k, w]); tot += w;
    }
    let r = rnd() * tot, pick = 'idle';
    for (const [k, w] of opts) { r -= w; if (r <= 0) { pick = k; break; } }
    if (pick === 'fly') return takeoff(a);
    if (pick === 'walk') {
      if (a.indoor) return indoorWalk(a);
      if (a.follow) return goTo(a, spot(a.G, [a.follow.x, 0, a.follow.z], 5), K.walk);
      const far = a.kind === 'rabbit' ? 5 : a.kind === 'cat' ? 10 : K.herd ? 14 : 0;
      const p = far ? spot(a.G, [a.x, 0, a.z], far) : spot(a.G);
      if (K.herd && hyp(p[0] - a.G.anchor[0], p[2] - a.G.anchor[1]) > 25) return goTo(a, spot(a.G, null, 15), K.walk * 1.2);
      return goTo(a, p, K.walk * rr(0.85, 1.15) * (a.kind === 'hippogriff' && rnd() < 0.15 ? 2.8 : 1));
    }
    const dur = { graze: [8, 25], idle: [4, 12], rest: [25, 60], sleep: [40, 90], sit: [8, 25], groom: [5, 10], preen: [4, 8], paw: [2, 4] }[pick] || [5, 10];
    if (a.kind === 'thestral' && pick === 'idle') return setAct(a, 'idle', rr(15, 45));
    if (a.kind === 'rabbit' && pick === 'sit') return setAct(a, 'sit', rr(2, 5));
    setAct(a, pick, rr(...dur));
  }

  // indoor navigation for cats
  function roomPoint(id) {
    const r = P.room(id); if (!r) return null;
    for (let i = 0; i < 6; i++) {
      const p = P.pointInRoom(r, rr(-0.7, 0.7), rr(-0.7, 0.7));
      const n = ctx.nav.getNode(id);
      const from = n ? n.pos : [r.center[0], r.y, r.center[1]];
      const d = [p[0] - from[0], 0, p[2] - from[2]], L = hyp(d[0], d[2]);
      if (L < 0.5) return p;
      const hit = ctx.collision.raycast([from[0], from[1] + 0.3, from[2]], [d[0] / L, 0, d[2] / L], L);
      if (!hit) return p;
      if (i === 5) { const k = Math.max(0, hit.distance - 0.5) / L; return [from[0] + d[0] * k, r.y, from[2] + d[2] * k]; }
    }
    return [r.center[0], r.y, r.center[1]];
  }
  function navTo(a, target, speed) {
    let path = null; try { path = ctx.nav.findPath([a.x, a.y, a.z], target); } catch {}
    if (!path || !path.points?.length || path.length > 400) return false;
    const pts = path.points.map((p) => p.slice());
    // keep slightly off the centre line
    goTo(a, pts[0], speed); a.path = pts; a.actT = 400;
    return true;
  }
  function indoorWalk(a) {
    if (a.prowl) {
      // shadow the caretaker when he is about
      if (rnd() < 0.4) {
        try { const n = ctx.services.get('npcs'); const c = n?.list?.({ role: 'caretaker', limit: 1 })?.[0]; if (c?.position && c.room && hyp(c.position[0] - a.x, c.position[2] - a.z) < 150 && navTo(a, [c.position[0] + 1, c.position[1], c.position[2] + 1], a.K.walk * 1.6)) return; } catch {}
      }
      // sometimes come and inspect the intruder
      const cam = ctx.camera.position;
      if (W.interiorRoom && W.night > 0.5 && rnd() < 0.5 && hyp(cam[0] - a.x, cam[2] - a.z) < 120 && navTo(a, [cam[0], cam[1] - 1.6, cam[2]], a.K.walk * 1.5)) return;
      a.ri = ((a.ri || 0) + 1 + ((rnd() * 2) | 0)) % a.route.length;
      const id = a.route[a.ri];
      if (P.room(id) && navTo(a, id, a.K.walk * 1.2)) return;
      return setAct(a, 'sit', 5);
    }
    const p = roomPoint(a.home); if (p) goTo(a, p, a.K.walk); else setAct(a, 'sit', 10);
  }

  // ------------------------------------------------------------------ flight
  function takeoff(a, o = {}) {
    const F = a.K.flies;
    a.mode = 'takeoff'; a.mt = 0; a.goal = null; a.state = 'takeoff'; a.act = 'fly';
    placeFlyer(a.f, [a.x, a.y, a.z], a.yaw, Math.max(a.speed, 3)); a.f.flap = 1; a.f.phase = 0;
    const c = o.c || (a.G ? a.G.c : [a.x, a.z]);
    a.fl = { c, r: o.r || rr(60, 110), alt: groundY(c[0], c[1]) + (o.alt || F.alt * rr(0.8, 1.4)), dur: o.dur || rr(25, 50), dir: rnd() < 0.5 ? 1 : -1, land: o.land || (a.G ? spot(a.G) : [a.x, a.y, a.z]), legs: o.legs };
    if (a.kind === 'thestral') a.fl.alt += 15;
  }
  function flyTick(a, dt) {
    const f = a.f, F = a.K.flies, st = a.st, fl = a.fl; a.mt += dt;
    if (a.mode === 'takeoff') {
      // a few bounding strides, then heave into the air
      const u = a.mt / 2.2;
      if (u < 0.45) { f.speed = damp(f.speed, 8, 3, dt); f.x += Math.sin(f.yaw) * f.speed * dt; f.z += Math.cos(f.yaw) * f.speed * dt; f.y = groundY(f.x, f.z); st.phase += (f.speed * dt) / ((models[a.mk] ? strideLen(models[a.mk].rig, 2) : 4) * a.scale); st.move = 1; st.gait = 2; st.fold = approach(st.fold, 0, dt * 1.5); }
      else { steer(f, dt, Math.sin(f.yaw), 0.45, Math.cos(f.yaw), F.speed, { air, avoid: false, flap: 1, minClear: 0.1, accel: 1.5 }); st.fly = approach(st.fly, 1, dt * 1.2); st.move = approach(st.move, 0, dt * 2); st.fold = 0; }
      if (u >= 1) { a.mode = 'fly'; a.mt = 0; a.state = 'flying'; }
    } else if (a.mode === 'fly') {
      st.fly = approach(st.fly, 1, dt); st.move = 0; st.fold = 0;
      let dx, dy, dz;
      if (fl.legs) {
        const p = fl.legs[0]; dx = p[0] - f.x; dy = p[1] - f.y; dz = p[2] - f.z;
        if (hyp(dx, dy, dz) < 15) { fl.legs.shift(); if (!fl.legs.length) { fl.legs = null; if (a.script) a.until = Math.min(a.until, time + 8); fl.c = [f.x, f.z]; fl.dur = 1e9; } }
      } else {
        const rx = f.x - fl.c[0], rz = f.z - fl.c[1], r = hyp(rx, rz) || 1, k = clamp((fl.r - r) / fl.r, -1, 1) * 1.5;
        dx = (-rz / r) * fl.dir + (rx / r) * k; dz = (rx / r) * fl.dir + (rz / r) * k;
        dy = clamp((fl.alt + Math.sin(time * 0.1 + a.seed) * 10 - f.y) * 0.03, -0.4, 0.4);
        if (a.mt > fl.dur) { a.mode = 'approach'; a.mt = 0; a.state = 'landing'; }
      }
      steer(f, dt, dx, dy, dz, F.speed, { air, minClear: fl.legs ? 4 : 15, maxClimb: 0.4, maxDive: 0.5, look: 3 });
      if (!fl.legs) a.state = f.flap < 0.2 ? 'gliding' : 'flying';
    } else if (a.mode === 'approach') {
      const L = fl.land, dx = L[0] - f.x, dz = L[2] - f.z, d = hyp(dx, dz), ty = L[1] + Math.max(0, d - 8) * 0.35;
      steer(f, dt, dx / (d || 1), clamp((ty - f.y) / Math.max(d, 10), -0.8, 0.5) * 1.5, dz / (d || 1), clamp(d * 0.25, 6, F.speed), { air, avoid: d > 80, minClear: d > 60 ? 6 : 0.1, maxDive: 0.7, turnK: 1.8, flap: d < 40 ? 0.8 : undefined });
      st.flare = damp(st.flare, d < 30 ? 1 : 0, 2, dt);
      if ((d < 16 && f.y - L[1] < 12) || a.mt > 90) { const late = a.mt > 90; a.mode = 'land'; a.mt = 0; a.l0 = [f.x, f.y, f.z]; a.l1 = [f.x + Math.sin(f.yaw) * 8, 0, f.z + Math.cos(f.yaw) * 8]; if (late || (!a.G?.rect && !walkable(a.l1[0], a.l1[2]))) a.l1 = L.slice(); a.l1[1] = groundY(a.l1[0], a.l1[2]); }
    } else if (a.mode === 'land') {
      const u = Math.min(1, a.mt / 1.8), e = 1 - (1 - u) * (1 - u);
      f.x = lerp(a.l0[0], a.l1[0], e); f.z = lerp(a.l0[2], a.l1[2], e); f.y = lerp(a.l0[1], a.l1[1], u * u * (3 - 2 * u));
      f.pitch = damp(f.pitch, 0, 4, dt); f.roll = damp(f.roll, 0, 4, dt); f.speed *= 1 - dt;
      flapCycle(f, dt, 0, 1 - u * 0.6);
      st.flare = 1 - smooth(0.6, 1, u); st.fly = 1 - smooth(0.5, 1, u);
      if (u >= 1) { a.mode = 'ground'; a.x = f.x; a.y = f.y; a.z = f.z; a.yaw = f.yaw; a.speed = 2; st.fly = st.flare = 0; setAct(a, 'idle', 4); return; }
    }
    st.flap = f.flap; st.wphase = f.phase; st.bank = clamp(f.turn * 1.5, -1, 1); st.sweep = f.dive * 0.5;
    a.x = f.x; a.y = f.y; a.z = f.z; a.yaw = f.yaw; a.speed = f.speed;
  }

  // ------------------------------------------------------------------ per-agent simulation
  function observer() { return ctx.camera.position; }

  function react(a, d, ob) {
    const K = a.K;
    if (a.script || a.fixed || a.mode !== 'ground' || sys.calm || a.held) return;
    const obH = ob[1] - a.y; if (obH > 25) return;
    const away = () => { const dx = a.x - ob[0], dz = a.z - ob[2], l = hyp(dx, dz) || 1; for (let i = 0; i < 8; i++) { const an = Math.atan2(dx / l, dz / l) + rr(-0.3, 0.3) * (1 + i * 0.5), L = a.kind === 'rabbit' ? 18 : rr(50, 80); const x = a.x + Math.sin(an) * L, z = a.z + Math.cos(an) * L; if (walkable(x, z)) return [x, groundY(x, z), z]; } return spot(a.G); };
    if (K.fear && (d < K.fear || (a.G?.alarm > 0 && K.herd)) && a.state !== 'fleeing') {
      if (a.G && K.herd && a.G.alarm <= 0) { a.G.alarm = 6; const p = away(); a.G.anchor = [p[0], p[2]]; a.G.shiftT = 120; }
      goTo(a, K.herd && a.G ? spot(a.G, null, 12) : away(), K.run * rr(0.9, 1.05), 'fleeing'); a.actT = 12;
      return;
    }
    if (a.state === 'fleeing') return;
    if (K.fear && d < K.notice * 0.75 && a.act !== 'alert' && a.act !== 'move') { setAct(a, 'alert', rr(3, 6)); return; }
    if (a.kind === 'hippogriff' && d < 9 && !a.greeted) { a.greeted = true; a.face = Math.atan2(ob[0] - a.x, ob[2] - a.z); setAct(a, 'watch', 2.5); a.after = 'bow'; return; }
    if (a.kind === 'hippogriff' && d > 30) a.greeted = false;
    if (a.kind === 'centaur') {
      if (d < K.wary && a.state !== 'withdrawing') { if (time - warnT > 40 && ctx.services.get('voice')?.enabled) { warnT = time; ctx.events.emit('creature:say', { id: a.id, kind: a.kind, name: a.name, slot: 'warn', position: [a.x, a.y, a.z] }); } const p = away(); goTo(a, p, K.trot * 1.5, 'withdrawing'); a.actT = 10; a.G.anchor = [p[0], p[2]]; a.G.shiftT = 90; return; }
      if (d < K.notice && a.act !== 'watch' && a.act !== 'aim' && a.act !== 'move') { say(a, [['Mars burns low tonight. Walk softly, human.', '今夜火星低垂。轻些走，人类。'], ['The forest keeps its own counsel.', '森林自有主张。'], ['You are far from your stone walls.', '你离石墙太远了。']]); a.face = Math.atan2(ob[0] - a.x, ob[2] - a.z); setAct(a, a.lookArgs[0] === 1 ? 'aim' : 'watch', 8); return; }
    }
    if (a.kind === 'spider' && d < K.notice) {
      if (d < 7) { if (a.act !== 'rear') { say(a, [['Fresh meat wanders into the hollow...', '鲜肉自己走进了谷地……'], ['Closer. Come closer.', '近些，再近些。']]); a.face = Math.atan2(ob[0] - a.x, ob[2] - a.z); setAct(a, 'rear', 3); } }
      else if (!a.elder && (a.act !== 'move' || rnd() < 0.05)) { const dx = a.x - ob[0], dz = a.z - ob[2]; goTo(a, [ob[0] + (dx / d) * 5, a.y, ob[2] + (dz / d) * 5], K.trot, 'stalking'); a.actT = 4; }
      return;
    }
    if (a.kind === 'thestral' && d < 12 && a.act === 'idle' && !a.greeted) { a.greeted = true; const dx = a.x - ob[0], dz = a.z - ob[2]; goTo(a, [ob[0] + (dx / d) * 4, a.y, ob[2] + (dz / d) * 4], K.walk * 0.7, 'approaching'); return; }
    if (a.kind === 'thestral' && d > 40) a.greeted = false;
    if (a.kind === 'cat' && d < 3 && a.act !== 'sleep' && !a.greeted) { a.greeted = true; sys.sound('cat', [a.x, a.y, a.z], 0.5, 15); if (a.prowl) { setAct(a, 'watch', 4); a.after = 'report'; } else setAct(a, 'sit', 6); }
    if (a.kind === 'cat' && d > 10) a.greeted = false;
  }

  let sayT = -99, warnT = -99;
  function say(a, lines) { if (time - sayT < 40) return; sayT = time; const [en, zh] = lines[(rnd() * lines.length) | 0]; ctx.events.emit('creature:say', { id: a.id, kind: a.kind, name: a.name, text: en, en, zh, position: [a.x, a.y, a.z] }); }

  function tick(a, dt, d) {
    const K = a.K, st = a.st, ob = observer();
    st.t += dt;
    if (a.fixed) { idleBits(a, dt); return; }  
    if (a.posed) return;
    if (a.mode !== 'ground') return flyTick(a, dt);
    if (K.flies) { st.fold = approach(st.fold, 1, dt * 0.8); st.flap = 0; }
    a.reactT = (a.reactT || 0) - dt;
    if (a.reactT <= 0) { a.reactT = 0.3; if (d < 80 || a.G?.alarm > 0) react(a, d, ob); }

    a.actT -= dt;
    let want = 0;
    if (a.act === 'move' && a.goal) {
      const dx = a.goal[0] - a.x, dz = a.goal[2] - a.z, gd = hyp(dx, dz);
      const arrive = a.path && a.path.length > 1 ? 0.5 : Math.max(0.25, K.size[1] * a.scale);
      if (gd < arrive || a.actT <= 0) {
        if (a.path && a.path.length > 1 && a.actT > 0) { a.path.shift(); a.goal = a.path[0]; }
        else { const was = a.state; setAct(a, was === 'fleeing' ? 'alert' : 'idle', was === 'fleeing' ? 5 : rr(0.5, 3)); if (a.script) scriptNext(a); }
      } else {
        let ty = Math.atan2(dx, dz);
        // separation and trunk avoidance
        let sx = 0, sz = 0;
        if (a.G) for (const o of a.G.members) { if (o === a || o.mode !== 'ground') continue; const ox = a.x - o.x, oz = a.z - o.z, od = hyp(ox, oz), m = K.size[1] * 2.2 * a.scale; if (od < m && od > 1e-3) { sx += (ox / od) * (1 - od / m); sz += (oz / od) * (1 - od / m); } }
        if (a.G?.trees && land?.treesNear) {
          a.treeT = (a.treeT || 0) - dt;
          if (a.treeT <= 0) { a.treeT = 0.5; a.trees = treeAt(a.x + Math.sin(a.yaw) * 3, a.z + Math.cos(a.yaw) * 3, 5); }
          if (a.trees) for (const t of a.trees) { const p = t.position; if (!p) continue; const ox = a.x - p[0], oz = a.z - p[2], od = hyp(ox, oz) || 1, m = (t.trunkRadius || 0.5) + 2.5; if (od < m) { sx += (ox / od) * 1.5; sz += (oz / od) * 1.5; } }
        }
        if (sx || sz) ty = Math.atan2(dx / gd + sx, dz / gd + sz);
        const err = wrapAngle(ty - a.yaw), tr = K.turn * (a.speed > K.trot ? 0.8 : 1) * dt;
        const step = clamp(err, -tr, tr); a.yaw = wrapAngle(a.yaw + step);
        st.turn = damp(st.turn, clamp(err, -1, 1), 4, dt);
        want = a.want * a.scale ** 0.5 * clamp(1.2 - Math.abs(err), 0.15, 1);
        if (!a.path && gd < 3 * K.size[1] + 0.5) want *= clamp(gd / (3 * K.size[1] + 0.5), 0.4, 1);
        if (st.lie > 0.2 || st.sit > 0.3) want = 0;
      }
    } else {
      st.turn = damp(st.turn, 0, 3, dt);
      if (a.face !== undefined) { const err = wrapAngle(a.face - a.yaw); a.yaw += clamp(err, -K.turn * dt, K.turn * dt); if (Math.abs(err) < 0.05) a.face = undefined; else a.turning = 0.3; }
      if (a.actT <= 0) {
        a.held = false;
        if (a.after === 'bow') { a.after = null; setAct(a, 'bow', 3.5); ctx.events.emit('creature:bow', { id: a.id, kind: a.kind }); }
        else if (a.after === 'report') { a.after = null; ctx.events.emit('creature:alert', { id: a.id, kind: 'cat', position: [a.x, a.y, a.z] }); let ok = false; try { const c = ctx.services.get('npcs')?.list?.({ role: 'caretaker', limit: 1 })?.[0]; if (c?.position) ok = navTo(a, c.position, K.run * 0.7); } catch {} if (!ok) navTo(a, 'filch_office', K.run * 0.7) || choose(a); }
        else choose(a);
      }
      if (a.follow && a.act !== 'move' && !a.script && !a.held && hyp(a.follow.x - a.x, a.follow.z - a.z) > 10) goTo(a, [a.follow.x + 2, a.follow.y, a.follow.z + 2], a.follow.speed > 3 ? K.run : K.trot);
    }
    const acc = want > a.speed ? (want > K.trot ? K.run * 0.8 : K.walk * 1.5) : K.run * 0.7;
    a.speed = approach(a.speed, want, acc * dt + 0.01);
    if (a.speed > 0.001) {
      let v = a.speed;
      if (K.hop) v *= 0.4 + 1.2 * Math.max(0, Math.sin(st.phase * TAU)); // surge with each bound
      a.x += Math.sin(a.yaw) * v * dt; a.z += Math.cos(a.yaw) * v * dt;
      if (a.path && a.goal) { const gd = hyp(a.goal[0] - a.x, a.goal[2] - a.z); a.y += (a.goal[1] - a.y) * Math.min(1, (v * dt) / Math.max(gd + v * dt, 0.05)); }
      else if (d < 150 || (a.gT = (a.gT || 0) - dt) < 0) { a.y = d < 150 ? floorY(a, a.x, a.z) : a.indoor ? a.y : air.rawGround(a.x, a.z); a.gT = 1; }
    }
    // gait
    const sp = a.speed / a.scale;
    const g = sp < K.walk * 1.3 ? 0 : sp < K.trot ? (sp - K.walk * 1.3) / (K.trot - K.walk * 1.3) : 1 + sat((sp - K.trot) / ((K.run - K.trot) * 0.6));
    st.gait = damp(st.gait, K.hop ? 2 * sat(sp / K.run + 0.3) * 0.5 : g, 3, dt);
    a.turning = Math.max(0, (a.turning || 0) - dt);
    st.move = damp(st.move, Math.max(sat(sp / (K.walk * 0.6)), a.turning > 0 ? 0.5 : 0), 6, dt);
    const M = models[a.mk];
    if (M) { const sl = (M.stride || strideLen(M.rig, st.gait)) * a.scale; st.phase = (st.phase + ((a.speed + (a.turning > 0 ? K.walk * 0.5 : 0)) * dt) / sl) % 1; }

    // pose blend
    const tgt = ACT[a.act] || {};
    for (const k of POSES) { let v = tgt[k] || 0; if (k === 'tailUp') v = a.kind === 'cat' && a.act === 'move' && !a.prowl ? 1 : a.state === 'fleeing' ? 1 : 0; if (k === 'crouch' && a.prowl && a.act === 'move') v = 0.35; const cur = st[k] || 0; if (cur !== v) st[k] = approach(cur, v, dt * (k === 'lie' || k === 'sleep' ? 0.6 : k === 'rear' ? 2.5 : 1.3)); }
    if (d < K.view) animate(a, dt, d, ob);
  }

  function idleBits(a, dt) {
    const st = a.st;
    a.earT = (a.earT ?? rr(2, 8)) - dt;
    if (a.earT < 0) { a.earT = rr(3, 12); a.earK = rnd() < 0.5 ? 'earL' : 'earR'; a.earV = 1; }
    a.earV = Math.max(0, (a.earV || 0) - dt * 3);
    st.earL = a.earK === 'earL' ? Math.sin(a.earV * PI) * 0.6 : 0; st.earR = a.earK === 'earR' ? Math.sin(a.earV * PI) * 0.6 : 0;
  }
  function animate(a, dt, d, ob) {
    const st = a.st, K = a.K;
    idleBits(a, dt);
    a.lookT -= dt;
    const watching = d < K.notice && st.lie < 0.5 && st.graze < 0.5 && a.state !== 'fleeing';
    if (watching) { a.ly = clamp(wrapAngle(Math.atan2(ob[0] - a.x, ob[2] - a.z) - a.yaw), -1.3, 1.3); a.lp = clamp(-Math.atan2(ob[1] - a.y - K.size[1] * 1.5, d) * 0.6, -0.5, 0.4); }
    else if (a.lookT <= 0) { a.lookT = rr(2, 7); a.ly = a.act === 'move' || rnd() < 0.4 ? 0 : rr(-1, 1); a.lp = rr(-0.15, 0.15); }
    const free = 1 - Math.max(st.graze, st.sleep, st.groom, st.bow);
    st.lookYaw = damp(st.lookYaw, a.ly * free * (a.act === 'move' ? 0.5 : 1), 3, dt); st.lookPitch = damp(st.lookPitch, a.lp * free, 3, dt);
    a.blinkT -= dt; if (a.blinkT < -0.15) a.blinkT = rr(2, 7);
    st.blink = st.sleep > 0.5 ? 1 : a.blinkT < 0 && a.kind !== 'hippogriff' ? 1 : a.act === 'sit' && a.kind === 'cat' ? 0.3 : 0;
    st.tailSwing = damp(st.tailSwing, Math.sin(time * 0.3 + a.seed) > 0.93 ? 1 : 0, 3, dt);
    st.chew = a.act === 'idle' && a.kind === 'deer' ? 1 : 0;
    // conform to slope
    if (!a.indoor && d < 80) {
      a.sT = (a.sT || 0) - dt;
      if (a.sT <= 0) { a.sT = a.speed > 0.1 ? 0.15 : 2; const L = K.size[1] * a.scale, fx = Math.sin(a.yaw) * L, fz = Math.cos(a.yaw) * L; const hF = T.heightFast(a.x + fx, a.z + fz), hB = T.heightFast(a.x - fx, a.z - fz), hL = T.heightFast(a.x + fz * 0.5, a.z - fx * 0.5), hR = T.heightFast(a.x - fz * 0.5, a.z + fx * 0.5); a.tp = clamp(Math.atan2(hB - hF, 2 * L), -0.5, 0.5); a.tr = clamp(Math.atan2(hL - hR, L), -0.4, 0.4); if (!a.speed) a.y = floorY(a, a.x, a.z); }
      a.pitch = damp(a.pitch, a.tp || 0, 5, dt); a.roll = damp(a.roll, (a.tr || 0) * 0.6, 5, dt);
    }
  }

  // ------------------------------------------------------------------ settling
  function place(a, p, yaw) { a.x = p[0]; a.y = p[1]; a.z = p[2]; if (yaw !== undefined) a.yaw = yaw; a.speed = 0; a.cacheT = 0; a.sT = 0; a.seen = false; }
  function snapPose(a) { const t = ACT[a.act] || {}; for (const k of POSES) a.st[k] = t[k] || 0; a.st.move = 0; a.st.fly = 0; a.st.fold = 1; a.st.flap = 0; a.st.flare = 0; a.st.blink = a.act === 'sleep' ? 1 : 0; }
  function settle() {
    for (const G of groups) { G.alarm = 0; const p = G.rect || !KINDS[G.kind].herd ? null : (G.anchor = G.c.slice(), spot(G, null, G.r * 0.6)); G.anchor = p ? [p[0], p[2]] : G.c.slice(); }
    for (const a of all) {
      if (a.temp || a.fixed) continue;
      a.mode = 'ground'; a.after = null; a.greeted = false; a.face = undefined; a.held = false;
      const m = mood(a); a.hidden = !m.show;
      if (a.indoor) { const id = a.prowl ? (W.night > 0.5 ? a.route[1 + ((rnd() * 5) | 0)] : 'filch_office') : a.home; const n = ctx.nav.getNode(id); place(a, a.prowl && n ? n.pos : roomPoint(id) || [0, -500, 0]); }
      else if (a.follow) place(a, [a.follow.x + 2.5, groundY(a.follow.x + 2.5, a.follow.z + 1), a.follow.z + 1]);
      else place(a, spot(a.G, null, KINDS[a.kind].herd ? 14 : 0), rnd() * TAU);
      a.path = null;
      if (a.indoor) setAct(a, rnd() < m.sleepy ? 'sleep' : rnd() < 0.5 ? 'sit' : 'idle', rr(3, 30)); else { choose(a); if (a.act === 'move') setAct(a, a.kind === 'deer' || a.kind === 'rabbit' ? 'graze' : 'idle', rr(1, 10)); if (a.mode !== 'ground') { a.mode = 'ground'; setAct(a, 'idle', 5); } }
      snapPose(a);
    }
    // one flier is often already aloft
    for (const kind of ['hippogriff', 'thestral']) {
      const a = all.find((q) => q.kind === kind && !q.temp && q.scale > 0.8 && rnd() < 0.6);
      if (a && !mood(a).nofly && rnd() < 0.75) { takeoff(a); const an = rnd() * TAU; a.mode = 'fly'; a.mt = rr(0, 10); placeFlyer(a.f, [a.fl.c[0] + Math.cos(an) * a.fl.r, a.fl.alt, a.fl.c[1] + Math.sin(an) * a.fl.r], Math.atan2(-Math.sin(an) * a.fl.dir, Math.cos(an) * a.fl.dir), a.K.flies.speed); Object.assign(a.st, { fly: 1, fold: 0 }); a.x = a.f.x; a.y = a.f.y; a.z = a.f.z; a.state = 'flying'; }
    }
  }

  // ------------------------------------------------------------------ scripted spawns
  function spawn(kind, o) {
    const cam = ctx.camera, p = toV(o.position) || [cam.position[0] + cam.forward[0] * 10, cam.position[1], cam.position[2] + cam.forward[2] * 10];
    const alias = String(o.kind || '');
    let mk = { stag: 'stag', foal: 'foal', unicorn_foal: 'foal', caretaker_cat: 'thincat', mrs_norris: 'thincat' }[alias] || kind;
    const script = o.script || 'idle';
    if (kind === 'cat' && script === 'sleep' && mk === 'cat') mk = 'curledcat';
    const room = P.roomAt(p[0], p[1] + 0.3, p[2]), indoor = !!room && !room.outdoor;
    const a = add(kind, mk, { id: `${kind}_s${++uid}`, indoor, room: indoor ? room.id : null, scale: o.scale, name: o.name, lookArgs: o.variant !== undefined ? [o.variant] : [], extra: { temp: true, script } });
    let y = p[1];
    if (o.snap !== false && !o.pose) { const gy = indoor ? ctx.collision.groundHeight(p[0], p[2], p[1] + 1) : groundY(p[0], p[2]); const cy = ctx.collision.groundHeight(p[0], p[2], p[1] + 1); y = isFinite(cy) && Math.abs(cy - p[1]) < 3 ? cy : isFinite(gy) ? gy : p[1]; if (!indoor && Math.abs(p[1] - y) > 3 && script !== 'perch') y = groundY(p[0], p[2]); if (!indoor && Math.abs(y - groundY(p[0], p[2])) > 0.3) a.useCol = true; }
    const yaw = o.yaw ?? Math.atan2(cam.position[0] - p[0], cam.position[2] - p[2]);
    place(a, [p[0], y, p[2]], yaw);
    a.until = o.duration ? time + o.duration : script === 'cross' || script === 'flyby' ? time + 40 : Infinity;
    a.home3 = [p[0], y, p[2]];
    // scripted spawns are expected on the same frame unless the caller allows a short delay
    if (o.defer ?? mk === 'curledcat') modelSoon(mk, kind); else model(mk, kind);
    if (o.pose) { a.posed = true; Object.assign(a.st, o.pose); a.state = 'posed'; if (o.pose.fly) { a.y = p[1]; } return a.id; }
    if (mk === 'curledcat') { a.fixed = true; a.state = 'sleeping'; return a.id; }
    if ((script === 'flyby' || script === 'fly') && a.f) {
      const d = toV(o.dir) || [Math.sin(o.yaw ?? yaw + PI / 2), 0, Math.cos(o.yaw ?? yaw + PI / 2)], l = hyp(d[0], d[2]) || 1;
      const c = [p[0], Math.max(p[1], y + (p[1] - y < 3 ? 12 : 0)), p[2]], L = o.lead ?? 45;
      takeoff(a, { legs: [c, [c[0] + (d[0] / l) * 200, c[1] + 15, c[2] + (d[2] / l) * 200]], c: [c[0], c[2]] });
      if (script === 'fly') { a.fl.legs = null; a.fl.dur = 1e9; a.fl.alt = c[1] + 10; a.fl.r = 50; }
      a.mode = 'fly'; placeFlyer(a.f, [c[0] - (d[0] / l) * L, c[1] + 3, c[2] - (d[2] / l) * L], Math.atan2(d[0], d[2]), a.K.flies.speed);
      Object.assign(a.st, { fly: 1, fold: 0 }); a.x = a.f.x; a.y = a.f.y; a.z = a.f.z; a.state = 'flying';
      return a.id;
    }
    if (script === 'cross' || script === 'flyby') {
      const yw = o.yaw ?? yaw + PI / 2, L = o.lead ?? Math.max(4, a.K.size[1] * 10);
      const s = [p[0] - Math.sin(yw) * L, y, p[2] - Math.cos(yw) * L]; if (!indoor) s[1] = groundY(s[0], s[2]);
      place(a, s, yw); goTo(a, [p[0] + Math.sin(yw) * L * 1.5, y, p[2] + Math.cos(yw) * L * 1.5], o.speed || a.K.trot); a.speed = a.want; a.st.move = 1; a.st.gait = 1; a.actT = 60;
      return a.id;
    }
    setAct(a, ACT[script] ? script : script === 'sleep' ? 'sleep' : kind === 'cat' && script === 'idle' ? 'sit' : 'idle', 1e9);
    snapPose(a);
    return a.id;
  }
  function scriptNext(a) { if (a.script === 'cross' || a.script === 'flyby') { a.until = time; } setAct(a, 'idle', 1e9); }

  // ------------------------------------------------------------------ staging hooks
  const ACT_ALIAS = { stand: 'idle', lie: 'rest', lie_down: 'rest', feed: 'graze', look: 'watch' };
  function command(id, action, seconds) {
    const a = byId.get(id);
    if (!a || a.fixed || a.posed || a.mode !== 'ground') return false;
    let act = String(action || '').toLowerCase(); act = ACT_ALIAS[act] || act;
    if (!Object.hasOwn(ACT, act)) return false;
    const dur = seconds === undefined || seconds === null || !(+seconds >= 0) ? (a.temp ? 1e9 : 10) : +seconds;
    a.after = null; a.face = undefined; a.held = true; a.acc = 0;
    setAct(a, act, dur);
    return true;
  }
  // Kept apart from `hidden`, which the schedule rewrites. An animal caught by a zone stays away until it is released.
  const zones = [];
  const inZone = (Z, a) => !a.temp && (!Z.kinds || Z.kinds.has(a.kind)) && hyp(a.x - Z.x, a.z - Z.z) < Z.r;
  function sweep() { for (const a of all) if (!a.away) for (const Z of zones) if (inZone(Z, a)) { a.away = true; a.seen = false; Z.n.add(a); break; } }
  function hideZone(p, r, kinds) {
    const Z = { x: p[0], z: p[2], r, kinds, n: new Set(), on: true };
    for (const a of all) if (inZone(Z, a)) { Z.n.add(a); a.away = true; a.seen = false; }
    zones.push(Z);
    return {
      get count() { return Z.on ? Z.n.size : 0; }, get ids() { return Z.on ? [...Z.n].map((a) => a.id) : []; }, get active() { return Z.on; },
      release() {
        if (!Z.on) return false;
        Z.on = false; zones.splice(zones.indexOf(Z), 1);
        for (const a of Z.n) a.away = zones.some((o) => o.n.has(a));
        Z.n.clear(); sweep();
        return true;
      },
    };
  }
  function remove(a) { const i = all.indexOf(a); if (i < 0) return false; all.splice(i, 1); byId.delete(a.id); if (a.look) R.freeLook(a.look); return true; }

  const info = (a) => a && ({ id: a.id, kind: a.kind, name: a.name, position: [a.x, a.y, a.z], forward: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], yaw: a.yaw,
    velocity: a.mode !== 'ground' ? [a.f.vx, a.f.vy, a.f.vz] : [Math.sin(a.yaw) * a.speed, 0, Math.cos(a.yaw) * a.speed], state: a.hidden || a.away ? 'hidden' : a.state, room: a.room, flying: a.mode !== 'ground' });
  const ALIASES = { deer: ['stag', 'hind', 'red_deer'], spider: ['acromantula', 'giant_spider'], unicorn: ['foal', 'unicorn_foal'], cat: ['kitten', 'caretaker_cat', 'kneazle'], rabbit: ['hare', 'bunny'], hippogriff: ['hippogryph'] };
  for (const k in KINDS) sys.register(k, { list: () => all.filter((a) => a.kind === k).map((a) => a.id), count: () => { let n = 0; for (const a of all) if (a.kind === k && !a.hidden && !a.away) n++; return n; },
    get: (id) => { const a = byId.get(id); return a && a.kind === k ? info(a) : null; }, spawn: (o) => spawn(k, o), remove: (id) => { const a = byId.get(id); return a?.temp ? remove(a) : false; } }, ALIASES[k] || []);

  // ------------------------------------------------------------------ eyes in the dark
  const eyes = []; let eyeT = 0;
  const EYE_COLS = [[1, 0.75, 0.3], [0.7, 1, 0.5], [1, 0.45, 0.25], [0.75, 0.85, 1]];
  function updateEyes(dt) {
    const cam = ctx.camera.position;
    const deep = W.night > 0.6 && !W.interiorRoom && cam[0] < -450 && (T.forestAt(cam[0], cam[2]) > 0.3 || T.forestAt(cam[0] + 30, cam[2]) > 0.3 || T.forestAt(cam[0] - 30, cam[2]) > 0.3);
    eyeT -= dt;
    if (deep && eyeT <= 0 && eyes.length < 5) {
      eyeT = rr(1.5, 5);
      const f = ctx.camera.forward, an = Math.atan2(f[0], f[2]) + rr(-0.6, 0.6), d = rr(16, 32), x = cam[0] + Math.sin(an) * d, z = cam[2] + Math.cos(an) * d, y = groundY(x, z);
      if (Math.abs(y - cam[1]) < 30 && !treeAt(x, z, 1.5)) { const big = rnd(); eyes.push({ x, y: y + (big < 0.4 ? rr(0.7, 1.1) : big < 0.8 ? rr(1.4, 2.4) : rr(3, 6)), z, sep: 0.05 + big * 0.12, c: EYE_COLS[(rnd() * 4) | 0], t: 0, life: rr(6, 16), k: 0, many: rnd() < 0.2 }); }
    }
    for (let i = eyes.length - 1; i >= 0; i--) { const e = eyes[i]; e.t += dt; const d = hyp(e.x - cam[0], e.z - cam[2]); if ((d < 10 && !e.forced) || (!deep && !e.forced)) e.life = Math.min(e.life, e.t + 0.5); e.k = approach(e.k, e.t < e.life ? 1 : 0, dt * 1.5); if (e.t > e.life && e.k <= 0) eyes.splice(i, 1); }
  }
  sys.register('eyes', { uncounted: true, bulk: true, list: () => [], count: () => eyes.length, get: () => null, spawn: (o) => { const p = toV(o.position) || ctx.camera.position; eyes.push({ x: p[0], y: Math.max(p[1], groundY(p[0], p[2]) + 0.4), z: p[2], sep: 0.1, c: EYE_COLS[0], t: 1, life: o.duration || 20, k: 1, forced: true }); return 'eyes'; } }, ['presence', 'eyes_in_the_dark']);

  // ------------------------------------------------------------------ frame
  let schedT = 0, vis = 0;
  function update(dt) {
    time += dt;
    const cam = ctx.camera.position;
    for (const G of groups) {
      if (G.alarm > 0) G.alarm -= dt;
      G.shiftT -= dt;
      if (G.shiftT <= 0) { G.shiftT = rr(60, 150); if (KINDS[G.kind].herd) { const keep = G.anchor; G.anchor = G.c; const p = spot(G, null, G.r * 0.8); G.anchor = [lerp(keep[0], p[0], 0.6), lerp(keep[1], p[2], 0.6)]; for (const m of G.members) if (m.act !== 'sleep' && m.act !== 'rest' && !m.held) m.actT = Math.min(m.actT, rr(0, 6)); } }
    }
    schedT -= dt;
    if (schedT <= 0) { schedT = 5; for (const a of all) if (!a.temp && !a.fixed && !a.seen) { const s = mood(a).show; if (a.hidden === s) a.hidden = !s; } }
    if (zones.length) sweep();
    for (let i = all.length - 1; i >= 0; i--) {
      const a = all[i];
      if (a.until !== undefined && time > a.until) { remove(a); continue; }
      if (a.hidden || a.away) continue;
      const d = (a.d = hyp(a.x - cam[0], a.y - cam[1], a.z - cam[2]));
      const every = a.temp || d < 120 ? 0 : d < a.K.view * 1.5 || a.mode !== 'ground' ? 0.2 : 1.5;
      a.acc += dt; if (a.acc < every) continue;
      const h = Math.min(a.acc, 2); a.acc = 0;
      tick(a, h, d);
    }
    updateEyes(dt);
  }

  let buildBudget = 0;
  function render(dt) {
    const cam = ctx.camera.position, camIn = W.interiorRoom;
    for (const k in models) models[k].herd.begin();
    vis = 0; buildBudget = ctx.isCapture ? 99 : 1;
    for (const a of all) {
      if (a.hidden || a.away) continue;
      const K = a.K, d = hyp(a.x - cam[0], a.y - cam[1], a.z - cam[2]);
      const lim = a.mode !== 'ground' ? K.view * 2 : K.view;
      if (d > lim) { a.seen = false; if (!models[a.mk] && d < lim + 150 && !ctx.isCapture) { if (PW.pending(a.mk)) PW.want(a.mk); else if (buildBudget > 0) { model(a.mk, a.kind); buildBudget--; } } continue; }
      if (a.indoor && !a.temp && !a.fixed && !camIn && d > 15) { a.seen = false; continue; }
    if (a.indoor && a.prowl && !a.temp && d < 60 && (a.rT = (a.rT || 0) - dt) <= 0) { a.rT = 1; a.room = P.roomAt(a.x, a.y + 0.5, a.z)?.id || a.room; }
      if (a.indoor && a.home && camIn !== a.home && d > 12) { a.seen = false; continue; }
      let M = models[a.mk];
      if (!M) { if (!ctx.isCapture && PW.pending(a.mk)) { PW.want(a.mk); continue; } if (buildBudget <= 0) continue; M = model(a.mk, a.kind); buildBudget--; }
      const rad = M.radius * a.scale;
      if (!sys.frustum(a.x, a.y + rad * 0.4, a.z, rad + 1)) { a.seen = false; continue; }
      if (a.baseY !== undefined && !a.cushion && d < 40 && (sys.frame & 31) === 0 || (a.baseY !== undefined && !a.look)) { try { if (ctx.services.get('halls')?.isBuilt?.('hero_study')) { a.cushion = true; a.y = a.baseY + 0.036; } } catch {} }
      if (!a.look) a.look = R.allocLook(defs[a.mk].look(rng(a.id), ...a.lookArgs));
      const near = K.lod[0], every = a.posed && a.cache ? 1e9 : d < near * 1.5 ? 0 : d < K.lod[1] * 1.5 ? 1 / 20 : 1 / 8;
      a.cacheT -= dt;
      if (!a.cache || a.cacheT <= 0 || (!a.seen && !a.posed)) {
        a.cache ||= new Float32Array(M.skel.count * 12);
        M.poser.solve(a.st).write(a.cache, 0); a.m0 = M.poser.morph[0]; a.m1 = M.poser.morph[1];
        a.cacheT = every * rr(0.8, 1.2);
        const wet = a.indoor ? 0 : sat(W.weather.rain) * 0.7, trail = a.f && a.mode !== 'ground' ? 0.25 : Math.min(0.15, a.speed * 0.012);
        const glow = a.kind === 'unicorn' ? W.night * 0.015 : 0;
        const key = Math.round(a.st.blink * 10) + Math.round(wet * 5) * 100 + Math.round(trail * 20) * 1000 + Math.round(glow * 400) * 10000;
        if (key !== a.key) { a.key = key; const L = R.look(a.look); R.setSlot(a.look, LS.D2, wet, glow, a.st.blink, 0); R.setSlot(a.look, LS.D0, 0, 0, L[LS.D0 * 4 + 2], trail); }
      }
      a.seen = true;
      let q;
      if (a.mode !== 'ground' && a.f) q = qEuler(a.yaw, -a.f.pitch * 0.8 * a.st.fly, a.f.roll * 0.8 * a.st.fly); else q = qEuler(a.yaw, a.pitch, a.roll);
      const p = [a.x, a.y, a.z];
      const i = M.herd.push(p, q, a.scale, a.look, a.indoor ? 1 : 0, a.m0, a.m1);
      if (i < 0) continue;
      M.herd.raw(i, a.cache); vis++;
      if (d < 60 && a.st.fly < 0.5) sprites.shadow.push([a.x, a.y + 0.04 + K.size[0] * 0.08, a.z], q, K.size[0] * a.scale * 1.5 * (a.mk === 'curledcat' ? 2.2 : 1), K.size[1] * a.scale * 1.35, a.indoor ? 0.5 : 0.4);
    }
    for (const k in models) models[k].herd.end();
    for (const e of eyes) {
      const dx = cam[0] - e.x, dz = cam[2] - e.z, l = hyp(dx, dz) || 1, rx = dz / l, rz = -dx / l;
      const bl = (e.t % 3.7) < 0.12 ? 0.1 : 1, I = e.k * bl * 6;
      const n = e.many ? 3 : 1;
      for (let j = 0; j < n; j++) for (const s of [-1, 1]) sprites.glow.push(e.x + rx * s * e.sep * (1 + j * 0.8), e.y + j * e.sep * 0.9, e.z + rz * s * e.sep * (1 + j * 0.8), 0.16 + e.sep * 0.6, I, e.c);
    }
  }

  ctx.control('hippogriffFly', { type: 'button', label: 'Hippogriff takes flight', action: () => { const a = all.find((q) => q.kind === 'hippogriff' && q.mode === 'ground'); if (a) { modelSoon(a.mk, a.kind); takeoff(a); } } });
  const vp = (name, c, off, h = 3) => { const x = c[0] + off[0], z = c[1] + off[1]; ctx.addViewpoint(name, { position: [x, groundY(x, z) + h, z], target: [c[0], groundY(c[0], c[1]) + 1.2, c[1]], fov: 55 }); };
  vp('creatures_paddock', P.grounds.paddock.center, [14, -16], 4);
  // stand on open ground a little uphill of the haunt with a clear line of sight
  const hauntView = (name, kind, d) => {
    const G = groups.find((q) => q.kind === kind); if (!G) return;
    const lead = G.members.find((m) => m.mode === 'ground') || G.members[0];
    const cx = lead.x, cz = lead.z, ch = groundY(cx, cz); let best = null, bs = 1e9;
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * TAU, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, h = groundY(x, z);
      let s = Math.abs(h - ch - 1) * 0.4 + Math.abs(Math.sin(a - lead.yaw)) * 0.5;
      for (let k = 1; k <= 5; k++) { const u = k / 5, px = lerp(cx, x, u), pz = lerp(cz, z, u); s += clutter(px, pz, 3) * 1.5; if (T.heightFast(px, pz) > lerp(ch + 1.2, h + 2.2, u) - 0.6) s += 5; }
      for (const m of G.members) { if (m === lead || m.mode !== 'ground') continue; const u = clamp(((m.x - cx) * (x - cx) + (m.z - cz) * (z - cz)) / (d * d), 0, 1.2), off = hyp(m.x - lerp(cx, x, u), m.z - lerp(cz, z, u)); if (u > 0.3 && off < 5) s += 8; }
      if (s < bs) { bs = s; best = [x - cx, z - cz]; }
    }
    vp(name, [cx, cz], best, 2.2);
  };

  const views = () => { hauntView('creatures_paddock', 'hippogriff', 13); hauntView('creatures_unicorns', 'unicorn', 16); hauntView('creatures_thestrals', 'thestral', 13); hauntView('creatures_centaurs', 'centaur', 26); hauntView('creatures_spiders', 'spider', 22); };

  return {
    all, groups, models, byId, modelKeys: (k) => Object.keys(MODEL_KEYS).filter((m) => m === k || kindOf(m) === k), takeoff, eyes, KINDS, setAct, goTo, snapPose, place, spot,
    start() { land = ctx.services.get('landscape'); populate(); settle(); views(); prewarm(); if (!PW.active) model('curledcat', 'cat'); },
    command, hideZone,
    update, render, settle() { settle(); views(); if (zones.length) sweep(); }, season: () => { schedT = 0; },
    stats: () => ({ agents: all.length, visible: vis, buildMs: Math.round(built + Object.keys(MODEL_KEYS).reduce((s, k) => s + (PW.perKey[k] || 0), 0)), models: Object.keys(models) }),
  };
}
