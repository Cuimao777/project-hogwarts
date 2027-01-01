#!/usr/bin/env node
// Touch controls test: headless Chrome with mobile emulation, driven by real CDP touch events.
// Usage: node tools/touch-test.mjs [--only server,main,letter,tablet,world,lite,desktop] [--modules a,b] [--shots dir] [--keep dir] [--lite file] [--json out.json]
import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { startServer, ROOT } from './server.mjs';
import { launchBrowser } from './browser.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
if (args.includes('--help')) { console.log('node tools/touch-test.mjs [--only server,main,letter,tablet,world,lite,desktop] [--modules a,b] [--shots tmp/touch/shots] [--keep captures/touch] [--lite file] [--json out.json]'); process.exit(0); }
const ONLY = (opt('only', 'server,main,letter,tablet,world,lite,desktop')).split(',');
const SHOTS = path.resolve(ROOT, opt('shots', 'tmp/touch/shots'));
const KEEP = opt('keep') ? path.resolve(ROOT, opt('keep')) : null;
const WORLD = opt('modules', 'terrain,castle,water');
const BASE = 'gameplay,gameplay-touch,water-physics,water-magic,gameplay-cinema';
fs.mkdirSync(SHOTS, { recursive: true }); if (KEEP) fs.mkdirSync(KEEP, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
let section = '';
const check = (name, ok, info) => {
  results.push({ section, name, ok: !!ok, info });
  console.log(`${ok ? 'PASS' : 'FAIL'} [${section}] ${name}${info !== undefined ? ' ' + JSON.stringify(info) : ''}`);
  return !!ok;
};
const UA = {
  phone: 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
  tablet: 'Mozilla/5.0 (Linux; Android 15; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
};

// Stand-ins so that NPC and owl modes can be exercised without the heavy character modules.
const MOCK = `
const S = E.services, M = window.__mock = { used: 0 };
const p0 = g.player.position;
const npc = { id: 7, name: 'Elowen Marsh', nameZh: '艾洛温', house: 'ravenclaw', year: 4, role: 'student', position: [p0[0], p0[1], p0[2] - 30], forward: [0, 0, 1], state: 'walk', goal: { activity: 'charms', room: 'charms_classroom' }, room: 'ext:front_lawn', moving: false };
M.npc = npc;
if (!S.has('npcs')) S.provide('npcs', { count: () => 1, get: (id) => (id === 7 ? npc : null), query: () => [npc], nearest: () => npc, list: () => [npc],
  getSchedule: () => [[0, 7, 'sleep', 'ravenclaw_dorm_3'], [7.5, 8.75, 'breakfast', 'great_hall'], [9, 12, 'potions', 'potions_classroom'], [12.5, 13.5, 'lunch', 'great_hall'], [14, 18, 'charms', 'charms_classroom'], [18, 20, 'dinner', 'great_hall'], [20, 24, 'study', 'library']].map(([start, end, activity, room]) => ({ start, end, activity, room })) }, 'mock');
const owls = Array.from({ length: 4 }, (_, i) => ({ id: i, a: i * 1.5, position: [0, 160, 200], forward: [1, 0, 0], velocity: [10, 0, 0], state: 'glide', carrying: false }));
let poss = null, steer = null;
if (!S.has('owls')) S.provide('owls', { list: () => owls.map((o) => o.id), get: (id) => owls[id], possess: (id) => { poss = id; return true; }, release: () => { poss = null; }, steer: (id, s) => { steer = s; } }, 'mock');
const step = (dt) => {
  if (npc.moving) { npc.position[0] += npc.forward[0] * 1.2 * dt; npc.position[2] += npc.forward[2] * 1.2 * dt; npc.position[1] = E.terrain.heightAt(npc.position[0], npc.position[2]); }
  for (const o of owls) {
    if (poss === o.id && steer) { o.forward = steer.dir; o.velocity = steer.dir.map((v) => v * steer.speed); o.position = o.position.map((v, i) => v + o.velocity[i] * dt); continue; }
    o.a += dt * 0.08; o.position = [Math.cos(o.a) * 150, 170, 250 + Math.sin(o.a) * 150]; o.forward = [-Math.sin(o.a), 0, Math.cos(o.a)]; o.velocity = o.forward.map((v) => v * 12);
  }
};
step(0.01); E.systems.push({ owner: 'mock', fn: step });
M.fx = []; E.events.on('magic:effect', (e) => { if (e.source === 'player' || e.source === undefined) M.fx.push({ spell: e.spell, dir: e.dir, free: !!e.freehand }); });
`;

async function open({ w = 844, h = 390, kind = 'phone', dpr = 2 } = {}) {
  const b = await launchBrowser({ width: w, height: h });
  const errors = [];
  b.onLog = (l) => {
    if (/error|exception/.test(l.level) || (l.level === 'warning' && /\[touch\]/.test(l.text))) {
      if (/favicon|__save|403/.test(l.text + l.url)) return;
      errors.push(l.text); console.log(`  [${l.level}] ${l.text.slice(0, 300)}`);
    }
  };
  const metrics = (W, H) => b.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: dpr, mobile: true, screenOrientation: W > H ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  if (kind !== 'desktop') {
    await metrics(w, h);
    await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await b.send('Emulation.setUserAgentOverride', { userAgent: UA[kind], platform: 'Linux armv81' });
  }
  const ev = (s, t = 60000) => b.eval(`(async()=>{ const h=window.hogwarts, E=h.engine, g=h.service('gameplay'), G=g&&g.debug, T=h.service('touch'), m=h.service('magic'), C=h.service('cinematics'), Lt=h.service('letter'), $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]; ${s} })()`, t);
  const until = async (expr, ms = 8000) => { const t0 = Date.now(); for (;;) { if (await ev(`return !!(${expr})`)) return true; if (Date.now() - t0 > ms) return false; await sleep(100); } };

  // fingers
  const F = new Map();
  const send = (type, pts) => b.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([id, p]) => ({ id, x: p[0], y: p[1], radiusX: 4, radiusY: 4, force: 1 })) });
  const down = async (id, x, y) => { F.set(id, [x, y]); await send('touchStart', [...F]); };
  const move = async (id, x, y) => { F.set(id, [x, y]); await send('touchMove', [...F]); };
  const up = async (id) => { const p = F.get(id); if (!p) return; F.delete(id); await send('touchEnd', F.size ? [[id, p]] : []); };
  const glide = async (id, x, y, n = 8, ms = 16) => { const [x0, y0] = F.get(id); for (let i = 1; i <= n; i++) { await move(id, x0 + ((x - x0) * i) / n, y0 + ((y - y0) * i) / n); await sleep(ms); } };
  const tap = async (x, y, wait = 250) => { await down(9, x, y); await sleep(50); await up(9); await sleep(wait); };
  const drag = async (x0, y0, x1, y1, n = 10) => { await down(8, x0, y0); await glide(8, x1, y1, n); await sleep(30); await up(8); await sleep(150); };
  const rect = (sel) => b.eval(`(()=>{ const e=document.querySelector(${JSON.stringify(sel)}); if(!e) return null; const r=e.getBoundingClientRect(); if(!r.width) return null; const x=r.x+r.width/2, y=r.y+r.height/2, top=document.elementFromPoint(x,y); return {x,y,w:r.width,h:r.height,l:r.left,t:r.top,r:r.right,b:r.bottom,hit:!!top&&(top===e||e.contains(top)), top: top? (top.className&&top.className.baseVal===undefined?top.className:top.tagName)+'#'+(top.dataset?.tc||top.dataset?.id||''):''}; })()`);
  const sel = (s) => (/^[.#[]/.test(s) ? s : `[data-tc="${s}"]`);
  const at = async (s) => {
    let r = await rect(sel(s));
    for (let i = 0; !r && i < 20; i++) { await sleep(100); r = await rect(sel(s)); }
    if (!r) throw new Error(`no element ${s}`);
    if (!r.hit) { await b.eval(`document.querySelector(${JSON.stringify(sel(s))}).scrollIntoView({block:'nearest'})`); await sleep(100); r = await rect(sel(s)); }
    if (!r.hit) check(`reachable ${s}`, false, r.top);
    return r;
  };
  const press = async (s, wait) => { const r = await at(s); await tap(r.x, r.y, wait); return r; };
  const holdFor = async (s, ms) => { const r = await at(s); await down(7, r.x, r.y); await sleep(ms); await up(7); await sleep(150); };
  const stick = async (dx, dy, id = 1) => { const r = await rect('.tc-stick'); await down(id, r.x, r.y); await glide(id, r.x + dx, r.y + dy, 5); return r; };
  const shot = async (name, keep) => {
    const img = await b.screenshot({ format: 'jpeg', quality: 86 });
    fs.writeFileSync(path.join(SHOTS, name + '.jpg'), img);
    if (keep && KEEP) fs.writeFileSync(path.join(KEEP, name + '.jpg'), img);
  };
  const boot = async (url, ms = 240000) => {
    await b.goto(url);
    const t0 = Date.now();
    for (;;) {
      const st = await b.eval('window.hogwarts?.status || (window.__hogwartsFatal ? "error" : "")');
      if (st === 'ready') break;
      if (st === 'error') throw new Error('boot failed: ' + (await b.eval('window.__hogwartsFatal || window.hogwarts.fatal')));
      if (Date.now() - t0 > ms) throw new Error('boot timed out');
      await sleep(300);
    }
    await sleep(1600); // loader fades
  };
  /** Visible touch controls must be on screen, finger-sized, uncovered and not overlapping. */
  const layout = async (label) => {
    await sleep(250);
    const bad = await b.eval(`(()=>{
      const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
      const els = [...document.querySelectorAll('.tc-btn, .tc-stick')].filter(vis);
      const others = [...document.querySelectorAll('.gp-side, .gp-card, .gp-lapse, .lt-corner.on, .lt-chip button, .lt.open .lt-panel')].filter(vis);
      const name = (e) => e.dataset.tc || e.dataset.id || e.className;
      const out = [];
      const R = els.map((e) => e.getBoundingClientRect());
      const ov = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 3 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 3;
      els.forEach((e, i) => { const r = R[i];
        if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(name(e) + ' offscreen');
        if (r.width < 40 || r.height < 40) out.push(name(e) + ' small ' + Math.round(r.width) + 'x' + Math.round(r.height));
        for (let j = i + 1; j < els.length; j++) if (ov(r, R[j])) out.push(name(e) + ' overlaps ' + name(els[j]));
        for (const o of others) if (ov(r, o.getBoundingClientRect())) out.push(name(e) + ' overlaps ' + name(o));
      });
      if (!els.length) out.push('no controls');
      return out; })()`);
    return check(`layout ${label}`, !bad.length, bad.length ? bad : undefined);
  };
  const inView = async (label, s) => {
    const r = await rect(s);
    const [W, H] = await b.eval('[innerWidth, innerHeight]');
    return check(`${label} fits the screen`, r && r.l >= -1 && r.t >= -1 && r.r <= W + 1 && r.b <= H + 1, r && [r.l, r.t, r.r, r.b].map(Math.round));
  };
  return { b, ev, until, down, move, up, glide, tap, drag, rect, at, press, holdFor, stick, shot, boot, layout, inView, errors, metrics, w, h };
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const ang = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// A clear patch of lawn in front of the castle.
const LAWN = `g.setMode('explore',{silent:true}); { const x=0,z=-150; g.teleport({position:[x,E.terrain.heightAt(x,z),z],feet:true,target:[x,E.terrain.heightAt(x,z)+1.6,z+50]},{mode:'explore'}); } await new Promise(r=>setTimeout(r,500)); T&&T.refresh();`;

async function main(server) {
  const P = await open();
  const { ev, until, press } = P;
  const pos = () => ev('return [...g.player.position]');
  const camPos = () => ev('return [...E.camera.position]');
  const yaw = () => ev('return E.camera.yaw');
  const mode = async (m, c = m) => { await ev(`g.setMode('${m}',{silent:true}); T.refresh();`); return until(`T.context==='${c}'`, 4000); };
  try {
    await P.boot(`${server.url}?modules=${BASE},${WORLD}&notitle&time=15&weather=partlycloudy`);
    check('auto-activates on a touch device', await ev('return !!T && document.documentElement.classList.contains("tc-on")'));
    const prof = await ev('return {q:h.service("atmosphere")?.quality, scale:E.params.get("scale"), res:[E.renderer.width,E.renderer.height], level:T.profile.level}');
    check('mobile defaults: low preset, reduced scale', prof.q === 'low' && +prof.scale < 1 && prof.res[0] < 844 * 2, prof);
    check('page guards', await ev(`const s=getComputedStyle(document.body); return /user-scalable=no/.test($('meta[name=viewport]').content) && /viewport-fit=cover/.test($('meta[name=viewport]').content) && s.userSelect==='none' && getComputedStyle($('#view')).touchAction==='none' && s.overscrollBehaviorY==='none'`));
    await ev(MOCK);

    // ---- cinematic
    check('starts in cinematic', await until(`T.context==='cinematic'`));
    await sleep(1500); await P.layout('cinematic'); await P.shot('cinematic');
    const c0 = await ev('return [C.current, C.shot?.index, C.time]');
    await press('skip');
    check('cinematic: next shot', await until(`C.current!==${JSON.stringify(c0[0])} || C.shot?.index!==${c0[1]} || C.time<${c0[2]}`, 5000));
    await ev(`C.play('blizzard')`);
    check('film controls appear', await until(`T.context==='film'`));
    await sleep(2500); await P.tap(420, 150); await P.layout('film'); await P.shot('film', true);
    await press('pause'); check('film: pause', await ev('return C.paused')); await press('pause');
    const f0 = await ev('return [C.current, C.shot.index]');
    await press('skip'); check('film: skip', await until(`C.current!=='${f0[0]}' || C.shot.index!==${f0[1]}`, 5000));
    await ev(`C.play('blizzard')`); await until(`T.context==='film'`);
    await press('exit'); check('film: exit', await until(`g.mode!=='cinematic' && !C.playing`));
    await ev(`C.play('blizzard',{direct:true})`); await until(`T.context==='film'`);
    await press('exit'); check('film played directly: exit', await until(`!C.playing && !G.external`));
    await mode('cinematic'); await sleep(500);
    await P.drag(500, 180, 600, 180); check('cinematic: drag takes over', await until(`g.submode==='free'`));
    await ev(`h.setTime(15); h.setWeather('partlycloudy',0); h.setSeason('autumn');`);

    // ---- explore
    await ev(LAWN);
    check('explore context', await until(`T.context==='walk'`));
    await sleep(800); await P.layout('explore');
    let p = await pos();
    await P.stick(0, -22); await sleep(900);
    const slow = await ev('return g.player.speed'); await P.up(1);
    check('stick walks', dist(p, await pos()) > 0.4, +slow.toFixed(2));
    await sleep(400);
    await P.stick(0, -48); await sleep(1000); const walk = await ev('return g.player.speed');
    const r = await P.rect('.tc-stick'); await P.glide(1, r.x, r.y - 85); await sleep(1200);
    const run = await ev('return [g.player.speed, T.stick.run]'); await P.up(1);
    check('analogue stick: half push is slower', slow > 0.3 && slow < walk * 0.8, [+slow.toFixed(2), +walk.toFixed(2)]);
    check('push far to run', run[1] && run[0] > walk * 1.4, +run[0].toFixed(2));
    await sleep(500); check('stick release stops', (await ev('return g.player.speed')) < 0.2);
    let y0 = await yaw(); await P.drag(520, 180, 600, 180);
    check('drag looks', ang(y0, await yaw()) > 0.15, +(ang(y0, await yaw())).toFixed(2));
    check('no pointer lock', await ev('return !document.pointerLockElement'));

    // multi-touch: move + look + jump
    await ev(LAWN);
    p = await pos(); y0 = await yaw();
    await P.stick(0, -45, 1); await P.down(2, 480, 160); await P.glide(2, 540, 160);
    const jb = await P.at('jump'); await P.down(3, jb.x, jb.y); await sleep(150);
    const mt = await ev('return {n:T.touches, air:!g.player.onGround, speed:g.player.speed}');
    await P.up(3); await P.glide(2, 580, 170); await sleep(400);
    const mt2 = await ev('return {n:T.touches, live:T.stick.live}');
    await P.up(2); await P.up(1);
    check('multi-touch: move + look + jump', mt.n === 3 && mt.air && mt.speed > 0.5 && mt2.n === 2 && mt2.live && ang(y0, await yaw()) > 0.2 && dist(p, await pos()) > 0.5, mt);
    await sleep(800);
    await press('crouch'); await sleep(500); check('crouch', await ev('return G.walker.crouch>0.8'));
    await press('crouch'); await sleep(500); check('stand from crouch', await ev('return G.walker.crouch<0.2'));

    // interaction
    await ev(LAWN);
    await ev(`const c=E.camera, f=c.forward; window.__it=E.interact.register({id:'test.lever',kind:'prop',position:[c.position[0]+f[0]*1.5,c.position[1]-0.2,c.position[2]+f[2]*1.5],radius:0.4,prompt:'扳动拉杆 Pull lever',actions:{use(){__mock.used++;}}});`);
    await until(`g.target && $('.gp-prompt.on')`); await sleep(500);
    check('prompt drops the key letter', await ev(`return getComputedStyle($('.gp-prompt .seal')).fontSize==='0px'`));
    await P.shot('explore', true);
    await press('interact'); check('interact button', await ev('return __mock.used===1'));
    await press('.gp-prompt'); check('tap the prompt', await ev('return __mock.used===2'));
    await ev(`E.interact.unregister(window.__it||'test.lever')`);

    // ---- magic
    await ev(LAWN);
    await press('cast'); check('cast Lumos', await until('m.lumosActive', 3000));
    await press('counter'); check('counter (Nox)', await until('!m.lumosActive', 3000));
    await press('spells'); check('spell picker opens', await ev(`return T.popover==='spells'`));
    await P.inView('spell picker', '.tc-pop'); await P.shot('spells', true);
    await press('[data-opt="spell:lumina"]'); check('pick a spell', await ev(`return m.selected==='lumina' && !T.popover`));
    await ev('__mock.fx.length=0');
    const cb = await P.at('cast'); await P.down(4, cb.x, cb.y); await P.glide(4, cb.x - 90, cb.y - 30);
    check('aim reticle shows', await ev(`return !$('.tc-aim').hidden`));
    await P.shot('aim'); await P.up(4);
    await until('__mock.fx.length', 3000);
    const aimed = await ev(`const f=__mock.fx[0]; if(!f||!f.dir) return null; const c=E.camera.forward, r=E.camera.right; return f.dir[0]*r[0]+f.dir[2]*r[2];`);
    check('drag-aim casts to the left', aimed !== null && aimed < -0.2, aimed);
    await ev('m.clear()');
    // levioso
    await ev(`const c=E.camera.position, f=E.camera.forward, x=c[0]+f[0]*3.5, z=c[2]+f[2]*3.5; m.addProp('crate',[x,E.terrain.heightAt(x,z),z]); m.select('levioso'); G.walker.pitch=-0.3; T.refresh();`);
    await sleep(500);
    await P.down(4, cb.x, cb.y);
    check('hold to carry (Levioso)', await until('m.carrying', 3000));
    y0 = await yaw(); await P.glide(4, cb.x - 80, cb.y); await sleep(300);
    check('steer while carrying', ang(y0, await yaw()) > 0.15 && (await ev('return !!m.carrying')));
    await P.layout('carrying'); await P.shot('carry');
    await P.up(4); check('release drops', await until('!m.carrying', 2000));
    await sleep(1200);
    await ev(`const c=E.camera.position, f=E.camera.forward, n=Math.hypot(f[0],f[2]), x=c[0]+f[0]/n*3, z=c[2]+f[2]/n*3; m.addProp('barrel',[x,E.terrain.heightAt(x,z),z]);`);
    await sleep(300); await press('cast'); check('tap to pick up', await until('m.carrying', 3000));
    await sleep(400); const d0 = await ev(`return m._M.carry.get('player').dist`);
    await press('far'); check('push carried object', (await ev(`return m._M.carry.get('player').dist`)) > d0);
    await press('counter'); check('throw', await until('!m.carrying', 2000));
    // runes
    await ev(`h.setTime(21.5); G.walker.pitch=0.05;`);
    await press('spells'); await press('[data-opt="spell:runes"]');
    check('rune mode', await until('T.drawing'));
    await ev('__mock.fx.length=0'); y0 = await yaw();
    await P.down(5, 330, 200);
    for (let i = 1; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; await P.move(5, 400 - 70 * Math.cos(a), 200 + 60 * Math.sin(a * 2)); await sleep(20); }
    await P.up(5); await sleep(300);
    check('freehand rune', await ev('return __mock.fx.some(f=>f.spell==="runes"&&f.free)') && ang(y0, await yaw()) < 0.01);
    await P.tap(520, 150, 2200);
    check('tap inscribes a sigil', await ev('return m._M.runes.groups.some(q=>q.sigil)'));
    await P.shot('runes', true);
    await P.down(5, 350, 180); await P.down(6, 450, 180); await P.glide(5, 420, 180); await P.up(6); await P.up(5);
    check('two-finger look in rune mode', ang(y0, await yaw()) > 0.1);
    await press('penmode'); check('look toggle leaves rune drawing', await ev('return !T.drawing'));
    await ev(`m.clear(); m.select('lumos'); h.setTime(15);`);

    // ---- global
    await press('sky'); await P.inView('sky popover', '.tc-pop'); await P.shot('sky');
    await press('[data-opt="night"]'); check('set time', await ev('return Math.abs(E.world.hour-23)<0.2'));
    await press('[data-opt="season:winter"]'); check('set season', await ev(`return E.world.seasonName==='winter'`));
    await press('[data-opt="weather:snow"]'); check('set weather', await ev(`return E.world.weatherName==='snow'`));
    await press('[data-opt="season:autumn"]'); await press('[data-opt="weather:partlycloudy"]'); await press('[data-opt="noon"]');
    await P.tap(700, 200); check('tap outside closes popover', await ev('return !T.popover'));
    await press('mute'); check('mute', await ev(`return h.service('audio').muted`)); await press('mute');
    await press('freeze'); check('freeze', await until(`g.mode==='freeze' && E.clock.frozen && T.context==='freeze'`));
    await P.layout('freeze'); await P.shot('freeze');
    const t0 = await ev('return E.clock.time'); await press('step'); check('step one frame', (await ev('return E.clock.time')) > t0);
    p = await camPos(); await P.stick(30, -30); await sleep(600); await P.up(1); check('move while frozen', dist(p, await camPos()) > 0.5);
    await press('resume'); check('resume', await until(`g.mode==='explore' && !E.clock.frozen`));

    // ---- menus
    await press('menu', 700); check('menu opens', await ev(`return G.ui.modal==='menu' && T.context==='modal'`));
    await P.inView('menu', '.gp-menu'); await P.shot('menu', true);
    check('menu has no visible key hints', await ev(`return $$('.gp-menu kbd').every(k=>getComputedStyle(k).display==='none') && !$$('.gp-menu .n').some(n=>/^F\\d/.test(n.textContent))`));
    await press('[data-tc="close"]'); check('menu close button', await ev('return !G.ui.modal'));
    await press('menu', 700);
    await ev(`$$('.gp-menu footer button').find(b=>/Help|说明/.test(b.textContent)).id='__help'`);
    await press('#__help', 600); check('help opens', await ev(`return G.ui.modal==='help'`));
    check('help uses touch wording', await ev(`const t=$('.gp-help').innerText+$('.gp-help .wide').textContent; return /摇杆|stick/i.test(t) && !/Shift|Esc|左键|滚轮|LMB|Wheel/.test(t)`));
    await P.inView('help', '.gp-help'); await P.shot('help');
    await P.drag(400, 320, 400, 140, 12); await sleep(300);
    check('help scrolls by touch', await ev(`const c=$('.gp-help .cols'); return c.scrollHeight<=c.clientHeight+2 || c.scrollTop>20`));
    await ev(`$$('.gp-help .pages button')[1].id='__sp'`); await press('#__sp'); await P.shot('help-spells');
    await press('.gp-help .x'); check('help closes', await ev('return !G.ui.modal'));

    // ---- map
    await press('map'); await ev('await G.ui.mapReady'); await ev(`await G.ui.getMap().setSheet('grounds')`); await sleep(600);
    await P.inView('map', '.gp-map'); await P.shot('map', true);
    const mr = await P.rect('.gp-map canvas');
    const view = () => ev('const v=G.ui.getMap().view; return {x:v.x,y:v.y,z:v.zoom,s:v.sheet}');
    await P.down(1, mr.x - 40, mr.y); await P.down(2, mr.x + 40, mr.y);
    for (let i = 1; i <= 10; i++) { await P.move(1, mr.x - 40 - i * 4, mr.y); await P.move(2, mr.x + 40 + i * 4, mr.y); await sleep(16); }
    await P.up(2); await P.up(1); await sleep(200);
    let v = await view(); check('map: pinch zoom', v.z > 1.6 && (await ev(`return G.ui.modal==='map'`)), +v.z.toFixed(2));
    await P.drag(mr.x, mr.y, mr.x + 80, mr.y + 30);
    const v2 = await view(); check('map: drag pans', Math.abs(v2.x - v.x) > 20 && (await ev(`return G.ui.modal==='map'`)));
    await press('zoomout'); check('map: zoom button', (await view()).z < v2.z);
    await ev(`await G.ui.getMap().setSheet('grounds'); G.ui.getMap().redraw();`); await sleep(300);
    const target = await ev(`const M=G.ui.getMap().touch, r=M.canvas.getBoundingClientRect(), [W,H]=M.size(); const o=M.hits().filter(o=>o.s[0]>60&&o.s[0]<W-80&&o.s[1]>60&&o.s[1]<H-60).sort((a,b)=>Math.hypot(a.s[0]-W/2,a.s[1]-H/2)-Math.hypot(b.s[0]-W/2,b.s[1]-H/2))[0]; window.__went=null; E.events.once('gameplay:teleport',e=>window.__went=e.target); return [r.left+o.s[0], r.top+o.s[1], o.p.id];`);
    await P.tap(target[0] + 3, target[1] + 3);
    check('map: tap to travel', await until(`window.__went && !G.ui.modal`, 4000), target[2]);
    await sleep(1200);
    await press('map'); await ev('await G.ui.mapReady'); await press('[data-id="castle"]', 1200); await P.shot('map-castle');
    await press('.gp-map [data-tc="close"]'); check('map closes', await ev('return !G.ui.modal'));

    // ---- debug & more
    await press('more'); await P.inView('more popover', '.tc-pop'); await P.shot('more');
    await press('[data-opt="debug"]', 600); await P.inView('debug panel', '.gp-debug'); await P.shot('debug');
    await press('.gp-debug [data-id="close"]'); check('debug closes', await ev(`return !$('.gp-debug')`));
    await press('more'); await press('[data-opt="hide"]', 500); check('hide UI', await ev(`return T.context==='hidden'`));
    await press('restore'); check('restore UI', await ev(`return g.uiVisible && T.context!=='hidden'`));

    // ---- dialogue contract
    await ev(LAWN);
    await ev(`const d=document.createElement('button'); d.id='__dlg'; d.dataset.touchUi=''; d.textContent='Talk'; d.style.cssText='position:fixed;left:380px;top:150px;width:120px;height:50px;pointer-events:auto'; d.onclick=()=>window.__dlgN=(window.__dlgN||0)+1; $('#ui').append(d);`);
    y0 = await yaw(); await press('#__dlg'); check('[data-touch-ui] receives taps', await ev('return window.__dlgN===1'));
    await P.drag(400, 175, 480, 175); check('[data-touch-ui] drags are left alone', ang(y0, await yaw()) < 0.01);
    await P.stick(0, -40); await ev(`document.body.dataset.dialogue='1'`); await sleep(500);
    check('dialogue hides controls and releases input', await ev(`return getComputedStyle($('.tc-hud')).visibility==='hidden' && !T.stick.live && G.input.stickY===0`));
    await P.up(1); await press('#__dlg'); check('dialogue buttons work', await ev('return window.__dlgN===2'));
    await ev(`delete document.body.dataset.dialogue; $('#__dlg').remove();`); await sleep(400);
    check('controls return after dialogue', await ev(`return getComputedStyle($('.tc-hud')).visibility==='visible'`));

    // ---- npc
    await ev(`const c=E.camera, f=c.forward, n=__mock.npc; n.position=[c.position[0]+f[0]*2.5, g.player.position[1], c.position[2]+f[2]*2.5];`);
    check('npc targeted', await until(`g.target?.type==='npc'`));
    await press('interact', 600); check('npc card', await ev(`return !!$('.gp-card')`));
    await P.inView('npc card', '.gp-card'); await P.layout('npc card'); await P.shot('npc');
    await ev('__mock.npc.moving=true');
    await press('.gp-card [data-id="follow"]', 600); check('follow', await until(`T.context==='follow'`));
    await press('pace'); check('follow speed', await ev('return E.clock.timeScale===4'));
    await P.layout('follow'); await P.shot('follow');
    await press('unfollow'); check('stop following', await until(`T.context==='walk' && E.clock.timeScale===1`));
    await ev(`__mock.npc.moving=false; __mock.npc.position=[900,0,900];`);

    // ---- swim, sit, boat
    await ev(`g.teleport('black_lake',{mode:'explore'})`); check('swim context', await until(`T.context==='swim'`));
    await sleep(800); p = await pos(); await P.holdFor('crouch', 1500); check('hold to dive', (await pos())[1] < p[1] - 0.8);
    await P.layout('swim'); await P.shot('swim');
    p = await pos(); await P.holdFor('jump', 1000); check('hold to rise', (await pos())[1] > p[1] + 0.5);
    const boat = await ev(`const B=h.service('boats'); const l=B?B.list():[]; for(const b of l){ const id=b.id??b; if(g.board(id)) return true; } return false;`);
    if (boat) { check('boat context', await until(`T.context==='boat'`)); await P.layout('boat'); await P.stick(0, -45); await sleep(800); check('row', await ev('return G.walker.boat.throttle>0.2')); await P.up(1); await press('interact'); check('leave boat', await until('!g.player.boat')); }
    await ev(LAWN);
    await ev(`g.sit({pos:[...g.player.position],yaw:0,height:0.45})`); check('sit context', await until(`T.context==='sit'`));
    await sleep(500); await press('interact'); check('stand up', await until(`T.context==='walk'`));

    // ---- fly
    await press('menu', 600); await ev(`$$('.gp-menu li button')[2].id='__fly'`); await press('#__fly', 500);
    check('menu selects fly', await until(`T.context==='broom'`));
    await ev(`g.teleport({position:[0,140,250],target:[0,140,0]},{mode:'fly'})`); await sleep(1500);
    await P.layout('fly');
    await P.stick(0, -45); await sleep(1500); const sp = await ev('return g.player.speed');
    check('broom thrust', sp > 8, +sp.toFixed(1));
    await press('boost'); await sleep(600); check('boost while steering', await ev('return G.flight.boost>0.3'));
    await P.shot('fly'); await press('boost'); await P.up(1);
    await press('cruise'); await sleep(500); check('cruise', await ev(`return G.input.down('KeyW')`)); await press('cruise');
    await ev(`g.teleport({position:[0,140,250],target:[0,140,0]},{mode:'fly'})`); await sleep(300);
    p = await pos(); await P.holdFor('up', 1000); check('climb', (await pos())[1] > p[1] + 2);
    p = await pos(); await P.holdFor('down', 1200); check('descend', (await pos())[1] < p[1] - 1);
    await press('view'); check('chase view', await ev(`return G.flight.view==='chase'`)); await P.layout('fly chase'); await press('view');

    // ---- free camera
    await mode('free'); await ev(`g.teleport('lake',{view:true})`); await sleep(800);
    await P.layout('free'); await P.shot('free');
    p = await camPos(); await P.stick(20, -40); await sleep(600); await P.up(1); check('free camera moves', dist(p, await camPos()) > 2);
    const s0 = await ev('return G.free.speed'); await press('faster'); check('free camera speed', (await ev('return G.free.speed')) > s0);
    const s1 = await ev('return G.free.speed');
    await P.down(1, 400, 150); await P.down(2, 460, 150); for (let i = 1; i <= 8; i++) { await P.move(2, 460 + i * 10, 150); await sleep(30); } await P.up(2); await P.up(1); await sleep(100);
    check('pinch adjusts speed', (await ev('return G.free.speed')) > s1);

    // ---- owl
    check('owl context', await mode('owl')); await sleep(800); await P.layout('owl');
    const o0 = await ev('return g.owl.id'); await press('nextowl'); check('next owl', (await ev('return g.owl.id')) !== o0);
    await press('possess'); check('possess owl', await ev(`return g.owl.control==='possess'`));
    await P.layout('owl possessed'); await P.shot('owl');
    const os = await ev('return G.owl.speed'); await press('faster'); check('owl speed', (await ev('return G.owl.speed')) > os);
    await press('view'); check('owl view', await ev(`return G.owl.view==='eyes'`)); await press('view');
    await press('possess'); check('release owl', await ev(`return g.owl.control==='follow'`));

    // ---- director
    await mode('free'); await ev(`g.teleport('lake',{view:true})`);
    await mode('director'); await ev('g.director.clearKeys()'); await sleep(600);
    await P.inView('director panel', '.gp-side'); await P.layout('director'); await P.shot('director');
    await P.tap(300, 160); check('tap to focus', await until('E.camera.aperture>0', 3000));
    await press('addkey'); await P.stick(45, 0); await sleep(700); await P.up(1); await press('addkey');
    check('add keyframes', await ev('return g.director.keys.length===2'));
    await press('play'); check('play path', await ev('return g.director.playing'));
    await press('play'); check('stop path', await ev('return !g.director.playing'));
    await press('panel', 600); check('hide panel', await ev(`return G.ui.root.classList.contains('panel-hidden')`));
    await press('panel', 600); await press('.gp-side .x', 500); check('panel × collapses only the panel', await ev(`return g.uiVisible && G.ui.root.classList.contains('panel-hidden')`));
    await ev('g.director.clearKeys()');

    // ---- time lapse
    await mode('timelapse'); await sleep(600); await P.layout('timelapse'); await P.inView('lapse panel', '.gp-lapse'); await P.shot('timelapse');
    await press('scale'); check('lapse scale', await ev(`return g.timelapse.scale==='week'`));
    await press('pause'); check('lapse pause', await ev('return g.timelapse.paused'));
    await press('rate'); check('lapse pace', await ev('return g.timelapse.rate===2'));

    // ---- sandbox
    await mode('sandbox'); await sleep(600); await P.layout('sandbox'); await P.inView('sandbox panel', '.gp-side'); await P.shot('sandbox');
    await ev(`$$('.gp-side .grid4 button')[3].id='__w'`); await press('#__w'); check('sandbox season', await ev(`return E.world.seasonName==='winter'`));
    await sleep(800); await ev(`$('.gp-side .body').scrollTop=0`);
    const sb = await P.rect('.gp-side .body'); await P.drag(sb.l + 30, sb.b - 60, sb.l + 30, sb.t + 30, 15); await sleep(400);
    const scrolled = await ev(`const b=$('.gp-side .body'); return [b.scrollTop, b.scrollHeight, b.clientHeight]`);
    check('sandbox scrolls by touch', scrolled[0] > 20, scrolled);
    await press('[data-tab="env"]'); check('sandbox tab', await ev(`return $('[data-tab="env"]').classList.contains('sel')`));
    const sl = await P.rect('.gp-side .pane:not([style*="none"]) input[type=range]');
    const w0 = await ev('return E.world.wind.strength');
    await P.drag(sl.l + 10, sl.y, sl.r - 5, sl.y); check('slider drags by touch', (await ev('return E.world.wind.strength')) !== w0);
    await ev(`const t=G.sandbox.trigger; G.sandbox.trigger=(id,o)=>{window.__trig=id; return t(id,o)};`);
    await press('ev-lightning'); check('sandbox quick event', await ev(`return window.__trig==='lightning'`));

    // ---- fullscreen (late: leaving fullscreen disturbs emulated touch scrolling in headless Chrome)
    await press('fullscreen', 600); const fsOn = await ev('return !!document.fullscreenElement');
    check('fullscreen', fsOn); if (fsOn) await press('fullscreen', 600);

    // ---- portrait
    await mode('explore', 'walk');
    await P.metrics(390, 844); check('rotate hint in portrait', await until(`$('.tc-rotate.on')`, 3000)); await P.shot('portrait');
    await P.metrics(844, 390); check('rotate hint clears', await until(`!$('.tc-rotate.on')`, 3000));

    const cost = await ev(`await new Promise(r=>setTimeout(r,1000)); return +E.modules.get('gameplay-touch').cpuMs.toFixed(3)`);
    check('cpu cost', cost < 0.5, cost + ' ms');
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);
  } catch (e) { check('section completed', false, String(e.message || e)); await P.shot('fail-main').catch(() => {}); }
  finally { await P.b.close(); }
}

async function letter(server) {
  const P = await open();
  const { ev, until, press } = P;
  try {
    await P.boot(`${server.url}?modules=gameplay,gameplay-touch,gameplay-letter&notitle&nowarm&mode=free`);
    check('letter entry visible', await until(`$('.lt-corner.on')`, 8000));
    await sleep(1500); await P.layout('letter entry');
    await press('.lt-corner', 1800); check('name prompt opens', await ev('return Lt.state.prompt && T.context==="none"'));
    await P.inView('name prompt', '.lt-box');
    check('prompt has no Esc hint', await ev(`return !/Esc/.test($('.lt-note').textContent)`));
    await P.shot('letter-prompt');
    await ev(`$('.lt-in').blur()`); await press('.lt-in');
    check('tap focuses the name field', await ev(`return document.activeElement===$('.lt-in') && $('.lt-in').getAttribute('enterkeyhint')==='go'`));
    await P.metrics(844, 190); await sleep(600);
    await P.inView('name field above keyboard', '.lt-in'); await P.inView('begin button above keyboard', '.lt-b.main'); await P.shot('letter-keyboard');
    await P.b.send('Input.insertText', { text: '林间 Ada' });
    await press('.lt-b.main', 400); await P.metrics(844, 390);
    check('letter starts with the typed name', (await until('Lt.active && !Lt.loading', 90000)) && (await ev('return Lt.name')) === '林间 Ada');
    await until(`T.context==='letter'`); await sleep(1500);
    let y0 = await ev('return Lt.debug.lookT[0]'); await P.drag(500, 200, 600, 200);
    check('letter: look', Math.abs((await ev('return Lt.debug.lookT[0]')) - y0) > 0.02);
    await ev(`Lt.seek('knock:6.8')`); check('approach gate', await until(`T.context==='letterwalk'`));
    await sleep(2500); await P.layout('letter walk'); await P.shot('letter-walk', true);
    check('in-frame key prompt replaced', await ev(`return !Lt.debug.S.overlay.items.some(i=>i.id==='approach'||i.id==='exit')`));
    const sr = await P.stick(0, -45); await until('Lt.debug.walker', 2000);
    const w0 = await ev('return Lt.debug.walker && [...Lt.debug.walker.p]'); await sleep(900);
    const w1 = await ev('return Lt.debug.walker && [...Lt.debug.walker.p]');
    await P.move(1, sr.x, sr.y);
    check('letter: walk', w0 && w1 && dist(w0, w1) > 0.1);
    y0 = await ev('return Lt.debug.walker?.yaw ?? 0'); await P.down(2, 500, 150); await P.glide(2, 560, 150); await sleep(150);
    check('letter: look while walking', ang(y0, await ev('return Lt.debug.walker?.yaw ?? 0')) > 0.05);
    await P.glide(2, 500, 150); await P.up(2);
    await P.glide(1, sr.x, sr.y - 45);
    check('letter: walk up to the window', await until(`!Lt.state.gate`, 8000));
    await P.up(1);
    await ev(`Lt.seek('meet:16.8')`); await until(`Lt.state.gate==='take'`); await sleep(1500); await P.shot('letter-take');
    await press('act'); check('letter: take', await until(`!Lt.state.gate`, 3000));
    await ev(`Lt.seek('land:10.8')`); await until(`Lt.state.gate==='open'`); await sleep(800);
    await P.tap(420, 150); check('letter: tap scene to open', await until(`!Lt.state.gate`, 3000));
    await press('leave'); check('a brief tap does not leave', await ev('return Lt.active && Lt.debug.leaving<0'));
    await ev('Lt.seek(Lt.duration-0.3)'); check('ending', await until(`$('.lt-end.on')`, 6000)); await sleep(2800);
    check('ending has no key hints', await ev(`return !/Enter|· R/.test($('.lt-end').textContent)`));
    await P.shot('letter-end');
    await ev(`$$('.lt-end button')[0].id='__re'`); await press('#__re', 600); check('replay', await ev('return Lt.active && Lt.time<5'));
    await until(`T.context==='letter'`);
    await P.holdFor('leave', 1400); check('hold to leave', await until('!Lt.active', 5000));
    check('controls return', await until(`T.context==='free'`, 5000));
    await ev(`Lt.start({name:'Ada', t: Lt.duration-0.3})`); await until(`$('.lt-end.on')`, 8000); await sleep(1500);
    await ev(`$$('.lt-end button')[1].id='__ret'`); await press('#__ret'); check('return button', await until('!Lt.active', 5000));
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);
  } catch (e) { check('section completed', false, String(e.message || e)); await P.shot('fail-letter').catch(() => {}); }
  finally { await P.b.close(); }
}

async function tablet(server) {
  const P = await open({ w: 1180, h: 820, kind: 'tablet', dpr: 1.5 });
  const { ev, until, press } = P;
  try {
    await P.boot(`${server.url}?modules=${BASE},${WORLD}&notitle&mode=explore&time=16`);
    await ev(MOCK); await ev(LAWN);
    check('tablet: auto-activates', await until(`T.context==='walk'`));
    await sleep(1000); await P.layout('tablet explore'); await P.shot('tablet-explore', true);
    const p = await ev('return [...g.player.position]'); await P.stick(0, -55); await sleep(800); await P.up(1);
    check('tablet: walk', dist(p, await ev('return [...g.player.position]')) > 0.8);
    await press('spells'); await P.inView('tablet spells', '.tc-pop'); await P.shot('tablet-spells'); await P.tap(300, 300); check('tablet: popover closes', await ev('return !T.popover'));
    await press('menu', 700); await P.inView('tablet menu', '.gp-menu'); await P.shot('tablet-menu'); await press('[data-tc="close"]');
    await press('map'); await ev('await G.ui.mapReady'); await sleep(500); await P.inView('tablet map', '.gp-map'); await P.shot('tablet-map'); await press('.gp-map [data-tc="close"]');
    await ev('g.inspect(7)'); await sleep(500); await P.layout('tablet npc'); await ev('g.inspect(null)');
    for (const [m, c] of [['fly', 'broom'], ['free', 'free'], ['owl', 'owl'], ['director', 'director'], ['sandbox', 'sandbox'], ['timelapse', 'timelapse'], ['cinematic', 'cinematic'], ['freeze', 'freeze']]) {
      await ev(`g.setMode('${m}',{silent:true})`); await until(`T.context==='${c}'`, 4000); await sleep(500); await P.layout('tablet ' + c);
      if (c === 'sandbox' || c === 'broom') await P.shot('tablet-' + c);
    }
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);
  } catch (e) { check('section completed', false, String(e.message || e)); await P.shot('fail-tablet').catch(() => {}); }
  finally { await P.b.close(); }
}

// The ?mobile=1 profile with the real characters, creatures and dialogue.
async function world(server) {
  const P = await open();
  const { ev, until, press } = P;
  try {
    await P.boot(server.url + '?mobile=1&notitle&mode=explore&time=13.2&weather=clear');
    const info = await ev("const s=h.getStats(); return {vram:Math.round(s.vramMB), mods:Object.keys(s.modules), npcs:s.npcs}");
    check('mobile profile trims the world', !info.mods.includes('interiors') && info.mods.includes('castle') && info.vram < 3200, { vramMB: info.vram, modules: info.mods.length, npcs: info.npcs });
    await ev(LAWN);
    const who = await ev("const N=h.service('npcs'), V=h.service('voice'); if(V) await V.ready; N.stage('courtyard'); await g.step(2); const c=E.plan.anchor('courtyard').pos; const l=N.query(c,80).filter(n=>!n.indoors&&!n.seated&&n.house&&(!V||V.inert||V.canTalk(n.id))); for(const n of l.slice(0,12)){ const p=[n.position[0]+n.forward[0]*2.6,n.position[1],n.position[2]+n.forward[2]*2.6]; g.teleport({position:p,feet:true}); await g.step(0.1); const e=E.camera.position,d=[n.position[0]-e[0],n.position[1]+1.25-e[1],n.position[2]-e[2]]; G.walker.yaw=Math.atan2(-d[0],-d[2]); G.walker.pitch=Math.atan2(d[1],Math.hypot(d[0],d[2])); await g.step(0.2); if(g.target?.type==='npc') return g.target.id; } return l[0]?.id ?? null;");
    if (check('found a real NPC', who !== null)) {
      await sleep(800);
      const voice = await ev("const V=h.service('voice'); return !!V && !V.inert");
      if (await ev("return g.target?.type==='npc'")) await press('interact', 800);
      if (voice) {
        if (!(await ev("return h.service('voice').open"))) await ev('h.service("voice").talk(' + JSON.stringify(who) + ',{force:true})');
        check('real dialogue opens', await until("document.body.dataset.dialogue && $('[data-touch-ui] button')"));
        await sleep(1200);
        check('controls step aside for dialogue', await ev("return getComputedStyle($('.tc-hud')).visibility==='hidden'"));
        await P.shot('dialogue');
        await ev("window.__ch=0; $('[data-touch-ui]').addEventListener('click',()=>window.__ch++,true); const b=$$('[data-touch-ui] [data-i]').find(b=>b.dataset.kind!=='bye')||$('[data-touch-ui] [data-i]'); b.id='__c0';");
        await press('#__c0', 800); check('dialogue choice by touch', await ev('return window.__ch>0'));
        if (await ev("return !!$('.vx-close')")) await press('.vx-close', 600); else await ev("h.service('voice').close()");
        check('dialogue closes, controls return', await until("!document.body.dataset.dialogue && T.context==='walk'"));
      } else if (await ev("return !!$('.gp-card')")) { await P.shot('world-npc'); await ev('g.inspect(null)'); }
      await ev('g.follow(' + JSON.stringify(who) + ')'); check('follow a real NPC', await until("T.context==='follow'"));
      await press('unfollow'); check('stop following a real NPC', await until("T.context==='walk'"));
    }
    await ev("g.setMode('owl')"); check('real owl', await until("T.context==='owl'"));
    await sleep(1500); await press('possess', 600); check('possess a real owl', await ev("return g.owl.control==='possess'"));
    const p = await ev('return [...E.camera.position]'); await P.stick(30, -40); await sleep(1500); await P.shot('world-owl'); await P.up(1);
    check('steer a real owl', dist(p, await ev('return [...E.camera.position]')) > 3);
    await ev("g.setMode('fly'); g.teleport({position:[-150,130,220],target:[40,120,-40]},{mode:'fly'})"); await sleep(1500);
    await P.stick(0, -45); await sleep(1500); await P.shot('world-fly', true); await P.up(1);
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);
  } catch (e) { check('section completed', false, String(e.message || e)); await P.shot('fail-world').catch(() => {}); }
  finally { await P.b.close(); }
}

async function lite() {
  let file = opt('lite') ? path.resolve(ROOT, opt('lite')) : path.join(ROOT, 'dist/hogwarts-lite.html');
  const src = path.join(ROOT, 'lite/touch.js');
  if (!opt('lite') && (!fs.existsSync(file) || fs.statSync(file).mtimeMs < fs.statSync(src).mtimeMs)) {
    file = path.join(ROOT, 'tmp/touch/lite.html');
    const r = spawnSync(process.execPath, ['tools/build-lite.mjs', '--out', file], { cwd: ROOT, stdio: 'inherit' });
    if (r.status) return check('lite build', false);
  }
  const P = await open();
  const { ev, until, press } = P;
  const camPos = () => ev('return [...E.camera.position]');
  try {
    await P.boot(pathToFileURL(file).href);
    check('lite: touch active', await ev('return !!h.lite.touch'));
    const prof = await ev('return {q:h.service("atmosphere")?.quality, res:[E.renderer.width,E.renderer.height]}');
    check('lite: low preset on mobile', prof.q === 'low' && prof.res[0] < 1688, prof);
    await ev(`window.__fx=[]; E.events.on('magic:effect',e=>__fx.push({spell:e.spell,dir:e.dir,free:!!e.freehand}));`);
    await sleep(2500); await P.layout('lite'); await P.shot('lite', true);
    let p = await camPos(); await P.stick(0, -25); await sleep(800);
    const v1 = await ev(`return Math.hypot(...E.controllers.get('fly').vel)`);
    const r = await P.rect('.tc-stick'); await P.glide(1, r.x, r.y - 48); await sleep(800);
    const v2 = await ev(`return Math.hypot(...E.controllers.get('fly').vel)`);
    await P.glide(1, r.x, r.y - 85); await sleep(800);
    const v3 = await ev(`return Math.hypot(...E.controllers.get('fly').vel)`); await P.up(1);
    check('lite: analogue stick and boost', dist(p, await camPos()) > 2 && v1 < v2 * 0.8 && v3 > v2 * 2, [v1, v2, v3].map((v) => +v.toFixed(1)));
    let y0 = await ev('return E.camera.yaw'); await P.drag(450, 180, 540, 180); await sleep(300);
    check('lite: look', ang(y0, await ev('return E.camera.yaw')) > 0.15);
    check('lite: dragging does not cast', await ev('return !h.lite.spells.last'));
    await sleep(500); p = await camPos(); await P.holdFor('up', 700); check('lite: up', (await camPos())[1] > p[1] + 1);
    const s0 = await ev(`return E.controllers.get('fly').speed`); await press('faster'); check('lite: speed', (await ev(`return E.controllers.get('fly').speed`)) > s0);
    // multi-touch
    await P.stick(0, -40, 1); await P.down(2, 450, 160); const ub = await P.at('up'); await P.down(3, ub.x, ub.y); await P.glide(2, 500, 160);
    check('lite: three fingers', await ev('return h.lite.touch.touches===3')); await P.up(3); await P.up(2); await P.up(1);
    await ev(`h.lite.goView(h.lite.views.includes('lite_shore')?'lite_shore':h.lite.views[0]); h.lite.setTime(21);`); await sleep(800);
    await press('spells'); await P.inView('lite spells', '.tc-pop'); await P.shot('lite-spells');
    await press('[data-opt="spell:lumos"]'); check('lite: pick and cast', await until('m.lumosActive', 3000));
    await press('counter'); check('lite: counter', await until('!m.lumosActive', 3000));
    await press('cast'); check('lite: cast button', await until('m.lumosActive', 3000));
    await ev(`h.lite.spells.select('lumina'); __fx.length=0`);
    const cb = await P.at('cast'); await P.down(4, cb.x, cb.y); await P.glide(4, cb.x - 90, cb.y - 20); await P.up(4);
    await until(`__fx.some(f=>f.spell==='lumina')`, 6000);
    const side = await ev(`const f=__fx.find(f=>f.spell==='lumina'), r=E.camera.right; return f ? f.dir[0]*r[0]+f.dir[2]*r[2] : __fx.map(f=>f.spell)`);
    check('lite: aimed cast', side < -0.2, side);
    await press('spells'); await press('[data-opt="spell:runes"]'); await sleep(1500);
    await ev('__fx.length=0'); y0 = await ev('return E.camera.yaw');
    await P.down(5, 300, 220); for (let i = 1; i <= 30; i++) { await P.move(5, 300 + i * 6, 220 - 50 * Math.sin(i / 5)); await sleep(20); } await P.up(5); await sleep(300);
    check('lite: freehand rune', (await ev('return __fx.some(f=>f.free)')) && ang(y0, await ev('return E.camera.yaw')) < 0.01);
    await P.shot('lite-runes');
    await press('penmode'); await P.drag(400, 200, 470, 200); await sleep(300); check('lite: look toggle', ang(y0, await ev('return E.camera.yaw')) > 0.1);
    await press('freeze'); check('lite: freeze', await ev('return E.clock.frozen')); await press('freeze');
    const vw = await ev('return h.lite.view'); await press('nextview'); check('lite: next view', (await ev('return h.lite.view')) !== vw);
    await ev('h.lite.setTime(16)');
    await press('[data-id="open"]', 600); check('lite: panel opens', await ev(`return $('.lt').classList.contains('open')`));
    await P.inView('lite panel', '.lt-panel'); await P.layout('lite panel'); await P.shot('lite-panel');
    await press('[data-id="season:winter"]'); check('lite: season', await ev(`return E.world.seasonName==='winter'`));
    const bd = await P.rect('.lt-body'); await P.drag(bd.x, bd.b - 20, bd.x, bd.t + 30, 12); await sleep(300);
    check('lite: panel scrolls', await ev(`return $('.lt-body').scrollTop>20`));
    await press('[data-id="weather:snow"]'); check('lite: weather', await ev(`return E.world.weatherName==='snow'`));
    await press('[data-id="tab:more"]'); await press('[data-id="act:help"]', 500);
    check('lite: touch help', await ev(`const t=$('.lt-help').textContent; return /摇杆/.test(t) && !/Shift|右键|滚轮/.test(t)`));
    await P.inView('lite help', '.lt-help'); await P.shot('lite-help');
    await press('[data-id="help:close"]');
    await press('[data-id="act:hide"]', 700); await press('restore', 700); check('lite: hide and restore', await ev(`return !$('.lt').classList.contains('off')`));
    if (await ev(`return $('.lt').classList.contains('open')`)) await press('[data-id="close"]', 500);
    await P.metrics(1180, 820); await sleep(600); await P.layout('lite tablet'); await P.shot('lite-tablet');
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);
  } catch (e) { check('section completed', false, String(e.message || e)); await P.shot('fail-lite').catch(() => {}); }
  finally { await P.b.close(); }
}

async function desktop(server) {
  const P = await open({ w: 1280, h: 720, kind: 'desktop' });
  const { b, ev, until } = P;
  const key = (code, type) => b.send('Input.dispatchKeyEvent', { type, code, key: code.startsWith('Key') ? code[3].toLowerCase() : code === 'Space' ? ' ' : code, windowsVirtualKeyCode: { Tab: 9, Space: 32, Escape: 27 }[code] || code.charCodeAt(3) });
  const tapK = async (c) => { await key(c, 'rawKeyDown'); await sleep(40); await key(c, 'keyUp'); await sleep(200); };
  const mouse = (type, x, y, o = {}) => b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...o });
  try {
    await P.boot(`${server.url}?modules=gameplay,gameplay-touch,water-magic&notitle`);
    check('desktop: touch layer absent', await ev(`return !T && !$('.tc') && !document.documentElement.classList.contains('tc-on') && location.search.indexOf('quality')<0 && $('meta[name=viewport]').content==='width=device-width, initial-scale=1'`));
    check('desktop: default quality', await ev(`return h.service('atmosphere').quality==='high' && E.renderer.width===1280`));
    await key('KeyW', 'rawKeyDown'); await sleep(300); await key('KeyW', 'keyUp');
    check('desktop: W takes over', await ev(`return g.submode==='free'`));
    const y0 = await ev('return E.camera.yaw');
    await mouse('mouseMoved', 600, 300, { button: 'none' }); await mouse('mousePressed', 600, 300, { buttons: 1 });
    for (let i = 1; i <= 10; i++) { await mouse('mouseMoved', 600 + i * 10, 300, { buttons: 1 }); await sleep(20); }
    await mouse('mouseReleased', 700, 300); await sleep(100);
    check('desktop: mouse drag looks', ang(y0, await ev('return E.camera.yaw')) > 0.1);
    await ev(LAWN);
    const p = await ev('return [...g.player.position]');
    await key('KeyW', 'rawKeyDown'); await sleep(900); const sp = await ev('return g.player.speed'); await key('KeyW', 'keyUp');
    check('desktop: keyboard walk at full speed', dist(p, await ev('return [...g.player.position]')) > 1 && Math.abs(sp - 3) < 0.3, +sp.toFixed(2));
    await tapK('KeyL'); check('desktop: L casts', await until('m.lumosActive', 3000));
    await tapK('Space'); check('desktop: Space freezes', await ev(`return g.mode==='freeze'`)); await tapK('Space');
    await tapK('KeyH'); check('desktop: keyboard help intact', await ev(`return /Shift/.test($('.gp-help').textContent)`)); await tapK('Escape');
    await tapK('KeyM'); await ev(`await G.ui.getMap().setSheet('grounds')`);
    await b.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 500, y: 360, deltaX: 0, deltaY: -100 }); await sleep(200);
    check('desktop: map wheel zoom', await ev('return G.ui.getMap().view.zoom>1 && !$(".tc-x")')); await tapK('Escape');
    const errs = await ev('return h.getErrors().map(e=>e.source+": "+String(e.message).slice(0,160))');
    check('no engine errors', !errs.length && !P.errors.length, errs.length ? errs : undefined);

    // forced on, capture off, profile, missing WebGPU
    await P.boot(`${server.url}?modules=gameplay,gameplay-touch&exclude=gameplay-audio&touch=1&notitle&mobile=1`);
    check('?touch=1 forces on', await ev('return !!T'));
    const prof = await ev(`return {q:h.service('atmosphere').quality, td:E.params.get('treedensity'), c:T.profile.controls}`);
    check('?mobile=1 profile', prof.q === 'low' && prof.td && prof.c?.length > 0, prof);
    await b.goto(`${server.url}?modules=gameplay,gameplay-touch&exclude=gameplay-audio&capture&ui&w=640&h=360`);
    await b.eval('window.hogwarts.ready.then(()=>1)');
    check('capture mode untouched', await ev(`return !T && !$('.tc')`));
    await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(Navigator.prototype,'gpu',{get:()=>undefined});` });
    await b.goto(`${server.url}?modules=gameplay`);
    let txt = ''; for (let i = 0; i < 50 && !txt; i++) { await sleep(200); txt = await b.eval(`document.getElementById('tc-fatal')?.innerText||''`); }
    check('notice without WebGPU', /无法启用 WebGPU|WebGPU is not available/.test(txt));
    await P.shot('nogpu');
  } catch (e) { check('section completed', false, String(e.message || e)); }
  finally { await b.close(); }

  const Q = await open();
  try {
    await Q.boot(`${server.url}?modules=gameplay,gameplay-touch&exclude=gameplay-audio&touch=0&mobile=0&notitle`);
    check('?touch=0 and ?mobile=0 opt out', await Q.ev(`return !T && h.service('atmosphere').quality==='high'`));
  } catch (e) { check('opt-out completed', false, String(e.message || e)); }
  finally { await Q.b.close(); }
}

async function serverTest() {
  const { startMobileServer } = await import('./serve-mobile.mjs');
  const s = await startMobileServer({ host: '127.0.0.1', port: 0, quiet: true, treatLocalAsRemote: true });
  const req = (p, method = 'GET', body) => new Promise((res, rej) => {
    const r = https.request({ host: '127.0.0.1', port: s.port, path: p, method, rejectUnauthorized: false, agent: false }, (rs) => { let d = ''; rs.setEncoding('utf8'); rs.on('data', (c) => (d += c)); rs.on('end', () => res({ status: rs.statusCode, body: d })); });
    r.on('error', rej); r.end(body);
  });
  try {
    const home = await req('/'); check('https landing page', home.status === 200 && /lite|精简/.test(home.body));
    const full = await req('/index.html'); check('serves the app', full.status === 200 && full.body.includes('src/main.js'));
    check('module list', (await req('/__modules')).body.includes('gameplay-touch'));
    check('static file', (await req('/src/main.js')).status === 200);
    check('/__save refused', (await req('/__save?name=touch-test.png', 'POST', 'x')).status === 403 && !fs.existsSync(path.join(ROOT, 'captures/touch-test.png')));
    check('other writes refused', (await req('/anything', 'PUT', 'x')).status === 403);
    check('private folders refused', (await req('/tmp/touch/x')).status === 403 && (await req('/src/..%2f..%2fpackage.json')).status !== 200 && (await req('/tools/server.mjs')).status === 403);
    check('root path not leaked', !(await req('/__hogwarts')).body.includes('root'));
    check('certificate covers the LAN address', s.addresses.every((a) => s.cert.san.includes(a)), s.addresses);
    check('QR code generated', s.qr && s.qr.length >= 21);
    const def = await startServer({ random: true }); check('default server stays on localhost', def.server.address().address === '127.0.0.1'); await def.close();
  } finally { await s.close(); }
}

const server = ONLY.some((k) => k !== 'server' && k !== 'lite') ? await startServer({ random: true }) : null;
try {
  for (const [k, fn] of Object.entries({ server: serverTest, main, letter, tablet, world, lite, desktop })) {
    if (!ONLY.includes(k)) continue;
    section = k; const t0 = Date.now();
    try { await fn(server); } catch (e) { check('section completed', false, String(e.stack || e)); }
    console.log(`-- ${k} done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
} finally { await server?.close(); }
const failed = results.filter((r) => !r.ok);
if (opt('json')) fs.writeFileSync(path.resolve(ROOT, opt('json')), JSON.stringify(results, null, 1));
console.log(`${results.length - failed.length}/${results.length} checks passed`);
for (const f of failed) console.log(`  FAIL [${f.section}] ${f.name} ${f.info !== undefined ? JSON.stringify(f.info) : ''}`);
process.exit(failed.length ? 1 : 0);
