// Deferred compilation of mesh pipelines in live play.
// Loading waits only for the pipelines of geometry that can be seen from around the opening camera position.
// The rest compile a few at a time after the first frame, nearest first. A draw that needs one of them promotes it
// at once, and renderer.whenIdle() still waits for everything. Never active in capture mode.
import { LAYERS } from './scene.js';

const OPEN = new Float32Array(24); for (let i = 3; i < 24; i += 4) OPEN[i] = 1e12;
const PRE = new Set(['opaque', 'cutout', 'skywindow', 'portal']);
// Content that only shows up close or on demand; used to guess before the opening camera is known.
const NEAR_ONLY = /^(castle_relief|castle_life_ice|land\.grass|land\.fallingLeaves|gameplay_broom|creatures_(ghost|squid|contact|glow)|water_(leaf|rock|weed|ruin|fur|glow|lamp)|npcs_canopy)/;

/** Which kind of opening this boot has, so that guesses learnt on one visit fit the next. */
export function openingKey(params) {
  if (!params) return '';
  return ['view', 'cam', 'mode', 'cine'].map((k) => (params.has(k) ? k + '=' + params.get(k) : '')).join('&');
}

export const lazyAllowed = (p) => !globalThis.__lite && !['capture', 'nolazy', 'noearly', 'debug', 'letter'].some((k) => p.has(k));

export class LazyPipes {
  constructor(r, camera, params) {
    this.r = r; this.camera = camera;
    this.key = openingKey(params);
    this.phase = 'load';          // load -> select -> live -> off
    this.held = [];               // jobs not started
    this.running = new Set();
    this.limit = 6; this.liveLimit = Math.max(2, Math.min(4, ((navigator.hardwareConcurrency || 8) >> 2)));
    this.active = 0;
    this.stats = { deferred: 0, promoted: 0, missed: 0, doneMs: 0 };
    this.missedNow = 0;
  }

  /** Called by the renderer for every new mesh pipeline. */
  add(e, sub, pass, label, owner, run) {
    const job = { e, sub, pass, label, owner, run, state: 'held', p: null, rank: 0, group: sub.shader?.id || 0, late: false };
    job.done = new Promise((res) => (job.res = res));
    e.job = job;
    this.held.push(job);
    return job;
  }

  start(job, urgent) {
    if (job.state === 'held') {
      job.state = 'run';
      if (job.lead?.state === 'held') this.start(job.lead, urgent);
      this.running.add(job);
      job.p = job.run().then(() => {
        // never leave a depth-only silhouette while the colour pass of a deferred surface is still compiling
        const lead = job.lead;
        if (lead && lead.state !== 'done' && job.e.pipe) { const p = job.e.pipe, rev = job.e.rev; job.e.pipe = null; return lead.done.then(() => { if (job.e.rev === rev) job.e.pipe = p; }); }
      }).finally(() => {
        job.state = 'done'; this.running.delete(job);
        if (job.e.job === job) job.e.job = null;
        job.res();
        if (job.wasLate) this.shadowStale = true;
        // jobs promoted by want() or guard() stay in `held` after they finish
        if (this.phase === 'live' && !this.running.size && !this.held.some((j) => j.state === 'held')) { this.held = []; this.finish(); }
      });
    }
    if (urgent && job.state === 'run' && !job.urgent) { job.urgent = true; this.r._track(job.p); }
    return job.done;
  }

  pump() {
    const lim = this.phase === 'live' ? this.liveLimit : this.limit;
    while (this.active < lim) {
      const i = this.held.findIndex((j) => j.state === 'held' && (this.phase === 'live' || j.early));
      if (i < 0) break;
      const job = this.held.splice(i, 1)[0];
      this.active++;
      this.start(job, this.phase !== 'live').finally(() => { this.active--; this.pump(); });
    }
  }

  entries(d, fn) {
    const rc = d.sub.renderClass;
    const main = this.r._entry(d.sub, 'main');
    fn(main);
    if (PRE.has(rc)) { const pre = this.r._entry(d.sub, 'pre'); if (pre.job && main.job) pre.job.main = main.job; fn(pre); }
    if (d.sub.castShadow && d.batch.castShadow) fn(this.r._entry(d.sub, 'shadow'));
  }

  /** While modules load: start what the opening view is likely to need. */
  early() {
    const r = this.r, pc = r.gpu.precompile;
    const known = pc?.lateFor?.(this.key);
    const cam = this.camera.position;
    for (const b of r.scene.batches) {
      if (!b) continue;
      let guess;
      if (!known) {
        const interior = (b.layers & (LAYERS.interior | LAYERS.portalOnly | LAYERS.hidden)) && !(b.layers & (LAYERS.default | LAYERS.exterior));
        guess = !interior && b._enabled && (b.count > 0 || b.dynamic);
        if (guess && b.count > 0 && !b.dynamic && !b.noCull && b.maxDistance < 1e8) {
          const p = b.getPosition(0), L = b.localSphere;
          if (b.count === 1 && Math.hypot(p[0] + L[0] - cam[0], p[1] + L[1] - cam[1], p[2] + L[2] - cam[2]) - L[3] > b.maxDistance * 1.5) guess = false;
        }
      }
      for (const l of b.lods) for (const sm of l.mesh.submeshes) {
        const rc = sm.renderClass;
        const one = (pass) => {
          const e = r._entry(sm, pass), j = e.job;
          if (!j || j.state !== 'held' || j.early) return;
          if (known) { if (known.get(j.label) === 0) j.early = true; }
          else if (guess && !NEAR_ONLY.test(j.label)) j.early = true;
        };
        one('main');
        if (PRE.has(rc)) one('pre');
        if (sm.castShadow && b.castShadow) one('shadow');
      }
    }
    // with a manifest the precompiler already works through these; only adopt finished ones
    if (known) {
      for (const j of this.held) if (j.early && j.state === 'held' && pc.isDone(j.label)) this.start(j, true);
      this.held = this.held.filter((j) => j.state === 'held');
      return;
    }
    this.pump();
  }

  /** Distance from p to the nearest instance of b (0 inside). */
  gap(b, p) {
    const C = b._cl;
    if (C && !b.noCull) {
      let best = Infinity;
      for (let c = 0, n = b._clN * 8; c < n; c += 8) {
        const d = Math.hypot(C[c] - p[0], C[c + 1] - p[1], C[c + 2] - p[2]) - C[c + 3] - C[c + 4];
        if (d < best) best = d;
      }
      return Math.max(0, best);
    }
    if (!b.count || (b.noCull && b.dynamic)) return Infinity;
    return this.rawGap(b, p);
  }
  rawGap(b, p) {
    const f = this.r.scene.instances.f32, L = b.localSphere;
    let best = Infinity; const step = Math.max(1, b.count >> 5);
    for (let i = 0; i < b.count; i += step) {
      const o = (b.start + i) * 24;
      const x = f[o] * L[0] + f[o + 1] * L[1] + f[o + 2] * L[2] + f[o + 3], y = f[o + 4] * L[0] + f[o + 5] * L[1] + f[o + 6] * L[2] + f[o + 7], z = f[o + 8] * L[0] + f[o + 9] * L[1] + f[o + 10] * L[2] + f[o + 11];
      const d = Math.hypot(x - p[0], y - p[1], z - p[2]) - L[3] - b.padding;
      if (d < best) best = d;
    }
    return Math.max(0, best);
  }

  /** Choose the pipelines needed around the camera, in every direction and with some room to move. */
  select(camera, indoor) {
    const r = this.r, sc = r.scene;
    this.phase = 'select';
    sc.prepare();
    const p = camera.position;
    const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
    const reach = indoor ? 25 : 120;
    const v = { planes: OPEN, lodOrigin: p, mask: r.mainView.mask, mode: 0, lodScale: k, distScale: 1 };
    const need = new Set(), rank = new Map();
    const seen = new Map();
    for (const b of sc.live) {
      let m = 0;
      const g = this.gap(b, p);
      if (b._enabled && b.count > 0 && (b.layers & v.mask)) {
        if (b.shadowOnly) m = g < 600 ? 15 : 0;
        else {
          v.distScale = (b.maxDistance + reach * k) / Math.max(b.maxDistance, 1e-3);
          m = sc._lodMask(b, v);
          // other LODs of a nearby batch share shaders in most cases; take them all when close
          if (m && g < reach) m = 15;
        }
      }
      // hidden or empty batches: order by distance, guessing from where they sit
      const score = (b._enabled && b.count ? g : 400 + (isFinite(g) ? g : 300)) + ((b.layers & LAYERS.interior) && !indoor ? 150 : 0);
      seen.set(b, [m, score]);
    }
    for (const d of sc.draws) {
      const [m, score] = seen.get(d.batch);
      this.entries(d, (e) => {
        const j = e.job; if (!j) return;
        if (m & d.bit) need.add(j);
        const s = score + (j.pass === 'main' ? 0 : 1);
        if (!(rank.get(j) <= s)) rank.set(j, s);
      });
    }
    const pc = r.gpu.precompile;
    const rest = [];
    const list = this.held.filter((j) => j.state === 'held');
    list.sort((a, b) => (pc?.costOf?.(b.label) || 0) - (pc?.costOf?.(a.label) || 0));
    for (const j of list) {
      if (need.has(j)) { this.start(j, true); continue; }
      if (pc?.isDone?.(j.label)) { this.start(j, true); continue; }
      j.late = true; j.rank = rank.get(j) ?? 2000;
      if (j.main && !need.has(j.main)) j.lead = j.main;
      rest.push(j);
    }
    // keep each shader's passes together
    const g = new Map();
    for (const j of rest) g.set(j.group, Math.min(g.get(j.group) ?? Infinity, j.rank));
    rest.sort((a, b) => g.get(a.group) - g.get(b.group) || a.group - b.group || (a.pass === 'main' ? -1 : 0) - (b.pass === 'main' ? -1 : 0));
    this.held = rest;
    for (const j of this.running) if (need.has(j) || !j.urgent) this.start(j, true);
  }

  /** Labels of the mesh pipelines needed around the current camera (used when baking the manifest). */
  survey(camera, indoor) {
    const r = this.r, sc = r.scene, out = new Set(), p = camera.position;
    sc.prepare();
    const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360), reach = indoor ? 25 : 120;
    const v = { planes: OPEN, lodOrigin: p, mask: r.mainView.mask, mode: 0, lodScale: k, distScale: 1 };
    for (const d of sc.draws) {
      const b = d.batch;
      if (!b._enabled || !b.count || !(b.layers & v.mask)) continue;
      v.distScale = (b.maxDistance + reach * k) / Math.max(b.maxDistance, 1e-3);
      let m = b.shadowOnly ? (this.gap(b, p) < 600 ? 15 : 0) : sc._lodMask(b, v);
      if (m && !b.shadowOnly && this.gap(b, p) < reach) m = 15;
      if (!(m & d.bit)) continue;
      const n = (d.sub.shader && !d.sub.shader.failed ? d.sub.shader : r.defaultShader).name, rc = d.sub.renderClass;
      out.add(`${n}.main.${rc}`);
      if (PRE.has(rc)) out.add(`${n}.pre.${rc}`);
      if (d.sub.castShadow && b.castShadow) out.add(`${n}.shadow.${rc === 'cutout' ? 'cutout' : 'opaque'}`);
    }
    return [...out];
  }

  /** A draw wants a pipeline that has not been compiled. */
  want(job) {
    if (job.urgent) return;
    if (this.phase === 'load') { this.start(job, true); return; }
    if (job.late) { job.late = false; this.stats.promoted++; this.missedNow++; if (this.phase === 'live') { this.stats.missed++; (this.stats.late ||= []).push(job.label); } if (job.pass === 'shadow') job.wasLate = true; }
    if (job.lead) this.want(job.lead);
    this.start(job, true);
  }

  async idle() {
    const r = this.r;
    r._refreshStages();
    for (let i = 0; i < 20 && r.pending.size; i++) await Promise.allSettled([...r.pending]);
  }

  /** After the first frame. */
  release() {
    this.held = this.held.filter((j) => j.state === 'held');
    this.stats.deferred = this.held.length;
    this.heldGroups = new Set(this.held.map((j) => j.group));
    const pc = this.r.gpu.precompile;
    if (pc) for (const j of this.held) pc.note(j.desc, j.owner);
    pc?.markLate?.(this.key, new Set(this.held.map((j) => j.label)));
    this.phase = 'live';
    this.t0 = performance.now();
    if (!this.held.length && !this.running.size) { this.finish(); return; }
    setTimeout(() => this.pump(), 300);
  }

  /** Per frame while deferred pipelines remain. */
  frame() {
    if (this.phase === 'live' && this.held.length && this.r.frameIndex % 20 === 0) this.lookAhead();
    if (this.shadowStale) {
      this.shadowStale = false;
      this.r.shelterDirty = true;
      try { this.r.shadowProvider?.invalidate?.(); } catch {}
    }
  }

  /** Move pipelines of geometry about to come into range to the front of the queue. */
  lookAhead() {
    const r = this.r, sc = r.scene, cam = r.camera || this.camera, p = cam.position;
    const k = Math.tan((cam.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
    const v = { planes: OPEN, lodOrigin: p, mask: r.mainView.mask, mode: 0, lodScale: k, distScale: 1 };
    const front = new Set();
    for (const d of sc.draws) {
      const b = d.batch;
      if (!b._enabled || !b.count) continue;
      const sh = d.sub.shader?.id || 0;
      if (!this.heldGroups?.has(sh)) continue;
      v.distScale = (b.maxDistance + 250 * k) / Math.max(b.maxDistance, 1e-3);
      if (sc._lodMask(b, v) & d.bit) this.entries(d, (e) => { if (e.job?.state === 'held') front.add(e.job.group); });
    }
    if (!front.size) return;
    const a = this.held.filter((j) => front.has(j.group)), c = this.held.filter((j) => !front.has(j.group));
    this.held = a.concat(c);
  }

  /**
   * Before drawing a live frame: if the camera has jumped to a place whose pipelines are still deferred, start them
   * and keep the previous picture on screen until they are ready (bounded), so the jump shows a complete view.
   */
  guard(camera) {
    if (this.hold) return true;
    if (this.phase !== 'live' || this.r.immediate || !this.canHold?.()) return false;
    const p = camera.position, q = this.last || p;
    if (this.skipGuard) { this.skipGuard = false; this.last = [p[0], p[1], p[2]]; return false; }
    const jumped = camera.cut || Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 40;
    this.last = [p[0], p[1], p[2]];
    if (!jumped) return false;
    const r = this.r, sc = r.scene;
    sc.prepare();
    const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
    const v = { planes: OPEN, lodOrigin: p, mask: r.mainView.mask, mode: 0, lodScale: k, distScale: 1 };
    const wait = [];
    for (const d of sc.draws) {
      const b = d.batch;
      if (!b._enabled || !b.count || !this.heldGroups.has(d.sub.shader?.id || 0)) continue;
      if (!(sc._lodMask(b, v) & d.bit)) continue;
      this.entries(d, (e) => {
        const j = e.job;
        if (!j || j.state === 'done') return;
        if (!j.urgent) { if (j.late) { j.late = false; this.stats.promoted++; } if (j.lead) this.want(j.lead); this.start(j, true); }
        wait.push(j.done);
      });
    }
    if (!wait.length) return false;
    this.stats.held = (this.stats.held || 0) + 1;
    this.hold = Promise.race([Promise.all(wait), new Promise((res) => setTimeout(res, 4000))]).then(() => {
      this.hold = null; camera.cut = true; this.last = null; this.skipGuard = true;
      this.r.shelterDirty = true;
      try { this.r.shadowProvider?.invalidate?.(); this.r.post.resetExposure?.(); } catch {}
    });
    return true;
  }

  flush() {
    const list = this.held; this.held = [];
    for (const j of list) this.start(j, true);
    for (const j of this.running) this.start(j, true);
    if (this.phase !== 'off') { this.phase = 'off'; this.r.lazy = null; this.frame(); }
  }

  finish() {
    this.stats.doneMs = Math.round(performance.now() - (this.t0 || 0));
    this.frame();
    this.phase = 'off'; this.r.lazy = null;
  }
}
