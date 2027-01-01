// The few DOM pieces: the name prompt, the closing choice and the quiet corner entry.
import { tr, isZh, onLang } from '../../i18n/lang.js';
const SERIF = `'Garamond', 'EB Garamond', 'Palatino Linotype', 'Book Antiqua', Georgia, 'Noto Serif SC', 'Source Han Serif SC', 'STSong', 'Songti SC', 'SimSun', serif`;
const HAND = `'Monotype Corsiva', 'Apple Chancery', 'Snell Roundhand', 'Segoe Script', 'STKaiti', 'Kaiti SC', 'KaiTi', cursive`;

const CSS = `
.lt-root { position:absolute; inset:0; pointer-events:none; font-family:${SERIF}; color:#efe4cc; z-index:5; }
.lt-veil { position:absolute; inset:0; display:flex; align-items:center; justify-content:center; flex-direction:column; pointer-events:auto;
  background:radial-gradient(ellipse at 50% 45%, rgba(22,18,14,.82), rgba(5,5,7,.96) 70%); opacity:0; transition:opacity 1.2s ease; }
.lt-veil.on { opacity:1; } .lt-veil.solid { background:#000; }
.lt-box { text-align:center; width:min(560px, 86vw); transform:translateY(-3vh); }
.lt-eyebrow { font-size:13px; letter-spacing:.42em; margin-right:-.42em; color:#b8955a; text-transform:uppercase; }
.lt-h { font-weight:400; font-size:30px; letter-spacing:.28em; margin:16px -.28em 10px 0; }
.lt-rule { width:180px; height:1px; margin:18px auto 34px; background:linear-gradient(90deg, transparent, #b8955a, transparent); }
.lt-q { font-size:19px; letter-spacing:.14em; margin:0 0 6px; }
.lt-en { font-style:italic; font-size:16px; opacity:.6; letter-spacing:.04em; margin:0; }
.lt-in { display:block; width:min(380px, 80vw); margin:30px auto 8px; background:transparent; border:0; border-bottom:1px solid rgba(184,149,90,.55); outline:none;
  color:#f6e7c1; font:34px ${HAND}; text-align:center; padding:6px 4px 10px; caret-color:#e2c88f; transition:border-color .4s; }
.lt-in:focus { border-bottom-color:#e2c88f; }
.lt-in::placeholder { color:rgba(239,228,204,.25); }
.lt-row { display:flex; gap:34px; justify-content:center; margin-top:38px; flex-wrap:wrap; }
.lt-b { background:none; border:0; color:#efe4cc; font:17px ${SERIF}; letter-spacing:.16em; cursor:pointer; padding:8px 6px; opacity:.7; transition:opacity .3s, color .3s; text-shadow:0 1px 3px #000, 0 0 14px rgba(0,0,0,.7); }
.lt-b i { display:block; font-size:13.5px; letter-spacing:.06em; opacity:.7; margin-top:2px; }
.lt-b:hover, .lt-b:focus-visible, .lt-b.main { opacity:1; color:#f0d9a4; outline:none; }
.lt-b.main { border-bottom:1px solid rgba(226,200,143,.5); }
.lt-note { margin-top:46px; font-size:13px; letter-spacing:.1em; opacity:.4; line-height:1.8; }
.lt-load { position:absolute; left:50%; bottom:16vh; width:160px; height:1px; margin-left:-80px; background:rgba(184,149,90,.15); opacity:0; transition:opacity .8s; }
.lt-load.on { opacity:1; } .lt-load b { display:block; height:1px; width:0; background:#b8955a; transition:width .4s; }
.lt-load span { position:absolute; top:14px; left:-100px; right:-100px; text-align:center; font-size:13px; letter-spacing:.2em; opacity:.5; }
.lt-end { position:absolute; left:0; right:0; bottom:9vh; display:flex; justify-content:center; gap:56px; opacity:0; transition:opacity 2.5s; }
.lt-end.on { opacity:1; } .lt-end .lt-b { pointer-events:auto; }
.lt-black { position:absolute; inset:0; background:#000; opacity:1; transition:opacity 1.4s ease; pointer-events:none; }
.lt-corner { position:absolute; right:34px; bottom:30px; display:flex; align-items:center; gap:10px; pointer-events:auto; cursor:pointer; background:none; border:0; padding:6px;
  color:#efe4cc; font:14px ${SERIF}; letter-spacing:.12em; opacity:0; transition:opacity 1.6s ease; text-shadow:0 1px 2px #000, 0 0 10px rgba(0,0,0,.8); }
.lt-corner.on { opacity:.38; } .lt-corner.on:hover, .lt-corner.on:focus-visible { opacity:.95; transition-duration:.3s; outline:none; }
.lt-corner.off { pointer-events:none; }
.lt-corner svg { width:24px; height:18px; flex:none; filter:drop-shadow(0 1px 2px #000); }
.lt-corner .tx { max-width:0; overflow:hidden; white-space:nowrap; transition:max-width 1.2s ease, opacity 1s; opacity:0; }
.lt-corner.say .tx, .lt-corner:hover .tx, .lt-corner:focus-visible .tx { max-width:360px; opacity:1; }
html[data-lang=en] .lt-h, html[data-lang=en] .lt-q, html[data-lang=en] .lt-b, html[data-lang=en] .lt-note, html[data-lang=en] .lt-load span, html[data-lang=en] .lt-corner { letter-spacing:.05em; }
html[data-lang=en] .lt-h { margin-right:0; }
.lt-corner kbd { font:12px ${SERIF}; border:1px solid rgba(184,149,90,.6); border-radius:3px; padding:0 5px; margin-left:6px; color:#e2c88f; }
`;
const ENV_SVG = `<svg viewBox="0 0 24 18" fill="none" stroke="#e2c88f" stroke-width="1.1"><rect x="1" y="1.5" width="22" height="15" rx="1"/><path d="M1.5 2.5 12 10.5 22.5 2.5"/><circle cx="12" cy="10.5" r="2.6" fill="#8e2a20" stroke="#c9a061" stroke-width=".8"/></svg>`;

const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; };

export function createUI(ctx) {
  const style = el('style'); style.textContent = CSS; style.dataset.owner = ctx.id; document.head.append(style);
  const root = ctx.ui.panel('passthrough lt-root');
  const U = { root, open: false };
  let veil = null, end = null, corner = null;

  const button = (zh, en, fn, main, key) => { const b = el('button', 'lt-b' + (main ? ' main' : ''), `${tr(zh, en)}${key ? `<i>${key}</i>` : ''}`); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); fn(); }; return b; };
  const ensureVeil = () => { if (!veil) { veil = el('div', 'lt-veil'); veil.addEventListener('mousedown', (e) => e.stopPropagation()); root.append(veil); } return veil; };

  U.prompt = ({ name = '', placeholder = '', onStart, onCancel }) => {
    const v = ensureVeil(); v.className = 'lt-veil'; v.innerHTML = '';
    const box = el('div', 'lt-box', `<h1 class="lt-h">${tr('那封迟到了很多年的信', 'The Letter That Never Came')}</h1><div class="lt-rule"></div>
      <p class="lt-q">${tr('信封上，该写谁的名字？', 'Whose name should be on the envelope?')}</p>`);
    const inp = el('input', 'lt-in'); inp.type = 'text'; inp.maxLength = 28; inp.value = name; inp.placeholder = placeholder; inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.setAttribute('aria-label', tr('名字', 'Name'));
    const go = (autoplay) => { if (!U.open) return; U.open = false; inp.blur(); onStart({ name: inp.value, autoplay }); };
    const cancel = () => { if (!U.open) return; U.open = false; inp.blur(); U.hide(); onCancel?.(); };
    inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter') { e.preventDefault(); go(false); } else if (e.key === 'Escape') { e.preventDefault(); cancel(); } });
    inp.addEventListener('keyup', (e) => e.stopPropagation());
    const row = el('div', 'lt-row');
    row.append(button('开始', 'Begin', () => go(false), true), button('静静观看', 'Just watch', () => go(true)), button('改天吧', 'Not now', cancel));
    box.append(inp, row, el('div', 'lt-note', tr('约三分钟 · 请打开声音 · Esc 离开', 'About three minutes. Sound on. Esc to leave.')));
    v.append(box);
    U.open = true; U.cancel = cancel; U.submit = go;
    requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add('on')));
    setTimeout(() => { if (U.open) inp.focus({ preventScroll: true }); }, 350);
  };

  U.loading = (k) => {
    const v = ensureVeil();
    let bar = v.querySelector('.lt-load');
    if (!bar) {
      const box = v.querySelector('.lt-box'); if (box) { box.style.transition = 'opacity .8s'; box.style.opacity = 0; box.style.pointerEvents = 'none'; }
      bar = el('div', 'lt-load', `<b></b><span>${tr('信使正在路上', 'The owl is on its way')}</span>`); v.append(bar);
      v.style.transition = 'opacity 1s ease, background 1s'; v.style.background = '#000';
      requestAnimationFrame(() => { v.classList.add('on'); bar.classList.add('on'); });
    }
    bar.firstChild.style.width = Math.round(k * 100) + '%';
  };
  U.hide = (now) => {
    U.open = false;
    const v = veil; if (!v) return; veil = null;
    if (now) { v.remove(); return; }
    v.style.pointerEvents = 'none'; v.classList.remove('on'); setTimeout(() => v.remove(), 1300);
  };

  U.end = (onReplay, onReturn) => {
    U.hideEnd();
    end = el('div', 'lt-end');
    end.append(button('再读一次', 'Replay', onReplay, false, 'R'), button('回到城堡', 'Return', onReturn, false, isZh() ? '回车' : 'Enter'));
    end.addEventListener('mousedown', (e) => e.stopPropagation());
    root.append(end); const e = end; setTimeout(() => e.classList.add('on'), 600);
  };
  U.fadeFromBlack = () => { const b = el('div', 'lt-black'); root.prepend(b); requestAnimationFrame(() => requestAnimationFrame(() => { b.style.opacity = 0; })); setTimeout(() => b.remove(), 1700); };
  U.hideEnd = () => { end?.remove(); end = null; };

  const labelCorner = () => {
    if (!corner) return;
    corner.innerHTML = `<span class="tx">${tr('有一封迟到的信', 'A long-lost letter')} <kbd>F6</kbd></span>${ENV_SVG}`;
    corner.setAttribute('aria-label', tr('那封迟到了很多年的信', 'The Letter That Never Came'));
  };
  onLang(labelCorner);
  U.corner = (fn) => {
    corner = el('button', 'lt-corner off');
    corner.type = 'button'; corner.title = ''; labelCorner();
    corner.onclick = (e) => { e.stopPropagation(); corner.blur(); fn(); };
    corner.addEventListener('mousedown', (e) => e.stopPropagation());
    root.append(corner);
  };
  U.showCorner = (on) => { if (!corner) return; corner.classList.toggle('on', on); corner.classList.toggle('off', !on); };
  U.say = (secs = 7) => { if (!corner) return; corner.classList.add('say'); setTimeout(() => corner.classList.remove('say'), secs * 1000); };
  return U;
}
