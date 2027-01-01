#!/usr/bin/env node
// Checks the opening film in headless Chrome with real input events.
//   node tools/intro-test.mjs [--full] [--out dir]
// --full loads the whole world on a plain URL.
import fs from 'node:fs';
import path from 'node:path';
import { startServer } from './server.mjs';
import { launchBrowser } from './browser.mjs';

const args = process.argv.slice(2), full = args.includes('--full');
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : null;
if (out) fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const check = (ok, m) => { console.log((ok ? 'ok   ' : 'FAIL ') + m); if (!ok) fails++; };
const MODS = 'modules=gameplay,gameplay-cinema,gameplay-touch';

const server = await startServer({ random: true });
const b = await launchBrowser({ width: 1280, height: 720, extraArgs: ['--autoplay-policy=document-user-activation-required'] });
const ev = (s) => b.eval(s);
const until = async (s, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(s).catch(() => false)) return true; await sleep(150); } return false; };
const shot = async (n) => { if (out) fs.writeFileSync(path.join(out, n + '.jpg'), await b.screenshot({ format: 'jpeg', quality: 85 })); };
const VK = { Escape: 27, Enter: 13, Space: 32, Tab: 9 };
const key = async (code) => {
  const k = code.startsWith('Key') ? code[3].toLowerCase() : code.startsWith('Digit') ? code[5] : code === 'Space' ? ' ' : code;
  const o = { code, key: k, windowsVirtualKeyCode: VK[code] || k.toUpperCase().charCodeAt(0) };
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', ...o }); await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); await sleep(150);
};
const center = (sel) => ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
const click = async (sel) => {
  const [x, y] = await center(sel);
  await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  for (const type of ['mousePressed', 'mouseReleased']) await b.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await sleep(200);
};
const tap = async (sel) => {
  const [x, y] = await center(sel);
  await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); await sleep(60);
  await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(300);
};
const I = 'window.hogwartsIntro', G = "hogwarts.service('gameplay')", A = "hogwarts.service('audio')";
const ready = () => until("window.hogwarts?.status==='ready'", 180000);

try {
  await b.goto(server.url + (full ? '' : `?intro=1&${MODS}`));
  const quiet = async (e) => (await b.send('Runtime.evaluate', { expression: e, returnByValue: true })).result.value;
  await sleep(1500);
  check(await quiet(`document.getElementById('ld-credit')?.textContent.includes('SpaceXSI')`), 'credit on the loading screen');
  const ms = await quiet(`${I}.music.state`);
  console.log('     loading music before any click: ' + ms);
  await shot('0_loading');
  if (ms === 'blocked') await click('#ld-music');
  check(await until(`${I}.music.state==='playing' && ${I}.music.el.currentTime>0.2`), 'loading music plays');
  check(await ev(`document.getElementById('ld-music')?.textContent.includes('Music off') ?? true`), 'the unlocking click leaves the music on');
  check(await until(`${I}?.state==='waiting' || ${I}?.state==='gate'`), 'film is armed');
  check(await ready(), 'world loads');
  check(await until(`${I}?.state==='gate'`), 'opening screen appears after loading');
  check(await ev(`!/[\\u4e00-\\u9fff]/.test(document.getElementById('intro').textContent)`), 'English by default');
  await sleep(1200); await shot('1_gate');
  check(await ev(`${I}.music.state==='playing'`), 'music continues under the opening screen');
  await click('#intro .in-start');
  check(await until(`${I}.state==='playing' && ${I}.video.currentTime>0.5`), 'click starts the film');
  check(await ev(`!${I}.video.muted && ${I}.video.duration>98`), 'film has sound and full length');
  await shot('2_playing');
  check(await ev(`${I}.music.state==='stopped'`), 'music stops when the film starts');
  await sleep(full ? 8000 : 1500);
  const q = await ev(`(()=>{const v=${I}.video,q=v.getVideoPlaybackQuality();return {t:v.currentTime,total:q.totalVideoFrames,dropped:q.droppedVideoFrames}})()`);
  console.log(`     at ${q.t.toFixed(1)} s: ${q.dropped} of ${q.total} frames dropped`);
  check(await ev('hogwarts.engine.manual===true'), 'world is held while the film plays');
  const mode = await ev(`${G}.mode`);
  await key('Digit3'); await key('Tab'); await key('KeyW');
  check(await ev(`${G}.mode===${JSON.stringify(mode)} && !${G}.inputCaptured && hogwarts.engine.input.keys.size===0`), 'game keys are blocked');
  check(await until(`${A}.bus('master')?.gain.value===0`, 5000), 'game audio is silent');
  await key('Space'); check(await ev(`${I}.state==='paused' && ${I}.video.paused && !hogwarts.engine.clock.frozen`), 'Space pauses the film only');
  await key('Space'); check(await until(`!${I}.video.paused`), 'Space resumes');
  await key('KeyO'); check(await ev(`${I}.video.muted && !${A}.muted`), 'O mutes the film only');
  await key('KeyO');
  await ev(`${I}.video.currentTime=95.5`); await sleep(1500); await shot('3_credit');
  await ev(`${I}.video.currentTime=98.3`);
  check(await until(`${I}.reason==='ended'`), 'film ends by itself');
  check(await until(`!document.getElementById('intro')`), 'overlay is removed');
  const f0 = await ev('hogwarts.engine.clock.frame'); await sleep(500);
  check(await ev(`!hogwarts.engine.manual && hogwarts.engine.clock.frame>${f0}`), 'world runs after the film');
  check(await until(`${A}.bus('master').gain.value>0.9`, 5000), 'game audio returns');
  await shot('4_world');

  // replay from the menu, then skip
  await ev(`${G}.showPanel('menu')`); await sleep(500);
  await ev(`[...document.querySelectorAll('.gp-menu footer button')].find(x=>/Films|影片/.test(x.textContent)).click()`); await sleep(300);
  await shot('5_menu');
  await ev(`window.__e=[...document.querySelectorAll('.gp-menu .films button')].find(x=>x.textContent.includes('Opening Film')); __e.id='t-intro'`);
  await click('#t-intro');
  check(await until(`${I}.state==='playing' && ${I}.video.currentTime>0.3`), 'replay from the films menu');
  await click('#intro .in-skip');
  check(await until(`${I}.reason==='skip' && !hogwarts.engine.manual && !document.getElementById('intro')`), 'skip button returns to the world');
  await key('Tab'); check(await until(`${G}.inputCaptured`, 3000), 'game keys work again');

  if (!full) {
    await b.goto(`${server.url}?${MODS}`); await sleep(500);
    check(await ev(`!!${I} && !${I}.active`), 'deep links skip the film');
    await b.goto(`${server.url}?intro=0`); await sleep(300);
    check(await ev(`!!${I} && !${I}.active`), '?intro=0 skips the film');
    await b.goto(`${server.url}?intro=1&lang=zh&${MODS}`);
    await ready(); await until(`${I}?.state==='gate'`); await sleep(1000); await shot('5b_gate_zh');
    check(await ev(`document.getElementById('intro').textContent.includes('开启旅程')`), 'Chinese controls when Chinese is chosen');
    await key('Escape');
    check(await until(`${I}.reason==='skip' && !hogwarts.engine.manual`), 'Esc skips from the opening screen');

    await b.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
    await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await b.goto(`${server.url}?intro=1&touch=1&${MODS}`);
    await ready(); await until(`${I}?.state==='gate'`); await sleep(1000); await shot('6_phone_gate');
    await tap('#intro .in-start');
    check(await until(`${I}.state==='playing' && ${I}.video.currentTime>0.3`), 'tap starts the film on a phone');
    await sleep(800); await shot('7_phone_playing');
    await tap('#intro .in-skip');
    check(await until(`${I}.reason==='skip' && !hogwarts.engine.manual`), 'tap skips the film on a phone');
  }
  const bad = b.logs.filter((l) => l.level === 'exception' || (l.level === 'error' && /intro/.test(l.text + l.url)));
  check(!bad.length, 'no page errors' + (bad.length ? ': ' + bad.slice(0, 3).map((l) => l.text).join(' | ') : ''));
} catch (e) { check(false, e.message); }
await b.close(); await server.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
