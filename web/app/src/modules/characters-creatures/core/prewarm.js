// Builds creature models in background workers so that meeting an animal never stalls a frame.
// Builds start before the module initialises. Whatever is ready by start() is installed behind the
// loading screen; later arrivals are installed in small steps spread over several frames.
import { EAGER, LAZY } from './catalog.js';
import { Skeleton } from './rig.js';

const now = () => performance.now();
const r1 = (v) => +v.toFixed(1);

export class Prewarm {
  constructor(ctx) {
    this.ctx = ctx;
    this.jobs = new Map(); this.queue = []; this.done = []; this.workers = [];
    this.off = ctx.params?.get?.('prewarm') === '0' || typeof Worker === 'undefined';
    this.failed = false; this.started = false; this.waiters = []; this.cool = 0; this.held = 0;
    this.stats = { built: 0, sync: 0, workerMs: 0, installMs: 0, worstInstallMs: 0, worstKey: null, wallMs: 0, loadMs: 0, commits: 0, atLoad: 0, eager: 0 };
    this.perKey = {};
  }
  get active() { return !this.off && !this.failed; }

  /** Queue every known model for the given systems. */
  prefetch(systems) {
    if (!this.active) return;
    for (const s of systems) for (const [key, job] of EAGER[s] || []) this._job(key, job, true);
    for (const s of systems) for (const [key, job] of LAZY[s] || []) this._job(key, job, false);
    this.start();
  }
  _job(key, job, eager) {
    let J = this.jobs.get(key);
    if (J) return J;
    J = { key, job, eager, state: 'queued', prio: () => 1000 + this.jobs.size, ms: 0, worst: 0 };
    if (eager) J.promise = new Promise((r) => (J.resolve = r));
    this.jobs.set(key, J); this.queue.push(J);
    return J;
  }

  /** Resolves to {rig, skel, geos, radius} for an eagerly needed model, or null when the caller should build it. */
  async take(key, limit = 20000) {
    const J = this.jobs.get(key);
    if (!J?.eager || !this.active) return null;
    let timer;
    const res = await Promise.race([J.promise, new Promise((r) => (timer = setTimeout(() => r(null), limit)))]);
    clearTimeout(timer);
    J.resolve = null; J.promise = null;
    if (!res) { J.state = 'done'; return null; }
    this.stats.eager++;
    const skel = Object.assign(new Skeleton(), res.rig.skel);
    res.rig.skel = skel;
    return { rig: res.rig, skel, geos: res.geos, radius: res.radius };
  }

  /**
   * key: unique id. job: see catalog.js. rig(extra) -> model without geometry.
   * install(model) uploads it; it may be a generator whose yields mark points where work can pause until the next frame.
   * prio() -> lower runs first.
   */
  add(key, job, rig, install, prio = () => 1000) {
    const J = this._job(key, job, false);
    if (J.install) return;
    Object.assign(J, { rig, install, prio });
    if (J.state === 'ready') this.done.push(J);
    if (this.started) this.start();
  }
  pending(key) { const J = this.jobs.get(key); return !!J && this.active && (J.state === 'queued' || J.state === 'busy' || J.state === 'ready'); }
  /** Move a model to the front of the queue. */
  want(key) {
    const J = this.jobs.get(key); if (!J || J.urgent) return;
    if (J.state === 'queued' || J.state === 'busy' || J.state === 'ready') { J.urgent = true; if (!this.started) this.start(); }
    if (J.state === 'ready') { const i = this.done.indexOf(J); if (i > 0) this.done.unshift(this.done.splice(i, 1)[0]); }
  }
  drainOne(key) {
    const J = this.jobs.get(key); if (!J || J.state !== 'ready' || !J.install) return;
    const i = this.done.indexOf(J); if (i >= 0) this.done.splice(i, 1);
    while (J.state === 'ready') this._step(J, true);
    this.check();
  }
  /** The caller built it synchronously. */
  cancel(key) { const J = this.jobs.get(key); this.stats.sync++; if (J && J.state !== 'done') { J.state = 'done'; J.res = J.it = null; this.check(); } }

  start() {
    if (!this.started) { this.started = true; this.t0 = now(); }
    if (this.active && !this.workers.length && this.queue.some((J) => J.state === 'queued')) {
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) >> 2));
      try {
        for (let i = 0; i < Math.min(n, this.queue.length); i++) {
          const w = new Worker(new URL('./buildWorker.js', import.meta.url), { type: 'module' });
          const W = { w, job: null };
          w.onmessage = (e) => this.onMessage(W, e.data);
          w.onerror = (e) => { e.preventDefault?.(); this.fail(e.message || 'worker error'); };
          this.workers.push(W);
        }
      } catch (e) { this.fail(String(e)); return; }
      this.watch();
    }
    this.pump(); this.check();
  }
  // a worker that goes silent must not leave animals invisible
  watch() {
    clearTimeout(this.dog);
    if (this.workers.length) this.dog = setTimeout(() => this.fail('timeout'), 90000);
  }
  fail(why) {
    if (this.failed) return;
    this.failed = true; console.warn('[creatures] background model builds unavailable, building on demand:', why);
    this.stop();
    for (const J of this.jobs.values()) J.resolve?.(null);
    // finish anything half installed
    for (const J of this.done.splice(0)) while (J.state === 'ready') this._step(J, true);
    this.check(); this.tick?.();
  }
  stop() { clearTimeout(this.dog); for (const W of this.workers) W.w.terminate(); this.workers = []; }
  pump() {
    this.queue = this.queue.filter((J) => J.state === 'queued');
    for (const W of this.workers) {
      if (W.job || !this.queue.length) continue;
      let bi = 0, bs = Infinity;
      this.queue.forEach((J, i) => { let s = 1e6; try { s = J.eager ? -2 : J.urgent ? -1 : J.prio(); } catch {} if (s < bs) { bs = s; bi = i; } });
      const J = this.queue.splice(bi, 1)[0];
      J.state = 'busy'; W.job = J;
      W.w.postMessage({ id: J.key, job: J.job });
    }
    if (!this.queue.length && this.workers.length && this.workers.every((W) => !W.job)) { this.stop(); this.tBuilt = now(); }
  }
  onMessage(W, d) {
    this.watch();
    if (d.hello) return;
    const J = this.jobs.get(d.id); W.job = null;
    if (J && J.state === 'busy') {
      if (!d.error) this.stats.workerMs += d.ms;
      if (J.eager) { J.state = 'done'; J.resolve?.(d.error ? null : d); if (d.error) console.warn(`[creatures] could not prebuild ${J.key}:`, d.error); }
      else if (d.error) { J.state = 'error'; console.warn(`[creatures] could not prebuild ${J.key}:`, d.error); }
      else { J.state = 'ready'; J.res = d; if (J.install) { if (J.urgent) this.done.unshift(J); else this.done.push(J); } }
    }
    this.pump();
    if (this.waiters.length) this.drain(Infinity);
    this.check();
    this.tick?.();
  }

  *_steps(J) {
    const M = J.rig(J.res.extra);
    if (M.skel.count !== J.res.bones) throw new Error('rig mismatch');
    M.geos = J.res.geos; J.res = null;
    yield 'rig';
    const it = J.install(M);
    if (it && typeof it.next === 'function') yield* it;
  }
  /** Run one slice of an install. Returns false when the job is parked before its final step. */
  _step(J, force) {
    if (J.parked && !force) return false;
    const t = now(); let label = J.next || 'rig', fin = false;
    try {
      J.it ||= this._steps(J);
      const r = J.it.next();
      if (r.done) fin = true;
      else { label = r.value || label; J.next = label === 'stage' ? 'mesh' : label === 'mesh' ? 'stage' : 'install'; if (r.value === 'commit') { J.parked = true; J.next = 'commit'; } }
    } catch (e) { J.state = 'error'; console.warn(`[creatures] could not install ${J.key}:`, e); fin = true; }
    const ms = now() - t, s = this.stats;
    J.ms += ms; s.installMs += ms;
    if (ms > J.worst) J.worst = ms;
    if (this.loading) s.loadMs += ms;
    else if (ms > s.worstInstallMs) { s.worstInstallMs = ms; s.worstKey = `${J.key}:${label}`; }
    if (fin) {
      if (J.state === 'ready') { J.state = 'done'; s.built++; if (this.loading) s.atLoad++; }
      this.perKey[J.key] = r1(J.ms); J.it = J.res = null; J.parked = false;
    }
    return true;
  }

  /** Install finished models within a time budget (ms). Infinity finishes everything now.
   *  worstInstallMs covers only work done after loading. */
  drain(budget = 2) {
    if (!this.done.length) return;
    const all = budget === Infinity, t0 = now();
    if (all) {
      for (const J of this.done.splice(0)) while (J.state === 'ready') this._step(J, true);
      this.held = 0; this.check(); return;
    }
    // after an expensive slice, leave a few frames alone
    if (this.cool > 0 && !this.done[0].urgent) { this.cool--; return; }
    let i = 0;
    while (i < this.done.length) {
      const J = this.done[i];
      if (J.state !== 'ready') { this.done.splice(i, 1); continue; }
      if (!this._step(J, false)) { i++; continue; }
      if (now() - t0 >= budget) break;
    }
    // each new batch makes the engine rebuild its draw layout, so parked models are committed together
    const parked = this.done.filter((J) => J.parked && J.state === 'ready');
    if (parked.length) {
      this.held ||= t0;
      const more = this.left() > parked.length;
      if (parked.some((J) => J.urgent) || !more || t0 - this.held > 4000) {
        if (now() - t0 < budget || parked.some((J) => J.urgent)) {
          for (const J of parked) while (J.state === 'ready') this._step(J, true);
          this.done = this.done.filter((J) => J.state === 'ready'); this.held = 0; this.stats.commits++;
        }
      }
    }
    const spent = now() - t0;
    if (spent > 6) this.cool = Math.min(20, Math.ceil(spent / 3));
    this.check();
  }
  /** Wait up to `limit` ms for outstanding builds, then install everything that is ready. */
  async settle(limit) {
    this.start();
    const busy = () => this.active && [...this.jobs.values()].some((J) => J.install && (J.state === 'queued' || J.state === 'busy'));
    if (limit > 0 && busy()) await new Promise((r) => { const t = setTimeout(r, limit); this.tick = () => { if (!busy()) { clearTimeout(t); r(); } }; });
    this.tick = null;
    this.loading = true;
    try { this.drain(Infinity); } finally { this.loading = false; }
  }
  left() { let n = 0; if (this.active) for (const J of this.jobs.values()) if (J.install && (J.state === 'queued' || J.state === 'busy' || J.state === 'ready')) n++; return n; }
  check() {
    if (this.left()) return;
    // time from the first build until the workers finished (or until the last install, when installs trail behind)
    if (this.started && !this.stats.wallMs && [...this.jobs.values()].some((J) => J.install)) this.stats.wallMs = (this.loading && this.tBuilt ? this.tBuilt : now()) - this.t0;
    const w = this.waiters; this.waiters = [];
    for (const r of w) r(this.report());
  }
  /** Resolves once every queued model is installed. */
  ready(keys) {
    this.start();
    if (keys) for (const k of keys) this.want(k);
    this.drain(Infinity);
    if (!this.left()) return Promise.resolve(this.report());
    return new Promise((r) => this.waiters.push(r));
  }
  report() {
    const s = this.stats;
    return { background: this.active, built: s.built, pending: this.left(), sync: s.sync, workerMs: Math.round(s.workerMs), installMs: Math.round(s.installMs),
      worstInstallMs: r1(s.worstInstallMs), worstKey: s.worstKey, wallMs: Math.round(s.wallMs), atLoad: s.atLoad, loadMs: Math.round(s.loadMs), lateCommits: s.commits, eager: s.eager, perKey: { ...this.perKey } };
  }
}
