// Procedural audio workstream. Provides the `audio` service. No sample files: everything is synthesized.
import { Mixer, DEFAULT_ENV, CORE_BEDS, ALL_BEDS, keysFor } from './mixer.js';
import { SFX, resolveName } from './sfx.js';
import { MOODS, normMood } from './music.js';
import { bank } from './bank.js';
import { clamp, smooth, encodeWav } from './dsp.js';

const store = {
  get(k, d) { try { const v = localStorage.getItem('hogwarts.audio.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hogwarts.audio.' + k, JSON.stringify(v)); } catch {} },
};
const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };
const vec = (p) => {
  if (!p) return null;
  if (typeof p === 'function') p = safe(p, null);
  if (!p) return null;
  if (typeof p.length === 'number' && p.length >= 3) return isFinite(p[0] + p[1] + p[2]) ? [+p[0], +p[1], +p[2]] : null;
  if (typeof p.x === 'number') return [p.x, p.y ?? 0, p.z ?? 0];
  return p.position || p.pos ? vec(p.position || p.pos) : null;
};

export const NAMED = ['bell', 'door_open', 'door_close', 'door_locked', 'thunder', 'stair_move', 'stair_grind', 'owl', 'wings', 'splash', 'oars', 'fire', 'magic_cast', 'magic_chime', 'lumos', 'ignite', 'page', 'book_fly', 'shatter', 'repair', 'secret_open', 'armour', 'ghost', 'crowd', 'chatter', 'footstep_stone', 'footstep_wood', 'footstep_grass', 'footstep_snow', 'train_whistle', 'knock', 'whoosh', 'cat', 'squid'];

// Named ambience presets for offline renders.
const PRESETS = {
  none: null,
  day: { wind: 0.35, trees: 0.5, day: 1 },
  forest: { wind: 0.3, trees: 1, forest: 1, day: 1 },
  lake: { wind: 0.3, lake: 1, day: 1 },
  night: { wind: 0.2, night: 1, day: 0, trees: 0.5, summer: 1 },
  lakenight: { wind: 0.15, night: 1, day: 0, lake: 1 },
  rain: { wind: 0.5, rain: 0.5, day: 0.6 },
  storm: { wind: 1.2, gust: 1, rain: 1, storm: 1, day: 0.2 },
  blizzard: { wind: 1.6, gust: 1, snow: 1, storm: 0.7, winter: 1, day: 0, night: 1 },
  sky: { wind: 0.5, altitude: 250, rush: 0.5 },
  flight: { wind: 0.5, altitude: 120, rush: 0.8 },
  hall: { interior: 1, room: 'hall', roomSize: 1, crowd: 0.9, feast: 1 },
  castle: { interior: 1, room: 'stone', roomSize: 0.4 },
  gryffindor: { interior: 1, room: 'gryffindor', fire: 0.7, roomSize: 0.4 },
  slytherin: { interior: 1, room: 'slytherin', fire: 0.25, roomSize: 0.5 },
  ravenclaw: { interior: 1, room: 'ravenclaw', roomSize: 0.5, wind: 0.6 },
  hufflepuff: { interior: 1, room: 'hufflepuff', fire: 0.5, roomSize: 0.3 },
  dungeon: { interior: 1, room: 'dungeon', drips: 1 },
  underwater: { underwater: 1, depth: 10 },
};

function roomTone(r) {
  if (!r) return null;
  const id = r.id || '', tags = r.tags || [];
  if (r.house) return r.house;
  for (const h of ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff']) if (id.startsWith(h) || (r.building || '').startsWith(h)) return h;
  if (tags.includes('dungeon') || tags.includes('damp') || r.floor <= -2 || r.kind === 'cellar') return 'dungeon';
  if (r.kind === 'library' || id === 'ror_secret_library') return 'library';
  if (r.kind === 'hall' || r.kind === 'stairwell' || (r.height || 0) > 14) return 'hall';
  if (id === 'hero_study' || id === 'ror_fireside_lounge' || r.kind === 'kitchen') return 'gryffindor';
  if (id === 'ror_star_chamber') return 'ravenclaw';
  return 'stone';
}

export default {
  id: 'gameplay-audio',
  order: 92,
  alwaysUpdate: true,
  async init(ctx) {
    const W = ctx.world, P = ctx.plan, T = ctx.terrain, cam = ctx.camera;
    const S = (this.s = {
      mixer: null, ac: null, muted: ctx.isCapture ? false : !!store.get('muted', false) || ctx.params.has('mute'),
      volume: { master: 0.9, music: 0.6, ambience: 0.8, sfx: 0.9, ...(ctx.isCapture ? {} : store.get('volume', {})) },
      mood: 'auto', autoMood: 'exploration', moodHold: 0, forced: null, params: { rush: 0, sceneMood: null }, env: { ...DEFAULT_ENV },
      acc: 1, slow: 1, recent: [], deferred: [], oarT: 0, recording: null, fires: [], fireScan: 0, override: null,
    });
    if (ctx.params.has('mute')) S.muted = true;

    // ------------------------------------------------------------ lifecycle
    const start = () => {
      if (S.ac) { if (S.ac.state === 'suspended') S.ac.resume().catch(() => {}); return true; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        S.ac = new AC({ latencyHint: 'interactive' });
        S.mixer = new Mixer(S.ac, { volume: S.volume, seed: (Date.now() & 0xffff) | 1 });
        S.mixer.muted = S.muted; S.mixer.master.gain.value = 0;
        if (!S.muted) S.mixer.master.gain.setTargetAtTime(S.volume.master, S.ac.currentTime, 0.6);
        S.autoMood = pickMood(sense(1, true)); updateListener();
        S.mixer.apply(S.env, S.ac.currentTime, true);
        if (S.ac.state === 'suspended') S.ac.resume().catch(() => {});
        bank.loadAll(keysFor({ beds: CORE_BEDS, music: false }));
        bank.loadAll(keysFor({ beds: [], names: ['footstep_stone', 'footstep_grass', 'footstep_wood', 'footstep_gravel', 'page', 'whoosh', 'door_open', 'door_close', 'freeze', 'unfreeze'], music: false }));
        applyMood(true);
        bank.loadAll(keysFor({ beds: [], music: true }));
        bank.loadAll(keysFor({ beds: ALL_BEDS, music: false }));
        for (const n of Object.keys(SFX)) bank.load(`sfx:${n}:0`);
        ctx.events.emit('audio:started', {});
        return true;
      } catch (e) { console.warn('[audio] unavailable:', e?.message || e); S.ac = null; S.mixer = null; return false; }
    };
    if (!ctx.isCapture) {
      const unlock = (e) => { if (e.isTrusted === false) return; if (start() && S.ac.state === 'running') for (const k of GEST) removeEventListener(k, unlock, true); };
      const GEST = ['pointerdown', 'keydown', 'mousedown', 'touchend'];
      for (const k of GEST) addEventListener(k, unlock, true);
      document.addEventListener('visibilitychange', () => { if (!S.ac) return; if (document.hidden) S.ac.suspend().catch(() => {}); else S.ac.resume().catch(() => {}); });
    }

    // ------------------------------------------------------------ sensing the world
    function updateListener() {
      if (!S.mixer) return;
      const L = S.mixer.listener; L.pos = cam.position; L.fwd = cam.forward; L.right = cam.right;
    }
    const panOf = (p) => { const c = cam.position, r = cam.right, dx = p[0] - c[0], dz = p[2] - c[2], d = Math.hypot(dx, dz) || 1; return (dx * r[0] + dz * r[2]) / d; };

    function scanFires() {
      const out = [];
      for (const a of Object.values(P.anchors)) if (a.tags?.some((t) => /fireplace|hearth|campfire|bonfire|brazier|^fire$/.test(t))) out.push({ pos: a.pos, room: a.room, k: 1 });
      const items = safe(() => ctx.interact.all((it) => /fire|hearth|brazier|campfire|bonfire/.test(it.kind) || it.tags?.some((t) => /^(fire|fireplace|hearth|campfire|brazier)$/.test(t))), []);
      for (const it of items) { const p = vec(it.getPosition); if (p) out.push({ pos: p, room: it.room, k: 1, item: it }); }
      // large flickering warm lights read as hearths
      const lights = ctx.lights?.lights || [];
      for (let i = 0; i < lights.length && i < 6000; i++) {
        const l = lights[i];
        if (/fire|hearth|brazier/i.test(String(l.tag || l.name || l.kind || ''))) out.push({ pos: l.position, k: 1, light: l });
        else if (l.flicker >= 0.12 && l.intensity >= 25 && l.radius >= 9 && l.color[0] > l.color[2] * 2) out.push({ pos: l.position, k: 0.6, light: l, guess: true });
      }
      // services may list their hearths
      for (const n of ['halls', 'interiors', 'grounds', 'requirement']) {
        const s = ctx.services.get(n); if (!s) continue;
        const l = safe(() => { const f = s.getFires || s.fires || s.fireplaces || s.hearths; return typeof f === 'function' ? f.call(s) : f; }, null);
        if (Array.isArray(l)) for (const f of l) { const p = vec(f); if (p) out.push({ pos: p, room: f.room?.id || f.room, k: 1 }); }
      }
      S.fires = out;
    }
    // Hearths lit through bulk light providers: broad, warm, low lights near the floor.
    let hearth = null;
    function sniffHearth(p, room) {
      hearth = null;
      const L = ctx.lights; if (!room || !L?.data || !L.count) return;
      const d = L.data; let best = 1e9;
      for (let i = 0, n = Math.min(L.count, 4096); i < n; i++) {
        const o = i * 16, size = d[o + 7];
        if (size < 0.4 || size > 1.6 || d[o + 11] > -1.5) continue;
        const r = d[o + 4], g = d[o + 5], b = d[o + 6];
        if (!(r > 0.5 && r > b * 3 && g < r * 0.62)) continue;
        const y = d[o + 1] - room.y; if (y < 0 || y > 2.2) continue;
        const dist = Math.hypot(d[o] - p[0], d[o + 1] - p[1], d[o + 2] - p[2]);
        if (dist < 16 && dist < best) { best = dist; hearth = [d[o], d[o + 1], d[o + 2]]; }
      }
    }

    const slowEnv = { lake: 0, lakeDir: [0, 0], stream: 0, falls: 0, forest: 0, trees: 0, crowd: 0 };
    function senseSlow(p) {
      // water around the listener
      let wet = 0, tot = 0, dx = 0, dz = 0;
      const here = T.heightFast(p[0], p[2]);
      for (const [r, w] of [[0, 3], [12, 2], [30, 1.2], [70, 0.6]]) {
        const n = r ? 8 : 1;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 6.283, x = Math.cos(a), z = Math.sin(a); tot += w;
          if ((r ? T.heightFast(p[0] + x * r, p[2] + z * r) : here) < -0.2) { wet += w; dx += x * w; dz += z * w; }
        }
      }
      const hAbove = Math.max(0, p[1] - (P.waterLevel || 0));
      slowEnv.lake = clamp((wet / tot) * 1.8, 0, 1) * (1 - smooth(4, 60, hAbove));
      const dl = Math.hypot(dx, dz) || 1; slowEnv.lakeDir = [dx / dl, dz / dl];
      let f = 0, tr = 0;
      for (let i = 0; i < 5; i++) { const x = p[0] + (i ? Math.cos(i * 1.57) * 40 : 0), z = p[2] + (i ? Math.sin(i * 1.57) * 40 : 0), h = T.heightFast(x, z); if (h < 0) continue; const ff = T.forestAt(x, z); f += ff; tr += Math.max(ff, T.woodsAt(x, z, h)); }
      slowEnv.forest = f / 5; slowEnv.trees = clamp((tr / 5) * 1.5, 0, 1);
      let sd = 1e9;
      for (const s of P.streams) { const q = s.points; for (let i = 0; i < q.length; i += 2) { const d = Math.hypot(q[i][0] - p[0], q[i][2] - p[2], (q[i][1] - p[1])); if (d < sd && q[i][1] > 0.5) sd = d; } }
      slowEnv.stream = 1 - smooth(5, 70, sd);
      let fl = 0;
      for (const w of P.waterfalls) { const m = [(w.top[0] + w.bottom[0]) / 2, (w.top[1] + w.bottom[1]) / 2, (w.top[2] + w.bottom[2]) / 2], reach = 60 + (w.top[1] - w.bottom[1]) * 4 + w.width * 8; fl = Math.max(fl, (1 - smooth(10, reach, Math.hypot(m[0] - p[0], m[1] - p[1], m[2] - p[2]))) * clamp(0.4 + w.width / 15, 0, 1)); }
      slowEnv.falls = fl;
      // crowd density
      const npcs = ctx.services.get('npcs');
      let c = 0;
      if (npcs) {
        const n = safe(() => { if (typeof npcs.density === 'function') return null; const r = npcs.query?.(p, 22); return r ? (typeof r === 'number' ? r : r.length ?? 0) : 0; }, 0);
        c = n === null ? clamp(+safe(() => npcs.density(p, 22), 0) || 0, 0, 1) : 1 - Math.exp(-Math.max(0, n - 1) / 28);
      }
      slowEnv.crowd = c;
    }

    function sense(dt, snap) {
      const p = cam.position, e = S.env, w = W.weather;
      const slowNow = (S.slow += dt) > 0.5 || snap;
      if (slowNow) { S.slow = 0; senseSlow(p); }
      if ((S.fireScan -= dt) <= 0 || snap) { S.fireScan = S.fires.length ? 20 : 6; scanFires(); }
      const room = W.interiorRoom ? P.room(W.interiorRoom) : null;
      const ground = T.heightFast(p[0], p[2]);
      const water = ctx.services.get('water');
      let under = false;
      if (!room && p[1] < (P.waterLevel || 0) + 1) under = !!safe(() => water?.isUnderwater?.(p), p[1] < 0 && ground < 0);
      const inHarbour = !room && p[1] < ground - 3 && p[1] < 20 && P.harbour && Math.hypot(p[0] - P.harbour.basin.center[0], p[2] - P.harbour.basin.center[1]) < 110;

      const lw = safe(() => W.windAt(p), [0, 0, 0]);
      e.wind = clamp(Math.max(W.wind.strength, Math.hypot(lw[0], lw[2]) / 9), 0, 2.2);
      e.gust = W.wind.gust; e.rain = w.rain; e.snow = w.snowfall; e.storm = w.storm;
      e.altitude = room ? Math.max(0, (room.floor || 0) * 6) * 0.5 : Math.max(0, p[1] - Math.max(ground, 0)) + Math.max(0, ground - 150) * 0.5;
      e.interior = room ? 1 : inHarbour ? 0.8 : 0;
      e.open = room ? (room.tags.includes('open_windows') ? 0.8 : 0) : inHarbour ? 0.5 : 0;
      e.underwater = under ? 1 : 0; e.depth = under ? -p[1] : 0;
      e.lake = inHarbour ? 0.8 : slowEnv.lake;
      const r = cam.right; e.lakePan = (slowEnv.lakeDir[0] * r[0] + slowEnv.lakeDir[1] * r[2]) * 0.8;
      e.stream = slowEnv.stream; e.falls = slowEnv.falls; e.forest = slowEnv.forest; e.trees = slowEnv.trees;
      e.day = W.daylight; e.night = W.night; e.dawn = W.hour < 12 ? 1 - smooth(0.0, 0.25, Math.abs(W.sunDir[1] - 0.08)) : 0;
      e.spring = W.seasonW[0]; e.summer = clamp(W.seasonW[1] + W.seasonW[0] * 0.15 + W.seasonW[2] * 0.2 - 0.1, 0, 1); e.winter = W.seasonW[3];
      if (room) { e.room = roomTone(room); e.roomSize = clamp(Math.log10((room.area || 50) * (room.height || 5)) / 2 - 1.2, 0, 1); }
      else if (inHarbour) { e.room = 'dungeon'; e.roomSize = 0.8; }
      e.crowd = slowEnv.crowd;
      e.rush = S.params.rush || 0;
      e.frozen = ctx.clock.frozen ? 1 : 0;
      const tags = room?.tags || [];
      e.drips = inHarbour ? 1 : room && (tags.includes('damp') || e.room === 'dungeon' || room.kind === 'bathroom') ? 0.6 : !room && w.rain < 0.05 && W.effectiveWetness > 0.4 && (e.trees > 0.3 || T.buildingDistance(p[0], p[2]) < 6) ? 0.5 : 0;
      e.clock = tags.includes('clockwork') ? 1.5 : tags.includes('instruments') ? 0.5 : 0;
      e.feast = room && (room.id === 'great_hall' || room.kind === 'kitchen') ? 1 : 0;
      e.magicRoom = room?.magical ? 1 : 0;

      // nearest hearth
      let fire = 0, fp = 0;
      for (const f of S.fires) {
        const d = Math.hypot(f.pos[0] - p[0], f.pos[1] - p[1], f.pos[2] - p[2]);
        if (d > 16) continue;
        if (f.item && (f.item.state?.lit === false || f.item.enabled === false)) continue;
        if (f.light && (!f.light.enabled || f.light.intensity <= 0.5 || f.light.removed)) continue;
        if (f.light?.group && ctx.lights.getGroup(f.light.group) < 0.1) continue;
        if (f.guess && !room) continue;
        let k = f.k * (1 - smooth(1.5, f.guess ? 9 : 16, d));
        if (f.room && room && f.room !== room.id) k *= 0.2;
        if (k > fire) { fire = k; fp = panOf(f.pos); }
      }
      if (slowNow || (room && room.id !== S.lastRoom)) sniffHearth(p, room);
      S.lastRoom = room?.id;
      if (room && hearth && fire < 0.05) { const d = Math.hypot(hearth[0] - p[0], hearth[1] - p[1], hearth[2] - p[2]); fire = 0.85 * (1 - smooth(1.5, 14, d)); fp = panOf(hearth); }
      if (room && fire < 0.3 && (tags.includes('fireplace') || room.id === 'ror_fireside_lounge' || room.kind === 'kitchen') && !S.fires.some((f) => f.room === room.id)) fire = Math.max(fire, 0.3 + 0.3 * (1 - clamp(Math.hypot(p[0] - room.center[0], p[2] - room.center[1]) / 15, 0, 1)));
      e.fire = under ? 0 : fire; e.firePan = fp;
      if (S.override) Object.assign(e, S.override);
      return room;
    }

    // ------------------------------------------------------------ mood direction
    function pickMood(room) {
      const e = S.env;
      if (S.forced && ctx.clock.realTime < S.forced.until) return S.forced.mood;
      if (S.params.sceneMood) { const m = normMood(S.params.sceneMood); if (m && MOODS[m]) return m === 'exploration' && e.night > 0.6 ? 'night' : m; }
      if (e.storm > 0.6 && e.interior < 0.5) return 'tension';
      if (room && (room.tags.includes('forbidden') || room.id === 'chamber_of_secrets' || room.id === 'restricted_section')) return 'tension';
      if (!room && e.forest > 0.6 && e.night > 0.5) return 'tension';
      if (e.underwater) return e.depth > 25 ? 'tension' : 'night';
      if (room && (room.id === 'great_hall' || room.magical || room.tags.includes('star_dome'))) return 'wonder';
      if (!room && (e.rush > 0.35 || (e.altitude > 120 && ctx.services.get('gameplay')?.mode === 'fly'))) return 'wonder';
      return e.night > 0.6 ? 'night' : 'exploration';
    }
    function applyMood(immediate) {
      if (!S.mixer) return;
      const m = S.mood === 'auto' ? S.autoMood : S.mood;
      S.mixer.setMood(m, S.ac.currentTime, { immediate: !!immediate });
    }
    const force = (mood, secs) => { S.forced = { mood, until: ctx.clock.realTime + secs }; };

    // ------------------------------------------------------------ playback
    function play(name, o = {}) {
      if (typeof o === 'number') o = { volume: o };
      o = o || {};
      const key = resolveName(name);
      if (S.recording && !(o.derived && key && yields(key, o))) S.recording.events.push({ t: +(ctx.clock.time - S.recording.t0).toFixed(3), name, position: vec(o.position) || undefined, volume: o.volume, rate: o.rate });
      if (!key) { if (S.mixer) S.mixer.play(name); return null; }
      if (o.external) {
        const now = ctx.clock.realTime;
        S.recent.push({ fam: fam(key), t: now, p: vec(o.position) });
        if (S.recent.length > 48) S.recent.splice(0, 16);
        // an explicit thunder that follows a flash belongs to that flash
        if (key === 'thunder' && S.flash && now - S.flash.t < 12) {
          const f = S.flash; S.flash = null;
          S.deferred = S.deferred.filter((d) => d.name !== 'thunder');
          if (f.done) return null;
          o = { ...o, variant: o.variant ?? f.variant, outdoor: o.outdoor ?? f.outdoor };
        }
      } else if (o.derived && yields(key, o)) return null;
      if (!S.mixer || (S.ac.state !== 'running' && !ctx.isCapture)) return null;
      if (ctx.clock.frozen && !SFX[key].ui && !o.ui) return null;
      updateListener();
      const pos = vec(o.position);
      const opts = { ...o, position: pos };
      if (pos && opts.outdoor === undefined && S.env.interior > 0.5 && !P.roomAt(pos[0], pos[1] + 0.5, pos[2]) && Math.hypot(pos[0] - cam.position[0], pos[1] - cam.position[1], pos[2] - cam.position[2]) > 8) opts.outdoor = true;
      if (o.source === 'npc' && key.startsWith('footstep')) opts.volume = (o.volume ?? 0.3) * 1.8;
      return S.mixer.play(key, opts);
    }
    // Sounds inferred from world events yield when the owning team voices the same moment itself.
    function fam(k) {
      if (k.startsWith('door_') || k === 'secret_open') return 'door';
      if (k.startsWith('stair_')) return 'stair';
      if (k === 'wings' || k === 'owl') return 'owl';
      if (k === 'cheer' || k === 'crowd') return 'crowd';
      if (/^(magic_|lumos|ignite|fire|book_fly|whoosh|repair|shatter)/.test(k)) return 'magic';
      return k;
    }
    function yields(key, o) {
      const f = o.fam || fam(key), now = ctx.clock.realTime, win = o.window || 0.6, p = vec(o.position), reach = o.reach || 25;
      for (let i = S.recent.length - 1; i >= 0; i--) {
        const r = S.recent[i];
        if (now - r.t > win) break;
        if (r.fam === f && (!p || !r.p || Math.hypot(p[0] - r.p[0], p[1] - r.p[1], p[2] - r.p[2]) < reach)) return true;
      }
      return false;
    }
    const derive = (name, o = {}, wait = 0.08) => {
      if ((!S.mixer && !S.recording) || S.deferred.length > 64) return;
      // far-off events would only clog the queue
      const p = o.position && vec(o.position), def = SFX[name];
      if (p && def && Math.hypot(p[0] - cam.position[0], p[1] - cam.position[1], p[2] - cam.position[2]) > def.max) return;
      if (o.delay) { wait += o.delay; o = { ...o, delay: 0, window: (o.window || 0.6) + o.delay }; }
      S.deferred.push({ name, o: { ...o, derived: true }, at: ctx.clock.realTime + wait });
    };

    const on = (t, f) => ctx.events.on(t, (e, type) => { try { f(e || {}, type); } catch (err) { console.warn('[audio]', type, err?.message || err); } });
    on('audio:play', (e) => { if (typeof e === 'string') play(e, { external: true }); else if (e.name || e.sound) play(e.name || e.sound, { ...e, external: true }); });
    on('audio:mood', (e) => api.setMood(typeof e === 'string' ? e : e.mood));
    on('audio:stop', () => api.stopAll());

    on('weather:lightning', (e) => {
      const p = vec(e.position) || W.lightning.position, c = cam.position;
      const d = Math.hypot(p[0] - c[0], (p[1] - c[1]) * 0.5, p[2] - c[2]);
      // speed of sound, gently compressed so that far strikes still belong to their flash
      const delay = Math.min(d / 343, 2 + d / 900);
      const I = clamp(e.intensity ?? 1, 0.3, 1.5);
      const variant = d < 1200 ? 0 : d < 2600 ? 1 : 2, outdoor = W.interiorRoom !== 'great_hall';
      S.flash = { t: ctx.clock.realTime, variant, outdoor, done: false };
      if (S.mixer || S.recording) S.deferred.push({ name: 'thunder', flash: S.flash, o: { position: [p[0], c[1] + 200, p[2]], volume: I, outdoor, derived: true, variant, window: 12, reach: 1e9 }, at: ctx.clock.realTime + Math.max(0.06, delay) });
    });
    const belfry = P.anchor('belfry')?.pos;
    let lastBell = -99;
    on('bell:ring', (e) => {
      if (ctx.clock.realTime - lastBell < 4) return; lastBell = ctx.clock.realTime;
      if (W.dayLength > 0 && W.dayLength < 120 && e.source !== 'gameplay') return; // no carillon during time-lapse
      const n = { hour: clamp(((e.hour ?? 3) + 11) % 12 + 1, 1, 6), lesson_start: 3, lesson_end: 3, curfew: 4, alarm: 8 }[e.kind] || 3;
      const gapT = e.kind === 'alarm' ? 0.9 : e.kind?.startsWith('lesson') ? 1.5 : 2.6;
      for (let i = 0; i < n; i++) derive('bell', { position: vec(e.position) || belfry, delay: i * gapT, rate: e.kind === 'curfew' ? 0.84 : e.kind?.startsWith('lesson') ? (i % 2 ? 1.335 : 1.5) : 1, outdoor: false, reach: 1e9, volume: e.kind?.startsWith('lesson') ? 0.7 : 1 });
    });
    const doorPos = (id) => { const d = P.door(id); return d ? [d.pos[0], d.pos[1] + 1.5, d.pos[2]] : null; };
    on('door:changed', (e) => { const d = P.door(e.id), p = doorPos(e.id); if (!p) return; derive(d.secret && e.open ? 'secret_open' : e.open ? 'door_open' : 'door_close', { position: p, rate: d.kind === 'great_door' ? 0.7 : 1 }); });
    const stairPos = (e) => { const s = P.stair(e.id); return vec(e.position) || vec(safe(() => ctx.services.get('stairs')?.get?.(e.id)?.position, null)) || (s ? s.from.map((v, i) => (v + s.to[i]) / 2) : null); };
    on('stairs:moving', (e) => { const p = stairPos(e); if (!p) return; derive('stair_move', { position: p, reach: 60, window: 1.5 }, 0.2); });
    on('stairs:settled', (e) => { const p = stairPos(e); if (p) derive('stair_grind', { position: p, volume: 0.5, rate: 1.2, reach: 60, window: 1.5 }, 0.2); });
    on('interact:*', (e, type) => {
      const a = type.slice(9), it = e.item; if (!it) return;
      const p = vec(safe(() => it.getPosition(), null)); if (!p) return;
      const k = it.kind;
      if ((a === 'open' || a === 'close') && (k === 'door' || k === 'secret')) derive(k === 'secret' && a === 'open' ? 'secret_open' : 'door_' + a, { position: p });
      else if (a === 'ignite') derive('ignite', { position: p, volume: 0.5 });
      else if (a === 'break') derive('shatter', { position: p });
      else if (a === 'repair') derive('repair', { position: p });
      else if (a === 'unlock') derive('door_locked', { position: p, volume: 0.6 });
      else if (a === 'levitate') derive(k === 'book' ? 'book_fly' : 'whoosh', { position: p, volume: 0.6, window: 1 });
      else if (a === 'use' && k === 'book') derive('page', { position: p });
    });
    const SPELL_SFX = { lumos: 'lumos', nox: 'whoosh', incendio: 'ignite', accio: 'book_fly', ventus: 'whoosh', patronus: 'magic_chime', lumina: 'magic_chime', runes: 'magic_chime', alohomora: 'magic_chime' };
    on('magic:effect', (e) => {
      const p = vec(e.position);
      if (e.spell === 'patronus' && (e.source === undefined || e.source === 'player')) force('wonder', 20);
      const o = { position: p, window: 2.5, reach: 60, fam: 'magic' }, v = e.source === 'npc' ? 0.4 : 0.8;
      derive('magic_cast', { ...o, volume: v }, 0.15); const x = SPELL_SFX[e.spell]; if (x) derive(x, { ...o, volume: v * 0.85, delay: 0.1 }, 0.15);
    });
    on('magic:letter', () => derive('magic_chime', { volume: 0.6 }));
    on('water:splash', (e) => e.sound !== false && e.source !== 'player' && derive('splash', { position: vec(e.position), volume: clamp(e.strength ?? 0.7, 0.2, 1.2) }));
    on('owl:flyby', (e) => { const p = vec(e.near || e.position); derive('wings', { position: p, delay: 0.3, window: 1.5, reach: 60 }); if (Math.random() < 0.5) derive('owl', { position: p, delay: 0.8, volume: 0.7, fam: 'hoot' }); });
    on('owl:deliver', (e) => { const r = P.room(e.room || 'great_hall'); if (r) for (let i = 0; i < 4; i++) derive('wings', { position: [r.center[0] + (i - 1.5) * 5, r.y + 10, r.center[1] + (i % 2 ? 10 : -10)], delay: i * 0.4, volume: 1.5 }); });
    on('squid:appear', (e) => { derive('squid', { position: vec(e.position), window: 4, reach: 400 }, 1.0); if (e.mode && e.mode !== 'shadow') derive('splash', { position: vec(e.position), rate: 0.5, volume: 1.5, delay: 0.5 }); });
    on('sky:meteor', () => { if (W.night > 0.4) { derive('magic_chime', { volume: 0.35, rate: 0.8 }); force('wonder', 25); } });
    on('ror:opened', () => { derive('secret_open', { window: 3 }, 0.3); derive('magic_chime', { delay: 1.5, window: 2 }); force('wonder', 30); });
    for (const ev of ['ror:entered', 'ror:exited', 'ror:opened', 'ror:closed']) on(ev, () => { S.fireScan = 0; });
    on('willow:thrash', (e) => { const p = vec(e.position); if (e.active !== false && p && Math.hypot(p[0] - cam.position[0], p[2] - cam.position[2]) < 70) force('tension', 15); });
    on('crowd:react', (e) => { if (ctx.services.has('npcs') && S.env.crowd < 0.05) return; if (e.kind === 'cheer') derive('cheer', { position: vec(e.position) }); else if (e.kind === 'lookup' || e.kind === 'flee') derive('crowd', { position: vec(e.position), volume: 0.7 }); });
    on('npc:say', (e) => { const p = vec(e.position); if (p && Math.random() < 0.3) derive('chatter', { position: p, volume: 0.5 }); });
    on('time:freeze', () => { if (S.mixer) { S.env.frozen = 1; S.mixer.apply(S.env, S.ac.currentTime); S.mixer.play('freeze'); } });
    on('time:resume', () => { if (S.mixer) { S.env.frozen = 0; S.mixer.apply(S.env, S.ac.currentTime); S.mixer.play('unfreeze'); } });
    on('cinematic:cue', (e) => {
      const d = e.data || {}, cue = String(e.cue || '');
      const m = d.mood || (cue.startsWith('mood:') ? cue.slice(5) : /reveal/i.test(cue) ? 'reveal' : null);
      if (m) { const k = normMood(m); if (k === 'auto' || k === 'silence') { if (d.mood || cue.startsWith('mood:')) api.setMood(k); } else if (k) { if (S.mood !== 'auto') api.setMood(k); else { force(k, d.duration || d.hold || 40); S.autoMood = k; applyMood(k === 'reveal'); } } }
      if (d.sound || d.sfx) play(d.sound || d.sfx, d);
    });
    on('cinematic:end', () => { S.forced = null; });

    // ------------------------------------------------------------ offline rendering
    async function renderOffline(o = {}) {
      const duration = clamp(+o.duration || 10, 0.1, 900), sr = o.sampleRate || 48000;
      const events = (o.events || []).map((e) => (Array.isArray(e) ? { t: e[0], name: e[1], ...(e[2] || {}) } : { ...e, t: +(e.t ?? e.time ?? e.at ?? 0) })).filter((e) => e.t < duration).sort((a, b) => a.t - b.t);
      let amb = o.ambience ?? o.env ?? o.environment;
      if (amb === true || amb === 'current') { sense(1, true); amb = { ...S.env, frozen: 0 }; }
      else if (typeof amb === 'string') amb = PRESETS[amb.toLowerCase()] ?? null;
      const moodIn = o.mood === undefined ? (events.length || amb ? 'silence' : 'exploration') : o.mood;
      const mood = normMood(moodIn) === 'auto' ? S.autoMood : normMood(moodIn) || 'silence';
      const usesMusic = mood !== 'silence' || events.some((e) => e.mood);
      const names = new Set(events.map((e) => e.name || e.sound).filter(Boolean));
      const anyAmb = amb || events.some((e) => e.ambience || e.env);
      if (anyAmb) for (const n of Object.keys(SFX)) if (/^bird_|^(owl|drip|tick|chatter|clink|creak|bubbles|page|magic_chime)$/.test(n)) names.add(n);
      await bank.loadAll(keysFor({ names: [...names], beds: anyAmb ? ALL_BEDS : ['noise'], music: usesMusic }));

      const ac = new OfflineAudioContext(2, Math.ceil(duration * sr), sr);
      const M = new Mixer(ac, { offline: true, seed: o.seed ?? 7, volume: { master: 0.9, music: 0.6, ambience: 0.8, sfx: 0.9, ...(o.volume || {}) } });
      const setL = (l) => { if (!l) return; const p = vec(l.position || l.pos || l); if (p) M.listener.pos = p; let f = vec(l.forward || l.dir); const tg = vec(l.target); if (!f && tg && p) f = [tg[0] - p[0], tg[1] - p[1], tg[2] - p[2]]; if (f) { const n = Math.hypot(...f) || 1; f = f.map((v) => v / n); M.listener.fwd = f; const r = [-f[2], 0, f[0]], rn = Math.hypot(r[0], r[2]) || 1; M.listener.right = [r[0] / rn, 0, r[2] / rn]; } };
      setL(o.listener);
      const envOf = (a) => (typeof a === 'string' ? { ...DEFAULT_ENV, ...(PRESETS[a.toLowerCase()] || {}) } : a);
      let ambOn = !!amb;
      if (amb) M.apply({ ...DEFAULT_ENV, ...amb }, 0, true);
      M.setMood(mood, 0, { immediate: true });
      const step = 0.1; let ei = 0;
      const fadeOut = o.fadeOut ?? Math.min(1.5, duration * 0.15), fadeIn = o.fadeIn ?? 0.02;
      for (let t = 0; t < duration; t += step) {
        while (ei < events.length && events[ei].t < t + step) {
          const e = events[ei++];
          if (e.listener) setL(e.listener);
          if (e.mood !== undefined) { M.score.tick(e.t); M.setMood(e.mood, e.t, { immediate: !!e.immediate }); }
          const a = e.ambience || e.env;
          if (a) { const first = !ambOn; ambOn = true; M.apply(envOf(a), e.t, first); }
          const n = e.name || e.sound;
          if (n) M.play(n, { ...e, position: vec(e.position), when: e.t });
        }
        if (ambOn) { if (Math.round(t * 10) % 3 === 0 && t > 0) M.apply({}, t); M.incidentals(t); }
        M.score.tick(t + step);
      }
      const g = M.master.gain, v = M.vol.master;
      g.setValueAtTime(fadeIn > 0 ? 0 : v, 0); g.linearRampToValueAtTime(v, Math.max(0.001, fadeIn));
      if (fadeOut > 0) { g.setValueAtTime(v, Math.max(fadeIn, duration - fadeOut)); g.linearRampToValueAtTime(0, duration); }
      const out = await ac.startRendering();
      const ch = [out.getChannelData(0), out.getChannelData(1)];
      let pk = 0, ss = 0;
      for (const c of ch) for (let i = 0; i < c.length; i++) { const x = c[i]; ss += x * x; if (x > pk) pk = x; else if (-x > pk) pk = -x; }
      let gainApplied = 1;
      if ((o.normalize && pk > 0) || pk > 0.99) { gainApplied = (typeof o.normalize === 'number' ? o.normalize : 0.89) / pk; for (const c of ch) for (let i = 0; i < c.length; i++) c[i] *= gainApplied; }
      const stats = { peak: pk * gainApplied, rms: Math.sqrt(ss / (ch[0].length * 2)) * gainApplied, duration, sampleRate: sr, voices: M.played };
      if (o.format === 'buffer' || o.format === 'audiobuffer') { out.stats = stats; return out; }
      if (o.format === 'pcm') return { channels: ch, sampleRate: sr, stats };
      const wav = encodeWav(ch, sr);
      wav.stats = stats;
      return o.format === 'blob' ? new Blob([wav], { type: 'audio/wav' }) : wav;
    }

    // ------------------------------------------------------------ public API
    const api = {
      play,
      /** setMood('exploration'|'night'|'wonder'|'tension'|'reveal'|'silence'|'auto') */
      setMood(m, o = {}) {
        const k = normMood(m);
        if (!k) return false;
        S.mood = k;
        if (S.recording) S.recording.events.push({ t: +(ctx.clock.time - S.recording.t0).toFixed(3), mood: k === 'auto' ? S.autoMood : k });
        applyMood(o.immediate ?? k === 'reveal');
        ctx.events.emit('audio:moodChanged', { mood: k });
        return true;
      },
      get mood() { return S.mood === 'auto' ? S.autoMood : S.mood; },
      get moodSetting() { return S.mood; },
      moods: Object.keys(MOODS),
      sounds: NAMED.slice(),
      allSounds: Object.keys(SFX),
      has: (n) => !!resolveName(n),
      start,
      get started() { return !!S.ac; },
      get state() { return S.ac ? S.ac.state : 'idle'; },
      get context() { return S.ac; },
      get muted() { return S.muted; },
      setMuted(m) { S.muted = !!m; S.mixer?.setMuted(S.muted); if (!ctx.isCapture) store.set('muted', S.muted); return S.muted; },
      mute(m = true) { return api.setMuted(m); },
      unmute() { return api.setMuted(false); },
      toggleMute() { return api.setMuted(!S.muted); },
      /** setVolume(v) for master, or setVolume('music'|'ambience'|'sfx'|'master', v). */
      setVolume(bus, v) {
        if (typeof bus === 'number') { v = bus; bus = 'master'; }
        if (!(bus in S.volume)) return;
        S.volume[bus] = clamp(+v || 0, 0, 2); S.mixer?.setVolume(bus, S.volume[bus]);
        if (!ctx.isCapture) store.set('volume', S.volume);
      },
      getVolume: (bus = 'master') => S.volume[bus],
      /** Continuous inputs: 'rush' 0..1 (airspeed), 'sceneMood'. */
      setParam(k, v) { S.params[k] = v; },
      /** Force parts of the sensed environment (e.g. {crowd: 1}); null releases. */
      setEnvironment(o) { S.override = o ? { ...(S.override || {}), ...o } : null; },
      getEnvironment: () => ({ ...S.env }),
      stopAll() { if (S.mixer) { for (const v of S.mixer.voices) v.stop(0.2); S.mixer.voices = []; } S.deferred.length = 0; },
      preload: (names = NAMED) => bank.loadAll(keysFor({ names, beds: [], music: false })),
      /** Dry AudioBuffer of a named sound (variant wraps around), or null. Works before start(). */
      sample(name, variant = 0) { const r = resolveName(name); if (!r) return Promise.resolve(null); const n = SFX[r].n || 1; return bank.load(`sfx:${r}:${((variant | 0) % n + n) % n}`, true); },
      /** Input node of a mixer bus on the shared context: 'master' | 'music' | 'ambience' | 'sfx' | 'ui'. Null before start(). */
      bus(name = 'sfx') { const m = S.mixer; return m ? ({ master: m.sum, music: m.music, ambience: m.amb, sfx: m.sfx, ui: m.ui })[name] || null : null; },
      levels: () => S.mixer?.levels() || null,
      info: () => ({ state: api.state, mood: api.mood, voices: S.mixer ? S.mixer.voices.filter((v) => v.end > S.ac.currentTime).length : 0, played: S.mixer?.played || 0, baked: bank.size, pending: bank.pending, unknown: S.mixer ? [...S.mixer.unknown] : [], layers: S.mixer ? Object.fromEntries(Object.values(S.mixer.layers).filter((l) => l.level > 0).map((l) => [l.name, +l.level.toFixed(3)])) : {} }),
      renderOffline,
      ambiences: Object.keys(PRESETS),
      /** Record played sounds and ambience against simulation time, for scoring a captured video later. */
      startRecording() { sense(1, true); S.recording = { t0: ctx.clock.time, events: [], ambience: { ...S.env, frozen: 0 }, mood: api.mood, listener: { position: [...cam.position], forward: cam.forward } }; S.recT = 0; },
      stopRecording() { const r = S.recording; S.recording = null; if (!r) return null; const { t0, ...rest } = r; return { ...rest, duration: ctx.clock.time - t0 }; },
    };
    S.api = api;

    this.flushSim = (dt) => { if (!S.recording) return; for (const d of S.deferred) d.at -= dt; for (const r of S.recent) r.t -= dt; if (S.flash) S.flash.t -= dt; this.tick(0); };
    this.tick = (dt) => {
      if (S.recording && (S.recT += ctx.clock.dt) > 1) {
        S.recT = 0; if (!S.mixer) sense(1, false);
        const t = +(ctx.clock.time - S.recording.t0).toFixed(2);
        S.recording.events.push({ t, listener: { position: [...cam.position], forward: cam.forward }, env: { ...S.env, frozen: 0 } });
      }
      if (S.deferred.length) {
        const now = ctx.clock.realTime;
        const due = S.deferred.filter((d) => d.at <= now);
        if (due.length) { S.deferred = S.deferred.filter((d) => d.at > now); for (const d of due) { if (d.flash) d.flash.done = true; play(d.name, d.o); } }
      }
      if (!S.mixer) return;
      if ((S.acc += dt) < 0.1) return;
      const step = S.acc; S.acc = 0;
      updateListener();
      const room = sense(step, false);
      // passing boats: the water team leaves their oars to us
      if ((S.oarT -= step) <= 0 && S.env.lake > 0.05 && !ctx.clock.frozen) {
        S.oarT = 1.7;
        const B = ctx.services.get('boats'), c = cam.position;
        const l = safe(() => B?.list?.(), null);
        if (Array.isArray(l)) {
          let n = 0;
          for (const b of l) { const p = b && b.speed > 0.8 && !b.boarded && vec(b); if (p && Math.hypot(p[0] - c[0], p[2] - c[2]) < 40) { derive('oars', { position: p, volume: 0.45, delay: n * 0.55, window: 2.5, reach: 60 }); if (++n > 1) break; } }
        }
      }
      const t = S.ac.currentTime;
      S.mixer.apply(S.env, t);
      S.mixer.incidentals(t);
      // mood hysteresis
      const want = pickMood(room);
      if (want !== S.autoMood) {
        S.moodHold += step;
        const urgent = S.forced && ctx.clock.realTime < S.forced.until;
        if (S.moodHold > (urgent ? 0 : S.params.sceneMood ? 1.5 : 6)) { S.autoMood = want; S.moodHold = 0; if (S.mood === 'auto') applyMood(false); }
      } else S.moodHold = 0;
      S.mixer.score.tick(t + 1.0, t);
    };

    ctx.services.provide('audio', api);
    if (!ctx.isCapture || ctx.params.has('ui') || ctx.params.has('mode')) {
      const pc = (k, label) => ctx.control(k, { type: 'range', label, min: 0, max: 1.5, step: 0.05, get: () => S.volume[k], set: (v) => api.setVolume(k, v) });
      ctx.control('mute', { type: 'toggle', label: '静音 Mute', get: () => S.muted, set: (v) => api.setMuted(v) });
      pc('master', '总音量 Master'); pc('music', '音乐 Music'); pc('ambience', '环境声 Ambience'); pc('sfx', '音效 Effects');
      ctx.control('mood', { type: 'select', label: '音乐情绪 Mood', options: ['auto', ...Object.keys(MOODS), 'silence'], get: () => S.mood, set: (v) => api.setMood(v) });
    }
  },
  update(dt, ctx) {
    const f = ctx.clock.frame;
    if (f === this.lastFrame) { if (dt > 0) this.flushSim(dt); return; }
    this.lastFrame = f;
    this.tick(ctx.clock.realDt);
  },
};
