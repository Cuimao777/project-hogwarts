// Interface root: transient HUD, modal panels and per-mode tool panels.
import { h, bi, flourish, glyph, hourglass } from './dom.js';
import { css } from './style.js';
import { uiTextures } from './textures.js';
import { esc } from '../util.js';
import { MODES, FREE_CAM, floorName, word, splitBi, one } from '../names.js';
import { HINTS, keyName } from '../keymap.js';
import { tr, onLang } from '../../../i18n/lang.js';
import { menuPanel, helpPanel, directorPanel, sandboxPanel, lapsePanel, npcCard } from './panels.js';
import { debugPanel } from './debug.js';
import { createMap } from './map.js';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const keysHtml = (l) => (l || []).map(([k, t, en]) => `<span class="k"><kbd>${esc(keyName(k))}</kbd>${bi(t, en)}</span>`).join('');

export function createUI(G) {
  const { ctx } = G;
  const style = h('style', { 'data-owner': ctx.id }); style.textContent = css(uiTextures());
  document.head.append(style);
  const root = ctx.ui.panel('passthrough gp' + (ctx.isCapture ? ' instant' : ''));

  const hud = h('div', { class: 'layer hud' }), tools = h('div', { class: 'layer tools' }), modals = h('div', { class: 'layer' }), top = h('div', { class: 'layer' });
  root.append(hud, tools, modals, top);

  const mk = (cls, parent = hud) => { const e = h('div', { class: cls }); parent.append(e); return e; };
  const frost = mk('gp-frost fade'); frost.innerHTML = `<div class="mark">${hourglass}<span>${tr('时间凝止', 'Time stands still')}</span></div>`;
  const whisper = mk('gp-whisper fade'), modeEl = mk('gp-mode fade'), dot = mk('gp-dot fade'), prompt = mk('gp-prompt fade');
  const spell = mk('gp-spell'), status = mk('gp-status fade'), hint = mk('gp-hint fade'), sub = mk('gp-sub fade'), toast = mk('gp-toast fade', top), focus = mk('gp-focus');

  // timed visibility, driven by our own clock so it also behaves under fixed stepping
  const timers = new Map();
  const flash = (el, secs, cls = 'on') => { el.classList.add(cls); timers.set(el, { t: ctx.isCapture ? Math.max(secs, 1e9) : secs, cls }); };
  const hide = (el, cls = 'on') => { el.classList.remove(cls); if (timers.get(el)?.cls === cls) timers.delete(el); };

  const U = { root, modal: null, hidden: false };
  let veil = null, map = null, dbg = null, side = null, sideKind = null, card = null, titleEl = null;
  const cache = {};
  const hinted = new Set();

  // ------------------------------------------------------------ modals
  function openModal(name) {
    closeModal(true);
    G.suspendLock();
    veil = h('div', { class: 'gp-veil' + (name === 'menu' ? ' left' : '') });
    veil.addEventListener('click', () => closeModal());
    let el;
    if (name === 'menu') el = menuPanel(G, U);
    else if (name === 'help') el = helpPanel(G, U);
    else if (name === 'map') { map ||= createMap(G, () => closeModal()); el = map.root; el.addEventListener('click', stop); }
    veil.append(el); modals.append(veil);
    U.modal = name; root.classList.add('modal');
    if (name === 'map') U.mapReady = map.open();
    hide(modeEl); hide(hint);
    G.syncMagic();
    G.svc.audio.play('page', { volume: 0.35, ui: true });
  }
  const stop = (e) => e.stopPropagation();
  function closeModal(switching) {
    if (!U.modal) return false;
    if (U.modal === 'map') map?.close();
    veil?.remove(); veil = null; U.modal = null; root.classList.remove('modal');
    if (document.activeElement && document.activeElement !== document.body && root.contains(document.activeElement)) document.activeElement.blur();
    if (!switching) { G.syncMagic(); G.restoreLock(); }
    return true;
  }
  U.closeModal = () => closeModal();
  U.closeTop = () => { if (closeModal()) return true; if (U.hidden) { U.setHidden(false); return true; } return false; };
  U.getMap = () => map;

  U.toggle = (name, on) => {
    if (name === 'title') { U.title(true); return true; }
    if (name === 'debug' || name === 'stats') {
      const want = on ?? !dbg?.isConnected;
      root.classList.toggle('debugging', !!want);
      if (want) { dbg ||= debugPanel(G, U); top.append(dbg); dbg.refresh(); } else dbg?.remove();
      return want;
    }
    if (!['menu', 'help', 'map'].includes(name)) {
      if (name.startsWith('map')) { openModal('map'); const k = name.split(/[-:]/)[1]; if (k) U.mapReady = map.setSheet(k); return true; }
      return false;
    }
    const want = on ?? U.modal !== name;
    if (want) { if (U.modal !== name) openModal(name); } else if (U.modal === name) closeModal();
    return want;
  };

  U.setHidden = (v) => {
    U.hidden = !!v; root.classList.toggle('hidden', U.hidden);
    if (U.hidden && !ctx.isCapture) U.toast(['界面已隐去', 'Press I to restore'], { secs: 1.6 });
  };
  U.toggleHidden = () => U.setHidden(!U.hidden);
  U.setPanelHidden = (v) => root.classList.toggle('panel-hidden', !!v);

  // ------------------------------------------------------------ transient text
  const titleHtml = () => `<h1>${tr('霍格沃茨', 'Hogwarts')}</h1>${flourish('rule')}<div class="epi" style="margin-top:14px">${tr('一座有生命的魔法学校', 'A living school of magic')}</div>`;
  // repaint callbacks for transient text, run when the language changes
  const again = new Map();
  const paint = (el, fn) => { again.set(el, fn); el.innerHTML = fn(); };
  U.title = (hold) => {
    titleEl?.remove();
    titleEl = h('div', { class: 'gp-title' + (hold || ctx.isCapture ? '' : ' play'), html: titleHtml() });
    hud.prepend(titleEl);
    if (!hold && !ctx.isCapture) {
      const t = titleEl;
      G.after(7.6, () => { t.remove(); if (titleEl === t) titleEl = null; });
      G.after(8, () => { if (G.mode === 'cinematic' && G.settings.hints) { paint(hint, () => keysHtml([['W A S D', '自由漫游', 'Roam freely'], ['2', '漫步', 'Explore'], ['3', '飞行', 'Fly'], ['Tab', '菜单', 'Menu'], ['H', '说明', 'Help']])); flash(hint, 9); } });
    }
  };
  U.toast = (t, o = {}) => { if (typeof o === 'number') o = { secs: o }; const [zh, en] = Array.isArray(t) ? t : splitBi(t); paint(toast, () => bi(zh, en)); flash(toast, o?.secs || o?.seconds || o?.duration || 2.2); };
  U.subtitle = (t, secs = 4, who) => {
    if (!t) return hide(sub);
    if (t && typeof t === 'object' && !Array.isArray(t) && t.text !== undefined) { who = t.name || t.who; secs = t.seconds || t.duration || secs; t = t.zh ? [t.zh, t.en || t.text || ''] : t.text; }
    const [zh, en] = Array.isArray(t) ? t : splitBi(t);
    U.subAt = performance.now();
    paint(sub, () => `${who ? `<b>${bi(who)}</b>` : ''}${bi(zh, en)}`); flash(sub, +secs || 4);
  };
  U.whisper = (loc) => {
    if (!loc) return hide(whisper);
    if (titleEl) return;
    const [zh, en] = splitBi(loc.name), r = loc.room;
    const fl = r && !r.magical && r.floor !== undefined ? floorName(r.floor) : null;
    paint(whisper, () => `<div class="zh">${bi(zh, en)}</div>${flourish('')}${fl ? `<span class="fl">${bi(fl)}</span>` : ''}`);
    flash(whisper, 3.6);
  };
  U.focusMark = (u, v, d) => {
    focus.style.left = u * 100 + '%'; focus.style.top = v * 100 + '%';
    focus.innerHTML = `<span>${d >= 1000 ? (d / 1000).toFixed(2) + ' km' : d.toFixed(d < 10 ? 2 : 1) + ' m'}</span>`;
    flash(focus, 1.1); side?.refresh?.();
  };

  // ------------------------------------------------------------ modes
  U.onMode = (mode, subm, { prev, silent } = {}) => {
    const key = mode === 'fly' ? subm : mode;
    frost.classList.toggle('on', mode === 'freeze');
    dot.classList.toggle('on', mode === 'explore');
    if (mode !== 'explore') { hide(prompt); lastPrompt = ''; }
    if (mode !== 'owl') hide(status);
    hide(focus);
    hide(hint);
    if (prev === 'cinematic' && titleEl && !ctx.isCapture) { const t = titleEl; titleEl = null; t.style.transition = 'opacity .6s'; t.style.opacity = 0; setTimeout(() => t.remove(), 700); }

    const kind = ['director', 'sandbox', 'timelapse'].includes(mode) ? mode : null;
    if (kind !== sideKind) {
      side?.remove(); side = null; sideKind = kind; U.setPanelHidden(false);
      if (kind) {
        side = cache[kind] ||= kind === 'director' ? directorPanel(G, U) : kind === 'sandbox' ? sandboxPanel(G, U) : lapsePanel(G, U);
        side.rebuild?.(); tools.append(side); side.refresh();
      }
    }
    if (!silent) {
      const i = MODES.findIndex((m) => m.id === mode), m = key === 'free' ? FREE_CAM : MODES[i];
      const first = !hinted.has(key) && G.settings.hints; hinted.add(key);
      paint(modeEl, () => `<div class="num">${key === 'free' ? 'F2' : ROMAN[i]}</div><div class="zh">${bi(m.zh, m.en)}</div>${first && HINTS[key]?.length ? `<div class="keys">${keysHtml(HINTS[key])}</div>` : ''}`);
      flash(modeEl, first ? 5 : 1.8);
    }
    U.spell(false);
  };
  U.refresh = (what) => {
    if (what === 'menu' && U.modal === 'menu') { veil.firstChild.replaceWith(menuPanel(G, U)); return; }
    if (what === 'debug') { dbg?.isConnected && dbg.refresh(); return; }
    if (!what || what === sideKind) side?.refresh?.();
  };

  // ------------------------------------------------------------ spell, owl, npc
  let lastSpell = null;
  U.spell = (hot) => {
    const M = G.svc.magic, id = M.enabled ? M.selected() : null;
    spell.classList.toggle('on', !!id);
    // outside walking the indicator only appears when the spell changes
    spell.classList.toggle('shy', G.mode !== 'explore');
    if (id && id !== lastSpell) {
      if (lastSpell === null && G.mode !== 'explore') hot = 'mute';
      const [zh, en] = M.label(id);
      const k = M.key(id);
      paint(spell, () => `<div><span class="zh">${bi(zh, en)}</span></div>${k ? `<kbd>${esc(k)}</kbd>` : ''}${glyph(id)}`);
      if (hot !== 'mute') hot = true;
    }
    if (id) lastSpell = id;
    if (hot === true && id) flash(spell, 2.5, 'hot');
  };

  U.owl = (o, changed) => {
    const w = o.owl; if (!w) return;
    const nm = one(w.nameZh, w.name) || `${tr('猫头鹰', 'Owl')} ${typeof w.id === 'number' ? 'No. ' + (w.id + 1) : w.id}`;
    const st = word(typeof w.state === 'object' && w.state ? w.state.name || w.state.id || '' : w.state);
    const sw = w.species ? word(w.species) : ['', ''];
    const sp = one(w.speciesZh || sw[0], sw[1] || sw[0]);
    const meta = [sp, w.state === 'possessed' ? '' : one(st), w.carrying ? (/parcel|package/i.test(String(w.carrying)) ? tr('携包裹', 'Carrying a parcel') : tr('携信', 'Carrying a letter')) : '', o.control === 'possess' ? tr('附身', 'Possessing') : tr('旁随', 'Following')].filter(Boolean).join(' · ');
    const html = `<div class="zh">${esc(nm)}</div><div class="meta">${esc(meta)}</div><div class="keys">${keysHtml([['V', '下一只', 'Next owl'], ...(G.svc.owls.canPossess ? [o.control === 'possess' ? ['Enter', '放开', 'Release'] : ['Enter', '附身', 'Possess']] : []), ['R', '视角', 'View']])}</div>`;
    if (status._h !== html) { status.innerHTML = html; status._h = html; }
    if (changed !== undefined || !status.classList.contains('on')) flash(status, 6);
  };

  U.inspect = (n, following = false) => {
    card?.remove(); card = null;
    if (!n) return;
    hide(sub);
    card = npcCard(G, n, following); card._args = [n, following]; tools.append(card);
  };
  let overheard = -99;
  ctx.events.on('npc:say', (e) => {
    if (!e || !e.text || ctx.services.get('voice')?.claims?.('npc:say', e)) return;
    const line = e.zh ? [e.zh, e.en || ''] : splitBi(e.text);
    if (card && e.id === card.id_) { card.say(line); return; }
    // Overheard remarks: rare, close by, and only on foot.
    const now = ctx.clock.realTime, p = e.position, c = ctx.camera.position;
    if (G.mode !== 'explore' || card || !G.settings.whispers || now - overheard < 14 || sub.classList.contains('on') || !p) return;
    if (Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) > 7) return;
    overheard = now; U.subtitle(line, 3.5, e.name);
  });
  // Owners that speak through gameplay.subtitle win; otherwise voice the event ourselves.
  for (const ev of ['portrait:say', 'ghost:say', 'armour:say', 'creature:say']) ctx.events.on(ev, (e) => {
    if (!e || !e.text || G.mode !== 'explore' || ctx.services.get('voice')?.claims?.(ev, e)) return;
    setTimeout(() => { if (performance.now() - (U.subAt || -1e9) > 300) U.subtitle(e.zh ? [e.zh, e.en || e.text] : e.text, 4, e.name); }, 0);
  });

  // ------------------------------------------------------------ frame
  let lastPrompt = '', acc = 0, slow = 0, promptAge = 0;
  U.update = (dt) => {
    for (const [el, t] of timers) if ((t.t -= dt) <= 0) { el.classList.remove(t.cls); timers.delete(el); }
    if (G.mode === 'explore') {
      const t = G.interaction.target;
      let k = t && !G.external ? t.label.join('|') : '';
      // standing prompts (leave boat, stand up) and the one under an open card step aside
      if (t && (t.type === 'leave' || t.type === 'stand')) { promptAge += dt; if (promptAge > 4) k = ''; } else promptAge = 0;
      if (t?.type === 'npc' && card && card.id_ === t.npc.id) k = '';
      if (k !== lastPrompt) {
        lastPrompt = k;
        if (k) prompt.innerHTML = `<span class="seal">E</span><span class="zh">${bi(t.label)}</span>`;
        prompt.classList.toggle('on', !!k && !(t.type === 'unfollow'));
        dot.classList.toggle('hot', !!k);
      }
      dot.style.visibility = G.walker.state === 'follow' ? 'hidden' : '';
    }
    if ((acc += dt) >= 0.2) {
      acc = 0;
      U.spell(false);
      if (side && !U.hidden) side.refresh();
    }
    if ((slow += dt) >= 0.25) {
      slow = 0;
      if (dbg?.isConnected) dbg.refresh();
      if (card) {
        if (!card.refresh()) G.inspect(null);
        else if (G.mode === 'explore' && G.walker.state !== 'follow') { const n = G.svc.npcs.get(card.id_), p = G.player.position; if (n && Math.hypot(n.position[0] - p[0], n.position[1] - p[1], n.position[2] - p[2]) > 25) G.inspect(null); }
      }
      if (G.mode === 'owl' && status.classList.contains('on')) { const t = timers.get(status); const keep = t?.t; U.owl(G.owl); if (t) t.t = keep; }
    }
  };
  onLang(() => {
    frost.querySelector('span').textContent = tr('时间凝止', 'Time stands still');
    if (titleEl) titleEl.innerHTML = titleHtml();
    for (const [el, fn] of again) el.innerHTML = fn();
    lastPrompt = '';
    if (G.mode === 'owl') U.owl(G.owl);
    map?.relabel();
    if (U.modal === 'menu') U.refresh('menu');
    else if (U.modal === 'help') veil.firstChild.replaceWith(helpPanel(G, U));
    for (const k in cache) delete cache[k];
    if (side) {
      const tab = side.querySelector('.tabs .sel')?.dataset.tab, kind = sideKind;
      side.remove();
      side = cache[kind] = kind === 'director' ? directorPanel(G, U) : kind === 'sandbox' ? sandboxPanel(G, U) : lapsePanel(G, U);
      side.rebuild?.(); tools.append(side); if (tab) side.tab?.(tab); side.refresh();
    }
    if (card) U.inspect(...card._args);
  });
  U.el = { root, hud, tools, modals, top, get side() { return side; }, get card() { return card; }, get debug() { return dbg; } };
  return U;
}
