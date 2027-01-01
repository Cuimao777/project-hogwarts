// Special pack: trick steps, secret doors, gated and moving staircases, the rising stair, and hidden passages.
import { defineMat } from '../../lib.js';
import { createKit, startKit } from './util.js';
import { setupDoors } from './doors.js';
import { setupTricks } from './trick.js';
import { setupEscalators } from './escalator.js';
import { setupGated } from './gates.js';
import { setupSwivel } from './swivel.js';
import { setupPassages } from './passages.js';

defineMat('special_moon', null, [0.3, 0.32, 0.36], { mode: 'glow', emit: 1.4, rough: 0.35, metal: 0.6 });
defineMat('special_glow', null, [0.3, 0.22, 0.12], { mode: 'glow', emit: 1.6 });

function expose(W, K) {
  W.api.special = {
    _kit: K,
    /** Secret doors guarding hidden stairs. */
    secrets: () => (K.secrets || []).map((D) => ({ id: D.id, stair: D.st.key || D.st.id, kind: D.kind, room: D.room, pos: [D.G.p[0], D.G.y, D.G.p[1]], open: !!D.door?.open })),
    tricks: () => (K.tricks || []).map((T) => ({ id: T.id, state: T.state, pos: T.pos, count: T.count })),
    triggerTrick: (id) => !!K.tricks?.find((T) => T.id === id)?.trigger(),
    passages: () => (K.passages || []).map((P) => ({ id: P.id, name: P.plan.name, room: P.room, to: P.plan.to, kind: P.kind, pos: P.pos, blocked: !!P.plan.blocked, open: P.open })),
    escalators: () => (W.escalators || []).map((E) => ({ id: E.id, on: E.on, speed: E.speed, riding: E.riding })),
    setEscalator: (id, on = true) => (W.escalators || []).find((E) => E.id === id || E.stair === id)?.set(on) ?? false,
    state: () => ({
      friday: K.friday ? { friday: K.friday.friday, target: K.friday.st.gateTarget } : null,
      moon: K.moon ? { open: K.moon.open } : null,
      swivel: K.swivel ? { state: K.swivel.ctl.state, target: K.swivel.ctl.target } : null,
    }),
    /** Force calendar conditions ({weekday, night}) or pass null to follow the world clock again. */
    override(o) { K.override = o ? { weekday: K.world().weekday ?? 0, night: K.world().night ?? 0, ...o } : null; K.settle(); return this.state(); },
  };
}

export default {
  setup(W) {
    const K = (W.special = createKit(W));
    for (const f of [setupDoors, setupTricks, setupEscalators, setupGated, setupSwivel, setupPassages]) try { f(K); } catch (e) { W.fail('special ' + f.name, e); }
    const prevTest = W.onWalkTest;
    W.onWalkTest = (on) => { prevTest?.(on); K.testing = !!on; for (const f of K.tests) f(!!on); };
    const prevLights = W.coreLights;
    W.coreLights = (cell, rec, g) => { prevLights?.(cell, rec, g); cell.core?.lightHook?.(rec, g, cell); };
    expose(W, K);
  },
  init(W, ctx) {
    const K = W.special; if (!K) return;
    K.ctx = ctx; K.live = true;
    startKit(K, ctx);
    K.settle();
  },
  start(W) { W.special?.settle(); },
};
