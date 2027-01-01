// THE LETTER THAT NEVER CAME 《那封迟到了很多年的信》
// Nothing heavy is loaded or built until the experience is asked for.
import { DURATION, SEG, parseTime } from './timeline.js';
import { createUI } from './ui.js';

const safe = (f, d) => { try { const r = f(); return r === undefined ? d : r; } catch { return d; } };
const store = {
  get(k) { try { return localStorage.getItem('hogwarts.letter.' + k) || ''; } catch { return ''; } },
  set(k, v) { try { localStorage.setItem('hogwarts.letter.' + k, v); } catch {} },
};
const clean = (n) => Array.from(String(n ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim()).slice(0, 28).join('').trim();
const fallbackName = () => (globalThis.hogwartsLang?.get() === 'zh' ? '亲爱的朋友' : 'Dear Friend');

export default {
  id: 'gameplay-letter',
  order: 96,
  alwaysUpdate: true,
  init(ctx) {
    const P = ctx.params;
    const M = (this.m = { ctx, X: null, building: null, ui: null, name: '', opts: {}, token: 0, starting: false, cornerT: 0 });
    const ui = () => (M.ui ||= createUI(ctx));
    const gp = () => ctx.services.get('gameplay');

    const build = (name) => {
      if (M.X) return Promise.resolve(M.X);
      return (M.building ||= (async () => {
        const [{ Experience }, snd] = await Promise.all([import('./experience.js'), import('./sound.js').catch((e) => { console.warn('[letter] sound unavailable', e); return null; })]);
        const X = await Experience.create(ctx, name, (k) => { if (M.starting) M.ui?.loading(k); });
        if (snd) { try { X.sound = snd.createSound(ctx); } catch (e) { console.warn('[letter] sound unavailable', e); } }
        X.onEnd = (why) => {
          if (why === 'done') {
            ctx.events.emit('letter:end', { completed: true });
            if (ctx.isCapture || M.opts.hold) return;
            if (M.opts.onDone === 'return' || (X.autoplay && M.opts.autoReturn !== false && M.opts.fromService)) { setTimeout(() => X.active && X.ended && X.leave(), 2500); return; }
            ui().end(() => api.replay(), () => X.leave());
          } else { M.ui?.hideEnd(); release(); if (!ctx.isCapture) M.ui?.fadeFromBlack(); ctx.events.emit('letter:stop', {}); idleLater(); }
        };
        M.X = X; return X;
      })().catch((e) => { M.building = null; throw e; }));
    };

    // While the prompt is up, keep gameplay's hands off the camera.
    let held = false;
    const hold = () => { const g = gp(); if (!held && g?.active) { held = true; safe(() => { if (g.inputCaptured) g.debug?.ui?.closeModal?.(true); g.suspend(true); }); } ctx.input.unlockPointer(); ctx.input.raw.keys.clear(); };
    const unhold = () => { if (held) { held = false; safe(() => gp()?.suspend(false)); } };
    const release = () => { ctx.input.raw.keys.clear(); ctx.engine.canvas.focus?.(); };
    // keep the built stage around for a prompt replay, then give the memory back
    let idleT = 0;
    const idleLater = () => { clearTimeout(idleT); if (!ctx.isCapture) idleT = setTimeout(() => { if (M.X && !M.X.active && !M.starting && !M.ui?.open) api.dispose(); else if (M.X && !M.X.active) idleLater(); }, 180000); };

    const api = (M.api = {
      /** start({name, autoplay, t, prompt, hold}) -> Promise<boolean> once the first frame is up. */
      async start(o = {}) {
        if (typeof o === 'string') o = { name: o };
        o = o || {};
        if (M.X?.active) { if (o.restart) api.stop(); else { if (o.t !== undefined) M.X.seek(o.t); return true; } }
        const given = clean(o.name);
        if (!given && o.prompt !== false && !o.autoplay && !ctx.isCapture) { api.prompt(); return false; }
        const name = given || clean(M.name) || fallbackName();
        M.name = name; M.opts = { fromService: true, ...o };
        if (given && given !== fallbackName() && !ctx.isCapture) store.set('name', given);
        const tok = ++M.token;
        M.starting = true;
        if (!ctx.isCapture) {
          ui();
          safe(() => ctx.services.get('audio')?.start?.());
          if (!M.X) { hold(); ui().loading(0.05); await new Promise((r) => setTimeout(r, 450)); }
        }
        let X;
        try { X = await build(name); }
        catch (e) { M.starting = false; M.ui?.hide(); unhold(); ctx.error(e); return false; }
        if (tok !== M.token) return false;
        if (!ctx.isCapture && X.sound) await Promise.race([X.sound.prepare?.(), new Promise((r) => setTimeout(r, 4000))]);
        if (tok !== M.token) return false;
        M.starting = false;
        unhold();
        M.ui?.hideEnd();
        const t = parseTime(o.t);
        const so = { name, autoplay: o.autoplay ?? ctx.isCapture, t, hold: !!o.hold, prompts: o.prompts };
        try {
          if (!X.warmInfo && (!ctx.isCapture || P.has('letterwarm')) && !P.has('nowarm') && t < SEG[SEG.length - 1].t0) {
            M.starting = true;
            const ok = await X.prewarm(so);
            M.starting = false;
            if (!ok || tok !== M.token) { if (X.active) X.stop(); M.ui?.hide(); return false; }
          } else X.start(so);
        }
        catch (e) { M.starting = false; ctx.error(e); safe(() => { X.active = true; X.stop(); }); M.ui?.hide(); return false; }
        M.ui?.hide(true); release();
        ctx.events.emit('letter:start', { name, autoplay: X.autoplay });
        return true;
      },
      stop(o) {
        M.token++;
        if (M.starting) { M.starting = false; M.ui?.hide(); unhold(); if (M.X?.warming) M.X.stop(); }
        if (M.ui?.open) { M.ui.cancel(); return; }
        M.ui?.hideEnd();
        if (!M.X?.active) return;
        if (o && o.fade) { M.X.leave(); return; }
        M.X.stop(); release(); ctx.events.emit('letter:stop', {}); idleLater();
      },
      prompt() {
        if (M.X?.active || M.starting || M.ui?.open) return;
        hold();
        ui().prompt({ name: M.name || store.get('name'), placeholder: fallbackName(), onStart: (o) => api.start({ ...o, name: clean(o.name) || fallbackName(), prompt: false, fromService: false }), onCancel: () => { unhold(); release(); } });
      },
      replay() {
        const o = { ...M.opts, name: M.name, t: 0, prompt: false };
        M.ui?.hideEnd();
        if (M.X?.active) { M.X.start({ name: M.name, autoplay: M.X.autoplay, t: 0, hold: !!o.hold, prompts: o.prompts }); ctx.events.emit('letter:start', { name: M.name, autoplay: M.X.autoplay }); return Promise.resolve(true); }
        return api.start(o);
      },
      seek(t) {
        t = parseTime(t);
        if (!M.X?.active) return api.start({ autoplay: true, t, hold: ctx.isCapture, prompt: false });
        M.ui?.hideEnd(); M.X.seek(t); return M.X.t;
      },
      /** Advance past the current interactive pause. */
      act: () => !!M.X?.act(),
      pause(on = true) { if (M.X) M.X.hold = !!on; },
      get active() { return !!M.X?.active; },
      get loading() { return M.starting; },
      get duration() { return DURATION; },
      get time() { return M.X?.active ? M.X.t : 0; },
      get name() { return M.name; },
      get state() { const X = M.X; if (!X?.active) return { active: false, loading: M.starting, prompt: !!M.ui?.open }; return { active: true, time: X.t, beat: X.dir.out?.seg, gate: X.gate && !X.autoplay ? X.gate.gate.id : null, ended: X.ended, autoplay: X.autoplay, name: M.name }; },
      beats: SEG.map((s) => ({ id: s.id, start: s.t0, duration: s.dur, gate: s.gate?.id || null })),
      preload: () => build(clean(M.name) || fallbackName()).then(() => true),
      /** Render the soundtrack offline. {from, to, sampleRate, format:'wav'|'blob'|'pcm'|'buffer', save:'letter/x.wav'} */
      async renderAudio(o = {}) {
        const snd = await import('./sound.js');
        const r = await snd.renderOffline(ctx, o);
        if (o.save) {
          const body = r instanceof Blob ? r : r instanceof ArrayBuffer ? new Blob([r]) : null;
          if (body) { const res = await fetch('/__save?name=' + encodeURIComponent(o.save), { method: 'POST', body }); const j = await res.json(); return { saved: j.saved, ...(r.stats || {}) }; }
        }
        return r;
      },
      dispose() { api.stop(); M.X?.destroy(); M.X = null; M.building = null; },
      /** Where the sealed letters wait in the world. */
      keepsakes: () => (M.keep?.items || []).map((k) => ({ id: k.id, position: k.at.slice(), interact: k.it.id })),
      get debug() { return M.X; },
    });
    ctx.services.provide('letter', api);
    ctx.events.on('letter:play', (e) => api.start(e || {}));
    ctx.events.on('letter:exit', () => api.stop({ fade: true }));

    ctx.control('start', { type: 'button', label: '那封迟到的信 The Letter That Never Came', action: () => (ctx.isCapture ? api.start({ autoplay: true }) : api.prompt()) });
    ctx.control('autoplay', { type: 'button', label: '自动播放 Autoplay the letter', action: () => api.start({ name: M.name || store.get('name'), autoplay: true, fromService: false }) });
    ctx.stats('extraParticles_letter', () => (M.X?.active ? M.X.S.fx.count : 0));

    // ---- input
    const PASS = new Set(['F9', 'F3', 'F11', 'F12', 'F5']);
    ctx.input.on('keydown', (e) => {
      const X = M.X;
      if (X?.active) {
        if (PASS.has(e.code) || e.ctrlKey || e.metaKey || e.altKey) return false;
        if (e.code === 'KeyO' && !e.repeat) { safe(() => ctx.services.get('audio')?.toggleMute?.()); X.sound?.toggleMute?.(); return true; }
        if (X.ended && !e.repeat) {
          if (e.code === 'KeyR') { api.replay(); return true; }
          if (['Enter', 'NumpadEnter', 'Escape', 'Space', 'KeyE'].includes(e.code)) { M.ui?.hideEnd(); X.leave(); return true; }
        }
        if (e.code === 'Escape') M.ui?.hideEnd();
        if (!e.repeat) X.key(e.code, true);
        return true;
      }
      if (M.ui?.open) { if (e.code === 'Escape') M.ui.cancel(); else if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') M.ui.submit(false); else if (e.code === 'Tab' || e.code === 'Enter' || e.code === 'Space') return false; return true; }
      if (M.starting) { if (e.code === 'Escape') api.stop(); return true; }
      if (e.code === 'F6' && !e.repeat) { api.prompt(); return true; }
      return false;
    }, 100);
    ctx.input.on('keyup', (e) => { if (M.X?.active) { M.X.key(e.code, false); return !PASS.has(e.code); } return false; }, 100);
    let drag = null;
    ctx.input.on('mousedown', (e) => { if (!M.X?.active) return !!M.ui?.open; drag = { d: 0, b: e.button }; return true; }, 100);
    ctx.input.on('mousemove', (e) => {
      if (!M.X?.active) return false;
      const dx = e.movementX || 0, dy = e.movementY || 0;
      if (Math.abs(dx) > 400 || Math.abs(dy) > 400) return true;
      if (drag) { drag.d += Math.abs(dx) + Math.abs(dy); M.X.mouse(dx, dy); }
      else if (M.X.walker) M.X.mouse(dx * 0.6, dy * 0.6);
      return true;
    }, 100);
    ctx.input.on('mouseup', () => { if (!M.X?.active) return false; if (drag && drag.b === 0 && drag.d < 8) M.X.act(); drag = null; return true; }, 100);
    ctx.input.on('wheel', () => !!M.X?.active, 100);
    addEventListener('blur', () => { M.X?.keys.clear(); if (M.X) M.X.exitHold = -1; drag = null; });
    if (!ctx.isCapture) ctx.input.bind('letter', 'F6', () => api.prompt(), 'The Letter That Never Came');

    // ---- entry points
    const launch = () => {
      if (P.has('letter') && !ctx.isCapture) {
        const v = P.get('letter'), name = P.get('name') || '';
        const auto = P.has('autoplay') || v === 'auto' || v === 'autoplay';
        const t = P.get('t') ?? P.get('at') ?? undefined;
        if (name || auto) api.start({ name, autoplay: auto, t, prompt: false, fromService: false });
        else api.prompt();
      }
      if (!ctx.isCapture || P.has('ui')) {
        if (!P.has('noletterhint')) { ui().corner(() => api.prompt()); M.cornerOn = true; M.cornerDelay = P.has('notitle') || P.has('view') || P.has('cam') || !gp() ? 2 : 9; }
      }
    };
    ctx.events.once('engine:ready', () => {
      if (ctx.isCapture && P.has('letter') && M.X) api.start({ name: P.get('name') || '', autoplay: true, t: P.get('t') ?? P.get('at') ?? 0, hold: P.has('hold'), prompts: P.has('prompts') });
      setTimeout(launch, 0);
    });
    M.build = build;
  },
  async start(ctx) {
    const M = this.m;
    if (ctx.isCapture && ctx.params.has('letter')) await M.build(clean(ctx.params.get('name')) || fallbackName());
    if (!ctx.isCapture || ctx.params.has('letterprop')) {
      // after the other teams have settled their props
      ctx.events.once('engine:ready', () => setTimeout(() => import('./keepsake.js').then((k) => { const was = ctx.gpu.owner; ctx.gpu.owner = ctx.id; try { M.keep = k.placeKeepsake(ctx, () => M.api.prompt()); } finally { ctx.gpu.owner = was; } }).catch((e) => console.warn('[letter] keepsake', e)), ctx.isCapture ? 0 : 1500));
    }
  },
  update(dt, ctx) {
    const M = this.m;
    if (M.X?.active) {
      try { M.X.update(dt); }
      catch (e) { ctx.error(e); M.api.stop(); }
    } else if (M.keep && dt > 0) M.keep.update();
    if (M.cornerOn && (M.cornerT += ctx.clock.realDt) >= 0) {
      M.acc = (M.acc || 0) + ctx.clock.realDt;
      if (M.acc < 0.3) return; M.acc = 0;
      const g = ctx.services.get('gameplay');
      const busy = M.X?.active || M.starting || M.ui.open || (g && (g.inputCaptured || ['director', 'sandbox', 'timelapse'].includes(g.mode) || safe(() => g.debug?.ui?.hidden, false)));
      const on = !busy && M.cornerT > M.cornerDelay;
      M.ui.showCorner(on);
      if (on && !M.said) { M.said = true; M.ui.say(8); }
    }
  },
};
