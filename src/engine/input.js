// Input with prioritized handlers. Handlers return true to consume the event.
import { reportError } from './errors.js';

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, dx: 0, dy: 0, wheel: 0, buttons: 0, locked: false };
    this.handlers = [];
    this.actions = new Map();
    this.enabled = true;
    const typing = (e) => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') || e.target?.isContentEditable;
    addEventListener('keydown', (e) => {
      if (typing(e) || !this.enabled) return;
      this.keys.add(e.code);
      if (this._dispatch('keydown', e)) { e.preventDefault(); return; }
      if (e.code === 'Space') e.preventDefault();
      if (!e.repeat && !e.ctrlKey && !e.metaKey) for (const a of this.actions.values()) if (a.code === e.code) {
        try { a.fn(e); } catch (err) { reportError(a.owner, err); }
        e.preventDefault();
        break;
      }
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); this._dispatch('keyup', e); });
    addEventListener('blur', () => { this.keys.clear(); this.mouse.buttons = 0; });
    canvas.addEventListener('mousedown', (e) => { canvas.focus(); this.mouse.buttons = e.buttons; this._dispatch('mousedown', e); });
    addEventListener('mouseup', (e) => { this.mouse.buttons = e.buttons; this._dispatch('mouseup', e); });
    addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = (e.clientX - r.left) / r.width; this.mouse.y = (e.clientY - r.top) / r.height;
      this.mouse.dx += e.movementX || 0; this.mouse.dy += e.movementY || 0;
      this._dispatch('mousemove', e);
    });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (!this._dispatch('wheel', e)) this.mouse.wheel += Math.sign(e.deltaY); }, { passive: false });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.mouse.locked = document.pointerLockElement === canvas; });
  }
  down(...codes) { return codes.some((c) => this.keys.has(c)); }
  /** on(type, fn(event), priority=0). Higher priority runs first; return true to consume. */
  on(type, fn, priority = 0, owner = 'engine') {
    const h = { type, fn, priority, owner };
    this.handlers.push(h); this.handlers.sort((a, b) => b.priority - a.priority);
    return () => { this.handlers = this.handlers.filter((x) => x !== h); };
  }
  /** Bind a named action to a key code, e.g. bind('freeze', 'Space', fn, 'Freeze time'). Rebinding the same name replaces it. */
  bind(name, code, fn, description = '', owner = 'engine') {
    for (const [n, a] of this.actions) if (a.code === code && n !== name) console.warn(`[input] ${code} bound to both '${n}' and '${name}'`);
    this.actions.set(name, { name, code, fn, description, owner });
    return () => this.actions.delete(name);
  }
  unbind(name) { this.actions.delete(name); }
  listActions() { return [...this.actions.values()].map(({ name, code, description, owner }) => ({ name, code, description, owner })); }
  lockPointer() { try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch {} }
  unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
  _dispatch(type, e) {
    for (const h of this.handlers) {
      if (h.type !== type) continue;
      try { if (h.fn(e) === true) return true; } catch (err) { reportError(h.owner, err); }
    }
    return false;
  }
  endFrame() { this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0; }
  removeByOwner(owner) { this.handlers = this.handlers.filter((h) => h.owner !== owner); for (const [n, a] of this.actions) if (a.owner === owner) this.actions.delete(n); }
}
