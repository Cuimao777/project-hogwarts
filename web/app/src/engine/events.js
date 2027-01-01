import { reportError } from './errors.js';

export class EventBus {
  constructor() { this.map = new Map(); this.log = []; this.trace = false; }
  /** Subscribe. 'prefix:*' wildcards and '*' are supported. Returns unsubscribe fn. */
  on(type, fn, owner = 'engine') {
    if (!this.map.has(type)) this.map.set(type, new Set());
    const h = { fn, owner, type };
    this.map.get(type).add(h);
    return () => this.map.get(type)?.delete(h);
  }
  once(type, fn, owner) { const off = this.on(type, (p, t) => { off(); fn(p, t); }, owner); return off; }
  emit(type, payload = {}) {
    if (this.trace) { this.log.push({ type, payload, t: performance.now() }); if (this.log.length > 200) this.log.shift(); }
    this._fire(type, payload, type);
    const i = type.indexOf(':');
    if (i > 0) this._fire(type.slice(0, i) + ':*', payload, type);
    this._fire('*', payload, type);
  }
  _fire(key, payload, type) {
    const s = this.map.get(key); if (!s) return;
    for (const h of [...s]) { try { h.fn(payload, type); } catch (e) { reportError(h.owner, e, `in handler for '${type}'`); } }
  }
  removeByOwner(owner) { for (const s of this.map.values()) for (const h of [...s]) if (h.owner === owner) s.delete(h); }
}

/** Named services. Consumers must tolerate a missing service (module not loaded). */
export class ServiceRegistry {
  constructor() { this.map = new Map(); this.waiters = new Map(); this.owners = new Map(); }
  provide(name, api, owner = 'engine') {
    if (this.map.has(name) && !this.map.get(name)?.fallback) console.warn(`[services] '${name}' provided by ${owner} replaces ${this.owners.get(name)}`);
    this.map.set(name, api); this.owners.set(name, owner);
    const w = this.waiters.get(name);
    if (w) { this.waiters.delete(name); for (const cb of w) { try { cb.fn(api); } catch (e) { reportError(cb.owner, e); } } }
    return api;
  }
  get(name) { return this.map.get(name); }
  has(name) { return this.map.has(name); }
  /** Call fn(api) now or as soon as the service is provided. */
  use(name, fn, owner = 'engine') {
    if (this.map.has(name)) { try { fn(this.map.get(name)); } catch (e) { reportError(owner, e); } return; }
    if (!this.waiters.has(name)) this.waiters.set(name, []);
    this.waiters.get(name).push({ fn, owner });
  }
  list() { return [...this.map.keys()].map((k) => ({ name: k, owner: this.owners.get(k) })); }
  removeByOwner(owner) { for (const [k, o] of this.owners) if (o === owner) { this.map.delete(k); this.owners.delete(k); } }
}
