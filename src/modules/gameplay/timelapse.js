// TIME LAPSE: compress a day, a week or a year.
import { clamp } from './util.js';

export const SCALES = {
  // seconds: real duration of one span. days: in-world days elapsed over that span.
  day: { zh: '一日', en: 'A day', seconds: 48, days: 1 },
  week: { zh: '一周', en: 'A week', seconds: 70, days: 7 },
  // A full turn of the seasons in the 30 s the brief asks for; ten sunrises keep sun and moon readable.
  year: { zh: '一年', en: 'A year', seconds: 30, days: 10, year: true },
};

export function createTimelapse(G) {
  const { ctx } = G, W = ctx.world;
  const S = { scale: 'day', rate: 1, paused: false, saved: null, start: 0, active: false };

  function apply() {
    if (!S.active) return;
    const sc = SCALES[S.scale];
    const ts = ctx.clock.timeScale || 1;
    W.dayLength = S.paused ? 0 : (sc.seconds / sc.days / S.rate) * ts;
    W.daysPerYear = sc.year ? sc.days : S.saved.daysPerYear;
  }
  function setScale(name) {
    if (!SCALES[name]) return false;
    S.scale = name; S.start = W.totalHours; S.paused = false;
    apply(); G.ui?.refresh('timelapse');
    ctx.events.emit('gameplay:timelapse', { scale: name, seconds: SCALES[name].seconds / S.rate });
    return true;
  }
  return Object.assign(S, {
    setScale, apply,
    cycle(d = 1) { const k = Object.keys(SCALES); return setScale(k[(k.indexOf(S.scale) + d + k.length) % k.length]); },
    setRate(r) { S.rate = clamp(r, 0.1, 8); apply(); },
    pause(p = !S.paused) { S.paused = p; apply(); G.ui?.refresh('timelapse'); },
    progress() { const sc = SCALES[S.scale]; return ((W.totalHours - S.start) / 24 / sc.days); },
    enter(opts = {}) {
      S.saved = { dayLength: W.dayLength, daysPerYear: W.daysPerYear };
      S.active = true; S.paused = false;
      ctx.camera.roll = 0;
      G.free.enter();
      setScale(opts.scale || S.scale);
    },
    exit() {
      S.active = false;
      if (S.saved) { W.dayLength = S.saved.dayLength; W.daysPerYear = S.saved.daysPerYear; S.saved = null; }
      ctx.events.emit('gameplay:timelapse', { scale: null });
    },
    update(dt) { G.free.update(dt); },
  });
}
