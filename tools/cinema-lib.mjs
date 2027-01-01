// Shared machinery for the cinema tools: module selection, frame transport, segmented encoding, contact sheets.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { ROOT } from './server.mjs';

export const CINEMA = 'gameplay-cinema';

/** Resolve the module list. `wip` swaps placeholder modules for their `_wip_*` counterparts when those exist. */
export function resolveModules({ modules, wip = 'auto', exclude } = {}) {
  const dir = path.join(ROOT, 'src', 'modules');
  const has = (m) => fs.existsSync(path.join(dir, m, 'index.js'));
  const live = fs.readdirSync(dir).filter((d) => !d.startsWith('_') && !d.startsWith('.') && has(d));
  const MAP = { castle: '_wip_castle', 'interiors-halls': '_wip_halls', interiors: '_wip_interiors', 'characters-creatures': '_wip_creatures', characters: '_wip_npcs', terrain: '_wip_terrain', 'terrain-grounds': '_wip_grounds', water: '_wip_water', 'water-magic': '_wip_magic' };
  const placeholder = (m) => { try { const s = fs.readFileSync(path.join(dir, m, 'index.js'), 'utf8'); return /placeholder|first-pass/i.test(s.slice(0, 400)) || /placeholder:\s*true/.test(s); } catch { return false; } };
  let list = modules ? modules.split(',').map((s) => s.trim()).filter(Boolean) : live.slice();
  if (!list.includes(CINEMA)) list.push(CINEMA);
  const swapped = [];
  if (wip !== 'off' && wip !== false) list = list.map((m) => { const w = MAP[m]; if (w && has(w) && (wip === 'on' || wip === true || placeholder(m))) { swapped.push(`${m}->${w}`); return w; } return m; });
  if (!modules && !swapped.length) return { modules: undefined, exclude, swapped };
  return { modules: list.join(','), exclude, swapped };
}

export function hasFfmpeg() { try { return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0; } catch { return false; } }
export function ffmpeg(args) { const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { encoding: 'utf8', maxBuffer: 1 << 26 }); if (r.status !== 0) throw new Error('ffmpeg failed: ' + (r.stderr || r.error)); return r; }

/** Loopback sink that receives raw frames and blobs from the page. */
export async function createSink() {
  const sink = { onFrame: null, blobs: new Map() };
  const srv = http.createServer((req, res) => {
    res.setHeader('access-control-allow-origin', '*'); res.setHeader('access-control-allow-headers', '*');
    if (req.method === 'OPTIONS') { res.end(); return; }
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const buf = Buffer.concat(chunks), u = new URL(req.url, 'http://x');
      try {
        if (u.pathname === '/frame') await sink.onFrame?.(buf, +u.searchParams.get('i'));
        else sink.blobs.set(u.searchParams.get('k') || 'blob', buf);
        res.end('ok');
      } catch (e) { res.statusCode = 500; res.end(String(e)); }
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  sink.url = `http://127.0.0.1:${srv.address().port}`;
  sink.close = () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r); });
  return sink;
}

/** Installs window.__cine in the page. */
export function pageAgent(sinkUrl) {
  return `(() => {
  const h = window.hogwarts, E = h.engine, C = () => h.service('cinematics'), SINK = ${JSON.stringify(sinkUrl)};
  const post = async (p, body) => { const r = await fetch(SINK + p, { method: 'POST', body }); if (!r.ok) throw new Error('sink ' + r.status + ' ' + await r.text()); };
  const A = window.__cine = { fmt: E.gpu.format.startsWith('bgra') ? 'bgra' : 'rgba', w: E.renderer.width, h: E.renderer.height };
  const pixels = async () => { const { data, w, h: hh, bpr } = await E.readback(); if (bpr === w * 4) return data; const o = new Uint8Array(w * hh * 4); for (let y = 0; y < hh; y++) o.set(data.subarray(y * bpr, y * bpr + w * 4), y * w * 4); return o; };
  const prewarm = async () => { try { const cr = h.service('creatures'); if (cr && cr.prewarm) await Promise.race([cr.prewarm(), new Promise((r) => setTimeout(r, 30000))]); } catch {} };
  A.sound = () => C().soundtrack();
  A.begin = async (id, o) => { await prewarm(); h.beginFixedStep(1 / o.fps); A.o = o; A.i = o.from || 0; const ok = C().offline.begin(id, { at: A.i / o.fps, record: !!o.record, seed: o.seed ?? 1, letterbox: o.letterbox, titles: o.titles, noFade: o.noFade, maxFF: o.maxFF }); if (!ok) throw new Error('cannot start ' + id); A.first = true; return { duration: C().duration, shots: C().shots() }; };
  A.run = async (n) => {
    const dt = 1 / A.o.fps, off = C().offline; let cuts = 0, inflight = null;
    for (let k = 0; k < n; k++) {
      const warm = await off.frame(dt, A.first); A.first = false;
      if (warm < 0) throw new Error('playback stopped unexpectedly');
      if (warm > 0) { cuts++; await off.warm(A.o.warm ?? warm); }
      await off.render();
      const px = await pixels();
      if (inflight) await inflight;
      inflight = post('/frame?i=' + A.i, px);
      A.i++;
    }
    if (inflight) await inflight;
    return { i: A.i, cuts, t: C().time, shot: C().shot?.id };
  };
  A.end = () => { const r = C().report(); A.report = { bad: [...new Set(r.log.filter((e) => !e.ok).map((e) => (e.shot || '') + ':' + e.what + (e.info ? ' ' + e.info : '')))], missing: r.missing }; const s = C().offline.end(); h.endFixedStep(); return s; };
  A.audio = async (spec) => {
    const a = h.service('audio'); if (!a?.renderOffline) return null;
    const wav = await a.renderOffline(spec); await post('/blob?k=wav', wav); return wav.stats || {};
  };
  // ---- contact sheet
  A.sheet = async (id, o) => {
    const c = C();
    await prewarm();
    if (!c.offline.begin(id, { at: 0, seed: o.seed ?? 1, letterbox: o.letterbox, titles: o.titles, noFade: o.noFade, record: !!o.record })) throw new Error('cannot start ' + id);
    const dur = c.duration, shots = c.shots();
    let times = o.times;
    if (!times) {
      if (o.perShot) { times = []; for (const s of shots) { if (o.only && !o.only.some((q) => s.id.includes(q))) continue; for (let k = 0; k < o.perShot; k++) times.push(s.start + s.duration * (o.perShot === 1 ? 0.5 : 0.08 + (0.84 * k) / (o.perShot - 1))); } }
      else { const n = o.n || 12, a = o.from ?? 0, b = o.to ?? dur; times = Array.from({ length: n }, (_, k) => a + ((k + 0.5) / n) * (b - a)); }
    }
    times = times.map((t) => Math.min(Math.max(0, t), dur - 0.05)).sort((x, y) => x - y);
    const cols = o.cols || Math.min(4, Math.ceil(Math.sqrt(times.length))), rows = Math.ceil(times.length / cols);
    const tw = o.tw || 480, th = Math.round((tw * E.renderer.height) / E.renderer.width), lab = o.labels === false ? 0 : 20;
    const cv = new OffscreenCanvas(cols * tw, rows * (th + lab)), g = cv.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height);
    const meta = [];
    let cur = -1;
    for (let k = 0; k < times.length; k++) {
      const t = times[k];
      let si = 0; while (si < shots.length - 1 && t >= shots[si + 1].start) si++;
      if (si !== cur || o.seek) { if (!(cur === -1 && si === 0)) c.seek(o.seek ? t : shots[si].start); cur = si; }
      if (t - c.time > 1e-4) c.offline.skip(t - c.time, o.step || 1 / 15);
      E.camera.cut = true;
      await c.offline.warm(o.warm || 12);
      const bmp = await createImageBitmap(await h.captureBlob({ format: 'jpeg', quality: 0.95 }));
      const x = (k % cols) * tw, y = Math.floor(k / cols) * (th + lab);
      g.drawImage(bmp, x, y, tw, th); bmp.close();
      const sh = c.shot;
      if (lab) { g.fillStyle = '#ddd'; g.font = '13px Consolas, monospace'; g.fillText(t.toFixed(2) + 's  ' + sh.id + ' +' + sh.t.toFixed(1) + '  ' + E.world.timeString, x + 5, y + th + 15); }
      meta.push({ t: +t.toFixed(2), shot: sh.id, cam: E.camera.position.map((v) => +v.toFixed(1)) });
      if (o.each) await post('/blob?k=f' + k, await h.captureBlob({ format: o.each === 'png' ? 'png' : 'jpeg', quality: 0.93 }));
    }
    await post('/blob?k=sheet', await cv.convertToBlob({ type: 'image/jpeg', quality: 0.9 }));
    const rep = c.report(); const snd = c.offline.end();
    return { duration: dur, shots, meta, report: rep, sound: o.record ? snd : undefined };
  };
  return { fmt: A.fmt, w: A.w, h: A.h };
})()`;
}

export function encoder({ file, w, h, fps, fmt, crf = 18, preset = 'medium', codec = 'libx264' }) {
  const v = codec.includes('nvenc') ? ['-c:v', codec, '-preset', 'p5', '-rc', 'vbr', '-cq', String(crf), '-b:v', '0'] : ['-c:v', codec, '-preset', preset, '-crf', String(crf)];
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', fmt, '-s', `${w}x${h}`, '-r', String(fps), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', ...v, '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-g', String(Math.round(fps * 2)), '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  let err = null;
  const done = new Promise((res, rej) => { ff.on('error', (e) => { err = e; rej(e); }); ff.on('close', (c) => (c === 0 ? res() : rej((err = new Error('ffmpeg exited ' + c))))); });
  done.catch(() => {});
  ff.stdin.on('error', (e) => { err = e; });
  return {
    async write(buf) { if (err) throw err; if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r)); },
    async end() { ff.stdin.end(); await done; },
    kill() { try { ff.kill('SIGKILL'); } catch {} },
  };
}

const log = (...a) => console.error('[cinema]', ...a);

/**
 * Render one sequence in segments. `open()` must return a capture session ({eval, close}).
 * Completed segments survive crashes and are reused with `resume`.
 */
export async function renderSequence(open, o) {
  const out = path.resolve(o.out);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const work = o.work ? path.resolve(o.work) : path.join(ROOT, 'tmp', 'cinema', 'render', path.basename(out).replace(/\.\w+$/, ''));
  const key = JSON.stringify([o.id, o.w, o.h, o.fps, o.crf, o.codec, o.segment, o.from, o.to, o.letterbox, o.seed, o.audio]);
  const manFile = path.join(work, 'manifest.json');
  let man = null;
  if (o.resume && fs.existsSync(manFile)) { try { man = JSON.parse(fs.readFileSync(manFile, 'utf8')); } catch {} if (man && man.key !== key) { log('settings changed; starting over'); man = null; } }
  if (!man) { fs.rmSync(work, { recursive: true, force: true }); man = { key, done: [], sound: null }; }
  fs.mkdirSync(work, { recursive: true });
  const save = () => fs.writeFileSync(manFile, JSON.stringify(man));

  const sink = await createSink();
  let cap = null, agent = null, retries = o.retries ?? 3;
  const ensure = async () => { if (!cap) { cap = await open(); agent = await cap.eval(pageAgent(sink.url)); } return cap; };
  const drop = async () => { if (cap) { try { await cap.close(); } catch {} cap = null; } };
  const t0 = Date.now();
  try {
    await ensure();
    if (!man.duration) {
      const info = await cap.eval(`(()=>{const c=hogwarts.service('cinematics'); if(!c) throw new Error('cinematics service missing'); const s=c.shots(${JSON.stringify(o.id)}); return {shots:s, duration:s.reduce((a,b)=>a+b.duration,0), available: c.info(${JSON.stringify(o.id)})?.available !== false};})()`);
      if (!info.duration) throw new Error(`unknown sequence '${o.id}'`);
      const gaps = info.shots.filter((s) => s.id.endsWith('_alt')).map((s) => s.id.slice(0, -4));
      if (!info.available || gaps.length) {
        const msg = `${o.id}: content is missing${gaps.length ? ' for ' + gaps.join(', ') : ''}`;
        if (o.strict) throw new Error(msg + ' (--allow-missing renders anyway)');
        log('warning: ' + msg);
      }
      man.duration = info.duration; man.shots = info.shots; save();
    }
    const fps = o.fps, total = Math.round(man.duration * fps);
    const f0 = Math.max(0, Math.round((o.from || 0) * fps)), f1 = Math.min(total, o.to ? Math.round(o.to * fps) : total);
    // segment boundaries prefer cuts, so a resumed render restarts cleanly
    if (!man.segs) {
      const cuts = man.shots.map((s) => Math.round(s.start * fps)).filter((f) => f > f0 && f < f1);
      const len = Math.max(fps, Math.round((o.segment || 10) * fps)), segs = [];
      let a = f0;
      while (a < f1) {
        let b = Math.min(f1, a + len);
        if (b < f1) { const near = cuts.filter((c) => c > a + len * 0.5 && c < a + len * 1.6).sort((x, y) => Math.abs(x - b) - Math.abs(y - b))[0]; if (near) b = near; if (f1 - b < len * 0.4) b = f1; }
        segs.push([a, b]); a = b;
      }
      man.segs = segs; save();
    }
    const segFile = (i) => path.join(work, `seg_${String(i).padStart(3, '0')}.mp4`);
    let live = -1, rendered = 0; const tR = Date.now();
    let base = null;
    const keepSound = (snd) => { if (snd) { man.sound = mergeSound(base, snd, man.runFrom / fps); save(); } };
    const finishRun = async () => {
      if (live < 0 || !cap) return;
      keepSound(await cap.eval('__cine.end()'));
      const rep = await cap.eval('__cine.report');
      if (rep?.bad?.length) log(`${o.id}: staging that did not take effect: ${rep.bad.join(', ')}`);
      if (rep?.missing?.length) log(`${o.id}: services not found: ${rep.missing.join(', ')}`);
      live = -1;
    };
    for (let i = 0; i < man.segs.length; i++) {
      const [a, b] = man.segs[i];
      if (man.done.includes(i) && fs.existsSync(segFile(i))) continue;
      for (;;) {
        let enc = null;
        try {
          await ensure();
          if (live !== a) {
            await finishRun();
            await cap.eval(`__cine.begin(${JSON.stringify(o.id)}, ${JSON.stringify({ fps, from: a, record: !!o.audio, seed: o.seed, letterbox: o.letterbox, titles: o.titles, warm: o.warm })})`, 600000);
            live = a; man.runFrom = a; base = man.sound;
          }
          const tmp = segFile(i) + '.part.mp4';
          enc = encoder({ file: tmp, w: agent.w, h: agent.h, fps, fmt: agent.fmt, crf: o.crf, preset: o.preset, codec: o.codec });
          let got = 0;
          sink.onFrame = async (buf) => { got++; await enc.write(buf); };
          while (live < b) {
            const n = Math.min(b - live, Math.max(1, Math.round(fps)));
            const r = await cap.eval(`__cine.run(${n})`, o.stall || 300000);
            live = r.i; rendered += n;
            const el = (Date.now() - tR) / 1000, rate = rendered / el;
            if (!o.quiet) log(`${o.id} ${(live / fps).toFixed(1)}/${(f1 / fps).toFixed(1)}s  [${r.shot}]  ${rate.toFixed(1)} fps  eta ${Math.round((f1 - live) / rate)}s`);
          }
          await enc.end(); enc = null;
          if (got !== b - a) throw new Error(`segment ${i}: got ${got} of ${b - a} frames`);
          fs.renameSync(tmp, segFile(i));
          man.done.push(i); save();
          // checkpoint the soundtrack so that a resumed render keeps it
          if (o.audio) keepSound(await cap.eval('__cine.sound()'));
          break;
        } catch (e) {
          enc?.kill(); live = -1;
          if (retries-- <= 0) throw e;
          log(`segment ${i} failed (${e.message}); restarting the browser, ${retries + 1} attempt(s) left`);
          await drop();
        }
      }
    }
    await finishRun();
    // soundtrack
    let wav = null;
    if (o.audio && !man.sound) {
      // every segment was already done but the sound log is missing: replay without drawing
      await ensure();
      await cap.eval(`(async()=>{const c=hogwarts.service('cinematics'); c.offline.begin(${JSON.stringify(o.id)},{record:true,seed:${o.seed ?? 1}}); c.offline.skip(c.duration); return 1;})()`, 900000);
      man.sound = await cap.eval(`hogwarts.service('cinematics').offline.end()`);
    }
    if (o.audio && man.sound) {
      wav = path.join(work, 'sound.wav');
      const spec = { ...man.sound, duration: man.duration };
      if (o.audioMix) spec.volume = o.audioMix;
      fs.writeFileSync(path.join(work, 'sound.json'), JSON.stringify(spec));
      await ensure();
      log(`rendering soundtrack (${spec.events.filter((e) => e.name).length} sounds)`);
      const stats = await cap.eval(`__cine.audio(${JSON.stringify(spec)})`, 900000);
      if (stats && sink.blobs.get('wav')) { fs.writeFileSync(wav, sink.blobs.get('wav')); log('audio', JSON.stringify(stats)); } else { log('audio service unavailable; writing silent video'); wav = null; }
    }
    const list = path.join(work, 'list.txt');
    fs.writeFileSync(list, man.segs.map((_, i) => `file '${segFile(i).replace(/\\/g, '/')}'`).join('\n'));
    const args = ['-f', 'concat', '-safe', '0', '-i', list];
    if (wav) args.push('-ss', String(f0 / fps), '-t', String((f1 - f0) / fps), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'loudnorm=I=-18:TP=-1.5:LRA=14', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    else args.push('-c', 'copy');
    ffmpeg([...args, '-movflags', '+faststart', out]);
    if (wav && o.keepAudio) fs.copyFileSync(wav, out.replace(/\.\w+$/, '.wav'));
    let errors = [];
    try { errors = await cap.eval('hogwarts.getErrors()'); } catch {}
    if (!o.keep) fs.rmSync(work, { recursive: true, force: true });
    log(`wrote ${out} in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    return { out, errors, seconds: (Date.now() - t0) / 1000 };
  } finally { await drop(); await sink.close(); }
}

function mergeSound(a, b, from) {
  if (!a || from <= 0.01) return b;
  b = { ...b, events: b.events || [] };
  const ev = a.events.filter((e) => e.t < from);
  if (b.mood) ev.push({ t: from, mood: b.mood });
  if (b.ambience) ev.push({ t: from, env: b.ambience, listener: b.listener });
  return { ...a, events: [...ev, ...b.events.filter((e) => e.t >= from)] };
}

export async function contactSheet(cap, o) {
  const sink = await createSink();
  try {
    await cap.eval(pageAgent(sink.url));
    const r = await cap.eval(`__cine.sheet(${JSON.stringify(o.id)}, ${JSON.stringify(o)})`, 3600000);
    const out = path.resolve(o.out); fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, sink.blobs.get('sheet'));
    if (o.each) r.meta.forEach((m, k) => { const f = out.replace(/\.\w+$/, '') + `_${String(k).padStart(2, '0')}_${m.t.toFixed(1)}s.${o.each === 'png' ? 'png' : 'jpg'}`; fs.writeFileSync(f, sink.blobs.get('f' + k)); m.file = f; });
    return { ...r, out };
  } finally { await sink.close(); }
}
