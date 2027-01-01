// Near-field geometric relief for roof slates and stone courses.
//
// createRelief(C, ctx, M) -> { after(out), start(ctx), update(dt, ctx), setEnabled(bool), setRange(metres), setStrength(k), info() }
// Controls: 'relief' (toggle), 'reliefRange' (8-60 m, default 32), 'reliefDepth' (0-2).
// URL: ?relief=0 disables at start, ?reliefRange=N, ?reliefOcc=0 skips the scan for shallow trim.
// Writes the fade start/end to M.cfg[4], M.cfg[5] (0, 0 while disabled). Debug handle: globalThis.__relief.
//
// Failures here never take the castle down with them.

const inert = () => ({ after() {}, start() {}, update() {}, setEnabled() {}, setRange() {}, setStrength() {}, info: () => ({ ready: false }) });

export async function createRelief(C, ctx, M) {
  let R;
  try {
    const { create } = await import('./core.js');
    R = await create(C, ctx, M);
  } catch (e) { console.warn('[castle] relief disabled:', e); return inert(); }
  let dead = false;
  const fail = (e) => { dead = true; console.warn('[castle] relief stopped:', e); try { R.kill?.(); } catch {} };
  return {
    async after(out) { if (dead) return; try { await R.after(out); } catch (e) { fail(e); } },
    start(c) { if (dead) return; try { R.start(c || ctx); } catch (e) { fail(e); } },
    update(dt, c) { if (dead) return; try { R.update(dt, c || ctx); } catch (e) { fail(e); } },
    setEnabled: (v) => R.setEnabled(v),
    setRange: (v) => R.setRange(v),
    setStrength: (v) => R.setStrength(v),
    info: () => R.info(),
    impl: R,
  };
}
