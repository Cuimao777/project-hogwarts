// Playback of the score and sound design. One graph and one scheduler serve both
// the live AudioContext and the OfflineAudioContext used to score recordings.
import { SR, INSTR, impulse } from './synth.js';
import { bake } from './bake.js';
import { compose, BEDMIX } from './score.js';
import { AT, DURATION, SEG } from './timeline.js';

const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };

// ---------------------------------------------------------------- bank
let EVENTS = null;
const events = () => (EVENTS ||= compose());
const BANK = new Map();
let baking = null, borrowed = null;

function rootOf(inst, m) { let best = INSTR[inst].roots[0]; for (const r of INSTR[inst].roots) if (Math.abs(r - m) < Math.abs(best - m)) best = r; return best; }
function keyOf(e) { return e.sfx ? `s:${e.sfx}:${e.v || 0}` : `i:${e.inst}:${rootOf(e.inst, e.m)}`; }
function toBuffer(ch, sr = SR) { const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: sr }); ch.forEach((c, i) => b.copyToChannel(c, i)); return b; }

/** Keys in order of first use. */
function wanted() {
  const first = new Map();
  const want = (k, t) => { if (!first.has(k) || first.get(k) > t) first.set(k, t); };
  for (const [n, b] of Object.entries(BEDMIX)) { let t = 0; while (t < DURATION && b.f(t) <= 0.001) t += 0.5; want('b:' + n, t); }
  want('s:knock:0', 10); want('s:knock:1', 10); want('s:step:0', 20); want('s:step:1', 20); want('s:chair:0', 20);
  for (const e of events()) want(keyOf(e), e.t);
  return [...first.entries()].sort((a, b) => a[1] - b[1]);
}

function bakeAll(onEach) {
  if (baking) { if (onEach) baking.subs.add(onEach); return baking.p; }
  const keys = wanted().map((k) => k[0]);
  const subs = new Set(onEach ? [onEach] : []);
  const put = (k, ch) => { BANK.set(k, toBuffer(ch)); for (const s of subs) s(k); };
  const onMain = async () => {
    let t0 = performance.now();
    for (const k of keys) {
      if (BANK.has(k)) continue;
      put(k, bake(k));
      if (performance.now() - t0 > 12) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
    }
  };
  const inWorker = () => new Promise((res, rej) => {
    const w = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' });
    // install finished samples a few at a time so a burst never stalls a frame
    const Q = []; let done = false, timer = 0;
    const pump = () => {
      timer = 0; const t0 = performance.now();
      while (Q.length && performance.now() - t0 < 3) { const d = Q.shift(); put(d.key, d.ch); }
      if (Q.length) timer = setTimeout(pump, 8); else if (done) res();
    };
    w.onmessage = (e) => { if (e.data.done) { w.terminate(); done = true; } else Q.push(e.data); if (!timer) pump(); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); rej(e); };
    w.postMessage(keys);
  });
  baking = { subs, p: inWorker().catch(onMain).then(() => subs.clear()) };
  return baking.p;
}

/** Borrow the world's own owl voice, baked once so live and offline agree. */
function borrow(ctx) {
  return (borrowed ||= (async () => {
    const au = safe(() => ctx.services.get('audio'), null);
    if (!au?.renderOffline || !safe(() => au.has?.('owl'), false)) return;
    try {
      const r = await au.renderOffline({ duration: 4, events: [{ t: 0, name: 'owl', volume: 1, reverb: 0 }], mood: 'silence', sampleRate: SR, format: 'pcm', fadeIn: 0, fadeOut: 0.3, seed: 3 });
      const [a, b] = r.channels; let pk = 0, end = 0;
      const m = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) { m[i] = (a[i] + b[i]) * 0.5; pk = Math.max(pk, Math.abs(m[i])); }
      if (pk < 1e-4) return;
      for (let i = 0; i < m.length; i++) { m[i] *= 0.7 / pk; if (Math.abs(m[i]) > 0.004) end = i; }
      BANK.set('x:owl', toBuffer([m.slice(0, Math.min(m.length, end + 800))], r.sampleRate || SR));
    } catch {}
  })());
}

// ---------------------------------------------------------------- graph
const TRIM = { piano: 0.55, harp: 0.6, glass: 0.7, str: 1.25, horn: 0.9, choir: 1.2, air: 0.8, timp: 0.8 };
const SEND = { piano: 0.55, harp: 0.6, glass: 1.0, str: 0.6, horn: 0.6, choir: 0.9, air: 0.8, timp: 0.5 };
const BUS = { master: 1.0, music: 1.0, amb: 0.8, sfx: 0.6 };

const IR = new Map();
function ir(sec, sr, o) { const k = sec + ':' + sr; if (!IR.has(k)) IR.set(k, toBuffer(impulse(sec, sr, o), sr)); return IR.get(k); }

class Graph {
  constructor(ac, dest, { offline = false, stems } = {}) {
    this.ac = ac; this.offline = offline; this.voices = new Set(); this.beds = {}; this.played = 0;
    const G = (this.G = (v = 1, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; });
    const F = (type, f, q = 0.7, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ac.sampleRate * 0.45); b.Q.value = q; if (to) b.connect(to); return b; };
    this.master = G(BUS.master, dest);
    this.fade = G(1, this.master);
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.4;
    comp.connect(this.fade);
    this.sum = G(1, F('highpass', 36, 0.7, comp));
    const on = (s) => (!stems || stems.includes(s) ? 1 : 0);
    this.user = { music: 1, amb: 1, sfx: 1 }; this.stem = { music: on('music'), amb: on('ambience'), sfx: on('sfx') };
    this.bus = {};
    for (const b of ['music', 'amb', 'sfx']) this.bus[b] = G(BUS[b] * this.stem[b], this.sum);
    // hall for the score, a small room for close foley
    const hall = ac.createConvolver(); hall.buffer = ir(4.2, ac.sampleRate, { damp: 0.6, pre: 0.03, seed: 2 });
    this.hall = G(1, F('highpass', 180, 0.7, hall)); hall.connect(G(0.9, this.bus.music));
    const room = ac.createConvolver(); room.buffer = ir(0.7, ac.sampleRate, { damp: 0.8, pre: 0.005, seed: 5 });
    this.room = G(1, room); room.connect(G(0.8, this.bus.sfx));
    const open = ac.createConvolver(); open.buffer = ir(2.6, ac.sampleRate, { damp: 0.7, pre: 0.04, seed: 9 });
    this.open = G(1, F('highpass', 150, 0.7, open)); open.connect(G(0.9, this.bus.sfx));
    // per-instrument sends
    this.inst = {};
    for (const k of Object.keys(INSTR)) {
      const g = G(TRIM[k], this.bus.music); g.connect(G(SEND[k], this.hall));
      this.inst[k] = k === 'str' ? F('lowpass', 5200, 0.5, g) : k === 'piano' ? F('lowpass', 4500, 0.5, g) : g;
    }
    this.sends = new Map();
  }
  setUser(b, v) { if (this.user[b] === v) return; this.user[b] = v; this.bus[b].gain.setTargetAtTime(BUS[b] * this.stem[b] * v, this.ac.currentTime, 0.05); }

  sendFor(kind, amt) {
    const q = Math.round(amt * 10) / 10; if (q <= 0) return null;
    const k = kind + q; if (!this.sends.has(k)) this.sends.set(k, this.G(q, this[kind]));
    return this.sends.get(k);
  }

  /** Start one event at context time `when`, `skip` seconds into it. */
  play(e, when, skip = 0) {
    const ac = this.ac;
    let buf = e.ext && BANK.get('x:' + e.ext), rate = e.rate || 1;
    if (!buf) { const k = keyOf(e); buf = BANK.get(k); if (!buf) return; }
    const I = e.inst ? INSTR[e.inst] : null;
    if (I) rate *= Math.pow(2, (e.m - rootOf(e.inst, e.m)) / 12);
    let len, att = 0, rel = 0;
    if (I?.loop) { att = Math.min(e.att ?? 0.3, e.dur * 0.9); rel = e.rel ?? 0.8; len = e.dur + rel; }
    else len = buf.duration / rate;
    if (skip >= len - 0.05) return;
    if (!I?.loop && skip > 0.25 && !e.sfx) return;
    const src = ac.createBufferSource(); src.buffer = buf; src.playbackRate.value = rate;
    const g = ac.createGain(), v = e.vel;
    let off = 0;
    if (I?.loop) {
      src.loop = true; off = ((e.m * 0.731 + e.t * 1.37) % buf.duration);
      const env = (x) => (x < att ? v * (x / att) ** 1.5 : x < e.dur ? v : v * Math.max(0, 1 - (x - e.dur) / rel) ** 2);
      const n = 24, span = len - skip, curve = new Float32Array(n + 1);
      if (skip <= 0 && att < e.dur) {
        g.gain.setValueAtTime(0, when);
        g.gain.linearRampToValueAtTime(v * 0.35, when + att * 0.5);
        g.gain.linearRampToValueAtTime(v, when + att);
        g.gain.setValueAtTime(v, when + e.dur);
        g.gain.linearRampToValueAtTime(v * 0.3, when + e.dur + rel * 0.45);
        g.gain.linearRampToValueAtTime(0, when + len);
      } else {
        for (let i = 0; i <= n; i++) curve[i] = env(skip + (span * i) / n);
        curve[0] = 0; curve[n] = 0;
        g.gain.setValueCurveAtTime(curve, when, span);
      }
    } else {
      off = skip * rate;
      if (skip > 0.02) { g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(v, when + 0.05); } else g.gain.value = v;
    }
    src.connect(g);
    let out = g;
    if (e.pan && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, e.pan)); g.connect(p); out = p; }
    if (I) out.connect(this.inst[e.inst]);
    else if (e.music) { out.connect(this.bus.music); const s = this.sendFor('hall', e.verb || 0.5); if (s) out.connect(s); }
    else {
      out.connect(this.bus.sfx);
      const inside = (e.t ?? 0) < AT.unmake.t0 + 4;
      const s = this.sendFor(inside ? 'room' : 'open', e.verb ?? (inside ? 0.2 : 0.2)); if (s) out.connect(s);
    }
    src.start(when, off);
    src.stop(when + (len - skip) + 0.02);
    this.played++;
    if (!this.offline) {
      const V = { src, g, end: when + len - skip };
      this.voices.add(V);
      src.onended = () => { this.voices.delete(V); src.disconnect(); g.disconnect(); if (out !== g) out.disconnect(); };
    }
  }

  kill(fade = 0.08) {
    const t = this.ac.currentTime;
    for (const V of this.voices) {
      try { V.g.gain.cancelScheduledValues(t); V.g.gain.setTargetAtTime(0, t, fade / 3); V.src.stop(t + fade * 1.5); } catch {}
    }
    this.voices.clear();
  }

  bed(name, when, t) {
    let B = this.beds[name];
    if (B) return B;
    const buf = BANK.get('b:' + name); if (!buf) return null;
    const def = BEDMIX[name], src = this.ac.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = this.G(0, def.music ? this.bus.music : this.bus.amb);
    if (def.music) g.connect(this.hall);
    src.connect(g); src.start(when, t % buf.duration);
    return (this.beds[name] = { src, g, def, v: 0 });
  }

  destroy() {
    this.kill(0.05);
    for (const B of Object.values(this.beds)) try { B.src.stop(this.ac.currentTime + 0.1); } catch {}
    this.beds = {};
    setTimeout(() => { try { this.master.disconnect(); } catch {} }, 300);
  }
}

// ---------------------------------------------------------------- live
export function createSound(ctx) {
  if (ctx.isCapture && !ctx.params?.has?.('sound')) return null;
  const au = () => safe(() => ctx.services.get('audio'), null);
  let ac = null, own = false, G = null, X = null, idx = 0, anchor = 0, acc = 0, muted = false, fading = false, stepN = 0, held = false, last = -1;

  const context = () => {
    if (ac) return ac;
    const a = au();
    if (a) { safe(() => a.start?.()); ac = safe(() => a.context, null); }
    if (!ac) { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ac = new AC(); own = true; }
    return ac;
  };
  const unlock = () => { if (ac && ac.state === 'suspended') ac.resume().catch(() => {}); };
  const GEST = ['pointerdown', 'keydown'];

  const mix = () => {
    if (!G) return;
    const a = au();
    const m = a ? !!safe(() => a.muted, false) : muted;
    const vol = (b, d) => (a?.getVolume ? safe(() => a.getVolume(b), d) / d : 1);
    const mv = m ? 0 : BUS.master * Math.min(1.6, vol('master', 0.9));
    if (G._m !== mv) { G._m = mv; G.master.gain.setTargetAtTime(mv, ac.currentTime, 0.05); }
    G.setUser('music', Math.min(2, vol('music', 0.6))); G.setUser('amb', Math.min(2, vol('ambience', 0.8))); G.setUser('sfx', Math.min(2, vol('sfx', 0.9)));
  };

  const seekTo = (t, chase) => {
    const E = events();
    anchor = ac.currentTime - t;
    idx = 0; while (idx < E.length && E[idx].t < t) idx++;
    if (chase) for (let i = 0; i < idx; i++) {
      const e = E[i];
      if (e.inst ? INSTR[e.inst].loop && e.t + e.dur + (e.rel ?? 0.8) > t + 0.3 : t - e.t < 0.1) G.play(e, ac.currentTime + 0.02, Math.max(0.001, t - e.t));
    }
  };

  const api = {
    /** Resolves once the opening sounds are ready; the rest keeps baking behind them. */
    prepare() {
      context(); unlock();
      const need = new Set(wanted().filter(([, t]) => t < 30).map(([k]) => k).filter((k) => !BANK.has(k)));
      borrow(ctx);
      // reverb impulses and the event list, built now rather than on the first frame
      if (ac) safe(() => { ir(4.2, ac.sampleRate, { damp: 0.6, pre: 0.03, seed: 2 }); ir(0.7, ac.sampleRate, { damp: 0.8, pre: 0.005, seed: 5 }); ir(2.6, ac.sampleRate, { damp: 0.7, pre: 0.04, seed: 9 }); });
      return new Promise((res) => {
        if (!need.size) { bakeAll(); res(); return; }
        bakeAll((k) => { need.delete(k); if (!need.size) res(); }).then(res);
      });
    },
    start(x) {
      api.stop();
      if (!context()) return;
      unlock(); bakeAll();
      X = x; fading = false; held = false; acc = 1; last = -1;
      G = new Graph(ac, ac.destination);
      G.master.gain.value = 0; mix();
      if (x.t > 0.5) { G.fade.gain.setValueAtTime(0, ac.currentTime); G.fade.gain.linearRampToValueAtTime(1, ac.currentTime + 0.6); }
      seekTo(x.t, true);
      for (const g of GEST) addEventListener(g, unlock, true);
    },
    stop() {
      for (const g of GEST) removeEventListener(g, unlock, true);
      if (G) { const g = G; G = null; g.master.gain.setTargetAtTime(0, ac.currentTime, 0.04); setTimeout(() => g.destroy(), 250); }
      X = null;
    },
    seek(t, soft) {
      if (!G) return;
      if (!soft) G.kill();
      seekTo(t, !soft);
      acc = 1;
    },
    fadeOut(d = 0.6) { if (!G) return; fading = true; const t = ac.currentTime; G.fade.gain.cancelScheduledValues(t); G.fade.gain.setValueAtTime(G.fade.gain.value, t); G.fade.gain.linearRampToValueAtTime(0, t + d); },
    toggleMute() { if (!au()) muted = !muted; mix(); },
    cue(name, delay = 0) {
      if (!G || !X) return;
      const w = ac.currentTime + delay + 0.01;
      if (name === 'knock2') { G.play({ sfx: 'knock', v: 0, vel: 0.6, t: X.t }, w); G.play({ sfx: 'knock', v: 1, vel: 0.65, t: X.t }, w + 0.45); }
      else if (name === 'step') G.play({ sfx: 'step', v: stepN++ % 3, vel: 0.3, t: X.t, pan: stepN % 2 ? 0.1 : -0.1 }, w);
      else if (name === 'chair') G.play({ sfx: 'chair', v: 0, vel: 0.35, t: X.t }, w);
    },
    update(dt) {
      if (!G || !X) return;
      const now = ac.currentTime, t = X.t;
      if (X.hold) { if (!held) { held = true; G.kill(); for (const B of Object.values(G.beds)) { B.g.gain.setTargetAtTime(0, now, 0.1); B.v = 0; } } return; }
      if (held) { held = false; seekTo(t, true); acc = 1; }
      if (ac.state !== 'running') { anchor = now - t; const E = events(); while (idx < E.length && E[idx].t < t - 0.2) idx++; return; }
      const gate = !X.autoplay && X.gate;
      // keep the audio clock tied to the picture clock
      const drift = now - anchor - t;
      if (!gate && !X.ended) {
        if (Math.abs(drift) > 0.6 && last >= 0) seekTo(t, false);
        else anchor += drift * 0.05;
      } else anchor = now - t;
      last = t;
      const E = events();
      // never schedule across a gate the player has yet to pass
      let limit = t + 0.5;
      if (!X.autoplay) { const s = SEG.find((q) => q.gate && q.t1 >= t - 1e-6); if (s) limit = Math.min(limit, s.t1); }
      // spread dense chords over several frames; anything imminent still goes out at once
      let n = 0;
      while (idx < E.length && E[idx].t < limit && (n < 8 || E[idx].t < t + 0.12)) { const e = E[idx++]; G.play(e, Math.max(now, anchor + e.t)); n++; }
      if ((acc += dt) < 0.1) return;
      acc = 0; mix();
      for (const n in BEDMIX) {
        let v = BEDMIX[n].g * BEDMIX[n].f(t);
        if (v < 0.0005) v = 0;
        let B = G.beds[n];
        if (!B) { if (!v) continue; B = G.bed(n, now, X.amb); if (!B) continue; }
        if (Math.abs(B.v - v) > 0.0004 || (v === 0 && B.v !== 0)) { B.v = v; B.quiet = now; B.g.gain.setTargetAtTime(v, now, 0.15); }
        else if (!v && now - B.quiet > 3) { try { B.src.stop(); B.g.disconnect(); } catch {} delete G.beds[n]; }
      }
    },
    info: () => ({ state: ac ? ac.state : 'idle', baked: BANK.size, voices: G ? G.voices.size : 0, played: G ? G.played : 0, beds: G ? Object.keys(G.beds).filter((k) => G.beds[k].v > 0) : [], fading }),
    destroy() { api.stop(); if (own && ac) { const a = ac; setTimeout(() => a.close().catch(() => {}), 800); } ac = null; },
  };
  return api;
}

// ---------------------------------------------------------------- offline
function wav(ch, sr) {
  const n = ch[0].length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b);
  const s = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  s(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true);
  v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 4, true);
  const o = new Int16Array(b, 44);
  for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) o[i * 2 + c] = Math.max(-32767, Math.min(32767, Math.round(ch[c][i] * 32767)));
  return b;
}
const timeOf = (t, d) => { if (t === undefined || t === null) return d; if (typeof t === 'string' && isNaN(+t)) { const [id, o] = t.split(/[:+]/); return AT[id] ? AT[id].t0 + (+o || 0) : d; } return +t; };

/**
 * Render the soundtrack of the hands-free timeline.
 * {from, to, duration, tail, sampleRate, format:'wav'|'blob'|'pcm'|'buffer', stems:['music','ambience','sfx'], normalize, fadeIn, fadeOut}
 */
export async function renderOffline(ctx, o = {}) {
  const from = Math.max(0, timeOf(o.from ?? o.t, 0));
  const tail = o.tail ?? (o.to === undefined && o.duration === undefined ? 4 : 0);
  const to = o.duration ? from + +o.duration : timeOf(o.to, DURATION) + tail;
  const dur = Math.max(0.1, Math.min(600, to - from)), sr = o.sampleRate || 48000;
  await Promise.all([bakeAll(), borrow(ctx)]);
  // a little pre-roll so reverb and ringing notes are already there at `from`
  const pre = Math.min(from, 4);
  const ac = new OfflineAudioContext(2, Math.ceil((dur + pre) * sr), sr);
  const G = new Graph(ac, ac.destination, { offline: true, stems: o.stems });
  const t0 = from - pre, E = events();
  for (const e of E) {
    if (e.t >= t0) break;
    if (e.inst ? INSTR[e.inst].loop : e.t > t0 - 8) G.play(e, 0, Math.max(0.001, t0 - e.t));
  }
  // beds
  const step = 0.25, total = dur + pre;
  for (const n in BEDMIX) {
    const def = BEDMIX[n]; let any = false;
    for (let x = 0; x <= total; x += step) if (def.f(Math.min(DURATION, t0 + x)) > 0.0005) { any = true; break; }
    if (!any) continue;
    const B = G.bed(n, 0, t0); let prev = -1;
    for (let x = 0; x <= total + step; x += step) {
      const v = def.g * def.f(Math.min(DURATION, t0 + x));
      if (x === 0) B.g.gain.setValueAtTime(v, 0);
      else if (v !== prev) { B.g.gain.setValueAtTime(prev, Math.max(0, x - step)); B.g.gain.linearRampToValueAtTime(v, x); }
      prev = v;
    }
  }
  // schedule in windows so idle voices do not weigh on the renderer
  let i = E.findIndex((e) => e.t >= t0); if (i < 0) i = E.length;
  const W = 6;
  const feed = (x) => { while (i < E.length && E[i].t - t0 < x + W + 0.5 && E[i].t < to) { const e = E[i++]; G.play(e, e.t - t0); } };
  feed(0);
  for (let x = W; x < total - 0.1; x += W) ac.suspend(x).then(() => { feed(x); ac.resume(); });
  const out = await ac.startRendering();
  const skip = Math.round(pre * sr);
  const ch = [0, 1].map((c) => out.getChannelData(c).slice(skip));
  const n = ch[0].length;
  const fi = Math.floor((o.fadeIn ?? (from > 0 ? 0.3 : 0.01)) * sr), fo = Math.floor((o.fadeOut ?? (tail > 0 ? Math.min(tail, 3) : 0.5)) * sr);
  for (const c of ch) { for (let k = 0; k < fi && k < n; k++) c[k] *= k / fi; for (let k = 0; k < fo && k < n; k++) c[n - 1 - k] *= k / fo; }
  let pk = 0, ss = 0;
  for (const c of ch) for (let k = 0; k < n; k++) { const x = c[k]; ss += x * x; const a = Math.abs(x); if (a > pk) pk = a; }
  let gain = 1;
  if ((o.normalize && pk > 0) || pk > 0.98) { gain = (typeof o.normalize === 'number' ? o.normalize : 0.89) / pk; for (const c of ch) for (let k = 0; k < n; k++) c[k] *= gain; }
  const stats = { peak: pk * gain, rms: Math.sqrt(ss / (n * 2)) * gain, duration: dur, from, sampleRate: sr, voices: G.played };
  if (o.format === 'pcm') return { channels: ch, sampleRate: sr, stats };
  if (o.format === 'buffer' || o.format === 'audiobuffer') { const b = toBuffer(ch, sr); b.stats = stats; return b; }
  const w = wav(ch, sr); w.stats = stats;
  if (o.format === 'blob') { const b = new Blob([w], { type: 'audio/wav' }); b.stats = stats; return b; }
  return w;
}
