// `magic` service: wand, spells, effects.
import { FX } from './fx.js';
import { Effects, makeWorld, makeKit } from './kit.js';
import { createPropShader } from './model.js';
import { Wand } from './wand.js';
import { Props } from './props.js';
import { Objects, itemPos } from './objects.js';
import { Runes, SIGIL_NAMES } from './runes.js';
import { createPatronus } from './patronus.js';
import { makeSpells } from './spells.js';
import { makeShields, makeNpcCaster, makeBursts, makeLetter, follower } from './ambient.js';
import { scatterProps } from './scatter.js';
import { v3, clamp, toVec, toLinear } from './util.js';

// id, 中文, English, key, hue for the wand inlay, 描述, description
const DEFS = [
  ['lumos', '荧光闪烁', 'Lumos', 'KeyL', 1, '点亮杖尖，再按一次熄灭', 'Light the wand tip; cast again to douse it'],
  ['incendio', '火焰熊熊', 'Incendio', 'KeyF', 2, '依次点燃附近的蜡烛与火把', 'Kindle nearby candles and torches in a wave'],
  ['accio', '飞来咒', 'Accio', 'KeyB', 0, '召来书本，令其盘旋飞舞', 'Summon books to circle through the air'],
  ['levioso', '漂浮咒', 'Levioso', 'KeyG', 0.15, '托起并搬运物体', 'Lift and carry an object'],
  ['reparo', '恢复如初', 'Reparo', 'KeyX', 0, '令碎片倒流，重归完整', 'Rewind fragments and make things whole'],
  ['alohomora', '阿拉霍洞开', 'Alohomora', 'KeyK', 0, '开启门锁与暗门', 'Open locks and hidden doors'],
  ['ventus', '旋风咒', 'Ventus', 'KeyZ', 1, '唤起一阵旋风', 'Raise a whirling gust'],
  ['lumina', '流萤', 'Lumina', 'KeyU', 0, '召出成群流转的光尘', 'Conjure a swarm of drifting lights'],
  ['runes', '符文', 'Runes', 'Shift+KeyU', 0, '拖动书写符文，单击铭刻法印', 'Drag to write in the air; click to inscribe a sigil'],
  ['patronus', '呼神护卫', 'Patronus', 'KeyY', 1, '召唤银鹭守护神', 'Call forth the silver heron guardian'],
  ['tempestas', '呼风唤雨', 'Tempestas', 'Shift+KeyZ', 1, '向天空射出雷光，变换天气', 'Loose a bolt skyward to change the weather'],
  ['shield', '避雨咒', 'Pluvia Ward', 'Shift+KeyL', 1, '在头顶张开避雨光幕', 'Raise a canopy of light against the rain'],
  ['nox', '诺克斯', 'Nox', 'KeyL', 1, '熄灭光芒', 'Put out the light'],
];
const ALIAS = { light: 'lumos', lumosmaxima: 'lumos', fire: 'incendio', ignite: 'incendio', summon: 'accio', levitate: 'levioso', levitation: 'levioso', wingardiumleviosa: 'levioso', leviosa: 'levioso', repair: 'reparo', mend: 'reparo', unlock: 'alohomora', open: 'alohomora', expectopatronum: 'patronus', guardian: 'patronus', wind: 'ventus', gust: 'ventus', weather: 'tempestas', tempus: 'tempestas', meteolojinx: 'tempestas', storm: 'tempestas', particles: 'lumina', motes: 'lumina', wisps: 'lumina', rune: 'runes', sigil: 'runes', glyph: 'runes', umbrella: 'shield', rainshield: 'shield', rain_shield: 'shield', impervius: 'shield', protego: 'shield', ward: 'shield', canopy: 'shield', pluviamora: 'shield', extinguish: 'nox' };
const EXTRA = new Set(['practice', 'sparks', 'spark', 'bolt', 'cast']);
const keyLabel = (k) => k.replace('Key', '').replace('Shift+', 'Shift + ');

export default {
  id: 'water-magic',
  order: 60,
  deps: [],
  alwaysUpdate: true,

  async init(ctx) {
    const M = (this.M = { ctx, lights: new Map(), enabled: false, selected: 'lumos', sites: [] });
    const fx = (M.fx = new FX(ctx));
    M.world = makeWorld(ctx); M.effects = new Effects(M); M.kit = makeKit(M);
    const lastSnd = {};
    M.audio = (name, position, volume = 0.6) => {
      const t = fx.time; if (lastSnd[name] !== undefined && t - lastSnd[name] < 0.07 && t >= lastSnd[name]) return; lastSnd[name] = t;
      ctx.events.emit('audio:play', { name, position: position ? [position[0], position[1], position[2]] : undefined, volume });
    };
    M.roomLight = (room, v) => { try { const rl = ctx.services.get('roomLights'); if (rl && rl.get(room.id) < 0.5) rl.set(room.id, v, 2.5); } catch {} };

    await Promise.all([fx.init(), createPropShader(ctx)]);
    M.patronus = await createPatronus(M);
    M.wand = new Wand(M);
    M.props = new Props(M); M.props.prewarm();
    M.objects = new Objects(M);
    M.runes = new Runes(M);
    M.burst = makeBursts(M);
    const spells = makeSpells(M);
    M.shields = makeShields(M); spells.shield = (c) => M.shields.cast(c);
    const npcCast = makeNpcCaster(M);
    const letter = makeLetter(M);

    // ------------------------------------------------------------ spell table
    const table = DEFS.map(([id, zh, en, key, hue, dzh, den], index) => {
      const d = { id, index, name: en, nameEn: en, nameZh: zh, zh, en, label: `${zh} ${en}`, title: `${zh} ${en}`, displayName: `${zh} ${en}`, names: { zh, en, 'zh-CN': zh, 'en-US': en },
        key: keyLabel(key), code: key.replace('Shift+', ''), keyCode: key.replace('Shift+', ''), binding: key, hotkey: keyLabel(key), shift: key.startsWith('Shift'),
        description: `${dzh} · ${den}`, descriptionZh: dzh, descriptionEn: den, dzh, den, hue };
      Object.defineProperty(d, 'toString', { value: () => id, enumerable: false });
      return d;
    });
    const byId = Object.fromEntries(table.map((d) => [d.id, d]));
    const cycleList = table.filter((d) => d.id !== 'nox').map((d) => d.id);
    const norm = (s) => {
      if (typeof s === 'number') return table[s]?.id;
      if (s && typeof s === 'object') s = s.id ?? s.spell ?? s.name;
      if (typeof s !== 'string') return null;
      const k = s.toLowerCase().trim(); if (byId[k]) return k;
      const k2 = k.replace(/[\s_-]/g, ''); return byId[k2] ? k2 : ALIAS[k] || ALIAS[k2] || table.find((d) => d.zh === s || d.en.toLowerCase() === k)?.id || k;
    };

    // ------------------------------------------------------------ casting
    const cam = ctx.camera;
    const hiddenTip = () => { const f = cam.forward, r = cam.right, u = cam.up, p = cam.position; return [p[0] + f[0] * 0.6 + r[0] * 0.22 - u[0] * 0.2, p[1] + f[1] * 0.6 + r[1] * 0.22 - u[1] * 0.2, p[2] + f[2] * 0.6 + r[2] * 0.22 - u[2] * 0.2]; };
    const playerTip = () => (M.wand.visible || M.wand.want ? (M.wand.ensure?.(), M.wand.tip) : M.anchorTip && ctx.clock.frozen ? M.anchorTip : hiddenTip());

    function cast(spell, opts = {}) {
      if (spell && typeof spell === 'object' && !spell.id && spell.spell) { opts = spell; spell = opts.spell; }
      opts = opts || {};
      const raw = typeof spell === 'string' ? spell.toLowerCase() : '';
      let id = norm(spell ?? opts.spell ?? opts.id ?? opts.name);
      const source = opts.source || (opts.npc || opts.npcId !== undefined ? 'npc' : 'player');
      const npc = source === 'npc' || source === 'ai' || (typeof source === 'object' && source !== null);
      if (!id) id = npc ? 'practice' : M.selected;
      if (raw === 'protego' || raw === 'ward') opts = { kind: 'bubble', ...opts };
      const known = !!spells[id];
      if (!known && !npc && !EXTRA.has(id)) { console.warn(`[magic] unknown spell '${spell}'`); return null; }

      const originIn = toVec(opts.origin ?? opts.from ?? opts.position);
      // a caller that names the player and passes the eye position still means the player's own wand
      const isPlayer = !npc && (!originIn || (opts.source === 'player' && v3.dist(originIn, cam.position) < 1.2));
      const followObj = isPlayer ? null : follower(ctx, typeof source === 'object' ? { follow: source, ...opts } : opts);
      let origin = originIn;
      if (!origin && followObj) { const b = followObj(); if (b) origin = [b[0], b[1] + 1.4, b[2]]; }
      if (!origin) { if (npc) return null; origin = cam.position.slice(); }
      const item = M.objects.resolve(opts.target) || M.objects.resolve(opts.item) || M.objects.resolve(opts.targetId);
      let target = item ? itemPos(item) : toVec(opts.target ?? opts.to ?? opts.at);
      let dir = toVec(opts.dir ?? opts.direction ?? opts.forward);
      if (typeof (opts.dir ?? opts.direction) === 'number') { const y = opts.dir ?? opts.direction; dir = [Math.sin(y), 0, Math.cos(y)]; }
      if (dir && v3.len(dir) < 1e-6) dir = null;
      if (!dir) dir = target && v3.dist(target, origin) > 1e-3 ? v3.sub(target, origin) : isPlayer || !originIn ? cam.forward : [0, 0, 1];
      dir = v3.norm(dir);
      if (target && !item && isPlayer && !opts.dir) dir = v3.norm(v3.sub(target, origin));

      const npcId = opts.key ?? opts.id ?? opts.casterId ?? opts.npcId ?? (typeof opts.npc !== 'object' ? opts.npc : opts.npc?.id) ?? opts.caster?.id ?? (typeof opts.caster !== 'object' ? opts.caster : undefined) ?? opts.instigator?.id ?? (typeof opts.instigator !== 'object' ? opts.instigator : undefined) ?? opts.owner;
      const key = isPlayer ? 'player' : npcId !== undefined && npcId !== null && typeof npcId !== 'object' ? 'npc:' + npcId : npc ? 'npc' : 'src:' + (opts.key || source);
      const c = { spell: id, opts, source: typeof source === 'object' ? 'npc' : source, npc, isPlayer, key, origin, eye: origin, dir, target, item, followObj };
      c.cheap = npc && !opts.full;
      if (isPlayer) {
        c.tip = playerTip; c.follow = playerTip;
        const fixed = opts.dir || target ? dir : null;
        c.aimDir = () => fixed || cam.forward;
        // Carried objects follow the live view; an off-centre click keeps its angular offset.
        let rel = null;
        if (fixed && opts.live) rel = [v3.dot(fixed, cam.right), v3.dot(fixed, cam.up), v3.dot(fixed, cam.forward)];
        c.view = () => {
          if (!fixed) return [cam.position, cam.forward];
          if (!rel) return [cam.position, fixed];
          const r = cam.right, u = cam.up, f = cam.forward;
          return [cam.position, v3.norm([0, 1, 2].map((i) => r[i] * rel[0] + u[i] * rel[1] + f[i] * rel[2]))];
        };
        c.gesture = (g, w, p) => M.wand.gesture(g, w, p, byId[id]?.hue ?? 0);
      } else {
        let offv = null; if (followObj) { const b = followObj(); if (b) offv = v3.sub(origin, b); }
        c.tip = followObj && offv ? () => { const b = followObj(); return b ? v3.add(b, offv) : c.lastTip || origin; } : () => origin;
        if (followObj) { const t0 = c.tip; c.tip = () => (c.lastTip = t0()); c.follow = () => { const b = followObj(); return b ? v3.add(b, offv || [0, 0, 0]) : null; }; }
        c.aimDir = () => dir; c.view = () => [c.tip(), dir]; c.gesture = () => {};
        if (key === 'npc' && id !== 'shield') c.key = 'npc#' + (M._n = (M._n || 0) + 1);
        if (key === 'npc' && id === 'lumos' && !c.follow) c.opts = { duration: 12, ...opts };
      }
      if (npc && id === 'shield' && c.key === 'npc') { const f = opts.follow || opts.npc || opts.caster || opts.agent; if (f && typeof f === 'object') { M._keys ||= new WeakMap(); if (!M._keys.has(f)) M._keys.set(f, 'npc@' + (M._n = (M._n || 0) + 1)); c.key = M._keys.get(f); } }
      c.aimPoint = (max = 30) => {
        if (target) { const d = v3.sub(target, c.eye), L = v3.len(d) || 1, n = v3.scale(d, 1 / L), h = M.world.cast(c.eye, n, L + 0.3); return h && h.distance > L - 0.5 ? { point: h.point, normal: h.normal, distance: h.distance, hit: true, water: !!h.water } : { point: target, normal: v3.scale(n, -1), distance: L, hit: false }; }
        const d = c.aimDir(), o = isPlayer ? cam.position : origin, h = M.world.cast(o, d, max);
        return h ? { point: h.point, normal: h.normal, distance: h.distance, hit: true, water: !!h.water } : { point: v3.mad(o, d, max), normal: v3.scale(d, -1), distance: max, hit: false };
      };
      c.effect = (position, extra = {}) => {
        if (opts.silent) return;
        ctx.events.emit('magic:effect', { spell: id, position: [position[0], position[1], position[2]], origin: origin.slice(), dir: dir.slice(), source: c.source, ...(npcId !== undefined && typeof npcId !== 'object' ? { caster: npcId } : {}), ...extra });
      };

      let h;
      try {
        if (npc && c.cheap && id !== 'shield' && id !== 'lumos' && id !== 'nox') {
          // NPCs may still work real objects when they name one explicitly (or ask with interact:true), within a small budget.
          const wantsReal = known && (item || opts.interact) && ['incendio', 'accio', 'levioso', 'reparo', 'alohomora'].includes(id) && M.objects.held.size < 16 && v3.dist(origin, cam.position) < 60;
          if (wantsReal) { if (id === 'levioso') c.opts = { duration: 5, ...opts }; h = spells[id](c); }
          else if (id === 'patronus' && opts.full !== false && opts.corporeal) h = spells[id](c);
          else h = npcCast(id, c);
        } else if (!known) h = npcCast(id, c);
        else {
          if (npc && id === 'lumos') { let n = 0; for (const k of M.lights.keys()) if (k !== 'player') n++; if (n > 24 || v3.dist(origin, cam.position) > 120) return { spell: id, active: false, culled: true, position: origin, stop() {} }; }
          h = spells[id](c);
        }
      } catch (err) { ctx.error(err); return null; }
      fx.dirty = true;
      if (h && !h.stop) { h.stop = h.release || h.cancel || (() => { c.cancelled = true; }); }
      if (h && !h.cancel) h.cancel = h.stop;
      return h;
    }
    M.cast = cast;

    // ------------------------------------------------------------ selection & enabling
    const select = (s) => {
      let id = norm(s); if (!byId[id]) return false;
      if (id !== M.selected) {
        if (M.runes.cur) endStroke();
        M.selected = id;
        ctx.events.emit('magic:select', { spell: id, id, name: byId[id].en, nameZh: byId[id].zh, nameEn: byId[id].en, zh: byId[id].zh, en: byId[id].en, key: byId[id].key, index: byId[id].index, info: byId[id] });
        M.wand.gesture('tap', 0.06, 0.35, byId[id].hue);
      }
      showIndicator();
      return true;
    };
    const cycle = (d = 1) => { const i = cycleList.indexOf(M.selected === 'nox' ? 'lumos' : M.selected); select(cycleList[(i + d + cycleList.length) % cycleList.length]); return M.selected; };

    const gameplay = () => { const g = ctx.services.get('gameplay'); return g && !g.placeholder ? g : null; };
    const setEnabled = (on) => {
      on = !!on; M.explicit = true;
      if (on === M.enabled) return on;
      M.enabled = on;
      if (!on) { releaseInput(); if (!ctx.clock.frozen) M.pendingDrop = 0.5; }
      else { M.pendingDrop = 0; showIndicator(); }
      ctx.events.emit('magic:enabled', { enabled: on });
      return on;
    };
    const firstPerson = () => {
      const g = gameplay(); if (!g) return true;
      let mode = g.mode; try { if (typeof mode === 'function') mode = mode.call(g); } catch { mode = null; }
      mode = String(mode?.id ?? mode ?? '').toLowerCase();
      if (/cine|owl|director|lapse|spectat|photo|third/.test(mode)) return false;
      const pl = typeof g.player === 'function' ? g.player() : g.player;
      if (g.thirdPerson || pl?.thirdPerson || g.firstPerson === false) return false;
      // a chase camera sits well away from the body it follows
      const eye = toVec(pl?.eye) || null;
      if (eye && pl?.active !== false && /fly|broom/.test(mode + (g.submode || '')) && v3.dist(eye, cam.position) > 2.5) return false;
      return true;
    };
    M.showWand = ctx.params.has('wand') && ctx.params.get('wand') !== '0';

    // ------------------------------------------------------------ indicator (only without a gameplay UI)
    let ind = null, indT = 0;
    function showIndicator(text) {
      if (gameplay() || (ctx.isCapture && !ctx.params.has('ui'))) return;
      if (!ind) {
        ind = ctx.ui.panel('passthrough', 'position:absolute;right:34px;bottom:28px;text-align:right;font-family:Georgia,"Songti SC","Noto Serif SC",serif;color:#d9c7a0;text-shadow:0 1px 3px #000,0 0 12px rgba(0,0,0,.6);opacity:0;transition:opacity .8s;pointer-events:none;letter-spacing:.12em');
      }
      const d = byId[M.selected];
      ind.innerHTML = `<div style="font-size:16px">${text || (globalThis.hogwartsLang ? globalThis.hogwartsLang.tr(d.zh, d.en) : d.zh)}</div><div style="font-size:12px;font-style:italic;opacity:.75;margin-top:2px">${globalThis.hogwartsLang ? '' : d.en} <span style="font-style:normal;opacity:.7;border:1px solid rgba(217,199,160,.4);padding:0 5px;margin-left:6px;font-size:11px">${d.key}</span></div>`;
      ind.style.transition = 'opacity .25s'; ind.style.opacity = '0.85'; indT = 2.6;
    }

    // ------------------------------------------------------------ input
    const I = ctx.input, mouse = I.mouse;
    const inp = { down: false, t: 0, moved: 0, btn: -1, drawing: false, captured: false, cur: [0.5, 0.5], holdCast: false };
    const canAct = () => M.enabled && !ctx.clock.frozen;
    const aimRay = () => (mouse.locked || inp.centred ? { origin: cam.position.slice(), dir: cam.forward } : cam.ray(clamp(mouse.x, 0, 1), clamp(mouse.y, 0, 1)));
    const playerCast = (id, extra = {}, ray) => {
      const o = { source: 'player', ...extra };
      if (ray && !mouse.locked) { o.dir = ray.dir; o.live = true; }
      return cast(id, o);
    };
    const quick = (id, alt) => {
      if (!canAct()) return;
      inp.centred = true;
      if (id === 'lumos') { if (M.lights.has('player')) { cast('nox', { source: 'player' }); return; } }
      select(id);
      if (id === 'runes' && !alt) return;
      playerCast(id, { ...(alt || {}) });
    };
    const endStroke = () => {
      const c = M.runes.cur, g = c?.g; const moved = M.runes.finish(); inp.drawing = false; M.wand.aim = null; M.wand.hold = 0;
      if (moved > 0 && g) ctx.events.emit('magic:effect', { spell: 'runes', position: g.center.slice(), source: 'player', freehand: true });
      return moved;
    };
    const releaseInput = () => { if (inp.drawing) endStroke(); inp.down = false; inp.captured = false; inp.btn = -1; };

    const ALT = { KeyL: ['shield'], KeyZ: ['tempestas'], KeyU: ['runes', { assisted: true }], KeyF: ['incendio', { extinguish: true }], KeyB: ['accio', { mode: 'come' }], KeyG: ['levioso', { anchor: true, duration: 30 }], KeyX: ['dismiss'], KeyK: ['nox', { all: true }], KeyY: ['patronus', { force: true }] };
    for (const d of table) {
      if (d.shift || d.id === 'nox') continue;
      I.bind('magic_' + d.id, d.code, (e) => {
        if (!canAct()) return;
        if (e?.shiftKey && ALT[d.code]) { const [id, o] = ALT[d.code]; if (id === 'dismiss') return dismissAll(); quick(id, o || {}); return; }
        quick(d.id);
      }, `${d.zh} ${d.en}`);
    }
    // listing-only entries so help overlays that read input actions also show the Shift combinations
    for (const d of table) if (d.shift) I.bind('magic_' + d.id, 'Shift+' + d.code.replace('Key', ''), () => {}, `${d.zh} ${d.en}`);
    I.bind('magic_prev', 'BracketLeft', (e) => { if (!canAct()) return; const cr = M.carry.get('player'); if (cr) cr.dist = Math.max(1.2, cr.dist - 0.6); else cycle(-1); }, '上一个咒语 Previous spell');
    I.bind('magic_next', 'BracketRight', (e) => { if (!canAct()) return; const cr = M.carry.get('player'); if (cr) cr.dist = Math.min(14, cr.dist + 0.6); else cycle(1); }, '下一个咒语 Next spell');
    function dismissAll() {
      M.carry.get('player')?.drop(); for (const f of [...M.flock]) if (f.key === 'player') f.land(true);
      M.patroni.get('player')?.dismiss(); M.luminas.slice().forEach((l) => l.stop()); M.runes.clear(false); M.shields.stop('player');
      for (const e of M.effects.list) if (e.tag === 'ventus' && e.t < e.dur - 1) e.dur = e.t + 1;
    }

    const secondary = (ray) => {
      const cr = M.carry.get('player');
      if (cr) return cr.drop(1);
      const id = M.selected;
      if (id === 'runes') { M.runes.dismissLast(); return; }
      if (id === 'accio') { const mine = M.flock.filter((f) => f.key === 'player' && !f.landing); if (mine.length) return mine.forEach((f, i) => M.effects.add({ dur: i * 0.08 + 0.01, end: () => f.land(true) })); }
      if (id === 'incendio') return playerCast('incendio', { extinguish: true }, ray);
      if (id === 'lumina' && M.luminas.length) return M.luminas.shift().stop();
      if (id === 'patronus' && M.patroni.get('player') && !M.patroni.get('player').dead) return M.patroni.get('player').dismiss();
      if (id === 'reparo') { // break what you point at, so there is something to mend
        const r = ray || aimRay(), it = M.objects.pick(r.origin, r.dir, 18, (i) => M.objects.can(i, 'break') && !i.state?.broken);
        if (it) { M.wand.gesture('thrust', 0.12, 1, 2); const p = itemPos(it); M.kit.comet((u) => v3.lerp(playerTip(), p, u), { dur: 0.2, c: [1, 0.5, 0.3], w: 0.012, onArrive: () => { M.kit.impact(p, null, [1, 0.55, 0.3], { power: 0.5 }); M.objects.act(it, 'break', { source: 'player', spell: 'reparo', dir: r.dir }); } }); return; }
      }
      if (M.lights.has('player')) return cast('nox', { source: 'player' });
    };
    const primary = (ray) => {
      const cr = M.carry.get('player'); if (cr) return cr.drop(0);
      return playerCast(M.selected, {}, ray);
    };
    const strokeRay = () => (mouse.locked ? cam.ray(inp.cur[0], inp.cur[1]) : cam.ray(mouse.x, mouse.y));

    I.on('mousedown', (e) => {
      if (!canAct() || (e.button !== 0 && e.button !== 2)) return false;
      inp.down = true; inp.btn = e.button; inp.t = performance.now(); inp.moved = 0; inp.centred = false; inp.holdCast = false;
      if (e.button === 0 && M.selected === 'runes' && !M.carry.get('player')) {
        inp.cur = [0.5, 0.5]; const r = strokeRay();
        if (M.runes.begin(r.origin, r.dir)) { inp.drawing = true; inp.captured = true; M.wand.hold = 0.6; M.wand.hue = 0; }
        return true;
      }
      if (mouse.locked && e.button === 0) {
        const had = M.carry.get('player'); primary(null); inp.consumed = true; inp.holdCast = !had && M.selected === 'levioso';
      } else if (mouse.locked && e.button === 2) { secondary(null); inp.consumed = true; }
      else inp.consumed = false;
      return false;
    }, 10);
    I.on('mousemove', (e) => {
      if (!inp.down) return false;
      const dx = e.movementX || 0, dy = e.movementY || 0; inp.moved += Math.abs(dx) + Math.abs(dy);
      if (inp.captured) {
        // While drawing, the mouse steers a pen across the view instead of turning the head.
        if (mouse.locked) { const cv = ctx.engine?.canvas, w = cv?.clientWidth || innerWidth, h = cv?.clientHeight || innerHeight; inp.cur[0] = clamp(inp.cur[0] + (dx / w) * 1.1, 0.05, 0.95); inp.cur[1] = clamp(inp.cur[1] + (dy / h) * 1.1, 0.05, 0.95); }
        mouse.dx = 0; mouse.dy = 0;
        return true;
      }
      return false;
    }, 10);
    I.on('mouseup', (e) => {
      if (!inp.down || e.button !== inp.btn) return false;
      const held = (performance.now() - inp.t) / 1000, click = inp.moved < 8 && held < 0.6;
      inp.down = false; inp.btn = -1;
      if (inp.captured) {
        inp.captured = false; const moved = M.runes.cur ? M.runes.cur.moved : 0;
        endStroke();
        if (moved < 0.06 && canAct()) { const r = aimRay(); if (click || held < 0.6) playerCast('runes', { assisted: true }, r); }
        return true;
      }
      if (!canAct()) return false;
      if (inp.consumed) { inp.consumed = false; if (inp.holdCast && held > 0.45) { const cr = M.carry.get('player'); if (cr) cr.drop(0); else inp.dropOnGrab = fx.time; } inp.holdCast = false; return false; }
      if (click) { const r = aimRay(); if (e.button === 0) primary(r); else secondary(r); }
      return false;
    }, 10);

    // ------------------------------------------------------------ per-frame
    M.tick = (dt) => {
      const frozen = ctx.clock.frozen && dt <= 0;
      // default enablement when nobody is directing us
      if (!M.explicit) { const g = gameplay(); const want = g ? /explore|walk|first/i.test(String(g.mode || '')) : !ctx.isCapture; if (want !== M.enabled) { M.enabled = want; if (want) showIndicator(); } }
      if (ind && indT > 0) { indT -= ctx.clock.realDt; if (indT <= 0 || !M.enabled) { ind.style.transition = 'opacity 1.2s'; ind.style.opacity = M.enabled && !gameplay() ? '0.28' : '0'; if (!M.enabled) indT = 0; } }
      if (gameplay() && ind) { ind.remove(); ind = null; }

      if (!frozen) {
        const vis = ctx.isCapture ? M.showWand : M.forceWand ?? (M.enabled && M.wandAllowed !== false && firstPerson());
        if (vis && !M.wand.want && ctx.isCapture) M.wand.snap = true;
        if (!vis && ctx.isCapture) M.wand.snap = true;
        M.wand.setVisible(!!vis);
        if (M.pendingDrop > 0 && (M.pendingDrop -= dt) <= 0 && !M.enabled) {
          // Leaving play (not merely opening a menu or freezing) puts the wand away.
          const g = gameplay(); if (!g || !/explore|fly|freeze/.test(String(g.mode))) { M.carry.get('player')?.drop(); M.lights.get('player')?.handle.stop(); M.shields.stop('player'); }
        }
        if (inp.drawing) {
          if (!canAct()) releaseInput();
          else { mouse.dx = mouse.dy = 0; const r = strokeRay(); M.runes.extend(r.origin, r.dir, Math.max(dt, 1e-3)); if (M.runes.cur) M.wand.aim = M.runes.cur.sm; }
        }
        if (inp.dropOnGrab !== undefined) { const cr = M.carry.get('player'); if (cr) { cr.drop(0); inp.dropOnGrab = undefined; } else if (fx.time - inp.dropOnGrab > 1.5) inp.dropOnGrab = undefined; }
        M.wand.update(dt, false);
      }
      if (dt > 0) {
        const h = ctx.world.hour; if (M._hour !== undefined && Math.abs(h - M._hour) > 0.5 && Math.abs(h - M._hour) < 23.5) M.props.settleClock(true); M._hour = h;
        if ((M._surveyT = (M._surveyT || 0) - dt) < 0) { M._surveyT = 1.5; try { M.objects.survey(); } catch {} }
        M.effects.update(dt); M.shields.update(dt); M.props.update(dt); fx.update(dt);
      }
      // distance culling of flames and shields must follow a moving observer even while time is frozen
      if (frozen && M._lastCam && v3.dist(M._lastCam, cam.position) > 4) fx.dirty = true;
      if (dt > 0 || fx.dirty) { M._lastCam = cam.position.slice(); fx.begin(); M.props.draw(fx); M.effects.draw(fx); M.shields.draw(fx); fx.end(); }
    };
    // A cast issued before the first wand update, or right after a camera cut, still needs a correct tip.
    M.wand.ensure = () => {
      const w = M.wand; if (ctx.clock.frozen && w.q) return;
      if (!w.q || (w.prev && v3.dist(w.prev.p, cam.position) > 1.5) || (w.prev && Math.abs(w.prev.yaw - cam.yaw) + Math.abs(w.prev.pitch - cam.pitch) > 0.3)) { w.want = true; w.snap = true; w.prev = null; w.update(0, false); }
    };

    // ------------------------------------------------------------ events
    const E = ctx.events;
    E.on('magic:cast', (e) => { if (!e) return; if (typeof e === 'string') cast(e, {}); else cast(e.spell ?? e.id ?? e.name, e); });
    E.on('magic:letter', (e) => letter.fly(e || {}));
    E.on('fx:burst', (e) => { if (e) M.burst(e.kind || e.type, e.position || e.pos, e); });
    E.on('magic:stop', (e) => { if (!e) return; const id = e.key ?? e.id ?? e.caster ?? e.npcId; const k = id === undefined || id === 'player' ? 'player' : 'npc:' + id; if (!e.spell || norm(e.spell) === 'shield') M.shields.stop(k); if (!e.spell || norm(e.spell) === 'lumos') M.lights.get(k)?.handle.stop(); M.carry.get(k)?.drop(); });
    E.on('time:set', () => { M.jumpT = fx.time; M.props.settleClock(true); fx.dirty = true; });
    E.on('interact:levitate', (e) => { if (e?.item && !e.item.magicProp && e.item.actions?.repair && !M.objects.homes.has(e.id)) { const p = itemPos(e.item); if (p) M.objects.homes.set(e.id, p.slice()); } });
    E.on('time:freeze', () => { M.anchorTip = playerTip().slice(); releaseInput(); });

    // ------------------------------------------------------------ public API
    const api = {
      cast,
      /** True when cast() understands this id (including the NPC practice ids). */
      canCast: (s) => { const id = norm(s); return !!id && (!!spells[id] || EXTRA.has(id)); },
      supports: (s) => api.canCast(s), has: (s) => api.canCast(s),
      /** Shorthand for crowd code: npcCast(id, origin, dir, opts). */
      npcCast: (id, origin, dir, o = {}) => cast(o.spell || 'practice', { ...o, source: 'npc', id, origin, dir }),
      spells: table,
      spellIds: table.map((d) => d.id),
      getSpellInfo: (id) => byId[norm(id)] || null,
      select, cycle, next: () => cycle(1), prev: () => cycle(-1),
      get selected() { return M.selected; },
      get current() { return M.selected; },
      setEnabled, enable: () => setEnabled(true), disable: () => setEnabled(false),
      get enabled() { return M.enabled; }, isEnabled: () => M.enabled,
      spawnLight(o = {}) {
        const p = toVec(o.position ?? o.pos) || (typeof o.follow === 'function' ? toVec(o.follow()) : null); if (!p) return null;
        let color = o.color; try { color = color == null ? [1, 0.8, 0.55] : toLinear(color); } catch { color = [1, 0.8, 0.55]; }
        const follow = typeof o.follow === 'function' ? () => toVec(o.follow()) : undefined;
        return fx.spawnLight({ ...o, position: p, color, intensity: o.intensity ?? 10, radius: o.radius ?? o.range ?? 10, life: o.life ?? o.duration ?? 1, follow, raw: true });
      },
      get letter() { return letter.state; },
      sendLetter: (o) => letter.fly(o), flyLetter: (o) => letter.fly(o),
      burst: (kind, position, o) => (typeof kind === 'object' && kind ? M.burst(kind.kind, kind.position, kind) : M.burst(kind, position, o || {})),
      burstKinds: M.burst.kinds,
      /** Convenience for crowds: shield(id, followFnOrObject, on=true, opts). */
      shield(id, follow, on = true, o = {}) { if (on && typeof on === 'object') { o = on; on = true; } if (!on) return M.shields.stop(typeof id === 'object' ? M._keys?.get(id) : 'npc:' + id); return cast('shield', { source: 'npc', id: typeof id === 'object' ? undefined : id, follow: follow ?? (typeof id === 'object' ? id : undefined), ...o }); },
      stop(id) { E.emit('magic:stop', { id }); },
      get lumosActive() { return M.lights.has('player'); },
      get carrying() { const c = M.carry.get('player'); return c ? c.item?.id ?? true : null; },
      get patronus() { const p = M.patroni.get('player') || [...M.patroni.values()].pop(); return p && !p.dead ? { position: p.pos, forward: p.forward, active: true, scale: p.scale } : { active: false, position: null }; },
      get wandTip() { return playerTip().slice(); },
      get wandVisible() { return M.wand.visible; },
      showWand(on = true, o = {}) { M.showWand = !!on; M.forceWand = ctx.isCapture ? undefined : on === null ? undefined : !!on; if (o.hand !== undefined) M.wand.showHand = !!o.hand; M.wand.want = !!on; M.wand.snap = true; M.wand.update(0, false); fx.dirty = true; },
      runes: { sigils: SIGIL_NAMES.slice(), draw: (points, o) => M.runes.stroke(points.map(toVec), o), inscribe: (center, normal, o) => { const g = M.runes.inscribe(center, normal, o); return { center: g.center, sigil: g.sigil, dismiss: () => (g.dying = true) }; }, clear: () => M.runes.clear(false),
        begin: (o, d) => M.runes.begin(o, d), extend: (o, d, dt) => M.runes.extend(o, d, dt), end: () => endStroke() },
      dismiss: dismissAll,
      clear() { clearAll(); },
      get sites() { return M.sites.map((s) => ({ ...s })); },
      resetProps() { M.carry.forEach((c) => c.drop()); M.props.reset(); },
      /** Let other code (or tests) add interactive props from the built-in set. */
      addProp: (type, position, o) => M.props.place(type, position, o)?.item || null,
      get stats() { return { particles: fx.count, effects: M.effects.list.length, swarms: fx.swarms.length, lights: fx.lights.length + fx.frameLights.length / 8, shields: M.shields.list.size, strands: fx.n.strand }; },
      controls: CONTROLS,
    };
    function clearAll() {
      releaseInput(); M.effects.clear(); M.shields.clear(); M.lights.clear(); M.carry.clear(); M.patroni.clear(); M.flock.length = 0; M.luminas.length = 0; fx.clear();
      M.wand.hold = 0; M.wand.aim = null; M.wand.idleGlow = 0; M.wand.g = null; M.wand.glow = M.wand.glowT = 0;
    }
    Object.defineProperty(api, '_M', { value: M, enumerable: false });
    Object.defineProperty(letter.state, '_src', { value: null, enumerable: false, writable: true });
    M.api = api;
    ctx.services.provide('magic', api);

    // ------------------------------------------------------------ stats & controls
    ctx.stats('extraParticles_magic', () => fx.count);
    ctx.stats('magicEffects', () => M.effects.list.length + M.shields.list.size);
    const demo = (id, o = {}) => { if (ctx.clock.frozen) ctx.clock.freeze(false); return cast(id, { source: 'player', auto: true, ...o }); };
    const ctl = (k, d) => ctx.control(k, d);
    ctl('intensity', { type: 'range', label: '魔法辉光 Spell glow', min: 0.2, max: 3, step: 0.05, get: () => fx.intensity, set: (v) => { fx.intensity = v; } });
    ctl('lightScale', { type: 'range', label: '魔法照明 Spell light', min: 0, max: 3, step: 0.05, get: () => fx.lightScale, set: (v) => { fx.lightScale = v; } });
    ctl('density', { type: 'range', label: '粒子密度 Particle density', min: 0.2, max: 2, step: 0.1, get: () => fx.density, set: (v) => { fx.density = v; } });
    ctl('lumos', { type: 'range', label: '荧光亮度 Lumos strength', min: 0.2, max: 3, step: 0.1, get: () => M.lumosPower ?? 1, set: (v) => { M.lumosPower = v; fx.dirty = true; } });
    ctl('runeLife', { type: 'range', label: '符文留存 Rune lifetime (s)', min: 5, max: 300, step: 5, get: () => M.runes.life, set: (v) => { M.runes.life = v; } });
    ctl('hand', { type: 'toggle', label: '显示手部 Show hand', get: () => M.wand.showHand, set: (v) => { M.wand.showHand = !!v; } });
    ctl('wand', { type: 'toggle', label: '显示魔杖 Show wand', get: () => M.wandAllowed !== false, set: (v) => { M.wandAllowed = !!v; } });
    for (const id of ['patronus', 'lumina', 'runes', 'ventus', 'tempestas', 'incendio', 'accio', 'lumos']) ctl('cast_' + id, { type: 'button', label: `${byId[id].zh} ${byId[id].en}`, action: () => demo(id, id === 'runes' ? { size: 1.4, distance: 5 } : {}) });
    ctl('letter', { type: 'button', label: '飞信 Flying letter', action: () => { if (ctx.clock.frozen) ctx.clock.freeze(false); letter.fly({}); } });
    ctl('clear', { type: 'button', label: '清除魔法 Clear magic', action: clearAll });
    ctl('resetProps', { type: 'button', label: '复位道具 Reset props', action: () => api.resetProps() });
  },

  start(ctx) {
    const M = this.M;
    if (!ctx.params.has('nomagicprops') && ctx.params.get('magicprops') !== '0') {
      try { M.sites = scatterProps(M); } catch (e) { ctx.error(e); }
    }
    M.props.settleClock(true);
    try { M.objects.survey(); } catch (e) { ctx.error(e); }
  },
  update() {}, // the host decays its per-module timing only in this hook
  lateUpdate(dt) { this.M.tick(dt); },
};

const CONTROLS = [
  ['Left mouse', '施放当前咒语', 'Cast the selected spell'],
  ['Left mouse (hold) on Levioso', '按住搬运，松开放下；单击拾取，再单击放下', 'Hold to carry and release to drop, or click to pick up and click to drop'],
  ['Right mouse', '取消 / 反向施咒（投掷、收回书本、熄灭、击碎）', 'Cancel or counter-cast (throw, send books home, snuff flames, break)'],
  ['Left drag (Runes)', '在空中书写；单击自动铭刻法印', 'Draw in the air; a click inscribes a sigil'],
  ['[ / ]', '切换咒语；搬运时拉近 / 推远', 'Cycle spells; pull / push while carrying'],
  ...DEFS.filter((d) => d[0] !== 'nox').map((d) => [keyLabel(d[3]), d[1], d[2]]),
  ['Shift + F', '熄灭周围火焰', 'Snuff surrounding flames'], ['Shift + B', '将单个物体召至身前', 'Summon one object to hand'], ['Shift + G', '令物体原地悬浮', 'Leave an object hovering in place'],
  ['Shift + K', '熄灭周围所有灯光', 'Douse every nearby light'], ['Shift + X', '解除所有持续中的魔法', 'Dismiss all lingering magic'], ['Shift + Y', '重新召唤守护神', 'Call the guardian anew'],
].map(([key, zh, en]) => ({ key, zh, en }));
