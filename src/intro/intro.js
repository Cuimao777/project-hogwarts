// Opening film. Once the world has loaded, a start screen offers the film; the world waits behind it.
// (Playing during loading dropped about a fifth of the frames.)
// Shown on a plain launch. ?intro=1 forces it, ?intro=0 or ?nointro skips it.
// window.hogwartsIntro.play() replays it from the menu.
import { tr } from '../i18n/lang.js';
import { decorateLoader, startLoadingMusic } from './loading.js';

const SRC = new URL('../../assets/intro/intro.mp4', import.meta.url).href;
const POSTER = new URL('../../assets/intro/poster.jpg', import.meta.url).href;
const params = new URLSearchParams(location.search);
const NEUTRAL = new Set(['touch', 'mobile', 'quality', 'rq', 'scale', 'mute', 'errors', 'lang']);
let gestured = false;
const off = (v) => ['0', 'false', 'off', 'no'].includes(v);

function wanted() {
  if (params.has('capture') || params.has('nointro')) return false;
  if (params.has('intro')) return !off(params.get('intro'));
  const added = window.__hogwartsProfile?.added || {};
  return [...params.keys()].every((k) => NEUTRAL.has(k) || k in added);
}

const CSS = `
#intro{position:fixed;inset:0;z-index:45;background:#000;overflow:hidden;user-select:none;-webkit-user-select:none;touch-action:manipulation;
  font-family:Garamond,'Palatino Linotype',Georgia,'Noto Serif SC','Songti SC','STSong','SimSun',serif;color:#efe4c8;transition:opacity 1.1s ease}
#intro.in{animation:inFade .9s ease}
@keyframes inFade{from{opacity:0}}
#intro.out{opacity:0;pointer-events:none}
#intro.idle{cursor:none}
#intro video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;opacity:0;transition:opacity .5s}
#intro.playing video,#intro.paused video{opacity:1}
#intro .in-gate{position:absolute;inset:0;display:none;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:max(9vh,28px);
  background:#000 url("${POSTER}") center/cover no-repeat;cursor:pointer;text-align:center}
#intro .in-gate::before{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.1),rgba(0,0,0,.25) 40%,rgba(0,0,0,.85) 80%)}
#intro.gate .in-gate{display:flex}
#intro .in-gate>*{position:relative}
#intro .in-title{font-size:clamp(38px,7vw,92px);letter-spacing:.14em;margin:0 -.14em 4vh 0;line-height:1;color:#e8c983;text-shadow:0 4px 24px #000,0 0 40px rgba(232,190,110,.3)}
#intro .in-title span{display:block;font-size:.26em;letter-spacing:.7em;margin:0 -.7em .7em 0;color:#efe4c8}
#intro button{font:inherit;color:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
#intro .in-start{background:rgba(20,14,8,.55);border:1px solid rgba(214,184,114,.75);padding:14px 46px;box-shadow:0 0 0 4px rgba(0,0,0,.35),0 0 0 5px rgba(214,184,114,.3),0 0 30px rgba(214,170,90,.18);transition:background .3s,box-shadow .3s}
#intro .in-start:hover,#intro .in-start:focus-visible{background:rgba(90,64,28,.6);box-shadow:0 0 0 4px rgba(0,0,0,.35),0 0 0 5px rgba(232,201,131,.6),0 0 44px rgba(232,190,110,.4);outline:none}
#intro .in-start b{display:block;font-weight:normal;font-size:clamp(20px,2.4vw,28px);letter-spacing:.4em;margin-right:-.4em;color:#f0d79a}
html[data-lang=en] #intro .in-start b{letter-spacing:.16em;margin-right:-.16em}
#intro .in-note{margin-top:18px;font-size:13px;letter-spacing:.14em;opacity:.6}
#intro .in-ui{position:absolute;inset:0;pointer-events:none;transition:opacity .6s}
#intro.idle .in-ui{opacity:0}
#intro .in-btn{position:absolute;pointer-events:auto;background:rgba(8,8,10,.6);border:1px solid rgba(214,184,114,.5);padding:9px 18px;min-height:40px;font-size:15px;letter-spacing:.12em;white-space:nowrap}
#intro .in-btn:hover,#intro .in-btn:focus-visible{border-color:#e8c983;color:#f0d79a;outline:none}
#intro .in-btn kbd{font:12px Georgia,serif;opacity:.6;margin-left:.8em;border:1px solid currentColor;padding:1px 5px}
#intro .in-skip{right:max(24px,env(safe-area-inset-right));top:max(18px,env(safe-area-inset-top))}
#intro .in-mute{left:max(24px,env(safe-area-inset-left));top:max(18px,env(safe-area-inset-top))}
#intro.gate .in-mute{display:none}
#intro .in-bar{position:absolute;left:0;right:0;bottom:0;height:2px;background:rgba(214,184,114,.12)}
#intro .in-bar i{display:block;height:100%;background:#c9a961;transform-origin:left;transform:scaleX(0)}
#intro.gate .in-bar{display:none}
#intro .in-pause{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);font-size:22px;letter-spacing:.3em;display:none;pointer-events:none;text-shadow:0 2px 12px #000}
#intro.paused .in-pause{display:block}
@media (max-height:480px){#intro .in-gate{padding-bottom:40px}#intro .in-start{padding:8px 30px}#intro .in-note{margin-top:10px}#intro .in-btn{padding:6px 12px;font-size:13px}}
@media (pointer:coarse){#intro .in-btn kbd{display:none}}
`;

const api = { active: false, state: 'idle', reason: null, video: null, music: null, play, skip: () => cur?.end('skip') };
window.hogwartsIntro = api;
let cur = null;

const engine = () => window.hogwarts?.engine || null;
const status = () => window.hogwarts?.status || (window.__hogwartsFatal ? 'error' : 'loading');

function play({ gesture = false } = {}) {
  if (cur) return api;
  if (!document.getElementById('intro-css')) { const s = document.createElement('style'); s.id = 'intro-css'; s.textContent = CSS; document.head.append(s); }
  const root = document.createElement('div');
  root.id = 'intro'; root.setAttribute('data-touch-ui', ''); root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', tr('开场动画', 'Opening film'));
  root.innerHTML = `<video playsinline preload="auto" disablepictureinpicture></video>
<div class="in-gate"><div class="in-title"><span>PROJECT</span>HOGWARTS</div><button class="in-start"><b>${tr('开启旅程', 'Begin the Journey')}</b></button><div class="in-note">${tr('建议佩戴耳机', 'Headphones recommended')}</div></div>
<div class="in-pause">${tr('暂停', 'Paused')}</div>
<div class="in-ui"><button class="in-btn in-mute"></button><button class="in-btn in-skip">${tr('跳过', 'Skip')}<kbd>Esc</kbd></button><div class="in-bar"><i></i></div></div>`;
  const $ = (s) => root.querySelector(s);
  const v = $('video'), muteB = $('.in-mute'), bar = $('.in-bar i');
  document.body.append(root);

  let held = null, hush = null, idleT = 0, done = false, tried = false;
  if (gesture) gestured = true;
  const born = performance.now();
  const set = (s) => { api.state = s; root.className = s + (!gesture && performance.now() - born < 900 ? ' in' : ''); };
  const wake = () => { root.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(() => { if (api.state === 'playing') root.classList.add('idle'); }, 2600); };
  const showMute = () => { muteB.innerHTML = (v.muted ? tr('开启声音', 'Unmute') : tr('静音', 'Mute')) + '<kbd>O</kbd>'; };
  const toggleMute = () => { v.muted = !v.muted; showMute(); wake(); };

  // Keep the world still and silent behind the film.
  const hold = () => {
    const e = engine(); if (!e) return;
    if (!held && status() === 'ready') {
      held = { e, manual: e.manual };
      e.manual = true; e.input.keys.clear(); e.input.mouse.buttons = 0;
      if (document.pointerLockElement) document.exitPointerLock();
    }
    if (!hush) {
      const a = e.services?.get?.('audio');
      if (a && held && gestured && a.state === 'idle' && !tried) { tried = true; try { a.start?.(); } catch {} }
      const bus = a?.bus?.('master');
      if (bus?.gain) { hush = { bus, g: bus.gain.value }; bus.gain.cancelScheduledValues(0); bus.gain.value = 0; }
    }
  };
  const release = () => {
    if (held) { held.e.manual = held.manual; held.e.input.keys.clear(); held.e.input.endFrame?.(); held = null; }
    if (hush) { const { bus, g } = hush, t = bus.context.currentTime; bus.gain.cancelScheduledValues(t); bus.gain.setValueAtTime(0, t); bus.gain.linearRampToValueAtTime(g, t + 1.5); hush = null; }
  };

  const tick = () => {
    if (done) return;
    const st = status();
    if (st === 'error') return end('error', true);
    hold();
    if (v.duration) bar.style.transform = `scaleX(${v.currentTime / v.duration})`;
  };
  const iv = setInterval(tick, 100);

  const start = () => {
    if (done) return;
    api.music?.stop(0.8);
    const p = v.play();
    set('playing'); wake();
    p?.catch?.((err) => {
      if (done || err?.name === 'AbortError') return;
      if (err?.name === 'NotAllowedError') set('gate'); else end('error', true);
    });
  };
  const toggle = () => { if (api.state === 'gate') return start(); if (v.paused) start(); else { v.pause(); set('paused'); wake(); } };

  function end(reason, now = false) {
    if (done) return;
    done = true; api.reason = reason; api.active = false; api.state = 'done';
    clearInterval(iv); clearTimeout(idleT);
    for (const [t, f] of L) removeEventListener(t, f, true);
    api.music?.stop(1.2);
    release();
    // The click that started the film also counts as permission for the game's own sound.
    if (gestured && reason !== 'error') {
      const go = () => { try { if (status() === 'ready') engine().services.get('audio')?.start?.(); } catch {} };
      if (status() === 'ready') go(); else setTimeout(function wait(n = 0) { if (window.hogwarts?.ready) window.hogwarts.ready.then(go); else if (n < 100) setTimeout(() => wait(n + 1), 100); }, 0);
    }
    root.classList.add('out');
    const v0 = v.volume, t0 = performance.now(), ms = now ? 0 : reason === 'ended' ? 1100 : 600;
    root.style.transitionDuration = ms + 'ms';
    const fade = setInterval(() => { v.volume = Math.max(0, v0 * (1 - (performance.now() - t0) / Math.max(1, ms))); }, 30);
    setTimeout(() => { clearInterval(fade); v.pause(); v.removeAttribute('src'); v.load(); root.remove(); if (cur === me) { cur = null; api.video = null; } }, ms + 50);
    document.getElementById('view')?.focus({ preventScroll: true });
    try { engine()?.events.emit('intro:end', { reason }); } catch {}
  }

  const onKey = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^F(5|11|12)$/.test(e.code)) return;
    e.stopImmediatePropagation();
    if (e.code === 'Tab') { wake(); return; }
    e.preventDefault();
    if (e.type !== 'keydown' || e.repeat) return;
    gestured = true;
    if (e.code === 'Escape') end('skip');
    else if (e.code === 'Enter' || e.code === 'NumpadEnter') { if (api.state === 'gate') start(); else if (document.activeElement === muteB) toggleMute(); else end('skip'); }
    else if (e.code === 'Space' || e.code === 'KeyK') toggle();
    else if (e.code === 'KeyO' || e.code === 'KeyM') toggleMute();
    else wake();
  };
  const swallow = (e) => { if (root.contains(e.target)) e.stopPropagation(); };
  const L = [['keydown', onKey], ['keyup', onKey], ['keypress', onKey]];
  for (const [t, f] of L) addEventListener(t, f, true);
  for (const t of ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'wheel']) root.addEventListener(t, swallow);
  root.addEventListener('contextmenu', (e) => e.preventDefault());
  root.addEventListener('pointermove', wake);
  root.addEventListener('pointerdown', () => { gestured = true; wake(); });
  $('.in-gate').addEventListener('click', start);
  $('.in-skip').addEventListener('click', (e) => { e.stopPropagation(); end('skip'); });
  muteB.addEventListener('click', (e) => { e.stopPropagation(); muteB.blur(); toggleMute(); });
  v.addEventListener('click', toggle);
  v.addEventListener('ended', () => end('ended'));
  v.addEventListener('error', () => end('error', true));

  const me = { end };
  cur = me; api.active = true; api.reason = null; api.video = v;
  v.muted = params.has('mute'); showMute();
  v.src = SRC;
  tick();
  if (gesture) start();
  else {
    // Browsers usually refuse sound before the first click; then wait at the gate.
    const allowed = navigator.getAutoplayPolicy ? navigator.getAutoplayPolicy('mediaelement') === 'allowed' : false;
    if (allowed && !v.muted) start(); else set('gate');
  }
  return api;
}

const intro = wanted();
if (!params.has('capture')) {
  const boot = document.getElementById('boot');
  if (boot) decorateLoader(boot);
  api.music = startLoadingMusic(params);
}
if (intro) { new Image().src = POSTER; api.state = 'waiting'; }
if (!params.has('capture')) {
  const wait = () => {
    const h = window.hogwarts;
    if (h?.ready) h.ready.then(() => {
      if (intro && h.status === 'ready') { api.music?.hideButton?.(); play(); }
      else { if (intro) api.state = 'idle'; api.music?.stop(2); }
    });
    else if (window.__hogwartsFatal) api.music?.stop(0);
    else setTimeout(wait, 50);
  };
  wait();
}
