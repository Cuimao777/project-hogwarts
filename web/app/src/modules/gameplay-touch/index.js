// Touch controls and the mobile performance profile. Provides the `touch` service while active.
// See docs/status/touch.md. On desktop and in capture mode this module does nothing.
import { touchWanted, mobileLevel, applyProfile, applyTrimControls } from './device.js';

// Module sources are imported before any prepare() or init(), so defaults set here still reach every module
// when the page was served without preboot.js.
let profile = { level: 'off', added: {} };
try {
  const E = globalThis.window?.hogwarts?.engine;
  if (E?.params) {
    profile = window.__hogwartsProfile || applyProfile(E.params);
    if (!window.__hogwartsProfile && profile.added.scale) E._resize();
  }
} catch (e) { console.warn('[touch] profile', e); }

export default {
  id: 'gameplay-touch',
  order: 98,
  deps: ['gameplay'],
  alwaysUpdate: true,
  async init(ctx) {
    this.t = null;
    if (touchWanted(ctx.params)) this.mod = await import('./app.js');
  },
  start(ctx) {
    const level = mobileLevel(ctx.params);
    if (level !== 'off') {
      const atmo = ctx.services.get('atmosphere');
      if (atmo?.setQuality && !ctx.params.has('rq') && ctx.params.get('quality') === 'low' && atmo.quality !== 'low') atmo.setQuality('low');
      if (level === 'trim') ctx.events.once('engine:ready', () => { profile.controls = applyTrimControls(ctx.engine); });
    }
    if (!this.mod) return;
    try {
      this.t = this.mod.createTouch(ctx, profile);
      ctx.services.provide('touch', this.t.api);
    } catch (e) { console.warn('[touch] unavailable', e); document.querySelectorAll('[data-owner="gameplay-touch"]').forEach((n) => n.remove()); document.documentElement.classList.remove('tc-on'); }
  },
  update() { this.t?.update(); },
};
