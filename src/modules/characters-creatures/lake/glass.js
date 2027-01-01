// Viewing lake life through submerged windows. Estimates the radiance of the water behind the glass
// so fish and the squid can be lit against it at any hour.
import { LS } from '../core/shader.js';
import { lerp, sat } from '../core/util.js';

const lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const SCAT = [0.04, 0.066, 0.058], FLOOR = [0.004, 0.007, 0.008];

/** Radiance (forward-pass units) of a fully developed stretch of the medium. */
export function mediumAt(W, settings = {}) {
  const E = W.env || {};
  const key = E.lightColor || [0, 0, 0], ly = Math.max(0, E.lightDir?.[1] ?? 0);
  const rx = E.rx;
  const amb = rx?.ambUp && rx.ambSide ? [0, 1, 2].map((i) => lerp(rx.ambSide[i], rx.ambUp[i], 0.6))
    : E.skyHorizon && E.skyZenith ? [0, 1, 2].map((i) => lerp(E.skyHorizon[i], E.skyZenith[i], 0.6) * (E.ambient ?? 1)) : [0.2, 0.25, 0.3];
  const L = [0, 1, 2].map((i) => amb[i] + (key[i] * ly) / Math.PI + FLOOR[i] * (0.4 + (W.night || 0)));
  // the lake's bed pass multiplies geometry by the same downwelling as the medium, so depth cancels out
  const l = lum(L), sw = settings.scatW || SCAT;
  return [0, 1, 2].map((i) => lerp(L[i], l, 0.55) * sw[i]);
}

/** Returns 0 when the camera is not looking out through lake glazing, otherwise the gain to apply. */
export function glassView(sys) {
  if (sys._glassF === sys.frame && sys._glass !== undefined) return sys._glass;
  sys._glassF = sys.frame;
  const { ctx, R } = sys, W = ctx.world, level = ctx.plan.waterLevel || 0, c = ctx.camera.position;
  let k = 0;
  if (c[1] < level && W.interiorRoom && sys.glassK !== 0) {
    const w = ctx.services.get('water');
    const mode = w?.state?.cameraMode;
    if (w && (mode ? mode === 'interior' : w.addSwell)) {
      k = sys.glassK ?? 1;
      const win = (sys._glassWin ||= ctx.plan.window?.('w_slytherin_3')?.pos || [39, -13, 78]);
      // shafts and forward scattering lift the real backdrop above the plain in-scatter
      const m = mediumAt(W, w.settings || {}).map((v) => v * 2.2);
      // at night the glazing adds its own faint cast; keep a little light on the animals
      const floor = 0.006 * (1 - sat(W.daylight ?? 1));
      R.setSlot(0, LS.G0, Math.max(m[0], floor * 0.5), Math.max(m[1], floor), Math.max(m[2], floor), win[2]);
      R.setSlot(0, LS.G1, sat(W.daylight ?? 1), 0, 0, 0);
    }
  }
  return (sys._glass = k);
}
