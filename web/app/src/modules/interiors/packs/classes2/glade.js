// Shared layout constants of the enchanted clearing (room-local metres), used by both geometry and shader.
export const GLADE = {
  x0: -15.25, x1: 14.09, z0: -5.3, z1: 5.7, h: 5.4,
  // direction toward the enchanted sun
  sun: (() => { const v = [0.36, 1, 0.3], l = Math.hypot(...v); return v.map((q) => q / l); })(),
  canopy: 5.0,
  // openings in the canopy, given where their light lands on the floor: [x, z, radius]
  pools: [[4.4, 0.2, 1.9], [-0.6, -1.4, 1.15], [0.4, 1.9, 0.95], [-6.4, 0.4, 1.1], [7.6, -1.6, 0.85], [-11.2, -0.6, 1.0], [-3.4, 0.9, 0.75], [2.4, -2.9, 0.6]],
};
/** Where a floor pool's opening sits in the canopy. */
export const gapOf = ([x, z, r]) => { const k = GLADE.canopy / GLADE.sun[1]; return [x + GLADE.sun[0] * k, z + GLADE.sun[2] * k, r]; };
