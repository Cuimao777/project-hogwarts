// Loading screen. Progress is weighted by how long each module took on the previous visit (or a prior estimate),
// advances on real completion events, and counts compiled pipelines during the final stage.

const NAMES = {
  rendering: ['点亮天光', 'Kindling the sky'], terrain: ['铺展群山与禁林', 'Raising the Highlands'], 'terrain-grounds': ['修建球场与村落', 'Laying out the grounds'],
  castle: ['筑起城堡', 'Raising the towers'], water: ['注入黑湖', 'Filling the Black Lake'], 'water-physics': ['安放万物', 'Setting things in place'],
  'water-magic': ['研习咒语', 'Learning spells'], interiors: ['开凿回廊与楼梯', 'Carving corridors and stairs'], 'interiors-halls': ['布置礼堂与学院', 'Dressing the halls'],
  'interiors-enchanted': ['唤醒画像与盔甲', 'Waking portraits and armour'], characters: ['召集师生', 'Gathering students'], 'characters-creatures': ['放飞猫头鹰', 'Releasing the owls'],
  gameplay: ['备好扫帚', 'Fetching a broom'], 'gameplay-audio': ['调音', 'Tuning the bells'], 'gameplay-cinema': ['架设镜头', 'Setting the stage'], 'gameplay-letter': ['封缄一封信', 'Sealing a letter'],
};
const PRIOR = { rendering: 3000, terrain: 6000, 'terrain-grounds': 4000, castle: 12000, water: 6000, 'water-physics': 100, 'water-magic': 2500, interiors: 6000, 'interiors-halls': 6000, 'interiors-enchanted': 4000, characters: 1000, 'characters-creatures': 3000, gameplay: 200, 'gameplay-audio': 100, 'gameplay-cinema': 200, 'gameplay-letter': 300 };
const STORE = 'hogwarts.loadTimes';

export function createLoader(root, msg) {
  const el = (tag, cls, parent = root) => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };
  root.classList.add('rich');
  const sky = el('div', 'ld-sky'); root.prepend(sky);
  for (let i = 0; i < 46; i++) {
    const s = el('i', '', sky), r = (k) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    s.style.cssText = `left:${(r(1) * 100).toFixed(1)}%;top:${(r(2) * 70).toFixed(1)}%;animation-delay:${(-r(3) * 6).toFixed(1)}s;opacity:${(0.2 + r(4) * 0.6).toFixed(2)};transform:scale(${(0.5 + r(5)).toFixed(2)})`;
  }
  const crest = el('div', 'ld-crest');
  crest.innerHTML = `<svg viewBox="0 0 600 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><path d="M0 150 L60 138 L95 120 L120 118 L128 96 L134 96 L140 60 L146 96 L170 96 L176 84 L182 96 L196 96 L200 70 L206 70 L212 30 L218 70 L224 70 L228 92 L250 92 L256 74 L262 92 L276 92 L280 52 L288 52 L296 6 L304 52 L312 52 L316 88 L336 88 L342 66 L350 40 L358 66 L364 90 L392 90 L400 78 L430 78 L438 90 L446 90 L450 64 L456 44 L462 64 L466 104 L490 112 L520 128 L600 150 Z"/></svg>`;
  root.insertBefore(crest, root.firstChild.nextSibling);
  // Single language when the host provides one (src/i18n/lang.js); the lite edition stays bilingual.
  const L = globalThis.hogwartsLang, en = L?.get() === 'en';
  const sub = el('div', 'ld-sub'); sub.textContent = en ? 'School of Witchcraft and Wizardry' : '霍格沃茨魔法学校';
  if (en) { sub.style.letterSpacing = '.2em'; sub.style.marginRight = '-.2em'; sub.style.textAlign = 'center'; }
  if (L?.get() === 'zh') { const h1 = root.querySelector('h1'); if (h1) h1.textContent = '霍格沃茨'; }
  msg.before(sub);
  const bar = el('div', 'ld-bar'), fill = el('div', 'ld-fill', bar); el('div', 'ld-glow', fill);
  const meta = el('div', 'ld-meta'), pct = el('span', '', meta), detail = el('span', '', meta), clock = el('span', '', meta);
  const steps = el('div', 'ld-steps');

  let hist = {};
  try { hist = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch {}
  const weight = (id) => Math.max(80, hist[id] ?? PRIOR[id] ?? 2000);
  const S = { base: 0.01, span: 0.02, t: performance.now(), expect: 800, shown: 0, ids: [], done: 0, total: 1, cur: null, subF: 0, imported: 0, nImport: 1, stage: 'boot', renderer: null, cells: new Map(), times: {} };
  const A = 0.04, B = 0.1, C = 0.82, D = 0.98; // engine | import | modules | pipelines | first frame
  const t0 = performance.now();

  const say = (zh, en) => { msg.innerHTML = ''; const a = el('span', 'zh', msg); a.textContent = L ? L.tr(zh, en) : zh; if (L?.get() === 'en') { a.style.letterSpacing = '.1em'; a.style.marginRight = '-.1em'; } if (en && !L) { const b = el('span', 'en', msg); b.textContent = en; } };
  const enter = (base, span, expect) => { S.base = base; S.span = span; S.expect = Math.max(100, expect); S.t = performance.now(); S.subF = 0; };
  const target = () => {
    if (S.stage === 'compile' && S.renderer) {
      const c = S.renderer.compile, f = c.started ? c.done / c.started : 0;
      detail.textContent = c.started ? `${c.done} / ${c.started}` : '';
      return C + (D - C) * Math.min(0.97, f);
    }
    // creep inside the current step, never past it
    const k = Math.max(S.subF, 0.9 * (1 - Math.exp(-(performance.now() - S.t) / S.expect)));
    return S.base + S.span * Math.min(0.98, k);
  };
  const draw = () => {
    S.shown = Math.max(S.shown, target());
    fill.style.transform = `scaleX(${S.shown.toFixed(4)})`;
    pct.textContent = Math.floor(S.shown * 100) + '%';
    clock.textContent = ((performance.now() - t0) / 1000).toFixed(0) + ' s';
    root.setAttribute('aria-valuenow', String(Math.floor(S.shown * 100)));
  };
  root.setAttribute('role', 'progressbar');
  const timer = setInterval(draw, 100);
  say('点燃烛火', 'Kindling the candles');
  enter(0, A, 1200); draw();

  return {
    attach(engine) {
      S.renderer = engine.renderer;
      engine.onLoad = (e) => {
        if (e.phase === 'import') { S.stage = 'import'; S.nImport = Math.max(1, e.ids.length); say('展开羊皮卷', 'Unrolling the scrolls'); enter(A, B - A, 2500); }
        else if (e.phase === 'imported') { S.imported++; S.subF = S.imported / S.nImport; detail.textContent = `${S.imported} / ${S.nImport}`; }
        else if (e.phase === 'plan') {
          S.stage = 'init'; S.ids = e.ids; S.total = e.ids.reduce((a, id) => a + weight(id), 0) || 1; S.done = 0; S.n = 0;
          for (const id of e.ids) { const c = el('i', '', steps); c.title = id; c.style.flexGrow = String(Math.max(0.4, weight(id) / 1000)); S.cells.set(id, c); }
        } else if (e.phase === 'init') {
          S.cur = e.id; const [zh, en] = NAMES[e.id] || [e.id, 'Loading ' + e.id]; say(zh, en);
          detail.textContent = `${++S.n} / ${S.ids.length}`;
          S.cells.get(e.id)?.classList.add('on');
          enter(B + ((C - B) * S.done) / S.total, ((C - B) * weight(e.id)) / S.total, weight(e.id));
        } else if (e.phase === 'sub') { if (e.id === S.cur) S.subF = Math.max(S.subF, e.f); }
        else if (e.phase === 'inited') { S.done += weight(e.id); S.times[e.id] = Math.round(hist[e.id] ? hist[e.id] * 0.4 + e.ms * 0.6 : e.ms); S.cells.get(e.id)?.classList.add('ok'); enter(B + ((C - B) * S.done) / S.total, 0, 100); }
        draw();
      };
    },
    compile() { S.stage = 'compile'; say('编织光影', 'Weaving light and shadow'); draw(); },
    first() { S.stage = 'first'; detail.textContent = ''; say('推开大门', 'Opening the doors'); enter(D, 0.02, 1500); draw(); },
    finish() {
      clearInterval(timer);
      fill.style.transform = 'scaleX(1)'; pct.textContent = '100%';
      try { localStorage.setItem(STORE, JSON.stringify({ ...hist, ...S.times })); } catch {}
      root.classList.add('done');
      setTimeout(() => root.remove(), 1300);
    },
    fail(text) { clearInterval(timer); root.classList.add('failed'); msg.textContent = text; },
  };
}
