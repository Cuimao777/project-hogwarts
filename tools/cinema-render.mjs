#!/usr/bin/env node
// Render PROJECT HOGWARTS cinematics to MP4 with a fixed timestep, or to a contact sheet for review.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './server.mjs';
import { openCapture } from './capture.mjs';
import { resolveModules, renderSequence, contactSheet, hasFfmpeg, ffmpeg } from './cinema-lib.mjs';

const HELP = `Usage: node tools/cinema-render.mjs <id>[,<id>...] [options]
       node tools/cinema-render.mjs --list

Video
  --out <file.mp4>        Output (default captures/cinema/<id>.mp4). With several ids, a directory or a pattern with {id}.
  --res <WxH>             Resolution (default 1920x1080; 1280x720 for contact sheets)
  --fps <n>               Frames per second (default 30)
  --from <s> --to <s>     Render only part of the sequence
  --crf <n>               Quality, lower is better (default 18)
  --preset <name>         x264 preset (default medium)
  --codec <name>          libx264 (default), libx265, h264_nvenc, hevc_nvenc
  --audio                 Render a soundtrack through audio.renderOffline and mux it in
  --keep-audio            Also write the soundtrack as .wav
  --mix music=0.8,sfx=1   Soundtrack bus levels

Resilience
  --segment <s>           Segment length in seconds (default 10; boundaries snap to cuts)
  --resume                Reuse finished segments of an interrupted render
  --retries <n>           Browser restarts allowed after a failure (default 3)
  --keep                  Keep segment files in tmp/cinema/render/
  --allow-missing         Render even when a module the film needs failed to load

Contact sheet
  --sheet [file.jpg]      Contact sheet instead of video (default captures/cinema/<id>_sheet.jpg)
  --n <count>             Evenly spaced frames (default 12)
  --per-shot <n>          n frames from every shot
  --times 1,5.5,9         Explicit times
  --only a,b              Restrict --per-shot to matching shot ids
  --cols <n> --tile <px>  Layout
  --each [png]            Also save every frame
  --report                Print the staging report

Look
  --letterbox <aspect|0>  Override the film's letterbox
  --no-titles --no-fade
  --warm <frames>         Warm-up frames rendered at every cut (default 24)
  --quality <level>       Renderer quality: low, medium, high, ultra
  --seed <n>

World
  --modules a,b           Load only these modules (cinema and rendering are added)
  --exclude a,b
  --wip [auto|on|off]     Substitute _wip_* modules (auto: only for placeholders)
  --params 'k=v'
  --thumb <s>             Also extract a still at this time next to the video
`;

const FLAGS = new Set(['audio', 'keep-audio', 'resume', 'keep', 'no-titles', 'no-fade', 'list', 'help', 'report', 'quiet', 'verbose', 'allow-missing']);
const OPTIONAL = new Set(['sheet', 'each', 'wip']);
function parse(argv) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { o._.push(a); continue; }
    let k = a.slice(2), v;
    const eq = k.indexOf('='); if (eq > 0) { v = k.slice(eq + 1); k = k.slice(0, eq); }
    else if (FLAGS.has(k)) v = true;
    else if (OPTIONAL.has(k)) v = argv[i + 1] && !argv[i + 1].startsWith('--') && (k !== 'sheet' || /\.(jpe?g|png)$|[\\/]/i.test(argv[i + 1])) && (k !== 'each' || /^(png|jpe?g)$/.test(argv[i + 1])) && (k !== 'wip' || /^(auto|on|off)$/.test(argv[i + 1])) ? argv[++i] : true;
    else { if (i + 1 >= argv.length) throw new Error(`missing value for --${k}`); v = argv[++i]; }
    o[k] = v;
  }
  return o;
}
const num = (v, d) => (v === undefined ? d : Number(v));

async function main() {
  const o = parse(process.argv.slice(2));
  if (o.help || (!o._.length && !o.list && !o.id)) { console.log(HELP); return; }
  const sheet = o.sheet !== undefined;
  const [w, h] = (o.res || (sheet ? '1280x720' : o.list ? '640x360' : '1920x1080')).toLowerCase().split('x').map(Number);
  const mods = resolveModules({ modules: o.modules, wip: o.wip === true ? 'on' : o.wip || 'auto', exclude: o.exclude });
  if (mods.swapped.length) console.error('[cinema] using work-in-progress modules:', mods.swapped.join(', '));
  const params = [o.params || '', o.quality ? `rq=${o.quality}` : ''].filter(Boolean).join('&');

  // one browser shared by consecutive sequences
  let shared = null;
  const open = async () => {
    if (!shared) shared = await openCapture({ width: w, height: h, modules: mods.modules, exclude: mods.exclude, params, timeout: num(o.timeout, 600), verbose: !!o.verbose });
    const c = shared;
    return { eval: c.eval, close: async () => { if (shared === c) shared = null; await c.close(); } };
  };
  const keepOpen = async () => { const c = await open(); return { eval: c.eval, close: async () => {}, real: c }; };
  try {
    if (o.list) {
      const c = await open();
      const l = await c.eval(`hogwarts.service('cinematics').list({info:'all'})`);
      for (const f of l) console.log(`${f.id.padEnd(22)} ${String(f.duration ? f.duration.toFixed(1) + 's' : 'loop').padStart(7)}  ${f.kind.padEnd(10)} ${f.title}${f.available ? '' : '  (missing content)'}`);
      return;
    }
    let ids = (o.id || o._.join(',')).split(',').filter(Boolean);
    if (ids.includes('all') || ids.includes('spectacles')) {
      const c = await open();
      const l = await c.eval(`hogwarts.service('cinematics').list({info:true})`);
      ids = l.filter((f) => f.kind === 'spectacle' || (ids.includes('all') && (f.kind === 'tour' || f.kind === 'trailer'))).map((f) => f.id);
    }
    const common = { letterbox: o.letterbox !== undefined ? +o.letterbox : undefined, titles: o['no-titles'] ? false : undefined, seed: num(o.seed, 1), warm: num(o.warm) };
    for (const id of ids) {
      const pick = (dflt) => (!o.out ? path.join(ROOT, 'captures', 'cinema', dflt) : o.out.includes('{id}') ? o.out.replace('{id}', id) : ids.length > 1 || !path.extname(o.out) ? path.join(o.out, dflt) : o.out);
      if (sheet) {
        const c = await open();
        const out = typeof o.sheet === 'string' ? (ids.length > 1 ? path.join(o.sheet, `${id}_sheet.jpg`) : o.sheet) : pick(`${id}_sheet.jpg`);
        const r = await contactSheet(c, { id, out, ...common, n: num(o.n, 12), perShot: num(o['per-shot']), times: o.times?.split(',').map(Number), only: o.only?.split(','), cols: num(o.cols), tw: num(o.tile), from: num(o.from), to: num(o.to), each: o.each === true ? 'jpg' : o.each, noFade: !!o['no-fade'] });
        console.log(r.out);
        const bad = r.report.log.filter((e) => !e.ok);
        if (o.report) console.log(JSON.stringify(r.report, null, 1));
        else if (bad.length) console.error('[cinema] staging that did not take effect:', [...new Set(bad.map((e) => `${e.shot}:${e.what}`))].join(', '));
        continue;
      }
      if (!hasFfmpeg()) throw new Error('ffmpeg not found on PATH');
      const out = pick(`${id}.mp4`);
      let failed = false;
      const opener = async () => { if (failed && shared) { const c = shared; shared = null; await c.close(); } failed = true; return keepOpen(); };
      const mix = o.mix ? Object.fromEntries(o.mix.split(',').map((p) => p.split('=')).map(([k, v]) => [k, +v])) : undefined;
      const r = await renderSequence(opener, { id, out, w, h, fps: num(o.fps, 30), ...common, crf: num(o.crf, 18), preset: o.preset || 'medium', codec: o.codec || 'libx264',
        from: num(o.from), to: num(o.to), segment: num(o.segment, 10), resume: !!o.resume, retries: num(o.retries, 3), keep: !!o.keep, audio: !!o.audio, keepAudio: !!o['keep-audio'], audioMix: mix, quiet: !!o.quiet, strict: !o['allow-missing'] && !o.modules && !o.exclude });
      if (r.errors.length) console.error(`[cinema] ${r.errors.length} engine error(s):`, [...new Set(r.errors.map((e) => `[${e.source}] ${String(e.message).slice(0, 160)}`))].slice(0, 6).join('\n  '));
      if (o.thumb !== undefined) ffmpeg(['-ss', String(o.thumb), '-i', r.out, '-frames:v', '1', '-q:v', '2', r.out.replace(/\.\w+$/, '.jpg')]);
      console.log(r.out);
    }
  } finally { if (shared) await shared.close(); }
}

main().catch((e) => { console.error('[cinema] FAILED:', e?.message || e); process.exitCode = 1; });
