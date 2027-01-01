// Runtime of one showing: clock, gates, player input, camera hand-over.
import { buildScene } from './scene.js';
import { createOverlay } from './overlay.js';
import { Director } from './director.js';
import { Takeover, chooseStage, LOOK } from './takeover.js';
import { SEG, AT, DURATION, locate } from './timeline.js';
import { FLOOR, ROOM, STAND, OWL_OUT } from './layout.js';
import { clamp, sat, lerp, smooth, ease, win, damp, DEG, dist, add, safe, wrapA } from './util.js';

export class Experience {
  static async create(ctx, name, progress) {
    const S = await buildScene(ctx, progress, name);
    try {
      S.overlay = await createOverlay(ctx, S.kit);
      const X = new Experience(ctx, S);
      progress?.(1);
      return X;
    } catch (e) { S.fx?.destroy(); S.stage.destroy(); S.kit.destroy(); throw e; }
  }
  constructor(ctx, S) {
    this.ctx = ctx; this.S = S;
    this.place = chooseStage(ctx.plan);
    S.stage.setFrame(this.place.origin, this.place.yaw);
    this.take = new Takeover(ctx);
    this.dir = new Director(S, this.place);
    this.active = false;
    this.sound = null;
    this.keys = new Set();
  }
  setName(n) { if (this.S.ink.name !== n) { this.S.ink.setName(n); this.S.ink.upload(); } }

  start({ name, autoplay = false, t = 0, hold = false, prompts } = {}) {
    if (this.active) this.stop();
    if (name) this.setName(name);
    this.autoplay = !!autoplay; this.hold = !!hold;
    this.prompts = prompts ?? !this.autoplay;
    this.t = 0; this.amb = 0; this.wait = 0; this.over = 0; this.ended = false; this.leaving = -1;
    this.look = [0, 0]; this.lookT = [0, 0]; this.idle = 0; this.walker = null; this.blendFrom = null; this.exitHold = -1; this.sinceStart = 0;
    this.knockT = -9; this.nextKnock = 5; this.acted = false; this.cues = new Set();
    this.keys.clear();
    this.S.stage.setFrame(this.place.origin, this.place.yaw);
    this.take.begin(this.S.stage);
    this.active = true;
    this.S.stage.enable(true); this.S.overlay.pass.enabled = true;
    this.fresh = true; this.seek(t);
    if (!this.warming) this.sound?.start(this);
  }

  /**
   * Visit, behind black, the moments that first touch costly things: the unmasked world and its
   * reflection, the pages, the boat, the parting fog and the lit castle. Their first-use costs are
   * then paid while loading. Leaves the experience running at t, held.
   */
  async prewarm(o, budget = 2500) {
    const t0 = performance.now(), ctx = this.ctx, E = ctx.engine;
    const info = (this.warmInfo = { frames: 0, ms: 0, worst: 0 });
    this.warming = []; this.fadeIn = 1;
    this.start({ ...o, hold: true });
    const marks = [AT.unmake.t0 + 1.5, AT.unmake.t0 + 8, AT.unmake.t0 + 17, AT.drift.t0 + 3, AT.reveal.t0 + 7, AT.reveal.t0 + 20.5, AT.land.t0 + 5, AT.read.t0 + 3, AT.rise.t0 + 20];
    this.warming = marks.filter((m) => m > this.t);
    const next = () => new Promise((r) => { const id = setTimeout(r, 250); requestAnimationFrame(() => { clearTimeout(id); r(); }); });
    try {
      const cr = ctx.services.get('creatures');
      const animals = cr?.prewarm ? Promise.resolve(safe(() => cr.prewarm(['owl', 'merfolk', 'grindylow']), null)).catch(() => {}) : null;
      while (this.active && this.warming.length && performance.now() - t0 < budget) {
        const f0 = performance.now();
        if (E.manual) E.frame(0); else await next();
        info.worst = Math.max(info.worst, performance.now() - f0); info.frames++;
        if (E.manual) await ctx.renderer.device?.queue.onSubmittedWorkDone();
      }
      const left = () => Math.max(0, budget - (performance.now() - t0));
      const cap = (p) => Promise.race([p, new Promise((r) => setTimeout(r, left()))]);
      if (animals) await cap(animals);
      if (ctx.renderer.pending?.size && ctx.renderer.whenIdle) await cap(ctx.renderer.whenIdle().catch(() => {}));
      await Promise.race([ctx.renderer.device?.queue.onSubmittedWorkDone(), new Promise((r) => setTimeout(r, 500))]);
    } catch (e) { console.warn('[letter] prewarm skipped', e); }
    this.warming = null; this.fadeIn = 0;
    info.ms = Math.round(performance.now() - t0); info.worst = Math.round(info.worst);
    if (!this.active) return false;
    if (this.take.wake) { safe(() => this.take.wake.remove?.()); this.take.wake = null; }
    this.sinceStart = 0; this.hold = !!o.hold; this.fresh = true; this.seek(o.t || 0);
    this.sound?.start(this);
    return true;
  }

  stop() {
    if (!this.active) return;
    this.active = false; this.warming = null; this.fadeIn = 0;
    this.sound?.stop();
    this.S.stage.enable(false); this.S.overlay.pass.enabled = false;
    this.take.end();
  }
  /** Leave with a short fade. */
  leave() { if (this.active && this.leaving < 0) { this.leaving = 0; this.sound?.fadeOut?.(0.6); } }

  seek(t) {
    t = clamp(+t || 0, 0, DURATION);
    const jump = Math.abs(t - this.t) > 0.5 || this.fresh !== false;
    this.t = t; this.amb = t; this.wait = 0; this.over = 0; this.ended = false; this.walker = null; this.blendFrom = null; this.acted = false;
    if (jump) { this.look = [0, 0]; this.lookT = [0, 0]; this.cues.clear(); }
    this.apply(0);
    if (jump) { this.ctx.camera.cut = true; this.sound?.seek?.(t); }
    this.fresh = false;
  }

  get gate() { const { seg, lt } = locate(this.t); return seg.gate && lt >= seg.dur - 1e-6 && !this.ended ? seg : null; }

  act() { if (this.gate) { this.acted = true; return true; } return false; }

  // ------------------------------------------------------------ input
  key(code, down) {
    if (down) this.keys.add(code); else this.keys.delete(code);
    if (code === 'Backspace' || code === 'KeyQ') { this.exitHold = down ? (this.exitHold < 0 ? 0 : this.exitHold) : -1; return; }
    if (!down) return;
    if (code === 'Escape') { this.leave(); return; }
    const g = this.gate;
    if (g && ['KeyE', 'Enter', 'NumpadEnter', 'Space', 'KeyF'].includes(code)) this.act();
    else if (g && g.gate.id === 'approach' && ['KeyW', 'ArrowUp'].includes(code) && this.autoplay) this.act();
  }
  mouse(dx, dy) { this.lookT[0] -= dx * 0.0022; this.lookT[1] -= dy * 0.0022; this.idle = 0; }

  // ------------------------------------------------------------ frame
  update(dt) {
    if (!this.active) return;
    if (this.warming) {
      if (this.leaving >= 0) { this.stop(); return; }
      if (this.warming.length) { this.t = this.amb = this.warming.shift(); this.ctx.camera.cut = true; }
      this.apply(0); return;
    }
    this.sinceStart += dt;
    if (this.exitHold >= 0) { this.exitHold += dt; if (this.exitHold > 1.0) { this.exitHold = -1; this.leave(); } }
    if (this.leaving >= 0) {
      this.leaving += dt;
      if (this.leaving > 0.7) { this.stop(); this.onEnd?.('exit'); return; }
    }
    if (!this.hold) this.advance(dt);
    this.apply(dt);
    this.sound?.update(dt);
  }

  advance(dt) {
    this.amb += dt; this.idle += dt;
    if (this.ended) { this.over += dt; return; }
    const g = this.gate;
    if (g && !this.autoplay) {
      this.wait += dt;
      let go = this.acted || this.wait > g.gate.wait;
      let skip = 0;
      if (g.gate.id === 'approach') {
        this.knockT += dt;
        if (this.wait > this.nextKnock) { this.knockT = -0.25; this.nextKnock = this.wait + 5; this.sound?.cue?.('knock2', 0.25); }
        if (this.walker && go) this.walker.auto = true;
        const arrived = this.walkStep(dt);
        if (this.walker) { go = arrived; if (arrived) skip = AT.walk.dur - 0.01; else if (this.walker.moving && !this.walker.auto) this.wait = Math.min(this.wait, g.gate.wait - 4); }
      }
      if (go) {
        if (this.walker) this.blendFrom = { cam: this.lastCam, t: 0 };
        this.walker = null; this.acted = false; this.wait = 0; this.knockT = -9; this.nextKnock = 5;
        const nx = SEG[g.i + 1];
        this.t = nx.t0 + skip;
        this.sound?.seek?.(this.t, true);
      }
      return;
    }
    const prev = this.t;
    this.t += dt;
    if (!this.autoplay) {
      const { seg } = locate(prev);
      if (seg.gate && this.t >= seg.t1) { this.t = seg.t1; this.wait = 0; this.acted = false; }
    }
    if (this.blendFrom) { this.blendFrom.t += dt; if (this.blendFrom.t > 2.5) this.blendFrom = null; }
    if (this.t >= DURATION) { this.t = DURATION; this.ended = true; this.onEnd?.('done'); }
  }

  /** Free walking while the first gate waits. Returns true on arrival. */
  walkStep(dt) {
    const K = this.keys, f = (K.has('KeyW') || K.has('ArrowUp') ? 1 : 0) - (K.has('KeyS') || K.has('ArrowDown') ? 1 : 0), s = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0);
    if (!this.walker) {
      if (!f && !s) return false;
      const c = this.dir.camera(this.t);
      this.walker = { p: c.pos.slice(), yaw: c.yaw + this.look[0], pitch: c.pitch + this.look[1], v: [0, 0], ph: 0, rise: 0, step: 0 };
      this.look = [0, 0]; this.lookT = [0, 0];
      this.sound?.cue?.('chair');
    }
    const W = this.walker;
    W.rise = Math.min(1, W.rise + dt / 1.2);
    W.yaw += this.lookT[0]; W.pitch = clamp(W.pitch + this.lookT[1], -1.1, 1.0); this.lookT = [0, 0];
    W.yaw -= ((K.has('ArrowRight') ? 1 : 0) - (K.has('ArrowLeft') ? 1 : 0)) * dt * 1.6;
    const fx = -Math.sin(W.yaw), fz = -Math.cos(W.yaw), sp = 1.1 * (W.rise > 0.5 ? 1 : 0.3), n = Math.hypot(f, s) || 1;
    let tx = ((fx * f - fz * s) / n) * sp, tz = ((fz * f + fx * s) / n) * sp;
    if (W.auto) {
      W.autoT = (W.autoT || 0) + dt; if (W.autoT > 6) return true;
      const via = W.p[0] < -0.5 && W.p[2] > -1.6 ? [-0.3, -0.8] : [STAND[0], STAND[2]];
      const dx = via[0] - W.p[0], dz = via[1] - W.p[2], d = Math.hypot(dx, dz) || 1; tx = (dx / d) * 1.0; tz = (dz / d) * 1.0;
      const ly = Math.atan2(-(OWL_OUT[0] - W.p[0]), -(OWL_OUT[2] - W.p[2]));
      W.yaw += wrapA(ly - W.yaw) * (1 - Math.exp(-2.5 * dt)); W.pitch = damp(W.pitch, -0.15, 2.5, dt);
    }
    W.v[0] = damp(W.v[0], tx, 6, dt); W.v[1] = damp(W.v[1], tz, 6, dt);
    let x = W.p[0] + W.v[0] * dt, z = W.p[2] + W.v[1] * dt;
    const R = 0.22;
    x = clamp(x, ROOM.x0 + R, ROOM.x1 - R); z = clamp(z, ROOM.z0 + R + 0.1, ROOM.z1 - R);
    for (const [ax, az, bx, bz] of this.S.room.colliders) {
      const cx = clamp(x, ax, bx), cz = clamp(z, az, bz), dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (d >= R) continue;
      if (d > 1e-5) { x = cx + (dx / d) * R; z = cz + (dz / d) * R; }
      else { const o = [[x - ax, -1, 0], [bx - x, 1, 0], [z - az, 0, -1], [bz - z, 0, 1]].sort((a, b) => a[0] - b[0])[0]; x += o[1] * dt; z += o[2] * dt; }
    }
    const moved = Math.hypot(x - W.p[0], z - W.p[2]);
    W.moving = moved > 1e-4;
    W.ph += moved * 4.6;
    if (Math.floor(W.ph / Math.PI) !== W.step) { W.step = Math.floor(W.ph / Math.PI); this.sound?.cue?.('step'); }
    W.p[0] = x; W.p[2] = z;
    W.y0 ??= W.p[1];
    W.p[1] = lerp(W.y0, STAND[1], ease(W.rise)) + Math.abs(Math.sin(W.ph)) * 0.015;
    if (Math.hypot(x - STAND[0], z - STAND[2]) < 0.55) { W.near = true; return true; }
    return false;
  }

  apply(dt) {
    const ctx = this.ctx, S = this.S, st = S.stage, cam = ctx.camera;
    const live = { over: this.over };
    if (this.walker) {
      const W = this.walker;
      live.walk = (c) => ({ ...c, pos: W.p.slice(), yaw: W.yaw, pitch: W.pitch, focus: Math.max(0.8, dist(W.p, OWL_OUT)) });
    } else {
      const lim = this.dir.out?.look ?? 0.3;
      this.lookT[0] = clamp(this.lookT[0], -lim * 1.4, lim * 1.4); this.lookT[1] = clamp(this.lookT[1], -lim * 0.8, lim * 0.8);
      if (this.idle > 2.5 || lim < 0.1) { this.lookT[0] = damp(this.lookT[0], 0, 0.8, dt); this.lookT[1] = damp(this.lookT[1], 0, 0.8, dt); }
      if (!this.gate) { const k = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0); if (k) { this.lookT[0] -= k * dt; this.idle = 0; } }
      this.look[0] = damp(this.look[0], this.lookT[0], 5, dt); this.look[1] = damp(this.look[1], this.lookT[1], 5, dt);
      live.look = this.look;
      if (this.blendFrom) {
        const B = this.blendFrom, k = ease(B.t / 2.5), a = B.cam;
        live.walk = (c) => ({ ...c, pos: c.pos.map((v, i) => lerp(a.pos[i], v, k)), yaw: a.yaw + wrapA(c.yaw - a.yaw) * k, pitch: lerp(a.pitch, c.pitch, k), fov: lerp(a.fov, c.fov, k) });
      }
    }
    if (this.knockT > -5) live.knockT = this.knockT < 0.45 ? this.knockT : this.knockT - 0.45 < 0.5 ? this.knockT - 0.45 : this.knockT;

    // move the stage along the lake
    const trav = this.dir.travel(this.t + this.over);
    const o = this.place.origin, d = [-Math.sin(this.place.yaw), -Math.cos(this.place.yaw)];
    st.setFrame([o[0] + d[0] * trav, 0, o[2] + d[1] * trav], this.place.yaw);

    // world weather: a breath of mist that clears with the reveal
    const W = ctx.world;
    const pre = 1 - smooth(AT.reveal.t0, AT.reveal.t0 + 14, this.t);
    W.weather.mist = W.weatherTarget.mist = lerp(LOOK.weather.mist, 0.6, pre);
    W.weather.fog = W.weatherTarget.fog = lerp(LOOK.weather.fog, 0.12, pre);

    const ex = W.env.exposure || 3.3;
    const O = this.dir.evaluate(this.t, this.amb, live);
    const ev = O.ev;
    // our own lights are authored in display units; the world's exposure shifts beneath them
    const scale = 1 / (ex * Math.pow(2, ev));
    st.set('time', this.t, this.amb, scale, 0);
    this.take.showWorld(O.world);
    this.take.castleLight(O.lights);
    this.take.companions(this.t > AT.unmake.t0);
    if (this.take.lamp) { const l = this.take.lamp; l.enabled = O.lampK > 0.01; l.intensity = 6 * O.lampK; l.position = st.toWorld(O.lamp); }
    if (O.travel > 0.5 && !this.take.wake) { const wa = ctx.services.get('water'); if (wa && !wa.fallback) this.take.wake = safe(() => wa.addWake({ id: 'letter.boat', follow: () => st.toWorld([0.45, 0, -1.85]), size: 1.6, strength: 0.6, foam: 0.3 }), null) || {}; }
    this.take.ambience(O.amb * (this.t > AT.open.t0 && this.t < AT.rise.t0 ? 0.4 : 1), O.cam.pos[1]);
    const cue = (id, t, fn) => { if (!this.warming && this.t >= t && !this.cues.has(id)) { this.cues.add(id); if (this.t - t < 1) safe(fn); } };
    const atm = ctx.services.get('atmosphere');
    cue('m1', AT.reveal.t0 + 15, () => atm?.meteor?.({ count: 1, dir: st.dirW([-0.3, 0.55, -1]), duration: 1.4 }));
    cue('m2', AT.rise.t0 + 17, () => atm?.meteor?.({ count: 3, dir: st.dirW([0.2, 0.5, -1]), duration: 1.3, spread: 4 }));
    cue('bell', AT.reveal.t0 + 18, () => ctx.services.get('castle')?.ringBell?.(8, false));
    cue('owl', AT.rise.t0 + 12, () => ctx.events.emit('owl:flyby', { near: st.toWorld([10, 30, -40]), dir: st.dirW([-1, 0.1, -0.3]) }));

    // camera
    const c = O.cam; this.lastCam = c;
    const cp = Math.cos(c.pitch), f = [-Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp];
    cam.position = st.toWorld(c.pos);
    cam.lookAt(add(cam.position, st.dirW(f)));
    cam.roll = c.roll || 0; cam.fov = c.fov; cam.exposure = ev;
    cam.near = c.pos[1] > 20 ? 0.1 : 0.03;
    // depth of field, specified as blur at infinity in fractions of frame height
    const H = ctx.renderer.height || 1080, fl = 0.012 / Math.tan((c.fov * DEG) / 2), S_ = Math.max(c.focus, fl * 1.1);
    if (c.blur > 0.0004) {
      const K = c.blur * 2; // coc diameter / sensor * ... radius_px = K*H/2*(z-S)/z
      cam.aperture = clamp((fl * fl) / ((S_ - fl) * 0.024 * K), 0.05, 64); cam.focusDistance = S_;
      const kk = ((fl * fl) / (cam.aperture * (S_ - fl)) / 0.024) * H * 0.5;
      st.set('dof', S_, kk, Math.min(40, H * 0.03), 1);
    } else { cam.aperture = 0; cam.focusDistance = S_; st.set('dof', S_, 0, 0, 0); }
    ctx.post.settings.bloom = O.bloom;

    // overlay
    const ov = S.overlay; ov.clear();
    ov.bars = O.bars;
    ov.fade = Math.max(O.fade, this.leaving >= 0 ? sat(this.leaving / 0.6) : 0, this.fadeIn || 0);
    const g = this.gate;
    if (g && this.prompts) {
      const w = this.autoplay ? this.t - g.t1 : this.wait;
      const a = smooth(this.autoplay ? 0 : 0.8, this.autoplay ? 0.4 : 2.2, w) * (this.walker?.moving ? 0.3 : 1);
      ov.text(g.gate.id, 0.5, 0.86, a * (0.72 + 0.12 * Math.sin(this.amb * 2)), 0.9, { back: 0.5 });
    }
    const rt = this.t - AT.rise.t0;
    ov.text('title', 0.5, 0.15, win(rt, 19, this.ended && !this.autoplay ? 1e9 : 29.5, 3.5, 3) * 0.95, 1, { back: 0.35 });
    if (!this.autoplay && !ctx.isCapture) ov.text('exit', 0.985, 0.978, win(this.sinceStart, 4, 11, 1.5, 2) * 0.45, 0.8, { right: true });
    if (this.exitHold > 0.1) { ov.ring(0.5, 0.84, this.exitHold, 0.8); ov.text('leave', 0.5, 0.9, 0.8, 0.8); }
  }

  destroy() { this.stop(); this.sound?.destroy?.(); this.S.fx.destroy(); this.S.overlay.pass.remove(); this.S.stage.destroy(); this.S.kit.destroy(); }
}
