// Credit line and background music for the loading screen.
// The music carries on under the opening screen and fades out when the film starts or the player enters.
import { tr } from '../i18n/lang.js';

const SRC = new URL('../../assets/intro/loading.m4a', import.meta.url).href;
const LEVEL = 0.7;
const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click'];

const CSS = `
#ld-credit{order:10;margin-top:clamp(22px,5vh,48px);max-width:min(560px,86vw);text-align:center;animation:ldIn 2.4s .6s ease both;position:relative}
#ld-credit b{display:block;font-weight:normal;font-size:15px;letter-spacing:.24em;margin-right:-.24em;text-transform:uppercase;color:#d6b872}
#ld-credit i{display:block;width:120px;height:1px;margin:12px auto;background:linear-gradient(90deg,transparent,rgba(214,184,114,.7),transparent)}
#ld-credit span{display:block;font-style:italic;font-size:15px;line-height:1.65;letter-spacing:.03em;color:#d8ccb0;opacity:.78}
html[data-lang=zh] #ld-credit span{font-style:normal;letter-spacing:.1em}
#ld-music{position:fixed;right:max(22px,env(safe-area-inset-right));top:max(18px,env(safe-area-inset-top));z-index:11;font:inherit;font-size:13px;letter-spacing:.1em;
  color:#d8ccb0;background:rgba(10,10,14,.5);border:1px solid rgba(214,184,114,.35);padding:8px 14px;cursor:pointer;opacity:.8}
#ld-music:hover{opacity:1;color:#f0d79a}
#ld-music.ask{border-color:rgba(232,201,131,.8);color:#f0d79a;opacity:1;animation:ldAsk 2.4s ease-in-out infinite}
@keyframes ldIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@keyframes ldAsk{50%{box-shadow:0 0 18px rgba(232,190,110,.45)}}
#boot.failed #ld-credit{display:none}
@media (max-height:560px){#boot.rich #bootmsg{margin-top:14px;min-height:30px}#boot.rich .ld-crest{width:min(300px,50vw)}#boot.rich h1{margin:8px 0 4px .42em}
  #ld-credit{margin-top:14px}#ld-credit b{font-size:12px}#ld-credit i{margin:7px auto}#ld-credit span{font-size:12.5px;line-height:1.45}}
`;

const stored = (k, d) => { try { const v = localStorage.getItem('hogwarts.audio.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } };

export function decorateLoader(root) {
  const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
  const c = document.createElement('div'); c.id = 'ld-credit';
  c.innerHTML = `<b>${tr('本游戏由 Grok 5 开发', 'Developed by Grok 5')}</b><i></i><span>${tr(
    '这里的每一座塔楼、每一道咒语、每一片飘落的雪花，都由 Grok 5 用代码写成。衷心感谢 SpaceXSI 团队的不懈付出，让这样的魔法成为可能。',
    'Every tower, every spell and every falling snowflake here was written in code by Grok 5. With heartfelt thanks to the SpaceXSI team, whose tireless work made magic like this possible.')}</span>`;
  root.append(c);
}

/** Starts the loading music. Returns { stop(seconds), el, state }. */
export function startLoadingMusic(params) {
  const none = { stop() {}, el: null, state: 'off' };
  if (params.has('mute') || params.has('bake') || stored('muted', false)) return none;

  const el = new Audio(SRC); el.loop = true; el.preload = 'auto';
  let ac = null, gain = null, on = true, over = false, fadeT = 0, since = 0;
  try {
    // Gain ramps on the audio thread stay smooth while loading blocks the page.
    const AC = window.AudioContext || window.webkitAudioContext;
    ac = new AC(); gain = ac.createGain(); gain.gain.value = 0;
    ac.createMediaElementSource(el).connect(gain); gain.connect(ac.destination);
  } catch { ac = gain = null; }

  const btn = document.createElement('button'); btn.id = 'ld-music'; btn.type = 'button';
  document.body.append(btn);
  const M = { el, state: 'waiting', stop };

  const ramp = (to, sec) => {
    if (gain) { const t = ac.currentTime; gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(to, t + sec); return; }
    clearInterval(fadeT); const v0 = el.volume, t0 = performance.now();
    fadeT = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / (sec * 1000)); el.volume = v0 + (to - v0) * k; if (k === 1) clearInterval(fadeT); }, 40);
  };
  if (!gain) el.volume = 0;
  const label = () => {
    btn.classList.toggle('ask', M.state === 'blocked');
    btn.textContent = '♪ ' + (M.state === 'blocked' ? tr('点击开启音乐', 'Click for music') : on ? tr('关闭音乐', 'Music off') : tr('开启音乐', 'Music on'));
  };
  const listen = (add) => { for (const g of GESTURES) (add ? addEventListener : removeEventListener)(g, unlock, true); };

  async function begin() {
    if (over || M.state === 'playing') return;
    try {
      if (ac && ac.state !== 'running') await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, 250))]);
      if (ac && ac.state !== 'running') throw new Error('blocked');
      await el.play();
      if (over) { el.pause(); return; }
      M.state = 'playing'; since = performance.now(); listen(false); ramp(on ? LEVEL : 0, 1.5); label();
    } catch (e) {
      if (over || M.state === 'playing') return;
      if (el.error) return stop(0);
      M.state = 'blocked'; label();
    }
  }
  function unlock(e) { if (e.code === 'Escape' || e.code === 'F12') return; ac?.resume().catch(() => {}); begin(); }
  btn.addEventListener('click', (e) => {
    e.stopPropagation(); btn.blur();
    if (M.state !== 'playing') return begin();
    if (performance.now() - since < 600) return; // this click is the one that unlocked it
    on = !on; ramp(on ? LEVEL : 0, 0.4); label();
  });
  el.addEventListener('error', () => stop(0));

  function stop(sec = 1.5) {
    if (over) return;
    over = true; M.state = 'stopped'; listen(false); btn.remove();
    ramp(0, Math.max(0.01, sec));
    setTimeout(() => { el.pause(); el.removeAttribute('src'); el.load(); ac?.close().catch(() => {}); }, sec * 1000 + 100);
  }
  M.hideButton = () => btn.remove();

  listen(true); label(); begin();
  return M;
}
