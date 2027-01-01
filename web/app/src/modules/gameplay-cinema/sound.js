// Sound direction. Live: drives the audio service through cinematic:cue and audio:play.
// Offline: keeps a log on the film's own clock that audio.renderOffline can turn into a soundtrack.
import { clamp, smooth, dist } from './curve.js';

const fam = (k) => (k.startsWith('door_') ? 'door' : k.startsWith('stair_') ? 'stair' : k === 'wings' || k === 'owl' ? 'owl' : k === 'cheer' || k === 'crowd' ? 'crowd' : /^(magic_|lumos|ignite|book_fly|whoosh)/.test(k) ? 'magic' : k);
const REACH = { bell: 4000, thunder: 9000, train_whistle: 2500, squid: 600, stair_move: 120, stair_grind: 120, crowd: 120, cheer: 160 };

export function createSound(D) {
  const { ctx, S } = D, cam = ctx.camera, W = ctx.world, P = ctx.plan, T = ctx.terrain;
  let log = null, mood = null, savedMood = 'auto', muted = false, envT = -1, recent = [], envOver = null, rush = 0;
  const now = () => D.time();
  const A = () => S.get('audio');

  function record(e) { if (log && !muted) log.events.push(e); }
  function dup(name, t, win = 0.5) { const f = fam(name); return recent.some((r) => r.f === f && Math.abs(r.t - t) < win); }
  function push(name, o = {}) {
    if (!log || muted) return;
    const t = +(now() + (o.delay || 0)).toFixed(3);
    if (dup(name, t, o.window ?? (name === 'thunder' ? 5 : 0.4))) return;
    recent.push({ f: fam(name), t }); if (recent.length > 40) recent.shift();
    const e = { t, name };
    if (o.position) e.position = [+o.position[0].toFixed(1), +o.position[1].toFixed(1), +o.position[2].toFixed(1)];
    for (const k of ['volume', 'rate', 'pan', 'reverb', 'variant']) if (o[k] !== undefined) e[k] = o[k];
    record(e);
  }

  const api = {
    begin(record) {
      savedMood = S.prop('audio', 'moodSetting') || 'auto';
      mood = null; recent = []; envT = -1; envOver = null; rush = 0; muted = false;
      log = record ? { events: [], mood: null, ambience: null, listener: null } : null;
    },
    end() {
      if (mood && A()) S.call('audio', 'setMood', savedMood);
      if (A()) { if (envOver) S.call('audio', 'setEnvironment', null); if (rush) S.call('audio', 'setParam', 'rush', 0); }
      mood = null; envOver = null; rush = 0;
      const l = log; log = null; return l;
    },
    get log() { return log; },
    mute(m) { muted = m; },
    /** Explicit one-shot. */
    play(name, o = {}) {
      if (typeof o === 'number') o = { volume: o };
      if (muted) return;
      if (log) push(name, { window: 0.05, ...o });
      else if (!D.offline) ctx.events.emit('audio:play', { name, ...o, source: 'cinematic' });
    },
    /** A sound the audio service normally infers from a world event. Logged offline; played live only with o.live. */
    derive(name, o = {}) {
      if (muted) return;
      if (log) { const q = { ...o }; if (q.position && dist(q.position, cam.position) > (REACH[name] || 150)) return; if (name === 'thunder' || name === 'bell') delete q.position; push(name, q); }
      else if (o.live && !D.offline) { const { live, window, ...rest } = o; ctx.events.emit('audio:play', { name, ...rest }); }
    },
    mood(m, o = {}) {
      if (!m || m === mood) return;
      mood = m;
      if (log) { if (now() < 0.05 || (!log.mood && muted)) log.mood = m; else log.events.push({ t: +now().toFixed(3), mood: m, immediate: o.immediate ?? m === 'reveal' }); }
      else if (!D.offline && A()) S.call('audio', 'setMood', m, { immediate: o.immediate ?? m === 'reveal' });
    },
    get current() { return mood; },
    env(o) {
      envOver = o || null;
      if (!log && !D.offline && A()) { S.call('audio', 'setEnvironment', null); if (o) S.call('audio', 'setEnvironment', o); }
      envT = -1;
    },
    rush(v) { rush = v; if (!log && !D.offline && A()) S.call('audio', 'setParam', 'rush', v); },
    /** Capture world sounds other teams emit while we record. */
    heard(e) {
      if (!log || muted || !e) return;
      const name = typeof e === 'string' ? e : e.name || e.sound; if (!name) return;
      if (e.source === 'npc' || /^footstep|^chatter|^clink/.test(name)) return;
      const p = e.position && e.position.length >= 3 ? e.position : null;
      if (p && dist(p, cam.position) > (REACH[name] || 70)) return;
      push(name, { position: name === 'thunder' || name === 'bell' ? undefined : p, volume: e.volume, rate: e.rate, window: name === 'thunder' ? 5 : 0.8 });
    },
    sample(force) {
      if (!log || muted) return;
      const t = now();
      if (!force && envT >= 0 && t - envT < 0.5) return;
      envT = t;
      const listener = { position: cam.position.map((v) => +v.toFixed(1)), forward: cam.forward.map((v) => +v.toFixed(3)) };
      const env = sense();
      if (!log.ambience) { log.ambience = env; log.listener = listener; }
      else log.events.push({ t: +t.toFixed(2), listener, env });
    },
    finish(l, duration, extra = {}) {
      if (!l) return null;
      return { duration, mood: l.mood || 'exploration', ambience: l.ambience, listener: l.listener, events: l.events.filter((e) => e.t < duration).sort((a, b) => a.t - b.t), seed: 7, normalize: 0.89, fadeIn: 0.3, fadeOut: Math.min(2, duration * 0.1), ...extra };
    },
  };

  // Ambience description in the mixer's vocabulary, sampled on the film clock.
  function sense() {
    const p = cam.position, w = W.weather, room = P.roomAt(p[0], p[1], p[2]);
    const inside = room && !room.outdoor ? room : null;
    const g = T.heightFast(p[0], p[2]);
    let wet = 0, trees = 0, forest = 0;
    for (let i = 0; i < 9; i++) { const a = i * 0.785, r = i ? 40 : 0, x = p[0] + Math.cos(a) * r, z = p[2] + Math.sin(a) * r, h = T.heightFast(x, z); if (h < -0.2) wet++; else { const f = T.forestAt(x, z); forest += f; trees += Math.max(f, T.woodsAt(x, z, h)); } }
    let tone = null;
    if (inside) { const id = inside.id; tone = inside.house || ['gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff'].find((h) => id.startsWith(h)) || (inside.floor <= -2 ? 'dungeon' : inside.kind === 'library' ? 'library' : inside.kind === 'hall' || inside.kind === 'stairwell' || inside.height > 14 ? 'hall' : id === 'hero_study' ? 'gryffindor' : 'stone'); }
    const crowd = clamp(+S.call('npcs', 'density', p, 22) || 0, 0, 1);
    const under = !inside && p[1] < 0 && g < 0;
    const r2 = (v) => Math.round(v * 100) / 100;
    const e = {
      wind: r2(clamp(W.wind.strength, 0, 2.2)), gust: r2(W.wind.gust), rain: r2(w.rain), snow: r2(w.snowfall), storm: r2(w.storm),
      altitude: Math.round(inside ? Math.max(0, (inside.floor || 0) * 3) : Math.max(0, p[1] - Math.max(g, 0))),
      interior: inside ? 1 : 0, open: 0, underwater: under ? 1 : 0, depth: under ? -p[1] : 0,
      lake: r2(clamp((wet / 9) * 1.8, 0, 1) * (1 - smooth(4, 60, p[1]))), forest: r2(forest / 9), trees: r2(clamp((trees / 9) * 1.5, 0, 1)),
      day: r2(W.daylight), night: r2(W.night), dawn: W.hour < 12 ? r2(1 - smooth(0, 0.25, Math.abs(W.sunDir[1] - 0.08))) : 0,
      spring: r2(W.seasonW[0]), summer: r2(clamp(W.seasonW[1] + W.seasonW[0] * 0.15 + W.seasonW[2] * 0.2 - 0.1, 0, 1)), winter: r2(W.seasonW[3]),
      crowd: r2(crowd), rush: r2(rush), frozen: 0, feast: inside?.id === 'great_hall' ? 1 : 0,
      fire: inside && (inside.house || inside.id === 'hero_study' || inside.tags?.includes('fireplace')) ? 0.55 : 0,
      roomSize: inside ? r2(clamp(Math.log10((inside.area || 50) * (inside.height || 5)) / 2 - 1.2, 0, 1)) : 0.4,
    };
    if (tone) e.room = tone;
    return envOver ? { ...e, ...envOver } : e;
  }
  return api;
}
