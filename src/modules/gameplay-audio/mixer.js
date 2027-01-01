// The audio graph. Works identically on a live AudioContext and an OfflineAudioContext.
//
//  one-shots ─┬─ spatial ─► sfx ─┐
//  outdoor ───┴─► ext ─► muffle ─┼─► world ─► underwater LP ─► duck ─┐
//  indoor beds ─────────► amb ───┘        └─► reverbs ───────►       ├─► comp ─► master ─► out
//  score ─────────────────────────────────────────────► music ───────┤
//  ui ───────────────────────────────────────────────────────────────┘
import { clamp, lerp, smooth, rng } from './dsp.js';
import { SFX, resolveName } from './sfx.js';
import { impulse } from './beds.js';
import { Score, scoreSamples, normMood } from './music.js';
import { bank } from './bank.js';

export const DEFAULT_ENV = {
  wind: 0.3, gust: 0.4, altitude: 0, rain: 0, snow: 0, storm: 0, interior: 0, open: 0, underwater: 0, depth: 0,
  lake: 0, stream: 0, falls: 0, forest: 0, trees: 0, day: 1, night: 0, dawn: 0, summer: 0, spring: 0, winter: 0,
  room: null, roomSize: 0.3, crowd: 0, fire: 0, firePan: 0, rush: 0, drips: 0, clock: 0, feast: 0, magicRoom: 0, frozen: 0, lakePan: 0,
};

const irCache = new Map();
function ir(name, sr) {
  const k = name + sr;
  if (!irCache.has(k)) { const ch = impulse(name, sr), b = new AudioBuffer({ length: ch[0].length, numberOfChannels: 2, sampleRate: sr }); ch.forEach((c, i) => b.copyToChannel(c, i)); irCache.set(k, b); }
  return irCache.get(k);
}

export const CORE_BEDS = ['noise', 'rumble', 'hiss'];
export const ALL_BEDS = ['noise', 'rumble', 'hiss', 'leaves', 'lap', 'rain', 'room_stone', 'room_hall', 'fire', 'crowd', 'downpour', 'crickets', 'stream', 'falls', 'under', 'room_gryffindor', 'room_slytherin', 'room_ravenclaw', 'room_hufflepuff', 'room_dungeon'];
export const ROOM_VERB = { stone: 'hall', hall: 'hall', gryffindor: 'wood', hufflepuff: 'wood', slytherin: 'room', ravenclaw: 'hall', dungeon: 'hall', library: 'room' };

export class Mixer {
  constructor(ac, { offline = false, seed = 7, volume = {} } = {}) {
    this.ac = ac; this.offline = offline; this.R = rng(seed);
    this.listener = { pos: [0, 0, 0], fwd: [0, 0, -1], right: [1, 0, 0] };
    this.env = { ...DEFAULT_ENV };
    this.vol = { master: 0.9, music: 0.6, ambience: 0.8, sfx: 0.9, ...volume };
    this.nyq = Math.min(20000, ac.sampleRate * 0.45);
    this.trim = { master: 1, music: 0.8, ambience: 0.5, sfx: 0.7 };
    this.voices = []; this.last = new Map(); this.maxVoices = 28;
    this.layers = {}; this.timers = {}; this.played = 0; this.unknown = new Set();
    this.now = 0;

    const G = (v = 1, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const F = (type, f, q = 0.7, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, this.nyq); b.Q.value = q; if (to) b.connect(to); return b; };
    this.G = G; this.F = F;

    this.master = G(this.vol.master, ac.destination);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 3; comp.attack.value = 0.01; comp.release.value = 0.3;
    comp.connect(this.master);
    this.sum = G(1, comp);
    if (!offline) { this.analyser = ac.createAnalyser(); this.analyser.fftSize = 2048; this.master.connect(this.analyser); this.meter = new Float32Array(2048); }

    this.duck = G(1, this.sum);
    this.uwLP = F('lowpass', 20000, 0.5, this.duck);
    this.world = G(1, this.uwLP);
    this.sfx = G(this.vol.sfx * this.trim.sfx, this.world);
    this.amb = G(this.vol.ambience * this.trim.ambience, this.world);
    this.underBus = G(this.vol.ambience * this.trim.ambience, this.duck); // sounds that live under water bypass the muffle
    this.extLP = F('lowpass', 20000, 0.5); this.extG = G(1, this.amb); this.extLP.connect(this.extG);
    this.ext = G(1, this.extLP);
    this.extSfxLP = F('lowpass', 20000, 0.5); this.extSfxG = G(1, this.sfx); this.extSfxLP.connect(this.extSfxG);
    this.ui = G(0.6, this.sum);

    this.musicIn = G(1); this.musicLP = F('lowpass', 20000, 0.5); this.music = G(this.vol.music * this.trim.music, this.sum);
    this.musicIn.connect(this.musicLP); this.musicLP.connect(this.music);

    // reverbs
    this.verbIn = G(1); this.verbs = {};
    for (const k of ['hall', 'room', 'wood', 'outdoor']) {
      const send = G(k === 'outdoor' ? 1 : 0), cv = ac.createConvolver(); cv.buffer = ir(k, ac.sampleRate);
      const ret = G(0.9, this.world);
      this.verbIn.connect(send); send.connect(cv); cv.connect(ret);
      this.verbs[k] = { send, ret };
    }
    const mcv = ac.createConvolver(); mcv.buffer = ir('music', ac.sampleRate);
    this.musicVerb = G(1, mcv); mcv.connect(G(0.8, this.musicIn));

    this.score = new Score(ac, this.musicIn, this.musicVerb, (k) => bank.get(k === 'noise' ? 'bed:noise' : 'inst:' + k, true), { seed, offline });
    this.buildBeds();
  }

  // ------------------------------------------------------------ params
  set(param, v, tc = 0.3, t = this.now) {
    if (!isFinite(v)) return;
    if (this.snap) { param.cancelScheduledValues(t); param.setValueAtTime(v, t); param.value = v; return; }
    param.setTargetAtTime(v, t, tc);
  }
  setVolume(bus, v) {
    if (!(bus in this.vol)) return;
    this.vol[bus] = clamp(+v || 0, 0, 2);
    const t = this.ac.currentTime;
    const n = { master: [this.master], music: [this.music], ambience: [this.amb, this.underBus], sfx: [this.sfx] }[bus];
    for (const g of n) g.gain.setTargetAtTime(bus === 'master' && this.muted ? 0 : this.vol[bus] * this.trim[bus], t, 0.05);
  }
  setMuted(m) { this.muted = !!m; this.master.gain.setTargetAtTime(m ? 0 : this.vol.master, this.ac.currentTime, 0.08); }

  // ------------------------------------------------------------ beds
  layer(name, bed, dest, { type, f = 1000, q = 0.7, rate = 1, pan = false } = {}) {
    const g = this.G(0); let head = g, out = g;
    const L = { name, bed, g, rate, src: null, level: 0, filt: null, pan: null };
    if (type) { L.filt = this.F(type, f, q, g); head = L.filt; }
    if (pan && this.ac.createStereoPanner) { L.pan = this.ac.createStereoPanner(); g.connect(L.pan); out = L.pan; }
    out.connect(dest); L.head = head;
    this.layers[name] = L;
    return L;
  }
  startLayer(L, t) {
    if (L.src) return true;
    const b = bank.get('bed:' + L.bed, true); if (!b) return false;
    const s = this.ac.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = L.rate;
    s.connect(L.head); s.start(t, this.R() * b.duration); L.src = s;
    return true;
  }
  lvl(name, v, t, tc = 0.8) {
    const L = this.layers[name]; v = Math.max(0, v);
    if (v < 0.0005) v = 0;
    if (v > 0 && !this.startLayer(L, t)) return L;
    if (!L.src) return L;
    if (Math.abs(v - L.level) > 0.0005 || this.snap) { this.set(L.g.gain, v, tc, t); L.level = v; L.quiet = v === 0 ? t : 0; }
    // stop silent loops to save CPU
    if (!this.offline && v === 0 && L.quiet && t - L.quiet > 8) { try { L.src.stop(); L.src.disconnect(); } catch {} L.src = null; L.g.gain.cancelScheduledValues(t); L.g.gain.value = 0; }
    return L;
  }
  buildBeds() {
    const E = this.ext, A = this.amb;
    this.layer('windLow', 'rumble', E, { type: 'lowpass', f: 300 });
    this.layer('windMid', 'noise', E, { type: 'bandpass', f: 500, q: 0.8 });
    this.layer('windHigh', 'noise', E, { type: 'bandpass', f: 1400, q: 2.5, rate: 0.83 });
    this.layer('whistle', 'noise', E, { type: 'bandpass', f: 700, q: 14, rate: 1.13 });
    this.layer('leaves', 'leaves', E);
    this.layer('rain', 'rain', E);
    this.layer('pour', 'downpour', E);
    this.layer('rainGlass', 'rain', A, { type: 'bandpass', f: 1800, q: 0.6, rate: 0.8 });
    this.layer('lap', 'lap', E, { pan: true });
    this.layer('stream', 'stream', E);
    this.layer('falls', 'falls', E, { type: 'lowpass', f: 2000 });
    this.layer('crickets', 'crickets', E);
    this.layer('rush', 'noise', A, { type: 'bandpass', f: 600, q: 0.6, rate: 1.21 });
    this.layer('rushLow', 'rumble', A, { type: 'lowpass', f: 220, rate: 1.3 });
    this.layer('fire', 'fire', A, { pan: true });
    this.layer('crowd', 'crowd', A, { type: 'lowpass', f: 2400 });
    this.layer('crowdFar', 'crowd', A, { type: 'lowpass', f: 900, rate: 0.93 });
    this.layer('under', 'under', this.underBus);
    for (const r of ['stone', 'hall', 'gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff', 'dungeon']) this.layer('room_' + r, 'room_' + r, A);
    // crowd also feeds the room
    const cs = this.G(0.5, this.verbIn); this.layers.crowd.g.connect(cs); this.layers.crowdFar.g.connect(cs);
  }

  /** Push environment state into the graph at time t. */
  apply(env, t, snap = false) {
    Object.assign(this.env, env);
    const e = this.env; this.now = t; this.snap = snap;
    const inside = clamp(e.interior, 0, 1), open = clamp(e.open, 0, 1);
    const seal = inside * (1 - open * 0.75);

    // enclosure & water filtering
    const N = this.nyq, cut = N * Math.pow(380 / N, seal);
    this.set(this.extLP.frequency, cut, 0.35, t); this.set(this.extG.gain, lerp(1, 0.32, seal), 0.35, t);
    this.set(this.extSfxLP.frequency, N * Math.pow(700 / N, seal), 0.35, t); this.set(this.extSfxG.gain, lerp(1, 0.55, seal), 0.35, t);
    const uw = clamp(e.underwater, 0, 1);
    this.set(this.uwLP.frequency, uw > 0.5 ? lerp(520, 260, clamp(e.depth / 30, 0, 1)) : e.frozen ? 1400 : N, uw > 0.5 ? 0.06 : 0.12, t);
    this.set(this.musicLP.frequency, uw > 0.5 ? 1800 : N, 0.2, t);
    this.set(this.duck.gain, e.frozen ? 0.12 : 1, e.frozen ? 0.15 : 0.5, t);

    const verb = uw > 0.5 ? 'hall' : inside > 0.5 ? ROOM_VERB[e.room] || 'room' : 'outdoor';
    if (verb !== this.verb || snap) { this.verb = verb; for (const k in this.verbs) this.set(this.verbs[k].send.gain, k === verb ? 1 : 0, 0.25, t); }

    // wind: slow gusts from layered sines so it is deterministic offline too
    const gust = 0.5 + 0.28 * Math.sin(t * 0.31) + 0.16 * Math.sin(t * 0.83 + 1.3) + 0.1 * Math.sin(t * 1.9 + 4.1);
    const alt = clamp(e.altitude / 250, 0, 1);
    const w = clamp(e.wind * 0.75 + alt * 0.45 + 0.08, 0, 1.8) * (1 - e.gust * 0.45 + e.gust * 0.9 * gust);
    const shelter = 1 - e.forest * 0.35;
    this.lvl('windLow', 0.08 + 0.22 * w * w + 0.08 * alt, t, 0.6);
    this.set(this.layers.windLow.filt.frequency, 160 + 260 * w, 0.5, t);
    this.lvl('windMid', (0.05 + 0.42 * Math.pow(w, 1.4)) * shelter, t, 0.5);
    this.set(this.layers.windMid.filt.frequency, 280 + 520 * w + 200 * gust, 0.5, t);
    this.lvl('windHigh', 0.22 * smooth(0.35, 1.4, w) + alt * 0.06, t, 0.5);
    this.set(this.layers.windHigh.filt.frequency, 900 + 1300 * w * (0.7 + 0.5 * gust), 0.6, t);
    this.lvl('whistle', 0.9 * smooth(0.7, 1.6, w) * (0.4 + gust) + (inside > 0.5 ? 0.5 * smooth(0.5, 1.4, w) : 0), t, 0.7);
    this.set(this.layers.whistle.filt.frequency, 420 + 500 * gust + 200 * w, 0.8, t);

    const ground = 1 - smooth(30, 140, e.altitude);
    this.lvl('leaves', e.trees * ground * (0.12 + 0.75 * Math.min(1.2, w)) * (1 - e.winter * 0.7), t);
    this.lvl('rain', 0.6 * smooth(0, 0.6, e.rain) * (0.5 + 0.5 * ground), t, 1.2);
    this.lvl('pour', 0.5 * smooth(0.35, 1, e.rain), t, 1.2);
    this.lvl('rainGlass', inside * (1 - open) * 0.16 * smooth(0.05, 0.8, e.rain) * (e.room === 'slytherin' || e.room === 'dungeon' ? 0 : 1), t, 1.2);
    const lap = this.lvl('lap', e.lake * (0.4 + 0.3 * Math.min(1, w)) * (1 - uw), t);
    if (lap.pan) this.set(lap.pan.pan, clamp(e.lakePan, -0.7, 0.7), 0.3, t);
    this.lvl('stream', e.stream * 0.5, t);
    this.lvl('falls', e.falls * 0.75, t);
    this.set(this.layers.falls.filt.frequency, 500 + 5000 * e.falls * e.falls, 0.5, t);
    const fair = 1 - smooth(0.1, 0.5, e.rain + e.snow);
    this.lvl('crickets', 0.32 * e.summer * smooth(0.4, 0.9, e.night) * fair * ground * (1 - smooth(0.8, 1.4, w)), t, 1.5);

    const r = clamp(e.rush, 0, 1.2);
    this.lvl('rush', 0.75 * Math.pow(r, 1.3), t, 0.15);
    this.set(this.layers.rush.filt.frequency, 300 + 1500 * r, 0.15, t);
    this.lvl('rushLow', 0.6 * r * r, t, 0.2);

    const fire = this.lvl('fire', e.fire * 0.6, t, 0.4);
    if (fire.pan) this.set(fire.pan.pan, clamp(e.firePan, -0.8, 0.8), 0.2, t);
    const c = clamp(e.crowd, 0, 1);
    this.lvl('crowd', 0.3 * Math.pow(c, 0.8), t, 1.0);
    this.lvl('crowdFar', 0.25 * smooth(0.25, 1, c), t, 1.5);
    this.set(this.layers.crowd.filt.frequency, inside > 0.5 ? 2600 : 1800, 0.5, t);
    this.lvl('under', uw * 0.4, t, 0.15);

    const room = e.room === 'library' ? 'stone' : e.room;
    for (const k of ['stone', 'hall', 'gryffindor', 'slytherin', 'ravenclaw', 'hufflepuff', 'dungeon']) {
      const base = { stone: 0.16, hall: 0.26, gryffindor: 0.2, slytherin: 0.3, ravenclaw: 0.24, hufflepuff: 0.22, dungeon: 0.26 }[k];
      this.lvl('room_' + k, room === k ? inside * base * (0.7 + 0.5 * e.roomSize) : 0, t, 0.7);
    }
    this.snap = false;
  }

  // ------------------------------------------------------------ incidental ambience
  every(key, t, lo, hi, fn) {
    let n = this.timers[key];
    if (n === undefined || n < t - 5) { this.timers[key] = t + this.R.r(lo * 0.2, hi * 0.6); return; }
    if (t >= n) { this.timers[key] = t + this.R.r(lo, hi); fn(); }
  }
  around(d0, d1, up = 0) { const a = this.R() * 6.283, d = this.R.r(d0, d1), p = this.listener.pos; return [p[0] + Math.cos(a) * d, p[1] + up + this.R.r(-1, 3), p[2] + Math.sin(a) * d]; }
  incidentals(t) {
    const e = this.env, R = this.R;
    if (e.frozen) return;
    const out = e.underwater > 0.5 ? 0 : 1;
    const fair = 1 - smooth(0.15, 0.6, e.rain + e.snow + e.storm);
    const low = 1 - smooth(40, 160, e.altitude);
    const birds = out * smooth(0.2, 0.7, e.day) * fair * low * (0.25 + 0.75 * Math.max(e.trees, e.forest)) * (1 - e.winter * 0.75) * (1 + e.dawn * 0.8 + e.spring * 0.4) * (1 - e.lake * 0.5);
    if (birds > 0.05) this.every('bird', t, 0.5 / birds, 3.2 / birds, () => {
      const pool = e.winter > 0.5 ? ['warble', 'chirp', 'caw'] : ['fluting', 'fluting', 'trill', 'twonote', 'warble', 'warble', 'chirp', 'coo'];
      if (e.spring > 0.5) pool.push('cuckoo');
      if (e.forest > 0.5) pool.push('coo', 'caw');
      this.play('bird_' + R.pick(pool), { position: this.around(15, 70, 8), volume: R.r(0.5, 1) * Math.min(1, birds + 0.3), when: t, outdoor: true });
    });
    const owls = out * smooth(0.5, 1, e.night) * fair * low;
    if (owls > 0.3 && e.interior < 0.5) this.every('owl', t, 18, 50, () => this.play('owl', { position: this.around(50, 140, 15), volume: 0.7, when: t, outdoor: true }));
    if (e.interior < 0.5 && e.day > 0.5 && e.altitude > 60 && fair > 0.5) this.every('caw', t, 20, 50, () => this.play('bird_caw', { position: this.around(60, 120, -10), when: t, outdoor: true }));
    if (e.drips > 0) this.every('drip', t, 0.8 / e.drips, 4 / e.drips, () => this.play('drip', { position: this.around(3, 12), volume: R.r(0.4, 1), when: t }));
    if (e.clock > 0) this.every('tick', t, 1, 1, () => { this.tk = !this.tk; this.play('tick', { variant: this.tk ? 1 : 0, volume: e.clock, when: t, rate: 1 }); });
    if (e.crowd > 0.15) {
      this.every('chat', t, 1.5 / e.crowd, 5 / e.crowd, () => this.play('chatter', { position: this.around(5, 16), volume: 0.5, when: t }));
      if (e.feast > 0) this.every('clink', t, 0.15, 1.4 / Math.max(0.2, e.crowd), () => this.play('clink', { position: this.around(3, 18, -0.5), volume: R.r(0.4, 1), when: t }));
    }
    if (e.interior > 0.5 && (e.room === 'gryffindor' || e.room === 'hufflepuff' || e.room === 'library')) this.every('creak', t, 9, 25, () => this.play(e.room === 'library' ? 'page' : 'creak', { position: this.around(3, 9), volume: 0.7, when: t }));
    if (e.interior > 0.5 && e.room === 'ravenclaw' || e.magicRoom > 0) this.every('glint', t, 10, 24, () => this.play('magic_chime', { position: this.around(6, 14, 4), volume: 0.18, when: t }));
    if (e.interior > 0.5 && e.room === 'slytherin') this.every('deep', t, 6, 16, () => this.play('bubbles', { position: this.around(6, 14, 1), volume: 0.35, rate: 0.6, when: t }));
    if (e.underwater > 0.5) this.every('bub', t, 2.5, 8, () => this.play('bubbles', { position: this.around(1, 6), volume: 0.6, when: t }));
  }

  // ------------------------------------------------------------ one-shots
  spatialize(pos, def) {
    const L = this.listener, dx = pos[0] - L.pos[0], dy = pos[1] - L.pos[1], dz = pos[2] - L.pos[2];
    const d = Math.hypot(dx, dy, dz);
    if (d > def.max) return null;
    const att = (def.ref / (def.ref + Math.max(0, d - def.ref))) * (1 - smooth(def.max * 0.7, def.max, d));
    const inv = d > 1e-3 ? 1 / d : 0;
    const side = (dx * L.right[0] + dy * L.right[1] + dz * L.right[2]) * inv, front = (dx * L.fwd[0] + dy * L.fwd[1] + dz * L.fwd[2]) * inv;
    const near = smooth(0, 1.5, d);
    // air absorption, scaled to the sound's natural reach
    const rel = d / def.ref;
    let lp = clamp(20000 / (1 + rel * 0.35), 500, 20000);
    if (front < 0) lp *= 1 + front * 0.35 * near;
    return { d, gain: att * (front < 0 ? 1 + front * 0.15 : 1), pan: side * 0.85 * near, lp, wet: clamp(0.6 + rel * 0.12, 0.6, 2.2) };
  }

  /**
   * play(name, {position, volume, rate, delay, when, variant, pan, reverb, priority})
   * Returns a handle or null.
   */
  play(nameIn, o = {}) {
    const name = resolveName(nameIn);
    if (!name) { if (this.unknown.size < 200) this.unknown.add(String(nameIn)); return null; }
    const def = SFX[name], ac = this.ac;
    const t = Math.max(ac.currentTime, (o.when ?? ac.currentTime) + (o.delay || 0));
    const vol = (o.volume ?? 1) * def.vol;
    if (!(vol > 0.001)) return null;
    const pos = o.position && isFinite(o.position[0]) && isFinite(o.position[1]) && isFinite(o.position[2]) ? o.position : null;
    const sp = pos ? this.spatialize(pos, def) : { d: 0, gain: 1, pan: o.pan || 0, lp: 20000, wet: 1 };
    if (!sp || sp.gain * vol < 0.004) return null;

    if (!this.offline) {
      const gap = def.gap ?? 0.05, lk = name, prev = this.last.get(lk);
      if (prev !== undefined && Math.abs(t - prev) < gap) return null;
      this.voices = this.voices.filter((v) => v.end > ac.currentTime);
      const prio = (o.priority ?? def.prio ?? 1) + sp.gain * vol;
      if (this.voices.length >= this.maxVoices) {
        let w = 0; for (let i = 1; i < this.voices.length; i++) if (this.voices[i].prio < this.voices[w].prio) w = i;
        if (this.voices[w].prio > prio) return null;
        this.voices[w].stop(0.05); this.voices.splice(w, 1);
      }
      this.last.set(lk, t);
      o = { ...o, _prio: prio };
    }

    let v = o.variant ?? Math.floor(this.R() * def.n);
    if (name === 'thunder' && o.variant === undefined) v = sp.d < 900 && pos ? 0 : sp.d < 2200 ? 1 : 2;
    v = ((v % def.n) + def.n) % def.n;
    let b = bank.peek(`sfx:${name}:${v}`);
    if (b === undefined) {
      // use any ready variant now; otherwise start late if it arrives soon
      for (let k = 0; k < def.n && !b; k++) if (name !== 'thunder') b = bank.peek(`sfx:${name}:${k}`) || undefined;
      const p = bank.load(`sfx:${name}:${v}`, true);
      if (!b) {
        const asked = ac.currentTime, h = { pending: true, stop() { this.cancelled = true; } };
        p.then((bb) => { if (bb && !h.cancelled && ac.currentTime - asked < (def.prio >= 2 ? 2.5 : 0.6)) Object.assign(h, this.play(name, { ...o, variant: v, when: Math.max(t, ac.currentTime), delay: 0, _late: true }) || {}); });
        this.last.delete(name);
        return h;
      }
    }
    if (!b) return null;

    const src = ac.createBufferSource(); src.buffer = b;
    const rate = (o.rate ?? o.pitch ?? 1) * (def.n > 1 && o.rate === undefined ? this.R.r(0.95, 1.05) : 1);
    src.playbackRate.value = clamp(rate, 0.25, 4);
    let node = src;
    const g = this.G(vol * sp.gain * (o.self ? 0.8 : 1) * (def.under ? 1.4 : 1));
    node.connect(g); node = g;
    const lp = o.lowpass ? Math.min(o.lowpass, sp.lp) : sp.lp;
    if (lp < Math.min(16000, this.nyq)) { const f = this.F('lowpass', lp, 0.5); node.connect(f); node = f; }
    const dry = node;
    if (Math.abs(sp.pan) > 0.01 && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(sp.pan, -1, 1); node.connect(p); node = p; }
    const dest = def.ui || o.ui ? this.ui : def.under ? this.underBus : (o.outdoor || def.outdoor) ? this.extSfxLP : this.sfx;
    node.connect(dest);
    const send = (o.reverb ?? def.verb ?? 0.2) * sp.wet * (this.env.interior > 0.5 ? 1.3 : 0.8);
    let sg = null;
    if (send > 0.01 && dest !== this.ui) { sg = this.G(send * (dest === this.extSfxLP ? 1 - this.env.interior * 0.7 : 1), this.verbIn); dry.connect(sg); }
    src.start(t);
    const h = {
      name, end: t + b.duration / rate, prio: o._prio ?? 1, src,
      stop: (f = 0.1) => { const n = ac.currentTime; try { g.gain.cancelScheduledValues(n); g.gain.setTargetAtTime(0, n, f / 3); src.stop(n + f * 1.5); } catch {} h.end = n; },
      setVolume: (x) => g.gain.setTargetAtTime(Math.max(0, x) * def.vol * sp.gain, ac.currentTime, 0.05),
    };
    if (!this.offline) { this.voices.push(h); src.onended = () => { try { node.disconnect(); sg?.disconnect(); } catch {} }; }
    this.played++;
    return h;
  }

  setMood(m, t = this.ac.currentTime, o) { const k = normMood(m); if (!k || k === 'auto') return false; this.score.setMood(k, t, o); return true; }

  levels() {
    if (!this.analyser) return null;
    this.analyser.getFloatTimeDomainData(this.meter);
    let s = 0, p = 0; for (const x of this.meter) { s += x * x; p = Math.max(p, Math.abs(x)); }
    return { rms: Math.sqrt(s / this.meter.length), peak: p };
  }
}

export function keysFor({ names = [], beds = ALL_BEDS, music = true } = {}) {
  const k = beds.map((b) => 'bed:' + b);
  for (const n of names) { const r = resolveName(n); if (r) for (let v = 0; v < SFX[r].n; v++) k.push(`sfx:${r}:${v}`); }
  if (music) for (const s of scoreSamples()) k.push('inst:' + s);
  return k;
}
