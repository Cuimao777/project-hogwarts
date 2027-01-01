// Cinematics: timeline sequencer, the five spectacles, the 90-second tour and the attract loop.
// Provides the `cinematics` service. See docs/status/cinema.md.
import { createOverlay } from './overlay.js';
import { createCinema } from './core.js';

export default {
  id: 'gameplay-cinema',
  order: 95,
  alwaysUpdate: true,
  async init(ctx) {
    this.overlay = await createOverlay(ctx);
    this.core = createCinema(ctx, this.overlay);
    ctx.services.provide('cinematics', this.core.api);
    ctx.events.once('engine:ready', () => queueMicrotask(() => { try { this.core.ready(); } catch (e) { console.warn('[cinema]', e); } }));
    if (!ctx.isCapture || ctx.params.has('ui') || ctx.params.has('mode')) {
      const api = () => this.core.api;
      for (const f of api().list({ info: true })) if (f.kind !== 'ambient') ctx.control('play_' + f.id, { type: 'button', label: `▶ ${f.titleZh} ${f.title}`, action: () => api().play(f.id) });
      ctx.control('stop', { type: 'button', label: '停止播放 Stop cinematic', action: () => api().stop() });
      ctx.control('letterbox', { type: 'select', label: '画幅 Letterbox', options: ['auto', 'off', '2.39', '2.0', '1.85'], get: () => (api().settings.letterbox === null ? 'auto' : api().settings.letterbox === 0 ? 'off' : String(api().settings.letterbox)), set: (v) => api().setLetterbox(v === 'auto' ? null : v === 'off' ? 0 : +v) });
      ctx.control('titles', { type: 'toggle', label: '片头字幕 Titles', get: () => api().settings.titles, set: (v) => (api().settings.titles = !!v) });
    }
    ctx.stats('cinematic', () => (this.core.api.playing ? `${this.core.api.current} ${this.core.api.time.toFixed(1)}s` : '-'));
  },
  update(dt) { this.core.update(dt); },
  lateUpdate(dt) { this.core.lateUpdate(dt); },
};
